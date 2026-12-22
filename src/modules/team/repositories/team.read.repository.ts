import { Document, Filter, ObjectId } from 'mongodb';
import { Types } from 'mongoose';
import { COLLECTIONS } from '../../../infra/platform/collections';
import { PlatformReadRepository } from '../../../infra/platform/platform.repository';
import { AgencyReadRepository } from '../../agencies/repositories/agency.read.repository';
import { StoreReadRepository } from '../../vendors/repositories/store.read.repository';
import { PricingPlanReadRepository } from '../../billing/repositories/pricing-plan.read.repository';
import { SubscriberPlanReadRepository } from '../../billing/repositories/subscriber-plan.read.repository';
import {
    TEAM_PANEL_LIMIT,
    TeamBlockDto,
    TeamBusinessType,
    TeamMemberReadModel,
    TeamMembershipDto,
    customRoleIdsOf,
    seatFilters,
    toTeamBlock,
    toTeamMembershipDto,
} from '../read-models/team.dto';

/**
 * jovi-mall's `team_members` and `team_roles` (TEAM-ACCOUNTS-PLAN § 3.5), read directly — the
 * rule of this service (ADR-004 D-2): a roster is a RECORD. The three administrator verbs that
 * change a row are delegated (`gateways/team.gateway.ts`).
 *
 * ⚠ The projection is the lock on the invitation credential. `invite.token_hash` is NOT named:
 * dotted sub-field projection keeps exactly `invite.channel`, `invite.address` and
 * `invite.expires_at`. The address IS shown to support (owner decision O-23, 2026-12-01 — e.g.
 * "my invite never arrived"); the token digest never is.
 */
const MEMBER_PROJECTION = {
    _id: 1,
    business_type: 1,
    business_id: 1,
    user_id: 1,
    status: 1,
    is_member: 1,
    roles: 1,
    scope: 1,
    'invite.channel': 1,
    'invite.address': 1,
    'invite.expires_at': 1,
    display_name: 1,
    joined_at: 1,
    suspended_at: 1,
    suspended_reason: 1,
    suspended_by_source: 1,
    suspended_by_name: 1,
    ended_at: 1,
    ended_reason: 1,
    created_at: 1,
    updated_at: 1,
} as const;

/** Exported for `test:vendors`: the credential's digest is absent (the address is shown, O-23). */
export const TEAM_MEMBER_PROJECTION: Readonly<Record<string, 1>> = MEMBER_PROJECTION;

type MemberDoc = TeamMemberReadModel & Document;

export class TeamMemberReadRepository extends PlatformReadRepository<MemberDoc> {
    constructor() {
        super(COLLECTIONS.TEAM_MEMBER, MEMBER_PROJECTION);
    }

    async findById(memberId: string): Promise<TeamMemberReadModel | null> {
        if (!Types.ObjectId.isValid(memberId)) return null;
        return this.findOneBy({ _id: new ObjectId(memberId) } as Filter<MemberDoc>);
    }

    /**
     * Every row of one business that is not `removed` (served by jovi-mall's
     * `team_by_business_status_joined` index), at most `TEAM_PANEL_LIMIT + 1` so the caller can
     * say it truncated. Members by `joined_at`, oldest first; invitations after them.
     */
    async listForBusiness(businessType: TeamBusinessType, businessId: ObjectId): Promise<TeamMemberReadModel[]> {
        const rows = await this.findBy(
            {
                business_type: businessType,
                business_id: businessId,
                status: { $in: ['invited', 'active', 'suspended'] },
            } as Filter<MemberDoc>,
            { sort: { joined_at: 1, created_at: 1, _id: 1 }, limit: TEAM_PANEL_LIMIT + 1 },
        );
        return [...rows].sort((a, b) => {
            const aj = a.joined_at ? new Date(a.joined_at).getTime() : Number.POSITIVE_INFINITY;
            const bj = b.joined_at ? new Date(b.joined_at).getTime() : Number.POSITIVE_INFINITY;
            if (aj !== bj) return aj - bj;
            return new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime();
        });
    }

    /** jovi-mall's `countSeats`, the same two filters (`seatFilters`). */
    async countSeats(businessType: TeamBusinessType, businessId: ObjectId, now: Date): Promise<{ members: number; pendingInvites: number; used: number }> {
        const filters = seatFilters(businessType, businessId, now);
        const [members, pendingInvites] = await Promise.all([
            this.countBy(filters.members as Filter<MemberDoc>),
            this.countBy(filters.pendingInvites as Filter<MemberDoc>),
        ]);
        return { members, pendingInvites, used: members + pendingInvites };
    }

