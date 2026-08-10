# Claude Governance Overlay

**As of 2026-08.** Pin to current model surface (Opus 5 / Sonnet 5 / Haiku 4.5) — refresh monthly. See [`../docs/feature-inventory.md`](../docs/feature-inventory.md) for canonical feature + status list.

This is a **risk + compliance overlay** — not a generic AI governance framework. It tells you what changes when your AI runs on Claude specifically, and where the standard NIST / EU AI Act controls map onto Claude's surface.

> ⚠ **Verification posture.** No-train terms, ZDR scope, BAA per-feature eligibility, data residency options, retention defaults, and pricing all drift. Anything below cited as a fact must be re-verified at signing time and quarterly thereafter. Treat this as a checklist of *questions to confirm*, not a guarantee of state. Primary sources cited inline; verify against current versions at [`docs.claude.com`](https://docs.claude.com), [`privacy.claude.com`](https://privacy.claude.com), and the [Trust Portal](https://trust.anthropic.com).

> 🛑 **Read first:** [`anti-use-cases.md`](anti-use-cases.md). This overlay tells you how to govern a Claude deployment that *should* exist. The anti-use list tells you which deployments shouldn't exist in the first place — sole-decider on regulated decisions, prompt-injection-exposed agents, missing BAA / DPA paths. Run that filter before designing controls.

---

## 1. Data flow taxonomy — what leaves your network

| Workload | What leaves | What stays | Destination |
|---|---|---|---|
| Direct API call | Prompt + tool definitions + tool results + uploaded Files | Your VPC, DBs, source systems | `api.anthropic.com` |
| Bedrock-routed call | Same prompt content | Same | AWS region you specify |
| Vertex-routed call | Same prompt content | Same | GCP region you specify |
| Computer use 2.0 loop | Screenshots + action descriptions | The host machine binaries | Anthropic API |
| Agent SDK / MCP | Tool input + tool output | Tool internals (DB credentials, full record set unless retrieved) | Anthropic API |
| Files API upload | The uploaded file content | The original file in your storage (only a copy moves) | Anthropic Files store |
| Memory tool reads/writes | Memory blob content | Other process state | Anthropic memory store |
| Claude Tag (Slack) | Channel/DM messages + admin-configured tool/repo access + persisted channel memory | Credentials/internals of connected tools (same MCP-style boundary); channel-tagging work is attributed to your **org's** Claude identity, DM/panel work to the **individual's** account | Anthropic API + your connected tools; conversation history also lives in Slack, governed by your org's own Slack retention policy — a second store Anthropic doesn't control. Anthropic's own copy **auto-deletes within 30 days of disconnecting the integration or uninstalling the app** — not a rolling window while connected. |

**Implication for design:** the prompt is the trust boundary. Anything in the prompt is on Anthropic's infra for the duration of the request (and longer if you use Files API or memory tool). Architect tool layers so they retrieve only what the model needs to see.

---

## 2. No-train guarantee

**Default for commercial API + Console workloads:** Anthropic does not train on customer prompts or outputs. Source: [Anthropic privacy policy](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training).

**What to verify before relying on this:**
1. Sign with the policy version current at signing time. Record the version + URL + date.
2. Confirm that all entry points your traffic uses inherit the same policy. Bedrock and Vertex inherit through their respective agreements. Azure AI Foundry is presumed to follow the same pattern (Anthropic hasn't named it separately here) — confirm directly with Microsoft rather than assuming. Claude Platform on AWS is a different case: it's Anthropic-hosted, not a hyperscaler redeployment (see §5), so it more likely follows the first-party API's own no-train terms — but that inheritance isn't stated explicitly either; verify.
3. Re-verify quarterly. Terms can be amended.
4. **Consumer-tier products (Free, Pro, Max) are a separate policy surface** with different defaults — do not extend commercial no-train assumptions to consumer plans, including when consumer accounts use Claude Code.

**Audit evidence to retain:**
- Signed agreement + date
- Policy version captured at signing (PDF or markdown)
- Quarterly re-check log (1 line per quarter, signed off by counsel)

**Note on no-train vs. no-store:** The default no-train guarantee does **not** mean Anthropic doesn't store your data. Standard retention is 30 days at rest (see §11). To eliminate at-rest storage entirely, see §3 (Zero Data Retention).

---

## 3. Zero Data Retention (ZDR)

ZDR is a **separate enterprise agreement** distinct from no-train. Source: [Anthropic ZDR docs](https://platform.claude.com/docs/en/build-with-claude/api-and-data-retention) (verify current version).

**What ZDR changes:** customer prompts and responses are not stored at rest after the API response is returned, except where required to comply with law or combat misuse.

**What ZDR does NOT remove:** User Safety classifier results — Anthropic still retains these to enforce the [Usage Policy](https://www.anthropic.com/legal/aup), even under a ZDR agreement.

**Eligibility and scope:**
- Enterprise API customers, **subject to Anthropic approval** — not self-serve. Contact sales.
- **Covered surfaces:** Messages API (`/v1/messages`), Token Counting API, Claude Code when used with a Commercial organization API key (or via Claude Enterprise with ZDR enabled).
- **Not covered:** Claude Free / Pro / Max plans; Claude Teams and Claude Enterprise product UIs (chat, projects) — exception: Claude Code via Claude Enterprise with ZDR enabled. Third-party integrations are not ZDR-eligible (review their terms separately).
- **Per-feature eligibility:** features are marked Yes / Yes (qualified) / No in Anthropic's eligibility table. "Yes (qualified)" means narrow technical retention is required for the feature to function — review the table at signing for each feature you use.

**Mis-decision watch:**
- Assuming ZDR is implied by the standard API contract — it is not. Without an explicit ZDR agreement, 30-day retention applies (see §11).
- Assuming ZDR auto-extends to a UI-based Enterprise workflow because the org has ZDR — only the API surfaces and Claude Code are covered.
- Confusing ZDR with no-train — they are distinct guarantees. Standard no-train applies regardless of ZDR.

**Audit evidence to retain:** signed ZDR agreement + amendment date; per-feature eligibility table version captured at signing; list of API endpoints + Claude Code workspaces in scope.

---

## 4. HIPAA / BAA paths

**Two paths to HIPAA-ready use:**

1. **HIPAA-ready API access (without ZDR)** — Anthropic now supports HIPAA-ready API integrations without a ZDR prerequisite. The Claude API enforces feature eligibility automatically: a HIPAA-enabled organization that sends a request with a non-eligible feature receives a `400` error explicitly naming the disallowed feature. Source: [API and data retention](https://platform.claude.com/docs/en/build-with-claude/api-and-data-retention#hipaa-readiness).
2. **HIPAA-ready services + signed BAA** — for production PHI workloads. Anthropic provides a BAA covering HIPAA-ready services across the first-party API and Enterprise plans, after review of compliance items and use case. Source: [BAA article](https://privacy.claude.com/en/articles/8114513-business-associate-agreements-baa-for-commercial-customers).

**The BAA covers two distinct surfaces — the first-party API *and* the Enterprise product — each with its own eligible-feature list. Do not reconcile the two tables: the same capability (e.g. code execution) can be covered on one surface and not the other.** Enterprise coverage is **not automatic** — an admin must activate HIPAA compliance (admin settings → Data & Privacy) **and** sign the BAA; a standard Enterprise plan carries no BAA without that action. Verify the [Implementation Guide](https://trust.anthropic.com/) at signing. [H — [BAA article](https://privacy.claude.com/en/articles/8114513-business-associate-agreements-baa-for-commercial-customers), re-verified 2026-06-29 (source updated this week)]

**First-party API surface — BAA-covered features (eligible at time of signing):**

| API surface | BAA-covered |
|---|---|
| Messages API, Token Counting, Models API, Org Management API | Covered |
| Web search tool | Covered |
| Memory tool | Covered |
| Prompt caching, Structured outputs | Covered |
| Bash tool | Covered |
| Web fetch tool | Not covered |
| Advisor tool | Not covered |
| Code execution tool | Not covered (and network access excluded even where the surrounding feature is covered) |
| Files API, Batch API, Computer use, Skills API | Not covered (and not accessible to HIPAA-ready API users) |

**Enterprise product surface — BAA-covered features** (from the live article's detailed "Product BAA coverage by surface" table, re-verified 2026-07-12 against the current BAA + HIPAA-ready Enterprise articles; verify the full current list in the Implementation Guide at signing — the eligible set grows):

| Enterprise feature | BAA-covered |
|---|---|
| Chat | Covered |
| Projects | Covered |
| Artifacts | Covered |
| File creation & code execution | Covered (excluding network access & external websites) |
| Voice | Covered |
| Web search | Covered |
| Research | Covered |
| Skills | Covered (admin-enabled) |

> **Skills — now confirmed covered (resolved 2026-07).** The earlier "unconfirmed" flag is closed: the HIPAA-ready Enterprise "Feature availability" list (support.claude.com, current) enumerates skills among covered features — verbatim, "users can also leverage connectors, enterprise search, file creation and code execution, web search, research, and skills" (subject to admin enablement). (The first-party-API "Skills API" remains Not covered, above — the two surfaces differ; do not reconcile.)

**3rd-party integrations** (MCPs / Connectors / Enterprise Search / Claude in Chrome): available, but their **3rd-party data flows are not covered** by the BAA — verify per-integration at signing. (This is the same principle as the API-side "BAA does not extend to your MCP servers.")

⚠ **Surface split, not a contradiction:** code execution is **covered** on the Enterprise product surface but **not** on the first-party API surface above — same BAA article, two different tables. A future editor should NOT "reconcile" them into a single value. This Enterprise enumeration is the parent for the BAA claims in [`surface-rollout-matrix.md`](surface-rollout-matrix.md) and [`cowork-adoption-guide.md`](cowork-adoption-guide.md).

**What the BAA does NOT cover** (as of 2026-07). Two different reasons — do not apply the same hedge to both:

*Structural exclusions* — architectural, these do **not** expand over time:

- Workbench, Console (the developer console is not a HIPAA-eligible product surface — use the API directly with a HIPAA-enabled org instead)
- Claude Free, Pro, Max, Team plans (consumer / non-Enterprise tiers never carry a BAA)

*Time-bound exclusions* — surface not yet in the HIPAA-ready set; the eligible set expands over time, so confirm current scope with your Anthropic rep / the HIPAA Implementation Guide at signing:

- **Cowork** — a paid-plan product surface (GA, not beta), but BAA-excluded; "Cowork is not yet available for any HIPAA-ready Enterprise plans" (support.claude.com, 2026-07) — the "not yet" is Anthropic's own wording
- **Claude Code** — bundled Enterprise seats cover **chat only**; "Claude Code usage is not covered, even when purchased as part of a bundled seat" (support.claude.com, 2026-07). The "confirm rather than assume never" hedge has since paid out: as of 2026-08-10 the BAA article lists **CLI via 1P API console**, **CLI via Claude Enterprise OAuth**, and **Desktop local mode** as "✅ Eligible only with ZDR enabled (for qualified accounts)", while Desktop *remote* mode, Web, Code Review, Code Security, Computer Use, and Remote Control stay "❌ Not covered under BAA". ⚠ **Do not read that as a green light yet** — the platform HIPAA-readiness doc still states flatly "Claude Code is not covered under HIPAA readiness." Two Anthropic sources, two mechanisms (BAA eligibility vs HIPAA-readiness enforcement), one unresolved contradiction. `[?]` — put it to your account team in writing before any PHI touches Claude Code
- Beta features such as **Claude in Office** and **Claude Design**
- **Claude Tag** (Slack surface, beta, launched 2026-06-23) — not yet enumerated in either direction by Anthropic's BAA covered-features list. Treat as **not covered until confirmed**, the same operational posture as Cowork/Design, not a silent fourth "probably fine."

**PHI handling rules carried over from Anthropic's HIPAA configuration:**
- Patient-specific information must appear **only in message content** (where HIPAA safeguards apply)
- Patient-specific data must NOT appear in: schema property names, `enum` values, `const` values, or `pattern` regular expressions in structured-output schemas

**Common gaps to confirm before going live with PHI:**
- Bedrock + Vertex have their own BAA paths through AWS / GCP — do not assume they inherit Anthropic's BAA. Azure AI Foundry is presumed to be the same shape (its own BAA path through Microsoft) but isn't separately named here — confirm directly. Claude Platform on AWS is the one path in this group that may NOT need its own separate BAA — it's Anthropic-hosted (§5), so it's more likely to fall under Anthropic's own BAA than a hyperscaler one, but that isn't stated explicitly either — don't assume, verify at signing.
- Per-feature scope can change as Anthropic adds eligibility for additional features — re-verify at each model or feature surface change
- Claude Code + Skills + MCP servers + Plugins compose third-party surface area; the BAA does not extend to your MCP servers or to data they fetch

---

## 5. Data residency

Two **independent** controls determine where data is processed and stored. Source: [Data residency docs](https://platform.claude.com/docs/en/manage-claude/data-residency).

| Control | Scope | Set via | Values |
|---|---|---|---|
| **`inference_geo`** | Per-request — controls where model inference runs | API parameter on `POST /v1/messages` (or workspace default) | `"global"` (default — any geo) · `"us"` (US-only) |
| **Workspace geo** | Workspace-level — controls at-rest storage and endpoint processing (image transcoding, code execution, etc.) | Console workspace setting | Per Anthropic Console workspace configuration |

**Key constraints:**
- `inference_geo` is supported on **Opus 4.6+ and Sonnet 4.6+** (confirmed). Haiku 4.5 and other earlier-tier models return a `400` error if the parameter is set. **Sonnet 5 now confirmed** — platform pricing doc (verified 2026-07-06) explicitly covers "Claude Sonnet 4.6, and later models" for `inference_geo`; 1.1× multiplier applies when `inference_geo: "us"`.
- `inference_geo` is available on the **first-party API and Claude Platform on AWS only** — on Bedrock, Vertex, and Azure AI Foundry, geographic processing is determined by the hyperscaler region or deployment type you choose, not by this parameter.
- Claude Managed Agents do **not** support `inference_geo`, but do respect Workspace geo.
- The API response's `usage.inference_geo` field reports where inference actually ran — log this for residency audit evidence (see §9).

**Mis-decision watch:**
- Treating `inference_geo: "us"` as a substitute for a workspace-geo policy. Inference geo controls where the model **runs**; workspace geo controls where data is **stored**. Both must be set for an end-to-end US-only posture.
- Assuming Bedrock / Vertex regions inherit `inference_geo` semantics. They do not — those paths are governed by the hyperscaler's region choice, with their own residency commitments.

**Cross-border data sovereignty quick-reference** — laws that impose additional controls on top of GDPR + `inference_geo`:

| Jurisdiction | Law | Key obligation for Claude workloads | Verify at |
|---|---|---|---|
| EU | GDPR Art. 28 + SCCs | DPA required; SCCs for cross-border transfer | EDPB guidance |
| India | DPDP Act 2023 | Consent + purpose limitation for personal data; cross-border transfer subject to government-notified countries list (not yet published at 2026-05 — monitor) | meity.gov.in |
| Australia | Privacy Act 1988 (amended) | APP 8 cross-border disclosure obligations; likely adequacy-style mechanism for transfers | oaic.gov.au |
| UAE | PDPL (Federal Law No. 45/2021) | Data localisation for sensitive categories; transfer requires equivalent protection | uaeprivacy.gov.ae |
| Saudi Arabia | PDPL (Royal Decree M/19) | Sensitive data localisation; cross-border transfer requires SDAIA approval | sdaia.gov.sa |
| China | PIPL | Cross-border transfer requires security assessment or standard contracts; govt approval for large-scale exports | cac.gov.cn |

> ⚠ These laws evolve quickly. Verify current transfer mechanism requirements at signing and re-check annually.

---

## 6. Compliance certifications

Anthropic's current certification posture (as of 2026-07; verify at [Trust Portal](https://trust.anthropic.com/)):

| Certification | Status | Notes |
|---|---|---|
| HIPAA-ready configuration (BAA available) | Held | See §4. Per-feature scope. |
| ISO 27001:2022 | Held | Information Security Management. |
| ISO/IEC 42001:2023 | Held | AI Management Systems — AI-specific certification, distinct from generic InfoSec. Important for procurement teams that need an AI-governance attestation alongside SOC 2. |
| SOC 2 Type I & Type II | Held | Annual refresh. Request current report from Trust Portal before audit. |

**Audit evidence to retain:** Trust Portal report PDFs at the version current at procurement; refresh annually; map each cert to which of your internal controls it underwrites (don't double-document what the cert already covers).

---

## 7. EU AI Act mapping + upstream model-safety evidence

EU AI Act sorts AI systems into 4 risk classes. Claude (the model) is a general-purpose AI (GPAI). **Your application** is what gets classified — Anthropic carries GPAI-provider obligations, you carry deployer / provider obligations for the application.

| Risk class | Examples | Your obligations | What Claude features help |
|---|---|---|---|
| Prohibited | Social scoring, real-time biometric ID in public | n/a — don't build | n/a |
| High-risk | Hiring, credit, education access, critical infra, law enforcement | Risk mgmt system, data governance, technical docs, transparency, human oversight, accuracy/robustness, post-market monitoring | Citations, audit logging, eval suite, human-in-the-loop checkpoints, model version pinning |
| Limited-risk | Chatbots, deepfakes, emotion-recognition | Transparency: tell users they're interacting with AI | Standard system prompt disclosure |
| Minimal-risk | Most internal copilots, code assist, batch enrichment | Voluntary codes of conduct | n/a |

**Your responsibility split:**
- *Provider* obligations (registration, conformity assessment, post-market monitoring) attach if you build the high-risk system
- *Deployer* obligations (human oversight, data input quality, monitoring) attach if you deploy a high-risk system
- *GPAI* obligations (technical documentation of foundation model) sit with Anthropic — you can request the GPAI documentation package for your conformity assessment

**GPAI Code of Practice:** Anthropic is a signatory to the EU AI Act GPAI Code of Practice (verify current status at [ai-act.eu](https://digital-strategy.ec.europa.eu/en/policies/ai-act)). For deployers building high-risk applications: the GPAI Code imposes upstream transparency and safety obligations on Anthropic as model provider; your conformity assessment can reference Anthropic's Code of Practice commitments as evidence of GPAI-layer compliance. Request the current GPAI documentation package from Anthropic when preparing a conformity assessment file.

**Frontier Compliance Framework (FCF) — the named artifact to cite.** Anthropic states that for models falling under applicable regulatory regimes it has formalized its obligations in a **Frontier Compliance Framework**, which documents its technical and organizational protocols for systemic-risk assessment and mitigation. The FCF is explicitly named as Anthropic's compliance framework for **California's Transparency in Frontier AI Act (TFAIA)** and the **EU AI Act GPAI Code of Practice**. Source: Claude Opus 5 System Card §1.3 ([anthropic.com/claude-opus-5-system-card](https://www.anthropic.com/claude-opus-5-system-card), 2026-07-24). Two practical uses: cite the FCF alongside the RSP and the per-model system card as GPAI-layer evidence in your conformity file, and ask for it by name in a vendor questionnaire rather than accepting a generic "we have a responsible AI program."

**EEA contracting entity.** The same section states that **Anthropic Ireland, Limited is the provider of Anthropic's general-purpose AI models in the European Economic Area**. Name it in EU legal review and check it matches the entity on your executed agreement — a mismatch between the regulatory provider and your counterparty is the kind of thing that surfaces late and expensively.

**Responsible Scaling Policy (RSP) and Model Card:** Anthropic publishes a Responsible Scaling Policy and per-model model cards covering safety evaluations, capability thresholds, and deployment commitments. For high-risk application assessments (EU AI Act Annex III, NIST AI RMF Map), these documents are primary evidence of upstream risk management. Source: [anthropic.com/responsible-scaling-policy](https://www.anthropic.com/responsible-scaling-policy); model cards at [anthropic.com/research/model-specification](https://www.anthropic.com/model-card) — verify current URLs at signing. System cards are indexed at [anthropic.com/system-cards](https://www.anthropic.com/system-cards).

**What the RSP determination actually says for the model you're deploying** — the answer a risk committee asks for by name, and the reason to read the system card rather than the launch post. For **Opus 5** (system card §2.1.3 and the Executive Summary; the alignment-risk row is §2.4.2 — 2026-07-24):

| RSP question | Determination for Opus 5 |
|---|---|
| Chem/bio, non-novel (**CB-1**) | **Conservatively treated as having the capability.** Anthropic applies **the same ASL-3 protections as Opus 4.8**: real-time classifier guards, access controls for guard exemptions, bug bounty + threat intelligence, rapid-response jailbreak patching, and security controls against model-weight theft. |
| Chem/bio, novel (**CB-2**) | **Threshold not crossed.** |
| Autonomy TM1 — misaligned AI in high-stakes settings | **Applicable**, as it was to prior models; assessed risk **not raised**. |
| Autonomy TM2 — automated AI R&D | **Not applicable.** No sustained 2× AI-attributable acceleration; not close to substituting for senior research staff. |
| Overall alignment risk | Assessed **very low — but, per §2.4.2, higher than for models released before Claude Mythos Preview.** Carry the second clause; a risk committee reads a rising baseline differently from a flat one. |

Two things to carry from that table. First, **"ASL-3 protections apply" is the citable fact** — it names a defined protection tier rather than a marketing assurance, and it is unchanged from Opus 4.8, so a model upgrade did not move your upstream control story. Second, **a determination is per-model and re-made each release**; pin the model version in any assessment that leans on it, and re-read the card when you re-tier (see [`model-deprecation-runbook.md`](model-deprecation-runbook.md)). *Failure mode if skipped:* your conformity file cites an RSP posture established for a model you no longer run.

---

## 8. NIST AI RMF mapping (Govern / Map / Measure / Manage)

| NIST function | Claude artifact in this repo | Your local responsibility |
|---|---|---|
| **Govern** | [`adoption-playbook.md`](adoption-playbook.md) Week 0 — sponsor, policies, RACI, risk register | Maintain the register. Quarterly review. |
| **Map** | [`feature-decision-matrix.html`](feature-decision-matrix.html), [`reference-architectures.html`](reference-architectures.html) | Document context, intended use, users, data flow per use case. |
| **Measure** | Eval suite ([`eval-starter-pack.md`](eval-starter-pack.md)), audit trail (§9), cost dashboards (§15) | Pre-deploy eval, ongoing accuracy + cost monitoring, red team |
| **Manage** | Kill switch, model rollback runbook, incident process | Test the rollback. Run incident drills. |

> **Framework-version note.** This maps to NIST AI RMF 1.0's four functions. Subcategory-level IDs cited elsewhere in this repo (e.g. Govern 1.5, Manage 1.3 in [`anti-use-cases.md`](anti-use-cases.md)) are pinned to RMF 1.0 — verify against the current published framework before binding or legal use.

---

## 9. Audit trail — what to log

Per request, capture:
- Request ID
- User ID (authenticated identity, not just IP)
- Model + model version (e.g., `claude-sonnet-5`)
- Full prompt (system + messages + tool defs + retrieved context)
- Full response (including thinking blocks if extended thinking enabled)
- Tool calls + tool results
- Latency (p50 / p95 / p99 across the loop, not just terminal call)
- Token counts (input / cache read / cache write / output)
- Cost (computed)
- Refusal / safety filter triggered (boolean + reason)
- Citation metadata (source doc IDs)
- Eval result if request was an eval

**Retention default:** 90 days hot, 1–7 years cold based on workload class. Healthcare, finance, regulated public sector trend toward 7+ years.

**PII handling:** redact in storage if not required for audit purpose. Log the redaction event, not the redacted content.

**Where this matters:** EU AI Act high-risk systems must produce an automatic event log; NIST AI RMF Manage requires monitoring; SOC 2 audit requires consistency between logged behavior and stated policy.

**For Claude Code (CLI) workloads:** the `audit-log-append` and `pii-scrub-prompt` hooks in [`hooks-starter-pack.md`](hooks-starter-pack.md) are how this control lands at the engineer's machine. Local-file mode is pilot-only — production audit needs append-only storage (S3 with object-lock, write-only logging endpoint) so engineers can't edit their own audit trail.

---

## 10. Prompt + Skill versioning + rollback

Prompts and Skills are configuration of the AI system. Treat with the same rigor as a database migration.

| Practice | Default | Why |
|---|---|---|
| Source-controlled | Mandatory | Without git history, you cannot prove what was deployed when. |
| Tagged with eval pass rate | Mandatory | Lets you reject regressions before they ship. |
| Versioned identifier in API request | Recommended | Captured in audit log → answers "what prompt produced this output?" |
| Last-known-good rollback path | Mandatory | Rollback from a regression must take minutes, not hours. |
| Change review required | Mandatory | Same gate as a schema change. |
| Eval-gated CI | Mandatory | No prompt change merges without eval pass. |

**Model version handling:** Pin to a specific model version (e.g., `claude-sonnet-5`) in production. When Anthropic releases a new revision, the model bump is its own change with its own eval gate. Never use floating "latest" aliases in production.

---

## 11. Retention + deletion

**Anthropic-side retention defaults (commercial API, no ZDR).** Source: [How long does Anthropic store organization data](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) — last updated by Anthropic 2026-03-16; verify current.

| Class of data | Default retention | Notes |
|---|---|---|
| **Inputs and outputs (standard)** | **30 days** at rest, then auto-deleted | Backend deletion. Resets on new request. |
| **Inputs and outputs (AUP-flagged)** | Up to **2 years** | Triggered by Trust & Safety classifier hit. |
| **Trust & Safety classifier scores** | Up to **7 years** | Retained even under ZDR (see §3). |
| **Feedback data** (thumbs up/down, bug reports) | **5 years** | Tied to the feedback submission. |
| **Files API content** | Until user deletes | Lives longer than 30 days because retention is user-controlled. |
| **Memory tool blobs** | Per Anthropic memory tool docs | Client-side memory storage; you control retention via memory operations. |
| **Console / Workbench saved chats** | Until user deletes (within 30 days of deletion request) | Not BAA-covered. |

**Override paths:** Zero Data Retention agreement (§3) eliminates the 30-day storage for eligible API surfaces. AUP / legal compliance overrides ZDR for misuse classifier data. Custom retention controls are available on Enterprise plans — see Anthropic's [custom retention article](https://privacy.claude.com/en/articles/10440198-configure-custom-data-retention-controls-for-enterprise-plans).

**Where Claude-touched data lives — your-side inventory:**

| Surface | Retained where | Default retention | Deletion path |
|---|---|---|---|
| API requests (no ZDR) | Anthropic logs | 30 days, then auto-delete | Auto. ZDR removes the 30-day window. |
| API requests (with ZDR) | Not stored at rest | n/a (T&S classifier scores retained — see above) | n/a |
| Files API | Anthropic Files store | Until user deletes | Files API delete call |
| Memory tool blobs | Per memory tool config | Until user deletes | Memory tool delete operation |
| Batch jobs | Anthropic batch store | Per current policy — verify | Per policy + key rotation |
| Your audit logs | Your storage | Per your retention policy | Your deletion process |

**GDPR right to erasure:** for EU subjects, the deletion path must reach all surfaces above + your audit logs (with documented exceptions for legal-hold + AUP-flagged data + the 7-year T&S classifier scores). Run a "delete drill" quarterly — pick a synthetic user ID, prove it's gone everywhere it can be removed; document where it can't.

---

## 12. Vendor concentration risk + multi-model abstraction

The "what if Anthropic disappears?" question. Real answer:
- Disappearing is unlikely; **service degradation** (price changes, outage, model deprecation) is the realistic risk
- Pre-building a 3-model fallback you never test is worse than no fallback — it gives false confidence and rots
- Build the abstraction at the **call site**, not the model — your business logic should depend on a small, stable interface (`generate(messages, tools)`), not on Claude SDK shape
- Validate the abstraction by running a **periodic shadow test** with a second model (OpenAI / open-source) on a small subset of traffic, comparing eval pass rate — this is the real signal that the abstraction works

| Mitigation tier | Effort | When justified |
|---|---|---|
| Stable internal SDK shape | Low — write once | Always |
| Procurement diversity (Bedrock or Vertex available alongside direct) | Medium | Regulated industries, hyperscaler commits |
| Periodic shadow eval with alternate model | Medium-high | High-stakes workloads, board-level concentration concern |
| Hot multi-model failover | Very high — accuracy + cost ladder differs per model | Rarely justified — usually theater |

**Anti-pattern:** building a "model-agnostic" wrapper that strips features (no caching, no tool use, no thinking) so it works across vendors. Net effect: you're paying full price for naive use. See [`cost-calculator.html`](cost-calculator.html) for the cost of going naive.

---

## 13. IP, training data, and output ownership

**Training data on Claude itself:** Anthropic's training data composition is publicly disclosed at a high level — review their model card / GPAI documentation when scoping IP-sensitive workloads.

**Outputs:** Per current Anthropic terms (verify version), customer owns outputs. But:
- Outputs may overlap with public training material — same as any LLM
- Outputs are not patentable / copyrightable as-is in most jurisdictions
- For commissioned content, validate against your existing IP policy

**Your input data:** stays yours. No-train (§2) and ZDR (§3) are the operative protections; storage retention is governed by §11.

**Licensed content as input:** if you upload third-party copyrighted content via Files API or in prompts, your existing license must cover the copy that goes to Anthropic for processing. Review per workload.

---

## 14. Prompt injection + content safety

Claude has built-in safety and refusal behavior, but **prompt injection** is your problem to solve at the application layer. Patterns:

| Pattern | Purpose |
|---|---|
| Separate trusted vs untrusted content in the prompt structure | Clear boundary the model can defend |
| Treat tool results as untrusted | An MCP-returned blob could carry an injection — see [`mcp-starter-pack.md`](mcp-starter-pack.md) for read-only-by-design server templates with redaction at the server layer |
| Sandboxed tool execution | If the agent can run code, sandbox the runtime |
| Output validation | Schema-check structured outputs; reject malformed |
| Content filtering on outputs | Reject PII / unsafe content before exposure |
| Red team eval set | Adversarial inputs in CI |

**Computer use 2.0 specific:** the model sees and acts on a live UI — a malicious page can attempt injection via on-screen text. Run computer use only against trusted targets, or in an isolated environment with no access to sensitive credentials.

**What Anthropic now supplies on its side (2026-07).** Two vendor layers ship across the agentic products: **prompt-injection probes** that inspect tool results before the model acts on them, and **connector "auto mode"** (products using the Chrome connectors, including Cowork), which adds **a classifier that blocks dangerous tool calls** — data in, actions out, so an attack must defeat both. Claude Cowork never runs without the probes.

**The measured robustness numbers, their test conditions, and the like-for-like comparison live in one place — [`agentic-threat-model.md`](agentic-threat-model.md)** (per-surface table, both models, safeguard on and off). Do not lift a rate from anywhere else; the tempting figure ("31.5% → 0%") compares a safeguarded model against an unsafeguarded one and is not a claim the data supports. Two things belong here rather than there:

- ⚠ **Name collision.** Connector "auto mode" is a *safeguard that blocks* tool calls. **Claude Code's permission "auto mode"** *relaxes* approval prompts (see [`claude-security-layers.md`](claude-security-layers.md) §5). Opposite kinds of control, same two words — say "connector auto mode" when you mean the safeguard.
- **This is Anthropic's control, not yours.** The application-layer patterns in the table above remain the deployer's responsibility regardless of what the vendor layers catch. Before claiming connector auto mode as a control in an audit response, confirm it is actually enabled on your surface — the card does not state whether it is on by default.

---

## 15. Cost as a governance constraint

Most readers come at cost via [`cost-calculator.html`](cost-calculator.html) — model the spend, get a number, move on. That treats cost as a *curiosity* rather than a *constraint*. In production, cost behaves like any other governance gate: it has a threshold, a kill-switch, and an early-warning signal. If those three aren't defined before pilot launch, "cost surprise" stays on the risk register as a named adoption playbook failure mode (see [`adoption-playbook.md`](adoption-playbook.md)).

This section names the gates. Run [`cost-calculator.html`](cost-calculator.html) to find your numbers; record the four thresholds below in your Week 0 pilot charter.

### 15.1 Four numeric gates to define before launch

| Gate | What it caps | How to set | What triggers when breached |
|---|---|---|---|
| **$/task ceiling** | Per-request cost at production token mix + cache hit rate. | Take the cost-calculator output for your steady-state assumptions. Set ceiling at 1.5× — leaves headroom for prompt growth, fails loud if real volume diverges from model. | Hard-stop in the application; alert the use-case owner. |
| **$/day cap** | Total daily spend across the workload. | (Expected daily volume × $/task ceiling). Round up to a number you can defend in a Slack message at 2am. | Auto-throttle at 80% of cap; auto-disable at 100%. Wire `log-cost` hook (see [`hooks-starter-pack.md`](hooks-starter-pack.md)) to billing alerts. |
| **Cache hit-rate floor** | Minimum sustained cache hit rate across the workload. | Production cache reuse should be ≥ 60% on stable workloads (RAG, agentic, embedded copilot). If hit rate drops below floor, prompts have probably drifted. | Alert; bisect last week's prompt changes; if a Skill or system prompt rotated, that's the cause. |
| **Batch eligibility floor** | % of eligible workload running through Batch API instead of real-time. | Any non-interactive task should target ≥ 80% batch eligibility. If the workload could run async but is using real-time, you're paying 2× without justification. | Quarterly review; re-platform stale real-time loops to batch. |

These gates are not soft. The point of a governance constraint is that breaching it is an *event* — logged, alerted, owned — not a budget overrun discovered three months later in a finance review.

### 15.2 Why cost is a governance question, not a finance question

Three reasons it lives here, not in the calculator alone:

1. **Bound to compliance posture.** Cost spikes correlate with prompt-injection attempts (a malicious input can inflate output tokens 100×), runaway agent loops (agentic patterns can recurse on tool errors), and cache invalidation incidents. Treating cost as a security signal — not just a budget line — catches these earlier.
2. **Bound to vendor concentration.** A 10× cost spike on a single procurement path (direct API) without an alternative path (Bedrock / Vertex / open-source fallback) is a vendor-concentration *and* a budget incident. See [`§12 Vendor concentration risk`](#12-vendor-concentration-risk--multi-model-abstraction).
3. **Bound to audit trail.** A breach of the $/day cap is an audit event. Log: which use case, which model, which prompt, what triggered the throttle. Wire to the same audit pipeline as no-train + BAA evidence (see [`§9 Audit trail`](#9-audit-trail--what-to-log)).

### 15.3 Anti-pattern — "we'll watch the bill monthly"

Monthly billing review is not a governance gate. Cloud cost discipline learned this 10 years ago: by the time the invoice arrives, the bad week has already happened, the runaway loop has already burned the budget, and the post-mortem points at a hook that should have existed. Same lesson, same fix:

- Daily cap, not monthly review.
- Hook-enforced, not invoice-discovered.
- Owner-on-call, not "the AI committee."

If your pilot doesn't have a daily $ cap with auto-throttle wired before Week 1, [`anti-use-cases.md`](anti-use-cases.md) Wrong-economics row "Pilot with no defined volume cap or kill-switch" applies — go fix that before continuing.

### 15.4 What good looks like

A well-governed Claude workload has, on Week 1 of pilot:

- Four gate numbers in the pilot charter ($/task, $/day, cache floor, batch floor)
- `log-cost` hook (or equivalent) wired to billing alerts at 50% / 80% / 100% of $/day cap
- Auto-throttle at 80%, auto-disable at 100%
- One named owner who gets the alert
- Quarterly review where the four gate numbers get re-set against actual production data — not the launch estimate

Workloads without those five elements aren't ungoverned because someone forgot — they're ungoverned because cost wasn't classified as a governance question. This section reclassifies it.

---

## 16. Companion artifacts

- [`adoption-playbook.md`](adoption-playbook.md) — 90-day rollout
- [`feature-decision-matrix.html`](feature-decision-matrix.html) — per-pattern feature picks
- [`reference-architectures.html`](reference-architectures.html) — diagrams + stack notes
- [`cost-calculator.html`](cost-calculator.html) — cost modeling
- [`build-vs-buy-worksheet.html`](build-vs-buy-worksheet.html) — Claude vs alternatives
- [`claude-code-adoption-guide.md`](claude-code-adoption-guide.md) — engineering team rollout
- [`hooks-starter-pack.md`](hooks-starter-pack.md) — operationalizes audit log + PII scrub + branch guard for Claude Code
- [`mcp-starter-pack.md`](mcp-starter-pack.md) — read-only MCP server templates; §1 data flow + §14 prompt injection apply (server returns are untrusted)
- [`eval-starter-pack.md`](eval-starter-pack.md) — adversarial + refusal calibration evals tie to NIST AI RMF *Measure*
- [`../docs/feature-inventory.md`](../docs/feature-inventory.md) — canonical feature + status list

---

`© gmanch94 · CC-BY-4.0 · As of 2026-08. Verify all status claims at anthropic.com + platform.claude.com.`
