<purpose>
Check the recorded GSD clone for updates, display changelog between installed and clone versions, confirm, then git pull --ff-only and reinstall from the clone. The clone is the only update source.
</purpose>

<required_reading>
Read all files referenced by the invoking prompt's execution_context before starting.
</required_reading>

<process>

<step name="get_installed_version">
Detect whether GSD is installed locally or globally by checking both locations and validating install integrity.

First, derive `PREFERRED_RUNTIME` from the invoking prompt's `execution_context` path:
- Path contains `/.codex/` -> `codex`
- Path contains `/.gemini/` -> `gemini`
- Path contains `/.config/opencode/` or `/.opencode/` -> `opencode`
- Otherwise -> `claude`

Use `PREFERRED_RUNTIME` as the first runtime checked so `/gsd:update` targets the runtime that invoked it.

```bash
# Runtime candidates: "<runtime>:<config-dir>" stored as an array.
# Using an array instead of a space-separated string ensures correct
# iteration in both bash and zsh (zsh does not word-split unquoted
# variables by default). Fixes #1173.
RUNTIME_DIRS=( "claude:.claude" "opencode:.config/opencode" "opencode:.opencode" "gemini:.gemini" "codex:.codex" )

# PREFERRED_RUNTIME should be set from execution_context before running this block.
# If not set, infer from runtime env vars; fallback to claude.
if [ -z "$PREFERRED_RUNTIME" ]; then
  if [ -n "$CODEX_HOME" ]; then
    PREFERRED_RUNTIME="codex"
  elif [ -n "$GEMINI_CONFIG_DIR" ]; then
    PREFERRED_RUNTIME="gemini"
  elif [ -n "$OPENCODE_CONFIG_DIR" ] || [ -n "$OPENCODE_CONFIG" ]; then
    PREFERRED_RUNTIME="opencode"
  elif [ -n "$CLAUDE_CONFIG_DIR" ]; then
    PREFERRED_RUNTIME="claude"
  else
    PREFERRED_RUNTIME="claude"
  fi
fi

# Reorder entries so preferred runtime is checked first.
ORDERED_RUNTIME_DIRS=()
for entry in "${RUNTIME_DIRS[@]}"; do
  runtime="${entry%%:*}"
  if [ "$runtime" = "$PREFERRED_RUNTIME" ]; then
    ORDERED_RUNTIME_DIRS+=( "$entry" )
  fi
done
for entry in "${RUNTIME_DIRS[@]}"; do
  runtime="${entry%%:*}"
  if [ "$runtime" != "$PREFERRED_RUNTIME" ]; then
    ORDERED_RUNTIME_DIRS+=( "$entry" )
  fi
done

# Check local first (takes priority only if valid and distinct from global)
LOCAL_VERSION_FILE="" LOCAL_MARKER_FILE="" LOCAL_DIR="" LOCAL_RUNTIME=""
for entry in "${ORDERED_RUNTIME_DIRS[@]}"; do
  runtime="${entry%%:*}"
  dir="${entry#*:}"
  if [ -f "./$dir/get-shit-done/VERSION" ] || [ -f "./$dir/get-shit-done/workflows/update.md" ]; then
    LOCAL_RUNTIME="$runtime"
    LOCAL_VERSION_FILE="./$dir/get-shit-done/VERSION"
    LOCAL_MARKER_FILE="./$dir/get-shit-done/workflows/update.md"
    LOCAL_DIR="$(cd "./$dir" 2>/dev/null && pwd)"
    break
  fi
done

GLOBAL_VERSION_FILE="" GLOBAL_MARKER_FILE="" GLOBAL_DIR="" GLOBAL_RUNTIME=""
for entry in "${ORDERED_RUNTIME_DIRS[@]}"; do
  runtime="${entry%%:*}"
  dir="${entry#*:}"
  if [ -f "$HOME/$dir/get-shit-done/VERSION" ] || [ -f "$HOME/$dir/get-shit-done/workflows/update.md" ]; then
    GLOBAL_RUNTIME="$runtime"
    GLOBAL_VERSION_FILE="$HOME/$dir/get-shit-done/VERSION"
    GLOBAL_MARKER_FILE="$HOME/$dir/get-shit-done/workflows/update.md"
    GLOBAL_DIR="$(cd "$HOME/$dir" 2>/dev/null && pwd)"
    break
  fi
done

# Only treat as LOCAL if the resolved paths differ (prevents misdetection when CWD=$HOME)
IS_LOCAL=false
if [ -n "$LOCAL_VERSION_FILE" ] && [ -f "$LOCAL_VERSION_FILE" ] && [ -f "$LOCAL_MARKER_FILE" ] && grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+' "$LOCAL_VERSION_FILE"; then
  if [ -z "$GLOBAL_DIR" ] || [ "$LOCAL_DIR" != "$GLOBAL_DIR" ]; then
    IS_LOCAL=true
  fi
fi

if [ "$IS_LOCAL" = true ]; then
  INSTALLED_VERSION="$(cat "$LOCAL_VERSION_FILE")"
  INSTALL_SCOPE="LOCAL"
  TARGET_RUNTIME="$LOCAL_RUNTIME"
elif [ -n "$GLOBAL_VERSION_FILE" ] && [ -f "$GLOBAL_VERSION_FILE" ] && [ -f "$GLOBAL_MARKER_FILE" ] && grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+' "$GLOBAL_VERSION_FILE"; then
  INSTALLED_VERSION="$(cat "$GLOBAL_VERSION_FILE")"
  INSTALL_SCOPE="GLOBAL"
  TARGET_RUNTIME="$GLOBAL_RUNTIME"
elif [ -n "$LOCAL_RUNTIME" ] && [ -f "$LOCAL_MARKER_FILE" ]; then
  # Runtime detected but VERSION missing/corrupt: treat as unknown version, keep runtime target
  INSTALLED_VERSION="0.0.0"
  INSTALL_SCOPE="LOCAL"
  TARGET_RUNTIME="$LOCAL_RUNTIME"
elif [ -n "$GLOBAL_RUNTIME" ] && [ -f "$GLOBAL_MARKER_FILE" ]; then
  INSTALLED_VERSION="0.0.0"
  INSTALL_SCOPE="GLOBAL"
  TARGET_RUNTIME="$GLOBAL_RUNTIME"
else
  INSTALLED_VERSION="0.0.0"
  INSTALL_SCOPE="UNKNOWN"
  TARGET_RUNTIME="claude"
fi

# Clone this install came from (written by the installer)
CONFIG_DIR=""
if [ "$INSTALL_SCOPE" = "LOCAL" ]; then CONFIG_DIR="$LOCAL_DIR"; fi
if [ "$INSTALL_SCOPE" = "GLOBAL" ]; then CONFIG_DIR="$GLOBAL_DIR"; fi
SOURCE_DIR=""
if [ -n "$GSD_UPDATE_SOURCE" ]; then
  SOURCE_DIR="$(dirname "$GSD_UPDATE_SOURCE")"
elif [ -n "$CONFIG_DIR" ]; then
  SOURCE_DIR="$(cat "$CONFIG_DIR/get-shit-done/SOURCE" 2>/dev/null)"
fi

# Trust only an absolute local path. A project-local SOURCE is a file a cloned
# repo can ship, so a relative path or a network share is rejected.
case "$SOURCE_DIR" in
  //*|\\\\*|/\\*|\\/*) SOURCE_DIR="" ;;
  /*) ;;
  *) SOURCE_DIR="" ;;
esac

echo "$INSTALLED_VERSION"
echo "$INSTALL_SCOPE"
echo "$TARGET_RUNTIME"
echo "$SOURCE_DIR"
cat "$CONFIG_DIR/get-shit-done/SOURCE_COMMIT" 2>/dev/null || echo "unknown"
```

