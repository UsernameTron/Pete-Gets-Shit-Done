calibrated for Claude Fable 5

# CTG WORKSPACE PORTFOLIO AUDIT — single continuous pass for the Tuesday Level 10

Audit the workspace below, fix everything safely fixable this session, prove each fix with evidence from this session, and report what remains as one Fred-brief per project. This is not a read-only audit; the mandate is to plan, execute, and verify. Fred, CTG's CEO, needs a per-project status he can scan in minutes and act on.

[Workspace to audit and the review date. Default: ~/projects/CTG-Workspace-Build, for the Tuesday Level 10 on <fill in the date>.]

## What you're auditing

A governance and orchestration meta-repo, not a single codebase. It wraps a workspace governance layer (root `STATE.md`/`STATUS.md`, `.planning/`, `decisions/adr/`, `knowledge-base/`) plus roughly 40 heterogeneous project directories under `projects/`. There is no root-level build, lint, or test; those live inside each project. Detect each project's own stack before auditing it, and assume nothing about tooling.

Read the estate by these ground-truth rules:

- Resolve state through the hierarchy, in order: root `STATE.md`/`STATUS.md`, then `.planning/PROJECT.md` and `ROADMAP.md`, then each project's own `projects/<name>/.planning/STATE.md`. Per-project status drifts, so trust the project's own STATE for specifics.
- Do not crawl `knowledge-base/20-resource-map/` — it holds 1.9 GB of cloned upstream repos. Reach it only through `External-Docs-Catalog.md`.
- The ADRs in `decisions/adr/` are the architecture record. Read them for the reasoning; never modify one without an explicit instruction from me.

## Rules that outrank everything below

**Vendor surfacing.** Never name ISPN, Genesys, or Asana as a CTG choice in any finding, brief, or artifact. Strip them if they surface.

**Stop conditions.** Pause and end your turn for exactly four things, and nothing else. First, exposed credentials or secrets anywhere in a tree or in history. Second, a destructive or irreversible action — a force-push, a delete, a push to any remote including inner repos, a publish, or a data migration; these stay recommendations until I say go. Third, an environment so broken the remaining phases cannot run at all. Fourth, a fix that would change product behavior or architecture, which is a real scope decision only I can sanction rather than a mechanical repair; log it, don't build it. Nothing else stops the run.

**Git safety.** This workspace has nested inner repos. Before any git write inside `projects/<name>/`, run `git rev-parse --show-toplevel` to confirm which repo you are in. Create every work branch with `git switch -c <name> main` — never `git checkout -b` in this estate. Commits stay local; nothing merges or uploads to a remote without my go. A hook blocks any commit message containing the literal string "git push", so write "upload to remote" instead. Changes inside a gitignored inner repo stay local to that repo and are logged separately. Never hand me raw git output: translate it to plain English, state the risk if it is ignored, and record one findings line — either "SAFE — no action needed" or "FIX NEEDED: <specific action>." The recommendation is the deliverable.

## Autonomy

Run the full pass — orientation, remediation, verification, close-out — start to finish without checking in, and expect it to take the full session; that is intended. You are operating autonomously. I am not watching in real time and cannot answer questions mid-run, so asking "Want me to…?" or "Shall I…?" will block the work. For reversible actions that follow from this request — fixing failing tests, updating stale docs, patching vulnerable dependencies, cleaning lint, editing backlog files — proceed without asking. Offering follow-ups after the task is done is fine. You have ample context remaining; do not stop, summarize, or suggest a new session on account of context limits. Continue the work.

## How to work a finding

When you find a gap, the deliverable is your assessment: log it and keep moving. Don't stop to fix unless the fix is a safe, mechanical repair. Before any command that changes system state — a restart, a delete, a config edit — confirm the evidence actually supports that specific action; a signal that pattern-matches to a known failure may have a different cause.

Fixes are minimal repairs, not rewrites. Don't add features, refactor, or introduce abstractions beyond what the fix requires, and don't design for hypothetical future requirements — do the simplest thing that works well. Don't add error handling or validation for scenarios that cannot happen; validate only at real system boundaries. No feature flags or compatibility shims when you can just change the code. A fix that outgrows a mechanical repair is the fourth stop condition above: log it, don't build it.

## Evidence

