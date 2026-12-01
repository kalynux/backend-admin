# `/agencies` — delivery agencies

**Verified against source on 2026-09-08** — all seven routes and their composed guards against the live route manifest, and every query parameter, sort allowlist, pinned status enum, `reason` requirement and the 366-day span against `agencies/validators/agency.validator.ts`.

Base path: `/api/v1/agencies`

The delivery network's businesses: the directory, the detail, the agent roster, the contract
history, and the three lifecycle verbs.

Design record: [`../../docs/ADR-009-DELIVERY-NETWORK.md`](../../docs/ADR-009-DELIVERY-NETWORK.md).

| Method | Path | Permission | Transport | Audited |
|---|---|---|---|---|
| `GET` | `/agencies` | `agencies.read` | direct read | — |
| `GET` | `/agencies/:agencyId` | `agencies.read` | direct read | — |
| `GET` | `/agencies/:agencyId/agents` | `agencies.read` **+** `agents.read` | direct read | — |
| `GET` | `/agencies/:agencyId/contract-history` | `agencies.read` | direct read | — |
| `GET` | `/agencies/:agencyId/activity` | `agencies.read` **+** `audit.read` | direct read | — |
| `GET` | `/agencies/:agencyId/verification` | `agencies.read` | **delegated** | — |
| `POST` | `/agencies/:agencyId/verify` | `agencies.verify` | **delegated** | ✅ |
| `POST` | `/agencies/:agencyId/reject` | `agencies.verify` | **delegated** | ✅ |
| `POST` | `/agencies/:agencyId/deactivate` | `agencies.deactivate` | **delegated** | ✅ |
| `POST` | `/agencies/:agencyId/reactivate` | `agencies.reactivate` | **delegated** | ✅ |
| `GET` | `/agencies/:agencyId/cod-limit` | `agencies.read` | **delegated** | — |
| `PUT` | `/agencies/:agencyId/cod-limit` | `agencies.cod_limit.set` (financial) | **delegated** | ✅ |
| `POST` | `/agencies/:agencyId/cod-limit/release` | `agencies.cod_limit.set` (financial) | **delegated** | ✅ |
| `GET` | `/agencies/:agencyId/cod-restriction` | `agencies.read` | **delegated** | — |
| `PUT` | `/agencies/:agencyId/cod-restriction` | `agencies.cod.restrict` (financial) | **delegated** | ✅ |
| `POST` | `/agencies/:agencyId/cod-restriction/lift` | `agencies.cod.restrict` (financial) | **delegated** | ✅ |

`agencies.read` is a Support-level lookup — answering a ticket about a stalled delivery needs
it. The three writes are Admin and above; `agencies.deactivate` is `destructive` and had to be
granted by name rather than by family expansion.

## The read rule for this domain

**Delegate a read whose answer is a *verdict* the platform acts on; read directly a read whose
answer is a *record*.** Directories, rosters and contract histories are records. Agent
eligibility, tracking policy and COD allocation are verdicts and are delegated — those three
live on the [agents](agents.md) surface.

## What this surface deliberately does not offer

| Missing | Why |
|---|---|
| **Editing an agency's policies** | Pricing, returns and damage terms are the agency's own commercial record, negotiated with the vendors connected to it. Every edit bumps `policyVersion`, which **pauses those connections for re-approval** — an administrator changing a price on their behalf would silently re-open every relationship they have. Unchanged by the dashboard-request round, which projected the terms' *content* and added no write |
| **Un-verifying** | Revoking a verification that gates nothing would be theatre. `deactivate` is the real lever |
| **Creating an agency** | Onboarding is a four-step flow that provisions a Magazin along the way. A row inserted from here would be missing it, and every later read would report a business with no name |

---

## `GET /agencies`

The directory.

| | |
|---|---|
| **Permission** | `agencies.read` |
| **Pagination** | `page`, `limit` |
| **Sorting** | `createdAt`, `updatedAt`, `status`. Default **`-createdAt`** |

**Business name is deliberately not sortable.** It lives on the Magazin, reached by a
`$lookup`, so no index on the joined collection can serve a sort on it. Sort a rendered page by
name client-side instead.

### Query parameters

| Parameter | Type | Notes |
|---|---|---|
| `search` | string, 1–120 | Matches the **business name** (on the Magazin), the contact name, the email, the phone, or — when the term is a 24-hex id — the **agency id or its user id** (the user id since 2026-10-12, BR-028; the same pair [`GET /vendors`](vendors.md) matches). **An id matches only whole:** exactly 24 hexadecimal characters, in either letter case. A shorter or longer term, or one with anything round it, is not read as an id; it is treated as text |
| `status` | `active` \| `pending_verification` \| `inactive` | |
| `verified` | boolean flag | Whether the business-verification flag is set. **Distinct from `status`, and the two can legitimately disagree** — nothing enforces verification today, so an `active` unverified agency is a real state, and finding those is exactly why this filter exists |
| `autoAssign` | boolean flag | Whether the agency opted into auto-assignment |
| `country` | 2 letters | ISO-3166 alpha-2, upper-cased |
| `from` / `to` | ISO-8601 instant | Creation range. **Max span 366 days** |

