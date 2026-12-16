const fs = require('fs');
const path = require('path');
const { green, reset } = require('../colors');
const { installCodexConfig, stripGsdFromCodexConfig } = require('../codex-config');
const { GSD_HOOK_MARKER, hasEnabledCodexHooksFeature } = require('../codex-hooks-feature');
const { convertClaudeAgentToCodexAgent } = require('../converters/codex');
const { copyCommandsAsCodexSkills } = require('../copy');
const { installPayload, installPrefixedSkills, noSettingsResult } = require('../install-steps');
const { getTomlLineRecords } = require('../toml');
const { detectLineEnding } = require('../toml-lexer');
const { removeGsdFiles, removeSharedArtifacts, removeSkillDirs } = require('../uninstall-steps');

const UPDATE_HOOK = 'get-shit-done/hooks/gsd-check-update.cjs';
const PROFILE = {
  convertAgent: content => convertClaudeAgentToCodexAgent(content),
  installUpdateHook(ctx) {
    // Stage just the stamped bundle, without changing the host's package.json.
    const src = path.join(ctx.src, 'hooks', 'dist', 'gsd-check-update.js');
    const dest = path.join(ctx.targetDir, UPDATE_HOOK);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  },
};

function updateCommand(targetDir) {
  const script = path.resolve(targetDir, UPDATE_HOOK);
  // Codex runs the command through a shell. TOML escaping is separate.
  if (process.platform === 'win32') return 'node "' + script.replace(/\\/g, '/') + '"';
  return "node '" + script.replace(/'/g, "'\"'\"'") + "'";
}

/** Keep an existing hooks.json layer in one format. Never replace malformed user data. */
function updateHooksJson(targetDir, enabled) {
  const file = path.join(targetDir, 'hooks.json');
  const original = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '{"hooks":{}}';
  const data = JSON.parse(original);
  const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!isObject(data) || ('hooks' in data && !isObject(data.hooks)) ||
      (data.hooks && 'SessionStart' in data.hooks && !Array.isArray(data.hooks.SessionStart))) {
    throw new Error('Invalid Codex hooks.json. Expected hooks.SessionStart to be an array.');
  }
  const groups = data.hooks?.SessionStart || [];
  const command = updateCommand(targetDir);
  const owned = hook => hook?.type === 'command' && hook.command === command;
  const hasHook = groups.some(group => Array.isArray(group?.hooks) && group.hooks.some(owned));
  if (enabled === hasHook) return;

  if (enabled) {
    data.hooks ??= {};
    data.hooks.SessionStart = [...groups, { hooks: [{ type: 'command', command }] }];
  } else {
    data.hooks.SessionStart = groups.filter(group => {
      if (!Array.isArray(group?.hooks) || !group.hooks.some(owned)) return true;
      group.hooks = group.hooks.filter(hook => !owned(hook));
      return group.hooks.length > 0;
    });
    if (!data.hooks.SessionStart.length) delete data.hooks.SessionStart;
  }
  const eol = detectLineEnding(original);
  fs.writeFileSync(file, JSON.stringify(data, null, 2).replace(/\n/g, eol) + eol);
}

function configureCodexHooks(targetDir) {
  const configPath = path.join(targetDir, 'config.toml');
  const content = fs.readFileSync(configPath, 'utf8');
  const enabled = hasEnabledCodexHooksFeature(content);
  // Legacy [[hooks]] and inline arrays cannot be extended with a nested TOML table.
  const useJson = fs.existsSync(path.join(targetDir, 'hooks.json')) ||
    getTomlLineRecords(content).some(({ tableHeader, tablePath, keySegments }) =>
      (tableHeader?.array && tableHeader.path === 'hooks') ||
      (tablePath === null && keySegments?.[0] === 'hooks') ||
      (tablePath === 'hooks' && keySegments?.[0] === 'SessionStart')
    );
  if (useJson) {
    updateHooksJson(targetDir, enabled);
  } else if (enabled) {
    const block = [
      '', GSD_HOOK_MARKER, '[[hooks.SessionStart]]', '[[hooks.SessionStart.hooks]]',
      'type = "command"', 'command = ' + JSON.stringify(updateCommand(targetDir)), '',
    ];
    fs.appendFileSync(configPath, block.join(detectLineEnding(content)));
  }
  if (enabled) {
    console.log('  ' + green + '✓' + reset + ' Configured Codex SessionStart. Review trust in /hooks.');
  } else {
    console.log('  Skipped SessionStart. Existing Codex feature settings were preserved.');
  }
}

function install(ctx) {
  installPrefixedSkills(ctx, copyCommandsAsCodexSkills);
  installPayload(ctx, PROFILE);

  // Generate Codex config.toml and per-agent .toml files
  const agentCount = installCodexConfig(ctx.targetDir, path.join(ctx.src, 'agents'));
  console.log(`  ${green}✓${reset} Generated config.toml with ${agentCount} agent roles`);
  console.log(`  ${green}✓${reset} Generated ${agentCount} agent .toml config files`);

  configureCodexHooks(ctx.targetDir);
  return noSettingsResult(ctx);
}

/**
 * Remove GSD agent .toml config files and the GSD sections of config.toml
 */
function removeCodexConfig(ctx) {
  const codexAgentsDir = path.join(ctx.targetDir, 'agents');
  if (fs.existsSync(codexAgentsDir)) {
    const tomlCount = removeGsdFiles(codexAgentsDir, '.toml');
    if (tomlCount > 0) {
      ctx.removedCount++;
      console.log(`  ${green}✓${reset} Removed ${tomlCount} agent .toml configs`);
    }
  }

  // Codex: clean GSD sections from config.toml
  const configPath = path.join(ctx.targetDir, 'config.toml');
  if (fs.existsSync(configPath)) {
    const content = fs.readFileSync(configPath, 'utf8');
    const cleaned = stripGsdFromCodexConfig(content);
    if (cleaned === null) {
      // File is empty after stripping — delete it
      fs.unlinkSync(configPath);
      ctx.removedCount++;
      console.log(`  ${green}✓${reset} Removed config.toml (was GSD-only)`);
    } else if (cleaned !== content) {
      fs.writeFileSync(configPath, cleaned);
      ctx.removedCount++;
      console.log(`  ${green}✓${reset} Cleaned GSD sections from config.toml`);
    }
  }
}

function uninstall(ctx) {
  updateHooksJson(ctx.targetDir, false);
  fs.rmSync(path.join(ctx.targetDir, 'cache', 'gsd-update-check.json'), { force: true });
  removeSkillDirs(ctx);
  removeCodexConfig(ctx);
  removeSharedArtifacts(ctx);
}

module.exports = { install, uninstall };
