#!/usr/bin/env node
// gsd-hook-version: {{GSD_VERSION}}
// Check for GSD updates in background, write result to cache
// Called by SessionStart hook - runs once per session

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const homeDir = os.homedir();
const cwd = process.cwd();

// Detect runtime config directory (supports Claude, OpenCode, Gemini)
// Respects CLAUDE_CONFIG_DIR for custom config directory setups
function detectConfigDir(baseDir) {
  // Check env override first (supports multi-account setups)
  const envDir = process.env.CLAUDE_CONFIG_DIR;
  if (envDir && fs.existsSync(path.join(envDir, 'get-shit-done', 'VERSION'))) {
    return envDir;
  }
  for (const dir of ['.config/opencode', '.opencode', '.gemini', '.claude']) {
    if (fs.existsSync(path.join(baseDir, dir, 'get-shit-done', 'VERSION'))) {
      return path.join(baseDir, dir);
    }
  }
  return envDir || path.join(baseDir, '.claude');
}

// Codex runs the installed CommonJS hook with the session's working directory.
// A local install and a custom CODEX_HOME must each use their own VERSION and cache.
const codexDir = path.basename(__filename) === 'gsd-check-update.cjs'
  ? path.resolve(__dirname, '../..')
  : null;
const globalConfigDir = codexDir || detectConfigDir(homeDir);
const projectConfigDir = codexDir || detectConfigDir(cwd);
const cacheDir = path.join(globalConfigDir, 'cache');
const cacheFile = path.join(cacheDir, 'gsd-update-check.json');

// VERSION file locations (check project first, then global)
const projectVersionFile = path.join(projectConfigDir, 'get-shit-done', 'VERSION');
const globalVersionFile = path.join(globalConfigDir, 'get-shit-done', 'VERSION');

// Ensure cache directory exists
if (!fs.existsSync(cacheDir)) {
  fs.mkdirSync(cacheDir, { recursive: true });
}

// Run check in background (spawn background process, windowsHide prevents console flash)
const child = spawn(process.execPath, ['-e', `
  const fs = require('fs');
  const path = require('path');

  const cacheFile = ${JSON.stringify(cacheFile)};
  const projectVersionFile = ${JSON.stringify(projectVersionFile)};
  const globalVersionFile = ${JSON.stringify(globalVersionFile)};

  // Check project directory first (local install), then global
  let installed = '0.0.0';
  let configDir = '';
  try {
    if (fs.existsSync(projectVersionFile)) {
      installed = fs.readFileSync(projectVersionFile, 'utf8').trim();
      configDir = path.dirname(path.dirname(projectVersionFile));
    } else if (fs.existsSync(globalVersionFile)) {
      installed = fs.readFileSync(globalVersionFile, 'utf8').trim();
      configDir = path.dirname(path.dirname(globalVersionFile));
    }
  } catch (e) {}

  // Check for stale hooks — compare hook version headers against installed VERSION
  // Claude-family installs put hooks in configDir/hooks/ (installHooks). Codex gets
  // only this update hook, inside get-shit-done/hooks/; its top-level hooks/ is the user's.
  let staleHooks = [];
  if (configDir) {
    const hooksDir = ${JSON.stringify(Boolean(codexDir))}
      ? path.join(configDir, 'get-shit-done', 'hooks')
      : path.join(configDir, 'hooks');
    try {
      if (fs.existsSync(hooksDir)) {
        const hookFiles = fs.readdirSync(hooksDir).filter(f => f.startsWith('gsd-') && (f.endsWith('.js') || f.endsWith('.cjs')));
        for (const hookFile of hookFiles) {
          try {
            const content = fs.readFileSync(path.join(hooksDir, hookFile), 'utf8');
            const versionMatch = content.match(/\\/\\/ gsd-hook-version:\\s*(.+)/);
            if (versionMatch) {
              const hookVersion = versionMatch[1].trim();
              if (hookVersion !== installed && !hookVersion.includes('{{')) {
                staleHooks.push({ file: hookFile, hookVersion, installedVersion: installed });
              }
            } else {
              // No version header at all — definitely stale (pre-version-tracking)
              staleHooks.push({ file: hookFile, hookVersion: 'unknown', installedVersion: installed });
            }
          } catch (e) {}
        }
      }
    } catch (e) {}
  }

  // Update source is the clone this was installed from (recorded in
  // get-shit-done/SOURCE); GSD_UPDATE_SOURCE (path to a package.json)
  // overrides. The registry is never queried: it is a different lineage and
  // installing from it would overwrite the fork (tasks/lessons.md [Distribution]).
  let latest = null;
  let source = 'unknown';
  let commitChanged = false;
  try {
    let pkgFile = process.env.GSD_UPDATE_SOURCE;
    if (!pkgFile && configDir) {
      const gsdDir = path.join(configDir, 'get-shit-done');
      const clone = fs.readFileSync(path.join(gsdDir, 'SOURCE'), 'utf8').trim();
      // A project-local SOURCE is a file a cloned repo can ship, so accept
      // only an absolute local path: no relative paths, no network shares.
      // Two leading separators in any mix (//, two backslashes, or one of each) is a share.
      const isSep = (c) => c === '/' || c === String.fromCharCode(92);
      const isShare = isSep(clone[0]) && isSep(clone[1]);
      if (path.isAbsolute(clone) && !isShare) {
        pkgFile = path.join(clone, 'package.json');
        // Version numbers rarely change in a fork, so also compare the
        // commit the install was made from with the clone's current HEAD.
        try {
          const installedCommit = fs.readFileSync(path.join(gsdDir, 'SOURCE_COMMIT'), 'utf8').trim();
          const head = require('child_process')
            .execFileSync('git', ['-C', clone, 'rev-parse', 'HEAD'], { cwd: path.dirname(process.execPath), encoding: 'utf8', timeout: 5000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
            .trim();
          commitChanged = Boolean(installedCommit) && Boolean(head) && installedCommit !== head;
        } catch (e) {}
      }
    }
    const v = JSON.parse(fs.readFileSync(pkgFile, 'utf8')).version;
    if (v) { latest = String(v).trim(); source = 'fork'; }
  } catch (e) {}

  const result = {
    update_available: Boolean(latest) && (installed !== latest || commitChanged),
    installed,
    latest: latest || 'unknown',
    source,
    checked: Math.floor(Date.now() / 1000),
    stale_hooks: staleHooks.length > 0 ? staleHooks : undefined
  };

  fs.writeFileSync(cacheFile, JSON.stringify(result));
`], {
  stdio: 'ignore',
  windowsHide: true,
  detached: true  // Required on Windows for proper process detachment
});

child.unref();
