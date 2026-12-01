/**
 * User management — the rules, with no infrastructure.
 *
 * Everything here is a pure function of code: the query schemas, the Mongo filter the
 * search builds, the catalog wiring that decides who may read a user's history, and the
 * projections that decide what leaves the database. No Mongo, no Redis, no jovi-mall.
 *
 * Three assertions here are the ones worth having:
 *
 *   §2  the search filter composes under `$and`. Two `$or`-shaped clauses merged by
 *       assignment is the exact bug `audit-subject.ts` documents, where a search box
 *       silently widened a reader's scope.
 *   §4  the read projections name their fields. A whitelist is the only thing that stops
 *       `password_hash`, `legal_identity` or `payout_details` arriving on a screen the
 *       day somebody adds a field upstream.
 *   §5  suspension is enforced in jovi-mall on all three auth paths. Without it this
 *       whole phase ships an endpoint that flips a column nobody reads.
 *
 * §8 and §9 are the sections that are DRIVEN rather than scanned. The bot-memory reset (§8)
 * and the customer COD restriction (§9) go through the real gateway, the real
 * `platformRequest` and the real audit writer, against an in-process stand-in for jovi-mall
 * on 127.0.0.1 and a stand-in audit store. That is how they prove the fail-closed order: no
 * audit row, no call. It still needs no Mongo, no Redis and no running jovi-mall.
 *
 *   npm run test:users
 */
import { readFileSync } from 'fs';
import { createServer, IncomingHttpHeaders } from 'http';
import { AddressInfo } from 'net';
import { join } from 'path';
import { Types } from 'mongoose';
import { suite } from './_assert';

// Env must be set before importing anything that reads config at module load.
process.env.NODE_ENV = 'test';
process.env.MONGO_URI_PLATFORM = 'mongodb://localhost:27017/jovi_mall_test';
process.env.MONGO_URI_ADMIN = 'mongodb://localhost:27017/wi_admin_test';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.ADMIN_JWT_SECRET = 'test-access-secret-value-32-chars-long';
process.env.ADMIN_JWT_REFRESH_SECRET = 'test-refresh-secret-value-32-chars-long';
process.env.ADMIN_DASHBOARD_ORIGINS = 'http://localhost:5173';

import {
    LiftUserCodRestrictionSchema,
    ListUserActivityQuerySchema,
    ResetBotMemorySchema,
    RestrictUserCodSchema,
    SearchUsersQuerySchema,
    SuspendUserSchema,
    UpdateUserSchema,
    USER_AUDIT_ACTIONS,
    USER_SORT,
} from '../../src/modules/users/validators/user.validator';
import {
    BotMemoryResetResult,
    codRestriction,
    liftCodRestriction,
    resetBotMemory,
    restrictCod,
    requestRoleClosure,
} from '../../src/modules/users/gateways/user.gateway';
import {
    TeamMemberSnapshot,
    reinstateTeamMember,
    removeTeamMember,
    suspendTeamMember,
} from '../../src/modules/team/gateways/team.gateway';
import { toTeamMembershipDto } from '../../src/modules/team/read-models/team.dto';
import { TeamMemberReasonSchema } from '../../src/modules/team/validators/team.validator';
import { categoryFor } from '../../src/core/errors/error-category';
import { projectDetails } from '../../src/core/errors/detail-policy';
import { allInFamily } from '../../src/modules/authorization/domain/tier-grants';
import { CodRestrictionReport, toCodRestrictionDto } from '../../src/modules/cod/read-models/cod-restriction.dto';
import { ActorContext } from '../../src/modules/audit/domain/audit-context';
import { AdminIdentity } from '../../src/modules/admin-identity/domain/admin-identity.types';
import { AppError } from '../../src/core/errors/app-error';
import { ERROR_CODES } from '../../src/core/errors/error-codes';
import { resetEnvCache } from '../../src/config/env';
import { resetPlatformClient } from '../../src/infra/platform/platform.client';
import { buildFilter, UserReadRepository } from '../../src/modules/users/repositories/user.read.repository';
import {
    findProfileOwners,
    idMatchKinds,
    isWholeId,
} from '../../src/modules/users/repositories/role-profile.read.repository';
import { AUDIT_CATALOG, auditSpec, isAuditAction } from '../../src/modules/audit/domain/audit.catalog';
import { subjectClassOf } from '../../src/modules/audit/domain/audit-subject';
import { PERMISSION_CATALOG, permissionSpec } from '../../src/modules/authorization/domain/permission.catalog';
import { TIER_GRANTS } from '../../src/modules/authorization/domain/tier-grants';
import { isSensitive } from '../../src/modules/authorization/domain/permission.types';
import { routeManifest } from '../../src/api/route-manifest';
// Importing the router registers its routes into the manifest (nine since the bot-memory
// reset), the same source the boot assertion reads, so §6 and §7 check what Express will serve.
import '../../src/modules/users/routes/user.routes';
// The three team-member verbs (TEAM-ACCOUNTS-PLAN WP-12) — §6c reads them from the manifest.
import '../../src/modules/team/routes/team.routes';

const t = suite('user management');

const SRC = join(__dirname, '..', '..', 'src');
const JOVI = join(__dirname, '..', '..', '..', 'jovi-mall', 'src');

function read(...segments: string[]): string {
    return readFileSync(join(...segments), 'utf8');
}

/**
 * Read a file with its comments removed.
 *
 * Every source scan below must run on code, not prose. These files explain the rule they
 * follow by naming the anti-pattern — `user.read.repository.ts` says "a whitelist rather
 * than `{ password_hash: 0 }`" — and a scan over the raw text reports the explanation as
 * the violation. `test-authz.ts` hit the same thing and answered it the same way.
 */
function readCode(...segments: string[]): string {
    return read(...segments)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
}

/** The parsed shape of a list query, for the filter builder. */
function query(overrides: Record<string, unknown> = {}) {
    return SearchUsersQuerySchema.parse(overrides) as never;
}

// ─────────────────────────────────────────────────────────────────────────────
t.section('1. The list query');

t.assert('paginates by default — page 1, 20 rows', () => {
    const parsed = SearchUsersQuerySchema.parse({});
    return parsed.page === 1 && parsed.limit === 20;
});

t.assert('orders newest-first by default', () => {
    const parsed = SearchUsersQuerySchema.parse({});
    return parsed.sort.field === 'createdAt' && parsed.sort.direction === -1;
});

t.assert('refuses a page size above the platform ceiling', () =>
    !SearchUsersQuerySchema.safeParse({ limit: 101 }).success);

t.assert('refuses a sort field that is not in USER_SORT', () =>
    !SearchUsersQuerySchema.safeParse({ sort: 'password_hash' }).success);

t.assert('every sortable wire name maps to a database path', () =>
    Object.values(USER_SORT).every((path) => typeof path === 'string' && path.length > 0));

t.assert('accepts the four platform roles', () =>
    ['vendor', 'agency', 'agent', 'customer'].every(
        (role) => SearchUsersQuerySchema.safeParse({ role }).success));

t.assert('refuses `admin` as a role filter — no users row can hold it', () =>
    !SearchUsersQuerySchema.safeParse({ role: 'admin' }).success);

t.assert('refuses a status outside active/suspended', () =>
    !SearchUsersQuerySchema.safeParse({ status: 'deleted' }).success);

t.assert('refuses a search term long enough to be a pattern attack', () =>
    !SearchUsersQuerySchema.safeParse({ search: 'x'.repeat(121) }).success);

t.assert('refuses a date range whose end precedes its start', () =>
    !SearchUsersQuerySchema.safeParse({
        from: '2026-08-11T00:00:00.000Z',
        to: '2026-08-01T00:00:00.000Z',
    }).success);

t.assert('refuses a date-ONLY value — an instant needs a zone', () =>
    !SearchUsersQuerySchema.safeParse({ from: '2026-08-11' }).success);

t.assert('refuses a range wider than a year', () =>
    !SearchUsersQuerySchema.safeParse({
        from: '2024-01-01T00:00:00.000Z',
        to: '2026-01-01T00:00:00.000Z',
    }).success);

// ─────────────────────────────────────────────────────────────────────────────
t.section('2. The Mongo filter the search builds');

t.assert('no filters → no constraint at all', () => Object.keys(buildFilter(query())).length === 0);

t.assert('one filter stays flat rather than growing a needless $and', () => {
    const filter = buildFilter(query({ status: 'suspended' })) as Record<string, unknown>;
    return filter.status === 'suspended' && filter.$and === undefined;
});

t.assert('role and status compose', () => {
    const filter = buildFilter(query({ role: 'agent', status: 'active' })) as Record<string, unknown>;
    const clauses = filter.$and as Record<string, unknown>[];
    return clauses.length === 2
        && clauses.some((clause) => clause.roles === 'agent')
        && clauses.some((clause) => clause.status === 'active');
});

/**
 * The load-bearing one. `matchAnyField`-style search returns an `$or`, and the established
 * `Object.assign(filter, ...)` idiom elsewhere in this service would let it overwrite —
 * or be overwritten by — any other `$or`-shaped clause. Under `$and` they coexist.
 */
t.assert('a search NEVER replaces another clause — both survive under $and', () => {
    const filter = buildFilter(query({ status: 'suspended', search: 'ada' })) as Record<string, unknown>;
    const clauses = (filter.$and ?? []) as Record<string, unknown>[];
    return clauses.some((clause) => clause.status === 'suspended')
        && clauses.some((clause) => Array.isArray(clause.$or));
});

t.assert('a plain term searches email and phone, and nothing else', () => {
    const filter = buildFilter(query({ search: 'ada' })) as Record<string, unknown>;
    const branches = filter.$or as Record<string, unknown>[];
    return branches.length === 2
        && branches.some((branch) => 'login_email' in branch)
        && branches.some((branch) => 'login_phone' in branch);
});

t.assert('a 24-hex term ALSO matches the user id — a pasted id must find the person', () => {
    const filter = buildFilter(query({ search: '65f0000000000000000000aa' })) as Record<string, unknown>;
    const branches = filter.$or as Record<string, unknown>[];
    return branches.length === 3 && branches.some((branch) => '_id' in branch);
});

/**
 * BR-028. The id on an order is a `customers._id`, the id on a vendor's page a
 * `vendors._id`. Neither is a `users._id`, and pasted here neither found anybody. The
 * controller resolves the account behind a profile id and hands it in; the filter must
 * carry it as its own branch, beside the user-id branch and never instead of it.
 */
const PROFILE_OWNER = new Types.ObjectId('665f1c2a9b3e4a91c7d2e5f0');

function idBranches(filter: Record<string, unknown>): Record<string, unknown>[] {
    return (filter.$or as Record<string, unknown>[]).filter((branch) => '_id' in branch);
}

t.assert('⭐ a profile id finds its account — the resolved user id is its own $in branch', () => {
    const filter = buildFilter(
        query({ search: '66b0000000000000000000c3' }),
        [PROFILE_OWNER] as never,
    ) as Record<string, unknown>;
    const ids = idBranches(filter);
    const resolved = ids.find((branch) => Array.isArray((branch._id as { $in?: unknown[] }).$in));
    return ids.length === 2
        && resolved !== undefined
        && String((resolved._id as { $in: unknown[] }).$in[0]) === PROFILE_OWNER.toString();
});

t.assert('...and the pasted id is still tried as a user id — one branch does not replace the other', () => {
    const filter = buildFilter(
        query({ search: '66b0000000000000000000c3' }),
        [PROFILE_OWNER] as never,
    ) as Record<string, unknown>;
    return idBranches(filter).some((branch) => String(branch._id) === '66b0000000000000000000c3');
});

