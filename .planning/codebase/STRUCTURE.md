# Codebase Structure

**Analysis Date:** 2026-12-22

## Directory Layout

```
Pete-Gets-Shit-Done/
├── bin/                      # Installer
│   ├── install.js            # CLI entry (npm "bin")
│   ├── setup-from-clone.js   # `npm run setup`
│   └── lib/                  # Installer modules (.js)
│       ├── runtimes/         # one install/uninstall module per runtime (8)
│       └── converters/       # per-runtime converters + shared.js
├── get-shit-done/            # Core payload installed into runtimes
│   ├── bin/gsd-tools.cjs     # CLI router
│   ├── bin/lib/*.cjs         # 24 CLI modules (layered)
│   ├── commands/gsd/         # workstreams.md only
│   ├── workflows/            # 76 workflow prompts
│   ├── references/           # 19 shared reference docs
│   └── templates/            # file templates (+ codebase/, research-project/)
├── commands/gsd/             # 71 slash-command prompts
├── agents/                   # 17 gsd-*.md agents; _archived/
├── hooks/                    # hook sources; dist/ built, gitignored
├── lib/                      # data: injection-patterns.json, ci-patterns.json
├── governance/               # templates/, scripts/, tests/
├── plugins/                  # claude-code-factory, claude-mcp-ecosystem
├── scripts/                  # build, test runner, scans, doc checks
├── references/               # repo-level design docs (3)
├── tests/                    # node:test suites, e2e/, fixtures/, routing/
├── docs/                     # user and technical docs
├── tasks/                    # todo.md, lessons.md, session reports
├── assets/                   # images
├── _absorbed/                # retired or merged skills
├── .claude/                  # project agents, hooks, settings.json
├── .github/                  # workflows (test, security-scan, auto-label), templates
└── .planning/                # GSD project state
```

## Directory Purposes

**`bin/lib/`:**
- Purpose: Installer implementation.
- Key files: `bin/lib/install-core.js`, `bin/lib/install-steps.js`, `bin/lib/settings-hooks.js`, `bin/lib/governance.js`, `bin/lib/runtimes/claude.js`

**`get-shit-done/bin/lib/`:**
- Purpose: Runtime CLI logic.
- Key files: `init.cjs` (1972 lines, workflow context), `core.cjs` (1751, shared utilities and output), `commands.cjs` (1060), `state.cjs` (1045), `verify.cjs` (980), `profile-output.cjs` (952), `phase.cjs` (887); `secret-scan.cjs` (staged secret scan and pre-commit hook installer)

**`commands/gsd/`:**
- Purpose: One `.md` per slash command. The installer reads commands and skills from here (`bin/lib/install-steps.js`).

**`get-shit-done/commands/gsd/`:**
- Purpose: Holds `workstreams.md`, a near-copy of `commands/gsd/workstreams.md` (the latter has the extra workflow-exemption comment). Add commands to `commands/gsd/`, not here.

**`get-shit-done/workflows/`:**
- Purpose: Pipeline logic (`discuss-phase.md`, `plan-phase.md`, `execute-phase.md`, `verify-work.md`, `ship.md`).

**`hooks/`:**
- Purpose: Edit `hooks/gsd-*.js`, then run `npm run build:hooks`. The installer copies from `hooks/dist/`.

**`tests/`:**
- Contains: flat `*.test.cjs`, `helpers.cjs`, `hook-helpers.cjs`, `e2e/` (with `fixtures.cjs`, `mock-layer.cjs`, `assertions.cjs`), `fixtures/`, `routing/golden-intents.jsonl`

## Key File Locations

**Entry Points:**
- `bin/install.js`: installer CLI
- `get-shit-done/bin/gsd-tools.cjs`: tools CLI (`COMMANDS` table near the end)

**Configuration:**
- `package.json`: scripts and published `files` allowlist (`bin`, `commands`, `get-shit-done`, `agents`, `hooks/dist`, `scripts`, `governance`, `plugins`)
- `.c8rc.json`: coverage include and exclude
- `.claude/settings.json`: repo-local hooks
- `get-shit-done/templates/config.json`: default planning config
- `governance/templates/global/`: `CLAUDE.md`, `settings-hooks.json`, `settings-gsd-hooks.json`, `settings-permissions.json`

