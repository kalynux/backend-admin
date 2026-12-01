import { createAppError } from '../../../core/errors/app-error';
import { ERROR_CODES } from '../../../core/errors/error-codes';
import { AdminTier, ADMIN_TIERS, ADMIN_TIER_LABELS } from '../../admin-identity/domain/admin-identity.types';
import { PERMISSION_NAMES, PermissionName, isPermissionName, permissionSpec } from './permission.catalog';
import { PermissionAction, PermissionFamily, isSensitive } from './permission.types';

/**
 * Which permissions each administrator level holds.
 *
 * This file IS the authorization policy. Nothing else decides who may do what — there
 * are no per-admin overrides, no database rows, and no runtime editing, by ADR-003.
 * Changing what a level can do means changing this file and shipping it, which is the
 * property ADR-001 Decision 5 was protecting and this design keeps.
 *
 * ── Remember the inversion ────────────────────────────────────────────────────
 * Lower tier number = MORE privilege. 1 Developer, 2 Admin, 3 Support.
 *
 * ── Why there is no wildcard ──────────────────────────────────────────────────
 * A `'*'` grant would silently hand a tier every permission added later, including one
 * introduced next quarter for a job nobody has thought about yet. `allInFamily()` is the
 * bounded version: it expands a family at module load, and it REFUSES to expand anything
 * flagged financial, escalation, destructive or dual-controlled. Those must be typed out
 * by hand, so a tier only holds a sharp permission because a human wrote its name down.
 *
 * That is the mechanical form of the rule "a read-family grant must never sweep in a
 * write that moves money" — PHASE-0:274 found exactly that defect in the legacy service,
 * where `GET /admin/cod/overview` and `POST /admin/cod/deposits` share one guard.
 */

/**
 * Every non-sensitive permission in a family, optionally narrowed to one action.
 *
 * Expanded once, at module load. Sensitive entries are excluded — see the header. Use it
 * for the bulk of a family and name the sharp edges explicitly beside it.
 */
export function allInFamily(family: PermissionFamily, action?: PermissionAction): PermissionName[] {
    return PERMISSION_NAMES.filter((name) => {
        const spec = permissionSpec(name);
        if (spec.family !== family) return false;
        if (action !== undefined && spec.action !== action) return false;
        return !isSensitive(spec);
    });
}

/**
 * Combine grant sources, keeping first-seen order and dropping repeats.
 *
 * A higher tier is built from the tier below it plus its own families, and the two
 * legitimately overlap — `SUPPORT` names `agents.read` explicitly, and
 * `allInFamily('agents')` produces it again. Deduplicating here keeps a tier's list a
 * clean statement of what it holds rather than a list with nine incidental repeats in it.
 */
function union(...sources: readonly (readonly PermissionName[])[]): PermissionName[] {
    return [...new Set(sources.flat())];
}