t.assert('no resolved profile adds no branch — an empty $in is never emitted', () => {
    const filter = buildFilter(query({ search: '65f0000000000000000000aa' }), []) as Record<string, unknown>;
    return idBranches(filter).length === 1;
});

t.assert('the role filter still narrows a profile-id match — it composes under $and', () => {
    const filter = buildFilter(
        query({ role: 'vendor', search: '66b0000000000000000000c3' }),
        [PROFILE_OWNER] as never,
    ) as Record<string, unknown>;
    const clauses = (filter.$and ?? []) as Record<string, unknown>[];
    return clauses.some((clause) => clause.roles === 'vendor')
        && clauses.some((clause) => Array.isArray(clause.$or));
});

/**
 * An id matches WHOLE. A part of one is text, and is matched against the email and the
 * phone like any other text. Documented on every page whose `search` takes an id; this is
 * the half of the rule that a reader assumes the opposite of, because a part of an email
 * does match.
 */
t.assert('a PART of an id is not read as an id — 8, 23 and 25 characters add no _id branch', () =>
    ['665f1c2a', '665f1c2a9b3e4a91c7d2e5f', '665f1c2a9b3e4a91c7d2e5f0a'].every((term) => {
        const filter = buildFilter(query({ search: term })) as Record<string, unknown>;
        return idBranches(filter).length === 0;
    }));

t.assert('an id in the other letter case is still an id', () => {
    const filter = buildFilter(query({ search: '665F1C2A9B3E4A91C7D2E5F0' })) as Record<string, unknown>;
    return idBranches(filter).length === 1;
});

t.assert('regex metacharacters in a term are escaped, not interpreted', () => {
    const filter = buildFilter(query({ search: 'a.b+c' })) as Record<string, unknown>;
    const branches = filter.$or as Record<string, unknown>[];
    const pattern = branches[0].login_email as RegExp;
    return pattern.source.includes('\\.') && pattern.source.includes('\\+');
});

t.assert('the creation range is half-open — $gte / $lt, so consecutive ranges tile', () => {
    const filter = buildFilter(
        query({ from: '2026-01-01T00:00:00.000Z', to: '2026-02-01T00:00:00.000Z' }),
    ) as Record<string, unknown>;
    const range = filter.created_at as Record<string, unknown>;
    return range.$gte instanceof Date && range.$lt instanceof Date;
});

// ─────────────────────────────────────────────────────────────────────────────
t.section('3. The write bodies');

t.assert('an edit must change something', () => !UpdateUserSchema.safeParse({}).success);

t.assert('an absent key means "leave it alone" — not "clear it"', () => {
    const parsed = UpdateUserSchema.parse({ email: 'ada@example.test' });
    return parsed.phone === undefined;
});

t.assert('null clears an identifier', () => UpdateUserSchema.parse({ phone: null }).phone === null);

t.assert('an emptied form input ("") clears it too', () =>
    UpdateUserSchema.parse({ phone: '   ' }).phone === null);

t.assert('the edit body refuses fields that belong to another permission', () =>
    !UpdateUserSchema.safeParse({ email: 'a@b.test', roles: ['admin'] }).success
    && !UpdateUserSchema.safeParse({ email: 'a@b.test', status: 'active' }).success);

t.assert('an email longer than RFC 5321 allows is refused before it reaches the wire', () =>
    !UpdateUserSchema.safeParse({ email: `${'x'.repeat(250)}@example.test` }).success);

t.assert('a suspension requires a reason', () => !SuspendUserSchema.safeParse({}).success);

t.assert('...and a real one, not a keystroke', () =>
    !SuspendUserSchema.safeParse({ reason: 'x' }).success);

t.assert('...trimmed and bounded', () => {
    const parsed = SuspendUserSchema.parse({ reason: '  chargeback fraud  ' });
    return parsed.reason === 'chargeback fraud'
        && !SuspendUserSchema.safeParse({ reason: 'x'.repeat(501) }).success;
});

// ─────────────────────────────────────────────────────────────────────────────
t.section('4. What leaves the database');

const USER_REPO = readCode(SRC, 'modules', 'users', 'repositories', 'user.read.repository.ts');
const ROLE_REPO = readCode(SRC, 'modules', 'users', 'repositories', 'role-profile.read.repository.ts');

t.assert('the user projection is a whitelist, never an exclusion', () =>
    USER_REPO.includes('const USER_PROJECTION') && !USER_REPO.includes('password_hash: 0'));

t.assert('`password_hash` is not named anywhere in the read path', () =>
    !USER_REPO.includes('password_hash'));

/**
 * `delivery_agents` is the richest document on the platform. A projection-free read of it
 * would put an agent's identity documents, payout destination and next-of-kin on a screen
 * that only asked "is this person an agent?".
 */
t.assert('no role projection reaches an agent’s identity, payout or emergency details', () =>
    ['legal_identity', 'payout_details', 'emergency_contact', 'documents', 'national_id']
        .every((field) => !ROLE_REPO.includes(`${field}: 1`)));

t.assert('the agent projection takes `kyc.status` only — never the documents behind it', () =>
    ROLE_REPO.includes("'kyc.status': 1") && !ROLE_REPO.includes('kyc: 1'));

/**
 * BR-028. The profile-id resolver reads the four richest collections on the platform to
 * answer one question, so it must read one field of each. And the route must actually call
 * it: the filter's branch is dead code if the controller never resolves anything.
 */
t.assert('the profile-id resolver projects `user_id` and nothing else', () => {
    const start = ROLE_REPO.indexOf('async findOwnerUserId');
    const body = ROLE_REPO.slice(start, ROLE_REPO.indexOf('\n    }\n', start));
    return start !== -1 && body.includes('projection: { _id: 0, user_id: 1 }');
});

t.assert('GET /users resolves a profile id before it builds the page', () => {
    const controller = readCode(SRC, 'modules', 'users', 'controllers', 'user.controller.ts');
    const search = controller.slice(controller.indexOf('static search ='), controller.indexOf('static get ='));
    return search.includes('findProfileOwners(idTerm)')
        && search.includes('const profileUserIds = owners.map((owner) => owner.userId)')
        && /users\.search\(\s*\{[\s\S]*?\},\s*profileUserIds,?\s*\)/.test(search);
});

/**
 * BR-029. `meta.idMatch.kinds` tells the dashboard what a pasted id WAS, because the row
 * that comes back is the account and carries a different id.
 *
 * Three properties the dashboard builds on, each of which a refactor could lose quietly:
 * the block is ABSENT for a term that is not an id (so absent keeps one meaning, including
 * "an older service"), it is `[]` for an id that is nobody's, and it describes the id
 * whatever the other filters are.
 */
const OWNER_A = new Types.ObjectId('665f1c2a9b3e4a91c7d2e5f0');
const OWNER_B = new Types.ObjectId('665f1c2a9b3e4a91c7d2e5f1');

t.assert('idMatch: a customer id is `customer`, and only that', () =>
    JSON.stringify(idMatchKinds(false, [{ role: 'customer', userId: OWNER_A as never }])) === '["customer"]');

t.assert('idMatch: the account’s own id is `user` — so `[]` keeps ONE meaning', () =>
    JSON.stringify(idMatchKinds(true, [])) === '["user"]');

t.assert('idMatch: an id that is nobody’s is an EMPTY list, not a missing one', () => {
    const kinds = idMatchKinds(false, []);
    return Array.isArray(kinds) && kinds.length === 0;
});

t.assert('idMatch: an id found in two places lists both, `user` first', () =>
    JSON.stringify(idMatchKinds(true, [
        { role: 'vendor', userId: OWNER_A as never },
        { role: 'agent', userId: OWNER_B as never },
    ])) === '["user","vendor","agent"]');

t.assert('one definition of "read as an id" — whole, either case, nothing round it', () =>
    isWholeId('665f1c2a9b3e4a91c7d2e5f0')
    && isWholeId('665F1C2A9B3E4A91C7D2E5F0')
    && ['665f1c2a', '665f1c2a9b3e4a91c7d2e5f', '665f1c2a9b3e4a91c7d2e5f0a',
        '"665f1c2a9b3e4a91c7d2e5f0"', 'zzzzzzzzzzzzzzzzzzzzzzzz', 'ada'].every((term) => !isWholeId(term)));

t.assert('...and the filter and the response both use it, so they cannot disagree', () => {
    const controller = readCode(SRC, 'modules', 'users', 'controllers', 'user.controller.ts');
    return USER_REPO.includes('if (isWholeId(term))') && controller.includes('isWholeId(query.search)');
});

t.assert('⭐ `meta.idMatch` is sent ONLY when the term was read as an id — otherwise no key at all', () => {
    const controller = readCode(SRC, 'modules', 'users', 'controllers', 'user.controller.ts');
    const search = controller.slice(controller.indexOf('static search ='), controller.indexOf('static get ='));
    return search.includes('...(idTerm ? { idMatch: { kinds: idMatchKinds(isUserId, owners) } } : {})')
        && !/idMatch:\s*null/.test(search);
});

/**
 * The property behind the dashboard's "a filter is hiding this account" sentence. If the
 * `user` kind were read off the PAGE, a customer's own user id searched under `role=vendor`
 * would report `[]`, the same answer as an id that is nobody's.
 */
t.assert('⭐ idMatch describes the ID, not the page — neither read behind it sees a filter', () => {
    const controller = readCode(SRC, 'modules', 'users', 'controllers', 'user.controller.ts');
    const search = controller.slice(controller.indexOf('static search ='), controller.indexOf('static get ='));
    const exists = USER_REPO.slice(USER_REPO.indexOf('async existsById'), USER_REPO.indexOf('export function buildFilter'));
    // Both inputs to `idMatchKinds` come from the two reads below and from nothing else,
    // and those reads take the term alone: no `query`, no page.
    return /const \[owners, isUserId\] = idTerm\s*\? await Promise\.all\(\[findProfileOwners\(idTerm\), users\.existsById\(idTerm\)\]\)/.test(search)
        && search.includes('idMatchKinds(isUserId, owners)')
        && exists.includes('this.countBy({ _id: new ObjectId(userId) }')
        && !exists.includes('buildFilter');
});

/**
 * ⚠ **NARROWED 2026-08-25 (BR-015). The property is unchanged; the counting was too broad.**
 *
 * This counted `collection: COLLECTIONS.` and `projection: {` across the WHOLE FILE and
 * required both to be exactly 4 — a fair proxy for "every role source names a projection"
 * only while the file contained nothing but the four-row `ROLE_SOURCES` table.
 *
 * It stopped being one when the media library needed batched customer names and
 * `findCustomerNamesByIds` was added here (rather than declaring a SECOND narrow projection
 * of `customers` next to the files module — that collection carries `saved_addresses` and
 * `saved_payment_methods`, so one whitelist per role is the point of this file). That method
 * passes its own `projection: { _id: 1, name: 1 }` to `findBy`, which is *more* explicit than
 * the rule requires — and the count went to 5 and the assertion went red for a change that
 * strengthens the very property it defends.
 *
 * So it now counts **inside the `ROLE_SOURCES` table only**. It still fails the day somebody
 * adds a fifth role without a projection, which is the whole job, and it no longer objects to
 * a per-query projection override elsewhere in the file.
 *
 * A blunter fix — bumping 4 to 5 — was available and is worse: it would have re-pinned a
 * number that means nothing, and the next legitimate method here would break it again.
 */
