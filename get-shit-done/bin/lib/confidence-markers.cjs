'use strict';

// Run from the project root. Never execute code from the repository being scanned.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const marker = /^(?:\s*[*\/]+)?\s*(TODO|FIXME|XXX)(?=$|[\s:(!]|-\s)/;
const task = /^ {0,3}(?:[-+*]\s+)?(TODO|FIXME|XXX)(?:\([^)]*\))?\s*:/;
// A quote or backtick in a JS regular expression must not start a string.
const regexLiteral = /\/(?:\\.|[^/\\[]|\[(?:\\.|[^\]\\])*\])+\//y;
const ansiEscapes = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n',
  r: '\r', t: '\t', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
const beforeRegex = /(?:^|[^\w$])(?:return|throw|case|yield|await|void|typeof|delete|in|instanceof|of|else|do)$/;
const controlHead = /(?:^|[^\w$.])(?:if|while|for|with)\s*\($/;

function readHeredocWord(line, start, heredoc) {
  let i = start;
  if (!heredoc.started) {
    while (i < line.length && /[ \t]/.test(line[i])) i++;
    if (line[i] === '#') return i;
  }
  for (; i < line.length; i++) {
    const char = line[i];
    if (!heredoc.quote && /[\s;|&()<>]/.test(char)) break;
    if (heredoc.quote === "$'") {
      if (char === "'") heredoc.quote = '';
      else if (char === '\\' && i + 1 < line.length) {
        // shortcut: named ANSI-C escapes only, add byte decoding if numeric delimiters matter.
        const escaped = line[++i];
        heredoc.word += ansiEscapes[escaped] ?? '\\' + escaped;
      } else heredoc.word += char;
      continue;
    }
    if (!heredoc.quote && line.startsWith("$'", i)) {
      heredoc.started = heredoc.quoted = true;
      heredoc.quote = "$'";
      i++;
      continue;
    }
    if (char === '\\' && heredoc.quote !== "'") {
      if (i === line.length - 1) return -1;
      if (!heredoc.quote || /[\\"`$]/.test(line[i + 1])) {
        heredoc.started = heredoc.quoted = true;
        heredoc.word += line[++i];
        continue;
      }
    }
    heredoc.started = true;
    if (heredoc.quote === char) heredoc.quote = '';
    else if (!heredoc.quote && (char === "'" || char === '"')) {
      heredoc.quote = char;
      heredoc.quoted = true;
    } else heredoc.word += char;
  }
  if (!heredoc.quote) return i;
  heredoc.word += '\n';
  return -1;
}

function scan(file, text, findings) {
  const markdown = /\.(?:md|mdx|markdown)$/i.test(file);
  const html = markdown || /\.(?:html?|xml|svg|vue|svelte)$/i.test(file);
  const yaml = /\.ya?ml$/i.test(file);
  const shell = /\.(?:sh|bash|zsh)$/i.test(file) || /^#!.*\b\w*sh\b/.test(text);
  const hash = yaml || shell || /(?:\.(?:py|rb|toml|pl|ps1|r|conf)|(?:^|\/)(?:Makefile|Dockerfile))$/i.test(file)
    || /^#!.*\b(?:python\d*|ruby)\b/.test(text);
  const js = /\.[cm]?[jt]sx?$/i.test(file);
  const dash = /\.(?:sql|lua|hs)$/i.test(file);
  const slash = !markdown && !hash && !dash;
  const lines = text.split(/\r?\n/);
  let fence = '';
  let block = '';
  let quote = '';
  // Each substitution owns its braces and control-statement parentheses.
  const substitutions = [];
  const shellContexts = [{ depth: 0, heredocs: [] }];
  let heredocWord;
  let inHeredoc = false;
  let heredocPrefix = '';
  let arithmeticDepth = 0;

  for (const [index, line] of lines.entries()) {
    if (inHeredoc) {
      const { heredocs } = shellContexts.at(-1);
      const heredoc = heredocs[0];
      const body = heredocPrefix + line;
      // An unquoted delimiter checks the terminator after removing escaped newlines.
      if (!heredoc.quoted && /(?:^|[^\\])(?:\\\\)*\\$/.test(line)) {
        heredocPrefix = body.slice(0, -1);
      } else {
        heredocPrefix = '';
        if ((heredoc.stripTabs ? body.replace(/^\t+/, '') : body) === heredoc.word) {
          heredocs.shift();
          inHeredoc = heredocs.length > 0;
        }
      }
      continue;
    }

    let match;
    if (markdown && !block) {
      const delimiter = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (fence) {
        if (delimiter && delimiter[1].startsWith(fence) && !delimiter[2].trim()) fence = '';
        continue;
      }
      if (delimiter) {
        fence = delimiter[1];
        continue;
      }
      const checkbox = /^ {0,3}[-+*]\s+\[ \]\s+(.+)$/.exec(line);
      match = checkbox ? marker.exec(checkbox[1]) : task.exec(line);
      if (!/^ {0,3}<!--/.test(line)) {
        if (match) findings.push({ path: file, line: index + 1, marker: match[1] });
        continue;
      }
    }

    // Keep lexical state across lines, even on lines without a marker.
    let continued = false;
    let controlClose = -1;
    for (let i = 0; i < line.length || heredocWord; i++) {
      const substitution = substitutions[substitutions.length - 1];
      if (heredocWord) {
        const end = readHeredocWord(line, i, heredocWord);
        if (end < 0) break;
        if (heredocWord.started) shellContexts.at(-1).heredocs.push(heredocWord);
        heredocWord = undefined;
        i = end - 1;
      } else if (block) {
        const end = line.indexOf(block, i);
        match ||= marker.exec(line.slice(i, end < 0 ? undefined : end));
        if (end < 0) break;
        i = end + block.length - 1;
        block = '';
      } else if (quote) {
        if (line[i] === '\\' && !(shell && quote === "'")) i++;
        else if (js && quote === '`' && line.startsWith('${', i)) {
          substitutions.push({ braces: 1, parens: [] });
          quote = '';
          i++;
        } else if (shell && quote === '"' && line.startsWith('$(', i) && !line.startsWith('$((', i)) {
          shellContexts.push({ depth: 1, heredocs: [] });
          quote = '';
          i++;
        } else if (line.startsWith(quote, i)) {
          i += quote.length - 1;
          quote = '';
        }
      } else if (html && line.startsWith('<!--', i)) {
        block = '-->';
        i += 3;
      } else if (!hash && line.startsWith('/*', i)) {
        block = '*/';
        i++;
      } else if ((hash && line[i] === '#') || (slash && line.startsWith('//', i)) ||
                 (dash && line.startsWith('--', i))) {
        if ((shell || yaml) && i && !/[\s;|&()]/.test(line[i - 1])) continue;
        match ||= marker.exec(line.slice(i + (hash ? 1 : 2)));
        break;
      } else if (substitution && (line[i] === '{' || line[i] === '}')) {
        substitution.braces += line[i] === '{' ? 1 : -1;
        if (substitution.braces === 0) {
          substitutions.pop();
          quote = '`';
        }
      } else if (substitution && line[i] === '(') {
        substitution.parens.push(controlHead.test(line.slice(Math.max(0, i - 24), i + 1)));
      } else if (substitution && line[i] === ')') {
        if (substitution.parens.pop()) controlClose = i;
      } else if (js && line[i] === '/') {
        // Inspect only the preceding token, even on a long minified line.
        let prev = i - 1;
        while (prev >= 0 && /\s/.test(line[prev])) prev--;
        if (prev < 0 || prev === controlClose || '=(:,[{!?;>'.includes(line[prev]) ||
            beforeRegex.test(line.slice(Math.max(0, prev - 10), prev + 1))) {
          regexLiteral.lastIndex = i;
          if (regexLiteral.test(line)) i = regexLiteral.lastIndex - 1;
        }
      } else if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
        if ((yaml || html) && line[i] === "'" && /\w/.test(line[i - 1] || '')) continue;
        quote = line[i];
        if (hash && line.startsWith(quote.repeat(3), i)) {
          quote = quote.repeat(3);
          i += 2;
        }
      } else if (shell && arithmeticDepth && (line[i] === '(' || line[i] === ')')) {
        arithmeticDepth += line[i] === '(' ? 1 : -1;
      } else if (shell && line.startsWith('((', i)) {
        arithmeticDepth = 2;
        i++;
      } else if (shellContexts.length > 1 && (line[i] === '(' || line[i] === ')')) {
        // shortcut: case labels use unpaired closing parentheses, use a shell parser for that grammar.
        const context = shellContexts.at(-1);
        context.depth += line[i] === '(' ? 1 : -1;
        if (context.depth === 0) {
          shellContexts.pop();
          quote = '"';
        }
      } else if (shell && !arithmeticDepth && line.startsWith('<<', i)) {
        i++;
        if (line[i + 1] === '<') i++; // Here-string.
        else {
          const stripTabs = line[i + 1] === '-';
          if (stripTabs) i++;
          heredocWord = { word: '', quote: '', started: false, quoted: false, stripTabs };
        }
      } else if (line[i] === '\\') {
        continued = i === line.length - 1;
        i++;
      }
    }
    const { heredocs } = shellContexts.at(-1);
    if (heredocs.length && !heredocWord && !quote && !arithmeticDepth && !continued) inHeredoc = true;
    if (!hash && quote.length === 1 && quote !== '`' && !line.endsWith('\\')) quote = '';
    if (match) findings.push({ path: file, line: index + 1, marker: match[1] });
  }
}

function main() {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate'], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  const findings = [];
  for (const file of files.split('\0')) {
    if (!file || /(^|\/)(?:\.planning|node_modules|\.git|(?:tests?|__tests__)\/fixtures)\//.test(file)) continue;
    if (/(?:^|\/)(?:\.env(?:\.|$)|\.(?:npmrc|netrc|pypirc)|id_(?:rsa|ed25519|dsa)|docker-compose.*\.ya?ml)/i.test(file)) continue;
    if (/secret|credential|serviceAccountKey|\.(?:env|key|pem|p12|pfx|jks|keystore|truststore|jsonl?)$/i.test(file)) continue;
    // Git also lists deleted paths, submodules and links. Read only local regular files.
    if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() || fs.realpathSync(file) !== path.resolve(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (!text.includes('\0') && /TODO|FIXME|XXX/.test(text)) scan(file, text, findings);
  }
  console.log(JSON.stringify({ count: findings.length, findings }));
}

try {
  main();
} catch (error) {
  console.error('Confidence marker scan failed:', error.message);
  process.exitCode = 1;
}
