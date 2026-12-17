# Codebase Structure

**Analysis Date:** 2026-12-17

## Directory Layout

```text
Pete-Gets-Shit-Done/
├── bin/                    Installer and clone setup
│   └── lib/                Host adapters, conversions and shared install steps
├── commands/gsd/           User-facing Markdown commands
├── agents/                 Active agent definitions and archived roles
├── get-shit-done/          Payload copied into a host configuration directory
│   ├── bin/                CLI router, operations and marker scanner
│   ├── workflows/          Host procedures
│   ├── references/         Reusable instructions
│   └── templates/          Planning artifact formats
├── hooks/                  Host event scripts and dist/ output
├── lib/                    Shared pattern data
├── governance/             Templates, setup scripts and shell tests
├── plugins/                Extension packages
├── scripts/                Build, test and documentation tools
├── tests/                  Node tests, fixtures and end-to-end checks
├── docs/                   Operational handoff and reference documents
├── .github/workflows/      Continuous integration
├── .planning/              Project records and generated maps
└── package.json            Executable mapping, scripts and package contents
```

## Directory Purposes

| Start here | What belongs here |
|---|---|
| `bin/lib/` | `install-core.js` selects one of eight adapters in `runtimes/`. Host-specific Markdown transformations live in `converters/`. Shared settings, manifests and copy helpers stay alongside them. |
| `commands/gsd/` | The installer discovers 68 Markdown commands here. The separate `get-shit-done/commands/gsd/` directory holds four files. Trace command installation from `bin/lib/install-steps.js`. |
| `agents/` | The 17 top-level `gsd-*.md` files define the roster. `agents/_archived/` holds retired roles. Three project specialists live under `.claude/agents/`. |
| `get-shit-done/bin/lib/` | The 24 CommonJS files include CLI modules such as `uat.cjs`, `phase.cjs` and `verify.cjs`, plus the standalone `confidence-markers.cjs` scanner. `core.cjs` provides output and project resolution. |
| `get-shit-done/workflows/` | The 76 Markdown workflows include `confidence.md` and `quality-sweep.md`. Follow the former to `get-shit-done/references/build-verification.md` for build checks. |
| `governance/` | `templates/global/` and `templates/project/` separate installation scopes. Match shell utilities such as `governance/scripts/health-check.sh` with their checks in `governance/tests/`. |
| `plugins/` | `claude-code-factory/` and `claude-mcp-ecosystem/` contain 33 skill definitions and seven agent files between them. Include nested agent directories in inventory counts. |
| `lib/` | Shared data includes `injection-patterns.json` and `ci-patterns.json`. The installer and planning engine each have their own separate `lib/` directory. |

## Key File Locations

**Entry points**

- `package.json` maps the executable to `bin/install.js`. The setup script uses `bin/setup-from-clone.js`.
- `commands/gsd/execute-phase.md` references `get-shit-done/workflows/execute-phase.md`.
- `get-shit-done/bin/gsd-tools.cjs` dispatches operations through `COMMANDS` and named subcommand tables.
- `get-shit-done/workflows/confidence.md` invokes the installed `get-shit-done/bin/lib/confidence-markers.cjs` from the project root. The scanner runs independently of the CLI command table.

**Configuration and state**

- `bin/lib/paths.js` resolves host directories. `bin/lib/settings-hooks.js` holds registrations for settings-based hosts. `bin/lib/runtimes/codex.js` handles Codex session hooks separately.
- `get-shit-done/templates/config.json` provides the project configuration template. `get-shit-done/bin/lib/core.cjs` reads `.planning/config.json` and handles migrations.
- `.planning/STATE.md` records v3.1 CONDUCTOR in planning. The phase 01 plan lives at `.planning/milestones/M06-conductor/phase-01-PLAN.md`. Check the active summaries and verification files for execution evidence.

**Core logic**

