# Claude Code Adoption Guide — engineering team rollout

**As of 2026-08.** Pin to current model surface (Opus 5 / Sonnet 5 / Haiku 4.5). See [`../docs/feature-inventory.md`](../docs/feature-inventory.md) for canonical Claude Code surface inventory.

For engineering managers and platform leads rolling out **Claude Code** (the CLI/IDE harness) across a team. This is a tactical companion to [`adoption-playbook.md`](adoption-playbook.md) — that doc covers business adoption; this one covers the engineering surface.

---

## What Claude Code is, in one paragraph

A CLI tool (also runnable in VS Code / JetBrains / desktop / web) that runs an agentic loop in a developer's repo. It has built-in tools (file edit, bash, grep, web fetch, git, sub-agents) and extensible surfaces (slash commands, hooks, Skills, MCP servers, plugins). Default model is Sonnet 5; escalate to Opus 5 for hard problems; Haiku 4.5 for triage. Settings hierarchy is user → project → local (each shadows the previous). Headless mode runs the same loop in CI.

---

## The operating posture to instill

Rollout is a working style, not just tooling. Bake this into your onboarding and PR norms — and into the team plugin's `CLAUDE.md` for the subset that belongs in a machine-read file (see the note after the list) — so every engineer drives Claude like a **distinguished engineer**: optimistic the task is doable, rigorous about proving it's done.

- **Plan → solve → verify.** Plan before touching (plan mode), make the smallest change, then verify by running it — no "done" without evidence.
- **Respond, don't react.** Understand the request and the existing code before editing; one sharp question beats a confident wrong guess.
- **Mandate an adversarial review.** Non-trivial changes get a review that tries to *break* them — `/code-review`, `/security-review`, or a sub-agent told to refute the change — before merge. Make it a Phase 3 governance gate, not a nicety.
- **Ground it; don't let it guess.** Hallucination climbs when the model answers from memory or a bloated context instead of the source. Feed it the real thing (`@`-mention the file, paste the error, point at the doc), ask it to cite where a claim comes from, and push wide reads or research into a sub-agent so the main thread gets a distilled, grounded result. When it can't verify, it should say so.
- **Stay token-frugal.** `/clear` between unrelated tasks, `/compact` before the window fills, prune unused MCP servers, keep `CLAUDE.md` lean, right-size the model — see Cost controls (Phase 3).
- **Calibrate confidence.** Separate verified from assumed; treat a fix as a hypothesis until proven; name the failure mode of any non-trivial change.

Hand engineers [`claude-code-101.md`](claude-code-101.md) (the individual-practitioner version); the org-wide managed form is in [`claude-code-enterprise-config.md`](claude-code-enterprise-config.md).

**Instil it in people first, and write down only the part the model needs.** Most of the list above is how you want *engineers* to work, and that part earns more in onboarding, the PR template, and review norms — where it changes human behavior — than as text loaded into every session. The subset that belongs in the team plugin's `CLAUDE.md` is smaller than it looks, and phrasing decides it: Anthropic's own guidance for the Claude 5 generation was to drop worst-case never/always rules in favor of guidance the model can apply with judgment (its own prompt replaced "default to writing no comments … multi-line comment blocks" with "write code that reads like the surrounding code"). `[M — claude.com/blog/the-new-rules-of-context-engineering-for-claude-5-generation-models, 2026-07-24]` Write the rule if you have watched your repos get it wrong, write it as a convention rather than a prohibition, and check what generation your fleet actually runs before assuming judgment covers it. Also remember every scope's `CLAUDE.md` loads together: a team file and a managed file that disagree cost the model reasoning and pick a winner nobody chose ([`claude-code-enterprise-config.md`](claude-code-enterprise-config.md) §3).

---

> **Clock note.** This guide runs its own Claude-Code phase clock (Phase 0 → Phase 3, ~7+ weeks), independent of the [`adoption-playbook.md`](adoption-playbook.md) 90-day org rollout clock — a team can be in Claude-Code Phase 2 while the org is at playbook Week 3. Don't conflate the two timelines.

