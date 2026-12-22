import { ObjectId } from 'mongodb';

/**
 * Team accounts as an administrator sees them (jovi-mall TEAM-ACCOUNTS-PLAN § WP-12) — the PURE
 * half: the stored row's shape, the seat rule, the preset labels, and the wire DTOs. No database;
 * `test:vendors` / `test:agencies` / `test:users` drive every function here.
 *
 * ── What is never on the wire ───────────────────────────────────────────────────
 * `invite.token_hash` is the digest of an invitation credential. The repository's projection
 * does not name it, and these DTOs are built field by field, so it cannot arrive by a spread.
 * The invited ADDRESS is not shown either: an administrator acting on a business needs to see
 * that a seat is held by a pending invitation and until when, not whom the owner invited.
 */

export const TEAM_BUSINESS_TYPES = ['vendor', 'agency'] as const;
export type TeamBusinessType = (typeof TEAM_BUSINESS_TYPES)[number];

/** jovi-mall `team-member.model.ts` (`TEAM_MEMBER_STATUSES`). */
export type TeamMemberStatus = 'invited' | 'active' | 'suspended' | 'removed';

export interface TeamMemberReadModel {
    _id: ObjectId;
    business_type: TeamBusinessType;
    business_id: ObjectId;
    user_id?: ObjectId | null;
    status: TeamMemberStatus;
    is_member?: true;
    roles?: Array<{ kind: 'preset' | 'custom'; key?: string | null; role_id?: ObjectId | null }>;
    scope?: { all?: boolean; locations?: unknown[]; include_unlocated?: boolean } | null;
    /** Projected sub-fields only: `channel`, `address`, `expires_at` — never `token_hash`. */
    invite?: { channel?: string | null; address?: string | null; expires_at?: Date | null } | null;
    display_name?: string | null;
    joined_at?: Date | null;
    suspended_at?: Date | null;
    suspended_reason?: 'owner' | 'plan_quota' | 'admin' | null;
    suspended_by_source?: string | null;
    suspended_by_name?: string | null;
    ended_at?: Date | null;
    ended_reason?: string | null;
    created_at?: Date;
    updated_at?: Date;
}

/**
 * The English preset labels, restated from jovi-mall `team/domain/team-presets.ts` (the `en`
 * label of each). `test:vendors` reads that file as text and fails when a key or a label drifts,
 * the same way `test:data-access` guards the copied collection names.
 */
export const PRESET_LABELS: Readonly<Record<TeamBusinessType, Readonly<Record<string, string>>>> = Object.freeze({
    vendor: Object.freeze({
        manager: 'Manager',
        order_handler: 'Order handler',
        catalog_editor: 'Catalog editor',
        accountant: 'Accountant',
        support: 'Support',
    }),
    agency: Object.freeze({
        manager: 'Manager',
        dispatcher: 'Dispatcher',
        warehouse: 'Warehouse clerk',
        accountant: 'Accountant',
        support: 'Support',
    }),
});

/** jovi-mall's lazy-expiry rule: an `invited` row is live until `invite.expires_at` (exclusive). */
export function isInvitationLive(row: Pick<TeamMemberReadModel, 'status' | 'invite'>, now: Date): boolean {
    const expires = row.invite?.expires_at;
    return row.status === 'invited' && !!expires && new Date(expires).getTime() > now.getTime();
}

/**
 * The seat rule — jovi-mall's `teamMemberRepository.countSeats`: members holding a seat
 * (`active` + `suspended`, i.e. `is_member: true`) plus LIVE invitations. The owner holds none.
 * Pure over rows, for the suites; the repository counts the same two filters in Mongo.
 */
export function countSeats(rows: ReadonlyArray<Pick<TeamMemberReadModel, 'status' | 'is_member' | 'invite'>>, now: Date): {
    members: number;
    pendingInvites: number;
    used: number;
} {
    const members = rows.filter((row) => row.is_member === true).length;
    const pendingInvites = rows.filter((row) => isInvitationLive(row, now)).length;
    return { members, pendingInvites, used: members + pendingInvites };
}

/** The two Mongo filters behind `countSeats`, so repository and pure rule cannot drift. */
export function seatFilters(businessType: TeamBusinessType, businessId: ObjectId, now: Date) {
    const base = { business_type: businessType, business_id: businessId };
    return {
        members: { ...base, is_member: true },
        pendingInvites: { ...base, status: 'invited', 'invite.expires_at': { $gt: now } },
    };
}

/** The labels of a member's roles: the preset's English label, the custom role's name. */
export function roleLabelsOf(
    row: Pick<TeamMemberReadModel, 'business_type' | 'roles'>,
    customNames: ReadonlyMap<string, string>,
): string[] {
    const labels: string[] = [];
    for (const role of row.roles ?? []) {
        if (role.kind === 'preset' && role.key) {
            labels.push(PRESET_LABELS[row.business_type]?.[role.key] ?? role.key);
        } else if (role.kind === 'custom' && role.role_id) {
            const name = customNames.get(role.role_id.toString());
            if (name) labels.push(name);
        }
    }
    return labels;
}