    /** A person's seats — `active` and `suspended` (served by `team_by_user_status`). */
    async listForUser(userId: ObjectId): Promise<TeamMemberReadModel[]> {
        return this.findBy(
            { user_id: userId, status: { $in: ['active', 'suspended'] } } as Filter<MemberDoc>,
            { sort: { joined_at: 1, _id: 1 }, limit: 100 },
        );
    }
}

interface TeamRoleDoc extends Document {
    _id: ObjectId;
    name: string;
}

export class TeamRoleReadRepository extends PlatformReadRepository<TeamRoleDoc> {
    constructor() {
        super(COLLECTIONS.TEAM_ROLE, { _id: 1, name: 1 });
    }

    async findNamesByIds(ids: ObjectId[]): Promise<Map<string, string>> {
        if (ids.length === 0) return new Map();
        const rows = await this.findBy({ _id: { $in: ids } } as Filter<TeamRoleDoc>, { limit: ids.length });
        return new Map(rows.map((row) => [row._id.toString(), row.name]));
    }
}

const members = new TeamMemberReadRepository();
const roles = new TeamRoleReadRepository();
const stores = new StoreReadRepository();
const agencies = new AgencyReadRepository();
const subscriptions = new SubscriberPlanReadRepository();
const plans = new PricingPlanReadRepository();

/**
 * The business's current plan limit — how wi-admin already resolves a plan: the `active`
 * `subscriber_plans` row (`findActiveForOwner`, NEVER jovi-mall's lazily-creating
 * `getActivePlan`), then its `pricing_plans` row, archived included. jovi-mall's
 * `getMaxTeamMembers` reads the same `max_team_members`, `0` when unset.
 */
async function planLimitOf(businessType: TeamBusinessType, businessId: string): Promise<{ code: string | null; maxTeamMembers: number | null } | null> {
    const active = await subscriptions.findActiveForOwner(businessType, businessId);
    if (!active) return null;
    const plan = await plans.findById(active.plan_id.toString());
    if (!plan) return { code: active.plan_code ?? null, maxTeamMembers: null };
    return { code: plan.code ?? active.plan_code ?? null, maxTeamMembers: plan.max_team_members ?? 0 };
}

/** The `team` block of a vendor or agency detail. */
export async function loadBusinessTeam(businessType: TeamBusinessType, businessId: string): Promise<TeamBlockDto> {
    const id = new ObjectId(businessId);
    const now = new Date();
    const [rows, seats, plan] = await Promise.all([
        members.listForBusiness(businessType, id),
        members.countSeats(businessType, id, now),
        planLimitOf(businessType, businessId),
    ]);
    const customNames = await roles.findNamesByIds(customRoleIdsOf(rows));
    return toTeamBlock({ rows, customNames, seats, plan, now });
}

/** The `teamMemberships` of a user detail — the businesses this person works in as staff. */
export async function loadUserMemberships(userId: ObjectId): Promise<TeamMembershipDto[]> {
    const rows = await members.listForUser(userId);
    if (rows.length === 0) return [];
    const vendorIds = rows.filter((row) => row.business_type === 'vendor').map((row) => row.business_id);
    const agencyIds = rows.filter((row) => row.business_type === 'agency').map((row) => row.business_id);
    const [customNames, vendorNames, agencyNames] = await Promise.all([
        roles.findNamesByIds(customRoleIdsOf(rows)),
        stores.findNamesByVendorIds(vendorIds),
        agencies.findBusinessNamesByIds(agencyIds),
    ]);
    const businessNames = new Map<string, string | null>([
        ...[...vendorNames].map(([id, name]) => [`vendor:${id}`, name] as [string, string | null]),
        ...[...agencyNames].map(([id, name]) => [`agency:${id}`, name] as [string, string | null]),
    ]);
    return rows.map((row) => toTeamMembershipDto(row, customNames, businessNames));
}

/** One member, for a delegated write's 404 and audit `before`. */
export async function findTeamMember(memberId: string): Promise<TeamMemberReadModel | null> {
    return members.findById(memberId);
}

/** The business name of one member's business (the audit label). */
export async function businessNameOf(businessType: TeamBusinessType, businessId: ObjectId): Promise<string | null> {
    if (businessType === 'vendor') return (await stores.findNamesByVendorIds([businessId])).get(businessId.toString()) ?? null;
    return (await agencies.findBusinessNamesByIds([businessId])).get(businessId.toString()) ?? null;
}