## Phase 0 — Pre-rollout (1 week)

### Decide before anyone installs

| Decision | Default | When to deviate |
|---|---|---|
| **Procurement** | Direct API or per-seat plan via `console.anthropic.com` | Bedrock / Vertex when the org demands it. Note: model lag possible. |
| **Default model** | Sonnet 5 | Use Haiku 4.5 default for cost-sensitive teams; rare. |
| **Permission posture** | `acceptEdits` mode in safe sandboxes; `default` for production-adjacent repos | Never `bypassPermissions` (--dangerously-skip-permissions) outside a throwaway container. |
| **Hooks-first or skills-first** | Hooks for safety (block destructive ops); Skills for repeatability | If team has zero shared conventions, start with Skills. |
| **Plugin distribution** | One team plugin, source-controlled in a dedicated repo | Multiple plugins only after 2–3 teams adopt. |
| **Code-security layers** | Guidance plugin day 1 (near-free, catches the most volume) + `/security-review` in the ship ritual | Add PR-time Code Review once a team ships to production — it is the only layer that runs whether the author remembered or not, at ~$15–25/review. See [`claude-security-layers.md`](claude-security-layers.md) for the full chooser and the ZDR / hyperscaler exclusions. |
| **MCP servers** | One per system worth automating (issue tracker, internal docs, secrets-aware DB read-only) | Wait on MCP until a real reach-out is needed. Don't pre-build. |
| **Headless / CI usage** | Optional, after Phase 2 | Skip for week 1. |
| **Remote Control** | Off (default on Team/Enterprise until an Owner enables it) | Enable per-team if steering long sessions from mobile is worth the device-risk tradeoff below. Requires claude.ai OAuth — doesn't work with a bare API key. |

### Risks to surface in the kickoff

- **Secrets exfiltration** — agent has bash + file read. Hooks must block reads of `.env*` / credential paths.
- **Production reach** — in default mode the agent can `git push`, run migrations, hit prod APIs. Sandbox or restrict.
- **License / IP exposure** — agent fetches web content. Decide what's allowed.
- **Cost surprise** — long agentic sessions w/ Opus can spike. Set per-engineer budget alerts.
- **Skill / plugin sprawl** — left unchecked, every engineer ships their own duplicate Skill within a month.
- **Personal device becomes a credential** — if Remote Control is enabled, a phone with an active claude.ai session can drive a live Claude Code session with full local filesystem access. Treat the device like an SSH key: screen lock required, short session timeouts, and an IT admin can revoke it per-device via managed settings if that's not an acceptable risk for the team.
- **Config backup becomes an egress path** — engineers accumulate months of real work in `~/.claude/` (user `CLAUDE.md`, personal skills and hooks, and auto-memory that records internal hostnames, architecture decisions, and ticket IDs), and nothing backs it up. The obvious self-serve fix is a personal cloud repo, which moves internal detail off the managed endpoint; a whole-directory copy also carries the OAuth credential file. This is the one risk here that arrives as *good* behavior, so it won't show up as a policy violation — name a sanctioned destination and ship an allowlist template in the plugin before someone invents their own. Practitioner-side framing: [`claude-code-101.md`](claude-code-101.md) §7.
- **…and a copy may already exist that nobody chose.** Run the check in the other direction before you brief anyone: if endpoint backup, a profile-container product, or a cloud drive pointed at the home folder captures the user profile, `~/.claude` is already replicating off every machine in the fleet — credential file and memory included — and no engineer decided it. Confirm what those agents actually cover rather than assuming the risk begins with someone's choice. Don't assume your engineers know either: which tools sweep a home directory is endpoint-management knowledge, not developer knowledge, so the answer has to come from you and go *to* them.

---

## Phase 1 — Pilot (weeks 1–2): 3–5 engineers, one repo

