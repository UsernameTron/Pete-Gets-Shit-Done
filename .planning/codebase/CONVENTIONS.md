# Coding Conventions

**Analysis Date:** 2026-12-17

## Naming Patterns

- **Files.** Match the owning tree. Runtime modules use lower-case `.cjs` names such as `get-shit-done/bin/lib/model-profiles.cjs`. Installer modules use `.js` under `bin/lib/`. Hook sources use `hooks/gsd-*.js`. Name matching tests `tests/<feature>.test.cjs`.
- **Functions.** Use camelCase verbs. Prefix runtime entry points with `cmd`, for example `cmdAuditUat` in `get-shit-done/bin/lib/uat.cjs`. Keep flag parsing in `handle*` functions or small table entries in `get-shit-done/bin/gsd-tools.cjs`.
- **Variables.** Use camelCase locally and upper snake case for tables such as `GSD_ERROR_CODES` in `get-shit-done/bin/lib/core.cjs`. Preserve public field names such as `phase_dir`, `total_items` and `by_category` from `get-shit-done/bin/lib/uat.cjs`.
- **Types.** Use plain JavaScript objects for data and PascalCase for classes such as `GsdError` in `get-shit-done/bin/lib/core.cjs`.

## Code Style

Use CommonJS, two-space indentation, single-quoted strings, semicolons and trailing commas in multiline objects. See `get-shit-done/bin/lib/uat.cjs` and `bin/lib/install-core.js`. Match the local file's strict-mode directive.

`package.json` has no lint, formatter or type-check script. The hook build checks JavaScript syntax in `scripts/build-hooks.js`. Architecture tests in `tests/architecture.test.cjs` check module dependencies. Neither check enforces general formatting.

## Import Organization

1. Load Node built-ins first. The runtime uses `require('fs')` and `require('path')` in `get-shit-done/bin/lib/frontmatter.cjs`. Tests use `node:test` and `node:assert` in `tests/uat.test.cjs`.
2. Import shared helpers from explicit relative paths. Keep `.cjs` extensions in runtime imports. Installer modules use extensionless relative paths in `bin/lib/install-core.js`.
3. Keep imports within the boundaries tested by `tests/architecture.test.cjs`. The foundation contains `security.cjs` and `model-profiles.cjs`. Core sits above it, then config, frontmatter, state and history, then application modules. Avoid upward imports and cycles, including lazy imports.

**Path aliases.** The examples use relative imports. Resolve files with `path.join` or `path.resolve` and convert paths intended for portable output with `toPosixPath`, as in `get-shit-done/bin/lib/uat.cjs`.

## Error Handling

- Keep recoverable outcomes machine-readable. For example, an absent phases directory returns empty results, zero counts and a skip reason from `get-shit-done/bin/lib/uat.cjs`. The empty-directory case omits the skip reason. Both are covered in `tests/uat.test.cjs`.
- Use the existing `GsdError(code, message, { context, cause })` contract for coded failures. The CLI helper `error(message)` in `get-shit-done/bin/lib/core.cjs` writes to stderr and terminates with status 1.
- For path inputs that must stay within a base directory, `requireSafePath` in `get-shit-done/bin/lib/security.cjs` returns a validated path or throws. Use argument arrays with `execFileSync` for dynamic process arguments, as shown in `tests/helpers.cjs`.
- Preserve user configuration when ownership is uncertain. `bin/lib/toml.js` retains the key segments, offsets and line endings. In `bin/lib/codex-config.js`, use `isGsdAgentTable` to distinguish a nested agent table from a literal key containing dots. Stop removal at an unparseable line. The installer must keep unrelated tables following its marker.
- Honor opt-outs in `bin/lib/codex-hooks-feature.js`. In `bin/lib/runtimes/codex.js`, validate an existing JSON hook structure before writing it. Keep shell quoting in `updateCommand` separate from serialization of the containing TOML or JSON string.

## Logging

`get-shit-done/bin/lib/core.cjs` separates result data and diagnostics. Use `output(result, raw, rawValue)` for stdout. The helper emits raw text only when both raw mode and a raw value are supplied. Otherwise it serializes JSON.

For JSON exceeding 50,000 characters, support the `@file:` pointer. A failed temporary write emits a truncation warning and sentinel. Callers should use `detectTruncation` before consuming partial text. Use `debugLog(code, message, context)` for optional stderr diagnostics when `GSD_DEBUG` is set. Keep sensitive values out of the context object.

## Comments

- Reserve `TODO`, `FIXME` and `XXX` at the start of a comment for unfinished work. For Markdown tasks, start a line with `TODO:` or use a marker at the start of an unchecked item. Put illustrative snippets inside fenced code blocks. `get-shit-done/bin/lib/confidence-markers.cjs` tracks fences, quotes and block comments across lines. Track brace depth within each JavaScript template substitution and consume shell heredoc bodies in redirect order to keep marker detection in source context.
- Explain process boundaries, compatibility and failure modes where they affect implementation. Examples include synchronous stdout writes in `get-shit-done/bin/lib/core.cjs` and temporary home isolation in `scripts/run-tests.cjs`.
- Use JSDoc for argument variants, return shapes and optional behavior. See `runGsdTools` in `tests/helpers.cjs` and `measureCoverageFromJson` in `scripts/check-doc-drift.cjs`.

## Function Design

Keep command handlers focused on coordination. Extract parsing and validation when they have their own inputs and tests. `get-shit-done/bin/lib/verify.cjs` separates `parsePlanTasks` and `checkPlanFrontmatterConsistency` from `cmdVerifyPlanStructure`.

Pass the target `cwd` explicitly. The router invokes handlers with `(args, cwd, raw)` and adapts to each module's signature. Preserve the distinction between returned data and output written by command handlers. For example, `get-shit-done/bin/gsd-tools.cjs` dispatches the following entry.

```js
'audit-uat': (args, cwd, raw) => require('./lib/uat.cjs').cmdAuditUat(cwd, raw),
```

## Module Design

Export named helpers through `module.exports`. In `get-shit-done/bin/lib/uat.cjs`, command handlers share an export object with `parseCurrentTest` and `buildCheckpoint`. Require the owning module directly. Keep the command dispatch table in `get-shit-done/bin/gsd-tools.cjs` and runtime selection in `bin/lib/install-core.js`.

`get-shit-done/workflows/confidence.md` invokes the installed `get-shit-done/bin/lib/confidence-markers.cjs` as a standalone process from the target project root. Read Git’s NUL-delimited path list and inspect working files as data. Keep stdout to JSON with `count` and `findings`. Report each matching line once by relative `path`, one-based `line` and `marker`. Route scan failures to stderr and exit nonzero so the workflow can distinguish failure from a clean result.

Use `lib/injection-patterns.json` for shared pattern definitions. `get-shit-done/bin/lib/security.cjs` reads the definitions and `scripts/build-hooks.js` inlines them into the bundled guard. Make hook changes in `hooks/` and verify the generated output in `hooks/dist/`.

Register host-specific behavior in `bin/lib/runtimes/`. For Codex, `bin/lib/install-steps.js` calls the profile’s `installUpdateHook` before manifest generation. `bin/lib/runtimes/codex.js` copies the stamped bundle as `get-shit-done/hooks/gsd-check-update.cjs` so CommonJS works independently of the host’s package type. Keep the version and cache lookups in `hooks/gsd-check-update.js` tied to that installation.

---

*Convention analysis: 2026-12-17*
