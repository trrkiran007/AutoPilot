#!/usr/bin/env node
// ARC-001 spec §2.13 (D-13): verify the exact pinned toolchain. Run from anywhere; it resolves the repo root itself.
//
//   Node        .nvmrc (exact patch)                       vs process.version; engines.node still allows only 24.x
//   pnpm        packageManager                              vs engines.pnpm, the running pnpm and `pnpm --version` in the repo
//   TypeScript  exact in every workspace package.json       each equal; lockfile resolves exactly one; node_modules and
//                                                           `tsc --version` equal
//   Generators  exact in packages/contracts/package.json    lockfile specifier + resolution; installed package.json;
//   + formatter                                             MANIFEST.json generators[]
//
// A range (^ ~ * x), tag or URL for any pinned tool fails. Every mismatch is listed (not just the first), one per line,
// each starting with the tool's name. Exit 1 on any mismatch, 0 otherwise. No dependencies: Node built-ins only.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXACT = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
// The generators and the formatter, pinned in packages/contracts/package.json (§2.2). `prettier` may also be at the root.
const GENERATORS = ['@redocly/cli', 'openapi-typescript', 'orval', 'prettier'];
const CONTRACTS = 'packages/contracts';

const problems = [];
const bad = (tool, msg) => problems.push(`${tool}: ${msg}`);
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));

function exact(tool, where, value) {
  if (value === undefined) return false;
  if (!EXACT.test(value)) {
    bad(
      tool,
      `${where} is "${value}", which is not an exact version (a range, tag or URL is not allowed)`,
    );
    return false;
  }
  return true;
}

// --- workspaces --------------------------------------------------------------------------------------------------
function workspaceDirs() {
  const dirs = ['.'];
  const text = read('pnpm-workspace.yaml');
  const block = /^packages:\s*\n((?:[ \t]+-[^\n]*\n?)+)/m.exec(text);
  for (const line of (block?.[1] ?? '').split('\n')) {
    const m = /^\s*-\s*['"]?([^'"#\s]+)['"]?/.exec(line);
    if (!m) continue;
    const g = m[1].replace(/\/$/, '');
    if (g.endsWith('/*')) {
      const base = g.slice(0, -2);
      if (existsSync(join(ROOT, base)))
        for (const e of readdirSync(join(ROOT, base), { withFileTypes: true }))
          if (e.isDirectory() && existsSync(join(ROOT, base, e.name, 'package.json')))
            dirs.push(`${base}/${e.name}`);
    } else if (existsSync(join(ROOT, g, 'package.json'))) dirs.push(g);
  }
  return dirs;
}

// --- lockfile (pnpm lockfile v9; a line scanner, so this script needs no YAML package) ---------------------------
function parseLockfile() {
  const importers = {}; // dir -> name -> { specifier, version }
  const resolved = new Set(); // "name@version" keys of the `packages:` section
  let section = '';
  let dir = '';
  let group = '';
  let dep = '';
  for (const raw of read('pnpm-lock.yaml').split('\n')) {
    if (/^\S/.test(raw)) {
      section = raw.replace(/:.*$/, '');
      continue;
    }
    if (section === 'importers') {
      let m;
      if ((m = /^ {2}(\S.*):\s*$/.exec(raw))) {
        dir = m[1].replace(/^'|'$/g, '');
        importers[dir] = {};
      } else if (/^ {4}(dependencies|devDependencies|optionalDependencies):\s*$/.test(raw))
        group = raw.trim();
      else if ((m = /^ {6}(\S.*):\s*$/.exec(raw))) {
        dep = m[1].replace(/^'|'$/g, '');
        importers[dir][dep] = {};
      } else if ((m = /^ {8}(specifier|version):\s*(.*)$/.exec(raw)) && dep)
        importers[dir][dep][m[1]] = m[2].replace(/^'|'$/g, '');
      void group;
    } else if (section === 'packages') {
      const m = /^ {2}'?((?:@[^/@]+\/)?[^@'\s]+)@([^:'\s]+)'?:\s*$/.exec(raw);
      if (m) resolved.add(`${m[1]}@${m[2]}`);
    }
  }
  return { importers, resolved };
}

function installedVersion(fromDir, name) {
  const p = join(ROOT, fromDir, 'node_modules', name, 'package.json');
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')).version : undefined;
}
const declared = (pkg, name) =>
  pkg.dependencies?.[name] ?? pkg.devDependencies?.[name] ?? pkg.optionalDependencies?.[name];