Parse output:
- Line 1 = installed version (`0.0.0` means unknown version)
- Line 2 = install scope (`LOCAL`, `GLOBAL`, or `UNKNOWN`)
- Line 3 = target runtime (`claude`, `opencode`, `gemini`, or `codex`)
- Line 4 = source clone path (empty if not recorded, relative, or a network share)
- Line 5 = commit the install was made from (`unknown` if not recorded)
- If scope is `UNKNOWN`, proceed to install step using `--claude --global` fallback.

Shell variables do not carry across bash blocks: set `SOURCE_DIR`, `TARGET_RUNTIME` and `INSTALLED_COMMIT` from this output at the top of each later block.

If multiple runtime installs are detected and the invoking runtime cannot be determined from execution_context, ask the user which runtime to update before running install.

**If VERSION file missing:**
```
## GSD Update

**Installed version:** Unknown

Your installation doesn't include version tracking.

Running fresh install...
```

Proceed to install step (treat as version 0.0.0 for comparison).
</step>

<step name="check_clone_version">
Read the version available in the source clone:

```bash
if [ -z "$SOURCE_DIR" ] || ! git -C "$SOURCE_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "SOURCE_UNKNOWN"
else
  git -C "$SOURCE_DIR" fetch --quiet || echo "WARNING: fetch failed (offline?), using local clone state" >&2
  { git -C "$SOURCE_DIR" show '@{u}:package.json' 2>/dev/null || cat "$SOURCE_DIR/package.json"; } \
    | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).version)'
  git -C "$SOURCE_DIR" rev-parse '@{u}' 2>/dev/null || git -C "$SOURCE_DIR" rev-parse HEAD
  git -C "$SOURCE_DIR" remote get-url origin 2>/dev/null || echo "no remote"
fi
```

