'use strict';

// Run from the project root. Never execute code from the repository being scanned.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const marker = /^(?:\s*[*\/]+)?\s*(TODO|FIXME|XXX)(?=$|[\s:(!]|-\s)/;
const task = /^ {0,3}(?:[-+*]\s+)?(TODO|FIXME|XXX)(?:\([^)]*\))?\s*:/;
// A quote or backtick in a JS regular expression must not start a string.
const regexLiteral = /\/(?:\\.|[^/\\[]|\[(?:\\.|[^\]\\])*\])+\//y;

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

  for (const [index, line] of lines.entries()) {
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
    for (let i = 0; i < line.length; i++) {
      if (block) {
        const end = line.indexOf(block, i);
        match ||= marker.exec(line.slice(i, end < 0 ? undefined : end));
        if (end < 0) break;
        i = end + block.length - 1;
        block = '';
      } else if (quote) {
        if (line[i] === '\\') i++;
        else if (line.startsWith(quote, i)) {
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
      } else if (js && line[i] === '/') {
        // Inspect only the preceding token, even on a long minified line.
        let prev = i - 1;
        while (prev >= 0 && /\s/.test(line[prev])) prev--;
        if (prev < 0 || '=(:,[!?;>'.includes(line[prev]) || line.endsWith('return', prev + 1)) {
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
      } else if (line[i] === '\\') i++;
    }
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
