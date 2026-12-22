=== GSD DEPENDENCY AUDIT REPORT ===
Generated: 2026-12-22T20:03:38Z
Scope: npm (package.json, package-lock.json lockfileVersion 3)
Project root: /Users/cpconnor/Pete-Gets-Shit-Done/.claude/worktrees/agent-a1ebcf1868d9767c9

--- SUMMARY ---
Overall verdict: FLAG
Security: PASS - 0 critical, 0 high, 0 moderate, 0 low
Staleness: PASS - 0 packages flagged
Licenses:  FLAG - 6 packages flagged (BlueOak-1.0.0, not on default allowlist)

--- SECURITY FINDINGS ---
(none)

--- STALENESS FINDINGS ---
(none)

--- LICENSE FINDINGS ---
glob@14.0.9 - License: BlueOak-1.0.0 - FLAG: license not on default permissive list; dev-only, not in published files list
minimatch@11.0.21 - License: BlueOak-1.0.0 - FLAG: license not on default permissive list; dev-only, not in published files list
lru-cache@11.6.6 - License: BlueOak-1.0.0 - FLAG: license not on default permissive list; dev-only, transitive
path-scurry@3.0.3 - License: BlueOak-1.0.0 - FLAG: license not on default permissive list; dev-only, transitive
minipass@7.1.3 - License: BlueOak-1.0.0 - FLAG: license not on default permissive list; dev-only, transitive
@isaacs/nonrecursive-glob-match@1.1.9 - License: BlueOak-1.0.0 - FLAG: license not on default permissive list; dev-only, transitive

--- TOOL STATUS ---
npm: 10.9.4 present. npm audit --json and npm outdated --json succeeded on first attempt, no retries needed.

--- RECOMMENDATIONS ---
1. Clear the license flags: create LICENSE-POLICY.md at project root with BlueOak-1.0.0 on the allowlist (dev-only scope), then re-run this audit. The six packages are all permissive, with no copyleft terms.
2. No security action required. npm audit reports 0 vulnerabilities across all severities against the current lockfile. Re-run after the next dependency change.
3. No staleness action required. Both direct dev dependencies (c8, esbuild) are at the latest registry version.

=== END REPORT ===

## DETAILED FINDINGS

Project structure
- Manifest type: npm. package.json declares only devDependencies: c8@^12.0.0 and esbuild@^0.28.1, plus the overrides block (glob ^14.0.6, minimatch ^11.0.8). No dependencies, peerDependencies, or optionalDependencies key. Production: 0 (dev-only project).
- package-lock.json is lockfileVersion 3. 82 unique name@version packages locked, excluding the root.
- No other supported manifests at the root or one level down. No node_modules directory present; audit ran against the lockfile.
- This report replaces the prior one in this directory. The prior report described c8@11.0.0 and glob@13.0.6, which predates the PR #109 overrides and the c8 bump to 12.0.0.

Security
- npm audit --json: exit 0. Metadata reports 0 info, 0 low, 0 moderate, 0 high, 0 critical, 0 total.
- Because the overrides in PR #109 resolve glob to 14.0.9 and minimatch to 11.0.21, the advisories listed in the prior report no longer appear in the live audit.

Version currency
- c8: locked 12.0.0 (ISC). Registry latest 12.0.0. Current.
- esbuild: locked 0.28.2 (MIT). Registry latest 0.28.2. Current.
- npm outdated --json returned an empty object. It checks direct dependencies only.
- glob (override ^14.0.6): locked 14.0.9. Registry latest is 15.0.9, one major ahead. Transitive and dev-only, so not flagged. The override pins the major; whether that pin is intentional is a decision for the maintainers.
- minimatch (override ^11.0.8): locked 11.0.21, equal to the registry latest.
- Registry publish dates: 28 locked name@version entries were published before 2024-12-22. All are transitive dev-only dependencies (for example which@2.0.2, isexe@2.0.0, yargs-parser@21.1.1). Not flagged. Package-level last-release dates were not checked for transitive entries.

Licenses
- Lockfile and registry license fields, 82 packages: MIT 60, ISC 13, BlueOak-1.0.0 6, BSD-3-Clause 3. Every package has a license value. No GPL, AGPL, LGPL, MPL, EPL, SSPL, BSL, or proprietary license appears in the tree.
- BlueOak-1.0.0 is a permissive license with no copyleft terms. It is not on the default allowlist in the audit rules, so it is flagged under the custom-license rule. Adding it to LICENSE-POLICY.md clears the flags.
- No LICENSE-POLICY.md or dependencies-policy.yml exists at the project root. Default rules apply.

Audit confidence
- Security: high. Structured JSON from a live npm advisory lookup on 2026-12-22.
- Staleness: high for direct dependencies (npm outdated plus registry view). Medium for transitive publish dates (version-level only).
- Licenses: high. License values taken from the registry for all 82 entries.