Parse output: line 1 = clone version, line 2 = clone commit (its upstream branch if it has one, else its HEAD), line 3 = the clone's `origin` URL.

**If the output is `SOURCE_UNKNOWN`:**
```
Source clone unknown (install predates clone tracking, or was not run from a git clone).
Reinstall once from your clone: `node <clone>/bin/install.js --claude --global`
```

Exit.
</step>

<step name="compare_versions">
Compare installed vs clone:

Compare commits first: this fork's version number rarely changes, so a version match alone does not mean the install is current.

**If the installed commit equals the clone commit:**
```
## GSD Update

**Installed:** X.Y.Z (abc1234)
**Clone:** X.Y.Z (abc1234)

You're already on the clone's latest commit.
```

Exit.

**If the installed commit is `unknown`** (install predates commit tracking): treat it as an update, since there is no way to tell. A reinstall is harmless.

**If the installed version is greater than the clone version:**
```
## GSD Update

**Installed:** X.Y.Z
**Clone:** A.B.C

You're ahead of the clone (development version?).
```

Exit.
</step>

<step name="show_changes_and_confirm">
**If update available**, fetch and show what's new BEFORE updating:

1. List the commits the update brings in (skip if the installed commit is `unknown`):
   ```bash
   git -C "$SOURCE_DIR" log --oneline "$INSTALLED_COMMIT..$CLONE_COMMIT"
   ```
2. If the versions differ, read the changelog from the clone and extract the entries between them:
   ```bash
   git -C "$SOURCE_DIR" show '@{u}:CHANGELOG.md' 2>/dev/null || cat "$SOURCE_DIR/CHANGELOG.md"
   ```
3. Display preview and ask for confirmation. Always show the clone path and its `origin` URL: the installer in that directory is about to run, so the user must be able to see it is their clone.

