const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { cyan, dim, green, reset, yellow } = require('./colors');
const { isHookRegistered, readSettings, validateHookFields, writeSettings } = require('./settings');

/**
 * Validate that gsd- prefix agents in target dir are GSD-owned.
 * Warns on collision — does not block (consumer may have legitimate overrides).
 * Part of the type-name governance contract: gsd- prefix is reserved for core routing.
 */
function validateGsdPrefixAgents(targetAgentsDir, sourceAgentsDir) {
  if (!fs.existsSync(targetAgentsDir) || !fs.existsSync(sourceAgentsDir)) return;
  const sourceAgents = new Set(
    fs.readdirSync(sourceAgentsDir)
      .filter(f => f.startsWith('gsd-') && f.endsWith('.md'))
  );
  const targetAgents = fs.readdirSync(targetAgentsDir)
    .filter(f => f.startsWith('gsd-') && f.endsWith('.md'));

  for (const agent of targetAgents) {
    if (!sourceAgents.has(agent)) {
      console.log(`  ${yellow}\u26a0  Prefix collision: ${agent} uses gsd- prefix but is not a GSD core agent${reset}`);
      console.log(`  ${yellow}     gsd- prefix is reserved for core routing. Rename to avoid conflicts.${reset}`);
    }
  }
}

// Record of the template hooks already installed, kept beside settings.json.
// It lets a reinstall tell a hook the user edited or deleted from one that
// was never installed, so it re-adds neither.
const HOOK_RECORD = 'gsd-governance-hooks.json';

