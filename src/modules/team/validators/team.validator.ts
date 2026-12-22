import { z } from 'zod';
import { idParam, reasonText } from '../../../core/validation/common.schemas';

/**
 * `/api/v1/team-members/:memberId/{suspend,reinstate,remove}` (TEAM-ACCOUNTS-PLAN § WP-12).
 *
 * The reason is REQUIRED on all three and bounded exactly as jovi-mall bounds it (3–500 after
 * trimming, `.strict()`): it is written to the member's history, where the business owner reads
 * why an administrator acted inside their business.
 */
export const TeamMemberIdParamSchema = idParam('memberId', 'team member');

export const TeamMemberReasonSchema = z.object({
    reason: reasonText('A reason is required — the business owner reads it in their team history'),
}).strict();

export type TeamMemberReasonBody = z.infer<typeof TeamMemberReasonSchema>;