/** Every custom-role id a page of rows names, de-duplicated. */
export function customRoleIdsOf(rows: ReadonlyArray<Pick<TeamMemberReadModel, 'roles'>>): ObjectId[] {
    const seen = new Map<string, ObjectId>();
    for (const row of rows) {
        for (const role of row.roles ?? []) {
            if (role.kind === 'custom' && role.role_id) seen.set(role.role_id.toString(), role.role_id);
        }
    }
    return [...seen.values()];
}

function toIso(value: Date | null | undefined): string | null {
    if (!value) return null;
    return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export interface TeamMemberDto {
    id: string;
    userId: string | null;
    displayName: string | null;
    status: TeamMemberStatus;
    /** `invited` rows only: false once the invitation has expired (it then holds no seat). */
    invitationLive: boolean | null;
    roles: string[];
    scopeSummary: { all: boolean; locations: number; includeUnlocated: boolean };
    joinedAt: string | null;
    /** Present only while `suspended`: `owner` · `plan_quota` · `admin`. */
    suspendedReason?: 'owner' | 'plan_quota' | 'admin' | null;
    /** Present only while `suspended`. */
    suspension?: { at: string | null; bySource: string | null; byName: string | null };
    /** `invited` rows only — the channel, the invited address (O-23) and the expiry. */
    invite: { channel: string | null; address: string | null; expiresAt: string | null } | null;
}

export function toTeamMemberDto(row: TeamMemberReadModel, customNames: ReadonlyMap<string, string>, now: Date): TeamMemberDto {
    const scope = row.scope ?? {};
    const suspended = row.status === 'suspended';
    return {
        id: row._id.toString(),
        userId: row.user_id ? row.user_id.toString() : null,
        displayName: row.display_name ?? null,
        status: row.status,
        invitationLive: row.status === 'invited' ? isInvitationLive(row, now) : null,
        roles: roleLabelsOf(row, customNames),
        scopeSummary: {
            all: scope.all === true,
            locations: Array.isArray(scope.locations) ? scope.locations.length : 0,
            includeUnlocated: scope.include_unlocated === true,
        },
        joinedAt: toIso(row.joined_at),
        ...(suspended
            ? {
                  suspendedReason: row.suspended_reason ?? null,
                  suspension: {
                      at: toIso(row.suspended_at),
                      bySource: row.suspended_by_source ?? null,
                      byName: row.suspended_by_name ?? null,
                  },
              }
            : {}),
        invite: row.status === 'invited'
            ? { channel: row.invite?.channel ?? null, address: row.invite?.address ?? null, expiresAt: toIso(row.invite?.expires_at) }
            : null,
    };
}

/** The `team` block on a vendor / agency detail. */
export interface TeamBlockDto {
    seatsUsed: number;
    /** Of which, invitations not yet accepted (and not expired). */
    pendingInvites: number;
    /**
     * The current plan's `max_team_members`. `null` when the business has NO active plan
     * ("never subscribed" — jovi-mall would create the free tier on the owner's next action;
     * an administrator's read must not), never a guess.
     */
    seatLimit: number | null;
    planCode: string | null;
    /** Every row that is not `removed`, oldest member first (invitations last). */
    members: TeamMemberDto[];
    /** True when the roster was cut at {@link TEAM_PANEL_LIMIT} rows. */
    truncated: boolean;
}

/** The roster is bounded by the plan (50 seats at most today); this is the backstop. */
export const TEAM_PANEL_LIMIT = 200;

export function toTeamBlock(input: {
    rows: TeamMemberReadModel[];
    customNames: ReadonlyMap<string, string>;
    seats: { used: number; pendingInvites: number };
    plan: { code: string | null; maxTeamMembers: number | null } | null;
    now: Date;
}): TeamBlockDto {
    return {
        seatsUsed: input.seats.used,
        pendingInvites: input.seats.pendingInvites,
        seatLimit: input.plan ? input.plan.maxTeamMembers ?? 0 : null,
        planCode: input.plan?.code ?? null,
        members: input.rows.slice(0, TEAM_PANEL_LIMIT).map((row) => toTeamMemberDto(row, input.customNames, input.now)),
        truncated: input.rows.length > TEAM_PANEL_LIMIT,
    };
}

/** One entry of `teamMemberships` on a user detail — the businesses this person works in. */
export interface TeamMembershipDto {
    memberId: string;
    businessType: TeamBusinessType;
    businessId: string;
    businessName: string | null;
    status: TeamMemberStatus;
    roles: string[];
    joinedAt: string | null;
    suspendedReason?: 'owner' | 'plan_quota' | 'admin' | null;
}

export function toTeamMembershipDto(
    row: TeamMemberReadModel,
    customNames: ReadonlyMap<string, string>,
    businessNames: ReadonlyMap<string, string | null>,
): TeamMembershipDto {
    return {
        memberId: row._id.toString(),
        businessType: row.business_type,
        businessId: row.business_id.toString(),
        businessName: businessNames.get(`${row.business_type}:${row.business_id.toString()}`) ?? null,
        status: row.status,
        roles: roleLabelsOf(row, customNames),
        joinedAt: toIso(row.joined_at),
        ...(row.status === 'suspended' ? { suspendedReason: row.suspended_reason ?? null } : {}),
    };
}