- `get-shit-done/bin/lib/init.cjs` collects workflow context and `get-shit-done/bin/lib/roadmap.cjs` locates phases.
- `get-shit-done/bin/lib/state.cjs` synchronizes state and frontmatter. `get-shit-done/bin/lib/security.cjs` provides input checks.
- `bin/lib/codex-config.js` generates agent TOML and merges role declarations. `bin/lib/codex-hooks-feature.js` checks preferences and manages hook markers. Reuse `bin/lib/toml.js` and `bin/lib/toml-lexer.js` for key paths, section boundaries and multiline strings.
- `scripts/build-hooks.js` prepares the seven distributable scripts from `hooks/`. Codex installs `hooks/dist/gsd-check-update.js` as `get-shit-done/hooks/gsd-check-update.cjs` under its selected root. The installed script reads `get-shit-done/VERSION` and writes `cache/gsd-update-check.json` relative to that root.

**Testing and verification**

- `scripts/run-tests.cjs` discovers 97 top-level `tests/*.test.cjs` files. Reuse `tests/helpers.cjs` for temporary projects and CLI invocations.
- `scripts/run-e2e-tests.cjs` discovers 11 `tests/e2e/*.test.cjs` files separately. `tests/e2e/fixtures.cjs` supplies project fixtures.
- `.github/workflows/test.yml` defines the test matrix. `scripts/check-doc-drift.cjs` checks numeric claims and `scripts/validate-doc-links.cjs` checks internal links.

## Naming Conventions

- Use lowercase hyphenated names for commands and workflows. Pair `commands/gsd/confidence.md` with `get-shit-done/workflows/confidence.md`.
- Prefix agent and hook names with `gsd-`, as in `agents/gsd-verifier.md` and `hooks/gsd-prompt-guard.js`.
- Match local extensions. Use `.js` for installer modules, `.cjs` for planning operations and `.test.cjs` for Node tests.
- Use uppercase names in `.planning/codebase/` and lowercase names for the corresponding templates in `get-shit-done/templates/codebase/`.

## Where to Add New Code

| Change | Implementation | Verification |
|---|---|---|
| Host command | Add a file under `commands/gsd/`, reference a workflow in `get-shit-done/workflows/` and keep shared procedures in `get-shit-done/references/`. | Model the command contract on `tests/confidence.test.cjs`. |
| Confidence marker rules | Keep file selection and comment or task recognition in `get-shit-done/bin/lib/confidence-markers.cjs`. Keep the verdict rules in `get-shit-done/workflows/confidence.md`. | Use `tests/confidence.test.cjs` to check the installed command path, real markers, examples and scan errors in temporary projects. |
| CLI operation | Add a handler in the relevant `get-shit-done/bin/lib/` module and register it in `get-shit-done/bin/gsd-tools.cjs`. | Use `tests/verify-health.test.cjs` for operation examples and `tests/e2e/progress-stats-health.test.cjs` for full calls. |
| Host adapter | Pair installation and cleanup in `bin/lib/runtimes/`. Register the adapter in `bin/lib/install-core.js` and check target resolution in `bin/lib/paths.js`. | Exercise installed layouts and removal in `tests/install-cli-matrix.test.cjs` or a matching host test. |
| Lifecycle hook | Edit the source in `hooks/`, the build list in `scripts/build-hooks.js` and the adapter's registration and removal paths. | Check `tests/build-hooks.test.cjs`. Follow `tests/codex-config.test.cjs` to execute the registered command in isolated local and global installs. |
| TOML change | Keep parsing in `bin/lib/toml.js` and host ownership rules in `bin/lib/codex-config.js` or `bin/lib/codex-hooks-feature.js`. | Cover malformed keys in `tests/install-lib-branches.test.cjs` and user settings across reinstall and removal in `tests/codex-config.test.cjs`. |

## Special Directories

| Directory | Generated | Tracked | Handling |
|---|---|---|---|
| `hooks/dist/` | Yes | Seven files | `.gitignore` excludes new files here. Rebuild the tracked copies from `hooks/` and review the diff. |
| `.planning/codebase/` | Yes | Yes | Keep the seven Markdown documents separate from `repo-map.txt` during refreshes. |
| `.planning/phases/` | Workflow-managed | Ignored | `.gitignore` excludes active phase files and local `.planning/config.json`. A fresh checkout can lack both. |
| `coverage/` | Yes | Ignored | Keep runner output local. `.gitignore` makes an exception for prepared fixtures under `tests/fixtures/`. |
| `node_modules/` | Yes | Ignored | Use `package.json` and `package-lock.json` for dependency declarations and resolution. |

---

*Structure analysis: 2026-12-17*
