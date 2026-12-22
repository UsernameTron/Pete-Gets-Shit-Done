---
assessment_date: 2026-12-22
crew_size: 20 active agents (17 GSD + 3 project-scoped); 8 archived
mode: diagnostic
status: full re-run (4 analysts) at HEAD 8951c89
supersedes: 2026-07-13 assessment
hygiene_verdict: PASS (2026-12-22 ecosystem audit)
---

# GSD Crew Assessment — 2026-12-22

> Diagnostic report only: findings with citations, no remediation plans. Produced by `/gsd:crew --assess` as the deep leg of `/gsd:confidence --deep`. Paths are relative to the repo root.

## COVERAGE

- **45 literal spawn sites** (`subagent_type` set to a `gsd-*` agent) across 20 files, reaching 14 of 17 agents.
- **4 more spawns name the agent in prose only** (no `subagent_type` literal): `get-shit-done/workflows/quality-sweep.md:84` (gsd-dependency-auditor), `get-shit-done/workflows/quality-sweep.md:102` (gsd-ecosystem-auditor), `get-shit-done/workflows/profile-user.md:160` (gsd-user-profiler), `get-shit-done/workflows/ship.md:140` (gsd-validator-hub).
- **No agent is entirely unreferenced.**

### Gaps (delegation with no dedicated agent type)

> Update 2026-12-22: G1 and G2 were fixed after this assessment. `discuss-phase.md` now spawns `gsd-advisor-researcher` and `discuss-phase-assumptions.md` spawns `gsd-research-orchestrator`. G3 to G7 remain.

| # | Location | Finding |
|---|----------|---------|
| G1 | `get-shit-done/workflows/discuss-phase.md:504` | Advisor research spawns `general-purpose` and tells it to read `gsd-advisor-researcher.md` (line 495), although that agent exists. gsd-advisor-researcher is never spawned as its own type. |
| G2 | `get-shit-done/workflows/discuss-phase-assumptions.md:295` | External research spawns `general-purpose`; the same file's line 10 says not to fall back to it. |
| G3 | `get-shit-done/workflows/manager.md:216`, `:251` | Background plan and execute `Task()` calls carry no `subagent_type`. |
| G4 | `get-shit-done/workflows/execute-plan.md:77` | Pattern B says "spawn subagent" with no type named (Pattern A at line 75 names gsd-executor). |
| G5 | `commands/gsd/crew.md:157` | `--assess` spawns 4 assessment subagents with no agent type. |
| G6 | `get-shit-done/workflows/ecosystem-map.md:107`, `commands/gsd/ecosystem-map.md:31` | `--review` fallback is an unnamed "cold-context subagent". |
| G7 | `commands/gsd/portfolio.md:47` | "Use subagents or parallel reads", no type named. |

### Dangling references

| # | Location | Finding |
|---|----------|---------|
| D1 | `get-shit-done/workflows/profile-user.md:12` | References `$HOME/.claude/get-shit-done/agents/gsd-user-profiler.md`; that directory exists neither in the repo nor in the install (the file installs to `~/.claude/agents/`). |
| D2 | `agents/gsd-user-profiler.md:16` | Claims it is spawned "by write-profile"; `write-profile` is a gsd-tools subcommand (`get-shit-done/workflows/profile-user.md:272`), not a workflow or command. |
| D3 | `commands/gsd/finalize.md:129`, `:137` | Spawns `repo-doc-architect`, which is not in `agents/`. Guarded by an availability check; skips if unresolved. |

No `gsd-*` agent name in workflows or commands is missing from `agents/`.

## OVERLAPS

