# Technology Stack

**Analysis Date:** 2026-12-22

## Languages

**Primary:**
- JavaScript (CommonJS) - All runtime code: installer (`bin/install.js`, `bin/setup-from-clone.js`, `bin/lib/*.js`, `bin/lib/runtimes/*.js`, `bin/lib/converters/*.js`), hooks (`hooks/*.js`), core CLI (`get-shit-done/bin/gsd-tools.cjs`, `get-shit-done/bin/lib/*.cjs`), build and test scripts (`scripts/`), tests (`tests/`)

**Secondary:**
- Markdown - Product content: commands (`commands/gsd/*.md`, 71 files, plus `get-shit-done/commands/gsd/workstreams.md`), agents (`agents/*.md`, 17 files), workflows (`get-shit-done/workflows/`), templates (`get-shit-done/templates/`), skills (`plugins/*/skills/`, 33)
- Bash - `governance/scripts/*.sh`, `governance/tests/test_*.sh`, `scripts/*.sh`, `plugins/claude-mcp-ecosystem/*/scripts/*.sh`, `.release-monitor.sh`
- JSON - `lib/injection-patterns.json`, `lib/ci-patterns.json`, `plugins/*/.claude-plugin/*.json`
- Python - No `.py` files. Inline `python3 -c` JSON assertions in governance shell scripts and tests

## Runtime

**Environment:**
- Node.js >= 20.0.0 (`engines` in `package.json`)
- CI (`.github/workflows/test.yml`): ubuntu-latest Node 20 and 22 (full suite), macos-latest Node 22 (non-full)

**Package Manager:**
- npm
- Lockfile: `package-lock.json` present (dev tooling only)

## Frameworks

**Core:**
- None. CLI tool and meta-prompting system, npm package `get-shit-done-cc` version `1.30.0` (`package.json`)

**Testing:**
- `node:test` and `node:assert` (built in), launched by `scripts/run-tests.cjs` (runs `tests/*.test.cjs` with `HOME` pointed at a temp sandbox)
- `c8` ^12.0.0 - V8 coverage, config in `.c8rc.json`

**Build/Dev:**
- `scripts/build-hooks.js` - Syntax-checks `hooks/*.js` with `vm.Script`, copies them to `hooks/dist/`, stamps `{{GSD_VERSION}}`, inlines `lib/injection-patterns.json` into `gsd-prompt-guard.js`
- `esbuild` ^0.28.1 - Declared in `devDependencies`; no reference in `bin/`, `scripts/` or `.github/`

## Key Dependencies

**Critical:**
- Zero production dependencies. Use Node built-ins; do not add a runtime package.
- `overrides` in `package.json` pin `glob` ^14.0.6 and `minimatch` ^11.0.8 for dev-dependency advisories

**Infrastructure (Node built-ins):**
- `fs`, `path`, `os` - Installer, hooks, core libs
- `child_process` - git, `gh` and npm (`bin/setup-from-clone.js`) subprocesses. Use `execGit` / `safeExec` from `get-shit-done/bin/lib/core.cjs` (argument arrays, no shell). The one shell path is static UAT assertions (`shell: true` in `get-shit-done/bin/lib/uat-patterns.cjs`, run by `execSync` in `uat-runner.cjs`); never interpolate untrusted text into them
- `readline` - Interactive installer prompts
- `crypto`, `vm`
- Global `fetch` - Brave Search call in `get-shit-done/bin/lib/commands.cjs`
- Hand-written TOML handling for Codex: `bin/lib/toml.js`, `bin/lib/toml-lexer.js`, `bin/lib/codex-config.js`

## Configuration

**Environment (read through `process.env`):**
- `CLAUDE_CONFIG_DIR`, `CLAUDE_SESSION_ID`, `CLAUDE_MODEL`, `CLAUDE_PROJECT_DIR` - Claude host context
- `GEMINI_API_KEY` - `hooks/gsd-context-monitor.js` uses its presence (with no `CLAUDE_PROJECT_DIR`) to emit `AfterTool` instead of `PostToolUse`
- Config dir overrides (`bin/lib/runtimes/`): `GEMINI_CONFIG_DIR`, `OPENCODE_CONFIG_DIR`, `OPENCODE_CONFIG`, `XDG_CONFIG_HOME`, `CODEX_HOME`, `COPILOT_CONFIG_DIR`, `CURSOR_CONFIG_DIR`, `WINDSURF_CONFIG_DIR`, `ANTIGRAVITY_CONFIG_DIR`
- `GSD_WORKSTREAM`, `GSD_DEBUG`, `GSD_TEST_MODE`, `GSD_UPDATE_SOURCE`
- `BRAVE_API_KEY`, `FIRECRAWL_API_KEY`, `EXA_API_KEY` - Optional research providers (see `INTEGRATIONS.md`)
- `HOME`, `USERPROFILE`, `WSL_DISTRO_NAME` - Platform detection

**User and project config:**
- `~/.gsd/defaults.json` - User-level defaults (`get-shit-done/bin/lib/config.cjs`)
- `.planning/config.json` - Project config, gitignored
- `.claude/settings.json` - Project-local hooks

**Build:**
- `package.json` - Scripts and `files` allowlist (`bin`, `commands`, `get-shit-done`, `agents`, `hooks/dist`, `scripts`, `governance`, `plugins`)
- `.c8rc.json` - Coverage include/exclude list, `all: true`
- `.secretscanignore`, `.base64scanignore` - CI scan allowlists; `.secretscanignore` also applies to `gsd-tools secret-scan --staged`
- No linter, formatter or TypeScript config. `hooks/gsd-config-protection.js` blocks Write/Edit on 32 protected config filenames.

**npm Scripts:**
```bash
npm run setup                # install, build hooks, install for Claude, verify
npm run build:hooks
npm test
npm run test:coverage        # c8 text + json
npm run test:coverage:full   # adds lcov + json-summary
npm run coverage:check       # 90 overall, 80 per file, 95 security.cjs
npm run test:e2e             # also test:e2e:smoke
```

## Platform Requirements

**Development:**
- Node.js >= 20, npm, git
- `gh` CLI (authenticated) for `harden-repo` (not needed for `--hooks`)
- `python3` for governance shell checks

**Production:**
- Published as `get-shit-done-cc`; bin maps to `bin/install.js`
- Installs into AI runtime config directories. CI covers Linux and macOS only.

## Supported AI Runtimes

Each runtime has an installer module in `bin/lib/runtimes/<name>.js`. Converters live in `bin/lib/converters/<name>.js` (all except Claude), with helpers in `bin/lib/converters/shared.js`.

| Runtime | Flag |
|---------|------|
| Claude Code | `--claude` |
| OpenCode | `--opencode` |
| Gemini CLI | `--gemini` |
| Codex CLI | `--codex` |
| GitHub Copilot | `--copilot` |
| Antigravity | `--antigravity` |
| Cursor | `--cursor` |
| Windsurf | `--windsurf` |

Flag parsing: `bin/install.js` (option values shared with installer modules through `bin/lib/cli-options.js`). Hook registration: `bin/lib/settings-hooks.js`.

---

*Stack analysis: 2026-12-22*