t.assert('every role source names an explicit projection', () => {
    const start = ROLE_REPO.indexOf('const ROLE_SOURCES');
    if (start === -1) return false;

    // The table literal ends at the `});` that closes `Object.freeze({`.
    const end = ROLE_REPO.indexOf('});', start);
    if (end === -1) return false;

    const table = ROLE_REPO.slice(start, end);
    const sources = table.split('collection: COLLECTIONS.').length - 1;
    const projections = table.split('projection: {').length - 1;

    return sources === 4 && projections === 4;
});

/**
 * The other half, and it is what the file-wide count was really reaching for: no read
 * anywhere in this repository may run without a projection. `PlatformReadRepository` supplies
 * one from its constructor for every query, so the only way to lose it is a `findBy` whose
 * options override it with something wider — and there is no such call.
 */
t.assert('no read here widens the projection back out', () =>
    !ROLE_REPO.includes('projection: {}') && !/projection:\s*undefined/.test(ROLE_REPO));

t.assert('the read repository still holds no delegation client', () =>
    !USER_REPO.includes('platform.client') && !ROLE_REPO.includes('platform.client'));

t.assert('the gateway is the ONLY file in the module that can write', () => {
    const gateway = readCode(SRC, 'modules', 'users', 'gateways', 'user.gateway.ts');
    const controller = readCode(SRC, 'modules', 'users', 'controllers', 'user.controller.ts');
    return gateway.includes('platformRequest') && !controller.includes('platformRequest');
});

// ─────────────────────────────────────────────────────────────────────────────
t.section('5. Suspension is enforced, not merely recorded');

/**
 * The premise of the whole phase. Before it, `users.status` was written by nothing and
 * read by nothing: `requireActiveUser` had zero call sites, `login` never looked, and the
 * refresh rotation never looked. An admin endpoint flipping that column would have been a
 * button that did nothing at all.
 *
 * Asserted by reading jovi-mall's source, because that is where the property lives and
 * this service cannot prove it any other way without both processes running.
 */
const JOVI_AUTH_MIDDLEWARE = readCode(JOVI, 'api', 'middlewares', 'auth.middleware.ts');
const JOVI_AUTH_SERVICE = readCode(JOVI, 'modules', 'auth', 'auth.service.ts');

t.assert('every authenticated request refuses a suspended account', () =>
    JOVI_AUTH_MIDDLEWARE.includes("user.status !== 'active'")
    && JOVI_AUTH_MIDDLEWARE.includes('AUTH_ACCOUNT_SUSPENDED'));

t.assert('login refuses one', () => {
    const login = JOVI_AUTH_SERVICE.slice(JOVI_AUTH_SERVICE.indexOf('async login('));
    return login.slice(0, 2_000).includes('AUTH_ACCOUNT_SUSPENDED');
});

t.assert('a refresh cannot outlive a suspension', () => {
    const rotate = JOVI_AUTH_SERVICE.slice(JOVI_AUTH_SERVICE.indexOf('async rotateRefreshToken('));
    return rotate.slice(0, 2_000).includes('AUTH_ACCOUNT_SUSPENDED');
});

t.assert('the status write is a compare-and-set, so two administrators cannot race it', () => {
    const repo = readCode(JOVI, 'modules', 'users', 'user.repository.ts');
    return repo.includes('applyStatusChangeIfCurrent') && repo.includes('status: fromStatus');
});

t.assert('a cleared identifier is $unset, not set to null — the unique index is sparse', () => {
    const repo = readCode(JOVI, 'modules', 'users', 'user.repository.ts');
    return repo.includes('$unset');
});

t.assert('an account can never be left with no way to sign in', () => {
    const service = readCode(JOVI, 'modules', 'users', 'admin-user.service.ts');
    return service.includes('USER_CONTACT_REQUIRED');
});

// ─────────────────────────────────────────────────────────────────────────────
t.section('6. Routes, permissions and the audit catalog');

const USER_ROUTES = routeManifest().filter((route) => route.fullPath.startsWith('/api/v1/users'));

// Six at the user-management phase, eight once credential recovery landed, and nine since the
// bot-memory reset (2026-09-22), twelve since role closure (jovi-mall ADR-A10, 2026-10-04 —
// the closure-requests read, request and cancel, pinned by name below). §7 pins the ninth by
// name, so this count cannot pass on a swap of one route for another. Fifteen since the
// customer COD restriction (2026-10-10 — its read, restrict and lift, pinned by method, path,
// permission and audit action in §7b).
t.assert('fifteen routes are declared', () => USER_ROUTES.length === 15);

/**
 * Role closure — jovi-mall ADR-A10. The administrator ASKS; only the user confirms. So the
 * two writes sit behind `users.close`, which is destructive (tiers 1 + 2, never Support),
 * and there is no confirm route on this surface at all.
 */
const closureRoute = (method: string, suffix: string) => USER_ROUTES.find(
    (route) => route.method === method && route.fullPath.endsWith(suffix));

t.assert('role closure: request and cancel are behind `users.close`', () => {
    const request = closureRoute('post', '/roles/:role/closure');
    const cancel = closureRoute('delete', '/roles/:role/closure');
    return [request, cancel].every((route) => route?.access.kind === 'permission'
        && route.access.permissions.includes('users.close'));
});

t.assert('role closure: the closure-requests list is a read on `users.read`', () => {
    const list = closureRoute('get', '/closure-requests');
    return list?.access.kind === 'permission' && list.access.permissions.includes('users.read');
});

t.assert('role closure: NO route can confirm a closure — only the user can, in jovi-mall', () =>
    USER_ROUTES.every((route) => !/confirm/i.test(route.fullPath)));

t.assert('role closure: `users.close` is destructive, held by Admin and Developer, not Support', () => {
    const spec = permissionSpec('users.close');
    return spec.destructive === true
        && new Set(TIER_GRANTS[1]).has('users.close')
        && new Set(TIER_GRANTS[2]).has('users.close')
        && !new Set(TIER_GRANTS[3]).has('users.close');
});

t.assert('every one declares a permission — none is public or self-service', () =>
    USER_ROUTES.every((route) => route.access.kind === 'permission'));

t.assert('the reads need `users.read`', () =>
    USER_ROUTES.filter((route) => route.method === 'get')
        .every((route) => route.access.kind === 'permission'
            && route.access.permissions.includes('users.read')));

t.assert('the activity feed needs the audit permission as well, in `all` mode', () => {
    const activity = USER_ROUTES.find((route) => route.fullPath.endsWith('/activity'));
    return activity?.access.kind === 'permission'
        && activity.access.mode === 'all'
        && activity.access.permissions.includes('users.read')
        && activity.access.permissions.includes('audit.read');
});

t.assert('the contact edit is behind its own permission, not the read', () => {
    const patch = USER_ROUTES.find((route) => route.method === 'patch');
    return patch?.access.kind === 'permission'
        && patch.access.permissions.length === 1
        && patch.access.permissions[0] === 'users.update';
});

t.assert('suspend and restore share one permission and are POST sub-resources', () => {
    const actions = USER_ROUTES.filter(
        (route) => route.method === 'post' && /\/(suspend|restore)$/.test(route.fullPath),
    );
    return actions.length === 2
        && actions.every((route) => route.access.kind === 'permission'
            && route.access.permissions[0] === 'users.suspend');
});

/**
 * The two credential routes do NOT share a permission, and that is the point of the
 * assertion rather than an incidental fact.
 *
 * A reset link grants nothing until the person chooses a password; a sign-in link IS a
 * session. Folding them under one permission would mean a tier granted "help people back
 * into their account" silently also got "sign in as a customer".
 */
t.assert('the two credential sends hold DIFFERENT permissions', () => {
    const reset = USER_ROUTES.find((route) => route.fullPath.endsWith('/password-reset-link'));
    const login = USER_ROUTES.find((route) => route.fullPath.endsWith('/login-link'));
    return reset?.access.kind === 'permission'
        && login?.access.kind === 'permission'
        && reset.access.permissions[0] === 'users.password.reset'
        && login.access.permissions[0] === 'users.login_link.send';
});

/**
 * ⚠ The single most dangerous grant this module could make.
 *
 * Support answers delivery tickets. A support agent who can mail a working reset link to
 * any vendor can take over any shop, and the audit row would look like routine help.
 * `assertGrantTableValid()` does NOT catch this — neither permission carries a `financial`
 * or `destructive` flag — so this assertion is the guard.
 */
t.assert('Support holds NEITHER credential permission', () => {
    const support = new Set(TIER_GRANTS[3]);
    return !support.has('users.password.reset') && !support.has('users.login_link.send');
});

t.assert('...and Admin holds both, since account recovery is their job', () => {
    const admin = new Set(TIER_GRANTS[2]);
    return admin.has('users.password.reset') && admin.has('users.login_link.send');
});

t.assert('no route uses `users.roles.manage` — role editing is deliberately unbuilt', () =>
    USER_ROUTES.every((route) => route.access.kind !== 'permission'
        || !route.access.permissions.includes('users.roles.manage')));

/**
 * This read "Support reads users but writes none of them" until 2026-09-22, when the owner
 * granted `users.bot_memory.reset` to every tier. The checks did not change. The name did,
 * because it had become false. §7 pins the new boundary exactly: the reset is the ONLY
 * `users.*` write Support holds.
 */
t.assert('Support reads users and can neither edit nor suspend one', () => {
    const support = new Set(TIER_GRANTS[3]);
    return support.has('users.read')
        && !support.has('users.update')
        && !support.has('users.suspend');
});

t.assert('Admin holds both writes; only Developer may re-grant a platform role', () => {
    const admin = new Set(TIER_GRANTS[2]);
    return admin.has('users.update')
        && admin.has('users.suspend')
        && !admin.has('users.roles.manage')
        && new Set(TIER_GRANTS[1]).has('users.roles.manage');
});

t.assert('`users.update` is not flagged sensitive — it is routine support work', () =>
    !isSensitive(permissionSpec('users.update')));

t.assert('...unlike role management, which is', () =>
    isSensitive(permissionSpec('users.roles.manage')));

// Three at the user-management phase, five once the two credential sends were catalogued,
// six since `users.bot_memory.reset` (2026-09-22), eight since role closure's request
// and cancel (2026-10-04), ten since the COD restriction and its lift (2026-10-10), and thirteen
// since the team-member suspend / reinstate / remove (TEAM-ACCOUNTS-PLAN WP-12, 2026-11-30).
t.assert('thirteen user actions are catalogued, and no read among them', () =>
    USER_AUDIT_ACTIONS.length === 13
    && USER_AUDIT_ACTIONS.every((action) => isAuditAction(action)));

/**
 * The audit row for a credential send records the channel and the reason. It must never
 * record the token, the link or the unmasked destination — the trail is read by more
 * people than performed the action, and a link in it is a live credential in a feed.
 */
t.assert('the credential gateway sends no destination and stores no token', () => {
    const gateway = readCode(SRC, 'modules', 'users', 'gateways', 'user.gateway.ts');
    const body = gateway.slice(gateway.indexOf('sendPasswordResetLink'));
    return body.includes('body: { channel }')
        && !body.includes('destination:')
        && !body.includes('token');
});

t.assert('every one targets a `user` and is delegated', () =>
    USER_AUDIT_ACTIONS.every((action) => {
        const spec = auditSpec(action);
        return spec.target === 'user' && spec.transport === 'delegated';
    }));

