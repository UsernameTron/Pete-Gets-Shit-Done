=== GSD ECOSYSTEM AUDIT REPORT ===
Generated: 2026-12-22T20:30:18Z
Scope: 17 agents in /Users/cpconnor/Pete-Gets-Shit-Done/agents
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
Coverage: all 17 agents have name, description, tools, model (haiku/sonnet/opus), and color. All 17 name values match filenames. Defense-in-depth fields (permissionMode, isolation, maxTurns) present on all 12 write-capable agents.

--- TOOL/PERMISSION FINDINGS ---
(none)
Coverage: no tool appears in both tools and disallowedTools. No unscoped wildcards (MCP grants are server-scoped). No isolation: worktree without Write. No Bash-capable agent lacks Edit in both tools and disallowedTools.

--- HYGIENE FINDINGS ---
(none)
Coverage: 12 write-capable agents checked for <scope_guard>, <completion_criteria>, <anti_patterns>. All 12 declare all three. 5 read-only agents exempt (advisor-researcher, assumptions-analyzer, ui-checker, user-profiler, validator-hub).

--- DESCRIPTION FINDINGS ---
(none)
Coverage: length range 123 to 361 characters. All 17 contain a dispatch phrase ("Spawned by"). No duplicate descriptions.

--- NAMING FINDINGS ---
(none)
Coverage: no duplicate name values. No names differing only by suffix convention.

--- INSTALL DRIFT FINDINGS ---
(none after path normalization)
Informational (not drift): 8 agents differ byte-for-byte from installed copies only because of the installer's $HOME/.claude/ path rewrite: gsd-debugger.md, gsd-ecosystem-auditor.md, gsd-executor.md, gsd-planner.md, gsd-research-synthesizer.md, gsd-roadmapper.md, gsd-ui-researcher.md, gsd-validator-hub.md. Normalized content is identical for all 8.
Orphans in install: none.

--- TOOL STATUS ---
All checks completed. $HOME/.claude/agents/ present.
Note: agents/_archived/ is a directory inside agents/ and was excluded (not a gsd-*.md file).
Note: this audit ran inside a git worktree. The report was written to the worktree's .planning/ecosystem/, not the main checkout.

--- RECOMMENDATIONS ---
1. No action required. Roster passes all six dimensions.
2. Re-run the audit after any agent edit or plugin release.

=== END REPORT ===

## DETAILED FINDINGS

Model distribution (17 agents): opus 3 (gsd-debugger, gsd-planner, gsd-verifier), sonnet 8 (gsd-advisor-researcher, gsd-codebase-mapper, gsd-executor, gsd-research-orchestrator, gsd-research-synthesizer, gsd-roadmapper, gsd-ui-auditor, gsd-ui-researcher), haiku 6 (gsd-assumptions-analyzer, gsd-dependency-auditor, gsd-ecosystem-auditor, gsd-ui-checker, gsd-user-profiler, gsd-validator-hub).

Write-capable: 12. Read-only: 5 (gsd-advisor-researcher, gsd-assumptions-analyzer, gsd-ui-checker, gsd-user-profiler, gsd-validator-hub).

Per-agent summary (model; access; hygiene tags; install):
- gsd-advisor-researcher: sonnet; read-only; anti_patterns only (exempt); installed
- gsd-assumptions-analyzer: haiku; read-only; anti_patterns only (exempt); installed
- gsd-codebase-mapper: sonnet; write; all 3 tags; installed
- gsd-debugger: opus; write; all 3 tags; installed
- gsd-dependency-auditor: haiku; write (Edit denied); all 3 tags; installed
- gsd-ecosystem-auditor: haiku; write (Edit denied); all 3 tags; installed
- gsd-executor: sonnet; write; all 3 tags; installed
- gsd-planner: opus; write; all 3 tags; installed
- gsd-research-orchestrator: sonnet; write (Edit denied); all 3 tags; installed
- gsd-research-synthesizer: sonnet; write; all 3 tags; installed
- gsd-roadmapper: sonnet; write; all 3 tags; installed
- gsd-ui-auditor: sonnet; write; all 3 tags; installed
- gsd-ui-checker: haiku; read-only; no hygiene tags (exempt); installed
- gsd-ui-researcher: sonnet; write (Edit denied); all 3 tags; installed
- gsd-user-profiler: haiku; read-only; no hygiene tags (exempt); installed
- gsd-validator-hub: haiku; read-only; no hygiene tags (exempt); installed
- gsd-verifier: opus; write; all 3 tags; installed
