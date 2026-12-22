=== GSD ECOSYSTEM AUDIT REPORT ===
Generated: 2026-12-22T20:03:27Z
Scope: 17 agents in /Users/cpconnor/Pete-Gets-Shit-Done/.claude/worktrees/agent-a0777a687acae5e95/agents
Installed: /Users/cpconnor/.claude/agents

--- SUMMARY ---
Overall verdict: PASS
Frontmatter:    PASS - 0 findings
Tool/Perms:     PASS - 0 findings
Hygiene:        PASS - 0 findings
Description:    PASS - 0 findings
Naming:         PASS - 0 findings
Install drift:  PASS - 0 findings

--- FRONTMATTER FINDINGS ---
(none)

--- TOOL/PERMISSION FINDINGS ---
(none)

--- HYGIENE FINDINGS ---
(none)

--- DESCRIPTION FINDINGS ---
(none)

--- NAMING FINDINGS ---
(none)

--- INSTALL DRIFT FINDINGS ---
(none)

--- TOOL STATUS ---
All six checks completed for all 17 agents.
Install drift: path-normalized diff (installer $HOME/.claude/ rewrite) returned 0 differing lines for all 17 agents.
Informational only: 8 agents differ from installed copy on raw bytes (gsd-debugger, gsd-ecosystem-auditor, gsd-executor, gsd-planner, gsd-research-synthesizer, gsd-roadmapper, gsd-ui-researcher, gsd-validator-hub). Path-form difference only, not drift.
Scope note: agents/_archived/ is outside the agents/gsd-*.md glob and was not audited.

--- RECOMMENDATIONS ---
1. No action required. Re-audit after any agent change, plugin release, or install.

=== END REPORT ===

## DETAILED FINDINGS

Model distribution (17 agents): sonnet 8, haiku 6, opus 3.
- opus: gsd-debugger, gsd-planner, gsd-verifier
- sonnet: gsd-advisor-researcher, gsd-codebase-mapper, gsd-executor, gsd-research-orchestrator, gsd-research-synthesizer, gsd-roadmapper, gsd-ui-auditor, gsd-ui-researcher
- haiku: gsd-assumptions-analyzer, gsd-dependency-auditor, gsd-ecosystem-auditor, gsd-ui-checker, gsd-user-profiler, gsd-validator-hub

Write-capable (tools include Write or Edit): 12 agents. All 12 declare <scope_guard>, <completion_criteria>, and <anti_patterns>. All 12 carry permissionMode, isolation, and maxTurns.

Read-only (no Write or Edit in tools): 5 agents (gsd-advisor-researcher, gsd-assumptions-analyzer, gsd-ui-checker, gsd-user-profiler, gsd-validator-hub). All 5 set disallowedTools: Write, Edit.

Size extremes by line count: largest gsd-debugger (1425), smallest gsd-advisor-researcher (109).

Install state: 17 of 17 repo agents present in install, no orphans.
