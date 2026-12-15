// AC-49 detection: a generator package is "in the build output" when the built code IMPORTS it or the build carries its
// installed files, not when a comment or a string happens to say its name. The intent is unchanged: every generator is a
// devDependency and none is absent-checked by a loose word search.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** The generator packages (spec §2.1/AC-49): the name alone, or any subpath of it. */
const PKG = String.raw`(?:orval|openapi-typescript|@redocly\/[^'"\x60/\s]+|ajv-formats)(?:\/[^'"\x60\s]*)?`;
const Q = String.raw`(['"\x60])`;
const PATTERNS: [string, RegExp][] = [
  ['require()', new RegExp(String.raw`\brequire\s*\(\s*${Q}${PKG}\1\s*\)`)],
  ['import ... from / export ... from', new RegExp(String.raw`\bfrom\s*${Q}${PKG}\1`)],
  ['import "x"', new RegExp(String.raw`\bimport\s*${Q}${PKG}\1`)],
  ['dynamic import()', new RegExp(String.raw`\bimport\s*\(\s*${Q}${PKG}\1\s*\)`)],
  // a bundler that inlined the package leaves its install path in source maps and banners
  [
    'installed package path',
    /node_modules\/(?:\.pnpm\/)?(?:orval|openapi-typescript|@redocly[/+]|ajv-formats)/,
  ],
];

/** Remove block comments and whole-line `//` comments. Never removes code that follows a string on the same line. */
export function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, '');
}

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
    const code = /\.(?:m?js|cjs)$/.test(f) ? stripComments(raw) : raw;
    for (const [kind, re] of PATTERNS) if (re.test(code)) out.push(`${f}: ${kind}`);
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