// ─────────────────────────────────────────────────────────────────────────────
// Tier 3 — Support
//
// Ticket work, plus the lookups needed to answer a ticket: who is this customer, what
// happened to their order, which agent has the shipment. Nothing financial, nothing
// destructive, no sight of the administrator directory.
//
// Those lookups were the whole of it until Phase 5 A.6, which added editorial write on
// articles and bylines — the one write surface here that is not a ticket. It is still
// nothing financial and nothing destructive: what it adds is prose, and the decision of
// what the public sees stays a tier above (`content.articles.publish`).
// ─────────────────────────────────────────────────────────────────────────────
const SUPPORT: readonly PermissionName[] = union(allInFamily('support'), [

    // The lookups a support conversation needs. Read-only, every one of them.
    // `customers.read` sat between these two until Phase 5 Part D deleted it (ADR-017 D-1).
    // Nothing was lost here: `users.read` answers the same question with `?role=customer`,
    // and it is the permission the route actually checks.
    'users.read',
    'vendors.read',
    'agents.read',
    'agencies.read',
    // "Why is my product under the wrong shelf?" is a vendor ticket; reading the list is
    // the lookup that answers it. Curating it (`catalog.categories.manage`) is tier 2.
    'catalog.categories.read',

    /**
     * Service listings — the owner's decisions O-12…O-14 (2026-10-19): Support reviews the
     * queue (seeing the hidden contacts to do it, each view audited), takes a listing offline
     * and back, and blocks or lifts a customer from a provider's report ticket. All four are
     * reversible and none moves money. `catalog.listings.reveals.refund` is `financial` and
     * is NOT here: a refund on the same ticket goes to an Admin.
     */
    'catalog.listings.read',
    'catalog.listings.contacts.read',
    'catalog.listings.review',
    'catalog.listings.suspend',
    'catalog.listings.reveal-block',

    /**
     * Review moderation — all three, by the owner's decision (2026-10-05): every review now
     * publishes the moment it is written, and "somebody wrote something abusive about my
     * shop / my delivery" arrives as a support ticket. Hiding it is the remedy and should
     * not wait for an Admin. `reviews.delete` is `destructive` and Support holds it anyway
     * — deliberately, by name, through `TIER_3_DESTRUCTIVE_ALLOWLIST` below; the
     * fail-closed audit row is what bounds it.
     */
    'reviews.read',
    'reviews.moderate',
    'reviews.delete',

    /**
     * Resetting the customer bot's memory of one person's chat. It is the only `users.*` write
     * at this tier, and it is here by the owner's decision (2026-09-22): "the bot is confused
     * by what it remembers" arrives as a ticket, and this is the remedy.
     *
     * It touches no order, message record, account field or credential. That is the
     * difference from `users.password.reset` and `users.login_link.send`, which this tier
     * must never hold. See the catalog entry for the full reasoning. Admin receives it
     * through `allInFamily('users')` as well, since it carries no flag.
     */
    'users.bot_memory.reset',

    /**
     * Live tracking data from geo-tracker — the sharpest read on this surface, and it is
     * here on purpose (Phase 6.I).
     *
     * "Where is my delivery right now" is one of the commonest things a ticket asks, and
     * it is the question Support opens the screen for. Withholding it means every such
     * ticket escalates to a tier that has no more context than the person already holding
     * it — the same argument that put `money.payments.read` on this list.
     *
     * What bounds it is not this grant. It is the record: every read under this permission
     * that emits coordinates commits an audit row BEFORE the disclosure and does not catch
     * a failure of that write, so with the audit store down nothing is disclosed. That is
     * the `money.payouts.destination.read` posture, applied one tier lower because the
     * question is one tier lower. See `agents/domain/tracking-disclosure.ts`.
     *
     * The other bound is on the far side: geo-tracker's own scope model refuses a trail
     * that is not scoped to one shipment, so no permission here can produce "where has
     * this person been this week".
     *
     * The two halves are separate permissions because they are separate exposures — live
     * surveillance of a person, versus a case file about a delivery. Support holds both;
     * an operator can still grant them apart, which is the point of the split.
     */
    'agents.tracking.read',
    'shipments.tracking.read',
    'orders.read',
    'orders.disputes.read',
    /**
     * The refund queue (REFUND-FLOW-PLAN § 7). Support reads it and RAISES requests from a
     * refund ticket; a request is `awaiting_approval` and sends nothing. `orders.refund.request`
     * is `financial` because opening one pauses the seller's earnings (C-4), so it is admitted
     * by name through `TIER_3_FINANCIAL_ALLOWLIST` below. Approving, settling and writing off
     * stay tier 1 + 2.
     */
    'orders.refund.read',
    'orders.refund.request',
    'shipments.read',
    /**
     * Service bookings (ADMIN-BOOKINGS-PLAN, 2026-10-27). "My appointment" tickets land here, so
     * Support reads the booking and can resend its reminder. NOT `bookings.access.read`: Support
     * answers "I can't see my link" with the access verdict (on `bookings.read`) and a resent
     * reminder, never by reading the link out (decision 2).
     */
    'bookings.read',
    'bookings.remind',
    // The referral program (owner R-10): Support reads it and decides on partners. Rates, durations
    // and a frozen balance are above it.
    'referrals.read',
    'referrals.partners.decide',
    /**
     * Push a stuck delivery to an agent or an agency — including `force: true`, which skips
     * every eligibility check but an active agent contract (owner decision 2026-10-02:
     * "this should be available to all admin tier levels"). Support is who hears "my
     * parcel has not moved", so Support is who unsticks it. Not destructive: the shipment
     * survives, only who carries it changes, and every push is an audit row.
     */
    'shipments.reassign',
    'notifications.read',

    /**
     * Turning a file id into a picture.
     *
     * Held at every tier, including this one, because it discloses nothing the caller did
     * not already have: they are holding an id that arrived on a record they were allowed
     * to read. Withholding it would mean a Support agent looking at a vendor sees the
     * shop's name and a grey square where its logo is, which helps nobody and looks like
     * a fault rather than a policy.
     *
     * It RESOLVES an explicit id set and cannot enumerate — `files.orphans.read` is the
     * listing, and it is not here.
     */
    'files.resolve',

    /**
     * Opening the file itself — and the reasoning above does **not** stretch to cover it,
     * which is why it is a second name rather than part of the first (BR-011).
     *
     * `files.resolve` discloses a name and a size. This discloses **the picture**, and for
     * a private tree that means a delivery-proof photograph: a place, a time, usually a
     * residence, sometimes a person. Resolving is the second half of a read the caller
     * already made; opening is a new disclosure.
     *
     * It is here anyway, and for the same reason `agents.tracking.read` is: "the courier
     * says they delivered it and I never got it" is a Support ticket, the proof photo is
     * the answer to it, and a Support agent who cannot see it escalates a ticket to
     * somebody who knows less about it than they do.
     *
     * **What bounds it is not this grant — it is the record.** Every read commits an audit
     * row BEFORE the bytes are fetched, and the write is not caught, so with the audit
     * store unreachable nothing is disclosed. That is the
     * `money.payouts.destination.read` posture, applied one tier lower because the
     * question is one tier lower — the same trade, and the same wording, as the tracking
     * grants above. Widening the audience and adding the record were one decision.
     */
    'files.content.read',

    /**
     * Gateway settlements. "Did my payment go through, and was I refunded" is one of the
     * commonest things a ticket asks, and answering it from the order alone is guesswork —
     * `payment_status` says what the order believes, not what the gateway did.
     *
     * Safe at this tier because the sharp fields are removed by PROJECTION rather than by
     * permission: the raw gateway payload, the payload hash and the idempotency key never
     * leave the repository, for anyone. What Support sees is an amount, a status, a
     * gateway name and a reference — the same facts the customer is holding a receipt for.
     *
     * Note this is a settlement READ and grants nothing over money: refunds are
     * `orders.refund`, which is Admin and flagged `financial`.
     */
    'money.payments.read',

    /**
     * Account statements — owner decision 2026-09-27: "send me my statement" arrives as a
     * ticket, and Support answers it. Bounded by the audit row (committed before the read) and
     * by jovi-mall choosing the recipient; never carries a payout account number.
     */
    'money.statements.send',

    /**
     * One order's money split (2026-10-04) — the per-order answer to the same ticket a
     * statement answers in bulk: "why did I receive this amount?". Read-only, moves nothing.
     */
    'money.splits.read',

    /**
     * The payout queue, and the verdict on it. Added when payout review became a two-stage
     * job (tier 3 pre-screens, tier 1/2 sends).
     *
     * ── Support could ALREADY see these requests, which is what made this worth doing ──
     * Every payout opens a `PAYOUT_REQUEST` ticket assigned to the admin pool, and
     * `resource-scope.ts` gives a Support administrator the unassigned queue. So the request
     * was already on their screen while every permission naming it was withheld: they could
     * read the conversation and do nothing about it. This closes that, in the narrow
     * direction only.
     *
     * ⛔ `money.payouts.destination.read` is NOT here and must not be added. Triage works
     * from the masked last-4, the amount, the owner and the KYC verdict. The full
     * beneficiary number is, in ADR-011 D-5's words, "the material a fraudulent payout
     * instruction is built from" — and a reviewer who never sends money has no use for it.
     */
    'money.payouts.read',
    'money.payouts.triage',

    /**
     * The cash chain, read-only, plus the same pre-screen verdict.
     *
     * ⚠ Unlike the payout pair above, none of these needed an exemption — `cod.triage` is
     * not `financial` because a `declared` deposit or remittance holds no money at all. Only
     * confirming moves cash, and the three `confirm`/`reject` permissions that do stay
     * Admin-and-above.
     *
     * ⚠ A genuinely smaller surface than it looks: `assertConfirmer` in jovi-mall refuses an
     * administrator on an AGENCY-recipient deposit, which is the normal route. So this
     * reaches platform-recipient deposits and agency remittances — the handovers where the
     * platform is the receiving party and there is no counter-signature yet.
     */
    'cod.overview.read',
    'cod.remittances.read',
    'cod.deposits.read',
    'cod.triage',

    /**
     * The audit trail — and the one entry here that is not a plain lookup.
     *
     * What Support actually sees is decided PER ROW by `auditScopeFilter`, not by this
     * grant: platform activity (the four actor types, orders, shipments, tickets, and the
     * COD cash chain) plus anything they did themselves. Rows about this service's own
     * machinery — administrators, approvals, exports — are invisible to them, so the feed
     * cannot become a side door onto the administrator directory withheld above.
     *
     * Note what this does and does not grant: Support can SEE the record of a money action
     * without holding any permission to perform one. That is a read of history, not a
     * capability, so the assertion below that refuses `financial` to tier 3 is untouched.
     *
     * `audit.export` is deliberately NOT here — it is flagged `destructive` because an
     * export is the precondition for deletion, and the boot check refuses it to tier 3.
     */
    'audit.read',

    /**
     * Editorial work — the one WRITE surface at this tier (Phase 17 D-2, Phase 5 A.6).
     *
     * Support may write prose and may not decide what the public sees. Reading and editing
     * an article or a byline is copy work; `content.articles.publish` is an editorial
     * decision and `content.articles.delete` / `content.authors.delete` remove a record.
     * None of those three is here.
     *
     * ── Why these are typed out rather than `allInFamily('content')` ──────────
     * The instinct is that the family form would be safe because `allInFamily()` refuses to
     * expand anything sensitive, and the two `delete` names are `destructive: true`. It
     * refuses those two — and it does NOT refuse `content.articles.publish`, which carries
     * no flag at all. `allInFamily('content')` expands to five names, publish among them,
     * so the family form would hand Support the one permission D-2 exists to withhold.
     *
     * The flag is not the mechanism here. Typing four names is.
     *
     * ── Support may edit a PUBLISHED article (O-1) ────────────────────────────
     * `content.articles.write` is not narrowed to drafts, deliberately. A "write" that
     * stops at a state boundary is a rule nobody can infer from the permission's name, and
     * the boundary defends nothing that is not already defended: pulling a live article
     * down requires `publish`, which Support does not hold. What is left is a Support
     * administrator fixing a typo in live prose, which is the reason to grant this at all.
     */
    'content.articles.read',
    'content.articles.write',
    'content.authors.read',
    'content.authors.write',
]);

