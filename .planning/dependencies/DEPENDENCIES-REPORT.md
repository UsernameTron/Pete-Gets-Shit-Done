=== GSD DEPENDENCY AUDIT REPORT ===
Generated: 2026-12-22T16:38:54Z
Scope: npm (package.json, package-lock.json lockfileVersion 3)
Project root: /Users/cpconnor/Pete-Gets-Shit-Done/.claude/worktrees/agent-a84f978a97b98c5b3

--- SUMMARY ---
Overall verdict: FLAG
Security: FLAG - 0 critical, 0 high, 5 moderate, 0 low
Staleness: FLAG - 2 packages flagged
Licenses:  PASS - 0 packages flagged

--- SECURITY FINDINGS ---
MODERATE glob@13.0.6 → 13.0.7 (advisory 1 of 2 on glob; advisory 2 has no fix in 13.x)
  CVE: not provided by audit (GHSA-3g3m-2fjr-6pw4, CWE-400)
  Advisory: https://github.com/advisories/GHSA-3g3m-2fjr-6pw4
  Path: via c8@11.0.0 → test-exclude@8.0.0 → glob@13.0.6 (dev)
  Fix: npm update glob (lockfile-only, within test-exclude's ^13.0.6 range)

MODERATE glob@13.0.6 → 14.0.6 or later (GHSA-qxr8-q827-836c; 13.0.7 is still inside its range)
  CVE: not provided by audit (CWE-400, CWE-405, CWE-770)
  Advisory: https://github.com/advisories/GHSA-qxr8-q827-836c
  Path: via c8@11.0.0 → test-exclude@8.0.0 → glob@13.0.6 (dev)
  Fix: no fix within glob 13.x. Requires a package.json overrides entry for glob >=14.0.6, or a test-exclude release that leaves glob ^13.

MODERATE minimatch@10.2.3 → 11.0.8 or later (GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4)
  CVE: not provided by audit (CWE-405 and CWE-116)
  Advisory: https://github.com/advisories/GHSA-g3hv-75wg-m249
  Advisory: https://github.com/advisories/GHSA-c859-jr93-m5j4
  Path: via c8@11.0.0 → test-exclude@8.0.0 → minimatch@10.2.3 (dev)
  Fix: no fix within minimatch 10.x (10.2.6 is still in range). Requires a package.json overrides entry for minimatch >=11.0.8, or a test-exclude release that leaves minimatch ^10.

MODERATE semver@7.7.4 → 7.8.6 (GHSA-rfgr-cjwv-66j6)
  CVE: not provided by audit (CWE-400, CWE-770)
  Advisory: https://github.com/advisories/GHSA-rfgr-cjwv-66j6
  Path: via c8@11.0.0 → istanbul-lib-report@3.0.1 → make-dir@4.0.0 → semver@7.7.4 (dev)
  Fix: npm update semver (lockfile-only, within the existing ^7 range)

--- STALENESS FINDINGS ---
glob@13.0.6 → 13.0.7 (patch) - patch fixes GHSA-3g3m-2fjr-6pw4; the second glob advisory still applies at 13.0.7
  Last release: 2026-11-06 (13.0.7)
  Prod/Dev: dev

semver@7.7.4 → 7.8.6 (patch) - patch fixes GHSA-rfgr-cjwv-66j6
  Last release: 2026-11-02 (7.8.6)
  Prod/Dev: dev

--- LICENSE FINDINGS ---
(none)

--- TOOL STATUS ---
(all tools present: npm 10.9.4 audit and registry queries succeeded, no retries needed)

--- RECOMMENDATIONS ---
1. Lockfile-only in-range fixes: run `npm update semver` and `npm update glob`, then `npm audit`. This clears GHSA-rfgr-cjwv-66j6 and GHSA-3g3m-2fjr-6pw4. Lockfile changes need explicit approval under the global CLAUDE.md rules.
2. Clear the remaining minimatch and glob advisories (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4, GHSA-qxr8-q827-836c): add `overrides` to package.json pinning minimatch >=11.0.8 and glob >=14.0.6, then run `npm test` and `npm run test:coverage`, since test-exclude calls both packages directly. Alternative: wait for a test-exclude release that moves off minimatch 10 and glob 13.
3. Do not bump c8 to clear these. c8@12.0.0 (released 2026-07-14) still depends on test-exclude ^8.0.0, so it does not remove the vulnerable transitive packages.
4. Do not run `npm audit fix --force`. The tool's suggested fix for minimatch and c8 is c8@9.1.0, a semver-major downgrade.
5. No production exposure: the manifest has no runtime dependencies and the package `files` list excludes node_modules. All five findings are dev-only.

=== END REPORT ===

## DETAILED FINDINGS

Project structure
- Manifest type: npm. package.json declares only devDependencies: c8@^11.0.0 and esbuild@^0.28.1. Production: 0 (dev-only project).
- package-lock.json is lockfileVersion 3 with 82 locked packages plus the root.
- package.json and package-lock.json are byte-identical (sha256 match) to /Users/cpconnor/Pete-Gets-Shit-Done/package.json and /Users/cpconnor/Pete-Gets-Shit-Done/package-lock.json.
- No other supported manifests at root or one directory level down.

Security
- npm audit --package-lock-only --json returned exit 1 (vulnerabilities found) and parsed cleanly. Metadata: 0 info, 0 low, 5 moderate, 0 high, 0 critical.
- Five advisories total: two on glob, two on minimatch, one on semver. c8 and test-exclude appear in the count because they carry the affected packages.
- No node_modules is present. Results reflect lockfile resolution only.
- npm audit fix --dry-run reports 0 changes. The fix must be applied with explicit overrides or the in-range updates above.
- The audit output does not provide CVE IDs. Advisory IDs are GHSA and CWE values only.

Version currency
- c8: installed 11.0.0 (released 2026-02-22). Latest 12.0.0 (released 2026-07-14) is one major ahead. Dev dependency: noted, not flagged.
- esbuild: installed 0.28.1 (released 2026-06-11). Latest 0.28.2 (released 2026-08-08) is a patch with no associated advisory. Silent per policy.
- npm outdated returned an empty result against the lockfile-only tree, so currency was checked with npm view against the registry.
- No direct or transitive package was flagged for 2+ years without release.

Licenses
- Lockfile license fields: MIT 62, ISC 12, BlueOak-1.0.0 5, BSD-3-Clause 3. All 82 locked packages carry a license field. Root project is MIT.
- BlueOak-1.0.0 covers glob, lru-cache, minimatch, minipass, and path-scurry. It is permissive with no copyleft terms. It is not in the default enumerated allowlist, but it is a standard SPDX identifier, so it is classified PASS. Add it to an explicit allowlist if you want it recorded.
- No LICENSE-POLICY.md or dependencies-policy.yml exists. Default rules apply.

Verdict handling
- The staleness rules say a patch that fixes a CVE is BLOCK, while the verdict table reserves BLOCK for critical or high CVEs. The five findings are moderate, so the verdict table governs and the dimension is FLAG.

Audit confidence
- Security: high. Structured JSON from a live advisory lookup.
- Staleness: high for the flagged items, checked against registry release dates.
- Licenses: high for lockfile license fields.