// --- Node ----------------------------------------------------------------------------------------------------------
function checkNode(rootPkg) {
  const nvmrc = existsSync(join(ROOT, '.nvmrc'))
    ? read('.nvmrc').trim().replace(/^v/, '')
    : undefined;
  if (nvmrc === undefined) return bad('node', '.nvmrc is missing');
  if (!exact('node', '.nvmrc', nvmrc)) return;
  const running = process.version.replace(/^v/, '');
  if (nvmrc !== running) bad('node', `.nvmrc pins ${nvmrc} but process.version is ${running}`);
  const engines = rootPkg.engines?.node;
  if (engines !== '>=24 <25')
    bad('node', `package.json engines.node is "${engines}", expected ">=24 <25"`);
}

// --- pnpm ----------------------------------------------------------------------------------------------------------
function checkPnpm(rootPkg) {
  const m = /^pnpm@(.+)$/.exec(rootPkg.packageManager ?? '');
  if (!m)
    return bad(
      'pnpm',
      `packageManager is "${rootPkg.packageManager}", expected pnpm@<exact version>`,
    );
  const pinned = m[1];
  if (!exact('pnpm', 'packageManager', pinned)) return;
  // pnpm 11 switches itself to the version `packageManager` names, so `pnpm --version` cannot see a changed pin. The
  // independent record is engines.pnpm, which must name the same exact version. (pnpm itself also refuses to run
  // with a different version: ERR_PNPM_UNSUPPORTED_ENGINE.)
  const eng = rootPkg.engines?.pnpm;
  if (eng !== pinned)
    bad(
      'pnpm',
      `packageManager pins ${pinned} but package.json engines.pnpm is "${eng}" (the two must name the same exact version)`,
    );
  // The running pnpm. Started through pnpm (`pnpm toolchain:verify`, `pnpm exec node ...`) the user agent names it. In CI
  // the script must be started that way: without a user agent the check would silently not run.
  const ua = /^pnpm\/(\S+)/.exec(process.env.npm_config_user_agent ?? '')?.[1];
  if (ua === undefined && process.env.CI === 'true')
    bad(
      'pnpm',
      'CI=true but the script was not started through pnpm (run `pnpm toolchain:verify`); the running pnpm cannot be checked',
    );
  if (ua !== undefined && ua !== pinned)
    bad('pnpm', `packageManager pins ${pinned} but the running pnpm is ${ua}`);
  // `pnpm --version` from the repository root: corepack and pnpm/action-setup resolve to the pinned version there.
  try {
    const actual = execFileSync('pnpm', ['--version'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    if (actual !== pinned)
      bad(
        'pnpm',
        `packageManager pins ${pinned} but \`pnpm --version\` (run in the repository) is ${actual}`,
      );
  } catch (e) {
    bad(
      'pnpm',
      `could not run \`pnpm --version\` in the repository (packageManager pins ${pinned}): ${
        String(e.stderr || e.message)
          .trim()
          .split('\n')[0]
      }`,
    );
  }
}

// --- TypeScript ----------------------------------------------------------------------------------------------------
function checkTypeScript(dirs, lock) {
  const versions = new Map(); // version -> [where]
  for (const dir of dirs) {
    const pkg = readJson(join(dir, 'package.json'));
    const v = declared(pkg, 'typescript');
    if (v === undefined) continue;
    const where = `${dir === '.' ? '' : `${dir}/`}package.json`;
    if (!exact('typescript', where, v)) continue;
    versions.set(v, [...(versions.get(v) ?? []), where]);
    const l = lock.importers[dir]?.typescript;
    if (!l)
      bad(
        'typescript',
        `${where} declares ${v} but pnpm-lock.yaml has no typescript entry for importer "${dir}"`,
      );
    else {
      if (l.specifier !== v)
        bad(
          'typescript',
          `${where} declares ${v} but pnpm-lock.yaml's specifier for "${dir}" is ${l.specifier}`,
        );
      if (!String(l.version).startsWith(v))
        bad('typescript', `pnpm-lock.yaml resolves typescript ${l.version} for "${dir}", not ${v}`);
    }
  }
  if (versions.size > 1)
    bad(
      'typescript',
      `workspaces declare different versions: ${[...versions].map(([v, w]) => `${v} (${w.join(', ')})`).join('; ')}`,
    );
  const inLock = [...lock.resolved]
    .filter((k) => k.startsWith('typescript@'))
    .map((k) => k.slice('typescript@'.length));
  if (inLock.length !== 1)
    bad(
      'typescript',
      `pnpm-lock.yaml resolves ${inLock.length} typescript versions (${inLock.join(', ') || 'none'}), expected exactly one`,
    );
  const [pin] = versions.keys();
  if (pin && inLock.length >= 1 && !inLock.includes(pin))
    bad('typescript', `workspaces pin ${pin} but pnpm-lock.yaml resolves ${inLock.join(', ')}`);
  if (pin) {
    const inst = installedVersion('.', 'typescript');
    if (inst !== undefined && inst !== pin)
      bad('typescript', `node_modules/typescript is ${inst}, pinned ${pin}`);
    try {
      const out = execFileSync(
        process.execPath,
        [join(ROOT, 'node_modules/typescript/bin/tsc'), '--version'],
        { encoding: 'utf8' },
      ).trim();
      if (out !== `Version ${pin}`)
        bad('typescript', `\`tsc --version\` prints "${out}", pinned ${pin}`);
    } catch (e) {
      bad(
        'typescript',
        `could not run tsc --version (${String(e.message).split('\n')[0]}); run pnpm install first`,
      );
    }
  }
}

// --- Generators, formatter, Redocly --------------------------------------------------------------------------------
function checkGenerators(rootPkg, lock) {
  const pkg = readJson(`${CONTRACTS}/package.json`);
  let manifest;
  try {
    manifest = readJson(`${CONTRACTS}/src/generated/MANIFEST.json`);
  } catch (e) {
    bad('manifest', `${CONTRACTS}/src/generated/MANIFEST.json is unreadable: ${e.message}`);
  }
  for (const name of GENERATORS) {
    const pin = declared(pkg, name);
    if (pin === undefined) {
      bad(name, `is not declared in ${CONTRACTS}/package.json`);
      continue;
    }
    if (!exact(name, `${CONTRACTS}/package.json`, pin)) continue;
    const rootPin = declared(rootPkg, name);
    if (rootPin !== undefined && rootPin !== pin)
      bad(name, `root package.json pins ${rootPin} but ${CONTRACTS}/package.json pins ${pin}`);
    const l = lock.importers[CONTRACTS]?.[name];
    if (!l)
      bad(name, `${CONTRACTS}/package.json pins ${pin} but pnpm-lock.yaml has no entry for it`);
    else {
      if (l.specifier !== pin)
        bad(
          name,
          `${CONTRACTS}/package.json pins ${pin} but pnpm-lock.yaml's specifier is ${l.specifier} (lockfile not updated?)`,
        );
      if (!String(l.version).startsWith(pin))
        bad(name, `pnpm-lock.yaml resolves ${l.version}, pinned ${pin}`);
    }
    if (!lock.resolved.has(`${name}@${pin}`))
      bad(name, `pnpm-lock.yaml's packages section has no ${name}@${pin}`);
    const inst = installedVersion(CONTRACTS, name);
    if (inst === undefined)
      bad(
        name,
        `is not installed under ${CONTRACTS}/node_modules (run pnpm install --frozen-lockfile)`,
      );
    else if (inst !== pin) bad(name, `installed ${inst}, pinned ${pin}`);
    if (manifest) {
      const entry = (manifest.generators ?? []).find((g) => g.startsWith(`${name}@`));
      if (!entry) bad(name, `MANIFEST.json generators[] has no ${name} entry`);
      else if (entry !== `${name}@${pin}`)
        bad(name, `MANIFEST.json names ${entry} but ${CONTRACTS}/package.json pins ${pin}`);
    }
  }
}

// --- run -----------------------------------------------------------------------------------------------------------
const rootPkg = readJson('package.json');
const dirs = workspaceDirs();
const lock = parseLockfile();
checkNode(rootPkg);
checkPnpm(rootPkg);
checkTypeScript(dirs, lock);
checkGenerators(rootPkg, lock);

if (problems.length > 0) {
  console.error(
    `toolchain verification FAILED (${problems.length} mismatch${problems.length === 1 ? '' : 'es'}):`,
  );
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(
  `toolchain verified: node ${process.version.slice(1)}, pnpm ${rootPkg.packageManager.slice(5)}, typescript, ${GENERATORS.join(', ')}`,
);
