# Permissions and administrator levels

⚠ **2026-11-30 (team accounts, jovi-mall TEAM-ACCOUNTS-PLAN WP-12): 160 permissions across 25 families, tier totals 160 / 136 / 56.** One is new, `users.team.manage` (**destructive**, tiers 1 + 2, named in Admin's block beside `users.close`, refused to Support at boot): suspend, reinstate or remove one vendor / agency staff member. Reading a business's team needs nothing new — it is part of the vendor, agency and user details (`vendors.read`, `agencies.read`, `users.read`). No new family, no composite guard, no dual control. Re-derive rather than quoting.

⚠ **2026-11-07 (merge of service listings onto production, `npm run authz:matrix`): 159 permissions across 25 families, tier totals 159 / 135 / 56.** Six are new in the `catalog` family (`PRODUCTION-READINESS/SERVICE-LISTINGS-PLAN.md` § C-6): `catalog.listings.read`, `catalog.listings.contacts.read` (every view audited before the read), `catalog.listings.review`, `catalog.listings.suspend` and `catalog.listings.reveal-block`, all five held by **every** tier by owner decision (O-12…O-14), and `catalog.listings.reveals.refund` (**financial**, tiers 1 + 2, named in the tier-2 money block). No new family, no dual control. Re-derive rather than quoting.

⚠ **2026-11-02: 153 permissions across 25 families, tier totals 153 / 129 / 51.** Four are new, in a new `referrals` family ([§ referrals](#referrals), [referrals.md](referrals.md)): `referrals.read` and `referrals.partners.decide` (every tier, Support included, by the owner's decision), `referrals.partners.balance` (**financial**, tiers 1 + 2) and `referrals.settings.write` (**financial**, tier 1 only). Re-derive with `npm run authz:matrix` rather than quoting.

⚠ **2026-10-27: 149 permissions across 24 families, tier totals 149 / 126 / 49.** Five are new, in a new `bookings` family ([§ bookings](#bookings), [bookings.md](bookings.md)): `bookings.read` and `bookings.remind` (every tier, Support included), `bookings.access.read` and `bookings.intervene` (unflagged, tiers 1 + 2 through the family grant — Support does **not** name them), and `bookings.settle` (**financial**, named into the tier-2 money block, refused to Support at boot). Re-derive with `npm run authz:matrix` rather than quoting.

⚠ **2026-10-22: 144 permissions, tier totals 144 / 121 / 47.** One is new: `agencies.claims.charge` (**financial**, tiers 1 + 2, never Support) — charging a damage claim to a delivery agency ([agency-claims.md](agency-claims.md)).

⚠ **Re-measured against source 2026-10-15 (`npm run authz:matrix`): 143 permissions across 23 families, tier totals 143 / 120 / 47.** One is new, and **only tier 1 gained it**: `money.earnings.platform.read` (**financial**) — what the platform itself earned, in amounts. It now guards `GET /money/earnings/platform`, `…/platform/ledger` and `…/platform/summary` (previously `money.earnings.read`, which tier 2 keeps), and it decides who is sent the platform's amounts on the order split and its own rows on `/money/transactions`. The owner's rule (2026-10-04, restated 2026-10-13): Admin and Support see the platform's commission and bargain fee as rates, never as amounts ([money.md](money.md#the-platforms-own-amounts-are-tier-1-only-2026-10-15-br-030--3), BR-030). It is the **second** `financial` read in the catalog after `money.payouts.destination.read`, flagged for the same reason: the flag keeps it out of `allInFamily('money')`, so tier 2 does not inherit it, and refuses it to tier 3 at boot.

⚠ **Re-measured against source 2026-10-10, COD restrictions (`npm run authz:matrix`): 142 permissions across 23 families, tier totals 142 / 120 / 47.** Two are new ([the changelog](../FRONTEND-CHANGELOG-cod-restrictions.md)): `agencies.cod.restrict` (**financial**, named into the tier-2 money block beside `agencies.cod_limit.set` — [agencies.md](agencies.md#the-agencys-cod-restriction)) and `users.cod.restrict` (unflagged, reaching tier 2 through the family grant exactly as `users.suspend` does — [users.md](users.md#the-customers-cod-restriction)). **Both are held by tiers 1 and 2 and not by Support**, so Support's total does not move. Each guards a `PUT …/cod-restriction` and a `POST …/cod-restriction/lift`; the two reads beside them are `agencies.read` and `users.read`. No new family, no new `†`, no dual control. Re-derive rather than quoting.

⚠ **Re-measured against source 2026-10-05, refund flow (`npm run authz:matrix`): 140 permissions across 23 families, tier totals 140 / 118 / 47.** Four are new with the refund queue ([refunds.md](refunds.md), [the changelog](../FRONTEND-CHANGELOG-refund-flow.md)): `orders.refund.read` (every tier, unflagged), `orders.refund.request` (**financial**, every tier — Support holds it under a named exemption, `TIER_3_FINANCIAL_ALLOWLIST`, because raising a request HOLDS the seller's earnings and sends nothing), `orders.refund.settle_external` (financial, tiers 1 + 2) and `money.earnings.clawback.write_off` (financial, **dual-controlled**, tiers 1 + 2). `orders.refund` itself gained a dual-control spec (approve ≥ 2 000 000). *"Support holds one financial permission"* is now **two**: `money.payouts.triage` and `orders.refund.request`. Neither sends money. Re-derive rather than quoting.

⚠ **Re-measured against source 2026-10-05 (`npm run authz:matrix`): 136 permissions across 23 families, tier totals 136 / 114 / 45.** Three are new from the review-moderation work, in a new `reviews` family ([§ reviews](#reviews), [the changelog](../FRONTEND-CHANGELOG-reviews.md)): `reviews.read`, `reviews.moderate` and `reviews.delete` (**destructive**), all three held by **every** tier, Support included, by owner decision. Support's `reviews.delete` is the one named exception to "Support holds nothing destructive" (`TIER_3_DESTRUCTIVE_ALLOWLIST`). The fourth, `money.earnings.pause`, arrived the same day from concurrent work on earnings pauses; its own section carries it. Re-derive rather than quoting.

⚠ **Re-measured against source 2026-10-04 (`npm run authz:matrix`): 132 permissions across 22 families, tier totals 132 / 110 / 42.** This session added one name, `money.splits.read` (one order's money split, `GET /money/orders/:orderId/split` — [the changelog](../FRONTEND-CHANGELOG-money-split.md)), held by **every** tier, Support included, unflagged. The other three since the 2026-10-02 note below arrived from concurrent work on 2026-10-04 (the new `catalog` family's `catalog.categories.read` and `catalog.categories.manage`, and role closure's `users.close`); their own sections carry them. Re-derive rather than quoting.

⚠ **Re-measured against source 2026-10-02: 128 permissions across 21 families, tier totals 128 / 106 / 40.** One new name, `agencies.cod_limit.set` (`financial`), granted by name in the tier-2 money block and therefore **not** to Support — it guards `PUT /agencies/:agencyId/cod-limit` and `POST …/cod-limit/release` ([the changelog](../FRONTEND-CHANGELOG-cod-limits.md)). Measured with `TIER_GRANTS` from `src/modules/authorization/domain/tier-grants.ts`.

⚠ **Re-measured against source 2026-09-30: 127 permissions across 21 families, tier totals 127 / 105 / 39.** Two new names, both in `developer_tools` and therefore **tier 1 only** (the family rule; tiers 2 and 3 are unchanged): `developer_tools.payments.read` and `developer_tools.payments.set` (**destructive**), for the payment-routing switch at `GET` / `PUT /dev-tools/payments` (jovi-mall ADR-A08; [dev-tools.md](dev-tools.md#put-dev-toolspayments)). Like `developer_tools.maintenance.set`, the switch is **not** behind `dev_tools.enabled`. The permission and a fail-closed audit row are its gates. `npm run authz:matrix` prints this matrix.

⚠ **Re-measured against source 2026-09-27: 125 permissions across 21 families, tier totals 125 / 105 / 39.** One new name, `money.statements.send` (account statements — [the changelog](../FRONTEND-CHANGELOG-account-statements.md)), held by **every** tier, Support included (owner decision). It guards `POST /accounts/:ownerType/:ownerId/statements`, is not flagged — it moves nothing and never prints a payout account number — and every request is audited before anything is read. `npm run authz:matrix` prints this matrix.

⚠ **Re-measured against source 2026-09-22: 124 permissions across 21 families, tier totals 124 / 104 / 38.** This closes the gap the previous note flagged. ADR-024's `cod.triage` and `money.payouts.triage` now have rows, and four tier-3 grants that this document showed as withheld — `cod.overview.read`, `cod.remittances.read`, `cod.deposits.read`, `money.payouts.read` — are marked as granted, which is what the code has always said. **The matrix below now equals `npm run authz:matrix`**; the totals in the level table count it, so the two agree with the code rather than merely with each other.

⚠ **Two consequences of that correction are not arithmetic, and a client mirroring this file must pick them up.** *"Support holds nothing financial"* is **no longer true without qualification** — `money.payouts.triage` is `financial` and tier 3 holds it under a named exemption — and the `any`-mode guard count moved from three to **four**, because `POST /money/payouts/:payoutId/reject` accepts `money.payouts.reject` **or** `money.payouts.triage`. Both are detailed below. Re-derive rather than quoting.

⚠ **Re-measured 2026-09-14 (ADR-023): 121 permissions across 21 families, tier totals 121 / 101 / 31.** The new family is `employees` (2 permissions) and the new name in `administrators` is `administrators.activate`; all three are **tier 1 only**, so tiers 2 and 3 are unchanged. Re-derive rather than quoting — `npm run authz:matrix`.

**Verified against source on 2026-09-08** — the 118 permissions then existing, the 20 families, all three tier totals (118 / 101 / 31), the four unrouted `†` names and both composite-guard counts (17 `all`-mode, 3 `any`-mode), each re-derived by *executing* `admin/src/modules/authorization/domain/permission.catalog.ts`, `tier-grants.ts` and the live route manifest at HEAD rather than by reading them.

This is the complete authorization policy. It is **static code**, not data: there are no
per-administrator overrides, no policy collections, and nothing is editable at runtime.
Changing what a level can do means shipping a release.

Design records: [`../../docs/ADR-003-GRANULAR-PERMISSIONS.md`](../../docs/ADR-003-GRANULAR-PERMISSIONS.md),
[`../../docs/ADR-001-DATA-ACCESS-MODEL.md`](../../docs/ADR-001-DATA-ACCESS-MODEL.md).

---

## The three levels

**Lower number = more privilege.** This trips people up; it is worth saying twice.

| Level (`tier`) | Label | Holds | Shape of the job |
|---|---|---|---|
| **1** | Developer | 160 of 160 | Everything, including the developer tools and every escalation-flagged action |
| **2** | Admin | 136 of 160 | The operational tier — runs the platform day to day, including the money |
| **3** | Support | 56 of 160 | Ticket work, **reviewing service listings** (approve, reject, take offline, block a customer on one, seeing the hidden contacts with every view recorded), **reading service bookings and resending their reminder**, **reading the referral program and approving, rejecting, suspending or terminating its partners**, **raising refund requests** for an approver (which holds the seller's earnings), the lookups needed to answer a ticket, sending an account holder their statement, editorial write on articles and bylines, resetting the customer bot's memory of a chat, **moderating reviews** (hide, put back, delete), and **pre-screening** a declared COD handover or a payout request. Nothing destructive except deleting a review (the one named exception), publishing stays a level above, and the two `financial` permissions it holds cannot send money anywhere |

A level is an administrator's **entire** authorization state. `tier` appears on the profile
returned by `GET /auth/me`.

### What a client should do with this

Call `GET /api/v1/permissions/me` after login and build navigation from the returned set.
Do not hard-code the matrix below into the dashboard, and do not discover capability by
collecting 403s.

---

## How a decision is made

Four layers, in order. Each can refuse independently.

```
authentication → permission → escalation rules → resource scope
   who are you      may you        may you do it        which records
                                   to THIS admin        are yours to see
```

1. **Permission.** The route declares one or more permission names, in `all` mode (holds
   every one) or `any` mode (holds at least one). A miss is `403 AUTHZ_PERMISSION_DENIED`
   with `details.required` and `details.mode`.

2. **Escalation rules** — only on administrator-on-administrator actions:

   | Refusal | Code | Rule |
   |---|---|---|
   | Acting on yourself | `AUTHZ_SELF_ACTION_FORBIDDEN` | Suspending, demoting or resetting your own account is refused whatever you hold |
   | Acting upward | `AUTHZ_TARGET_TIER_PROTECTED` | The target is at or above your own level |
   | Minting a peer | `AUTHZ_TIER_ESCALATION_FORBIDDEN` | Assigning a level at or above your own |

   The messages name the **rule**, never the caller's standing — "administrators at or above
   your own level", not "you are tier 2 and the target is tier 1".

3. **Resource scope** — row-level narrowing on two resource classes. A scope miss is a
   **404, not a 403**: a 403 would confirm the record exists, which is exactly what someone
   probing for another administrator's record wants to learn.

   | Resource | Levels 1 & 2 | Level 3 (Support) |
   |---|---|---|
   | `audit` | Everything | Platform activity (users, vendors, agencies, agents, orders, shipments, tickets, the COD cash chain) **plus their own actions**. Rows about this service's own machinery — administrators, sessions, approvals, exports — are invisible |
   | `tickets` | The whole board | Their own tickets plus the unassigned queue |

4. **Dual control** — see below.

---

## Dual control (four eyes)

Five actions are **queued instead of executed** when a condition holds. The endpoint answers
**`202 Accepted`** with an approval id; a **different** administrator holding the approver
permission commits it through `/approvals`.

| Action | Queued when | Approver must hold | Not queued |
|---|---|---|---|
| `PUT /administrators/:adminId/tier` | The requested tier is **1 (Developer)** | `administrators.tier.set` | Any demotion, or promotion to 2 / 3 |
| `POST /administrators/:adminId/suspend`<br>`POST /administrators/:adminId/reinstate` | The **target** is a Developer | `administrators.suspend` | Acting on an Admin or Support administrator |
| `POST /money/payouts/:payoutId/mark-paid` | Amount **≥ 2 000 000 XAF** | `money.payouts.mark_paid` | Below the threshold; and **rejecting** a payout is never queued |
| `POST /refunds/:refundId/approve` (and `POST /refunds` with `approveNow`) | The request's `grossAmount` (read off the row) **≥ 2 000 000 XAF** | `orders.refund` | Below the threshold; reject, retry, resolve-unknown and settle-external are never queued. ⚠ **Separately, at ANY amount**, a refund to a **typed** number may not be approved by the administrator who typed it (`409 REFUND_SECOND_APPROVER_REQUIRED`) — see [refunds.md](refunds.md#four-eyes) |
| `POST /money/earnings/clawbacks/:ownerType/:ownerId/write-off` | `amount` **≥ 2 000 000** | `money.earnings.clawback.write_off` | Below the threshold |

Three properties a client should rely on:

- The approver **cannot be the requester** — `403 AUTHZ_APPROVAL_SELF_APPROVAL`.
- Requests expire after `ADMIN_APPROVAL_TTL_S` (default **24 h**) — `409 AUTHZ_APPROVAL_EXPIRED`.
- The precondition is **re-checked at approval time**. A payout resolved while the request sat
  in the queue is refused with `PAYOUT_NOT_PENDING` rather than paid twice.

Quorum sits on the **irreversible** direction only. Marking a payout paid asserts money has
left the platform and nothing can undo it; rejecting returns it to the owner's balance and they
can ask again. The same reasoning keeps demotion out of the tier rule.

See [authorization.md](authorization.md) for the `/approvals` endpoints.

---

## The four sensitivity flags

A permission carrying any of these is **sensitive**, and sensitivity has two mechanical
consequences: it can never be acquired by a family-wide grant (a human must type its name),
and the boot-time grant assertion enforces the level restrictions below.

| Flag | Meaning | Enforcement |
|---|---|---|
| `financial` | Moves money, changes a record money is computed from, **or discloses a payment destination** | **Refused to Support (tier 3) at boot**, except the one name on a typed allowlist |
| `escalation` | Changes who is an administrator or what level they hold | **Developer (tier 1) only, at boot** |
| `destructive` | Irreversible, or reversible only by hand | Never granted by family expansion |
| `dual-control` | Queued for a second administrator | Never granted by family expansion |

There is no wildcard grant anywhere in the policy. A `'*'` would silently hand a level every
permission added in future, including one written next quarter for a job nobody has thought
about yet.

`money.payouts.destination.read` is the flag's edge case worth knowing: it is a **read** that
carries `financial`, because its *output* is the material a fraudulent payout instruction is
built from. `money.earnings.read` and `cod.overview.read` are unflagged and belong that way —
do not reach for `financial` merely because a read concerns money.

**`money.payouts.triage` is the second edge case, and it is the only `financial` permission any
Support administrator holds** (ADR-024). It is flagged honestly rather than conveniently: one of
its two verdicts moves money between columns, because a payout request holds the owner's whole
balance in `requested_balance` from the moment it opens and **rejecting releases that hold** back
to `available_balance`. Endorsing touches nothing. Rather than mis-flag it to make the grant table
accept it, the grant table takes a **named exemption** — `TIER_3_FINANCIAL_ALLOWLIST` in
`tier-grants.ts`, a one-element array, so admitting a second name is a deliberate two-file change.
The line it draws: **Support may release a hold back to the owner it belongs to, and may never
send money out of the platform.** `money.payouts.mark_paid` is a separate permission tier 3 does
not hold, and no combination of triage verdicts causes money to leave.

⚠ **Since the refund queue (2026-10-05) it is no longer the only one: `orders.refund.request` is the second name on `TIER_3_FINANCIAL_ALLOWLIST`.** Raising a refund request PAUSES the seller's earnings (owner decision C-4) — holding somebody's money is financial by this catalog's definition — and sends nothing: the request waits for an approver holding `orders.refund`. Same line, from the other side: *Support may hold, never send.* A rejection lifts the hold, and nothing leaves the platform.

⚠ **Its COD sibling `cod.triage` is deliberately NOT flagged, and the asymmetry is real.** A COD
deposit or remittance sitting in `declared` holds **nothing** — only a *confirmed* one moves cash —
so neither endorsing nor rejecting one is a money movement. It therefore needs no exemption and
takes none, and being unflagged means `allInFamily('cod')` expands it to Admin without anyone
typing it in by hand. It does **not** grant confirming: `cod.deposits.confirm` and
`cod.remittances.confirm` stay `financial` and stay out of Support's reach.

### Five reads are audited, and four of them are held by Support

"Reads are not actions" is the rule, and it holds because a read leaves no state behind — so the
permission gate is the whole control and a row per read would be volume with nothing to say.
**Five routes break it**, all for the same reason: their *output* **is** the disclosure.

| Permission | Route | What it discloses | Held by Support |
|---|---|---|:-:|
| `money.payouts.destination.read` | `GET /money/payouts/:payoutId/destination` | A beneficiary's account number | no (`financial`) |
| `agents.tracking.read` | `GET /agents/:agentId/live-position` | Where a person is, right now | **yes** |
| `shipments.tracking.read` | `GET /shipments/:shipmentId/tracking-trail` | Where a person went, over one delivery | **yes** |
| `files.content.read` | `GET /files/:fileId/content` | The bytes of a private file — a delivery-proof photograph, a vendor's saleable digital product | **yes** |
| `orders.refund.read` | `GET /refunds/proofs/:fileId` | A refund proof picture — a customer's phone number and a personal conversation, or a receipt. Only the proof route is audited; the queue and the detail are ordinary reads | **yes** |

⚠ **The permission is audited on the disclosing route only, not everywhere it is accepted.**
`agents.tracking.read` also opens `GET /agents/:agentId/tracking-presence` and
`shipments.tracking.read` also opens `GET /shipments/:shipmentId/tracking-events`; neither emits
a coordinate, and neither writes a row. Four permissions, four audited routes — see the § on
`files` below for why `files.library.read` is *not* the fifth.

For a disclosure, "who *may*" is not the interesting question; **"who *did*, and how often"** is.
An administrator who unmasks forty positions in an afternoon is doing something other than
answering tickets, and nothing else in this service would ever see it.

The two tracking permissions are **unflagged** and reach Support deliberately — *"where is my
delivery right now"* is what a ticket asks, and refusing it to the tier that answers tickets
escalates every one of them. **The audit is the other half of that decision**: on every
coordinate-emitting read the row commits **before** the disclosure and its failure is not caught,
so with the audit store unreachable nothing is disclosed. Widening the audience and adding the
record were one decision, not two. See [ADR-020](../../docs/ADR-020-ADMIN-DATA-DOOR.md) D-5.

---

## The matrix

● granted  ·  not granted  ·  **†** = catalogued policy with **no endpoint built yet**
(**4** of 160 permissions — down from 27, and the four that remain each have a written reason
below. The policy is decided ahead of the surface, deliberately.)

### `agents`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `agents.read` | read | ● | ● | ● | — | View delivery agents, their history, COD allocation, tracking policy and eligibility |
| `agents.status.set` | write | ● | ● | · | — | Activate or suspend an agent (a reason is required to suspend) |
| `agents.ban` | write | ● | ● | · | destructive | Permanently ban an agent from the platform |
| `agents.kyc.review` | write | ● | ● | · | — | Approve or reject an agent’s identity documents — this is what lets an agent work |
| `agents.tracking.set` | write | ● | ● | · | — | Override an agent’s live-location tracking permission |
| `agents.tracking.read` | read | ● | ● | ● | — | Read an agent’s live tracking state and live position from geo-tracker — every position read is recorded in the audit trail |
| `agents.cod_threshold.set` | write | ● | ● | · | financial | Pin (or release) how much cash on delivery an agent may hold, overriding the 500 000 default |
| `agents.transfer` | write | ● | ● | · | — | Move an agent from one delivery agency to another |
| `agents.contracts.manage` | write | ● | ● | · | — | Suspend, reinstate or terminate one agent↔agency contract (never its terms) |

### `agencies`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `agencies.read` | read | ● | ● | ● | — | View delivery agencies and their details |
| `agencies.verify` | write | ● | ● | · | — | Approve a delivery agency’s business verification — this is what lets a pending agency operate |
| `agencies.deactivate` | write | ● | ● | · | destructive | Deactivate a delivery agency — cascades a suspension across every vendor product that defaults to it |
| `agencies.reactivate` | write | ● | ● | · | — | Reactivate a previously deactivated delivery agency |
| `agencies.cod_limit.set` | write | ● | ● | · | financial | Pin (or release) how much cash on delivery an agency may hold, overriding the 1 000 000 default (2026-10-02) |
| `agencies.cod.restrict` | write | ● | ● | · | financial | Switch cash on delivery off for a delivery agency, or back on — it receives no new COD work while restricted (2026-10-10) |
| `agencies.claims.charge` | write | ● | ● | · | financial | Charge a damage claim to a delivery agency for a parcel damaged in delivery, up to its own per-item limit (2026-10-22) |

### `billing`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `billing.plans.read` | read | ● | ● | · | — | View subscription plans |
| `billing.plans.manage` | write | ● | ● | · | — | Create and edit subscription plans |
| `billing.plans.delete` | write | ● | ● | · | destructive | Delete a subscription plan |
| `billing.subscriptions.assign` | write | ● | ● | · | financial | Assign a plan to a vendor, agency or agent — changes what they are billed |

### `cod`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `cod.overview.read` | read | ● | ● | ● | — | View the cash-on-delivery position across the platform |
| `cod.remittances.read` | read | ● | ● | ● | — | View cash remittances declared by agencies |
| `cod.remittances.confirm` | write | ● | ● | · | financial | Confirm a cash remittance — settles collections FIFO and unlocks the agency’s earnings |
| `cod.remittances.reject` | write | ● | ● | · | financial | Reject a declared cash remittance |
| `cod.deposits.read` | read | ● | ● | ● | — | View cash deposits paid directly to the platform |
| `cod.deposits.create` | write | ● | ● | · | financial | Record cash received directly from an agent or agency |
| `cod.deposits.confirm` | write | ● | ● | · | financial | Confirm a recorded cash deposit |
| `cod.deposits.reject` | write | ● | ● | · | financial | Reject a recorded cash deposit |
| `cod.discrepancies.read` | read | ● | ● | · | — | View cash discrepancies raised against agents and agencies |
| `cod.discrepancies.resolve` | write | ● | ● | · | financial | Resolve a cash discrepancy, deciding who absorbs the shortfall |
| `cod.holders.read` | read | ● | ● | · | — | View which agents and agencies are currently holding platform cash |
| `cod.trust.adjust` | write | ● | ● | · | financial | Manually adjust an agent’s cash trust score, changing how much they may carry |
| `cod.triage` | write | ● | ● | ● | — | Endorse a declared COD deposit or remittance as genuine — never confirms cash |

**Support reaches four names here, and every one that moves cash is still Admin and above**
(ADR-024). The three reads plus `cod.triage`; the seven `financial` writes — including
`cod.deposits.create`, the one route that asserts money arrived — are unchanged. The line is
narrower than "nothing here is Support's" and it is still a line: **a reviewer may say a declared
handover looks genuine; only an Admin may say the cash arrived.**

⛔ **Endorsement gates nothing.** An un-endorsed remittance is exactly as confirmable as an
endorsed one, so do not disable a confirm control on a missing `triage`. And the triage surface is
smaller than the table suggests: `POST /cod/deposits/:depositId/triage` reaches
**platform-recipient deposits only**, because jovi-mall refuses an administrator on an
agency-recipient deposit — that handover is counter-signed by the agency itself and the platform
never saw the cash. Remittances are all administrator-confirmed, so triage applies to every one.
Full contract in [cod.md](cod.md).

### `money`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `money.earnings.read` | read | ● | ● | · | — | View platform earnings and the earnings ledger |
| `money.earnings.platform.read` | read | ● | · | · | financial | View what the platform itself earned, in amounts — its commission and bargain-fee accounts, ledger and summary |
| `money.payouts.read` | read | ● | ● | ● | — | View the payout request queue |
| `money.payouts.mark_paid` | write | ● | ● | · | financial, dual-control | Mark a payout request as paid — records that money has left the platform |
| `money.payouts.reject` | write | ● | ● | · | financial | Reject a payout request |
| `money.payouts.triage` | write | ● | ● | ● | financial | Endorse a payout request as genuine, or reject it — never sends money |
| `money.payouts.destination.read` | read | ● | ● | · | financial | Reveal the full payout destination (account or mobile number) on one payout request — every reveal is recorded in the audit trail |
| `money.payments.read` | read | ● | ● | ● | — | View gateway payment and refund settlements |
| `money.statements.send` | read | ● | ● | ● | — | Download or email an account holder's full statement of orders, fees, COD, payouts, credits and plans — every request is recorded in the audit trail |
| `money.splits.read` | read | ● | ● | ● | — | View who gets what from one order — vendor, platform commission and bargain fee, agency, agent — and why |
| `money.earnings.pause` | write | ● | ● | · | financial | Pause or resume the payout of an order’s or booking’s earnings — paused money is never released (2026-10-05) |
| `money.earnings.clawback.write_off` | write | ● | ● | · | financial, dual-control | Write off a refund debt an owner owes the platform — the platform absorbs the loss (refund flow, 2026-10-05) |

**Payout review is two stages and only one of them moves money** (ADR-024). `money.payouts.triage`
opens `POST /money/payouts/:payoutId/triage`, the pre-screen: a reviewer endorses the request as
genuine, which moves no money, changes no status and gates nothing. It is the only permission on
this surface a Support administrator can **write** with, and — with `money.payouts.read` beside it
— one of only three they hold here.

⚠ **The rejection is not a second triage verdict; it is the same terminal write anyone else
makes.** `POST /money/payouts/:payoutId/reject` accepts **either** `money.payouts.reject` **or**
`money.payouts.triage`, so a reviewer and an approver reach one code path and close the record one
way. That release is what makes the triage permission `financial` — see the § on the flags above,
and the `/reject` row among the `any`-mode writes under Composite guards below.

⛔ **Endorsement is advisory. A payout nobody has endorsed is exactly as payable as one that has
been** — do not disable an approve control on a missing `triage`, because an empty Support queue
must never stall payments. Sending stays `money.payouts.mark_paid`, which tier 3 does not hold and
cannot reach. Full contract in [money.md](money.md).

### `orders`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `orders.read` | read | ● | ● | ● | — | Search orders and view an order’s detail and timeline |
| `orders.disputes.read` | read | ● | ● | ● | — | View the order dispute queue |
| `orders.disputes.resolve` | write | ● | ● | · | financial | Resolve an order dispute, deciding who is paid |
| `orders.intervene` | write | ● | ● | · | — | Manually change an order’s state to unblock it |
| `orders.refund` | write | ● | ● | · | financial, dual-control | Refund an order, in full or in part — approve, reject or retry a refund request |
| `orders.refund.read` | read | ● | ● | ● | — | View the refund queue, a refund request, and its proof pictures (every proof opened is recorded in the audit trail) |
| `orders.refund.request` | write | ● | ● | ● | financial | Raise a refund request for an approver — holds the seller’s earnings, never sends money |
| `orders.refund.settle_external` | write | ● | ● | · | financial | Record a refund as paid outside the platform, with a picture proof — completes it |

**The refund queue** ([refunds.md](refunds.md)). Support **reads** and **raises**: a request is `awaiting_approval`, sends nothing, and holds the seller's earnings until it is decided — which is why `orders.refund.request` is honestly `financial` and admitted to tier 3 by name, on the `money.payouts.triage` line: *Support may hold, never send*. Approving, rejecting, retrying and resolving a stuck transfer are `orders.refund`; recording a payment made outside the platform is `orders.refund.settle_external`; both are tiers 1 + 2 only.

### `support`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `support.errors.lookup` | read | ● | ● | ● | — | Look up an error a vendor, agency, agent or customer hit, by its reference |
| `support.automation.lookup` | read | ● | ● | ● | — | See whether the customer bot was degraded on a channel, and when — the narrowest of the three views of the automation failure feed |
| `support.tickets.read` | read | ● | ● | ● | scoped:tickets | View support tickets |
| `support.tickets.create` | write | ● | ● | ● | — | Open a support ticket on someone’s behalf |
| `support.tickets.update` | write | ● | ● | ● | scoped:tickets | Edit a ticket’s subject, body, status or priority |
| `support.tickets.assign` | write | ● | ● | ● | — | Assign a ticket to an administrator, or take it from the unassigned queue |
| `support.tickets.lifecycle` | write | ● | ● | ● | scoped:tickets | Close and reopen tickets |
| `support.tickets.followers.manage` | write | ● | ● | ● | scoped:tickets | Add and remove ticket followers |
| `support.tickets.notes.read` | read | ● | ● | ● | scoped:tickets | Read internal notes on a ticket — never visible to the customer |
| `support.tickets.notes.write` | write | ● | ● | ● | scoped:tickets | Add an internal note to a ticket |
| `support.tickets.attachments.read` | read | ● | ● | ● | scoped:tickets | View files attached to a ticket |
| `support.tickets.attachments.write` | write | ● | ● | ● | scoped:tickets | Attach a file to a ticket, or remove one |
| `support.reference.read` | read | ● | ● | ● | — | Look up the orders and products a ticket can reference |

### `content`

Fourteen routes at `/api/v1/content` since Phase 5 Part A — the one ported family that **moved
ownership** rather than delegating. This service writes `articles` and `article_authors`
directly; jovi-mall keeps the Mongoose schema, the indexes and the public reader. Full contract
in [content.md](content.md).

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `content.articles.read` | read | ● | ● | ● | — | View and preview articles, published or not |
| `content.articles.write` | write | ● | ● | ● | — | Create and edit articles |
| `content.articles.publish` | write | ● | ● | · | — | Publish, unpublish and archive articles — this is what the public sees |
| `content.articles.delete` | write | ● | ● | · | destructive | Delete an unpublished article draft — refused once it has ever been published |
| `content.authors.read` | read | ● | ● | ● | — | View article authors |
| `content.authors.write` | write | ● | ● | ● | — | Create and edit article authors |
| `content.authors.delete` | write | ● | ● | · | destructive | Delete an article byline no article credits |

Support holds read and write and **not** publish or delete, so a Support administrator may fix a
typo in live prose but cannot decide what the public sees. The four names are granted one by one
rather than by family sweep: `allInFamily('content')` skips the two `destructive` deletes on its
own but **not** `publish`, which carries no flag (Phase 5 P-1).

### `files`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `files.resolve` | read | ● | ● | ● | — | Resolve file ids returned by this service into names, types and URLs |
| `files.content.read` | read | ● | ● | ● | **audited** | Open a file’s contents, including delivery proofs and other private files — every read is recorded in the audit trail |
| `files.orphans.read` | read | ● | ● | · | — | List uploaded files no record refers to |
| `files.library.read` | read | ● | ● | · | — | Browse every uploaded file on the platform, with its owner and what uses it |
| `files.upload` | write | ● | ● | · | — | Upload a file to the platform as the administration |
| `files.delete` | write | ● | · | · | destructive | Permanently delete a file from storage — unrecoverable |

**`files.content.read` is a separate name from `files.resolve`, and the reason is the whole
point of it.** Resolve is held by every tier because it discloses nothing the caller did not
already have — they hold an id that arrived on a record they were allowed to read, and turning
it into a name and a size adds nothing. **That reasoning stops at the metadata.** Opening the
file discloses a delivery-proof photograph (a place, a time, usually a residence) or a vendor's
saleable `digital/` product. Different acts get different names; the platform made the same call
for `money.payouts.destination.read`.

**Support holds it, and the audit row is the other half of that decision.** "The courier says
they delivered it and I never got it" is a Support ticket and the proof photo is its answer —
refusing them escalates every one to a tier that knows less about it. That is the same trade
already made for `agents.tracking.read`. What bounds it is not the grant but the record: **every
read commits an audit row before the bytes are fetched, and a failure of that write is not
caught**, so with the audit store unreachable nothing is disclosed.

⚠ **No `reason` is required**, unlike the two tracking disclosures — an operator opens many
images inside one dispute, and a per-image prompt becomes a box somebody types "dispute" into
forever. See [files.md](files.md#get-apiv1filesfileidcontent).

**`files.library.read` is the mount's rule in its third instance: a listing gets its own name.**
`files.resolve` is grantable to every tier on one argument — the caller already holds the id, so
resolving it discloses nothing new — and **that argument does not survive enumeration.** A caller
who can browse does not need to hold an id. `files.orphans.read` established the rule; the media
library follows it, and draws the same line at Support for the same reason.

⚠ **It is NOT audited, and the dashboard asked for the opposite.** Their case was good and is
recorded rather than waved away: this route discloses something the other four cannot, because it
enumerates. It was declined because ADR-006 D-5's exception test is *"the output IS the
disclosure"* — true of a payout destination, a live position, a trail and a file's bytes, and not
of a filename and a size — and because `files.orphans.read` already enumerates on this mount
unaudited. Auditing a *browse* surface also dilutes the trail it is meant to protect: an operator
paging a media picker would generate more rows in a minute than the four real disclosures do in a
week. **Adding it later is purely additive** — a catalogued action and one line on the route. See
[ADR-021](../../docs/ADR-021-ADMIN-MEDIA-LIBRARY.md) D-6.

**`files.upload` is the first write path for files on this service, and it IS audited** — because
it is a write, and every write here is. No exception argument was needed. The row matters more
than most: jovi-mall stamps the file `ownerId: <X-Actor-Id>`, an id in *this* service's database
that jovi-mall can never dereference, and it audits nothing on its own side because it
authenticates a **service** rather than a person. This row is the only record of who uploaded it.

⚠ **Support holds `content.articles.write` and not this**, so a Support administrator can fix a
typo in a live article and cannot add a picture to it. That asymmetry is deliberate and matches
the line every other `files.*` name draws; `test:files` § 5 pins it, because *"Support can already
edit the article"* is exactly the argument that would widen it without anyone revisiting the
enumeration question.

### `messaging`

Renamed from `broadcast` at Phase 5 Part C, along with its one permission. Nothing here
fans out: one message, one recipient, no audience and no delivery record.

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `messaging.telegram.send` | write | ● | ● | · | — | Send one Telegram message to one connected account |

A send cannot be recalled, so the audit row carries **the recipient and the full message
body** (Phase 5 O-2) — the only useful question about an un-undoable act is what was said
to whom. The body is operator-authored free text; the standard credential redaction and
size cap still apply to it.

### `users`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `users.read` | read | ● | ● | ● | — | Search users across every role and view their detail |
| `users.update` | write | ● | ● | · | — | Change a user’s login email or phone number |
| `users.suspend` | write | ● | ● | · | — | Suspend or reinstate a user account, blocking sign-in on every device |
| `users.sessions.revoke` † | write | ● | ● | · | — | Force a user to sign out of every device |
| `users.password.reset` | write | ● | ● | · | — | Send a user a password-reset link over email, WhatsApp or Telegram |
| `users.login_link.send` | write | ● | ● | · | — | Send a customer a passwordless sign-in link over email, WhatsApp or Telegram |
| `users.bot_memory.reset` | write | ● | ● | ● | — | Reset the customer bot’s conversation memory for one user, so their next chat starts fresh |
| `users.close` | write | ● | ● | · | destructive | Ask a user to close one of their roles (they must confirm; irreversible once they do) |
| `users.cod.restrict` | write | ● | ● | · | — | Switch cash on delivery off for a customer, or back on — they cannot place a COD order while restricted (2026-10-10) |
| `users.team.manage` | write | ● | ● | · | destructive | Suspend, reinstate or remove a staff member of a vendor or agency business (2026-11-30) |
| `users.roles.manage` † | write | ● | · | · | destructive | Add or remove a user’s platform roles |

`users.bot_memory.reset` is the one `users` write Support holds, by the owner's decision
(2026-09-22). It deletes no order, message record or account data, only what the bot remembers
of the chat. So the ticket that reports a confused bot can be closed at the level that received
it. It carries no flag: `destructive` would make the boot check refuse it to Support.

`users.team.manage` (2026-11-30, jovi-mall TEAM-ACCOUNTS-PLAN WP-12) suspends, reinstates or
removes one staff member of a vendor or agency business — `POST /team-members/:memberId/{suspend,
reinstate,remove}` ([users.md § Team members](users.md#team-members)). It is **`destructive`** like
`users.close`, so `allInFamily('users')` leaves it out: it is named in Admin's explicit block and
the boot check refuses it to Support. An administrator lifts only an administrator's suspension.

`users.cod.restrict` (2026-10-10) switches cash on delivery off for one customer, and back on.
It is **unflagged, like `users.suspend`**, and reaches Admin the same way, through the family
grant. ⚠ Support does **not** hold it, and no boot check enforces that — the same position as
`users.password.reset`: Support's grants are a hand-written list and this name is not on it
(`npm run test:users` § 7b pins it). Its agency twin, `agencies.cod.restrict`, *is* flagged
`financial`, because an agency holds the platform's cash and a customer only hands it over.

### `vendors`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `vendors.read` | read | ● | ● | ● | — | Search vendors and view their detail, store, catalogue and settings |
| `vendors.kyc.review` | write | ● | ● | · | — | Approve or reject a vendor’s business verification |
| `vendors.suspend` | write | ● | ● | · | — | Suspend or reinstate a vendor, taking their listings off sale |
| `vendors.products.manage` | write | ● | ● | · | — | Take a vendor’s product off sale, or put it back, as platform oversight |
| `vendors.settings.manage` | write | ● | ● | · | — | Change a vendor’s platform-governed order settings — not their commission |

### `catalog`

The shared product-category list (2026-10-04, [categories.md](categories.md)). Its own family:
a category belongs to no vendor, and a merge rewrites many vendors' products at once.

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `catalog.categories.read` | read | ● | ● | ● | — | List the shared product categories, with how many products use each |
| `catalog.categories.manage` | write | ● | ● | · | destructive | Rename, merge or delete a shared product category (a merge moves every product) |
| `catalog.listings.read` | read | ● | ● | ● | — | The service-listing review queue and each listing, public fields only |
| `catalog.listings.contacts.read` | read | ● | ● | ● | — | A listing's hidden contacts (WhatsApp, phone, email, links, pin, video); every view audited before the read |
| `catalog.listings.review` | write | ● | ● | ● | — | Approve or reject a submitted listing or revision |
| `catalog.listings.suspend` | write | ● | ● | ● | — | Take a live listing offline, and put it back |
| `catalog.listings.reveals.refund` | write | ● | ● | · | financial | Refund a contact reveal from a provider's report (credits back to the provider's wallet) |
| `catalog.listings.reveal-block` | write | ● | ● | ● | — | Block a customer from unlocking one listing's contacts, and lift the block |

`catalog.categories.manage` is **destructive**, so `allInFamily('catalog')` leaves it out and
tier 2 names it by hand. A merge has no undo.

### `reviews`

Ratings and reviews of products and deliveries (2026-10-05, [reviews.md](reviews.md)). Every
review publishes the moment it is written; these are the after-the-fact moderation rights.

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `reviews.read` | read | ● | ● | ● | — | List and open product and delivery reviews, with who wrote them and what was done to them |
| `reviews.moderate` | write | ● | ● | ● | — | Hide a published review, or put a hidden one back |
| `reviews.delete` | write | ● | ● | ● | destructive | Delete a review for good — its author may then write a new one |

**Support holds `reviews.delete`, and that is a deliberate, named exception** (owner decision,
2026-10-05). The grant table refuses any destructive permission to tier 3, except names on
`TIER_3_DESTRUCTIVE_ALLOWLIST`, and `reviews.delete` is the only one there. The line it
draws: Support may remove words somebody published, but may never destroy a record that
money, identity or history hangs off. `allInFamily('reviews')` gives tier 2 read and moderate,
and `reviews.delete` is named by hand for every tier.

> **The `customers` family is gone** (Phase 5 Part D, [ADR-017](../../docs/ADR-017-PHASE-17-CLOSEOUT.md)
> D-1). `customers.read` and `customers.suspend` were catalogued, **granted**, and backed no
> route — the only pair on the unbuilt list in that state, which is why they were deleted rather
> than left with a rationale: a granted permission with no endpoint appears in an
> administrator's effective set and promises a surface that does not exist.
>
> **No capability was lost.** The `users` family already covers customers role-agnostically:
> `GET /users?role=customer` is the directory, `GET /users/:userId` composes the `customer`
> role-profile, `POST /users/:userId/{suspend,restore}` is the suspension (audited
> `users.suspend` / `users.reinstate`), and order history is `orders.read?customerId=`.

### `shipments`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `shipments.read` | read | ● | ● | ● | — | Search shipments and view their detail and assignment state |
| `shipments.tracking.read` | read | ● | ● | ● | — | Read a delivery’s GPS trail and tracking events from geo-tracker — every trail read is recorded in the audit trail |
| `shipments.reassign` | write | ● | ● | ● | — | Manually move a shipment to a different agent or agency — incl. `force: true` (Support since 2026-10-02) |
| `shipments.cancel` | write | ● | ● | · | destructive | Cancel a shipment already in progress |

### `bookings`

Service bookings (2026-10-27) — the counterpart of `orders` for bookable services. See [bookings.md](bookings.md).

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `bookings.read` | read | ● | ● | ● | — | Search bookings and view a booking with everyone involved, its payments, refunds and history |
| `bookings.access.read` | read | ● | ● | · | — | See a booking’s meeting link and the vendor’s instructions |
| `bookings.remind` | write | ● | ● | ● | — | Send the customer their appointment reminder again |
| `bookings.intervene` | write | ● | ● | · | — | Re-check a stuck booking payment with the provider, or withdraw a stale proposal of a new time |
| `bookings.settle` | write | ● | ● | · | financial | Cancel a booking (the customer is refunded), complete it (the vendor is paid), or record a cash payment |

### `referrals`

The referral program (2026-11-02). See [referrals.md](referrals.md).

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `referrals.read` | read | ● | ● | ● | — | View the referral settings, partners, the accounts they referred and their rewards |
| `referrals.partners.decide` | write | ● | ● | ● | — | Approve, reject, suspend, reinstate or terminate a referral partner |
| `referrals.partners.balance` | write | ● | ● | · | financial | Release a suspended or terminated referral partner's frozen balance for withdrawal |
| `referrals.settings.write` | write | ● | · | · | financial | Change referral rates and durations, globally or for one partner, and switch the program on or off |

Support reads every booking and can resend its reminder, but never sees the meeting link itself: "I can't see my link" is answered with `GET /bookings/:id/access` (why it is locked) and a resent reminder. `bookings.access.read` and `bookings.intervene` are unflagged, so they reach tier 2 through `allInFamily('bookings')`; Support simply does not name them.

### `administrators`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `administrators.read` | read | ● | ● | · | — | View the administrator directory |
| `administrators.create` | write | ● | ● | · | — | Create an administrator account at a level below your own |
| `administrators.update` | write | ● | ● | · | — | Edit another administrator’s profile details |
| `administrators.suspend` | write | ● | ● | · | dual-control | Suspend or reinstate an administrator, ending all their sessions. Acting on a Developer requires a second Developer’s approval |
| `administrators.tier.set` | write | ● | · | · | escalation, dual-control | Change an administrator’s level. Promoting to Developer requires a second Developer’s approval |
| `administrators.sessions.read` | read | ● | ● | · | — | See another administrator’s active sessions |
| `administrators.sessions.revoke` | write | ● | ● | · | — | Sign another administrator out of every device |
| `administrators.password.reset` | write | ● | ● | · | — | Issue a new one-time password to another administrator, ending all their sessions |
| `administrators.mfa.reset` | write | ● | · | · | escalation | Clear another administrator’s two-factor enrolment so they can enrol again |
| `administrators.activate` | write | ● | · | · | escalation | Activate a pending administrator once their employee record is complete |

⚠ **`administrators.activate` is tier 1 not because activation is a senior act, but because it
requires reading the employee record** — and only tier 1 may. An Admin able to activate would be
admitting a person whose file they cannot open. The consequence is deliberate: a tier-2 Admin can
CREATE a Support account and cannot turn it on.

### `employees`

**Added 2026-09-14 (ADR-023). The narrowest family on this service: tier 1 and the subject, and
nobody else at any tier.**

⚠ **Its existence as a separate family IS the access control.** Tier 2 holds
`allInFamily('administrators')`, so a permission for the staff record living *there* would be a
permission an Admin holds — and a colleague's salary, date of birth and home address is not
something an Admin may read. Neither name carries an `escalation` or `financial`-only guard that
would keep it out of a family sweep on its own (`employees.read` is an ordinary read, and
flagging it otherwise would misdescribe it here), so a **boot assertion** refuses the family to
any tier but 1.

⚠ **Neither of these is how the SUBJECT reads their own record.** That is `selfService` —
`/employees/me` — because every administrator maintains their own by definition. These two are
for reading and writing somebody *else's*.

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `employees.read` | read | ● | · | · | — | Read another administrator’s employee record — identity, contacts, address and salary |
| `employees.employment.write` | write | ● | · | · | financial | Set another administrator’s position, contract terms and monthly salary |

⚠ **`employees.read` does not disclose the DOCUMENTS.** The record returns file ids; the bytes
need `files.content.read`, which is audited per file and fail-closed. The two are separate
exposures and are separately recorded.

⚠ **`employees.employment.write` is narrower than its name.** It cannot touch the personal,
identity, address, contact or payout halves — those have no administrative write path at all. An
employee states their own facts; the company states its terms.

### `approvals`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `approvals.read` | read | ● | ● | · | — | View the queue of actions waiting for a second administrator’s approval |

### `permissions`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `permissions.read` | read | ● | ● | · | — | View which permissions each administrator level holds |

### `audit`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `audit.read` | read | ● | ● | ● | scoped:audit | Search the record of every administrator action |
| `audit.export` | read | ● | ● | · | destructive | Export the audit record for compliance, making exported rows eligible for retention purge |

### `notifications`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `notifications.read` | read | ● | ● | ● | — | Read the administrator inbox and platform alerts |
| `notifications.manage` † | write | ● | ● | · | — | Configure which events raise an administrator alert |

### `system`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `system.health.read` | read | ● | ● | · | — | View database, cache and downstream service health |
| `system.workers.read` | read | ● | ● | · | — | View background worker status and schedules |
| `system.outbox.read` | read | ● | ● | · | — | Inspect the outbound event queue and its depth |
| `system.metrics.read` | read | ● | ● | · | — | View the platform service's operational metrics, including per-route request volumes |
| `system.maintenance.read` | read | ● | ● | · | — | View whether the platform is in a maintenance window |
| `system.errors.read` | read | ● | ● | · | — | Investigate platform errors, including the internal message and unmasked details |
| `system.automation.read` | read | ● | ● | · | — | Investigate automation-layer failures — which workflow, which node, what it reported |

### `developer_tools`

| Permission | Action | 1 Dev | 2 Admin | 3 Support | Flags | Summary |
|---|---|:-:|:-:|:-:|---|---|
| `developer_tools.workers.trigger` | write | ● | · | · | destructive | Run a background worker immediately, against live data |
| `developer_tools.outbox.replay` | write | ● | · | · | destructive | Replay outbound events — downstream services will see them a second time |
| `developer_tools.webhooks.redeliver` † | write | ● | · | · | destructive | Redeliver a webhook to a downstream service |
| `developer_tools.catalogue.vectorise` | write | ● | · | · | destructive | Rebuild search vectors for the entire product catalogue |
| `developer_tools.feature_flags.read` | read | ● | · | · | — | View feature flag state |
| `developer_tools.feature_flags.set` | write | ● | · | · | destructive | Turn a feature flag on or off for the whole platform |
| `developer_tools.config.read` | read | ● | · | · | — | View non-secret runtime configuration |
| `developer_tools.maintenance.set` | write | ● | · | · | destructive | Put the platform into or out of a maintenance window, refusing writes or all traffic |
| `developer_tools.cache.flush` | write | ● | · | · | destructive | Delete cached keys from a named Redis database on the platform service |
| `developer_tools.logs.read` | read | ● | · | · | — | Search the platform service's logs, which are free text and can contain personal data |
| `developer_tools.database.inspect` | read | ● | · | · | — | Inspect the platform database's collections, sizes and index drift |
| `developer_tools.cache.inspect` | read | ● | · | · | — | List cache key names, types and TTLs in a named Redis database — never their values |
| `developer_tools.outbox.prune` | write | ● | · | · | destructive | Permanently delete delivered outbound events past a retention age |
| `developer_tools.payments.read` | read | ● | · | · | — | View which payment aggregator collects and pays out, and per-aggregator outcomes |
| `developer_tools.payments.set` | write | ● | · | · | destructive | Switch the payment aggregator for collections or payouts, Stripe, or the offered providers |
---

## The four `†` permissions, and why each is unbuilt

Every other catalogued name is behind a live route. These four are not, and each has a reason
that is a **decision** rather than a backlog item — none of them has an implementation anywhere
to port, so building one is new work with an open design question in front of it.

| Permission | Why there is no endpoint | Record |
|---|---|---|
| `users.sessions.revoke` | jovi-mall issues **stateless JWTs with no session store**, so there is nothing to delete from. `users.suspend` covers the need it was catalogued for: a suspended user's next refresh is refused. Building this means giving jovi-mall a session store first | ADR-007 |
| `users.roles.manage` | Removing a role has **no defined semantics** — it strands the Store a vendor owns, and nothing decides what happens to the catalogue, the orders or the payouts behind it. The question is a domain design, not a route | ADR-007 |
| `notifications.manage` | Service-wide wording would block a tier-3 administrator configuring **their own** preferences, which they already may. Splitting the name is the prerequisite | ADR-013 D-9 |
| `developer_tools.webhooks.redeliver` | **Every webhook mount in the platform is inbound.** There is no outbound delivery record to replay — jovi-mall's dispatcher owns its own retry, and geo-tracker's `/webhooks/node` dedups on `eventId` | ADR-012 |

Two names left this list rather than staying on it, and the difference is worth knowing:
`users.password.reset` was **built** during Phase 17 once the login-link work supplied the
delivery channel ADR-007 said it was blocked on, and `customers.read` / `customers.suspend` were
**deleted** at Phase 5 Part D — see the note in the matrix above for why a granted-but-unrouted
name is not the same kind of thing as an ungranted one.

---

## Composite guards

**Nineteen** endpoints require **more than one** permission (`all` mode) because they compose
data from two or three domains. A caller missing any one of them is refused.

⚠ **Corrected 2026-10-28 (BR-033 § 1).** This read *"Seventeen"*, and the `any`-mode section below
read *"four … twenty-one in all"*, while the route manifest held **19 + 8 = 27**. Two `all`-mode
activity feeds had landed unlisted (`/refunds/:refundId/activity` with the refund flow,
`/bookings/:bookingId/activity` with the bookings round), and so had four `any`-mode routes
(`/money/payouts/:payoutId/resolve-unknown` and the three `/money/transactions*` routes). Every
count here was re-derived from `routeManifest()`, not from grep.

| Endpoint | Requires |
|---|---|
| `GET /users/:userId/activity` | `users.read` + `audit.read` |
| `GET /vendors/:vendorId/activity` | `vendors.read` + `audit.read` |
| `GET /vendors/:vendorId/agencies` | `vendors.read` + `agencies.read` |
| `GET /agencies/:agencyId/activity` | `agencies.read` + `audit.read` |
| `GET /agencies/:agencyId/agents` | `agencies.read` + `agents.read` |
| `GET /agents/:agentId/activity` | `agents.read` + `audit.read` |
| `GET /agents/:agentId/contracts` | `agents.read` + `agencies.read` |
| `GET /agents/:agentId/cod-allocation` | `agents.read` + `agencies.read` |
| `GET /agents/:agentId/assignability` | `agents.read` + `agencies.read` |
| `GET /contracts/:contractId` | `agencies.read` + `agents.read` |
| `GET /orders/:orderId/activity` | `orders.read` + `audit.read` |
| `GET /shipments/:shipmentId/activity` | `shipments.read` + `audit.read` |
| `GET /shipments/:shipmentId/offers` | `shipments.read` + `agents.read` |
| `GET /cod/agents/:agentId/trust-events` | `cod.holders.read` + `agents.read` |
| `GET /money/payouts/:payoutId/activity` | `money.payouts.read` + `audit.read` |
| `GET /refunds/:refundId/activity` | `orders.refund.read` + `audit.read` |
| `GET /bookings/:bookingId/activity` | `bookings.read` + `audit.read` |
| `GET /accounts/:ownerType/:ownerId` | `money.earnings.read` + `billing.plans.read` + `cod.overview.read` |
| `GET /accounts/:ownerType/:ownerId/activity` | `money.earnings.read` + `billing.plans.read` |

The `/accounts` surface is composed this way on purpose: an account view carries a subscriber
plan and a COD liability as well as earnings, so gating it on `money.earnings.read` alone would
be a side door onto billing and COD data. **No `accounts` permission family exists**, and none
should be added.

`GET /contracts/:contractId` is composite for the same reason, and it is the argument for
`/contracts` existing as its own mount at all: a contract's payload names a party from **each**
directory — an agent and an agency — so holding one directory's read permission is not enough
to see it. (This row was missing from the table until BR-012, and the count above read
"Thirteen". admin-dash's own `ROUTE-MAP.md` and `MIGRATION-2026-08.md` § 8 — authored in
`frontend/admin-dash/api-doc/`, not part of this tree — were both already right.)

### The eight `any`-mode guards

Eight endpoints accept **any** of several permissions. **They are not all the same shape**, and the
difference decides what a client should do with them.

**Three are graded reads.** They return a *different projection* per level: the permission does not
decide whether you get an answer, it decides how much of the answer you see.

| Endpoint | Accepts any of | Contract |
|---|---|---|
| `GET /system/errors` | `developer_tools.logs.read`, `system.errors.read`, `support.errors.lookup` | [system.md](system.md) |
| `GET /automation/failures` | `developer_tools.logs.read`, `system.automation.read`, `support.automation.lookup` | [automation.md](automation.md) |
| `GET /automation/summary` | `developer_tools.logs.read`, `system.automation.read`, `support.automation.lookup` | [automation.md](automation.md) |

**Three more are a door onto a per-row filter.** Any one of five existing reads opens the route;
each transaction *kind* is then returned only to a caller who holds that kind's own reads, and a
detail whose kind the caller cannot read is a `403` naming them. No `money.transactions.read`
exists, deliberately: one granted to every tier would be a second way to reach rows the first
way withholds.

| Endpoint | Accepts any of | Contract |
|---|---|---|
| `GET /money/transactions` | `money.payments.read`, `money.payouts.read`, `cod.deposits.read`, `cod.remittances.read`, `money.earnings.read` | [transactions.md](transactions.md) |
| `GET /money/transactions/summary` | the same five | [transactions.md](transactions.md) |
| `GET /money/transactions/:kind/:id` | the same five | [transactions.md](transactions.md) |

**Two are writes.** The first is not graded at all: both holders perform exactly the same
thing, with the same body and the same result. The second is graded **by its body**: the door
admits either holder, and the handler then requires the permission matching `outcome`.

| Endpoint | Accepts any of | Contract |
|---|---|---|
| `POST /money/payouts/:payoutId/reject` | `money.payouts.reject`, `money.payouts.triage` | [money.md](money.md) |
| `POST /money/payouts/:payoutId/resolve-unknown` | `money.payouts.mark_paid`, `money.payouts.triage`. `outcome: "paid"` needs `mark_paid` (and is dual-controlled); `outcome: "failed"` needs `triage`, so Support can record it | [money.md](money.md#post-moneypayoutspayoutidresolve-unknown) |

⚠ **Do not model `/reject` as a graded read.** A reviewer's rejection is *terminal* — it closes the
request and releases the hold back to the owner's available balance — and there is deliberately no
second "reject" verdict on `/triage`, because two routes writing the same terminal state is how a
record ends up closed two different ways. This is also the route that makes `money.payouts.triage`
`financial`: without it accepting that name, the flag and its tier-3 exemption would be describing
a capability the permission did not have.

**These eight are not counted in the nineteen above**: nineteen `all`-mode guards plus eight
`any`-mode ones, **twenty-seven** composite guards in all.

⚠ **This count has been stale five separate times, so derive it rather than quoting it.** The
fifth was *"seventeen … four … twenty-one"* until 2026-10-28 (BR-033 § 1, see the note at the top
of this section). It
read *"Thirteen"* until BR-012 added `GET /contracts/:contractId`; *"fourteen `all`-mode plus the
`any`-mode one"* until BR-018 added `GET /vendors/:vendorId/agencies`; *"fifteen … sixteen in
all"* until a re-count found that `GET /agents/:agentId/cod-allocation` and
`GET /agents/:agentId/assignability` had never been listed and that the automation pair had landed
since; and *"three `any`-mode … twenty in all"* until 2026-09-22, when ADR-024's
`POST /money/payouts/:payoutId/reject` turned out to have been an `anyPermission` site all along.
Every composite guard is a `permission(a, b)` or `anyPermission(a, b, c)` argument at a
`defineRoute` call site, so the live route manifest can be counted instead of read:

```bash
grep -rn "anyPermission(" src/modules/*/routes/*.ts          # the any-mode guards
grep -rn "access: permission([^)]*,[^)]*)" src/modules/*/routes/*.ts   # the all-mode ones
```

---

## Level-specific notes

### What Support (tier 3) deliberately does **not** hold

- The administrator directory — `administrators.*` is entirely withheld, which is why
  `audit.read` is scoped: without the scope the audit feed would be a side door onto it.
- Anything `financial` — enforced at boot, not by review — **with exactly one exemption**,
  `money.payouts.triage`, which is named in a one-element allowlist rather than waved through
  by a weakened rule. Every other `financial` name is refused to tier 3 at boot as before.
- `audit.export`, because an export is the precondition for a retention purge and so carries
  `destructive`.
- Anything `destructive`, without exception — there is no allowlist for that flag.
- Every write on users, vendors, agencies, agents, orders, shipments, billing and money,
  with three exceptions: `users.bot_memory.reset`, which touches no platform record;
  `cod.triage`; and `money.payouts.triage`. The last two are **pre-screens** — they endorse a
  declaration as genuine. Neither confirms cash and neither sends money.

What Support **does** hold that surprises people, and the reason is the same each time — the
question arrives as a ticket, so refusing it to the tier that answers tickets escalates every one:

- `money.payments.read` (gateway settlements). *"Did my payment go through, and was I refunded"*
  is one of the commonest ticket questions, and the sharp fields — raw gateway payload, payload
  hash, idempotency key — are removed by **projection**, for everyone, rather than by permission.
  ⚠ **`/money/transactions` has no permission of its own** (2026-10-12). It opens on any one of
  `money.payments.read` · `money.payouts.read` · `cod.deposits.read` · `cod.remittances.read` ·
  `money.earnings.read`, and sends each kind of row only to a caller holding that kind's existing
  reads — so Support sees there exactly the payments, refunds, payouts and COD records it sees
  elsewhere. See [`transactions.md`](transactions.md) § Access.
- `money.statements.send` (account statements). *"Send me my statement"* arrives as a ticket.
  It is bounded by the audit row, committed before anything is read, and by jovi-mall choosing
  the recipient (the account's verified email only); the file never carries a payout account number.
- `money.splits.read` (one order's money split, 2026-10-04). *"Why did I receive this amount?"*
  is the per-order version of the statement question. Read-only, moves nothing, not audited — it
  carries no payout destination and names no customer.
- The three COD reads and `money.payouts.read`, so a reviewer can see the queue and the cash
  position they are being asked to pre-screen against.
- `cod.triage` and `money.payouts.triage` — the pre-screens themselves, and the latter is the
  only `financial` permission this tier holds anywhere.
- `agents.tracking.read`, `shipments.tracking.read` and `files.content.read`, all three of which
  are **audited per disclosure and fail closed**. See the § on audited reads above.

### What Admin (tier 2) deliberately does **not** hold

`administrators.tier.set` (changing anyone's level is a Developer act), `administrators.mfa.reset`,
`administrators.activate`, `files.delete`, `users.roles.manage`, **all** of `developer_tools` — and,
since ADR-023, **all** of `employees`. An Admin can manage the administrator directory and cannot
open a colleague's employment record.

### Developer (tier 1)

Holds everything. It is also the only level for which MFA enrolment is mandatory by default
(`ADMIN_MFA_REQUIRED_TIER`).

---

## Endpoints that expose this policy

| Endpoint | Access | Returns |
|---|---|---|
| `GET /api/v1/permissions/catalog` | any authenticated administrator | Every permission with its family, action, summary and flags |
| `GET /api/v1/permissions/me` | any authenticated administrator | The caller's own effective permission set — **build navigation from this** |
| `GET /api/v1/permissions/tiers` | `permissions.read` | The full level → permission matrix |

Full request/response detail in [authorization.md](authorization.md).