**Core Logic:**
- `get-shit-done/bin/lib/core.cjs`, `get-shit-done/bin/lib/state.cjs`, `get-shit-done/bin/lib/init.cjs`
- `bin/lib/install-core.js`, `bin/lib/runtimes/*.js`

**Testing:**
- `scripts/run-tests.cjs`: runs `tests/*.test.cjs` only, with a temporary `HOME`
- `scripts/run-e2e-tests.cjs`: runs `tests/e2e/`
- `tests/architecture.test.cjs`: module layer rules
- `tests/secret-scan-staged.test.cjs`, `tests/governance-secret-scan.test.cjs`, `tests/check-update-hook.test.cjs`: secret scan, governance hook and update check
- Commands: `npm test`, `npm run test:coverage`, `npm run coverage:check`, `npm run test:e2e`

## Naming Conventions

**Files:**
- Installer modules: `kebab-case.js` (CommonJS) in `bin/lib/`
- CLI modules: `kebab-case.cjs`; tests `<topic>.test.cjs`
- Agents: `gsd-<role>.md`
- Hooks: `gsd-<name>.js`
- Commands and workflows: `kebab-case.md`; command frontmatter `name: gsd:<kebab-name>`
- Planning artifacts: `UPPERCASE.md`, `*-PLAN.md`, `*-SUMMARY.md`

**Directories:**
- Lowercase kebab-case; phase directories `NN-slug` under `.planning/phases/`

**Code:**
- CLI command functions `cmdXxx(cwd, ..., raw)`; router handlers `handleXxx(args, cwd, raw)`; tables `XXX_SUBCOMMANDS`

## Where to Add New Code

**New Feature (slash command):**
- Prompt: `commands/gsd/<name>.md`
- Logic: `get-shit-done/workflows/<name>.md`, or a `<!-- workflow-exemption: inline ... -->` comment for an inline command
- Update documented counts, then run `node scripts/check-doc-drift.cjs`

**New CLI command:**
- Implementation: `cmdXxx` in the matching `get-shit-done/bin/lib/*.cjs`
- Routing: entry in `COMMANDS` or a `*_SUBCOMMANDS` table in `get-shit-done/bin/gsd-tools.cjs`; update the fallback's "Available:" message
- A command that reads or writes the git index or hooks takes `invocationCwd`, not the resolved `cwd`
- Tests: `tests/<topic>.test.cjs`

**New CLI module:**
- `get-shit-done/bin/lib/<name>.cjs`. It is Layer 3 automatically and may require lower layers only.

**New agent:**
- `agents/gsd-<role>.md` (checked by `tests/agent-frontmatter.test.cjs`; see `references/agent-design-patterns.md`)

**New runtime:**
- `bin/lib/runtimes/<name>.js` and `bin/lib/converters/<name>.js`
- Register in `RUNTIMES` and `RUNTIME_LABELS` (`bin/lib/install-core.js`)
- Add directories to `bin/lib/paths.js` and the flag to `bin/install.js`

**New hook:**
- `hooks/gsd-<name>.js`
- Add to `HOOKS_TO_COPY` (`scripts/build-hooks.js`) and `GSD_SETTINGS_HOOKS` (`bin/lib/settings-hooks.js`)
- Tests: `tests/<name>-hook.test.cjs` using `tests/hook-helpers.cjs`

**Utilities:**
- CLI shared helpers: `get-shit-done/bin/lib/core.cjs`; input validation: `security.cjs`
- Installer shared steps: `bin/lib/install-steps.js`, `bin/lib/uninstall-steps.js`

## Special Directories

**`hooks/dist/`:**
- Purpose: Built hooks shipped in the npm package
- Generated: Yes (`scripts/build-hooks.js`)
- Committed: No (`.gitignore`)

**`agents/_archived/`, `_absorbed/`:**
- Purpose: Retired material
- Generated: No
- Committed: Yes

**`.planning/`:**
- Purpose: GSD project state and these codebase maps
- Generated: By GSD
- Committed: Partly; `.planning/phases/` and `.planning/config.json` are gitignored

**`.claude/worktrees/`:**
- Purpose: Agent worktrees
- Generated: Yes
- Committed: No

---

*Structure analysis: 2026-12-22*
