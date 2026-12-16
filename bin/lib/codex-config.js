const fs = require('fs');
const path = require('path');
const { GSD_CODEX_MARKER, stripManagedCodexMarkers } = require('./codex-hooks-feature');
const { extractFrontmatterAndBody, extractFrontmatterField, toSingleLine } = require('./converters/shared');
const { detectLineEnding } = require('./toml-lexer');
const { getTomlLineRecords, getTomlTableSections, removeContentRanges } = require('./toml');

const CODEX_AGENT_SANDBOX = {
  'gsd-executor': 'workspace-write',
  'gsd-planner': 'workspace-write',
  'gsd-research-orchestrator': 'workspace-write',
  'gsd-research-synthesizer': 'workspace-write',
  'gsd-verifier': 'workspace-write',
  'gsd-codebase-mapper': 'workspace-write',
  'gsd-roadmapper': 'workspace-write',
  'gsd-debugger': 'workspace-write',
  'gsd-ui-auditor': 'workspace-write',
  'gsd-ui-researcher': 'workspace-write',
  'gsd-advisor-researcher': 'read-only',
  'gsd-assumptions-analyzer': 'read-only',
  'gsd-ui-checker': 'read-only',
  'gsd-user-profiler': 'read-only',
  'gsd-validator-hub': 'read-only',
  'gsd-dependency-auditor': 'workspace-write',
  'gsd-ecosystem-auditor': 'read-only',
};

/**
 * Generate a per-agent .toml config file for Codex.
 * Sets required agent metadata, sandbox_mode, and developer_instructions
 * from the agent markdown content.
 */
function generateCodexAgentToml(agentName, agentContent) {
  const sandboxMode = CODEX_AGENT_SANDBOX[agentName] || 'read-only';
  const { frontmatter, body } = extractFrontmatterAndBody(agentContent);
  const frontmatterText = frontmatter || '';
  const resolvedName = extractFrontmatterField(frontmatterText, 'name') || agentName;
  const resolvedDescription = toSingleLine(
    extractFrontmatterField(frontmatterText, 'description') || `GSD agent ${resolvedName}`
  );
  const instructions = body.trim();

  const lines = [
    `name = ${JSON.stringify(resolvedName)}`,
    `description = ${JSON.stringify(resolvedDescription)}`,
    `sandbox_mode = "${sandboxMode}"`,
    // Agent prompts contain raw backslashes in regexes and shell snippets.
    // TOML literal multiline strings preserve them without escape parsing.
    `developer_instructions = '''`,
    instructions,
    `'''`,
  ];
  return lines.join('\n') + '\n';
}

/**
 * Generate the GSD config block for Codex config.toml.
 * @param {Array<{name: string, description: string}>} agents
 */
function generateCodexConfigBlock(agents, targetDir) {
  // Use absolute paths when targetDir is provided — Codex ≥0.116 requires
  // AbsolutePathBuf for config_file and cannot resolve relative paths.
  const agentsPrefix = targetDir
    ? path.join(targetDir, 'agents').replace(/\\/g, '/')
    : 'agents';
  const lines = [
    GSD_CODEX_MARKER,
    '',
  ];

  for (const { name, description } of agents) {
    lines.push(`[agents.${name}]`);
    lines.push(`description = ${JSON.stringify(description)}`);
    lines.push(`config_file = ${JSON.stringify(`${agentsPrefix}/${name}.toml`)}`);
    lines.push('');
  }

  return lines.join('\n');
}

function isLegacyGsdAgentsSection(body) {
  const lineRecords = getTomlLineRecords(body);
  const legacyKeys = new Set(['max_threads', 'max_depth']);
  let sawLegacyKey = false;

  for (const record of lineRecords) {
    if (record.startsInMultilineString) {
      return false;
    }

    if (record.tableHeader) {
      return false;
    }

    const trimmed = record.text.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    if (!record.keySegments || record.keySegments.length !== 1 || !legacyKeys.has(record.keySegments[0])) {
      return false;
    }

    sawLegacyKey = true;
  }

  return sawLegacyKey;
}