> ⚠ **`status: "active"` is NOT evidence that anybody vetted this agency, and it stopped
> being so on 2026-09-15.** It used to be: the account waited on an administrator, so
> reaching `active` meant a human had approved it. The two questions were split —
> **`status`** answers *may this account operate*, and the holder earns it themselves by
> verifying a phone number; **`kyc.status`** answers *has a human vetted this business*, and
> only an administrator writes it.
>
> Any trust badge, "verified business" marker or warning banner derived from
> `status === "active"` is now wrong — re-point it at `kyc.status`. And do not read
> verified-ness as `kyc.status !== "rejected"`: "never reviewed" is not approval, and on a
> young platform that is most accounts. Only `verified` means verified.


### Response (200)

```jsonc
{
  "success": true,
  "data": [
    {
      "id": "665c0011223344556677889a",
      "userId": "665b998877665544332211ff",
      "businessName": "Littoral Express",
      "logoFileId": "665c00112233445566778900",
      "contactName": "Nadège M.",
      "country": "CM",
      "status": "active",
      "onboardingComplete": true,
      "verified": true,
      "verifiedLegacyMirror": true,
      "autoAssignEnabled": true,
      "createdAt": "2025-09-12T08:00:00.000Z",
      "updatedAt": "2026-08-04T15:31:00.000Z"
    }
  ],
  "meta": { "total": 37, "page": 1, "limit": 20, "pages": 2 }
}
```

| Field | Notes |
|---|---|
| `businessName` | From the Magazin. `null` — never `""` — when absent |
| `logoFileId` | **An opaque id.** This service resolves no file URLs |
| `contactName` | The agency's contact **person**, not the business. `businessName` above is the business, off the Magazin. Never render one under a heading meant for the other — a column headed "Agency" showing `contactName` shows a human |
| `onboardingComplete` | `onboarding_step === 0` is the COMPLETE sentinel; the boolean is computed once so nobody reads it backwards |
| `verified` / `verifiedLegacyMirror` | **Both mirrors are shown deliberately.** The first is canonical, the second deprecated. They are written together, so a **disagreement means a hand-edited document** — showing both makes that visible instead of hiding it |

---

## `GET /agencies/:agencyId`

| | |
|---|---|
| **Permission** | `agencies.read` |
| **Path parameter** | `agencyId` — 24-hex |

### Response (200)

Every list field, plus:

```jsonc
{
  "success": true,
  "data": {
    "…all list fields…": "…",
    "email": "ops@littoralexpress.cm",
    "emailVerified": true,
    "phone": "+237677001122",
    "phoneVerified": true,
    "coverageAreas": ["Littoral", "Sud-Ouest"],
    "kyc": {
      "registrationNumber": "RC/DLA/2019/B/1234",
      "transportLicenseId": "TL-CM-88213",
      "status": "verified",
      "rejectionReason": null,
      "verifiedAt": "2025-09-20T10:00:00.000Z",
      "verifiedBy": { "id": "665f…", "source": "wi-admin", "name": "Ada Nkemelu" }
    },
    "policies": {
      "pricing": {
        "storageBased": {
          "enabled": true,
          "monthlyStorageFeePerSku": 500,
          "pickPackFeePerOrder": 250,
          "localDeliveryFee": 1000,
          "outOfRegionDeliveryFee": 2500
        },
        "pickupBased": {
          "enabled": false,
          "baseRateFirstKg": 800,
          "additionalPerKg": 200,
          "outOfRegionSurcharge": 1500
        },
        "additionalFees": {
          "codHandlingFee": { "type": "percentage", "value": 2 },
          "failedDeliveryFee": 500,
          "rtoFee": 1200,
          "peakSeasonSurcharge": null
        },
        "maxFeePerShipment": 5000,
        "acceptsCashDeliveryFee": false,
        "notes": null
      },
      "returns": {
        "payer": "vendor",
        "handlingFee": 300,
        "returnWindowDays": 7,
        "notes": null
      },
      "damage": {
        "claimDeadlineDays": 3,
        "maxRefundPerItem": 50000,
        "inspector": "admin",
        "investigationFee": 0,
        "notes": null
      },
      "cod": { "enabled": true, "maxOrderAmount": 200000 },
      "documents": []
    },
    "policyVersion": 4,
    "policyVersionPausedConnections": 12,
    "codRestriction": null,
    "timezone": "Africa/Douala",
    "preferredLanguage": "fr"
  }
}
```

