import { platformRequest } from '../../../infra/platform/platform.client';
import { auditedAttempt } from '../../audit/domain/audit.writer';
import { ActorContext } from '../../audit/domain/audit-context';
import { AuditAction } from '../../audit/domain/audit.catalog';
import { TeamBusinessType } from '../read-models/team.dto';

/**
 * The administrator's team verbs, delegated to jovi-mall's
 * `POST /api/internal/admin/team-members/:memberId/{suspend,reinstate,remove}`
 * (TEAM-ACCOUNTS-PLAN § WP-12; contract in jovi-mall `api-doc/admin/internal-service-api.md`).
 *
 * ── Why delegated ───────────────────────────────────────────────────────────────
 * A member transition is a compare-and-set paired, in one jovi-mall transaction, with a history
 * row and — for agency staff — a `viewer.revoked` outbox row that cuts the person off the live
 * map; a removal also publishes `quota.capacity_freed`. Flipping `team_members.status` from here
 * would produce a suspension nothing else knew about.
 *
 * ── FAIL-CLOSED ─────────────────────────────────────────────────────────────────
 * `auditedAttempt` commits the `attempted` row BEFORE `platformRequest` runs and does not catch a
 * failure to write it — so with the audit store down, jovi-mall is never called (the
 * `users.close.request` posture). jovi-mall's refusal arrives through the client's pass-through
 * as `PLATFORM_OPERATION_REJECTED` with its status and `details.platformCode`
 * (`TEAM_MEMBER_STATUS_CONFLICT` · `TEAM_SEAT_LIMIT_REACHED` · `TEAM_MEMBER_NOT_FOUND`), and its
 * `details` (`status`, `suspendedReason`, `limit`, `used`) — all `conflict` / `not_found`, both
 * client-safe, so they reach the dashboard.
 */

export type TeamVerb = 'suspend' | 'reinstate' | 'remove';

const ACTION_OF: Readonly<Record<TeamVerb, AuditAction>> = Object.freeze({
    suspend: 'users.team.suspend',
    reinstate: 'users.team.reinstate',
    remove: 'users.team.remove',
});

/** What wi-admin knew about the member before the write — the audit `before` and the labels. */
export interface TeamMemberSnapshot {
    memberId: string;
    userId: string | null;
    displayName: string | null;
    businessType: TeamBusinessType;
    businessId: string;
    businessName: string | null;
    status: string;
    suspendedReason: string | null;
}

/** jovi-mall's answer: the member as the owner's team screen shows it (fields used here). */
export interface PlatformTeamMember {
    id: string;
    status: string;
    displayName?: string | null;
    roleLabels?: string[];
    suspension?: { at?: string | null; reason?: string | null; bySource?: string | null; byName?: string | null } | null;
    ended?: { at?: string | null; reason?: string | null; note?: string | null } | null;
    [key: string]: unknown;
}

function stateOf(snapshot: TeamMemberSnapshot): Record<string, unknown> {
    return { status: snapshot.status, suspendedReason: snapshot.suspendedReason };
}

function afterOf(result: PlatformTeamMember | null): Record<string, unknown> | null {
    if (!result || typeof result !== 'object') return null;
    return {
        status: result.status ?? null,
        suspendedReason: result.suspension?.reason ?? null,
        endedReason: result.ended?.reason ?? null,
    };
}

/** One delegated verb, audited fail-closed. Exported per verb below. */
async function delegate(
    verb: TeamVerb,
    reason: string,
    before: TeamMemberSnapshot,
    context: ActorContext,
): Promise<PlatformTeamMember> {
    return auditedAttempt(
        {
            action: ACTION_OF[verb],
            actor: {
                kind: 'administrator',
                id: context.actor.adminId,
                email: context.actor.email,
                displayName: context.actor.displayName,
                tier: context.actor.tier,
                sessionId: context.actor.sessionId,
            },
            // The PERSON is the target, so the act is in their account's history; an invitation
            // has no person yet, and no verb here starts from one.
            target: { type: 'user', id: before.userId, label: before.displayName },
            relatedTarget: { type: before.businessType, id: before.businessId, label: before.businessName },
            context: {
                method: context.method,
                path: context.path,
                requestId: context.requestId,
                ip: context.ip,
                userAgent: context.userAgent,
            },
            payload: {
                memberId: before.memberId,
                businessType: before.businessType,
                businessId: before.businessId,
                businessName: before.businessName,
                reason,
            },
        },
        async () => {
            const result = await platformRequest<PlatformTeamMember>({
                method: 'POST',
                path: `/team-members/${before.memberId}/${verb}`,
                body: { reason },
                actor: context.actor,
                requestId: context.requestId,
            });
            return { result: result.data, before: stateOf(before), after: afterOf(result.data) };
        },
    );
}

export function suspendTeamMember(reason: string, before: TeamMemberSnapshot, context: ActorContext): Promise<PlatformTeamMember> {
    return delegate('suspend', reason, before, context);
}

export function reinstateTeamMember(reason: string, before: TeamMemberSnapshot, context: ActorContext): Promise<PlatformTeamMember> {
    return delegate('reinstate', reason, before, context);
}

export function removeTeamMember(reason: string, before: TeamMemberSnapshot, context: ActorContext): Promise<PlatformTeamMember> {
    return delegate('remove', reason, before, context);
}