t.assert('every one names a permission that exists', () =>
    USER_AUDIT_ACTIONS.every((action) => {
        const permission = auditSpec(action).permission;
        return permission !== null && permission in PERMISSION_CATALOG;
    }));

t.assert('reinstatement is its OWN action — it erases the row’s only other record', () =>
    'users.reinstate' in AUDIT_CATALOG
    && auditSpec('users.reinstate').permission === 'users.suspend');

/**
 * The reason a Support administrator can read a user's history at all: `user` classifies
 * as a platform actor, not as this service's internal machinery. Flip this and the feed
 * silently empties for tier 3.
 */
t.assert('a user row is a platform actor, so Support may read its history', () =>
    subjectClassOf('user') === 'platform_actor');

t.assert('the activity filter is derived from the catalog, so it cannot drift', () => {
    const validator = readCode(SRC, 'modules', 'users', 'validators', 'user.validator.ts');
    return validator.includes('AUDIT_ACTION_NAMES.filter');
});

t.assert('the activity feed refuses an action from another family', () =>
    !ListUserActivityQuerySchema.safeParse({ action: 'cod.remittances.confirm' }).success);

t.assert('...and accepts every user action', () =>
    USER_AUDIT_ACTIONS.every((action) => ListUserActivityQuerySchema.safeParse({ action }).success));

// ─────────────────────────────────────────────────────────────────────────────
t.section('7. The bot-memory reset — the one users.* write every tier holds');

const RESET_PATH = '/api/v1/users/:userId/bot-memory/reset';
const RESET_ROUTE = USER_ROUTES.find((route) => route.fullPath === RESET_PATH);

t.assert('it is a POST sub-resource at /users/:userId/bot-memory/reset', () =>
    RESET_ROUTE?.method === 'post');

t.assert('...guarded by `users.bot_memory.reset` alone, in `all` mode', () =>
    RESET_ROUTE?.access.kind === 'permission'
    && RESET_ROUTE.access.mode === 'all'
    && RESET_ROUTE.access.permissions.length === 1
    && RESET_ROUTE.access.permissions[0] === 'users.bot_memory.reset');

t.assert('...and declares that it records `users.bot_memory.reset`', () =>
    RESET_ROUTE?.audit?.kind === 'records'
    && RESET_ROUTE.audit.actions.length === 1
    && RESET_ROUTE.audit.actions[0] === 'users.bot_memory.reset');

/**
 * One assertion per tier, not one `every()` over the three. When a grant goes missing, the
 * failing line should name the tier that lost it.
 */
t.assert('Developer (tier 1) holds `users.bot_memory.reset`', () =>
    new Set(TIER_GRANTS[1]).has('users.bot_memory.reset'));

t.assert('Admin (tier 2) holds it', () => new Set(TIER_GRANTS[2]).has('users.bot_memory.reset'));

t.assert('Support (tier 3) holds it — every tier may reset, by the owner’s decision', () =>
    new Set(TIER_GRANTS[3]).has('users.bot_memory.reset'));

/**
 * The other half of granting it to Support: it widened nothing else. The only `users.*`
 * write at tier 3 is the reset. So Support still cannot edit identifiers, suspend, or send a
 * credential, whatever gets added to the family later.
 */
t.assert('...and it is the ONLY users.* write Support holds', () => {
    const writes = TIER_GRANTS[3].filter((name) => {
        const spec = permissionSpec(name);
        return spec.family === 'users' && spec.action === 'write';
    });
    return writes.length === 1 && writes[0] === 'users.bot_memory.reset';
});

t.assert('it carries no sensitive flag — one would refuse it to Support at boot', () =>
    !isSensitive(permissionSpec('users.bot_memory.reset')));

t.assert('its audit action reuses the permission name, targets a user and is delegated', () => {
    const spec = auditSpec('users.bot_memory.reset');
    return spec.permission === 'users.bot_memory.reset'
        && spec.target === 'user'
        && spec.transport === 'delegated';
});

t.assert('the body may be empty — the dashboard button needs no form', () =>
    ResetBotMemorySchema.safeParse({}).success);

t.assert('an optional reason is accepted and trimmed', () =>
    ResetBotMemorySchema.parse({ reason: '  bot kept quoting a cancelled order  ' }).reason
        === 'bot kept quoting a cancelled order');

t.assert('...bounded at 500 characters', () =>
    ResetBotMemorySchema.safeParse({ reason: 'x'.repeat(500) }).success
    && !ResetBotMemorySchema.safeParse({ reason: 'x'.repeat(501) }).success);

t.assert('...and an empty string is refused — omit the key instead', () =>
    !ResetBotMemorySchema.safeParse({ reason: '' }).success);

t.assert('the body is strict — a stray key is a 400, never silently dropped', () =>
    !ResetBotMemorySchema.safeParse({ channel: 'whatsapp' }).success);

/**
 * The span is the `static resetBotMemory` handler: from its declaration to the next
 * `static ` in the class. It is not the file. Every other write in this controller also
 * calls `loadOr404` before its gateway, so a file-wide scan would pass even if this handler
 * dropped the call.
 */
t.assert('the handler answers 404 BEFORE it delegates (scanned within its own span)', () => {
    const controller = readCode(SRC, 'modules', 'users', 'controllers', 'user.controller.ts');
    const start = controller.indexOf('static resetBotMemory');
    if (start === -1) return false;
    const next = controller.indexOf('static ', start + 1);
    const span = controller.slice(start, next === -1 ? undefined : next);
    const load = span.indexOf('loadOr404(');
    const call = span.indexOf('gateway.resetBotMemory(');
    return load !== -1 && call !== -1 && load < call;
});

// ─────────────────────────────────────────────────────────────────────────────
t.section('7b. The customer COD restriction — routes, permission, bodies and the direct read');

/**
 * Owner decision 2026-10-10: an administrator may switch cash on delivery off for one
 * customer, and back on. Three routes on one sub-resource. Each is found by METHOD and
 * exact path — the read and the restrict share a path, so a lookup by path alone would
 * pass with either one missing.
 */
const COD_RESTRICTION_PATH = '/api/v1/users/:userId/cod-restriction';
const COD_READ = USER_ROUTES.find((route) => route.fullPath === COD_RESTRICTION_PATH && route.method === 'get');
const COD_RESTRICT = USER_ROUTES.find((route) => route.fullPath === COD_RESTRICTION_PATH && route.method === 'put');
const COD_LIFT = USER_ROUTES.find(
    (route) => route.fullPath === `${COD_RESTRICTION_PATH}/lift` && route.method === 'post');

t.assert('the read is a GET under `users.read` alone, and is not audited', () =>
    COD_READ?.access.kind === 'permission'
    && COD_READ.access.permissions.length === 1
    && COD_READ.access.permissions[0] === 'users.read'
    && !COD_READ.audit);

t.assert('restricting is a PUT under `users.cod.restrict` alone, recording `users.cod.restrict`', () =>
    COD_RESTRICT?.access.kind === 'permission'
    && COD_RESTRICT.access.mode === 'all'
    && COD_RESTRICT.access.permissions.length === 1
    && COD_RESTRICT.access.permissions[0] === 'users.cod.restrict'
    && COD_RESTRICT.audit?.kind === 'records'
    && COD_RESTRICT.audit.actions.length === 1
    && COD_RESTRICT.audit.actions[0] === 'users.cod.restrict');

t.assert('lifting is a POST …/lift under the SAME permission, recording `users.cod.unrestrict`', () =>
    COD_LIFT?.access.kind === 'permission'
    && COD_LIFT.access.mode === 'all'
    && COD_LIFT.access.permissions.length === 1
    && COD_LIFT.access.permissions[0] === 'users.cod.restrict'
    && COD_LIFT.audit?.kind === 'records'
    && COD_LIFT.audit.actions.length === 1
    && COD_LIFT.audit.actions[0] === 'users.cod.unrestrict');

/**
 * Lifting clears `customers.cod_restriction` in jovi-mall, reason and author with it. So the
 * lift is its OWN action — the same reasoning as `users.reinstate` — or the trail would hold
 * no record that the restriction ever existed.
 */
t.assert('both audit actions name the one permission, target a user and are delegated', () =>
    (['users.cod.restrict', 'users.cod.unrestrict'] as const).every((action) => {
        if (!isAuditAction(action)) return false;
        const spec = auditSpec(action);
        return spec.permission === 'users.cod.restrict'
            && spec.target === 'user'
            && spec.transport === 'delegated';
    }));

t.assert('...and read differently in the feed — two opposite acts, two summaries', () =>
    auditSpec('users.cod.restrict').summary !== auditSpec('users.cod.unrestrict').summary);

/** One assertion per tier, so a failing line names the tier whose grant moved. */
t.assert('Developer (tier 1) holds `users.cod.restrict`', () =>
    new Set(TIER_GRANTS[1]).has('users.cod.restrict'));

t.assert('Admin (tier 2) holds it', () => new Set(TIER_GRANTS[2]).has('users.cod.restrict'));

/**
 * ⚠ The guard, because no flag is. `users.cod.restrict` is unflagged like `users.suspend`,
 * so `assertGrantTableValid()` would not refuse it to Support — the same position as the
 * two credential permissions in §6. What keeps it out is that SUPPORT names its grants by
 * hand; this assertion, and "the ONLY users.* write Support holds" in §7, are what fail
 * the day somebody adds the name.
 */
t.assert('Support (tier 3) does NOT hold it', () =>
    !new Set(TIER_GRANTS[3]).has('users.cod.restrict'));

t.assert('it is a write, unflagged like `users.suspend`, and not dual-controlled', () => {
    const spec = permissionSpec('users.cod.restrict');
    return spec.action === 'write'
        && !isSensitive(spec)
        && isSensitive(spec) === isSensitive(permissionSpec('users.suspend'));
});

const COD_BODIES = [
    ['restrict', RestrictUserCodSchema],
    ['lift', LiftUserCodRestrictionSchema],
] as const;

/**
 * Required in BOTH directions, unlike suspend/restore where the restore takes no body.
 * jovi-mall requires one both ways, and lifting clears the stored restriction, so the
 * reason given for lifting survives only in this service's audit row.
 */
t.assert('a reason is required to restrict AND to lift', () =>
    COD_BODIES.every(([, schema]) => !schema.safeParse({}).success
        && schema.safeParse({ reason: 'Refused three parcels without a reason' }).success));

t.assert('...trimmed, so padding cannot make a keystroke look like a reason', () =>
    COD_BODIES.every(([, schema]) =>
        schema.parse({ reason: '  refused three parcels  ' }).reason === 'refused three parcels'
        && !schema.safeParse({ reason: '  x  ' }).success
        && !schema.safeParse({ reason: '     ' }).success));

t.assert('...bounded at 3–500 characters', () =>
    COD_BODIES.every(([, schema]) =>
        !schema.safeParse({ reason: 'xx' }).success
        && schema.safeParse({ reason: 'xxx' }).success
        && schema.safeParse({ reason: 'x'.repeat(500) }).success
        && !schema.safeParse({ reason: 'x'.repeat(501) }).success));

/**
 * The bound is jovi-mall's. A reason this side accepted and that side refused would arrive
 * as a bare 400 after the audit intent was already written.
 */
t.assert('...the same bound jovi-mall enforces (COD_RESTRICTION_REASON_MIN / _MAX)', () => {
    const types = read(JOVI, 'core', 'types', 'cod-restriction.types.ts');
    return /COD_RESTRICTION_REASON_MIN\s*=\s*3\b/.test(types)
        && /COD_RESTRICTION_REASON_MAX\s*=\s*500\b/.test(types);
});