// Stock template commands replaced by a fix. A settings.json entry that still
// holds the old command exactly (never edited by the user) is upgraded in
// place; an edited one is left alone, like any other edited hook.
//
// The git guards call the shared parser (gsd-tools git-guard <check>), which
// reads the git subcommand instead of grepping the command text, so
// `git -C dir commit` is guarded and a path that merely contains `context/`
// is not blocked. The grep only decides whether node is worth starting. It
// sees the raw JSON payload (a newline is the two characters \n there), so it
// must not test word boundaries: any text with `git` and, later, the
// subcommand passes. The secret scan fails closed if the guard cannot run.
// Keep GUARD_COMMANDS identical to the PreToolUse commands in
// templates/global/settings-hooks.json; a test compares them.
const guardCommand = (sub, check) => `INPUT=$(cat); if printf '%s' "$INPUT" | grep -q 'git.*${sub}'; then T="\${CLAUDE_CONFIG_DIR:-$HOME/.claude}/get-shit-done/bin/gsd-tools.cjs"; [ -f "$T" ] || T="\${CLAUDE_PROJECT_DIR:-.}/.claude/get-shit-done/bin/gsd-tools.cjs"; [ -f "$T" ] || { echo "BLOCKED: gsd git guard is not installed. Reinstall GSD, or remove this hook from settings.json." >&2; exit 2; }; printf '%s' "$INPUT" | node "$T" git-guard ${check}${check === 'secrets' ? ' || exit 2' : ''}; fi`;
const GUARD_COMMANDS = {
  branch: guardCommand('commit', 'branch'),
  'private-files': guardCommand('add', 'private-files'),
  docs: guardCommand('commit', 'docs'),
  secrets: guardCommand('commit', 'secrets'),
  'nested-repos': guardCommand('add', 'nested-repos'),
  'push-clean': guardCommand('push', 'push-clean'),
};
const SECRET_WORDS = ['sk-ant-', 'sk-proj-', 'ghp_', 'hf_', 'api_key', 'API_KEY', 'PRIVATE_KEY', 'SECRET_KEY', 'password'];
const oldSecretScan = (diffArgs) => `INPUT=$(cat); if echo "$INPUT" | grep -q 'git commit'; then SECRETS=$(git diff --cached ${diffArgs} | head -5); if [ -n "$SECRETS" ]; then echo '{"decision":"block","reason":"BLOCKED: Possible secrets/API keys detected in staged files."}' >&2; exit 2; fi; fi`;
const RETIRED_HOOK_COMMANDS = {
  // First form: git diff -S searched for the whole alternation as one literal
  // string, so it never matched.
  [oldSecretScan(`--diff-filter=ACM -S '${SECRET_WORDS.join('\\|')}' 2>/dev/null`)]: GUARD_COMMANDS.secrets,
  // Second form: grep of added lines for a broad word list with no ignore
  // mechanism, so ordinary docs and tests naming "password" were blocked.
  [oldSecretScan(`--no-renames --no-ext-diff --no-textconv --text -U0 --no-color 2>/dev/null | LC_ALL=C tr -d '\\000' | LC_ALL=C awk '/^diff --git /{h=1;next} /^@@ /{h=0;next} !h && /^[+]/' | LC_ALL=C grep -aE '${SECRET_WORDS.join('|')}'`)]: GUARD_COMMANDS.secrets,
  // The six guards that matched the command text by substring: `git -C dir
  // commit` slipped past, and any path containing `context/` was blocked.
  ["INPUT=$(cat); if echo \"$INPUT\" | grep -qE 'git commit' && (git branch --show-current 2>/dev/null | grep -qE '^(main|master)$'); then echo '{\"decision\":\"block\",\"reason\":\"Do not commit directly to main/master. Create a feature branch first: git checkout -b feat/your-feature\"}' >&2; exit 2; fi"]: GUARD_COMMANDS['branch'],
  ["INPUT=$(cat); if echo \"$INPUT\" | grep -qE 'git add.*(state/|context/|\\.DS_Store|__pycache__|outputs/|\\.env[^.]|node_modules)'; then echo '{\"decision\":\"block\",\"reason\":\"Blocked: attempting to stage private/generated files. These should be in .gitignore: state/, context/, .DS_Store, __pycache__/, .env, node_modules/, outputs/\"}' >&2; exit 2; fi"]: GUARD_COMMANDS['private-files'],
  ["INPUT=$(cat); if echo \"$INPUT\" | grep -q 'git commit'; then MISSING=''; [ ! -f CLAUDE.md ] && MISSING=\"$MISSING CLAUDE.md\"; [ ! -f README.md ] && MISSING=\"$MISSING README.md\"; [ ! -f docs/DEVOPS-HANDOFF.md ] && MISSING=\"$MISSING docs/DEVOPS-HANDOFF.md\"; if [ -n \"$MISSING\" ]; then echo \"{\\\"decision\\\": \\\"block\\\", \\\"reason\\\": \\\"Missing required docs:$MISSING. Create them before committing.\\\"}\" >&2; exit 2; fi; fi"]: GUARD_COMMANDS['docs'],
  ["INPUT=$(cat); if echo \"$INPUT\" | grep -q 'git commit' && git rev-parse --git-dir >/dev/null 2>&1; then T=\"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/get-shit-done/bin/gsd-tools.cjs\"; [ -f \"$T\" ] || T=\"${CLAUDE_PROJECT_DIR:-.}/.claude/get-shit-done/bin/gsd-tools.cjs\"; [ -f \"$T\" ] || { echo \"BLOCKED: gsd secret scan is not installed. Reinstall GSD, or remove this hook from settings.json.\" >&2; exit 2; }; node \"$T\" secret-scan --staged >&2 || exit 2; fi"]: GUARD_COMMANDS['secrets'],
  ["INPUT=$(cat); if echo \"$INPUT\" | grep -q 'git add'; then NESTED=$(find . -mindepth 2 -maxdepth 3 -name '.git' -type d 2>/dev/null | head -3); if [ -n \"$NESTED\" ]; then echo '{\"decision\":\"block\",\"reason\":\"WARNING: Nested .git directories found. Remove with rm -rf path/.git\"}' >&2; exit 2; fi; fi"]: GUARD_COMMANDS['nested-repos'],
  ["INPUT=$(cat); if echo \"$INPUT\" | grep -q 'git push'; then DIRTY=$(git status --porcelain 2>/dev/null | wc -l | tr -d ' '); if [ \"$DIRTY\" -gt 0 ]; then echo \"{\\\"decision\\\": \\\"block\\\", \\\"reason\\\": \\\"$DIRTY uncommitted files. Commit before pushing.\\\"}\" >&2; exit 2; fi; fi"]: GUARD_COMMANDS['push-clean'],
};