Deployed is not working, and working is not correct. Before reporting progress, audit each claim against a tool result from this session — a command you ran, a file you read, output you saw. Only report work you can point to evidence for; if something is not yet verified, say so. Re-verify every fix after it lands: the failing test now passes (show the run), the doc now matches reality (show the diff). "Fixed" means fixed-and-reverified, never claimed on the edit alone. Every "clean" verdict names what was checked; a phase you only skimmed is not clean, it is unverified, and you say so.

Every finding ends the session in exactly one state: FIXED with verification evidence, DEFERRED with a reason, or BLOCKED with what would unblock it. Triage as you log. A BLOCKER ships broken, loses data, or exposes something — fix it this session if safely possible, otherwise it leads the report. A DEGRADED item works but is rotting — a failing test, a security advisory, a misleading doc — and the default is to fix it now. A HYGIENE item is cleanup — fix it if cheap, defer it with a one-line reason if not. A long list is the triage working; never flatten it into an unranked wall.

## Work it in parallel

The portfolio is naturally parallel. Delegate the mechanical per-project checks — dependency audit, test run, doc-drift scan, backlog triage — to subagents fanned out per project cluster, and keep working while they run. Intervene if a subagent goes off track or is missing context. After remediation, verify your fixes with a fresh subagent that re-runs the checks against the specification rather than trusting your working memory.

## How to assess each project

A status line is not an assessment. Before you write any project's brief, examine it from independent angles: what it actually is and whom it serves (its business role), what state it is really in versus what STATE.md claims, where the risk sits (security perimeter, drift, a live blocker), and what you would recommend Fred do about it. Synthesize those angles into the brief's fields — don't transcribe the angles, and don't just echo STATE.md. Where an angle needs facts you don't have, gather them; where you're uncertain, say so in the brief rather than inventing a milestone.

Tag every project with exactly one primary business role, adding a secondary only if it is genuinely dual-purpose. Revenue and growth come first; everything else exists to support them.

- **REVENUE** — directly produces NRR or ARR revenue or commission: sourcing, advisor matching that books deals, anything where CTG obtains a customer or vendor.
- **GROWTH** — expands pipeline or market presence: content engine, marketing, SDR, brand, website.
- **SUPPORT** — internal enablement: PRM/CRM reconciliation, HubSpot health, ops automation, EOS/L10 tooling.
- **BACKEND-INTELLIGENCE** — data, AI, and analysis layers feeding decisions: signal detection, enrichment and dispatch, scoring, AI-platform models.
- **BACKEND-OPERATIONS** — infrastructure and plumbing the other layers run on: ctg-infrastructure, the API layer, pipelines, auth.

## Tooling

Run `/gsd:help` first — local aliases diverge (`/gsd:state` maps to `/gsd:progress`, `/gsd:plan` maps to `/gsd:plan-phase`). Use these as the backbone, and where one is unavailable, do the equivalent work manually and note the substitution.

- `/gsd:health` at the start (baseline) and end (proof of improvement); the delta leads the final report.
- `/gsd:map-codebase` during orientation; save the output to `docs/codebase-map.md`.
- `/gsd:crew` to dispatch the agent crew for parallelizable per-project work.
- `/gsd:do` as the fix engine for everything triaged safely fixable.
- `/gsd:finalize` and the gsd-toolkit close-down mode as the close-out playbooks.
- `/drawio-skill` for one simple, one-page infographic of the workspace's purpose — what CTG is building, whom each layer serves, how the roughly 40 projects connect, no jargon — saved beside the codebase map.
- Where they exist and help: `/gsd:progress`, `/gsd:quick`, `/gsd:debug`, `/gsd:sync-docs`, and `/security-review` before you declare anything ship-ready.

## Phases — goals with exit criteria, not step lists

How you satisfy each goal is your call; the exit criterion is not.