/**
 * The direction is the ROUTE. jovi-mall's body carries a `restricted` flag; were it
 * accepted here, a PUT saying `restricted: false` would be a restrict request asking to
 * lift, and one of the two would silently win.
 */
t.assert('both bodies are strict — a `restricted` key is refused, never ignored', () =>
    COD_BODIES.every(([, schema]) =>
        !schema.safeParse({ reason: 'A real reason', restricted: false }).success
        && !schema.safeParse({ reason: 'A real reason', channel: 'whatsapp' }).success));

/** A controller handler, from `static name` to the next `static `. */
function controllerHandler(name: string): string {
    const controller = readCode(SRC, 'modules', 'users', 'controllers', 'user.controller.ts');
    const start = controller.indexOf(`static ${name} `);
    if (start === -1) return '';
    const next = controller.indexOf('static ', start + 1);
    return controller.slice(start, next === -1 ? undefined : next);
}

/**
 * 404, then the delegated read that becomes the audit `before`, then the write — scanned
 * inside each handler's own span, for the reason the bot-memory scan above gives.
 */
t.assert('both write handlers 404 first, read the current state through jovi-mall, then write', () =>
    ([['restrictCod', 'gateway.restrictCod('], ['liftCodRestriction', 'gateway.liftCodRestriction(']] as const)
        .every(([name, call]) => {
            const span = controllerHandler(name);
            const load = span.indexOf('loadOr404(');
            const current = span.indexOf('gateway.codRestriction(');
            const write = span.indexOf(call);
            return load !== -1 && current !== -1 && write !== -1 && load < current && current < write;
        }));

t.assert('the read handler 404s before it delegates', () => {
    const span = controllerHandler('codRestriction');
    const load = span.indexOf('loadOr404(');
    const call = span.indexOf('gateway.codRestriction(');
    return load !== -1 && call !== -1 && load < call;
});

t.assert('every delegated COD path exists in jovi-mall’s admin user router', () => {
    const router = read(JOVI, 'modules', 'users', 'admin-user.routes.ts');
    return router.includes("router.get('/:userId/cod-restriction'")
        && router.includes("router.put('/:userId/cod-restriction'");
});

/**
 * The user detail carries the restriction on the CUSTOMER profile, so the dashboard can
 * badge an account without a second call. Field by field, never the whole sub-document —
 * and on the customer source only: an agency's restriction is shown on the agency detail.
 */
t.assert('the customer profile projects the restriction field by field, never whole', () => {
    const table = ROLE_REPO.slice(ROLE_REPO.indexOf('const ROLE_SOURCES'));
    const customer = table.slice(table.indexOf('customer: {'), table.indexOf('vendor: {'));
    return ['reason', 'restricted_at', 'restricted_by_user_id', 'restricted_by_source', 'restricted_by_name']
        .every((field) => customer.includes(`'cod_restriction.${field}': 1`))
        && !/['"]?cod_restriction['"]?\s*:\s*1/.test(ROLE_REPO);
});

t.assert('...and no other role source projects it', () => {
    const table = ROLE_REPO.slice(ROLE_REPO.indexOf('const ROLE_SOURCES'));
    const others = table.slice(table.indexOf('vendor: {'), table.indexOf('});'));
    return !others.includes('cod_restriction');
});

t.assert('the profile maps it through toCodRestrictionDto, for the customer role only', () =>
    /role === 'customer'\s*\?\s*\{\s*codRestriction: toCodRestrictionDto\(document\.cod_restriction\)\s*\}/
        .test(ROLE_REPO));

t.assert('absent, null and unstamped all read as not restricted', () =>
    toCodRestrictionDto(undefined) === null
    && toCodRestrictionDto(null) === null
    && toCodRestrictionDto({}) === null
    && toCodRestrictionDto({ reason: 'stale', restricted_at: null }) === null);

// ─────────────────────────────────────────────────────────────────────────────
t.section('6c. Team members (TEAM-ACCOUNTS-PLAN WP-12) — routes, permission, body, memberships');

const TEAM_ROUTES = routeManifest().filter((route) => route.fullPath.startsWith('/api/v1/team-members'));
const teamRoute = (verb: string) => TEAM_ROUTES.find((route) => route.fullPath === `/api/v1/team-members/:memberId/${verb}`);

t.assert('three routes: POST /team-members/:memberId/{suspend,reinstate,remove}, and nothing else', () =>
    TEAM_ROUTES.length === 3
    && ['suspend', 'reinstate', 'remove'].every((verb) => teamRoute(verb)?.method === 'post'));

t.assert('each is guarded by users.team.manage alone, and records its OWN audit action', () =>
    (['suspend', 'reinstate', 'remove'] as const).every((verb) => {
        const route = teamRoute(verb);
        return route !== undefined
            && route.access.kind === 'permission'
            && route.access.mode === 'all'
            && route.access.permissions.length === 1
            && route.access.permissions[0] === 'users.team.manage'
            && route.audit?.kind === 'records'
            && route.audit.actions.length === 1
            && route.audit.actions[0] === `users.team.${verb}`;
    }));

t.assert('the three actions are catalogued under users.team.manage, target user, delegated', () =>
    (['suspend', 'reinstate', 'remove'] as const).every((verb) => {
        const spec = auditSpec(`users.team.${verb}` as never);
        return spec.permission === 'users.team.manage' && spec.target === 'user' && spec.transport === 'delegated';
    }));

t.assert('users.team.manage is a destructive users write', () => {
    const spec = permissionSpec('users.team.manage');
    return spec.family === 'users' && spec.action === 'write' && spec.destructive === true && isSensitive(spec);
});

t.assert('tiers 1 and 2 hold it; Support does not', () =>
    new Set(TIER_GRANTS[1]).has('users.team.manage')
    && new Set(TIER_GRANTS[2]).has('users.team.manage')
    && !new Set(TIER_GRANTS[3]).has('users.team.manage'));

t.assert('allInFamily("users") does NOT sweep it in — tier 2 holds it by name', () =>
    !allInFamily('users').includes('users.team.manage')
    && readCode(SRC, 'modules', 'authorization', 'domain', 'tier-grants.ts').includes("'users.team.manage',"));

t.assert('the body: { reason } required, trimmed, 3–500, strict', () =>
    TeamMemberReasonSchema.safeParse({ reason: '  Leaked customer data  ' }).success
    && (TeamMemberReasonSchema.parse({ reason: '  Leaked customer data  ' }).reason === 'Leaked customer data')
    && !TeamMemberReasonSchema.safeParse({}).success
    && !TeamMemberReasonSchema.safeParse({ reason: 'ab' }).success
    && !TeamMemberReasonSchema.safeParse({ reason: 'x'.repeat(501) }).success
    && !TeamMemberReasonSchema.safeParse({ reason: 'Valid reason', memberId: '65f0000000000000000000e1' }).success);

t.assert('the body bounds match jovi-mall’s (3 / 500 in team-admin.ts)', () => {
    const jovi = readFileSync(join(JOVI, 'modules', 'team', 'domain', 'team-admin.ts'), 'utf8');
    return /ADMIN_TEAM_REASON_MIN = 3;/.test(jovi) && /ADMIN_TEAM_REASON_MAX = 500;/.test(jovi);
});

t.assert('the gateway posts to jovi-mall’s /team-members/:memberId/<verb> with { reason } only', () => {
    const gateway = readCode(SRC, 'modules', 'team', 'gateways', 'team.gateway.ts');
    return gateway.includes('path: `/team-members/${before.memberId}/${verb}`')
        && gateway.includes('body: { reason }')
        && gateway.includes('auditedAttempt(');
});

t.assert('...and jovi-mall serves exactly those three paths behind requireAdminCaller', () => {
    const routes = readFileSync(join(JOVI, 'modules', 'team', 'routes', 'admin-team.routes.ts'), 'utf8');
    const mount = readFileSync(join(JOVI, 'api', 'routes', 'internal-admin.routes.ts'), 'utf8');
    return ['suspend', 'reinstate', 'remove'].every((verb) => routes.includes(`router.post('/:id/${verb}'`))
        && mount.includes("router.use('/team-members', buildAdminTeamRouter([requireAdminCaller]));");
});

const MEMBERSHIP_ROW = {
    _id: new Types.ObjectId('65f0000000000000000000e1'),
    business_type: 'agency' as const,
    business_id: new Types.ObjectId('65f0000000000000000000e2'),
    user_id: new Types.ObjectId('65f0000000000000000000e3'),
    status: 'suspended' as const,
    is_member: true as const,
    roles: [
        { kind: 'preset' as const, key: 'dispatcher' },
        { kind: 'custom' as const, role_id: new Types.ObjectId('65f0000000000000000000e4') },
    ],
    joined_at: new Date('2026-11-01T08:00:00.000Z'),
    suspended_reason: 'admin' as const,
};

t.assert('a membership: business type / id / name, status, role labels, joinedAt, suspendedReason', () => {
    const dto = toTeamMembershipDto(
        MEMBERSHIP_ROW,
        new Map([['65f0000000000000000000e4', 'Night shift']]),
        new Map([['agency:65f0000000000000000000e2', 'Rapide Express']]),
    );
    return dto.memberId === '65f0000000000000000000e1'
        && dto.businessType === 'agency'
        && dto.businessId === '65f0000000000000000000e2'
        && dto.businessName === 'Rapide Express'
        && dto.status === 'suspended'
        && dto.roles.join('|') === 'Dispatcher|Night shift'
        && dto.joinedAt === '2026-11-01T08:00:00.000Z'
        && dto.suspendedReason === 'admin';
});

t.assert('...an active one carries no suspendedReason key, and a missing business name is null', () => {
    const dto = toTeamMembershipDto({ ...MEMBERSHIP_ROW, status: 'active', suspended_reason: null }, new Map(), new Map());
    return !('suspendedReason' in dto) && dto.businessName === null && dto.roles.join('|') === 'Dispatcher';
});

t.assert('the user detail carries teamMemberships from the team read repository', () => {
    const controller = readCode(SRC, 'modules', 'users', 'controllers', 'user.controller.ts');
    return controller.includes('loadUserMemberships(user._id)') && controller.includes('teamMemberships };');
});

// ─────────────────────────────────────────────────────────────────────────────
// §8 — the gateway DRIVEN, against a stand-in for jovi-mall and a stand-in audit store.
//
// Scanning cannot prove this part. The path, the method, the headers, the order of audit
// and call, and the error mapping are all runtime facts. So the real gateway runs through
// the real `platformRequest` and the real `auditedAttempt`. Two things are replaced:
//
//   - jovi-mall: an HTTP server on 127.0.0.1, on an ephemeral port, inside this process.
//     It records every request and answers whatever the scenario sets. No real jovi-mall
//     is involved.
//   - the audit store: `AuditLogModel` is swapped for a double on the module's exports. The
//     writer reads that export at CALL time (CommonJS), so the swap reaches it. If the swap
//     ever stopped working, the real model would throw "connection has not been opened" and
//     the success scenario below would fail. It cannot pass vacuously.
// ─────────────────────────────────────────────────────────────────────────────

const USER_ID = '65f0000000000000000000b7';
const STUB_SERVICE_TOKEN = 'stub-service-token-for-test-users';

const SUPPORT_ACTOR: AdminIdentity = {
    adminId: '65f0000000000000000000c3',
    sessionId: 'session-support-1',
    email: 'support.tester@example.test',
    displayName: 'Support Tester',
    tier: 3,
    status: 'active',
    mfaEnrolled: false,
    pendingMfaEnrolment: false,
    pendingActivation: false,
    authenticatedAt: new Date(),
    sessionExpiresAt: new Date(Date.now() + 3_600_000),
    authMethod: 'bearer',
    ip: '127.0.0.1',
};

function actorContext(requestId: string): ActorContext {
    return {
        method: 'POST',
        path: `/api/v1/users/${USER_ID}/bot-memory/reset`,
        requestId,
        ip: '127.0.0.1',
        userAgent: 'test-users',
        actor: SUPPORT_ACTOR,
    };
}

/** What the controller passes: the direct-read snapshot, used here for the row's label. */
const BEFORE = { email: 'amina@example.test', phone: null, status: 'active', suspendedReason: null };

interface CapturedRequest {
    method: string;
    url: string;
    headers: IncomingHttpHeaders;
    body: string;
}

type StubReply = { status: number; body: unknown } | 'drop';

const joviRequests: CapturedRequest[] = [];
const events: string[] = [];
let joviReply: StubReply = { status: 200, body: {} };

const stubJovi = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
        joviRequests.push({
            method: req.method ?? '',
            url: req.url ?? '',
            headers: req.headers,
            body: Buffer.concat(chunks).toString('utf8'),
        });
        events.push('jovi-mall:request');

        if (joviReply === 'drop') {
            // A connection that dies with no answer. Same shape as a crash or a
            // mid-flight network cut.
            req.socket.destroy();
            return;
        }
        res.writeHead(joviReply.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(joviReply.body));
    });
});