| Field | Notes |
|---|---|
| `coverageAreas` | From the Magazin |
| **`kyc.status`** | `"pending"` \| `"verified"` \| `"rejected"` — **the verdict itself, and it is NOT derivable from the agency's own `status`.** `pending_verification` is where an agency sits *both* before a review and after a refused one, which is precisely the ambiguity this field removes: deriving the verdict from `verified` + `status` makes a re-applying agency read as one nobody has looked at yet. ⚠ **Emitted since Phase 6 Step 4 and missing from this page until 2026-09-15** (BR-024) — a dashboard built from the page reproduced the exact ambiguity the backend had already removed |
| **`kyc.rejectionReason`** | string \| null. Set on `rejected`, and **shown to the agency**, who has to know what to fix. Render it on the review screen too — otherwise the sentence the operator wrote is nowhere an operator can see it |
| `kyc.verifiedBy` | **Present only while verified.** An unverified agency carrying a stale approver would read as approved on any screen that renders the block without checking the flag first |
| `policies` | The agency's own terms, read-only here. `null` when unset. **camelCase and field-by-field since the dashboard-request round** — it previously shipped jovi-mall's raw sub-document, four nested blocks of `snake_case`. Each inner block is independently `null` when the agency has stored none |
| `policies.pricing.storageBased.enabled: false` | **The agency does not offer warehousing at all** — different from offering it at zero. Say so rather than printing a rate nobody agreed to |
| `policies.pricing.additionalFees.codHandlingFee.type` | `percentage` or `fixed`, and it decides how `value` reads |
| **`policies.pricing.maxFeePerShipment`** | Ceiling on **one shipment's posted delivery fee** (jovi-mall ADR-A11, 2026-10-03), applied last by the fee formula. **`null` means no ceiling.** It caps the formula's price only — a per-shipment fee proposal may exceed it, approved by whoever pays (the vendor, or the customer on a customer-paid shipment) |
| **`policies.pricing.acceptsCashDeliveryFee`** | Whether the agency lets a customer pay the delivery fee **in cash to the rider** on an otherwise online-paid order (ADR-A11 D-7). `false` when never set |
| `policies.pricing.pickupBased.additionalPerKg` · `.outOfRegionSurcharge` | **Charged since ADR-A11.** The posted fee now grows with the shipment's weight (`max(1, ceil(kg))`, an item with no recorded weight counting as 1 kg per unit) and with a delivery outside the pickup's region. Before, only `baseRateFirstKg` was charged |
| `policies.cod.maxOrderAmount` | **`null` means no ceiling**, not zero. Zero would block every COD order |
| `policies.damage.inspector` · `.investigationFee` | **Administrator-controlled upstream**, not the agency's to set — which is why they can differ from everything else in the block |
| `policies.documents[]` | Up to two links to off-platform term sheets. URLs to somewhere else entirely: render them as links, and note this service never fetches or previews them |
| `policyVersion` | Bumping it pauses every vendor connection for re-approval — which is why nothing here edits policies |
| **`policyVersionPausedConnections`** | How many vendor connections are sitting in `paused_reapproval` **right now**. New in the dashboard-request round: `policyVersion` is the field with the largest blast radius on this screen and there was no way to see the consequence. The vendor side has had `counts.agencyConnections.pausedReapproval` all along; the two count the same collection, from opposite ends |
| **`codRestriction`** | **(2026-10-10)** `null`, or `{ reason, restrictedAt, restrictedByUserId, restrictedBySource, restrictedByName }` when an administrator has switched cash on delivery off for this agency ([below](#get-agenciesagencyidcod-restriction)). `null` is also what every agency written before the field existed reads as. It is on the detail so a badge needs no second call; it is **not** on a list row. ⚠ `reason` is the administrator's — the agency is never shown it. Independent of `policies.cod.enabled`: that is the agency's own switch, and a restriction leaves it as the agency set it |
| **`team`** | **(2026-11-30, jovi-mall TEAM-ACCOUNTS-PLAN WP-12)** The agency's **staff** (dispatchers, warehouse clerks, … — not its riders, who are agents on contract): `{ seatsUsed, pendingInvites, seatLimit, planCode, truncated, members[] }`. Same shape and rules as the vendor's — see [vendors.md § The `team` block](vendors.md#the-team-block-2026-11-30-jovi-mall-team-accounts-plan-wp-12). Preset labels here are `Manager` · `Dispatcher` · `Warehouse clerk` · `Accountant` · `Support`. Suspending or removing an agency staff member ([`/team-members/:memberId/*`](users.md#team-members)) also cuts them off the live map at once |

> **Why `policies` is projected whole when nothing else here is.** These are commercial terms
> already visible to every vendor connected to the agency, so there is no field that could be
> added to them which this surface should not see. The projection stays wide and the **mapper**
> is the lock: a field added upstream reaches the read model and stops there rather than
> appearing on the wire uninvited.

### Errors

| Status | Code |
|---|---|
| 400 | `VALIDATION_ERROR` — "Not a valid delivery agency id" |
| 404 | `NOT_FOUND` — "Delivery agency not found" |

---

## `GET /agencies/:agencyId/agents`

The roster: which agents this agency holds contracts with.

**A roster is not a list of agents this agency can dispatch to.** That is an eligibility
question, it is pairwise, and it lives at
[`GET /agents/:agentId/eligibility`](agents.md#get-agentsagentideligibility).

| | |
|---|---|
| **Permission** | `agencies.read` **+** `agents.read` |
| **Pagination** | `page`, `limit` |
| **Sorting** | `createdAt` only. Default **`-createdAt`** |

Requiring `agents.read` too states the dependency: the rows carry agent names, statuses, KYC
and ban state, so without it this would be a second door onto the agent directory.

### Query parameters

| Parameter | Type | Notes |
|---|---|---|
| `status` | string, 1–40 | Contract status. **A bounded string, not a pinned enum** — the vocabulary is jovi-mall's and this service never writes it, so pinning would go stale (it gained `withdrawn` recently) |
| `primaryOnly` | boolean flag | Only contracts that currently allocate COD headroom |

**Every contract status is returned by default, terminal rows included.** A live-only default
would make a relationship's history impossible to fetch, which on an administrative surface is
most of what the screen is for.

### Response (200)

```jsonc
{
  "success": true,
  "data": [
    {
      "id": "6661aabbccddeeff00112233",
      "agentId": "6660112233445566778899aa",
      "agencyId": "665c0011223344556677889a",
      "status": "active",
      "origin": "agent_request",
      "isPrimary": true,
      "cod": {
        "threshold": 150000,
        "outstandingBalance": 42000,
        "lastSettledAt": "2026-08-11T17:04:00.000Z"
      },
      "payment": {
        "outstandingToAgent": 18500,
        "lastPaidAt": "2026-08-05T09:00:00.000Z"
      },
      "terms": {
        "employment": { "type": "contractor", "employeeRef": "AG-114",
                        "startedAt": "2026-01-04T00:00:00.000Z", "endsAt": null },
        "remittance": { "cadence": "weekly", "dayOfWeek": 1,
                        "dayOfMonth": null, "graceHours": 24 },
        "feeSplit":   { "model": "percentage", "agentSharePercent": 70,
                        "agentFlatFee": null, "agentMonthlySalary": null,
                        "currency": "XAF" },
        "coverageRegions": [],
        "shipmentValueCeiling": 500000,
        "proposedBy": "agency",
        "version": 3
      },
      "lifecycle": {
        "approvedAt": "2026-01-14T08:00:00.000Z",
        "suspendedAt": null, "suspensionReason": null,
        "deactivatedAt": null, "deactivationReason": null,
        "withdrawnAt": null, "withdrawalReason": null
      },
      "createdAt": "2026-01-10T12:00:00.000Z",
      "updatedAt": "2026-08-11T17:04:00.000Z",
      "agent": {
        "id": "6660112233445566778899aa",
        "name": "Eric T.",
        "status": "active",
        "kycStatus": "verified",
        "availability": "online",
        "banned": false
      }
    }
  ],
  "meta": { "total": 12, "page": 1, "limit": 20, "pages": 1 }
}
```

#### Fields worth reading carefully

| Field | Notes |
|---|---|
| `cod.threshold` | **This contract's slice** of the agent's global COD pool — not the pool itself |
| `cod.outstandingBalance` | What the agent currently owes **this** agency |
| `payment.outstandingToAgent` | What this agency currently owes the agent |
| `terms.coverageRegions` | **An empty array means NO RESTRICTION, not "covers nowhere".** The coverage rule fails open, and it must: an empty array is the schema default on every contract ever written. **Render this as "all regions"** |
| `terms.proposedBy` | Who made the standing proposal. **This — not `origin` — decides whose turn it is to answer on a pending contract**, and the two disagree the moment anybody counters. Rendering `origin` alone is how a dashboard draws the wrong button |
| `agent` | **`null` when the joined agent row is missing** — a contract pointing at an agent that does not exist. That is a broken state, and precisely the one an administrator opens this screen to find, which is why the join preserves the row rather than dropping it |

---

## `GET /agencies/:agencyId/contract-history`

jovi-mall's own record of what happened to this agency's relationships — **what everyone did**
(`actorRole` is `agent`, `agency`, `admin` or `system`).

Its sibling `/activity` is what **administrators** did. They are two endpoints rather than one
merged feed because they live in two databases reached by two clients, where a merged page
total would be a sum of two counts and `meta.pages` a lie.

| | |
|---|---|
| **Permission** | `agencies.read` — this is **not** audit data, and the audit read scope does not apply |
| **Pagination** | `page`, `limit` |
| **Sorting** | `occurredAt` only. Default **`-occurredAt`** |

### Query parameters

| Parameter | Type | Notes |
|---|---|---|
| `type` | string, 1–60 | Event type. **A bounded string, not an enum** — a 24-value vocabulary jovi-mall owns, which has already drifted against its own schema once |
| `actorRole` | `agent` \| `agency` \| `admin` \| `system` | |
| `from` / `to` | ISO-8601 instant | Max span 366 days |

### Response (200)

```jsonc
{
  "success": true,
  "data": [
    {
      "id": "6662aabbccddeeff00112233",
      "contractId": "6661aabbccddeeff00112233",
      "agentId": "6660112233445566778899aa",
      "agencyId": "665c0011223344556677889a",
      "agent": { "id": "6660112233445566778899aa", "name": "Ibrahim T." },
      "type": "CONTRACT_APPROVED",
      "fromStatus": "pending",
      "toStatus": "active",
      "actorRole": "agency",
      "actorUserId": "665b998877665544332211ff",
      "reason": null,
      "occurredAt": "2026-01-14T08:00:00.000Z"
    }
  ],
  "meta": { "total": 44, "page": 1, "limit": 20, "pages": 3 }
}
```

| Field | Notes |
|---|---|
| **`agent`** | Who the row is **about**. `{ id, name }`, or `null` when the agent record is gone — a broken state the row is kept to show, never a fabricated label |
| `agent.name` | ⚠ **`name`, not `businessName`.** An agent is a **person**. The mirror decoration on [`GET /agents/:agentId/contracts`](agents.md#get-agentsagentidcontracts) carries `businessName` because an agency is a business; the two are different kinds of thing and a company name under a column headed "Agent" would be wrong in the same way `contactName` under "Agency" was |

The lookup runs **after** `skip`/`limit`, in one batched read, so it touches at most one page
however deep the history goes. The same decoration is on
[`GET /agents/:agentId/contract-history`](agents.md#get-agentsagentidcontract-history), where
every row names the agent in the path — carried anyway, because the two feeds share one shape
and a client branching on which endpoint it called to know whether `agent` is present will get
it wrong.

> **`actorUserId` has no `source` companion, and is deliberately NOT resolved.** Read the
> **role**, not the id — an `admin` row's id belongs to the wi-admin database and resolves to
> nothing in the platform database, and the other three roles write ids from three different
> collections. The **agent** is the subject of the row and is unambiguous; the **actor** is not.
> The one place an actor name *is* resolved is
> [`GET /orders/:orderId/timeline`](orders.md#get-ordersorderidtimeline), whose `actorType`
> tells you which of three id spaces to look in.

---

## `GET /agencies/:agencyId/activity`

What **administrators** did to this agency: every verification, deactivation and reactivation.

Not the agency's platform activity — its shipments, orders and COD remittances live in other
domains behind other permissions.

| | |
|---|---|
| **Permission** | `agencies.read` **+** `audit.read` |
| **Pagination** | `page`, `limit` |
| **Sorting** | `occurredAt` only. Default **`-occurredAt`** |

### Query parameters

| Parameter | Type | Notes |
|---|---|---|
| `action` | enum | Only `agencies.*` actions — derived from the audit catalog |
| `status` | `attempted` \| `succeeded` \| `failed` \| `denied` \| `queued` | |
| `from` / `to` | ISO-8601 instant | Max span 366 days |

### Response (200)

Audit entries — identical shape to [`GET /audit`](audit.md#get-audit).

---

## `GET /agencies/:agencyId/verification`

**The evidence the two verdicts below rest on.** `registration_number` and
`transport_license_id` — the whole of what a reviewer could previously see — both describe a
*company*; neither identifies the person who will be holding a customer's cash. This returns
that person's identity-card scans, the selfie holding the card, their geocoded home address, the
hand-drawn sketches, and the magazin's depot addresses with a `geocoded` flag on each.
`national_id_number` is new on the agency block and is here too.

⚠ **No verdict, no score, no `required` column** — the badge and the pre-populated rejection
reason are the dashboard's. ⚠ **Every document has `url: null`**: private storage tree, rendered
through the audited `GET /files/:fileId/content`.

⚠ The depot addresses come from the **Magazin**, not from the agency document — which is one of
the two reasons this read is delegated rather than performed directly like the rest of this
screen.

Full contract: **[verification.md](verification.md)**.

| | |
|---|---|
| **Permission** | `agencies.read` — the Support-tier lookup |
| **Transport** | Delegated to jovi-mall |
| **Audited** | No — the disclosure is the picture, audited on `files.content.read` |

---

## `POST /agencies/:agencyId/verify`

Approve the business verification — record that a human has vetted this agency.

> ⚠ **This is NOT "the exit from `pending_verification`", and it stopped being one on
> 2026-09-15 (BR-026 § 3).** This section used to open with that sentence, from a time when
> administrative approval was the only thing that ever set an agency `active` and nothing
> else moved it off that status except `reactivate`, an endpoint whose name says the
> opposite.
>
> An agency now promotes **itself**, by verifying a phone number and having a name. So an
> agency sitting in your review queue is routinely **already `active` and trading**, and
> approving it changes its `status` not at all. `status` answers *may this account operate*;
> the KYC verdict answers *has a human vetted this business*. Two questions, two owners.
>
> ⚠ **What this means for the operator in front of you:** approving does not unblock an
> agency, and refusing does not stop one. If an agency is stuck at `pending_verification`,
> this endpoint will not help them — the missing step is their own phone verification.

| | |
|---|---|
| **Permission** | `agencies.verify` |
| **Transport** | Delegated |
| **Body** | `{}` — **strict**, so any field is a `400` |

**No reason field, deliberately.** A reason would be theatre: the act is an approval, the actor
is stamped on the agency and on the audit row, and a free-text field nobody must fill produces a
column of empty strings. Contrast `deactivate` below, where the reason *is* the record.

### Response (200)

The updated agency, with the message `"Agency verified"`.

> ⚠ **The message used to read `"Agency verified — it may now operate"`.** It was rewritten to
> claim nothing about `status` in either direction, so it is true before and after the
> activation split ships — the same treatment admin-dash gave its own two operator-facing
> strings.

### Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | A field was sent |
| 404 | `NOT_FOUND` | |
| 409 | `PLATFORM_OPERATION_REJECTED` | The agency is **already verified** — a colleague approved it first, or this is a double submit. jovi-mall performs it as a compare-and-set, so two administrators on one screen cannot overwrite each other's stamp. `details.platformCode` is `DELIVERY_AGENCY_VERIFICATION_CONFLICT` |
| 502 / 503 | `SERVICE_DEPENDENCY_UNAVAILABLE` | |

> ⚠ **`details.platformCode` was renamed on 2026-09-15**, from `AGENCY_STATUS_CONFLICT` —
> jovi-mall's own constant went from `DELIVERY_AGENCY_STATUS_CONFLICT` to
> `DELIVERY_AGENCY_VERIFICATION_CONFLICT`. The compare-and-set stopped touching `status` when
> the two axes split, so the old name pointed at the wrong field. admin-dash asked for the
> rename and branches on the constant.
>
> `details.currentVerification` carries the verdict that caused the refusal.
> `details.currentStatus` rides along because it is still true — **not** because it decided
> anything.

### Audit

`agencies.verify`

---

## `POST /agencies/:agencyId/reject`

Refuse the business verification, with a reason. The other half of the review.

| | |
|---|---|
| **Permission** | `agencies.verify` — see below |
| **Transport** | Delegated |
| **Body** | `{ "reason": "Transport licence has expired" }` — required, 3–500 chars |

**It holds `agencies.verify`, not a permission of its own.** That permission is the *review
capability*, named for its happy path, exactly as `vendors.kyc.review` and `agents.kyc.review`
each cover both of their outcomes. ADR-005 D-4 attaches the permission and the audit row to the
action; here the two verdicts are one action with two results, so the **audit action** is what
separates them.

**The reason is FORWARDED to jovi-mall and stored on the agency**, unlike the deactivation
reason below, which is audit-only. The distinction is who reads it: a deactivation reason is
for an administrator reviewing the decision later, and a rejection reason is for the **agency**,
who has to know what to fix and cannot read this database.

### ⚠ It changes no status, and what a refusal COSTS has shrunk

jovi-mall leaves the agency's `status` alone — it is not deactivated, and no cascade runs.

> ⚠ **This section used to say the agency is "left at `pending_verification`", and that "a
> non-`active` agency is already refused by product activation, pickup resolution, COD
> eligibility and vendor default-agency selection, so this records a verdict rather than
> adding enforcement". Since 2026-09-15 the first clause is false and three of those four
> gates no longer apply** — a refused agency that has proved its phone is `active`, and those
> three gate on `active`.
>
> **What a refusal still costs is cash.** COD eligibility now tests the KYC flag explicitly
> (it was changed in the same release, because it had been using `active` as a stand-in for
> "an administrator approved this"). (An unverified owner's payouts could also be capped from
> 2026-09-15; that allowance was **deleted 2026-09-27** in jovi-mall — verification no longer
> limits payouts, and the payout queue's verdict is information only.) The
> conclusion — this records a verdict rather than adding enforcement — is unchanged; the
> reasoning under it is not.

**There is still no un-reject, and now for the right reason.** The approval compare-and-set
admits any verdict but `verified`, so `POST /verify` accepts a rejected agency once they fix
what the reason named.

> ⚠ **BR-026 § 2 reported that this had briefly stopped being true, and it was right.** The
> predicate that arrived with the activation split was an equality on `pending`, which made
> the first verdict of either kind final — `POST /verify` answered `409` for ever to any
> agency that had been refused, which is the commonest row in this queue. Corrected the same
> day, in the same release, before any of it shipped. **admin-dash was right not to invert its
> reject-dialog copy to match**: the stated intent was the correct one.

### Response (200)

The updated agency, with the message `"Agency verification rejected"`.

### Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing, blank, under 3 or over 500 characters |
| 404 | `NOT_FOUND` | |
| 409 | `PLATFORM_OPERATION_REJECTED` | The agency is **already rejected** — the mirror of `verify`'s guard, and the only state this refuses. `details.platformCode` is `DELIVERY_AGENCY_VERIFICATION_CONFLICT` |
| 502 / 503 | `SERVICE_DEPENDENCY_UNAVAILABLE` | |

### Audit

`agencies.reject` — with the reason in the payload as well as on the agency.

---

## `POST /agencies/:agencyId/deactivate`

Stop an agency operating. **This cascades**: every vendor product defaulting to the agency is
suspended, and their in-flight order items are put on hold.

| | |
|---|---|
| **Permission** | `agencies.deactivate` — flagged `destructive` |
| **Transport** | Delegated |

### Request body

| Field | Type | Rules |
|---|---|---|
| `reason` | string | **Required.** 3–500 characters |

The reason requirement is **new here** — jovi-mall's own endpoint takes none. Vendors will ask
why their listings went dark, and without it the only answer available is "an administrator did
it".

> The reason is carried in the **audit row's payload and nowhere else.** No column is added to
> the agency record, because no agency-facing screen shows a deactivation reason.

```json
{ "reason": "Licence lapsed — no valid transport licence on file since 2026-07-31" }
```

### Response (200)

```jsonc
{
  "success": true,
  "data": { "id": "665c0011223344556677889a", "status": "inactive", "…": "…" },
  "meta": { "products": 214, "orderItems": 37 },
  "message": "Agency deactivated. 214 product(s) suspended, 37 order item(s) put on hold."
}
```

The counts are in **`meta`** rather than `data` because they describe what the write *did*,
not what the agency now *is*. They are the number a vendor's support ticket will be about.

### Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing or too-short reason |
| 404 | `NOT_FOUND` | |
| 409 | `PLATFORM_OPERATION_REJECTED` | Already inactive |
| 502 / 503 | `SERVICE_DEPENDENCY_UNAVAILABLE` | |

### Audit

`agencies.deactivate`

---

## `POST /agencies/:agencyId/reactivate`

Bring an agency back and run the restore cascade.

| | |
|---|---|
| **Permission** | `agencies.reactivate` |
| **Transport** | Delegated |

### Request body

| Field | Type | Rules |
|---|---|---|
| `reason` | string | **Optional**, 3–500 characters |

The asymmetry with `deactivate` is deliberate: undoing a restriction needs no justification,
imposing one does.

### Response (200)

```jsonc
{
  "success": true,
  "data": { "id": "665c0011223344556677889a", "status": "active", "…": "…" },
  "meta": { "products": 197, "orderItems": 37 },
  "message": "Agency reactivated. 197 product(s) restored, 37 order item(s) resumed."
}
```

> **Fewer products usually come back than went down, and that is correct.** A listing that no
> longer passes its own activation gate stays suspended. The gap is visible in the audit row's
> `after`; show both numbers, or an operator will read it as a partial failure.

### Audit

`agencies.reactivate`

## `GET /agencies/:agencyId/cod-limit`

**(2026-10-02)** The agency's COD cash limit — the most cash on delivery it may hold that has not
reached the platform — with its source, the pin, and its live exposure. **Delegated** to
`GET /api/internal/admin/agencies/:id/cod-limit`: exposure counts in-flight COD shipments and
collected-unremitted cash, a verdict jovi-mall computes and this service never re-derives.

```json
{
  "success": true,
  "data": {
    "agencyId": "66a1…",
    "limit": 1500000,
    "source": "override",
    "defaultLimit": 1000000,
    "exposure": { "inFlight": 420000, "inFlightCount": 6, "collectedUnremitted": 310000, "collectedCount": 4, "total": 730000 },
    "headroom": 770000,
    "overLimit": false,
    "codRestricted": false,
    "codRestrictedAt": null,
    "override": { "amount": 1500000, "reason": "Long-standing partner, remits daily", "setAt": "2026-10-02T09:00:00.000Z", "setByUserId": "…", "setBySource": "admin", "setByName": "Ada Admin" }
  }
}
```

| Field | Meaning |
|---|---|
| `limit` / `source` | `default` = the platform's 1 000 000; `override` = an administrator's pin |
| `exposure.inFlight` | COD shipments the agency holds (`assigned` → `agent_delivered`) whose cash is not collected |
| `exposure.collectedUnremitted` | Collected cash not yet settled by a confirmed remittance or a direct-to-platform deposit |
| `overLimit` | `exposure.total > limit` — after a vendor's forced dispatch, or a pin lowered below holdings |
| `codRestricted` · `codRestrictedAt` | **(2026-10-10)** Whether an administrator has switched cash on delivery off for the agency, and since when ([below](#the-agencys-cod-restriction)). ⚠ **`headroom` does not account for it**: a restricted agency receives no new COD shipment whatever its headroom says, so a screen showing headroom must show this beside it. Passed through from jovi-mall's report; the reason and the author are on `GET …/cod-restriction` and on the detail's `codRestriction` |
| `override` | The pin with its reason and author, or `null` |

`agencies.read` (Support holds it). Not audited. `404 NOT_FOUND` for an unknown agency.

## `PUT /agencies/:agencyId/cod-limit`

**(2026-10-02)** PIN the agency's cash limit, replacing the 1 000 000 default until released.

```json
{ "maxAmount": 1500000, "reason": "Long-standing partner, remits daily" }
```

| Field | Type | Notes |
|---|---|---|
| `maxAmount` | integer ≥ 0 | jovi-mall owns the sanity maximum (100 000 000). Above **or** below the default; `0` stops the agency taking COD |
| `reason` | string | Required. Stored on the pin (jovi-mall) **and** in the audit payload |

`.strict()`. Answers the same body as the GET. A pin below what the agency already holds is
accepted: the next dispatch is refused and the read shows `overLimit: true`.

| | |
|---|---|
| **Permission** | `agencies.cod_limit.set` — flagged `financial`, so never granted to Support and named into the Admin grant by hand (the twin of `agents.cod_threshold.set`) |
| **Audit** | `agencies.cod_limit.set`, payload `{ maxAmount, reason }`; `before`/`after` carry `{ codLimit, codLimitSource }` |

## `POST /agencies/:agencyId/cod-limit/release`

```json
{ "reason": "Partnership review closed" }
```

Back to the 1 000 000 default. Same jovi-mall endpoint (`maxAmount: null`), **its own audit
action** `agencies.cod_limit.release` — jovi-mall clears the pin entirely, so this row is the
only surviving record it existed. Permission `agencies.cod_limit.set`.

---

## The agency's COD restriction

**(2026-10-10, owner decision.)** An administrator can switch **cash on delivery off** for one
agency, and back on. Three routes on one sub-resource — the same shape as the limit above — and
one new permission, `agencies.cod.restrict`. Dashboard brief:
[`../FRONTEND-CHANGELOG-cod-restrictions.md`](../FRONTEND-CHANGELOG-cod-restrictions.md).

**What a restriction does.** The agency receives **no new cash-on-delivery work**:

- at checkout, jovi-mall refuses COD for a basket this agency would carry — to the customer it
  reads exactly like an agency that never offered COD, and the pay screen stops offering it;
- no COD shipment is handed to it. Auto-dispatch holds the shipment back, and a vendor's manual
  dispatch or change of agency is refused with `422 COD_AGENCY_RESTRICTED`. ⚠ **`force` does not
  waive it** — `force` waives *amount* limits, and this is not an amount.

**What it does not touch.** Parcels the agency already holds run to the end. Its cash chain
(collections, deposits, remittances) is unchanged — a restricted agency still owes, and can
still hand over, the cash it holds. Prepaid orders are unaffected. Its own
`policies.cod.enabled` switch and its cash limit are not rewritten, so lifting the restriction
returns it to exactly what it had configured.

Nothing sets it automatically, and with nothing recorded — the state of every agency written
before 2026-10-10 — COD behaves as it always did.

## `GET /agencies/:agencyId/cod-restriction`

Whether the agency is restricted, with the reason and who did it. **Delegated** to
`GET /api/internal/admin/agencies/:id/cod-restriction`. The same record is on the detail as
[`codRestriction`](#get-agenciesagencyid), read directly; this route is the one the two writes
below are judged against.

```json
{
  "success": true,
  "data": {
    "subject": "agency",
    "subjectId": "66a1…",
    "userId": "665f…",
    "restricted": true,
    "restriction": {
      "reason": "Three remittances short in two weeks",
      "restrictedAt": "2026-10-10T09:30:00.000Z",
      "restrictedByUserId": "66b0…",
      "restrictedBySource": "admin",
      "restrictedByName": "Ada Admin"
    }
  }
}
```

| Field | Meaning |
|---|---|
| `subject` | Always `"agency"` on this mount |
| `subjectId` | The agency's id — the `:agencyId` in the path |
| `userId` | The `users._id` that owns the agency, or `null` |
| `restricted` | `true` while cash on delivery is switched off |
| `restriction` | `null` when not restricted. Otherwise the reason, when, and the acting administrator — `restrictedByUserId` is a **wi-admin administrator id**, not a platform user id |

Exactly these fields: wi-admin names them one by one. `agencies.read` (Support holds it). Not
audited. `404 NOT_FOUND` for an unknown agency.

## `PUT /agencies/:agencyId/cod-restriction`

Switch cash on delivery **off** for the agency.

```json
{ "reason": "Three remittances short in two weeks" }
```

| Field | Type | Notes |
|---|---|---|
| `reason` | string | **Required.** Trimmed, 3–500 characters. Stored on the restriction (jovi-mall) **and** in the audit payload. Never shown to the agency |

`.strict()` — `reason` is the only key. ⚠ There is **no `restricted` field**: the direction is
the route. (jovi-mall's own endpoint takes `{ restricted, reason }`; wi-admin sends
`restricted: true` for this route and `false` for `/lift`.) Answers the same body as the GET.

| | |
|---|---|
| **Permission** | `agencies.cod.restrict` — flagged `financial`, so never granted to Support and named into the Admin grant by hand, beside `agencies.cod_limit.set`. Tiers 1 and 2. No dual control |
| **Audit** | `agencies.cod.restrict`, payload `{ reason }`; `before` / `after` are `{ codRestricted }` — `false → true` |

### Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | A malformed id, a missing or out-of-range `reason`, or any other key |
| 404 | `NOT_FOUND` | No such agency — checked here before jovi-mall is called |
| 409 | `PLATFORM_OPERATION_REJECTED` | The agency is **already restricted**. jovi-mall's write is a compare-and-set, so two administrators on one screen cannot each believe their reason is the one on record. `details.platformCode` is `COD_RESTRICTION_UNCHANGED`. Re-read and show the restriction that is there |
| 500 | `INTERNAL_SERVER_ERROR` | The audit trail could not record the attempt. **Nothing changed** — jovi-mall is not called until the audit row exists |
| 502 / 503 | `SERVICE_DEPENDENCY_UNAVAILABLE` | jovi-mall failed or is unreachable. A write is never retried automatically; re-read before pressing again |

## `POST /agencies/:agencyId/cod-restriction/lift`

Switch cash on delivery back **on**.

```json
{ "reason": "Shortfalls settled; reviewed with the agency" }
```

`reason` is **required here too** (trimmed, 3–500, `.strict()`) — unlike `/reactivate`, where
undoing needs none. jovi-mall requires one in both directions, and lifting **clears** the stored
restriction, so the reason given for lifting survives only in the audit row.

Answers the report with `restricted: false` and `restriction: null`. Same permission,
`agencies.cod.restrict`; **its own audit action** `agencies.cod.unrestrict` (payload
`{ reason }`, `codRestricted: true → false`) — the row is the only surviving record that the
restriction existed. An agency that is **not** restricted answers the same
`409 PLATFORM_OPERATION_REJECTED` / `COD_RESTRICTION_UNCHANGED`; the other errors are as above.