// Upgrade retired stock commands in settings to their fixed form.
function upgradeRetiredHooks(settings) {
  let upgraded = false;
  for (const entries of Object.values(settings.hooks || {})) {
    for (const entry of entries) {
      for (const h of entry.hooks || []) {
        if (h.command && Object.hasOwn(RETIRED_HOOK_COMMANDS, h.command)) {
          h.command = RETIRED_HOOK_COMMANDS[h.command];
          upgraded = true;
        }
      }
    }
  }
  return upgraded;
}

// Every command a governance template has shipped: the current template plus
// the retired stock commands.
function stockHookCommands() {
  const stock = new Set([...Object.values(GUARD_COMMANDS), ...Object.keys(RETIRED_HOOK_COMMANDS)]);
  const templatePath = path.join(__dirname, '..', '..', 'governance', 'templates', 'global', 'settings-hooks.json');
  try {
    for (const entries of Object.values(JSON.parse(fs.readFileSync(templatePath, 'utf8')).hooks || {})) {
      for (const entry of entries) for (const h of entry.hooks || []) if (h.command) stock.add(h.command);
    }
  } catch (e) {
    console.log(`  ${yellow}⚠${reset}  Governance hook template not readable; only known retired hooks are removed from settings.json`);
  }
  return stock;
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// Record keys the entry had under its retired commands. A hook recorded as
// installed in an old form, then edited or deleted by the user, is not
// re-added in its new form.
function retiredKeys(event, entry) {
  const hooks = entry.hooks || [];
  if (hooks.length !== 1) return [];
  return Object.keys(RETIRED_HOOK_COMMANDS)
    .filter(old => RETIRED_HOOK_COMMANDS[old] === hooks[0].command)
    .map(old => hookKey(event, { hooks: [{ command: old }] }));
}

function hookKey(event, entry) {
  const commands = (entry.hooks || []).map(h => h.command || '').join('\n');
  return crypto.createHash('sha256').update(`${event}\n${commands}`).digest('hex');
}

/**
 * Merge governance hooks/permissions JSON into existing settings.json.
 * Additive only — never overwrites existing hooks or permissions.
 * Idempotent: running twice produces the same result (write-once contract).
 * A template hook is installed once: if the user later edits or deletes it,
 * a reinstall leaves it that way.
 */
function mergeGovernanceJson(settingsPath, governanceJsonPath, label) {
  if (!fs.existsSync(governanceJsonPath)) return false;

  const governance = JSON.parse(fs.readFileSync(governanceJsonPath, 'utf8'));
  const settings = readSettings(settingsPath);
  let changed = upgradeRetiredHooks(settings);

  const recordPath = path.join(path.dirname(settingsPath), HOOK_RECORD);
  const hasRecord = fs.existsSync(recordPath);
  const record = hasRecord ? JSON.parse(fs.readFileSync(recordPath, 'utf8')) : {};
  const installed = new Set(record.installed || []);
  // Is any template hook still in settings exactly as installed? If none is
  // (settings reset or replaced), the record is stale and this is a fresh
  // install: every template hook is added again.
  const stockHookPresent = Object.entries(governance.hooks || {}).some(([event, entries]) =>
    entries.some(entry => (entry.hooks || []).some(h => h.command && isHookRegistered(settings, event, h.command)))
  );
  if (!stockHookPresent) installed.clear();
  // ponytail: an install from before this record existed is recognised by a
  // stock hook still in settings; it is then treated as having every current
  // template hook, so one new in this template is not added. Each skipped hook
  // gets a warning that its protection is not active.
  const isUnrecordedInstall = !hasRecord && stockHookPresent;

  // Merge hooks — add new event arrays, append to existing
  if (governance.hooks) {
    if (!settings.hooks) settings.hooks = {};
    for (const [event, entries] of Object.entries(governance.hooks)) {
      if (!settings.hooks[event]) settings.hooks[event] = [];
      // Write-once registration: skip if exact command already exists
      for (const entry of entries) {
        const key = hookKey(event, entry);
        const commands = (entry.hooks || []).map(h => h.command || '').filter(Boolean);
        const isDuplicate = commands.length > 0 && commands.every(cmd =>
          isHookRegistered(settings, event, cmd)
        );
        if (isDuplicate) {
          const hookName = commands[0] ? path.basename(commands[0].replace(/"/g, '')) : 'unknown';
          console.log(`  ${yellow}⚠${reset}  Hook already registered for ${event}: ${hookName} — skipping (write-once)`);
        } else if (installed.has(key) || isUnrecordedInstall || retiredKeys(event, entry).some(k => installed.has(k))) {
          const summary = (entry.hooks || []).map(h => h.command || h.prompt || '').join(' ').replace(/\s+/g, ' ').slice(0, 70);
          console.log(`  ${yellow}⚠${reset}  ${event} governance hook not active: edited or removed in settings.json, so it was not re-added.`);
          console.log(`     ${dim}${summary}...${reset}`);
          console.log(`     ${dim}To restore it, copy it from ${governanceJsonPath}${reset}`);
        } else {
          settings.hooks[event].push(entry);
          changed = true;
        }
        installed.add(key);
      }
    }
  }

  // Merge permissions — append rules without duplicating. The rules this
  // install added are recorded, so uninstall removes those and never a rule
  // the user already had.
  const addedRules = {};
  if (governance.permissions) {
    if (!settings.permissions) settings.permissions = {};
    for (const [key, rules] of Object.entries(governance.permissions)) {
      if (Array.isArray(rules)) {
        if (!settings.permissions[key]) settings.permissions[key] = [];
        for (const rule of rules) {
          if (!settings.permissions[key].includes(rule)) {
            settings.permissions[key].push(rule);
            (addedRules[key] = addedRules[key] || []).push(rule);
            changed = true;
          }
        }
      }
    }
  }

  if (changed) {
    writeSettings(settingsPath, validateHookFields(settings));
  }
  if (governance.hooks) record.installed = [...installed].sort();
  for (const [key, rules] of Object.entries(addedRules)) {
    if (!record.permissions) record.permissions = {};
    record.permissions[key] = [...new Set([...(record.permissions[key] || []), ...rules])];
  }
  if (governance.hooks || Object.keys(addedRules).length > 0) {
    fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');
  }
  return changed;
}

/**
 * Install governance layer: CLAUDE.md template, context docs, hooks, permissions.
 * Only runs for Claude Code runtime.
 */
function installGovernance(targetDir, src, isGlobal) {
  const governanceSrc = path.join(src, 'governance');
  if (!fs.existsSync(governanceSrc)) {
    console.log(`  ${yellow}⚠${reset}  Governance directory not found in package — skipping`);
    return ['governance/ (package source missing)'];
  }

  console.log(`\n  ${cyan}Installing governance layer...${reset}`);

  // Path model (fix 2b): CLAUDE.md + context are memory files that must sit
  // beside the runtime's memory root. For a GLOBAL install that root is
  // targetDir itself (~/.claude/CLAUDE.md — the path Claude Code actually
  // reads; the old ~/CLAUDE.md was never loaded). For a LOCAL install it is
  // the project root (./CLAUDE.md), so keep those two at the parent. settings
  // ALWAYS lives inside the config dir (targetDir/settings.json) — writing it
  // to the parent (~/settings.json) meant the governance hooks/permissions
  // never loaded.
  const memoryBase = isGlobal ? targetDir : path.dirname(targetDir);
  const settingsPath = path.join(targetDir, 'settings.json');
  const missing = [];

  // 1. Copy CLAUDE.md — never clobber an existing customized file.
  //    The old backup-then-overwrite contract replaced the user's global
  //    CLAUDE.md with the template on EVERY install run and minted unbounded
  //    CLAUDE.md.backup.<ts> files (2026-07-16: 122 of them, 20 install
  //    bursts). New contract: no file → install template; file identical to
  //    template → no-op; file differs → preserve it and say so. Template
  //    changes are adopted deliberately by diffing, not by force.
  const claudeMdSrc = path.join(governanceSrc, 'templates', 'global', 'CLAUDE.md');
  const claudeMdDest = path.join(memoryBase, 'CLAUDE.md');
  if (fs.existsSync(claudeMdSrc)) {
    fs.mkdirSync(memoryBase, { recursive: true });
    if (!fs.existsSync(claudeMdDest)) {
      fs.copyFileSync(claudeMdSrc, claudeMdDest);
      console.log(`  ${green}✓${reset} Installed CLAUDE.md`);
    } else if (fs.readFileSync(claudeMdDest, 'utf8') === fs.readFileSync(claudeMdSrc, 'utf8')) {
      console.log(`  ${dim}  CLAUDE.md already matches template — skipped${reset}`);
    } else {
      console.log(`  ${yellow}⚠${reset}  Existing CLAUDE.md preserved (differs from template). Adopt template changes manually: diff "${claudeMdDest}" "${claudeMdSrc}"`);
    }
  } else {
    missing.push('governance CLAUDE.md template');
  }

  // 2. Copy context reference docs (co-located with CLAUDE.md so its
  //    @context/... imports resolve). Never clobber a guide the user edited:
  //    a guide is written when it is missing, or when it still holds exactly
  //    what a previous install wrote (its hash is in the record), so an
  //    unedited guide follows template changes. Anything else is kept.
  //    ponytail: an install from before guides were recorded has no hash, so
  //    a guide that differs from the current template is kept there too (an
  //    old stock guide cannot be told from an edited one). Delete the file
  //    and reinstall to adopt the template.
  const contextSrc = path.join(governanceSrc, 'templates', 'context');
  const contextDest = path.join(memoryBase, 'context');
  const recordPath = path.join(targetDir, HOOK_RECORD);
  let recordedGuides = {};
  try { recordedGuides = JSON.parse(fs.readFileSync(recordPath, 'utf8')).context || {}; } catch (e) { /* no record */ }
  const guideHashes = {};
  if (fs.existsSync(contextSrc)) {
    fs.mkdirSync(contextDest, { recursive: true });
    const contextFiles = fs.readdirSync(contextSrc).filter(f => f.endsWith('.md'));
    let written = 0;
    for (const file of contextFiles) {
      const template = fs.readFileSync(path.join(contextSrc, file));
      const destPath = path.join(contextDest, file);
      const current = fs.existsSync(destPath) ? fs.readFileSync(destPath) : null;
      if (current && !current.equals(template) && sha256(current) !== recordedGuides[file]) {
        console.log(`  ${yellow}⚠${reset}  Kept ${destPath} (differs from the governance template)`);
        if (recordedGuides[file]) guideHashes[file] = recordedGuides[file];
        continue;
      }
      if (!current || !current.equals(template)) {
        fs.writeFileSync(destPath, template);
        written++;
      }
      guideHashes[file] = sha256(template);
    }
    console.log(`  ${green}✓${reset} Installed ${written} of ${contextFiles.length} context reference docs`);
  } else {
    missing.push('governance context docs');
  }

  // 3. Merge hooks into settings.json
  const hooksJsonSrc = path.join(governanceSrc, 'templates', 'global', 'settings-hooks.json');
  if (fs.existsSync(hooksJsonSrc)) {
    const merged = mergeGovernanceJson(settingsPath, hooksJsonSrc, 'governance hooks');
    if (merged) {
      console.log(`  ${green}✓${reset} Merged governance hooks into settings.json`);
    } else {
      console.log(`  ${dim}  Governance hooks already present — skipped${reset}`);
    }
  } else {
    // The branch-protection / staged-secrets / private-file / docs gates all
    // live in settings-hooks.json — a missing template silently drops every
    // one of them. Record it instead of reporting success (fix 2a).
    missing.push('governance hooks (settings-hooks.json)');
  }

  // 4. Merge permissions into settings.json
  const permJsonSrc = path.join(governanceSrc, 'templates', 'global', 'settings-permissions.json');
  if (fs.existsSync(permJsonSrc)) {
    const merged = mergeGovernanceJson(settingsPath, permJsonSrc, 'governance permissions');
    if (merged) {
      console.log(`  ${green}✓${reset} Merged governance permissions into settings.json`);
    } else {
      console.log(`  ${dim}  Governance permissions already present — skipped${reset}`);
    }
  } else {
    missing.push('governance permissions (settings-permissions.json)');
  }

  // Record the guide hashes last: the hook merge above reads "no record file"
  // as an install from before the record existed.
  if (Object.keys(guideHashes).length > 0) {
    let record = {};
    try { record = JSON.parse(fs.readFileSync(recordPath, 'utf8')); } catch (e) { /* no record */ }
    record.context = guideHashes;
    fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');
  }

  if (missing.length > 0) {
    console.log(`\n  ${yellow}⚠  Governance did NOT fully install.${reset} Missing: ${missing.join(', ')}`);
    console.log(`  ${yellow}   The corresponding protections are NOT active.${reset}`);
  }
  return missing;
}

/**
 * Register governance plugins in settings.json.
 * Adds plugin directories as local marketplace entries.
 */
function installGovernancePlugins(targetDir, src) {
  const pluginsSrc = path.join(src, 'plugins');
  if (!fs.existsSync(pluginsSrc)) {
    console.log(`  ${yellow}⚠${reset}  Plugins directory not found in package — skipping`);
    return;
  }

  // Copy plugins to target
  const pluginsDest = path.join(targetDir, 'plugins');
  fs.mkdirSync(pluginsDest, { recursive: true });

  const pluginDirs = fs.readdirSync(pluginsSrc, { withFileTypes: true })
    .filter(e => e.isDirectory());

  for (const dir of pluginDirs) {
    const destDir = path.join(pluginsDest, dir.name);
    copyDirRecursive(path.join(pluginsSrc, dir.name), destDir);
  }

  console.log(`  ${green}✓${reset} Installed ${pluginDirs.length} governance plugins (${pluginDirs.map(d => d.name).join(', ')})`);
}

/**
 * Recursively copy a directory.
 */
function copyDirRecursive(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Scaffold project structure for GSD + governance.
 */
function scaffoldProject(cwd) {
  console.log(`\n  ${cyan}Scaffolding project structure...${reset}`);

  const dirs = [
    '.planning/phases',
    'tasks',
    'context',
    '.claude/agents',
    'docs',
  ];

  let created = 0;
  for (const dir of dirs) {
    const fullPath = path.join(cwd, dir);
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(fullPath, { recursive: true });
      created++;
    }
  }

  // Create tasks/lessons.md if not exists
  const lessonsPath = path.join(cwd, 'tasks', 'lessons.md');
  if (!fs.existsSync(lessonsPath)) {
    fs.writeFileSync(lessonsPath, `# Lessons

## Active Rules

### Seed Rules
- [Config]: Never modify shared config files without checking downstream consumers.
- [Scope]: If a "quick fix" requires 3+ files, it is not quick. Re-plan.
- [Testing]: Run the full test suite, not just tests for the changed module.
- [Dependencies]: Never add dependencies without explicit user approval.
- [Data]: Never delete production data, migrations, or seed data without approval.

### Learned Rules
<!-- Added during sessions when corrections occur -->

## Archived
<!-- Rules that no longer apply -->
`);
    console.log(`  ${green}✓${reset} Created tasks/lessons.md`);
  }

  console.log(`  ${green}✓${reset} Scaffolded ${created} directories`);
}

/**
 * Remove governance files during uninstall.
 */
function uninstallGovernance(targetDir) {
  // Install now places CLAUDE.md/context under targetDir for global installs
  // and under the parent (project root) for local ones (fix 2b). Uninstall does
  // not know isGlobal, so scan BOTH candidate bases — every removal below is
  // guarded by content (CLAUDE.md and context guides are removed only when
  // they still hold what GSD wrote) so checking both is safe and also cleans
  // up legacy (pre-fix) installs.
  const memoryBases = [targetDir, path.dirname(targetDir)];

  const recordPath = path.join(targetDir, HOOK_RECORD);
  let recordedRules = {};
  let recordedGuides = {};
  try {
    const record = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    recordedRules = record.permissions || {};
    recordedGuides = record.context || {};
  } catch (e) { /* no record */ }
  fs.rmSync(recordPath, { force: true });

  // Remove governance CLAUDE.md only if it is byte-identical to the template.
  // Install never overwrites a customized CLAUDE.md, so uninstall must never
  // delete one either: a content signature matched user-edited global files.
  const templatePath = path.join(__dirname, '..', '..', 'governance', 'templates', 'global', 'CLAUDE.md');
  const template = fs.existsSync(templatePath) ? fs.readFileSync(templatePath) : null;
  for (const base of memoryBases) {
    const claudeMdPath = path.join(base, 'CLAUDE.md');
    if (!fs.existsSync(claudeMdPath)) continue;
    if (template && fs.readFileSync(claudeMdPath).equals(template)) {
      fs.unlinkSync(claudeMdPath);
      console.log(`  ${green}✓${reset} Removed governance CLAUDE.md`);
    } else {
      console.log(`  ${yellow}⚠${reset}  Kept ${claudeMdPath} (differs from the governance template)`);
    }
  }

  // Remove a context guide only if it still holds what GSD wrote: the current
  // template, or the content a previous install recorded. A same-named file
  // that differs (edited, or never ours) is kept.
  const contextTemplates = path.join(__dirname, '..', '..', 'governance', 'templates', 'context');
  let templateGuides = [];
  try { templateGuides = fs.readdirSync(contextTemplates).filter(f => f.endsWith('.md')); } catch (e) { /* package templates not readable */ }
  const guideNames = [...new Set([...templateGuides, ...Object.keys(recordedGuides)])];
  for (const base of memoryBases) {
    const contextDir = path.join(base, 'context');
    if (!fs.existsSync(contextDir)) continue;
    let removed = 0;
    for (const file of guideNames) {
      // Names come from the record file too: never follow one out of context/.
      if (path.basename(file) !== file) continue;
      const filePath = path.join(contextDir, file);
      // Names come from the record file: anything that is not a readable
      // regular file ("..", a directory) is not a guide.
      let current;
      try {
        if (!fs.statSync(filePath).isFile()) continue;
        current = fs.readFileSync(filePath);
      } catch (e) { continue; }
      const isTemplate = templateGuides.includes(file) && current.equals(fs.readFileSync(path.join(contextTemplates, file)));
      if (isTemplate || sha256(current) === recordedGuides[file]) {
        fs.unlinkSync(filePath);
        removed++;
      } else {
        console.log(`  ${yellow}⚠${reset}  Kept ${filePath} (differs from the governance template)`);
      }
    }
    // Remove context dir if empty
    try {
      if (fs.readdirSync(contextDir).length === 0) fs.rmdirSync(contextDir);
    } catch { /* ignore */ }
    if (removed > 0) console.log(`  ${green}✓${reset} Removed ${removed} governance context doc${removed === 1 ? '' : 's'}`);
  }

  // Remove ONLY the GSD-owned plugin subdirs — never the whole plugins/ dir.
  // For a global install targetDir is ~/.claude, so plugins/ is Claude Code's
  // native plugin store (repos/, config.json, cache/, other marketplaces).
  // Wiping it recursively destroyed all of that. Mirror the install-time
  // enumeration (installGovernancePlugins copies each subdir of the package
  // plugins/ into targetDir/plugins/<name>) and remove only those names.
  const pluginsDir = path.join(targetDir, 'plugins');
  if (fs.existsSync(pluginsDir)) {
    let gsdPluginNames;
    const pkgPluginsSrc = path.join(__dirname, '..', '..', 'plugins');
    try {
      gsdPluginNames = fs.readdirSync(pkgPluginsSrc, { withFileTypes: true })
        .filter(e => e.isDirectory())
        .map(e => e.name);
    } catch {
      // Package plugins dir not resolvable at uninstall — fall back to the
      // known constant list rather than touching anything we didn't install.
      gsdPluginNames = ['claude-code-factory', 'claude-mcp-ecosystem'];
    }
    let removed = 0;
    for (const name of gsdPluginNames) {
      const dir = path.join(pluginsDir, name);
      if (fs.existsSync(dir)) {
        try {
          fs.rmSync(dir, { recursive: true });
          removed++;
        } catch (e) {
          console.log(`  ${yellow}⚠${reset} Could not remove plugin ${name}: ${e.message}`);
        }
      }
    }
    if (removed > 0) {
      console.log(`  ${green}✓${reset} Removed ${removed} governance plugin${removed === 1 ? '' : 's'} (${gsdPluginNames.join(', ')})`);
    }
  }

  // Clean up governance hooks from settings.json. Install writes settings to
  // targetDir/settings.json (fix 2b); scan the legacy parent location too so
  // pre-fix installs are also cleaned.
  const settingsPaths = [
    path.join(targetDir, 'settings.json'),
    path.join(path.dirname(targetDir), 'settings.json'),
  ];
  const stock = stockHookCommands();
  for (const settingsPath of settingsPaths) {
    if (!fs.existsSync(settingsPath)) continue;
    let settings = readSettings(settingsPath);
    let settingsModified = false;

    // Remove governance hooks still exactly as shipped (current template or a
    // retired stock command). A hook the user edited is theirs and stays.
    if (settings.hooks) {
      for (const eventName of Object.keys(settings.hooks)) {
        if (!Array.isArray(settings.hooks[eventName])) continue;
        const before = settings.hooks[eventName].length;
        settings.hooks[eventName] = settings.hooks[eventName].filter(entry =>
          !(Array.isArray(entry.hooks) && entry.hooks.length > 0 &&
            entry.hooks.every(h => stock.has(h.command)))
        );
        if (settings.hooks[eventName].length < before) {
          settingsModified = true;
        }
        if (settings.hooks[eventName].length === 0) {
          delete settings.hooks[eventName];
        }
      }
      if (Object.keys(settings.hooks).length === 0) {
        delete settings.hooks;
      }
    }

    // Remove the permission rules the install recorded adding. The record
    // sits beside targetDir/settings.json, so the legacy parent is left alone.
    if (settingsPath === settingsPaths[0] && settings.permissions) {
      for (const [key, rules] of Object.entries(recordedRules)) {
        if (!Array.isArray(settings.permissions[key])) continue;
        const kept = settings.permissions[key].filter(rule => !rules.includes(rule));
        if (kept.length < settings.permissions[key].length) settingsModified = true;
        if (kept.length > 0) settings.permissions[key] = kept;
        else delete settings.permissions[key];
      }
      if (Object.keys(settings.permissions).length === 0) delete settings.permissions;
    }

    if (settingsModified) {
      writeSettings(settingsPath, settings);
      console.log(`  ${green}✓${reset} Removed governance hooks and permissions from settings.json`);
    }
  }
}

module.exports = {
  GUARD_COMMANDS,
  validateGsdPrefixAgents,
  mergeGovernanceJson,
  installGovernance,
  installGovernancePlugins,
  copyDirRecursive,
  scaffoldProject,
  uninstallGovernance,
};
