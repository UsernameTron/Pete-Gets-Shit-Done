const { findTomlCommentStart } = require('./toml-lexer');
const { findTomlAssignmentEquals, getTomlLineRecords, removeContentRanges } = require('./toml');

const GSD_CODEX_MARKER = '# GSD Agent Configuration \u2014 managed by get-shit-done installer';
const GSD_HOOK_MARKER = '# GSD Hooks';

function featureName(record) {
  const keys = record.keySegments;
  if (!keys) return null;
  if (record.tablePath === 'features' && keys.length === 1) return keys[0];
  if (record.tablePath === null && keys.length === 2 && keys[0] === 'features') return keys[1];
  return null;
}

// Current Codex enables hooks by default. Honor explicit opt-outs (including
// the legacy alias) and leave ambiguous settings alone instead of rewriting them.
function hasEnabledCodexHooksFeature(content) {
  return getTomlLineRecords(content).every(record => {
    if (!record.keySegments) return true;
    const inline = record.tablePath === null &&
      record.keySegments.length === 1 && record.keySegments[0] === 'features';
    if (!inline && !['hooks', 'codex_hooks'].includes(featureName(record))) return true;
    const comment = findTomlCommentStart(record.text);
    const value = record.text.slice(findTomlAssignmentEquals(record.text) + 1,
      comment === -1 ? undefined : comment).trim();
    if (!inline) return value === 'true';
    if (!value.startsWith('{') || !value.endsWith('}')) return false;
    return value.slice(1, -1).split(',').every(entry =>
      !/^\s*["']?(?:codex_)?hooks["']?\s*=/.test(entry) || /=\s*true\s*$/.test(entry)
    );
  });
}

// Recognize only the precise blocks emitted by the previous and current
// installers. A following user table or command must never be truncated.
function stripManagedCodexMarkers(content) {
  const records = getTomlLineRecords(content);
  const ranges = [];
  let ownership;
  function remove(first, last = first) {
    ranges.push({ start: first.start, end: last.end + last.eol.length });
  }

  for (const [i, record] of records.entries()) {
    if (record.startsInMultilineString) continue;
    if (record.text === GSD_CODEX_MARKER) {
      remove(record);
      const owner = records[i + 1]?.text.match(/^# GSD codex_hooks ownership: (section|root_dotted)$/);
      if (owner) {
        ownership = owner[1];
        remove(records[i + 1]);
      }
    }
    if (record.text !== GSD_HOOK_MARKER) continue;
    const [group, handler, type, command] = records.slice(i + 1, i + 5);
    if (group?.text === '[[hooks]]' && handler?.text === 'event = "SessionStart"' &&
        /^command = "node .+\/get-shit-done\/hooks\/gsd-update-check\.js"$/.test(type?.text)) {
      remove(record, type);
    } else if (group?.text === '[[hooks.SessionStart]]' && handler?.text === '[[hooks.SessionStart.hooks]]' &&
        type?.text === 'type = "command"' &&
        /^command = "node .+\/get-shit-done\/hooks\/gsd-check-update\.cjs.+"/.test(command?.text)) {
      // A user may have appended another handler to this group.
      const next = records.slice(i + 5).find(line => line.tableHeader);
      if (next?.tableHeader.path === 'hooks.SessionStart.hooks') {
        remove(record);
        remove(handler, command);
      } else {
        remove(record, command);
      }
    }
  }

  // Retire only an unchanged feature flag owned by the old installer.
  if (ownership) {
    const key = ownership === 'section' ? 'codex_hooks' : 'features.codex_hooks';
    const flag = records.find(record => featureName(record) === 'codex_hooks' &&
      record.text === key + ' = true');
    if (flag) {
      remove(flag);
      if (ownership === 'section') {
        const header = records.findIndex(record => record.text === '[features]' && !record.startsInMultilineString);
        if (header !== -1) {
          const rest = records.slice(header + 1).find(line =>
            line !== flag && line.text.trim() && !line.text.trim().startsWith('#'));
          if (!rest || rest.tableHeader) remove(records[header]);
        }
      }
    }
  }

  return removeContentRanges(content, ranges);
}

module.exports = {
  GSD_CODEX_MARKER,
  GSD_HOOK_MARKER,
  stripManagedCodexMarkers,
  hasEnabledCodexHooksFeature,
};
