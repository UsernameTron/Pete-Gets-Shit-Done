# Technology Stack

**Analysis Date:** 2026-12-17

## Languages

**Primary**

- Use CommonJS JavaScript for the installer in `bin/install.js`, the CLI in `get-shit-done/bin/gsd-tools.cjs`, and standalone hooks in `hooks/`. The package targets Node.js 20 or later in `package.json`.
- Keep agent and workflow behavior in Markdown. For example, `commands/gsd/confidence.md` defines command metadata and points to `get-shit-done/workflows/confidence.md`. Agent tool grants live in frontmatter such as `agents/gsd-research-orchestrator.md`.

**Secondary**

- Bash and Python 3 support the governance tests in `governance/tests/test_install.sh`. GitHub Actions jobs use YAML in `.github/workflows/test.yml`.
- Use the existing frontmatter helpers in `get-shit-done/bin/lib/frontmatter.cjs` for planning documents. `bin/lib/codex-config.js` manages Codex TOML roles. Use `bin/lib/toml.js` and `bin/lib/toml-lexer.js` for dotted paths, quoted keys and multiline strings. Incomplete dotted keys must remain unrecognized so cleanup preserves the user text.

## Runtime

**Environment**

- `package.json` identifies this fork as `get-shit-done-cc` 1.30.0. Its executable maps to `bin/install.js`. Project commands use the separate CLI in `get-shit-done/bin/gsd-tools.cjs`.
- Use Node 22 for local verification. The measured toolchain is Node 22.21.1 and npm 10.9.4. `package-lock.json` restricts c8 and minimatch to Node 20 or Node 22 and above. For coverage changes, check both supported CI versions.

**Package Manager**

- npm owns the version 3 lockfile in `package-lock.json`. CI installs the locked development tools with `npm ci` in `.github/workflows/test.yml`.

## Frameworks

**Core**

- The runtime uses built-in Node modules. The registry in `bin/lib/install-core.js` dispatches to Claude Code, OpenCode, Gemini, Codex, Copilot, Antigravity, Cursor and Windsurf adapters in `bin/lib/runtimes/`.
- `get-shit-done/bin/lib/confidence-markers.cjs` is a standalone CommonJS scanner. It uses Node filesystem, path and child process APIs plus the local Git executable. `bin/lib/install-steps.js` copies it with the core runtime. Invoke the installed helper from the target project root as shown in `get-shit-done/workflows/confidence.md`.

**Testing**

- `scripts/run-tests.cjs` discovers top-level `tests/*.test.cjs` for the Node test runner. The separate `scripts/run-e2e-tests.cjs` discovers `tests/e2e/*.test.cjs`. Run both suites. Use `npm run test:e2e:smoke` for a subset of the end-to-end tests.
- `package.json` sets c8 line floors at 90% overall, 80% per file and 95% for `get-shit-done/bin/lib/security.cjs`. `.c8rc.json` includes unexecuted source files and excludes generated hooks and tests. Only the full Ubuntu matrix jobs enforce thresholds in `.github/workflows/test.yml`.

**Build/Dev**

- `npm run build:hooks` invokes `scripts/build-hooks.js`. It checks JavaScript syntax with Node's `vm.Script`, copies seven listed hooks into `hooks/dist/`, stamps the package version and inlines `lib/injection-patterns.json` into the prompt guard.
- Edit the sources in `hooks/`. Rebuild and compare the generated files. A missing source raises a warning and skips that hook in `scripts/build-hooks.js`.

## Key Dependencies

**Critical**

- `package.json` has zero production dependencies. Keep CLI and hook imports usable in the host runtime without the development installation.

**Infrastructure**

- `package-lock.json` pins c8 11.0.0 for coverage and esbuild 0.28.1 as a development tool. `scripts/build-hooks.js` uses built-ins for the hook build. The lock also resolves cross-spawn 7.1.2 and semver 7.8.6.
- `package.json` scopes two overrides to `test-exclude@8.0.0`, selecting glob 14.0.9 and minimatch 11.0.13. Both exceed its declared major ranges in `package-lock.json`. When updating the parent, recheck file selection against `.c8rc.json`, run both npm audit scopes and compare per-file coverage under Node 20 and 22.

## Configuration

**Environment**

- Resolve local and global install destinations through `bin/lib/install-core.js` and `bin/lib/paths.js`. Global configuration respects an explicit directory first, then runtime-specific environment settings and defaults.
- `get-shit-done/bin/lib/config.cjs` reads user defaults from `~/.gsd/defaults.json`. `get-shit-done/bin/lib/core.cjs` loads project settings from `.planning/config.json` and resolves workstream-specific paths. The project config and phase directory are ignored in `.gitignore`.

**Build**

- Use `package.json` for commands, `scripts/build-hooks.js` for the hook list and `.github/workflows/test.yml` for platform coverage and documentation checks. No dedicated lint or type-check script is declared in `package.json`.

## Platform Requirements

**Development**

- Use Git and Node with npm. The CI matrix in `.github/workflows/test.yml` covers Ubuntu on Node 20 and 22 and macOS on Node 22. Governance checks require Bash and Python 3.
- Keep verification in a disposable checkout with isolated runtime directories. `scripts/run-tests.cjs` redirects the home directory, but `tests/build-hooks.test.cjs` also rebuilds `hooks/dist/` and temporarily renames a source hook in the checkout.

**Production**

- The distribution target is a local coding host. Select the matching adapter in `bin/lib/runtimes/`. For Codex, `bin/lib/runtimes/codex.js` stages the built update hook as `get-shit-done/hooks/gsd-check-update.cjs` before `bin/lib/manifest.js` hashes the payload. The CommonJS extension keeps the script usable in an ES module host.
- The Claude-specific setup entry in `bin/setup-from-clone.js` writes host configuration, so keep it separate from verification.

---

*Stack analysis: 2026-12-17*