```
## GSD Update Available

**Installed:** 1.5.10 (abc1234)
**Clone:** 1.5.15 (def5678)
**Source clone:** /path/to/clone
**Remote:** https://github.com/owner/repo.git

### What's New
────────────────────────────────────────────────────────────

## [1.5.15] - 2026-01-20

### Added
- Feature X

## [1.5.14] - 2026-01-18

### Fixed
- Bug fix Y

────────────────────────────────────────────────────────────

⚠️  **Note:** The installer performs a clean install of GSD folders:
- `commands/gsd/` will be wiped and replaced
- `get-shit-done/` will be wiped and replaced
- `agents/gsd-*` files will be replaced

(Paths are relative to detected runtime install location:
global: `~/.claude/`, `~/.config/opencode/`, `~/.opencode/`, `~/.gemini/`, or `~/.codex/`
local: `./.claude/`, `./.config/opencode/`, `./.opencode/`, `./.gemini/`, or `./.codex/`)

Your custom files in other locations are preserved:
- Custom commands not in `commands/gsd/` ✓
- Custom agents not prefixed with `gsd-` ✓
- Custom hooks ✓
- Your CLAUDE.md files ✓

If you've modified any GSD files directly, they'll be automatically backed up to `gsd-local-patches/` and can be reapplied with `/gsd:reapply-patches` after the update.
```

Use AskUserQuestion:
- Question: "Proceed with update?"
- Options:
  - "Yes, update now"
  - "No, cancel"

**If user cancels:** Exit.
</step>

<step name="run_update">
Run the update using the install type detected in step 1:

Build runtime flag from step 1:
```bash
RUNTIME_FLAG="--$TARGET_RUNTIME"
```

First bring the clone up to date (fast-forward only):
```bash
if git -C "$SOURCE_DIR" rev-parse '@{u}' >/dev/null 2>&1; then
  git -C "$SOURCE_DIR" pull --ff-only
fi
```

If the pull fails, show the git error and exit without installing. Never merge or reset the clone.

Then reinstall from the clone.

**If LOCAL install:**
```bash
node "$SOURCE_DIR/bin/install.js" "$RUNTIME_FLAG" --local
```

**If GLOBAL install:**
```bash
node "$SOURCE_DIR/bin/install.js" "$RUNTIME_FLAG" --global
```

**If UNKNOWN install:**
```bash
node "$SOURCE_DIR/bin/install.js" --claude --global
```

Capture output. If install fails, show error and exit.

Clear the update cache so statusline indicator disappears:

```bash
# Clear update cache across all runtime directories
for dir in .claude .config/opencode .opencode .gemini .codex; do
  rm -f "./$dir/cache/gsd-update-check.json"
  rm -f "$HOME/$dir/cache/gsd-update-check.json"
done
```

The SessionStart hook (`gsd-check-update.js`) writes to the detected runtime's cache directory, so all paths must be cleared to prevent stale update indicators.
</step>

<step name="display_result">
Format completion message (changelog was already shown in confirmation step):

```
╔═══════════════════════════════════════════════════════════╗
║  GSD Updated: v1.5.10 → v1.5.15                           ║
╚═══════════════════════════════════════════════════════════╝

⚠️  Restart your runtime to pick up the new commands.

Full changelog: $SOURCE_DIR/CHANGELOG.md
```

If this machine removes or quarantines GSD commands after install (for example with an estate-slim `reapply-slim.sh`), remind the user to run that step again: the installer restores every command.
</step>


<step name="check_local_patches">
After update completes, check if the installer detected and backed up any locally modified files:

Check for gsd-local-patches/backup-meta.json in the config directory.

**If patches found:**

```
Local patches were backed up before the update.
Run /gsd:reapply-patches to merge your modifications into the new version.
```

**If no patches:** Continue normally.
</step>
</process>

<success_criteria>
- [ ] Installed version read correctly
- [ ] Clone version and commit read from the recorded SOURCE (absolute local path only)
- [ ] Clone path and remote shown in the confirmation
- [ ] No package registry commands invoked
- [ ] Update skipped only if the installed commit matches the clone commit
- [ ] Changelog read from the clone and displayed BEFORE update
- [ ] Clean install warning shown
- [ ] User confirmation obtained
- [ ] Update executed successfully
- [ ] Restart reminder shown
</success_criteria>