### Install

```bash
npm install -g @anthropic-ai/claude-code   # or yarn / pnpm equivalent
claude  # first run — auth + setup
```

Add VS Code or JetBrains extension if the team uses an IDE.

### Minimum viable team config

In the pilot repo, add `.claude/settings.json`:

```json
{
  "permissions": {
    "allow": [
      "Bash(git diff:*)",
      "Bash(git status:*)",
      "Bash(npm test:*)",
      "Bash(pytest:*)",
      "WebFetch(domain:docs.claude.com)"
    ],
    "ask": [
      "Bash(git push:*)",
      "Bash(git commit:*)",
      "Bash(rm:*)"
    ],
    "deny": [
      "Read(./.env*)",
      "Read(**/credentials*)",
      "Bash(rm -rf:*)"
    ]
  },
  "model": "claude-sonnet-5"
}
```

This single file is the most important Phase 1 artifact. Source-control it. Add `.claude/settings.local.json` to `.gitignore`.

### First 3 hooks worth adding

In `.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/block-secrets.sh" }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/run-linter.sh" }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          { "type": "command", "command": ".claude/hooks/log-cost.sh" }
        ]
      }
    ]
  }
}
```

| Hook | Purpose |
|---|---|
| `PreToolUse / Bash → block-secrets.sh` | Inspect command for credential paths, env reads. Exit non-zero to block. |
| `PostToolUse / Edit\|Write → run-linter.sh` | Auto-format / lint changed files. Cheap quality gate. |
| `Stop → log-cost.sh` | Append session cost + duration to a team CSV for cost dashboards. |

> See [`hooks-starter-pack.md`](hooks-starter-pack.md) for richer bodies of these three plus 7 more (PII scrub, branch guard, dependency license, audit log, commit-msg, session-context, eval-trigger), each with when-to-use / failure-mode / owner before the body. Don't ship more than these 3 in Phase 1 — graduate the rest as governance asks land in Phase 2 and 3.

### Pilot success signals (end of week 2)

- Engineers complete real tasks with Claude Code in normal workflow (PR merges with `Generated with Claude Code` badge are fine, not required)
- No secrets-exfil incidents
- At least one shared Skill or slash command emerged from real use
- Per-engineer monthly cost projection within team budget envelope

---

## Phase 2 — Plugin shape (weeks 3–6): codify what's working

### When to start a team plugin

After 2 weeks of pilot. Triggers:
- 2+ engineers want the same slash command
- A Skill is referenced verbally as "the team's X playbook"
- A hook proves valuable in pilot — graduate to plugin distribution

### What goes in the plugin

```
team-plugin/
├── plugin.json                  # name, version, description
├── commands/
│   ├── review.md                # /review — your team's PR review style
│   ├── migrate.md               # /migrate — DB migration dance
│   └── ship-it.md               # /ship-it — your release dance
├── skills/
│   ├── repo-conventions/SKILL.md   # naming, layout, where things live
│   ├── testing/SKILL.md            # test framework + patterns
│   └── language-patterns/SKILL.md  # idiomatic foo for your stack
├── hooks/
│   └── (the three from Phase 1, packaged)
└── mcp-servers/
    └── internal-docs/            # MCP server config for internal wiki/docs
```

For a starter set of 8 team-grade Skill templates (PR review, test generation, migration guard, bug triage, doc refresh, release notes, on-call investigation, refactor scout) — each framed by when-to-use / failure-mode / owner before the prompt body — see [`claude-code-starter-skills.md`](claude-code-starter-skills.md). Pick 2–3 to seed Phase 2; do not ship all eight at once.

Source-control in a dedicated repo. Tag releases. Engineers install:

```bash
claude plugins add github.com/<your-org>/<team-plugin>
```

### Skill design rules (worth being firm about)