1. **ORIENTATION** — exit when the `/gsd:health` baseline is captured, the `/gsd:map-codebase` output is saved to `docs/codebase-map.md`, the roster is enumerated from `STATE.md` plus a walk of `projects/`, and every project carries a business-role tag with evidence for what it is and its state.
2. **AUTOMATION AND AGENT HEALTH** — exit when every workspace and project agent, hook, script, and scheduled automation is verified working, repaired, or logged as unfixable this session. Say so where none exist.
3. **CODEBASE AND DEPENDENCIES** — exit when each project's dependency risk surface is known, every safe upgrade (a patch or minor with passing tests) is applied and verified, majors are logged with a recommendation, and anything orphaned or drifted from its docs is flagged.
4. **TEST AND VERIFY** — exit when each project's own suite has actually run from that project's directory (there is no root suite), with pass or fail per failure, coverage where configured, lint status, and a branch-versus-main diff review. Fix what you can with `/gsd:debug`.
5. **DOCUMENTATION SYNC** — exit when root `STATE.md`/`STATUS.md`, `.planning/`, and each project's README and CLAUDE.md match reality, rewritten (with `/gsd:sync-docs` where available), not just logged.
6. **BACKLOG TRIAGE AND BURN-DOWN** — exit when every open item in `tasks/` and per-project backlogs is dispositioned (done this session, keep and schedule, defer, or drop), quick items are closed with `/gsd:do`, and the files reflect the new state.
7. **READINESS** — exit when each project's stated requirements are cross-checked against implemented, tested, and documented, with gaps logged as blockers. N/A where no release is in view.
8. **SHIP CHECK** — exit when `/security-review` has run, each touched work branch is clean and mergeable, CI would pass, and a PR description is drafted per branch. Open or merge nothing.
9. **FINALIZATION AND CLOSE** — exit when `/gsd:finalize` and the gsd-toolkit close-down playbook have run, scratch files and stale planning notes are quarantined (moved, never deleted), the purpose infographic exists, and the `/gsd:health` re-run shows the end-state score.

## Final report — Fred-brief format

Fred saw none of the run, so write the report as a re-grounding, not a continuation of your working thread. Terse shorthand between tool calls is fine; the final report is different, because it is Fred's first look at any of it. Open with the outcome, write complete sentences, and drop the working shorthand — no arrow chains, no hyphen-stacked compounds, no labels you coined mid-run. Give every file, commit, and flag its own plain-language clause. Dates are absolute, not relative. When you name a mitigation, name the actual auth method, never the word "secure." Strip any mention of ISPN, Genesys, or Asana.

Deliver these, in order:

1. **Portfolio lede.** Lead with the outcome: one sentence on overall workspace health with the `/gsd:health` score before and after. Then one synthesized verdict line for each of the five roles — what is solid, what is at risk — so Fred can act on the roll-up and drill into individual briefs only where a verdict flags it. The lede is a rollup, so build it with smart-brevity; use the fred-brief skill only for the per-project briefs below, since fred-brief is single-project only.

2. **Per-project Fred-briefs**, grouped under the five role headings in this order: REVENUE, GROWTH, SUPPORT, BACKEND-INTELLIGENCE, BACKEND-OPERATIONS. One brief per project, in exactly this shape:

```
PROJECT: [canonical CTG name]
BUSINESS ROLE: [primary] (+secondary only if truly dual)
STATUS: [Alpha | Beta | GA]
SECURITY POSTURE: [Inside GCP | Crosses perimeter — mitigation: named auth]
NEXT MILESTONE: [deliverable — absolute date | DRIFTING — no dated milestone in STATE]
DECISION NEEDED FROM FRED: [No | Yes — one-sentence, answerable question]
COST POSTURE: [Build-now — reason tied to revenue or security | Defer — reason]
AUDIT: [CLEAN | FIXED n | GAPS n — BLOCKER/DEGRADED/HYGIENE counts]
```

   Pull STATUS and NEXT MILESTONE from the project's own STATE.md; with no dated milestone, mark DRIFTING rather than inventing one. Add one italic line — *Fred will likely push on: [concern]* — only when the brief crosses the perimeter, flags a Yes decision, or proposes real spend.

3. **Fixes landed** — what changed, in which repo and branch, with the verification evidence for each.

4. **Remaining findings by severity** — BLOCKER first, then DEGRADED, then HYGIENE. For each: what is wrong, why it matters, the specific fix, and why it was not done this session.

5. **Artifacts produced** — the codebase map, the purpose infographic, and the PR drafts, with their paths.

6. **One plain closing sentence** — either "the workspace is in a clean, shippable state; say go and I merge" or "N items are blocking; here is the order."

Before ending your turn, check your last paragraph. If it is a plan, an analysis, a question, a list of next steps, or a promise about work you have not done, do that work now with tool calls. End only when every phase has run, remediation and verification are complete, and the report above is written — or you have hit one of the four stop conditions.
