=== GSD ECOSYSTEM AUDIT REPORT ===
Generated: 2026-12-22T20:09:38Z
Scope: 17 agents in /Users/cpconnor/Pete-Gets-Shit-Done/.claude/worktrees/agent-a14759c49e951fcd2/agents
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
Informational: 8 agents differ from their installed copy on raw bytes (gsd-debugger, gsd-ecosystem-auditor, gsd-executor, gsd-planner, gsd-research-synthesizer, gsd-roadmapper, gsd-ui-researcher, gsd-validator-hub). All 8 are identical after installer path normalization ($HOME/.claude/ to ~/.claude/), so they are not drift.

--- TOOL STATUS ---
Frontmatter parse: no YAML library available in this worktree (PyYAML and js-yaml not installed). Frontmatter was validated by line-based extraction. Every file has opening and closing --- delimiters, required keys present, and no unquoted-value hazards (colon-space or inline comment) were found.
Scope: agents/_archived/ excluded (subdirectory, not a top-level gsd-*.md file). Installed roster checked against ~/.claude/agents/ (present). Non-GSD installed agents excluded by scope rule.

--- RECOMMENDATIONS ---
1. No action required. Re-audit after any agent change, plugin release, or install.

=== END REPORT ===

## DETAILED FINDINGS

Model distribution (17 agents): sonnet 8, haiku 6, opus 3.
- opus: gsd-debugger, gsd-planner, gsd-verifier
- sonnet: gsd-advisor-researcher, gsd-codebase-mapper, gsd-executor, gsd-research-orchestrator, gsd-research-synthesizer, gsd-roadmapper, gsd-ui-auditor, gsd-ui-researcher
- haiku: gsd-assumptions-analyzer, gsd-dependency-auditor, gsd-ecosystem-auditor, gsd-ui-checker, gsd-user-profiler, gsd-validator-hub

Write-capable (tools include Write or Edit): 12 agents. All 12 declare <scope_guard>, <completion_criteria>, and <anti_patterns> with matching open/close tags. All 12 carry permissionMode, isolation, and maxTurns.

Read-only (no Write or Edit in tools): 5 agents (gsd-advisor-researcher, gsd-assumptions-analyzer, gsd-ui-checker, gsd-user-profiler, gsd-validator-hub). All 5 set disallowedTools: Write, Edit.

Descriptions: lengths 123 to 361 characters (max gsd-ecosystem-auditor at 361). All contain a dispatch phrase ("Spawned by"). No duplicates.

Size extremes by line count: largest gsd-debugger (1425), smallest gsd-advisor-researcher (109).

Install state: 17 of 17 repo agents present in install, no orphans.
