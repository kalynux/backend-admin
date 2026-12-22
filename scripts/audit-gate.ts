/**
 * The CI dependency gate: `npm audit --omit=dev`, with a named and EXPIRING allowlist.
 *
 *   npm run audit:gate
 *
 * The gate stays as hard as the bare `npm audit --omit=dev` it replaces — any advisory, at
 * any severity, fails the build — with one difference: an advisory that cannot be fixed
 * without a major upgrade can be accepted HERE, by id, with the reason and the mitigation
 * written beside it. `npm audit` has no ignore option, which is why this file exists at all.
 *
 * ⚠ Every entry carries an `expires` date and fails the build once it passes. An allowlist
 * without one is how "temporary" becomes permanent; the date forces the question to be asked
 * again rather than letting the exception age silently.
 *
 * An entry whose advisory no longer appears is reported as stale, so it gets deleted with
 * the upgrade that fixed it.
 */
import { spawnSync } from 'child_process';

interface AcceptedAdvisory {
    id: string;
    pkg: string;
    reason: string;
    /** YYYY-MM-DD — the gate fails from this day on. */
    expires: string;
}

const ACCEPTED: AcceptedAdvisory[] = [
    {
        id: 'GHSA-mrhx-c7xc-m3w5',
        pkg: 'zod',
        reason:
            'Fixed only in zod 4.6.6; this service is on zod 3 and the move is a major upgrade. '
            + 'Mitigated by MAX_BODY_ARRAY_LENGTH in src/core/validation/validate.ts, which refuses '
            + 'an oversized array before Zod runs (a schema .max() does not help on zod 3). '
            + 'Delete this entry and that guard together when the service moves to zod 4. '
            + 'Extended by the owner 2026-12-22 from 2026-12-31, to fall due with the mongoose 9 upgrade.',
        expires: '2027-03-31',
    },
    // mongodb 6.x, reached through mongoose 8 (which pins ~6.20.0). None of the three driver
    // advisories filed 2026-12 is fixed on that line the way we use it — the SRV one only in
    // mongodb 7.8.0, i.e. mongoose 9. Accepted by the owner 2026-12-22 until the mongoose 9
    // upgrade; the expiry is the reminder. Each holds only while its CONDITION holds.
    {
        id: 'GHSA-qmhq-mh7j-xr7c',
        pkg: 'mongodb',
        reason:
            'SRV target redirect — applies only to mongodb+srv:// connection strings. Production '
            + 'MONGO_URI is a plain mongodb:// host list; moving to an Atlas-style +srv URI before the '
            + 'mongoose 9 upgrade makes this apply.',
        expires: '2027-03-31',
    },
    {
        id: 'GHSA-77w5-j825-v4qm',
        pkg: 'mongodb',
        reason:
            'A timed-out write leaves its reply on a pooled connection — applies only when timeoutMS '
            + '(CSOT) is set; nothing in src/ or the connection string sets it.',
        expires: '2027-03-31',
    },
    {
        id: 'GHSA-c5cf-gf4q-92vj',
        pkg: 'mongodb',
        reason: 'OIDC ENVIRONMENT confusion — applies only to OIDC authentication, which this service never uses.',
        expires: '2027-03-31',
    },
    {
        id: 'GHSA-2756-j7rr-9464',
        pkg: 'unzipper',
        reason:
            'Zip Slip on extraction — reaches production only through exceljs, which this service uses '
            + 'to WRITE workbooks (statements xlsx.renderer, writeBuffer) and never to read or unpack '
            + 'one, so no archive is ever extracted. exceljs 4.4.0 (latest) pins unzipper ^0.10.11; '
            + 'the fix is 0.12.5. Accepted by the owner 2026-12-22.',
        expires: '2027-03-31',
    },
];

interface AuditAdvisory {
    name: string;
    title: string;
    url: string;
    severity: string;
}

interface AuditReport {
    vulnerabilities?: Record<string, { via: (AuditAdvisory | string)[] }>;
}

const advisoryId = (url: string): string => url.split('/').pop() ?? url;

const run = spawnSync('npm', ['audit', '--omit=dev', '--json'], { encoding: 'utf8', shell: true });
let report: AuditReport;
try {
    report = JSON.parse(run.stdout) as AuditReport;
} catch {
    console.error('npm audit did not return JSON — failing closed.\n', run.stdout, run.stderr);
    process.exit(1);
}

// Root advisories only: a `via` that is a string names another vulnerable package, whose own
// entry carries the advisory object.
const found = new Map<string, AuditAdvisory>();
for (const entry of Object.values(report.vulnerabilities ?? {})) {
    for (const via of entry.via) {
        if (typeof via === 'object') found.set(advisoryId(via.url), via);
    }
}

const today = new Date().toISOString().slice(0, 10);
let failed = false;

for (const [id, advisory] of found) {
    const accepted = ACCEPTED.find((entry) => entry.id === id);
    if (!accepted) {
        console.error(`✗ ${advisory.severity.padEnd(8)} ${advisory.name} — ${advisory.title} (${advisory.url})`);
        failed = true;
    } else if (today >= accepted.expires) {
        console.error(`✗ EXPIRED  ${advisory.name} ${id} — accepted until ${accepted.expires}. Fix it or re-decide.`);
        failed = true;
    } else {
        console.log(`~ accepted ${advisory.name} ${id} until ${accepted.expires} — ${accepted.reason}`);
    }
}

for (const entry of ACCEPTED) {
    if (!found.has(entry.id)) console.log(`! stale    ${entry.pkg} ${entry.id} — no longer reported; delete the entry.`);
}

console.log(failed ? '\nDependency gate FAILED.' : `\nDependency gate passed (${found.size} advisory/ies, all accepted).`);
process.exit(failed ? 1 : 0);
