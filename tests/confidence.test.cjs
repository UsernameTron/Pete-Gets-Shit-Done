/**
 * GSD Tests - `confidence` workflow contract
 *
 * Validates the /gsd:confidence workflow stays structurally sound: leg ordering,
 * the verbatim ship-gate prompt text, the single-gate invariant (no gate before
 * the scorecard, nothing irreversible before the gate), the --dry-run and
 * --yes-ship contracts, argv-safe cleanliness bash, and every referenced repo
 * file path resolving on disk. Mirrors tests/wrap-and-sync.test.cjs.
 */

const { test, describe } = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('fs');
const path = require('path');
const { cleanup, createTempDir, createTempGitProject } = require('./helpers.cjs');

const ROOT = path.join(__dirname, '..');
const WORKFLOW_PATH = path.join(ROOT, 'get-shit-done', 'workflows', 'confidence.md');
const COMMAND_PATH = path.join(ROOT, 'commands', 'gsd', 'confidence.md');

// Generated/runtime artifacts the workflow references but does not ship as
// tracked repo files (created by the workflow's own steps at run time).
const RUNTIME_ARTIFACT_EXCEPTIONS = new Set([
  '.planning/CONFIDENCE.md',
  '.planning/QUALITY-SWEEP.md',
  '.planning/MILESTONES.md',
  'installed_plugins.json',
]);

const GATE_PROMPT = 'Confidence: {verdict} ({score}). Ship now via finalize, fix the {n} findings first, or stop?';

