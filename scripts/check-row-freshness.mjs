#!/usr/bin/env node
// check-row-freshness.mjs — assert every row in docs/feature-inventory.md was
// read against its own source recently enough, with a declared exemption for the
// rows no public fetch can verify.
// No dependencies (Node builtins only). Run from anywhere:
//     node scripts/check-row-freshness.mjs
//     node scripts/check-row-freshness.mjs --today=2026-09-01   (for testing)
// Exit 0 = every row is inside its window; exit 1 = at least one row is stale,
// malformed, or claims an exemption without stating why.
//
// Why this exists: the file-level "Last verified" line is an average presented as
// a floor. A refresh that reads some rows and skips others still bumps it, and the
// skipped rows then look covered. Precedents: 2026-07-25 (three product rows at
// 2026-06 under a 2026-07-24 file stamp), 2026-08-03 (44 rows unread while the
// file read one week old), 2026-08-10 (the audit's own Last-verified line said
// "4 were not read" when it was 8). Only a row-level check sees this.
//
// The split, and why it is deliberately narrow
// --------------------------------------------
// Every row gets the 30-day window EXCEPT rows that carry an explicit `[?]` marker
// in their As-of cell. Exempt rows still expire — at 365 days — so an exemption
// parks a row, it does not retire it.
//
// The temptation is to also exempt "stable" rows: certifications, long-GA API
// primitives. Resist it for the primitives. On 2026-08-10 the Memory tool row —
// a GA-adjacent API primitive, exactly the class that looks safe to exempt — had
// silently flipped beta -> GA and its doc had moved. A "stable primitives" tier
// would have hidden that. What is genuinely exempt is not "stable", it is
// UNVERIFIABLE: no public fetch can confirm it at any cadence.
//
// An exemption is declared IN THE ROW, never inferred here. A classifier living in
// this script would itself drift, and silently, because nothing checks a
// classifier. The `[?]` marker is visible to a human reading the table, which is
// the point. To keep it honest, an exempt row must also state its reason — this
// script requires the phrase "not a verification" in the row text and fails
// without it. An exemption with no stated reason is the abuse path.
//
// Month-only stamps (`2026-08`) are read as the LAST day of that month, i.e. the
// most generous reading. That is deliberate, and it is only safe because a second,
// sharper rule lives elsewhere:
//
//   * THIS script is the absolute rot ceiling — it answers "has any row gone
//     unread for months?" Month precision is enough for that, and reading
//     month-only stamps as first-of-month would fail rows verified on the 24th of
//     last month, which is noise, and a guard that cries wolf gets widened.
//   * `/stale-check` step 5 keeps the RELATIVE rule — a row whose as-of month is
//     older than the file's "Last verified" month was skipped in the last refresh.
//     That is what caught the four product rows on 2026-07-25 and again on
//     2026-08-10, and month-only stamps cannot express it as a day count.
//
// Two rules, two places, deliberately. Don't collapse them: this one going green
// means "nothing has rotted", not "everything was read this pass."

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, isAbsolute } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const fileArg = process.argv.find((a) => a.startsWith('--file='));
// --file= exists so the guard can be negative-controlled against a planted copy.
// A guard nobody has watched fail is a guard nobody knows works.
const SOURCE = fileArg ? fileArg.slice('--file='.length) : 'docs/feature-inventory.md';

const VOLATILE_DAYS = 30;   // every row, unless it declares an exemption
const EXEMPT_DAYS = 365;    // ceiling on a declared exemption — parks, never retires
const REASON_PHRASE = 'not a verification'; // must appear in an exempt row

// --- today (overridable so the guard itself is testable) ---
const todayArg = process.argv.find((a) => a.startsWith('--today='));
const TODAY = todayArg ? new Date(`${todayArg.slice('--today='.length)}T00:00:00Z`) : new Date();
if (Number.isNaN(TODAY.getTime())) {
  console.error('Bad --today= value. Use YYYY-MM-DD.');
  process.exit(1);
}

const text = readFileSync(isAbsolute(SOURCE) ? SOURCE : join(ROOT, SOURCE), 'utf8');

