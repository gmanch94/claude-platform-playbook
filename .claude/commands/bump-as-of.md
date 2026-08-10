---
description: Bump "As of YYYY-MM" stamps across all artifacts to the current month
argument-hint: "[YYYY-MM] (optional — defaults to current month)"
allowed-tools: Bash, Glob, Grep, Read, Edit
---

Sweep all `As of YYYY-MM` references across the repo and bump them to the current month (or the explicit argument $ARGUMENTS if provided).

## Steps

0. **Gate: `node scripts/check-row-freshness.mjs`.** Exit 0 → continue. Exit 1 → report its output verbatim and STOP; nothing below runs. See Constraints for why widening or exempting is not the fix.

1. **Resolve target stamp.** If `$ARGUMENTS` is provided and matches `YYYY-MM`, use it. Otherwise run `date -u +%Y-%m` and use that.

2. **Find all stamps.** Use Grep to locate every occurrence of the pattern `As of \d{4}-\d{2}` across:
   - `README.md`
   - `CLAUDE.md`
   - `docs/feature-inventory.md` (including the "Last verified" line at top)
   - `artifacts/*.html` (footers + visible asof badges)
   - `artifacts/*.md` (headers + footers)

3. **Group by file.** For each file with matches, list current stamps and the proposed new stamp.

4. **Show diff before changing.** Print a summary:
   ```
   README.md: 2026-05 → 2026-08 (3 occurrences)
   docs/feature-inventory.md: 2026-05 → 2026-08 (12 occurrences) + Last verified: 2026-05-01 → 2026-08-DD
   artifacts/cost-calculator.html: 2026-05 → 2026-08 (4 occurrences)
   ...
   ```

5. **Ask for confirmation** before editing.

6. **Edit each file** with `replace_all: true` for the stamp pattern. Use a separate Edit call per file. Update "Last verified: YYYY-MM-DD" in `feature-inventory.md` to today's full date.

7. **Verify after.** Re-grep `As of \d{4}-\d{2}` and report count of matches at the new stamp.

## Constraints

- Do NOT change content other than the as-of stamps and the "Last verified" full date.
- **Run `node scripts/check-row-freshness.mjs` FIRST. Exit 1 means STOP** — do not bump, do not widen the window, do not add exemptions to clear it. The script prints each offending row with a `file:line`. Those rows must be read against their own doc anchors and re-stamped with what you actually read (see the monthly refresh routine) before any sweep. **A row you did not read does not get the new stamp**, and the "Last verified" line must never advance past one — that inversion is the whole failure this guard exists to prevent.
- **A row is exempt only if it declares itself exempt**, by carrying `` `[?]` `` in its As-of cell *and* stating the reason in the row (the script requires the phrase "not a verification"). Exemption is for rows **no public fetch can verify** — third-party certifications behind a request-gated portal, rows with no doc anchor at all. It is **not** for rows that merely feel stable: on 2026-08-10 the Memory tool row, a long-GA API primitive, had silently flipped beta → GA with its doc moved. Adding an exemption to make a red run go green is the abuse this splits the guard to avoid; if you are tempted, the answer is to read the row.
- Do NOT touch `LICENSE` or `docs/scope.md`.
- If the target stamp equals the current stamp on every file, print "No changes needed" and exit.

## Why this exists

Monthly refresh discipline requires a sweep across 15+ files. Doing it by hand misses occurrences. This command standardizes the sweep + adds the drift-check guard so the stamp never lies about underlying content freshness. Pairs with the scheduled remote agent that runs first Monday of each month.

**Why the guard moved out of this file (2026-08-10).** It used to be a prose constraint here: "don't bump if any row is older than 30 days." Prose meant every run re-derived the row set by hand, and it blocked *everything* — including four rows no public fetch can verify, which would have blocked every future bump forever. `scripts/check-row-freshness.mjs` splits it: **30 days for every row, 365 for a row that declares itself unverifiable, and an exemption must state its reason.** The script reproduces the by-hand result exactly (44 rows on the pre-audit file at 2026-08-10) and is negative-controlled against a planted undeclared exemption and a planted forward date.

**It is one of two rules, not the whole check.** This script is the absolute rot ceiling — "has anything gone unread for months?" The *relative* rule lives in `/stale-check` step 5: a row whose as-of month is older than the file's "Last verified" month was skipped in the last refresh. That one catches same-month drift a day count cannot, and it is what caught the four product-surface rows twice. Green here means nothing has rotted; it does **not** mean everything was read this pass.
