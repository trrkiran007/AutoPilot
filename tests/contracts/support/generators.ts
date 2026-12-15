// AC-49 detection: a generator package is "in the build output" when the built code IMPORTS it or the build carries its
// installed files, not when a comment happens to say its name.
//
// NO comment stripping (a stripper must lex strings, regex literals and template literals to be safe, and a wrong guess
// hides a real import). Instead the whole file is scanned for module-specifier SYNTAX: `require('x')`, `from 'x'`,
// `import 'x'`, `import('x')`. A comment that names a package without that syntax passes; one that quotes the syntax
// is flagged (the safe direction).
//
// Also flagged: (1) `createRequire(` in a file that names any generator (an alias hides `require`); (2) a `require(` whose argument is not a plain string literal (a computed specifier such as 'orv'+'al').
// ACCEPTED LIMIT: a name assembled at runtime and passed through some other loader is not detectable by static text. The
// `dependencies` check (generators are devDependencies only) and the installed-path check cover deployment.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** The generator packages (spec §2.1/AC-49): the name alone, or any subpath of it. */
const PKG = String.raw`(?:orval|openapi-typescript|@redocly\/[^'"\x60/\s]+|ajv-formats)(?:\/[^'"\x60\s]*)?`;
const NAME = /\b(?:orval|openapi-typescript|@redocly|ajv-formats)\b/;
const Q = String.raw`(['"\x60])`;
const PATTERNS: [string, RegExp][] = [
  ['require()', new RegExp(String.raw`\brequire\s*\(\s*${Q}${PKG}\1\s*\)`)],
  ['import ... from / export ... from', new RegExp(String.raw`\bfrom\s*${Q}${PKG}\1`)],
  ['import "x"', new RegExp(String.raw`\bimport\s*${Q}${PKG}\1`)],
  ['dynamic import()', new RegExp(String.raw`\bimport\s*\(\s*${Q}${PKG}\1\s*\)`)],
  // a require() whose argument is not a plain string literal
  ['computed specifier', /\brequire\s*\(\s*(?!(['"\x60])[^'"\x60]*\1\s*\))/],
  // a bundler that inlined the package leaves its install path in source maps and banners
  [
    'installed package path',
    /node_modules\/(?:\.pnpm\/)?(?:orval|openapi-typescript|@redocly[/+]|ajv-formats)/,
  ],
];

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else yield p;
  }
}

/** Every generator import found under `dir`, as `file: kind`. Empty means clean. */
export function generatorsInBuild(dir: string): string[] {
  const out: string[] = [];
  for (const f of files(dir)) {
    const raw = readFileSync(f, 'utf8');
    for (const [kind, re] of PATTERNS) if (re.test(raw)) out.push(`${f}: ${kind}`);
    if (/\bcreateRequire\s*\(/.test(raw) && NAME.test(raw))
      out.push(`${f}: createRequire with a generator name`);
  }
  return out;
}

/** Generator names that appear in a package.json `dependencies` (they may only be devDependencies). */
export function generatorDependencies(pkgJson: string): string[] {
  const deps = Object.keys(
    (JSON.parse(readFileSync(pkgJson, 'utf8')) as { dependencies?: Record<string, string> })
      .dependencies ?? {},
  );
  return deps.filter((d) => /^(orval|openapi-typescript|@redocly\/.+|ajv-formats)$/.test(d));
}