// ─────────────────────────────────────────────────────────────────────────────
// Tier 2 — Admin
//
// The operational tier: runs the platform day to day, including the money. Everything
// Support has, plus the write surface of every business domain.
//
// Withheld deliberately: `administrators.tier.set` (changing anyone's level is a
// Developer act), `files.delete` (unrecoverable), `users.roles.manage` (re-grants
// platform-wide capability), and all of `developer_tools`.
// ─────────────────────────────────────────────────────────────────────────────
const ADMIN: readonly PermissionName[] = union(
    // Nesting is deliberate and asserted below: an Admin can do anything Support can.
    // The overlap with the families below is why this is a union rather than a spread.
    SUPPORT,

    // Bulk, non-sensitive, by family.
    allInFamily('agents'),
    allInFamily('agencies'),
    allInFamily('billing'),
    allInFamily('cod'),
    allInFamily('money'),
    allInFamily('orders'),
    allInFamily('content'),
    allInFamily('files'),
    allInFamily('messaging'),
    allInFamily('users'),
    allInFamily('vendors'),
    allInFamily('catalog'),
    // `reviews.read` + `reviews.moderate`. `reviews.delete` is destructive, so it is named
    // in the sensitive block below.
    allInFamily('reviews'),
    // `allInFamily('customers')` was here. Deleted with the family at Phase 5 Part D
    // (ADR-017 D-1) — it was the tier-2 half of a grant that backed no route.
    allInFamily('shipments'),
    // read, access.read, remind, intervene. `bookings.settle` is financial — named below.
    allInFamily('bookings'),
    // read and decide. `referrals.settings.write` is tier 1 only; the balance is named below.
    allInFamily('referrals'),
    allInFamily('notifications'),
    allInFamily('system'),
    allInFamily('audit'),
    allInFamily('approvals'),
    allInFamily('permissions'),
    // Expands to read, create, update, sessions.read, sessions.revoke and password.reset.
    // `administrators.tier.set` is escalation-flagged and `administrators.suspend` is
    // dual-controlled, so neither is swept in — the second is granted by name below.
    allInFamily('administrators'),

    // ── Sensitive, named one by one. This block is the money surface. ────────
    // An Admin confirms remittances, resolves discrepancies and marks payouts paid —
    // that IS the operational job. What stops it being unbounded is that each name had
    // to be written here, and that Phase 5 endpoints carrying an amount threshold will
    // additionally queue for a second approver via their `dualControl` spec.
    [
        'agents.cod_threshold.set',
        'agencies.cod_limit.set',
        // The agency COD switch (owner, 2026-10-10). `financial`, so the family sweep above
        // leaves it out and Support is refused it at boot. Its customer twin,
        // `users.cod.restrict`, is unflagged and arrives through `allInFamily('users')`,
        // the same way `users.suspend` does — Support does not name it.
        'agencies.cod.restrict',
        // Damage claims (owner F-8, 2026-10-22): charging an agency is money work, named here.
        'agencies.claims.charge',
        'agents.ban',
        'agencies.deactivate',
        'billing.subscriptions.assign',
        'cod.remittances.confirm',
        'cod.remittances.reject',
        'cod.deposits.create',
        'cod.deposits.confirm',
        'cod.deposits.reject',
        'cod.discrepancies.resolve',
        'cod.trust.adjust',
        'money.payouts.mark_paid',
        'money.payouts.reject',
        // Named by hand like its siblings: `financial` keeps it out of
        // `allInFamily('money')`. Held here as well as by Support because the nesting
        // assertion requires it — an Admin can do anything Support can.
        'money.payouts.triage',

        // Revealing a beneficiary's account number. Flagged `financial` — so it is here
        // by name rather than by family, and the assertion below refuses it to Support.
        //
        // Granted to Admin because an Admin is who actually sends the money: they hold
        // `money.payouts.mark_paid`, and marking a payout paid without being able to see
        // where it goes is a workflow that sends people back to jovi-mall, which is what
        // the cutover exists to stop. What bounds it is not the grant but the record —
        // every reveal writes an audit row naming the payout.
        'money.payouts.destination.read',
        'orders.disputes.resolve',
        'orders.refund',
        // Pausing / resuming an order's or booking's earnings (owner, 2026-10-05). Beside
        // `orders.refund` because they close the same ticket: refund the customer, or resume.
        'money.earnings.pause',
        // The refund queue (REFUND-FLOW-PLAN § 7). `orders.refund` above approves, rejects,
        // retries and resolves. `request` is held by Support too (named there); repeated here
        // like `money.payouts.triage`, because the nesting assertion requires it.
        'orders.refund.request',
        'orders.refund.settle_external',
        // Forgiving a refund debt (C-6). Four-eyes at ≥ 2,000,000 via its `dualControl` spec.
        'money.earnings.clawback.write_off',
        // Refunding a service-listing reveal (SERVICE-LISTINGS-PLAN L-25). `financial` — it
        // credits a provider's wallet — so the `catalog` sweep above leaves it out and Support
        // is refused it at boot. The other four listing permissions arrive through that sweep.
        'catalog.listings.reveals.refund',
        // A booking's money: cancel (refund), complete (vendor paid), record cash (2026-10-27).
        // `financial`, so the family sweep above leaves it out and Support is refused it at boot.
        'bookings.settle',
        // Unfreezing a suspended or terminated partner's balance (plan Q-1).
        'referrals.partners.balance',
        'content.articles.delete',
        'content.authors.delete',
        'shipments.cancel',
        // jovi-mall ADR-A10 (owner decision O-4): tiers 1 + 2, never Support. `destructive`
        // keeps it out of `allInFamily('users')`, so it is named here.
        'users.close',
        // TEAM-ACCOUNTS-PLAN WP-12: suspend / reinstate / remove a business's staff member.
        // `destructive` like `users.close` above, for the same reason it is named here.
        'users.team.manage',

        /**
         * Named at Phase 11, when the route that needs it was built.
         *
         * It was catalogued as `destructive` at Phase 3 and left out of this block — with
         * no route declaring it, nobody noticed that `allInFamily('billing')` refuses to
         * expand a destructive entry, so it reached tier 1 and nothing else. Shipping
         * `DELETE /billing/plans/:planId` on that footing would have put a button on the
         * Admin dashboard that 403s for every Admin: "a route declares it, every caller is
         * refused, and the endpoint looks broken rather than forbidden" — the same failure
         * the granted-to-no-tier assertion below exists to prevent, one tier up.
         *
         * Granted here because archiving a tier is ordinary catalog work and the exact
         * analogue of `content.articles.delete` two lines above. It is also the mildest
         * `destructive` in the catalog: jovi-mall soft-deletes, existing subscribers keep
         * running on the plan until their term ends, and `?includeArchived=true` reads the
         * row back. What bounds it is that the name had to be typed here.
         */
        'billing.plans.delete',

        // Dual-controlled, and granted here deliberately. An Admin suspending a Support
        // administrator is ordinary work and happens immediately; the approval only
        // engages when the target is a Developer, which rule 2 already puts out of an
        // Admin's reach.
        'administrators.suspend',

        // Destructive (a merge rewrites many vendors' products and cannot be undone), so the
        // family sweep above leaves it out. Curating the shared list is operational work.
        'catalog.categories.manage',

        // Destructive (no undelete), so `allInFamily('reviews')` leaves it out. Support holds
        // it too, and the nesting assertion requires an Admin to hold whatever Support does.
        'reviews.delete',

        // Named by hand because it is flagged `destructive`, so `allInFamily('audit')`
        // refuses to expand it. Granted to Admin because running a compliance export is
        // operational work — and withheld from Support because the same act is what makes
        // an audit row eligible for deletion.
        'audit.export',
    ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Tier 1 — Developer
//
// Everything, derived from the catalog rather than enumerated.
//
// Deriving is safe HERE and only here. The danger a wildcard creates is a LOWER tier
// silently acquiring a permission added later; tier 1 is defined as "holds everything",
// so deriving it states that definition instead of re-encoding it as ninety names that
// can drift. Tiers 2 and 3 are explicit for exactly the opposite reason.
// ─────────────────────────────────────────────────────────────────────────────
const DEVELOPER: readonly PermissionName[] = [...PERMISSION_NAMES];

export const TIER_GRANTS: Readonly<Record<AdminTier, readonly PermissionName[]>> = Object.freeze({
    1: DEVELOPER,
    2: ADMIN,
    3: SUPPORT,
});

/**
 * Refuse to start on an inconsistent policy.
 *
 * Called from `createApp()` before any route mounts. A service running with a broken
 * grant table is worse than a service that is down: it looks like it is working, and the
 * failure is someone reaching something they should not.
 *
 * Every check here encodes a rule stated in the catalog's flags, so the flags are load
 * bearing rather than documentation.
 */
/**
 * The financial permissions a tier-3 administrator may hold, by name.
 *
 * ── Why an allowlist rather than relaxing the rule ────────────────────────────
 * The blanket ban below — no `financial` permission at tier 3 — guards seven COD permissions
 * and five money ones, and it is the reason several of them can be granted to tier 2 by name
 * without anybody re-checking who else picks them up. Dropping it to admit one permission
 * would silently unguard the other eleven.
 *
 * So the rule stays and the exception is typed out here, which makes admitting a second one
 * a deliberate two-file change — the same shape as `FINANCIAL_READ_ALLOWLIST` in
 * `test-authz.ts`, and for the same reason.
 *
 * ── The line this draws ───────────────────────────────────────────────────────
 * **Support may release a hold back to the owner it belongs to. Support may never send money
 * out of the platform.** `money.payouts.triage` is financial because rejecting a payout
 * returns the owner's own balance to them; it is admissible because that is the reversible
 * direction, the money never leaves, and the owner can simply request again. Anything that
 * fails that test does not belong on this list.
 */
const TIER_3_FINANCIAL_ALLOWLIST: readonly PermissionName[] = [
    'money.payouts.triage',
    /**
     * Raising a refund request (REFUND-FLOW-PLAN § 7). Financial because opening one PAUSES the
     * seller's earnings (C-4) — Support may HOLD money, never send it. The request is
     * `awaiting_approval`; approving (`orders.refund`), settling outside the platform
     * (`orders.refund.settle_external`) and writing off a debt are tier 1 + 2 only. The hold is
     * the reversible direction: a rejection lifts it, and nothing leaves the platform.
     */
    'orders.refund.request',
];

/**
 * The ONE destructive permission tier 3 may hold, named — the same shape as the financial
 * allowlist above, and for the same reason: the rule "Support never does anything
 * unrecoverable" guards every other destructive name, and dropping it to admit one would
 * silently unguard the rest.
 *
 * `reviews.delete` is here by the owner's decision (2026-10-05: "Support can do all three").
 * Every review now publishes the moment it is written, so an abusive one is live until
 * somebody acts, and the ticket reporting it lands with Support. The flag stays honest —
 * there is no undelete, and a deleted review frees its author to write again — and what
 * bounds it is the fail-closed audit row each delete commits before it happens.
 *
 * ── The line this draws ───────────────────────────────────────────────────────
 * **Support may remove words somebody published about a shop or a delivery. Support may
 * never destroy a platform record that money, identity or history hangs off.** A review is
 * a customer's opinion; its star leaves the average either way. Anything that fails that
 * test does not belong on this list. `test-authz.ts` pins a copy of it.
 */
const TIER_3_DESTRUCTIVE_ALLOWLIST: readonly PermissionName[] = ['reviews.delete'];

export function assertGrantTableValid(): void {
    const problems: string[] = [];

    const granted = new Set<PermissionName>();

    for (const tier of ADMIN_TIERS) {
        const names = TIER_GRANTS[tier];
        const label = `tier ${tier} (${ADMIN_TIER_LABELS[tier]})`;
        const seen = new Set<string>();

        for (const name of names) {
            if (!isPermissionName(name)) {
                problems.push(`${label} grants "${String(name)}", which is not in the catalog`);
                continue;
            }
            if (seen.has(name)) {
                problems.push(`${label} lists "${name}" more than once`);
                continue;
            }
            seen.add(name);
            granted.add(name);

            const spec = permissionSpec(name);

            // Privilege changes are a Developer act. Nothing else may hold one.
            if (spec.escalation && tier !== 1) {
                problems.push(`${label} grants the escalation permission "${name}" — tier 1 only`);
            }
            // Support never touches money, and never does anything unrecoverable.
            if (tier === 3 && spec.financial && !TIER_3_FINANCIAL_ALLOWLIST.includes(name)) {
                problems.push(`${label} grants the financial permission "${name}"`);
            }
            if (tier === 3 && spec.destructive && !TIER_3_DESTRUCTIVE_ALLOWLIST.includes(name)) {
                problems.push(`${label} grants the destructive permission "${name}"`);
            }
            // Developer tools re-run side effects against live data or reveal how the
            // platform is wired. Neither belongs below tier 1.
            if (spec.family === 'developer_tools' && tier !== 1) {
                problems.push(`${label} grants "${name}" — the developer_tools family is tier 1 only`);
            }
            /**
             * The staff employment record is tier 1 and the subject, and nothing else
             * (ADR-023 D-2).
             *
             * ⚠ **This assertion is the guard, because the FLAGS are not.** `employees.read`
             * carries no `escalation`, `financial` or `destructive` flag — it is an ordinary
             * read, and flagging it otherwise would misdescribe it in the catalog that
             * administrators actually read. So `allInFamily('employees')` WOULD expand it, and
             * one line added to the tier-2 list beside the fifteen family grants already there
             * would hand every Admin their colleagues' salaries, dates of birth and home
             * addresses. Nothing about that line would look wrong in review.
             *
             * Same shape as the `developer_tools` rule above, for a different reason: that one
             * guards capability, this one guards personal data about the staff themselves.
             */
            if (spec.family === 'employees' && tier !== 1) {
                problems.push(`${label} grants "${name}" — the employees family is tier 1 only (ADR-023 D-2)`);
            }
        }
    }

    // A permission nobody holds is dead policy: a route declares it, every caller is
    // refused, and the endpoint looks broken rather than forbidden.
    for (const name of PERMISSION_NAMES) {
        if (!granted.has(name)) {
            problems.push(`"${name}" is in the catalog but granted to no tier`);
        }
    }

    // Privilege nests: anything Support can do, an Admin can do, and a Developer can do
    // everything. A hole here means a lower tier reaching something a higher one cannot,
    // which is always a mistake rather than a policy.
    const admin = new Set<PermissionName>(TIER_GRANTS[2]);
    const developer = new Set<PermissionName>(TIER_GRANTS[1]);
    for (const name of TIER_GRANTS[3]) {
        if (!admin.has(name)) problems.push(`tier 3 holds "${name}" but tier 2 does not`);
    }
    for (const name of TIER_GRANTS[2]) {
        if (!developer.has(name)) problems.push(`tier 2 holds "${name}" but tier 1 does not`);
    }

    // A dual-controlled action whose approver permission does not exist can never be
    // approved — the request would queue forever.
    for (const name of PERMISSION_NAMES) {
        const spec = permissionSpec(name);
        if (spec.dualControl && !isPermissionName(spec.dualControl.approverPermission)) {
            problems.push(
                `"${name}" requires approval from "${spec.dualControl.approverPermission}", which is not in the catalog`,
            );
        }
    }

    if (problems.length > 0) {
        throw createAppError(
            ERROR_CODES.AUTHZ_GRANT_TABLE_INVALID,
            500,
            `The tier permission table is inconsistent:\n  - ${problems.join('\n  - ')}`,
            { problemCount: problems.length, problems },
        );
    }
}