// --- blank out fenced code so a `| pipe |` inside a shell snippet isn't a table ---
const lines = text.split(/\r?\n/);
let fenced = false;
const scan = lines.map((l) => {
  if (/^\s*```/.test(l)) { fenced = !fenced; return ''; }
  return fenced ? '' : l;
});

// Split on UNESCAPED pipes only. A row may legitimately carry `\|` inside prose or
// a code span (the PowerShell-tool row does: `"bash"` \| `"powershell"`), and
// splitting on it shifts every later cell one column left — which reads as a
// ragged row that isn't one.
const cells = (line) =>
  line
    .replace(/^\s*\|/, '')
    .replace(/(?<!\\)\|\s*$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim());

// --- walk contiguous `|`-led blocks; keep the ones with an "As-of" header ---
const rows = [];
for (let i = 0; i < scan.length; i++) {
  if (!/^\s*\|/.test(scan[i])) continue;
  const start = i;
  while (i < scan.length && /^\s*\|/.test(scan[i])) i++;
  const block = scan.slice(start, i);
  if (block.length < 3) continue;                       // header + separator + >=1 row
  if (!/^\s*\|[\s:|-]+\|\s*$/.test(block[1])) continue; // row 2 must be the separator

  const header = cells(block[0]);
  const col = header.findIndex((h) => /^as[- ]?of$/i.test(h));
  if (col === -1) continue;

  for (let r = 2; r < block.length; r++) {
    const c = cells(block[r]);
    if (c.length <= col) continue;
    rows.push({
      line: start + r + 1,          // 1-indexed, for a clickable file:line
      name: (c[0] || '').replace(/\*\*/g, '').slice(0, 58),
      raw: c[col],
      text: block[r],
    });
  }
}

// --- classify + age each row ---
const DAY = 86400000;
const stale = [];
const malformed = [];
const unreasoned = [];
const exempt = [];
let checked = 0;

for (const row of rows) {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(row.raw);
  if (!m) { malformed.push(row); continue; }

  // day-precise stamp as given; month-only → last day of that month (see header)
  const asOf = m[3]
    ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
    : new Date(Date.UTC(+m[1], +m[2], 0));
  // clamp: a month-only stamp for the CURRENT month resolves to a date later this
  // month, which would otherwise report a negative age and read as a bug
  const ageDays = Math.max(0, Math.floor((TODAY - asOf) / DAY));
  const isExempt = /\[\?\]/.test(row.raw);
  const limit = isExempt ? EXEMPT_DAYS : VOLATILE_DAYS;

  checked++;
  if (isExempt) {
    exempt.push({ ...row, ageDays });
    if (!row.text.toLowerCase().includes(REASON_PHRASE)) unreasoned.push(row);
  }
  if (ageDays > limit) stale.push({ ...row, ageDays, limit, isExempt });
}

// --- report ---
console.log(`Row freshness — ${SOURCE} (${checked} dated rows, as of ${TODAY.toISOString().slice(0, 10)})`);
console.log(`  window: ${VOLATILE_DAYS} days · declared-exempt ceiling: ${EXEMPT_DAYS} days\n`);

if (malformed.length) {
  console.log('Unparseable As-of cells:');
  for (const r of malformed) console.log(`  MALFORMED ${SOURCE}:${r.line}  ${r.name} → "${r.raw}"`);
  console.log('');
}

// The exempt roster prints on EVERY run, pass or fail. A parked row that stops
// being mentioned is a row that has quietly become invisible — the failure this
// whole guard exists to prevent.
console.log(`Declared exempt (${exempt.length}) — carried, not verified:`);
if (exempt.length === 0) {
  console.log('  none');
} else {
  for (const r of exempt) console.log(`  [?] ${r.name}  stamped ${r.raw.replace(/`/g, '')}  ${r.ageDays}d  (${SOURCE}:${r.line})`);
}

if (unreasoned.length) {
  console.log('\nExempt without a stated reason:');
  for (const r of unreasoned) console.log(`  NO-REASON ${SOURCE}:${r.line}  ${r.name}`);
}

if (stale.length) {
  console.log('\nPast their window:');
  for (const r of stale) {
    const tag = r.isExempt ? 'EXPIRED ' : 'STALE   ';
    console.log(`  ${tag} ${SOURCE}:${r.line}  ${r.name}  ${r.ageDays}d > ${r.limit}d`);
  }
}

if (malformed.length) {
  console.log(`\nFAIL — an As-of cell doesn't parse. Use YYYY-MM or YYYY-MM-DD, optionally followed by \`[?]\`.`);
  process.exit(1);
}
if (unreasoned.length) {
  console.log(`\nFAIL — a row claims \`[?]\` exemption without saying why. Add the reason to the row (it must contain "${REASON_PHRASE}"). An undeclared exemption is how a stale row hides.`);
  process.exit(1);
}
if (stale.length) {
  const expired = stale.filter((r) => r.isExempt).length;
  console.log(`\nFAIL — ${stale.length} row(s) past window${expired ? ` (${expired} of them declared-exempt and now past the ${EXEMPT_DAYS}-day ceiling)` : ''}.`);
  console.log('Read each against its own doc anchor and re-stamp what you actually read. Do NOT bump the file-level');
  console.log('"Last verified" line past a row you did not read — that inversion is the whole reason this guard exists.');
  process.exit(1);
}

console.log(`\nPASS — ${checked - exempt.length} row(s) verified inside ${VOLATILE_DAYS} days, ${exempt.length} declared exempt and inside ${EXEMPT_DAYS}.`);
