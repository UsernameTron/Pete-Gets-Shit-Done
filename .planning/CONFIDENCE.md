---
verdict: FIX-FIRST
score: n/a
generated: 2026-12-22
---
# Confidence Report

Sixth sweep of 2026-12-22 (`--deep`), on `chore/confidence-sweep-2026-12-22e` (main is `8951c89`). The seven findings from the earlier sweeps are fixed on this branch. Every core leg passes. The verdict is FIX-FIRST by rule, because two diagnostic warnings from the `--deep` crew assessment remain and were accepted rather than fixed. v3.1 CONDUCTOR has no executed phases, so there are no 4D phase scores.

What was re-run on the final tree: planning health, UAT audit, the full test suite with coverage, the three coverage gates, `check-doc-drift`, `validate-doc-links`, `npm audit`, repo cleanliness, and the ecosystem map (regenerated). What carries forward from the first `--deep` sweep today: the dependency audit report, the agent ecosystem audit and the crew quality scores. `agents/` and `package.json` are byte-identical to that sweep.

| Leg | Surface | Result | Detail |
|-----|---------|--------|--------|
| 1 | Planning health | PASS | `validate health`: healthy, 0 errors, 0 warnings |
| 2 | Quality audits | WARN | 0 blocking / 2 warnings, both from crew `--assess` and both accepted. Core legs: deps PASS (`npm audit` 0), agents PASS, UAT 0 outstanding |
| 3 | Build/test/lint | PASS | `build-verification: PASS`. Tests 3,177/3,177 across 623 suites; coverage 95.86% lines; `coverage:check` passes all three thresholds; `check-doc-drift` 36/36; `validate-doc-links` with the CI exclusions: 401 links valid. Lint and type-check SKIPPED (none defined) |
| 4 | Codebase map | PASS | ARCHITECTURE.md and CONCERNS.md updated for the fixes; the other docs were refreshed earlier today |
| 5 | Docs | PASS | drift fixed: 3 files (test and suite counts in README.md, docs/DEVOPS-HANDOFF.md, .planning/PROJECT.md). CHANGELOG carries every fix |
| 6 | Repo cleanliness | PASS | 0 untracked, 0 gone branches, 0 files over 5MB, 0 orphans, 0 debug files |

## Fixed on this branch

1. **Installer reported success on a partial governance install.** Governance now installs before the failures check (`bin/lib/install-steps.js`).
2. **`harden-repo --fix` could weaken branch protection.** The payload starts from current settings and only tightens; an empty push-restriction list is kept (`get-shit-done/bin/lib/harden-repo.cjs`).
3. **Git guard hooks matched command text by substring.** The six guards call `gsd-tools git-guard <check>`, which reads the git subcommand (`get-shit-done/bin/lib/git-guard.cjs`). Six rounds of automated security review and one critic pass were applied on top.
4. **Install overwrote and uninstall deleted edited context guides.** Guides are tracked by content hash (`bin/lib/governance.js`).
5. **Stale-hook detection never fired.** It scans the directory hooks install to (`hooks/gsd-check-update.js`).
6. **Ecosystem map was five months stale.** Regenerated: 239 components (81 commands, 76 workflows, 35 agents, 33 skills, 10 hooks).
7. **`general-purpose` fallbacks in two discuss workflows.** Both spawn dedicated GSD agents.

## Quality sweep (deep)

### BLOCKING (0)

### WARNINGS (2, accepted)

| # | Source | Finding | Remediation |
|---|--------|---------|-------------|
| W1 | crew --assess | Five delegation sites still name no agent type: `get-shit-done/workflows/manager.md:216` and `:251`, `get-shit-done/workflows/execute-plan.md:77`, `commands/gsd/crew.md:157`, the `--review` fallback in `get-shit-done/workflows/ecosystem-map.md`, `commands/gsd/portfolio.md:47`. | `.planning/CREW-ASSESSMENT.md` gaps G3 to G7 |
| W2 | crew --assess | gsd-ecosystem-auditor and gsd-validator-hub (`target: ecosystem`) overlap on frontmatter and tool-contradiction checks. Four agents score 5 or below on structure: gsd-advisor-researcher, gsd-assumptions-analyzer, gsd-validator-hub, gsd-user-profiler. | `.planning/CREW-ASSESSMENT.md` |

### INFO

- Subagents in this environment run in isolated worktrees. The quality-sweep and map-codebase workflows assume a shared working directory, so the orchestrator copied every report into the checkout by hand.
- `get-shit-done/workflows/profile-user.md:12` points at an agent path that is not installed.
- `bin/lib/runtimes/codex.js:26` registers a SessionStart hook file that the Codex runtime never installs (P3 in CONCERNS.md).
- `harden-repo --fix` payload shapes are unit-tested only; they have not been run against the GitHub API.

### Skipped legs

- validate-phase: skipped, no executed phase found
- agent-status: unavailable, `/agent-status` is not installed as a session command

**Verdicts:** health healthy · uat 0 outstanding · deps PASS · agents PASS · validation skipped

## Ranked fixes (FIX-FIRST/BLOCKED only)

1. **Name agent types at the five remaining delegation sites** (W1). Low risk, text-only.
2. **Thin agent definitions and the auditor/validator-hub overlap** (W2). A design call, not a defect.

Neither blocks shipping the fixes above. Open P2 and P3 concerns that this sweep did not address are listed in `.planning/codebase/CONCERNS.md`, including the known limits of the git guard parser.