describe('confidence workflow contract', () => {
  test('workflow file exists at get-shit-done/workflows/confidence.md', () => {
    assert.ok(fs.existsSync(WORKFLOW_PATH), 'get-shit-done/workflows/confidence.md missing');
  });

  test('command file exists and references the workflow', () => {
    assert.ok(fs.existsSync(COMMAND_PATH), 'commands/gsd/confidence.md missing');
    const cmd = fs.readFileSync(COMMAND_PATH, 'utf8');
    assert.match(cmd, /^name: gsd:confidence$/m, 'command frontmatter name missing');
    assert.ok(cmd.includes('@~/.claude/get-shit-done/workflows/confidence.md'),
      'command must @-reference the confidence workflow');
  });

  const wf = fs.readFileSync(WORKFLOW_PATH, 'utf8');

  test('has purpose, process, error_handling, critical_rules, and success_criteria sections', () => {
    assert.match(wf, /<purpose>[\s\S]+<\/purpose>/, 'purpose block missing');
    assert.match(wf, /<process>[\s\S]+<\/process>/, 'process block missing');
    assert.match(wf, /<error_handling>[\s\S]+<\/error_handling>/, 'error_handling block missing');
    assert.match(wf, /<critical_rules>[\s\S]+<\/critical_rules>/, 'critical_rules block missing');
    assert.match(wf, /<success_criteria>[\s\S]+<\/success_criteria>/, 'success_criteria block missing');
  });

  test('legs run in contract order: init -> health -> quality-sweep -> build-verify -> map -> docs -> cleanliness -> scorecard -> gate', () => {
    const markers = [
      ['init', wf.indexOf('name="init"')],
      ['leg 1 health', wf.indexOf('name="leg_1_health"')],
      ['leg 2 quality-sweep', wf.indexOf('name="leg_2_quality_sweep"')],
      ['leg 3 build-verify', wf.indexOf('name="leg_3_build_verify"')],
      ['leg 4 map refresh', wf.indexOf('name="leg_4_map_refresh"')],
      ['leg 5 doc sync', wf.indexOf('name="leg_5_doc_sync"')],
      ['leg 6 cleanliness', wf.indexOf('name="leg_6_repo_cleanliness"')],
      ['leg 7 scorecard', wf.indexOf('name="leg_7_scorecard"')],
      ['ship gate', wf.indexOf('name="ship_gate"')],
    ];
    for (const [label, idx] of markers) {
      assert.ok(idx !== -1, `${label} step marker not found`);
    }
    for (let i = 1; i < markers.length; i++) {
      assert.ok(markers[i - 1][1] < markers[i][1],
        `${markers[i - 1][0]} must precede ${markers[i][0]}`);
    }
  });

  test('leg 3 delegates to the shared build-verification reference', () => {
    const leg3 = wf.slice(wf.indexOf('name="leg_3_build_verify"'), wf.indexOf('name="leg_4_map_refresh"'));
    assert.ok(leg3.includes('references/build-verification.md'),
      'leg 3 must reference the shared build-verification procedure');
    assert.ok(fs.existsSync(path.join(ROOT, 'get-shit-done', 'references', 'build-verification.md')),
      'shared build-verification.md reference missing from repo');
  });

  test('carries the exact ship-gate prompt text verbatim', () => {
    assert.ok(wf.includes(GATE_PROMPT), 'verbatim ship-gate prompt text missing or altered');
  });

  test('gate offers exactly the three spec-defined options', () => {
    assert.match(wf, /\*\*Ship\*\* \/ \*\*Fix-first\*\* \/ \*\*Stop\*\*/,
      'Ship / Fix-first / Stop options missing');
  });

  test('the ship gate is the only gate, and it comes after the scorecard', () => {
    const gateMatches = [...wf.matchAll(/name="([^"]*gate[^"]*)"/g)].map((m) => m[1]);
    assert.deepStrictEqual(gateMatches, ['ship_gate'], 'exactly one gate step allowed');
    assert.ok(wf.indexOf('name="leg_7_scorecard"') < wf.indexOf('name="ship_gate"'),
      'scorecard must be written before the gate fires');
  });

  test('nothing pushes, tags, or archives before the gate', () => {
    const gateIdx = wf.indexOf('name="ship_gate"');
    const preGate = wf.slice(0, gateIdx);
    assert.ok(!/\bgit push\b/.test(preGate), '"git push" must not appear before the ship gate');
    assert.ok(!/\bgit tag\b/.test(preGate), '"git tag" must not appear before the ship gate');
    // The dry-run leg plan *describes* the finalize step; only the invocation
    // syntax Skill(skill="gsd:finalize"...) counts as invoking it.
    assert.ok(!/Skill\(skill="gsd:finalize"/.test(preGate),
      'finalize must not be invoked before the ship gate');
  });

  test('--yes-ship never overrides FIX-FIRST or BLOCKED', () => {
    assert.match(wf, /pre-approves ONLY when verdict is SHIP-READY/,
      'SHIP-READY-only pre-approval wording missing');
    assert.match(wf, /FIX-FIRST\s+and BLOCKED always stop at the gate/,
      'FIX-FIRST/BLOCKED always-stop wording missing');
    assert.match(wf, /`--yes-ship` never overrides FIX-FIRST or BLOCKED/,
      'critical rule for --yes-ship missing');
  });

  test('--dry-run is a zero-mutation contract', () => {
    assert.match(wf, /zero Skill\(\) calls, zero mutation/i, 'dry-run zero-mutation wording missing');
    assert.match(wf, /`--dry-run` makes zero Skill\(\) calls and zero mutations\. Hard contract\./,
      'dry-run critical rule missing');
  });

  test('scorecard verdicts are the three deterministic values', () => {
    for (const verdict of ['SHIP-READY', 'FIX-FIRST', 'BLOCKED']) {
      assert.ok(wf.includes(verdict), `verdict ${verdict} missing`);
    }
    assert.match(wf, /deterministic, no judgment calls/, 'deterministic verdict-rules wording missing');
  });

  test('ship step verifies finalize post-conditions in bash', () => {
    const shipSection = wf.slice(wf.indexOf('name="ship_gate"'));
    assert.match(shipSection, /git status --porcelain/, 'git-clean post-condition missing');
    assert.match(shipSection, /unpushed/, 'unpushed-commits post-condition missing');
  });

  test('cleanliness bash is argv-safe: no filename interpolated into a shell string', () => {
    const fencedBlocks = [...wf.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]);
    const bash = fencedBlocks.join('\n');
    assert.ok(!/xargs[^|\n]*-I\s*\{\}[^|\n]*sh -c/.test(bash),
      'xargs -I{} sh -c interpolates filenames into a shell string (injection risk)');
    assert.ok(!/sh -c\s*'[^']*\{\}/.test(bash),
      'filename placeholder inside sh -c string (injection risk)');
  });

  test('leg 6 invokes the installed marker scanner and fails on scan errors', () => {
    const leg = wf.slice(wf.indexOf('name="leg_6_repo_cleanliness"'), wf.indexOf('name="leg_7_scorecard"'));
    assert.ok(leg.includes('node "$HOME/.claude/get-shit-done/bin/lib/confidence-markers.cjs"'));
    assert.doesNotMatch(leg, /grep[^\n]*TODO\|FIXME\|XXX/);
    assert.match(leg, /LEG6=FAIL/);
  });

  test('plugin probe degrades gracefully instead of erroring', () => {
    assert.match(wf, /probe_plugin/, 'probe_plugin helper missing');
    assert.match(wf, /never errors|\[skipped\]/, 'graceful degradation wording missing');
  });

  test('plugin probe scopes to .plugins and cannot always-skip', () => {
    // installed_plugins.json has a top-level numeric `version` key. Walking every
    // top-level value with keys[] throws "number has no keys", aborting the filter
    // so every probe reports "skipped" and cross-plugin steps silently never run.
    // Ignore comment lines — the fix documents the broken form in prose.
    const live = wf.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    assert.ok(!/to_entries\[\]\s*\|\s*\.value\s*\|\s*keys\[\]/.test(live),
      'probe must not walk all top-level values (aborts on the numeric version key)');
    assert.match(wf, /jq [^\n]*'\.plugins \| keys/,
      'probe must scope its jq query to .plugins');
  });

  test('every repo file path referenced in inline code spans resolves on disk', () => {
    const stripped = wf.replace(/```[\s\S]*?```/g, '');
    const spans = [...stripped.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
    const pathLike = [...new Set(
      spans.filter((s) => /\.(md|cjs|js|json)$/.test(s) && !s.includes('*') && !s.includes('{')),
    )];

    assert.ok(pathLike.length >= 1, `expected at least one path-like code span, found ${pathLike.length}`);

    for (const raw of pathLike) {
      const normalized = raw.replace(/^@?~\/\.claude\//, '').replace(/^\$HOME\/\.claude\//, '');
      if (RUNTIME_ARTIFACT_EXCEPTIONS.has(path.basename(normalized))) continue;
      if (RUNTIME_ARTIFACT_EXCEPTIONS.has(normalized)) continue;
      const resolved = path.join(ROOT, normalized);
      assert.ok(fs.existsSync(resolved), `referenced path does not exist: ${normalized} (from \`${raw}\`)`);
    }
  });
});

describe('confidence marker scanner', () => {
  const scanner = path.join(ROOT, 'get-shit-done', 'bin', 'lib', 'confidence-markers.cjs');

  function scan(t, files, setup) {
    const cwd = createTempGitProject('gsd marker scan ');
    t.after(() => cleanup(cwd));
    for (const [name, text] of Object.entries(files)) {
      const file = path.join(cwd, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
    }
    if (setup) setup(cwd);
    return JSON.parse(execFileSync(process.execPath, [scanner], { cwd, encoding: 'utf8' }));
  }

  test('reports one marker per unfinished line in source, scripts and tests', t => {
    const files = {
      'src/a $x; b.js': 'const s = "not // TODO"; // FIXME(owner): repair\r\n/**\r\n * TODO: finish\r\n */',
      'tests/real.test.cjs': '/* XXX: replace stub */',
      'run.sh': 'echo "# XXX" # TODO: finish',
      'app.py': 'pass  # FIXME: implement',
      'workflow.yml': '# XXX: migrate',
      'query.sql': 'SELECT 1; -- TODO: filter',
      'index.html': '<!-- FIXME: add title -->',
    };
    const { count, findings } = scan(t, files);
    const expected = [
      ['src/a $x; b.js', 1, 'FIXME'], ['src/a $x; b.js', 3, 'TODO'],
      ['tests/real.test.cjs', 1, 'XXX'], ['run.sh', 1, 'TODO'], ['app.py', 1, 'FIXME'],
      ['workflow.yml', 1, 'XXX'], ['query.sql', 1, 'TODO'], ['index.html', 1, 'FIXME'],
    ];
    assert.strictEqual(count, expected.length);
    assert.deepStrictEqual(findings.map(f => [f.path, f.line, f.marker]).sort(), expected.sort());
  });

  test('reads modified tracked Markdown and skips examples, prose and completed tasks', t => {
    const file = 'work.md';
    const lines = [
      'A TODO is a reminder.', '`TODO: literal`', '- [x] FIXME: done',
      '```js', '// TODO: demonstration', '```', '~~~', 'XXX: sample', '~~~',
    ];
    const result = scan(t, { [file]: lines.join('\n') }, cwd => {
      execFileSync('git', ['stage', '--', file], { cwd });
      fs.appendFileSync(path.join(cwd, file), '\nTODO: finish export\n- [ ] FIXME: missing validation');
    });
    assert.deepStrictEqual(result, {
      count: 2, findings: [
        { path: file, line: 10, marker: 'TODO' },
        { path: file, line: 11, marker: 'FIXME' },
      ],
    });
  });

  test('skips identifiers, literals, example data and excluded paths', t => {
    assert.deepStrictEqual(scan(t, {
      'code.js': [
        'const TODO_SUBCOMMANDS = /TODO|FIXME|XXX/;',
        'const spans = /`([^`\\n]+)`/g;',
        "const example = '```js', sample = '// TODO: demonstration';",
        'const s = "escaped \\" // TODO: example";',
        'const sample = `', '// FIXME: quoted', '`;',
        '// TODO_SUBCOMMANDS and XXXXX are identifiers',
      ].join('\n'),
      'check.sh': 'TODO=missing; echo "# XXX: example"',
      'example.py': 'example = """\n# TODO: quoted text\n"""',
      'data.yml': 'url: https://example.invalid/#TODO',
      'data.json': '{"text":"// TODO: sample"}',
      'tests/fixtures/sample.js': '// FIXME: fixture',
      '.planning/note.md': 'TODO: planning only',
      'node_modules/example.js': '// XXX: dependency',
      'binary.js': '\0\n// TODO: binary',
      '.gitignore': 'ignored.js\n',
      'ignored.js': '// TODO: private',
    }, cwd => {
      if (process.platform !== 'win32') fs.symlinkSync('ignored.js', path.join(cwd, 'linked.js'));
    }), { count: 0, findings: [] });
  });

  test('punctuation and previous tasks do not hide later markers', t => {
    const { findings } = scan(t, {
      'ci.yml': "name: Pete's workflow\n# TODO: migrate",
      'run': '#!/bin/sh\necho ${config##*/} # FIXME: check',
      'notes.md': 'TODO: document /* syntax\n- [ ] FIXME missing check',
      'lib.ts': 'const size = total / 4; /// XXX: document API',
      'page.html': "<p>It's time</p><!-- TODO: update -->",
    });
    assert.deepStrictEqual(findings.map(f => [f.path, f.line, f.marker]).sort(), [
      ['ci.yml', 2, 'TODO'], ['lib.ts', 1, 'XXX'], ['notes.md', 1, 'TODO'],
      ['notes.md', 2, 'FIXME'], ['page.html', 1, 'TODO'], ['run', 2, 'FIXME'],
    ]);
  });

  test('finds comments in nested template substitutions and ignores template text', t => {
    const { count, findings } = scan(t, {
      'nested.mts': [
        'const output = `outer',
        '// TODO: literal outer text',
        '${(() => {',
        '  const parts = { text: "}", pattern: /[}`]/ };',
        '  if (false) throw /[}}]/;',
        '  if (true) /[}}]/.test("}");',
        '  // TODO: outer substitution',
        '  const inner = `inner',
        '// FIXME: literal nested text',
        '${ /* XXX: inner substitution */ parts.text }',
        '${`leaf',
        '// TODO: literal leaf text',
        '${parts.pattern.test(/* FIXME: leaf substitution */ "}")}',
        '`}',
        '`;',
        '  /* XXX: after nested template */ return inner; // TODO: same line',
        '})()}',
        '\\${ // XXX: escaped interpolation }',
        '\\` // FIXME: escaped backtick',
        '`; // FIXME: after outer template',
      ].join('\r\n'),
    });
    assert.strictEqual(count, 5);
    assert.deepStrictEqual(findings, [
      { path: 'nested.mts', line: 7, marker: 'TODO' },
      { path: 'nested.mts', line: 10, marker: 'XXX' },
      { path: 'nested.mts', line: 13, marker: 'FIXME' },
      { path: 'nested.mts', line: 16, marker: 'XXX' },
      { path: 'nested.mts', line: 20, marker: 'FIXME' },
    ]);
  });

  test('skips queued shell heredocs until each exact delimiter', t => {
    const { count, findings } = scan(t, {
      'heredocs.sh': [
        '# TODO: before redirects',
        'cat<<RAW 3<<"TWO WORDS" \\',
        "  4<<E'O'F 5<<\\LAST # FIXME: on the declaration",
        '# TODO: unquoted heredoc data',
        'RAW ',
        '# XXX: still in the first body',
        'RAW',
        '"unterminated quote in heredoc data',
        '# FIXME: quoted heredoc data',
        'TWO WORDS',
        '# TODO: mixed delimiter data',
        'EOF',
        '# FIXME: escaped delimiter data',
        'LAST',
        "cat <<-'TABS'",
        '\t# TODO: tab-indented data',
        '  TABS',
        '# XXX: spaces did not close the body',
        '\tTABS',
        '# TODO: after all bodies',
        "cat <<$'ANSI' 3<<$'ESC\\tAPE' # FIXME: ANSI-C delimiters",
        '# TODO: ANSI-C quoted heredoc data',
        'ANSI',
        'ESC\\tAPE',
        '# XXX: escape sequence is not the delimiter',
        'ESC\tAPE',
        '# TODO: after the escaped delimiter',
      ].join('\r\n'),
    });
    assert.strictEqual(count, 5);
    assert.deepStrictEqual(findings, [
      { path: 'heredocs.sh', line: 1, marker: 'TODO' },
      { path: 'heredocs.sh', line: 3, marker: 'FIXME' },
      { path: 'heredocs.sh', line: 20, marker: 'TODO' },
      { path: 'heredocs.sh', line: 21, marker: 'FIXME' },
      { path: 'heredocs.sh', line: 27, marker: 'TODO' },
    ]);
  });

  test('uses logical lines for continued shell heredoc operators, words and terminators', t => {
    const { count, findings } = scan(t, {
      'continued.sh': [
        'cat <<\\',
        '  SPLIT # TODO: after split operator',
        '# XXX: unquoted heredoc data',
        'SPL\\',
        'IT',
        '# FIXME: after joined terminator',
        'cat <<MID\\',
        'WORD # TODO: after split word',
        '# FIXME: unquoted heredoc data',
        'MIDWORD',
        '# XXX: after second body',
      ].join('\n'),
    });
    assert.strictEqual(count, 4);
    assert.deepStrictEqual(findings, [
      { path: 'continued.sh', line: 2, marker: 'TODO' },
      { path: 'continued.sh', line: 6, marker: 'FIXME' },
      { path: 'continued.sh', line: 8, marker: 'TODO' },
      { path: 'continued.sh', line: 11, marker: 'XXX' },
    ]);
  });

  test('finds comments and skips heredoc data inside quoted shell substitutions', t => {
    const { count, findings } = scan(t, {
      'substitution.sh': [
        'cat <<OUT "$( # TODO: within substitution',
        "  cat <<'DATA' # FIXME: on declaration",
        '# XXX: heredoc data',
        'DATA',
        ') # FIXME: quoted tail" # XXX: after substitution',
        '# TODO: outer heredoc data',
        'OUT',
        '# TODO: after both heredocs',
      ].join('\n'),
    });
    assert.strictEqual(count, 4);
    assert.deepStrictEqual(findings, [
      { path: 'substitution.sh', line: 1, marker: 'TODO' },
      { path: 'substitution.sh', line: 2, marker: 'FIXME' },
      { path: 'substitution.sh', line: 5, marker: 'XXX' },
      { path: 'substitution.sh', line: 8, marker: 'TODO' },
    ]);
  });

  test('keeps scanning shell comments after text that resembles a heredoc redirect', t => {
    const { count, findings } = scan(t, {
      'redirect-lookalikes': [
        '#!/bin/bash',
        "printf '%s\\n' '<<QUOTED' # TODO: quoted operator",
        '# FIXME: comment containing <<COMMENT',
        "cat <<< '# XXX: here-string data' # TODO: after here-string",
        'value=$((1 << 2)) # FIXME: after bit shift',
        '# XXX: still scanning comments',
      ].join('\n'),
    });
    assert.strictEqual(count, 5);
    assert.deepStrictEqual(findings, [
      { path: 'redirect-lookalikes', line: 2, marker: 'TODO' },
      { path: 'redirect-lookalikes', line: 3, marker: 'FIXME' },
      { path: 'redirect-lookalikes', line: 4, marker: 'TODO' },
      { path: 'redirect-lookalikes', line: 5, marker: 'FIXME' },
      { path: 'redirect-lookalikes', line: 6, marker: 'XXX' },
    ]);
  });

  test('a Git discovery failure cannot appear as a clean scan', t => {
    const cwd = createTempDir();
    t.after(() => cleanup(cwd));
    const result = spawnSync(process.execPath, [scanner], { cwd, encoding: 'utf8' });
    assert.ok(result.status > 0, result.stderr);
    assert.doesNotMatch(result.stderr, /MODULE_NOT_FOUND/);
    assert.ok(result.stderr.trim());
    assert.doesNotMatch(result.stdout, /"count"\s*:\s*0/);
  });
});