interface AuditWrite {
    op: 'create' | 'updateOne';
    doc: Record<string, unknown>;
}

const auditWrites: AuditWrite[] = [];
let auditStoreDown = false;

const auditDouble = {
    async create(docs: Record<string, unknown>[]) {
        if (auditStoreDown) throw new Error('audit store unreachable (test double)');
        events.push('audit:intent');
        const rows = docs.map((doc) => ({ ...doc, _id: new Types.ObjectId() }));
        for (const row of rows) auditWrites.push({ op: 'create', doc: row });
        return rows;
    },
    async updateOne(filter: Record<string, unknown>, update: { $set: Record<string, unknown> }) {
        events.push('audit:outcome');
        auditWrites.push({ op: 'updateOne', doc: { filter, ...update.$set } });
        return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
    },
};

const auditModelModule = require('../../src/modules/audit/models/audit-log.model') as {
    AuditLogModel: () => unknown;
};
auditModelModule.AuditLogModel = () => auditDouble;

interface Attempt {
    result: BotMemoryResetResult | null;
    error: AppError | null;
    thrown: unknown;
}

async function attemptReset(requestId: string, reason: string | null): Promise<Attempt> {
    joviRequests.length = 0;
    auditWrites.length = 0;
    events.length = 0;
    try {
        const result = await resetBotMemory(USER_ID, reason, BEFORE, actorContext(requestId));
        return { result, error: null, thrown: null };
    } catch (thrown) {
        return { result: null, error: thrown instanceof AppError ? thrown : null, thrown };
    }
}

const intentOf = (): Record<string, unknown> | undefined =>
    auditWrites.find((write) => write.op === 'create')?.doc;
const outcomeOf = (): Record<string, unknown> | undefined =>
    auditWrites.find((write) => write.op === 'updateOne')?.doc;

const platformEnvelope = (code: string, statusCode: number, category: string) => ({
    success: false,
    requestId: 'stub-request',
    error: { code, message: `stub ${code}`, statusCode, category },
});

/**
 * BR-028. A term that is not exactly an id must cost nothing: the resolver answers `[]`
 * before it reaches a collection. There is no platform connection in this suite, so a call
 * that DID query would reject. That is the second assertion, on a whole id.
 */
async function runProfileResolverChecks(): Promise<void> {
    t.section('2b. The profile-id resolver — only a whole id reaches the database');

    const notIds = ['ada', '670112', '665f1c2a', '"665f1c2a9b3e4a91c7d2e5f0"', 'zzzzzzzzzzzzzzzzzzzzzzzz'];
    const answers = await Promise.all(notIds.map((term) => findProfileOwners(term)));
    t.assert('a name, a phone part, a part of an id and a quoted id resolve to nothing, unqueried', () =>
        answers.every((owners) => Array.isArray(owners) && owners.length === 0));

    let queried = false;
    try {
        await findProfileOwners('66b0000000000000000000c3');
    } catch {
        queried = true;
    }
    t.assert('a whole id does go to the role collections', () => queried);

    // BR-029. The `user` kind's read has the same two halves: free for a non-id, real for an id.
    const exists = new UserReadRepository();
    const cheap = await Promise.all(notIds.map((term) => exists.existsById(term)));
    t.assert('existsById answers false for a non-id without a query', () => cheap.every((found) => found === false));

    let counted = false;
    try {
        await exists.existsById('66b0000000000000000000c3');
    } catch {
        counted = true;
    }
    t.assert('...and does go to `users` for a whole id', () => counted);
}

