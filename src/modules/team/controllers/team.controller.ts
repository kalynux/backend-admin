import { Request, Response } from 'express';
import { actorContextOf } from '../../audit/domain/audit-context';
import { asyncHandler } from '../../../core/http/async-handler';
import { createAppError } from '../../../core/errors/app-error';
import { ERROR_CODES } from '../../../core/errors/error-codes';
import { sendSuccess } from '../../../core/http/responses';
import * as gateway from '../gateways/team.gateway';
import { TeamMemberSnapshot } from '../gateways/team.gateway';
import { businessNameOf, findTeamMember } from '../repositories/team.read.repository';
import { TeamMemberReasonBody } from '../validators/team.validator';

/**
 * `/api/v1/team-members` — an administrator's three verbs on one vendor / agency staff member
 * (TEAM-ACCOUNTS-PLAN § WP-12). Reads are not here: the roster is part of the vendor and agency
 * details, and a person's seats part of the user detail.
 *
 * Each verb reads the row first (direct): an unknown id is a 404 here rather than a
 * `PLATFORM_OPERATION_REJECTED` wrapping one, and the row is the audit `before` and label.
 * Whether the status allows the verb is NOT pre-judged here: jovi-mall's compare-and-set is the
 * one answer (`409 TEAM_MEMBER_STATUS_CONFLICT` as `details.platformCode`, with `details.status`
 * and `details.suspendedReason`), and the audit row records the refusal as `failed`.
 */
async function loadOr404(memberId: string): Promise<TeamMemberSnapshot> {
    const row = await findTeamMember(memberId);
    if (!row) throw createAppError(ERROR_CODES.NOT_FOUND, 404, 'Team member not found');
    return {
        memberId: row._id.toString(),
        userId: row.user_id ? row.user_id.toString() : null,
        displayName: row.display_name ?? null,
        businessType: row.business_type,
        businessId: row.business_id.toString(),
        businessName: await businessNameOf(row.business_type, row.business_id),
        status: row.status,
        suspendedReason: row.status === 'suspended' ? row.suspended_reason ?? null : null,
    };
}

export class TeamController {
    /** POST /api/v1/team-members/:memberId/suspend — `{ reason }`. */
    static suspend = asyncHandler(async (req: Request, res: Response) => {
        const body = req.body as TeamMemberReasonBody;
        const before = await loadOr404(req.params.memberId);
        const member = await gateway.suspendTeamMember(body.reason, before, actorContextOf(req));
        sendSuccess(res, member, { message: 'Team member suspended — they lose access on their next request' });
    });

    /** POST /api/v1/team-members/:memberId/reinstate — `{ reason }`. An administrator's suspension only. */
    static reinstate = asyncHandler(async (req: Request, res: Response) => {
        const body = req.body as TeamMemberReasonBody;
        const before = await loadOr404(req.params.memberId);
        const member = await gateway.reinstateTeamMember(body.reason, before, actorContextOf(req));
        sendSuccess(res, member, { message: 'Team member reinstated' });
    });

    /** POST /api/v1/team-members/:memberId/remove — `{ reason }`. Final: the owner must invite again. */
    static remove = asyncHandler(async (req: Request, res: Response) => {
        const body = req.body as TeamMemberReasonBody;
        const before = await loadOr404(req.params.memberId);
        const member = await gateway.removeTeamMember(body.reason, before, actorContextOf(req));
        sendSuccess(res, member, { message: 'Team member removed' });
    });
}
