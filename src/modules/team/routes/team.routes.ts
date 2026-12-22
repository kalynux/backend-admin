import { Router } from 'express';
import { defineRoute, permission, records } from '../../../api/route-manifest';
import { TeamController } from '../controllers/team.controller';
import { TeamMemberIdParamSchema, TeamMemberReasonSchema } from '../validators/team.validator';

/**
 * `/api/v1/team-members` — an administrator suspends, reinstates or removes ONE staff member of
 * a vendor or agency business (jovi-mall TEAM-ACCOUNTS-PLAN § WP-12).
 *
 * One permission, `users.team.manage` (destructive — tiers 1 and 2, never Support), three audit
 * actions, every write delegated to jovi-mall's `/api/internal/admin/team-members/*` and audited
 * fail-closed. The roster itself is read on the vendor / agency / user details.
 *
 * ⚠ An administrator lifts only an ADMINISTRATOR's suspension — an owner's or a plan-quota one is
 * refused by jovi-mall with `409` and `details.platformCode: TEAM_MEMBER_STATUS_CONFLICT`.
 */
const router = Router();
const mountedAt = '/team-members';

defineRoute(router, {
    mountedAt,
    method: 'post',
    path: '/:memberId/suspend',
    access: permission('users.team.manage'),
    validate: { params: TeamMemberIdParamSchema, body: TeamMemberReasonSchema },
    audit: records('users.team.suspend'),
    handler: TeamController.suspend,
});

defineRoute(router, {
    mountedAt,
    method: 'post',
    path: '/:memberId/reinstate',
    access: permission('users.team.manage'),
    validate: { params: TeamMemberIdParamSchema, body: TeamMemberReasonSchema },
    audit: records('users.team.reinstate'),
    handler: TeamController.reinstate,
});

defineRoute(router, {
    mountedAt,
    method: 'post',
    path: '/:memberId/remove',
    access: permission('users.team.manage'),
    validate: { params: TeamMemberIdParamSchema, body: TeamMemberReasonSchema },
    audit: records('users.team.remove'),
    handler: TeamController.remove,
});

export const teamRoutes = router;