async function runDrivenChecks(): Promise<void> {
    await runProfileResolverChecks();

    await new Promise<void>((resolve) => stubJovi.listen(0, '127.0.0.1', resolve));
    const { port } = stubJovi.address() as AddressInfo;

    process.env.JOVI_MALL_BASE_URL = `http://127.0.0.1:${port}`;
    process.env.JOVI_MALL_SERVICE_TOKEN = STUB_SERVICE_TOKEN;
    resetEnvCache();
    resetPlatformClient();

    t.section('8. The bot-memory reset, driven through the real gateway');

    // ── Success ──────────────────────────────────────────────────────────────
    joviReply = {
        status: 200,
        body: {
            success: true,
            data: {
                userId: USER_ID,
                memoryEpoch: 4,
                resetAt: '2026-09-22T10:00:00.000Z',
                // Not in the contract. It must not travel past the gateway.
                internalNote: 'must not reach the dashboard',
            },
        },
    };
    const ok = await attemptReset('req-bot-ok', 'bot kept quoting a cancelled order');
    const call = joviRequests[0];

    t.assert('it succeeds against a jovi-mall that answers 200', () => ok.result !== null && ok.thrown === null);

    t.assert('jovi-mall is called exactly once', () => joviRequests.length === 1);

    t.assert('...with POST /api/internal/admin/users/:userId/bot-memory/reset', () =>
        call?.method === 'POST'
        && call.url === `/api/internal/admin/users/${USER_ID}/bot-memory/reset`);

    t.assert('...an empty JSON body — the reason stays in wi-admin’s audit', () => {
        if (!call) return false;
        const body = JSON.parse(call.body) as Record<string, unknown>;
        return Object.keys(body).length === 0;
    });

    t.assert('...the service token, the acting administrator and the correlation id', () =>
        call?.headers['x-service-token'] === STUB_SERVICE_TOKEN
        && call.headers['x-actor-id'] === SUPPORT_ACTOR.adminId
        && call.headers['x-actor-tier'] === '3'
        && call.headers['x-request-id'] === 'req-bot-ok');

    t.assert('the answer is exactly { userId, memoryEpoch, resetAt } — nothing else travels', () =>
        ok.result !== null
        && Object.keys(ok.result).sort().join(',') === 'memoryEpoch,resetAt,userId'
        && ok.result.userId === USER_ID
        && ok.result.memoryEpoch === 4
        && ok.result.resetAt === '2026-09-22T10:00:00.000Z');

    t.assert('the audit intent commits BEFORE jovi-mall is called, the outcome after', () =>
        events.join(' → ') === 'audit:intent → jovi-mall:request → audit:outcome');

    t.assert('the intent row names the action, the user, the actor and the reason', () => {
        const row = intentOf();
        return row !== undefined
            && row.action === 'users.bot_memory.reset'
            && row.status === 'attempted'
            && row.target_type === 'user'
            && row.target_id === USER_ID
            && row.target_label === 'amina@example.test'
            && String(row.actor_id) === SUPPORT_ACTOR.adminId
            && row.actor_tier === 3
            && row.correlation_id === 'req-bot-ok'
            && row.delegated === true
            && (row.payload as Record<string, unknown> | null)?.reason === 'bot kept quoting a cancelled order';
    });

    t.assert('...is not sensitive, and is a platform-actor row every tier can read', () => {
        const row = intentOf();
        return row?.sensitive === false && row.subject_class === 'platform_actor';
    });

    t.assert('the outcome is stamped succeeded, with the epoch and the instant as `after`', () => {
        const row = outcomeOf();
        const after = row?.after as Record<string, unknown> | null | undefined;
        return row !== undefined
            && row.status === 'succeeded'
            && (row.filter as Record<string, unknown>).status === 'attempted'
            && after?.memoryEpoch === 4
            && after.resetAt === '2026-09-22T10:00:00.000Z'
            && Object.keys(after).length === 2;
    });

    t.assert('...and `before` is null — the account itself did not change', () => outcomeOf()?.before === null);

    // ── No reason ────────────────────────────────────────────────────────────
    const quiet = await attemptReset('req-bot-quiet', null);

    t.assert('without a reason it still resets, and the row records `reason: null`', () =>
        quiet.result !== null
        && (intentOf()?.payload as Record<string, unknown> | null)?.reason === null);

    // ── jovi-mall refuses: an unknown user ───────────────────────────────────
    joviReply = { status: 404, body: platformEnvelope('USER_NOT_FOUND', 404, 'not_found') };
    const missing = await attemptReset('req-bot-404', null);

    t.assert('a jovi-mall 404 reaches the dashboard as a 404 PLATFORM_OPERATION_REJECTED', () =>
        missing.error?.statusCode === 404
        && missing.error.code === ERROR_CODES.PLATFORM_OPERATION_REJECTED);

    t.assert('...carrying jovi-mall’s own code in details.platformCode', () =>
        (missing.error?.details as Record<string, unknown> | undefined)?.platformCode === 'USER_NOT_FOUND');

    t.assert('...and the audit row is stamped failed, with that code', () => {
        const row = outcomeOf();
        return row?.status === 'failed' && row.platform_code === 'USER_NOT_FOUND' && row.outcome_status === 404;
    });

    // ── jovi-mall fails ──────────────────────────────────────────────────────
    joviReply = { status: 500, body: platformEnvelope('INTERNAL_ERROR', 500, 'internal') };
    const broken = await attemptReset('req-bot-500', null);

    t.assert('a jovi-mall 5xx is a 502 SERVICE_DEPENDENCY_UNAVAILABLE, not the caller’s fault', () =>
        broken.error?.statusCode === 502
        && broken.error.code === ERROR_CODES.SERVICE_DEPENDENCY_UNAVAILABLE
        && outcomeOf()?.status === 'failed');

    // ── jovi-mall unreachable ────────────────────────────────────────────────
    joviReply = 'drop';
    const dropped = await attemptReset('req-bot-drop', null);

    t.assert('a connection that dies unanswered is a 503 SERVICE_DEPENDENCY_UNAVAILABLE', () =>
        dropped.error?.statusCode === 503
        && dropped.error.code === ERROR_CODES.SERVICE_DEPENDENCY_UNAVAILABLE);

    t.assert('...and a POST is never retried — one request reached jovi-mall, not two', () =>
        joviRequests.length === 1 && outcomeOf()?.status === 'failed');

    // ── Fail-closed: the audit store is down ─────────────────────────────────
    joviReply = {
        status: 200,
        body: { success: true, data: { userId: USER_ID, memoryEpoch: 5, resetAt: '2026-09-22T10:05:00.000Z' } },
    };
    auditStoreDown = true;
    const unaudited = await attemptReset('req-bot-noaudit', null);
    auditStoreDown = false;

    t.assert('FAIL-CLOSED: when the audit intent cannot be written, the call fails', () =>
        unaudited.result === null && unaudited.thrown !== null);

    t.assert('...and jovi-mall is NEVER called — an unrecordable reset does not happen', () =>
        joviRequests.length === 0 && !events.includes('jovi-mall:request'));

    // ── Unconfigured ─────────────────────────────────────────────────────────
    delete process.env.JOVI_MALL_BASE_URL;
    delete process.env.JOVI_MALL_SERVICE_TOKEN;
    resetEnvCache();
    resetPlatformClient();
    const unconfigured = await attemptReset('req-bot-unconfigured', null);

    t.assert('with JOVI_MALL_BASE_URL unset it answers 503 and names the variable', () =>
        unconfigured.error?.statusCode === 503
        && unconfigured.error.code === ERROR_CODES.SERVICE_DEPENDENCY_UNAVAILABLE
        && unconfigured.error.message.includes('JOVI_MALL_BASE_URL'));

    // ─────────────────────────────────────────────────────────────────────────
    // §9 — the customer COD restriction, through the same two stand-ins.
    //
    // §8 ended by unconfiguring jovi-mall, so the stand-in is pointed at again first.
    // ─────────────────────────────────────────────────────────────────────────
    process.env.JOVI_MALL_BASE_URL = `http://127.0.0.1:${port}`;
    process.env.JOVI_MALL_SERVICE_TOKEN = STUB_SERVICE_TOKEN;
    resetEnvCache();
    resetPlatformClient();

    t.section('9. The customer COD restriction, driven through the real gateway');

    const COD_PATH = `/api/internal/admin/users/${USER_ID}/cod-restriction`;
    const CUSTOMER_ID = '65f0000000000000000000d9';
    const NOT_RESTRICTED: CodRestrictionReport = {
        subject: 'customer', subjectId: CUSTOMER_ID, userId: USER_ID, restricted: false, restriction: null,
    };
    const RESTRICTED: CodRestrictionReport = {
        subject: 'customer',
        subjectId: CUSTOMER_ID,
        userId: USER_ID,
        restricted: true,
        restriction: {
            reason: 'Refused three parcels without a reason',
            restrictedAt: '2026-10-10T09:30:00.000Z',
            restrictedByUserId: ADMIN_ACTOR.adminId,
            restrictedBySource: 'admin',
            restrictedByName: ADMIN_ACTOR.displayName,
        },
    };

    // ── Restrict ─────────────────────────────────────────────────────────────
    joviReply = {
        status: 200,
        body: {
            success: true,
            data: {
                ...RESTRICTED,
                restriction: { ...RESTRICTED.restriction, internalNote: 'must not reach the dashboard' },
                // Not in the contract either. Neither level may travel past the gateway.
                internalNote: 'must not reach the dashboard',
            },
        },
    };
    const restricted = await attemptCod('req-cod-restrict', (context) =>
        restrictCod(USER_ID, 'Refused three parcels without a reason', BEFORE, NOT_RESTRICTED, context));
    const restrictCall = joviRequests[0];

    t.assert('restricting succeeds against a jovi-mall that answers 200', () =>
        restricted.result !== null && restricted.thrown === null);

    t.assert('jovi-mall is called exactly once, with PUT /api/internal/admin/users/:userId/cod-restriction', () =>
        joviRequests.length === 1 && restrictCall?.method === 'PUT' && restrictCall.url === COD_PATH);

    t.assert('...carrying exactly { restricted: true, reason } — the direction comes from the route', () => {
        if (!restrictCall) return false;
        const body = JSON.parse(restrictCall.body) as Record<string, unknown>;
        return Object.keys(body).sort().join(',') === 'reason,restricted'
            && body.restricted === true
            && body.reason === 'Refused three parcels without a reason';
    });

    t.assert('...the service token, the acting administrator and the correlation id', () =>
        restrictCall?.headers['x-service-token'] === STUB_SERVICE_TOKEN
        && restrictCall.headers['x-actor-id'] === ADMIN_ACTOR.adminId
        && restrictCall.headers['x-actor-tier'] === '2'
        && restrictCall.headers['x-request-id'] === 'req-cod-restrict');

    t.assert('the answer is the five-field report and the five-field restriction — nothing else travels', () => {
        const report = restricted.result;
        return report !== null
            && Object.keys(report).sort().join(',') === 'restricted,restriction,subject,subjectId,userId'
            && report.subject === 'customer'
            && report.subjectId === CUSTOMER_ID
            && report.userId === USER_ID
            && report.restricted === true
            && report.restriction !== null
            && Object.keys(report.restriction).sort().join(',')
                === 'reason,restrictedAt,restrictedByName,restrictedBySource,restrictedByUserId'
            && report.restriction.restrictedAt === '2026-10-10T09:30:00.000Z';
    });

    t.assert('the audit intent commits BEFORE jovi-mall is called, the outcome after', () =>
        events.join(' → ') === 'audit:intent → jovi-mall:request → audit:outcome');

    t.assert('the intent row names users.cod.restrict, the user, the actor and the reason', () => {
        const row = intentOf();
        return row !== undefined
            && row.action === 'users.cod.restrict'
            && row.status === 'attempted'
            && row.target_type === 'user'
            && row.target_id === USER_ID
            && row.target_label === 'amina@example.test'
            && String(row.actor_id) === ADMIN_ACTOR.adminId
            && row.actor_tier === 2
            && row.correlation_id === 'req-cod-restrict'
            && row.delegated === true
            && (row.payload as Record<string, unknown> | null)?.reason === 'Refused three parcels without a reason';
    });

    t.assert('the outcome is succeeded, and the diff is one key wide: codRestricted false → true', () => {
        const row = outcomeOf();
        const before = row?.before as Record<string, unknown> | null | undefined;
        const after = row?.after as Record<string, unknown> | null | undefined;
        return row !== undefined
            && row.status === 'succeeded'
            && before !== null && before !== undefined
            && after !== null && after !== undefined
            && Object.keys(before).join(',') === 'codRestricted'
            && Object.keys(after).join(',') === 'codRestricted'
            && before.codRestricted === false
            && after.codRestricted === true;
    });

    // ── Lift ─────────────────────────────────────────────────────────────────
    joviReply = { status: 200, body: { success: true, data: NOT_RESTRICTED } };
    const lifted = await attemptCod('req-cod-lift', (context) =>
        liftCodRestriction(USER_ID, 'Customer explained; parcels were damaged', BEFORE, RESTRICTED, context));
    const liftCall = joviRequests[0];

    t.assert('lifting calls the SAME endpoint, once, with exactly { restricted: false, reason }', () => {
        if (joviRequests.length !== 1 || !liftCall) return false;
        const body = JSON.parse(liftCall.body) as Record<string, unknown>;
        return liftCall.method === 'PUT'
            && liftCall.url === COD_PATH
            && Object.keys(body).sort().join(',') === 'reason,restricted'
            && body.restricted === false
            && body.reason === 'Customer explained; parcels were damaged';
    });

    t.assert('...and answers a report with `restricted: false` and `restriction: null`', () =>
        lifted.result !== null && lifted.result.restricted === false && lifted.result.restriction === null);

    t.assert('it is recorded as users.cod.unrestrict — its OWN action, with the lift’s reason', () => {
        const row = intentOf();
        return row?.action === 'users.cod.unrestrict'
            && (row.payload as Record<string, unknown> | null)?.reason === 'Customer explained; parcels were damaged';
    });

    t.assert('...and its diff reads the other way: codRestricted true → false', () => {
        const row = outcomeOf();
        return row?.status === 'succeeded'
            && (row.before as Record<string, unknown> | null)?.codRestricted === true
            && (row.after as Record<string, unknown> | null)?.codRestricted === false;
    });

    // ── jovi-mall refuses: already in that state ─────────────────────────────
    joviReply = { status: 409, body: platformEnvelope('COD_RESTRICTION_UNCHANGED', 409, 'conflict') };
    const unchanged = await attemptCod('req-cod-409', (context) =>
        restrictCod(USER_ID, 'Refused three parcels without a reason', BEFORE, RESTRICTED, context));

    t.assert('an already-restricted customer is a 409 PLATFORM_OPERATION_REJECTED', () =>
        unchanged.error?.statusCode === 409
        && unchanged.error.code === ERROR_CODES.PLATFORM_OPERATION_REJECTED);

    t.assert('...carrying COD_RESTRICTION_UNCHANGED in details.platformCode', () =>
        (unchanged.error?.details as Record<string, unknown> | undefined)?.platformCode
            === 'COD_RESTRICTION_UNCHANGED');

    t.assert('...the audit row is stamped failed with that code, and the PUT is not retried', () => {
        const row = outcomeOf();
        return joviRequests.length === 1
            && row?.status === 'failed'
            && row.platform_code === 'COD_RESTRICTION_UNCHANGED'
            && row.outcome_status === 409;
    });

    // ── The read ─────────────────────────────────────────────────────────────
    joviReply = { status: 200, body: { success: true, data: RESTRICTED } };
    const readBack = await attemptCod('req-cod-read', (context) => codRestriction(USER_ID, context));

    t.assert('the read is a GET on the same path, and answers the report', () =>
        joviRequests.length === 1
        && joviRequests[0].method === 'GET'
        && joviRequests[0].url === COD_PATH
        && readBack.result?.restricted === true
        && readBack.result.restriction?.reason === 'Refused three parcels without a reason');

    t.assert('...and writes NO audit row — a read is not an action', () => auditWrites.length === 0);

    /**
     * The account that is not a customer. jovi-mall answers this on the READ, which is the
     * first thing both write handlers do — so the dashboard meets it before any audit row.
     */
    joviReply = { status: 404, body: platformEnvelope('AUTH_PROFILE_NOT_FOUND', 404, 'not_found') };
    const noProfile = await attemptCod('req-cod-noprofile', (context) => codRestriction(USER_ID, context));

    t.assert('an account with no customer profile is a 404 with AUTH_PROFILE_NOT_FOUND in details.platformCode', () =>
        noProfile.error?.statusCode === 404
        && noProfile.error.code === ERROR_CODES.PLATFORM_OPERATION_REJECTED
        && (noProfile.error.details as Record<string, unknown> | undefined)?.platformCode
            === 'AUTH_PROFILE_NOT_FOUND'
        && auditWrites.length === 0);

    // ── Fail-closed: the audit store is down ─────────────────────────────────
    joviReply = { status: 200, body: { success: true, data: RESTRICTED } };
    auditStoreDown = true;
    const unrecorded = await attemptCod('req-cod-noaudit', (context) =>
        restrictCod(USER_ID, 'Refused three parcels without a reason', BEFORE, NOT_RESTRICTED, context));
    // Counted here: the next attempt clears the capture before it runs.
    const callsWhileRestricting = joviRequests.length;
    const unrecordedLift = await attemptCod('req-cod-noaudit-lift', (context) =>
        liftCodRestriction(USER_ID, 'Customer explained; parcels were damaged', BEFORE, RESTRICTED, context));
    const callsWhileLifting = joviRequests.length;
    auditStoreDown = false;

    t.assert('FAIL-CLOSED: with the audit store down, a restriction fails and jovi-mall is never called', () =>
        unrecorded.result === null && unrecorded.thrown !== null && callsWhileRestricting === 0);

    t.assert('...and so does a lift — an unrecordable change does not happen in either direction', () =>
        unrecordedLift.result === null && unrecordedLift.thrown !== null && callsWhileLifting === 0);

    // ─────────────────────────────────────────────────────────────────────────
    // §10 — the team-member verbs (TEAM-ACCOUNTS-PLAN WP-12), through the same stand-ins.
    // ─────────────────────────────────────────────────────────────────────────
    t.section('10. Team-member suspend / reinstate / remove, driven through the real gateway');

    const MEMBER: TeamMemberSnapshot = {
        memberId: '65f0000000000000000000f1',
        userId: '65f0000000000000000000f2',
        displayName: 'Dina Dispatcher',
        businessType: 'agency',
        businessId: '65f0000000000000000000f3',
        businessName: 'Rapide Express',
        status: 'active',
        suspendedReason: null,
    };
    const TEAM_PATH = (verb: string) => `/api/internal/admin/team-members/${MEMBER.memberId}/${verb}`;

    joviReply = {
        status: 200,
        body: { success: true, data: { id: MEMBER.memberId, status: 'suspended', suspension: { reason: 'admin', bySource: 'admin', byName: 'Admin Tester' } } },
    };
    const suspended = await attemptCod('req-team-suspend', (context) =>
        suspendTeamMember('Leaked customer addresses', MEMBER, context));
    const suspendCall = joviRequests[0];

    t.assert('suspend: one POST to /api/internal/admin/team-members/:id/suspend with exactly { reason }', () => {
        if (joviRequests.length !== 1 || !suspendCall) return false;
        const body = JSON.parse(suspendCall.body) as Record<string, unknown>;
        return suspendCall.method === 'POST' && suspendCall.url === TEAM_PATH('suspend')
            && Object.keys(body).join(',') === 'reason' && body.reason === 'Leaked customer addresses';
    });

    t.assert('...with the service token and the acting administrator in the headers', () =>
        suspendCall?.headers['x-service-token'] === STUB_SERVICE_TOKEN
        && suspendCall.headers['x-actor-id'] === ADMIN_ACTOR.adminId
        && suspendCall.headers['x-request-id'] === 'req-team-suspend'
        && suspended.result?.status === 'suspended');

    t.assert('FAIL-CLOSED order: the audit intent commits BEFORE jovi-mall is called', () =>
        events.join(' → ') === 'audit:intent → jovi-mall:request → audit:outcome');

    t.assert('the intent: users.team.suspend, target the PERSON, the business as related target, member + reason in payload', () => {
        const row = intentOf();
        const payload = row?.payload as Record<string, unknown> | null | undefined;
        return row !== undefined
            && row.action === 'users.team.suspend'
            && row.target_type === 'user'
            && row.target_id === MEMBER.userId
            && row.target_label === 'Dina Dispatcher'
            && row.related_target_type === 'agency'
            && row.related_target_id === MEMBER.businessId
            && row.delegated === true
            && row.sensitive === true
            && payload?.memberId === MEMBER.memberId
            && payload.businessName === 'Rapide Express'
            && payload.reason === 'Leaked customer addresses';
    });

    t.assert('the outcome diff: status active → suspended, suspendedReason null → admin', () => {
        const row = outcomeOf();
        const before = row?.before as Record<string, unknown> | null | undefined;
        const after = row?.after as Record<string, unknown> | null | undefined;
        return row?.status === 'succeeded' && before?.status === 'active' && before.suspendedReason === null
            && after?.status === 'suspended' && after.suspendedReason === 'admin';
    });

    joviReply = { status: 200, body: { success: true, data: { id: MEMBER.memberId, status: 'active', suspension: null } } };
    await attemptCod('req-team-reinstate', (context) =>
        reinstateTeamMember('Report was mistaken', { ...MEMBER, status: 'suspended', suspendedReason: 'admin' }, context));
    t.assert('reinstate posts to …/reinstate and records users.team.reinstate', () =>
        joviRequests[0]?.url === TEAM_PATH('reinstate') && intentOf()?.action === 'users.team.reinstate');

    joviReply = { status: 200, body: { success: true, data: { id: MEMBER.memberId, status: 'removed', ended: { reason: 'admin_removed' } } } };
    await attemptCod('req-team-remove', (context) => removeTeamMember('Contract ended', MEMBER, context));
    t.assert('remove posts to …/remove, records users.team.remove, and the after names admin_removed', () =>
        joviRequests[0]?.url === TEAM_PATH('remove') && intentOf()?.action === 'users.team.remove'
        && (outcomeOf()?.after as Record<string, unknown> | null)?.endedReason === 'admin_removed');

    // jovi-mall refuses an OWNER's suspension: the code AND its details must reach the dashboard.
    joviReply = {
        status: 409,
        body: {
            success: false,
            requestId: 'stub-request',
            error: {
                code: 'TEAM_MEMBER_STATUS_CONFLICT', statusCode: 409, category: 'conflict',
                message: 'This suspension was not made by an administrator, so it cannot be lifted here',
                details: { status: 'suspended', suspendedReason: 'owner' },
            },
        },
    };
    const ownerSuspension = await attemptCod('req-team-409', (context) =>
        reinstateTeamMember('Trying anyway', { ...MEMBER, status: 'suspended', suspendedReason: 'owner' }, context));
    const refusalDetails = ownerSuspension.error?.details as Record<string, unknown> | undefined;

    t.assert('reinstating an OWNER suspension: 409 PLATFORM_OPERATION_REJECTED, platformCode TEAM_MEMBER_STATUS_CONFLICT', () =>
        ownerSuspension.error?.statusCode === 409
        && ownerSuspension.error.code === ERROR_CODES.PLATFORM_OPERATION_REJECTED
        && refusalDetails?.platformCode === 'TEAM_MEMBER_STATUS_CONFLICT');

    t.assert('...with jovi-mall’s details (status, suspendedReason) kept, and the row stamped failed', () =>
        refusalDetails?.status === 'suspended' && refusalDetails.suspendedReason === 'owner'
        && outcomeOf()?.status === 'failed' && outcomeOf()?.platform_code === 'TEAM_MEMBER_STATUS_CONFLICT');

    joviReply = { status: 200, body: { success: true, data: { id: MEMBER.memberId, status: 'suspended' } } };
    auditStoreDown = true;
    const teamUnaudited = await attemptCod('req-team-noaudit', (context) => suspendTeamMember('Leaked customer addresses', MEMBER, context));
    const callsWithoutAudit = joviRequests.length;
    auditStoreDown = false;

    t.assert('FAIL-CLOSED: with the audit store down the suspend fails and jovi-mall is NEVER called', () =>
        teamUnaudited.result === null && teamUnaudited.thrown !== null && callsWithoutAudit === 0);

    // ─────────────────────────────────────────────────────────────────────────
    // §11 — staff block a role closure (jovi-mall O-21, 4032ca7): the `team_members` BLOCKER
    // on a 422 ROLE_CLOSURE_BLOCKED, not a 409 (TEAM_MEMBERS_REMAIN is account closure's now).
    // ─────────────────────────────────────────────────────────────────────────
    t.section('11. Role closure refused while staff remain — the team_members blocker reaches the screen');

    joviReply = {
        status: 422,
        body: {
            success: false,
            requestId: 'stub-request',
            error: {
                code: 'ROLE_CLOSURE_BLOCKED', statusCode: 422, category: 'business_rule',
                message: 'This role cannot be closed yet',
                details: { role: 'agency', blockers: [{ code: 'team_members', count: 3 }] },
            },
        },
    };
    const staffRemain = await attemptCod('req-closure-team', (context) =>
        requestRoleClosure(USER_ID, 'agency', 'Owner asked to close the agency', BEFORE, context));
    const remainDetails = staffRemain.error?.details as Record<string, unknown> | undefined;
    const blockersOf = (details: Record<string, unknown> | undefined) =>
        (details?.blockers ?? []) as Array<{ code?: string; count?: number }>;

    t.assert('the closure request reached jovi-mall once, at /users/:userId/roles/agency/closure', () =>
        joviRequests.length === 1 && joviRequests[0].url === `/api/internal/admin/users/${USER_ID}/roles/agency/closure`);

    t.assert('it answers 422 PLATFORM_OPERATION_REJECTED with details.platformCode ROLE_CLOSURE_BLOCKED', () =>
        staffRemain.error?.statusCode === 422
        && staffRemain.error.code === ERROR_CODES.PLATFORM_OPERATION_REJECTED
        && remainDetails?.platformCode === 'ROLE_CLOSURE_BLOCKED');

    t.assert('...and details.blockers carries { code: team_members, count } through the gateway', () =>
        remainDetails?.role === 'agency'
        && blockersOf(remainDetails).some((b) => b.code === 'team_members' && b.count === 3));

    t.assert('...and wi-admin’s own boundary keeps it too: business_rule category, blockers projected', () => {
        const category = categoryFor(ERROR_CODES.PLATFORM_OPERATION_REJECTED, 422);
        const projected = projectDetails(category, remainDetails);
        return category === 'business_rule' && projected?.platformCode === 'ROLE_CLOSURE_BLOCKED'
            && blockersOf(projected).some((b) => b.code === 'team_members' && b.count === 3);
    });

    t.assert('...the audit row is users.close.request, stamped failed with that code', () =>
        intentOf()?.action === 'users.close.request'
        && outcomeOf()?.status === 'failed' && outcomeOf()?.platform_code === 'ROLE_CLOSURE_BLOCKED');

    t.assert('team_members is a real jovi-mall blocker code (role-closure.types.ts), passed through un-enumerated here', () =>
        readFileSync(join(JOVI, 'modules', 'role-closure', 'role-closure.types.ts'), 'utf8').includes("'team_members'")
        && !/team_members['"]/.test(readCode(SRC, 'modules', 'users', 'gateways', 'user.gateway.ts')));
}

/** §9's actor: an Admin. Support does not hold `users.cod.restrict`. */
const ADMIN_ACTOR: AdminIdentity = {
    ...SUPPORT_ACTOR,
    adminId: '65f0000000000000000000a2',
    sessionId: 'session-admin-1',
    email: 'admin.tester@example.test',
    displayName: 'Admin Tester',
    tier: 2,
};

interface CodAttempt<T> {
    result: T | null;
    error: AppError | null;
    thrown: unknown;
}

/** §8's `attemptReset`, generalised over the call: reset the captures, run, catch. */
async function attemptCod<T>(
    requestId: string,
    run: (context: ActorContext) => Promise<T>,
): Promise<CodAttempt<T>> {
    joviRequests.length = 0;
    auditWrites.length = 0;
    events.length = 0;
    try {
        const result = await run({
            method: 'PUT',
            path: `/api/v1/users/${USER_ID}/cod-restriction`,
            requestId,
            ip: '127.0.0.1',
            userAgent: 'test-users',
            actor: ADMIN_ACTOR,
        });
        return { result, error: null, thrown: null };
    } catch (thrown) {
        return { result: null, error: thrown instanceof AppError ? thrown : null, thrown };
    }
}

runDrivenChecks()
    .then(() => {
        stubJovi.close();
        process.exit(t.finish());
    })
    .catch((error) => {
        console.error('\n❌ test:users failed to run\n', error);
        stubJovi.close();
        process.exit(1);
    });