// A literal ["agents.gsd-foo"] key is unrelated to the [agents.gsd-foo] role.
function isGsdAgentTable(section) {
  return section?.segments.length === 2 && !section.array &&
    section.segments[0] === 'agents' && section.segments[1].startsWith('gsd-');
}

/**
 * Clean up only managed TOML sections. A marker identifies installer text,
 * never ownership of everything through EOF. Keep user comments and settings.
 */
function stripGsdFromCodexConfig(content) {
  const sections = getTomlTableSections(content);
  const ranges = [];
  for (const [index, section] of sections.entries()) {
    const body = content.slice(section.headerEnd, section.end);
    // Old installers left a redundant [agents] directly before stale GSD roles.
    const leakedAgents = section.path === 'agents' && !section.array &&
      isGsdAgentTable(sections[index + 1]) && isLegacyGsdAgentsSection(body) &&
      getTomlLineRecords(content.slice(section.end)).some(line =>
        !line.startsInMultilineString && line.text === GSD_CODEX_MARKER
      );
    if (!isGsdAgentTable(section) && !leakedAgents) continue;

    // Preserve trailing comments and stop at any unparseable user line.
    // An incomplete table header must not extend the installer's ownership.
    let end = section.headerEnd;
    for (const line of getTomlLineRecords(body)) {
      if (!line.startsInMultilineString) {
        if (!line.text.trim() || line.text.trim().startsWith('#')) continue;
        if (!line.keySegments) break;
      }
      end = section.headerEnd + line.end + line.eol.length;
    }
    ranges.push({ start: section.start, end });
  }

  const cleaned = stripManagedCodexMarkers(removeContentRanges(content, ranges))
    .replace(/^(?:\r?\n)+/, '').trimEnd();
  return cleaned ? cleaned + detectLineEnding(content) : null;
}

/** Merge the current GSD config without discarding user tables after a previous install. */
function mergeCodexConfig(configPath, gsdBlock) {
  const existing = fs.existsSync(configPath) ? fs.readFileSync(configPath, 'utf8') : '';
  const eol = detectLineEnding(existing);
  const user = stripGsdFromCodexConfig(existing);
  const block = gsdBlock.replace(/\r?\n/g, eol);
  fs.writeFileSync(configPath, (user ? user + eol : '') + block + eol);
}

/**
 * Generate config.toml and per-agent .toml files for Codex.
 * Reads agent .md files from source, extracts metadata, writes .toml configs.
 */
function installCodexConfig(targetDir, agentsSrc) {
  const configPath = path.join(targetDir, 'config.toml');
  const agentsTomlDir = path.join(targetDir, 'agents');
  fs.mkdirSync(agentsTomlDir, { recursive: true });

  const agentEntries = fs.readdirSync(agentsSrc).filter(f => f.startsWith('gsd-') && f.endsWith('.md'));
  const agents = [];

  // Compute the Codex GSD install path (absolute, so subagents with empty $HOME work — #820)
  const codexGsdPath = `${path.resolve(targetDir, 'get-shit-done').replace(/\\/g, '/')}/`;

  for (const file of agentEntries) {
    let content = fs.readFileSync(path.join(agentsSrc, file), 'utf8');
    // Replace full .claude/get-shit-done prefix so path resolves to codex GSD install
    content = content.replace(/~\/\.claude\/get-shit-done\//g, codexGsdPath);
    content = content.replace(/\$HOME\/\.claude\/get-shit-done\//g, codexGsdPath);
    const { frontmatter } = extractFrontmatterAndBody(content);
    const name = extractFrontmatterField(frontmatter, 'name') || file.replace('.md', '');
    const description = extractFrontmatterField(frontmatter, 'description') || '';

    agents.push({ name, description: toSingleLine(description) });

    const tomlContent = generateCodexAgentToml(name, content);
    fs.writeFileSync(path.join(agentsTomlDir, `${name}.toml`), tomlContent);
  }

  const gsdBlock = generateCodexConfigBlock(agents, targetDir);
  mergeCodexConfig(configPath, gsdBlock);

  return agents.length;
}

module.exports = {
  CODEX_AGENT_SANDBOX,
  generateCodexAgentToml,
  generateCodexConfigBlock,
  stripGsdFromCodexConfig,
  mergeCodexConfig,
  installCodexConfig,
};