1. **One responsibility per Skill** — "testing" or "deployment", not "engineering".
2. **Trigger logic in description** — Claude Code uses the description to decide when to load. Vague descriptions = poor triggering.
3. **Reference, don't duplicate** — link to source code or existing docs rather than re-stating what's already in the repo.
4. **Versioned with the plugin** — Skill changes go through PR review + eval (yes, eval — see Phase 3).
5. **Owner per Skill** — name in metadata. Without an owner, Skills rot.

### MCP servers worth wiring early

| System | Why | Risk |
|---|---|---|
| Issue tracker (Jira / Linear / GitHub Issues) | Agent reads tickets, comments PRs | Read-only first; comment posting later |
| Internal docs / wiki | Agent answers "what's our convention for X?" | None if read-only |
| CI logs | Agent investigates flaky tests | Read-only |
| Secrets-aware DB **read-only** replica | Agent investigates data shapes | Replica only — never primary |

Hold off on MCP servers that **mutate** state until governance is comfortable (Phase 3+).

> See [`mcp-starter-pack.md`](mcp-starter-pack.md) for decision-framed config bodies of these four plus three more (observability, API catalog, code search). Each server framed by when-to-use / failure-mode / owner / scope, with explicit read-only design and Phase 4 deferral for mutate variants.

### Sub-agents (Task tool)

Use sub-agents when:
- The work has 3+ independent searches or investigations
- Main agent is at risk of context bloat from raw output
- Reviewing PR changes across many files