| Agent A | Agent B | Severity | Evidence |
|---|---|---|---|
| gsd-ecosystem-auditor | gsd-validator-hub (`target: ecosystem`) | medium | Both validate agent frontmatter, `tools` vs `disallowedTools` contradiction, and identical descriptions: `agents/gsd-ecosystem-auditor.md:69`, `:92`, `:120` vs `agents/gsd-validator-hub.md:212`, `:243`, `:263`. One-directional (about 4 of the auditor's 6 dimensions; analyst judgment, not a computed metric). Different target directories: `./agents/gsd-*.md` (`agents/gsd-ecosystem-auditor.md:33-45`) vs `.claude/agents/` (`agents/gsd-validator-hub.md:214`). |

Below threshold, noted: gsd-dependency-auditor / gsd-ecosystem-auditor share near-verbatim role text (`agents/gsd-dependency-auditor.md:27-29`, `agents/gsd-ecosystem-auditor.md:27-29`) over disjoint domains; gsd-research-orchestrator / gsd-ui-researcher share tools and role shape, different artifacts; gsd-ui-checker / gsd-ui-auditor apply the same six criteria to spec vs implemented code.

`<role>` convention deviations: `agents/gsd-validator-hub.md` has no `<role>` block; `agents/gsd-research-orchestrator.md:37-50` describes phase mode only (project mode at `:604`).

### Identical tool lists

- **Read, Write, Edit, Bash, Glob, Grep (6):** gsd-codebase-mapper, gsd-executor, gsd-research-synthesizer, gsd-roadmapper, gsd-ui-auditor, gsd-verifier
- **Read, Bash, Glob, Grep (4):** gsd-assumptions-analyzer, gsd-ui-checker, gsd-user-profiler, gsd-validator-hub
- **Research set with WebSearch/WebFetch/context7/firecrawl/exa (2):** gsd-research-orchestrator, gsd-ui-researcher

## QUALITY SCORES

Benchmark: `gsd-verifier`. Scores come from a heading/tag scan plus keyword greps for failure-handling and prohibition language, not a full read of every line.

| Agent | Score | Lines | Key deficiency |
|---|---|---|---|
| gsd-verifier | 10 | 1394 | None |
| gsd-planner | 9 | 1423 | Dedicated error-handling section absent |
| gsd-executor | 9 | 562 | Dedicated error-handling section absent; failure paths live in `<deviation_rules>` (`agents/gsd-executor.md:164`) |
| gsd-ui-researcher | 9 | 428 | None |
| gsd-ui-auditor | 9 | 509 | None |
| gsd-research-synthesizer | 9 | 317 | None |
| gsd-debugger | 8 | 1425 | Error-handling section absent |
| gsd-research-orchestrator | 8 | 1227 | Error-handling section absent; only "Research Blocked" returns (`agents/gsd-research-orchestrator.md:555`, `:1037`) |
| gsd-roadmapper | 8 | 723 | Error-handling section absent; only "Roadmap Blocked" return (`agents/gsd-roadmapper.md:639`) |
| gsd-ui-checker | 8 | 332 | `<scope_guard>` and `<completion_criteria>` absent |
| gsd-dependency-auditor | 8 | 386 | Success-criteria section absent (only `<completion_criteria>`, `agents/gsd-dependency-auditor.md:375`) |
| gsd-ecosystem-auditor | 8 | 381 | Success-criteria section absent (only `<completion_criteria>`, `agents/gsd-ecosystem-auditor.md:370`) |
| gsd-codebase-mapper | 7 | 812 | No error-handling section for the agent itself; one stop-on-failure line (`agents/gsd-codebase-mapper.md:68`) |
| gsd-advisor-researcher | 5 | 109 | Error handling, success criteria and scope guard absent |
| gsd-assumptions-analyzer | 5 | 110 | Error handling, success criteria and scope guard absent |
| gsd-validator-hub | 5 | 322 | Success criteria, error handling and anti-patterns sections absent; only per-mode "Constraints" (`agents/gsd-validator-hub.md:184`, `:317`) |
| gsd-user-profiler | 4 | 176 | Anti-patterns and success criteria absent; error handling limited to the insufficient-data fallback (`agents/gsd-user-profiler.md:161`) |

## BOTTLENECKS

Spawn targets in `get-shit-done/workflows/*.md` (literal `subagent_type`): gsd-verifier 8, gsd-research-orchestrator 8, gsd-planner 6, gsd-codebase-mapper 5, gsd-executor 4, gsd-roadmapper 3, gsd-research-synthesizer 2, 1 each for debugger, assumptions-analyzer, ui-researcher, ui-checker, ui-auditor.

- **gsd-executor stalls (v3.0, Phase 61):** stalled twice at turn boundaries; orchestrator finished inline. `.planning/RETROSPECTIVE.md:17`
- **gsd-executor stalls (v2.8, Phase 57):** first attempts on 57-01 and 57-02 distracted by out-of-scope failures; orchestrator completed both inline. `.planning/milestones/v2.8-phases/57-backfill-and-ci-integration/57-01-SUMMARY.md:137`
- **gsd-executor interrupted by Stop hooks (v2.8, Phase 56):** re-spawned twice; attributed to hook policy. `.planning/milestones/v2.8-phases/56-doc-drift-detector/56-02-SUMMARY.md:127-134`
- **Reports lost to worktree cleanup:** gsd-verifier report (v3.0, `.planning/RETROSPECTIVE.md:19`); SUMMARY files (v1.1, `.planning/RETROSPECTIVE.md:210`). Reproduced in this sweep: both quality-sweep auditors wrote their reports inside agent worktrees and the orchestrator copied them out.
- **gsd-tools state rewrites (v3.0):** stamped stale v2.9 frontmatter into STATE.md four times. `.planning/RETROSPECTIVE.md:18`
- **execute-phase does not update REQUIREMENTS.md:** recorded in v1.1, v2.1, v2.6, v2.8. `.planning/RETROSPECTIVE.md:54`, `:92`, `:169`, `:209`
- **Revision cycles:** one recorded replan (Phase 57 via `--reviews`). `.planning/RETROSPECTIVE.md:45`
- **Planner/plan-check loop counts, per-agent duration, token cost, failure rate:** no data.

Data limits: `.planning/phases/` is empty (v3.1 has no executed phases); history comes from archived SUMMARY files and `.planning/RETROSPECTIVE.md`, keyword-searched rather than read in full. Spawn counts are static references, not runtime telemetry.

---

Assessment complete. Run `/gsd:plan-phase` on a specific finding if you want to act on it.