Don't use sub-agents for:
- Single-file edits (overhead wins)
- Sequentially-dependent steps (sub-agents can't share intermediate state cheaply)

---

## Phase 3 — Scale + governance (weeks 7+)

### Eval — yes, for prompts and Skills too

Just like the API patterns, prompts and Skills regress silently. Set up a regression suite:
- 20–80 representative tasks (extract bug, refactor function, write test, review PR, run migration dry-run)
- Expected behaviors codified (touched files, commands run, outcome shape)
- Runs in CI on plugin changes
- Anthropic-hosted Code execution tool can run the eval suite cheaply if you don't want to host the runner

Without eval: a Skill change that breaks 30% of cases ships unnoticed and erodes trust in the tooling.

For the 8-category eval scaffolding (regression, format compliance, tool-call accuracy, grounding, adversarial, cost-per-task, latency, refusal calibration) — each framed by what it catches / failure-mode / owner — see [`eval-starter-pack.md`](eval-starter-pack.md). Skills in this pack should pass the regression + format-compliance evals before promotion past pilot.

### Cost controls

- Per-engineer monthly dashboard (use the `Stop` hook from Phase 1)
- Alert at 80% of cap; hard limit at 100%
- Encourage Sonnet default; require justification for sustained Opus use
- Encourage `/clear` between unrelated tasks (resets context, regrows cache)

### Headless mode in CI

Once engineers trust the loop, headless mode opens new doors:

| Workflow | Pattern |
|---|---|
| Nightly review of open PRs | Cron → `claude --headless` w/ a review prompt → comment via MCP |
| Refactor sweep | Schedule across many repos via Agent SDK orchestration + headless Claude Code per repo |
| Bug triage | Issue created → headless agent reproduces, drafts root cause, attaches to issue |
| Doc freshness | Walk repo, find stale doc references, propose patches |

For headless mode:
- Service account, not a personal token
- Restricted permissions in headless `.claude/settings.json` — narrower than interactive
- All tool calls audited
- Cost cap per run

### Scheduled routines (research preview)

⚠ **Status changed under this section.** What this repo previously logged as "background tasks" no longer exists as a documented Claude Code feature; the successor is [routines](https://code.claude.com/docs/en/routines), and it opens: "Routines are in research preview. Behavior, limits, and the API surface may change." Its `/fire` endpoint ships behind an `anthropic-beta` header. Treat everything below as a **pilot pattern, not a Phase-3 dependency** — don't make a compliance or reporting obligation depend on a preview surface, and re-check the status before you do.

For recurring work (weekly sweep, on-cadence reports), a routine beats letting an engineer remember to run it. Useful patterns:
- Stale-flag cleanup (find feature flags whose graduation date passed; open removal PRs)
- Dependency bump audit
- Test flakiness report
- Documentation drift report

### Governance pass

| Control | Where |
|---|---|
| Settings.json source-controlled | Repo |
| Hooks enforce destructive-op blocking | Plugin |
| Audit log: all tool calls in headless mode | Plugin's Stop hook + central log |
| Plugin changes require eval pass | CI |
| Quarterly review of allow/deny lists | Platform team |
| Sanctioned destination + allowlist template for personal `~/.claude/` backup | Plugin ships the template; platform team owns the destination |
| Quarterly model surface refresh | Platform team — bumps model version, runs eval, ships if green |

---

## Common adoption mistakes

| # | Mistake | Symptom | Fix |
|---|---------|---------|-----|
| 1 | **No settings.json baseline** | Every engineer's setup differs; some leak secrets | Phase 1 deliverable. Source-controlled. |
| 2 | **`bypassPermissions` everywhere** | Auto-accept mode catches a footgun | Bypass only in throwaway containers; default mode otherwise |
| 3 | **Skills as essays** | Long, vague Skills don't trigger reliably | One responsibility, sharp description, link don't duplicate |
| 4 | **MCP for everything immediately** | 7 half-built MCP servers, none documented | Wait for real reach-out demand; ship one well |
| 5 | **No eval on prompts/skills** | Quality regresses silently in month 3 | Phase 3 — invest now, save later |
| 6 | **Per-engineer plugins** | 5 engineers, 5 plugins, 0 reuse | One team plugin, source-controlled, owned |
| 7 | **Hidden Opus usage** | Cost spike nobody understands | Default to Sonnet; require justification + `/cost` reviews |
| 8 | **Headless without governance** | Agent runs unattended w/ broad perms | Service account, narrow perms, audit log, cost cap |

---

## What "good" looks like at month 6

- Every engineer's repo has `.claude/settings.json` source-controlled
- One team plugin, versioned, evalled, ~10 commands + ~5 Skills + 3–5 hooks + 2–3 MCP servers
- Per-engineer cost in budget; reviewed monthly
- Headless mode running ≥ 1 scheduled routine in CI (e.g., nightly PR review)
- Sub-agents used for parallel investigation tasks
- Skill ownership and quarterly review cadence in place
- New engineer onboards by installing the plugin; productive day 1

---

## Companion artifacts

- [`claude-code-starter-skills.md`](claude-code-starter-skills.md) — 8 team-grade Skill templates with when-to-use / failure-mode / owner framing
- [`hooks-starter-pack.md`](hooks-starter-pack.md) — 10 hook templates extending the 3 named here (PII scrub, branch guard, audit log, license check, etc.)
- [`mcp-starter-pack.md`](mcp-starter-pack.md) — 7 read-only MCP server templates extending the 4 named in Phase 2 (observability, API catalog, code search). Each gated by read-only scope.
- [`eval-starter-pack.md`](eval-starter-pack.md) — 8 evaluation templates (regression, format, tool-call, grounding, adversarial, cost, latency, refusal)
- [`adoption-playbook.md`](adoption-playbook.md) — business + transformation lens (Claude broadly, not just Claude Code)
- [`feature-decision-matrix.html`](feature-decision-matrix.html) — code-automation row maps directly here
- [`reference-architectures.html`](reference-architectures.html) — Pattern 5 is the architecture diagram for this guide
- [`governance-overlay.md`](governance-overlay.md) — audit trail, retention, IP — applies to Claude Code use too
- [`../docs/feature-inventory.md`](../docs/feature-inventory.md) — Claude Code surface canonical list

---

`© gmanch94 · CC-BY-4.0 · As of 2026-08. Verify Claude Code surface at docs.claude.com/en/docs/claude-code.`
