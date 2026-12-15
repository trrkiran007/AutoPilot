#!/usr/bin/env node
// ARC-001 spec §2.14 (D-10): path-ownership check. One writer per area.
//
//   node scripts/check-ownership.mjs --base <ref> [--head <ref>] [--body-env PR_BODY]
//
// Reads the PR body from the environment variable named by --body-env (default PR_BODY), never from the command line,
// so the body is never interpolated into a shell. Needs full history (`fetch-depth: 0`), because it diffs
// `<base>...<head>` (the changes since the merge base).
//
//   1. The first line, `Owner agent: <name>` (bp-<seat>, delivery-lead or owner), names the author. Missing: fail.
//   2. Every changed path is mapped, by .github/ownership.yaml, to its owner (the most specific key wins).
//      A path that no key matches fails.
//   3. A path owned by another agent fails unless the body has `Handoff: <path> from bp-<owner> - <reason>` covering
//      it. Each handoff-covered path is printed with the handoff that allowed it.
//   4. pnpm-lock.yaml may change in a PR that also changes a package.json its author owns.
//
// It checks what a PR touches, not who typed it. A stated handoff is visible, not proof of the owner's consent.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LOCKFILE = 'pnpm-lock.yaml';

/**
 * Keys. A key ending in `/` is a directory: it matches a path equal to it or under it. A key without a trailing `/` is a
 * file (or file pattern) and matches only whole paths, never as a directory prefix. `*` stays in one segment; `**`
 * crosses segments, and `**` followed by `/` matches zero or more whole folders (standard glob), so
 * `apps/*\/src/**\/*.spec.ts` matches `apps/api/src/health.controller.spec.ts`. With { prefix: true } (Handoff globs)
 * any glob also covers what is under it.
 */
export function globToRegExp(glob, { prefix = false } = {}) {
  const isDir = glob.endsWith('/') || glob.endsWith('/**');
  const g = glob.replace(/\/+$/, '').replace(/\/\*\*$/, '');
  let re = '';
  for (let i = 0; i < g.length; i++) {
    if (g[i] === '*' && g[i + 1] === '*') {
      if (g[i + 2] === '/') {
        re += '(?:.*/)?';
        i += 2;
      } else {
        re += '.*';
        i++;
      }
    } else if (g[i] === '*') re += '[^/]*';
    else re += g[i].replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(isDir || prefix ? `^${re}(/.*)?$` : `^${re}$`);
}
// Precedence: a file key (no trailing `/`) beats every directory key. Within each kind: more path segments, then more
// literal characters. So `apps/*/src/**/*.spec.ts` beats `apps/api/src/modules/content/`, and `apps/*/test/` beats
// `apps/worker/`.
const specificity = (glob) => {
  const isDir = glob.endsWith('/') || glob.endsWith('/**');
  const segs = glob.replace(/\/+$/, '').split('/');
  return (isDir ? 0 : 10_000_000) + segs.length * 100_000 + glob.replace(/\*/g, '').length;
};

/**
 * The parsed map: [{ glob, owners: [owner], re, weight }]. Spec 2.14: ONE owner agent per path. An entry that has `also`,
 * a list, or a value naming several owners is rejected (the check throws).
 */
export function loadOwnership(text) {
  const y = YAML.parse(text);
  const m = y?.ownership ?? y?.paths ?? y;
  return Object.entries(m).map(([glob, v]) => {
    const one = (name) => typeof name === 'string' && /^[^\s,;&]+$/.test(name);
    const bad = (why) =>
      new Error(
        `.github/ownership.yaml: key '${glob}' ${why}; spec 2.14 allows exactly one owner agent per path (a shared area is split into keys, one owner each)`,
      );
    let owner;
    if (typeof v === 'string') owner = v;
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      if ('also' in v) throw bad('has an `also` list (co-owners)');
      const extra = Object.keys(v).filter((k) => k !== 'owner' && k !== 'agent');
      if (extra.length > 0) throw bad(`has unknown field(s) ${extra.join(', ')}`);
      owner = v.owner ?? v.agent;
    } else throw bad('does not give a single owner name');
    if (!one(owner)) throw bad(`names more than one owner or none (${JSON.stringify(owner)})`);
    return { glob, owners: [owner], re: globToRegExp(glob), weight: specificity(glob) };
  });
}

/** Owners of a path, or null when no key matches. */
export function ownersOf(map, path) {
  let best = null;
  for (const e of map) if (e.re.test(path) && (!best || e.weight > best.weight)) best = e;
  return best ? best.owners : null;
}

export function parseBody(body) {
  // The first non-empty line must be `Owner agent: bp-<seat>` (the PR template's first line).
  const first = body.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  const author = /^Owner agent:\s*(\S+)/i.exec(first.trim())?.[1]?.replace(/[`*.,;]+$/g, '');
  const handoffs = [];
  for (const line of body.split(/\r?\n/)) {
    const m =
      /^\s*Handoff:\s*`?(\S+?)`?\s+from\s+`?([A-Za-z0-9_-]+)`?\s*(?:—|–|--?)\s*(\S.*)$/.exec(line);
    if (m)
      handoffs.push({
        glob: m[1],
        from: m[2],
        reason: m[3].trim(),
        re: globToRegExp(m[1], { prefix: true }),
      });
  }
  return { author, handoffs };
}

/** Returns { failures: string[], notes: string[] }. */
export function check({ map, body, changed }) {
  const failures = [];
  const notes = [];
  const { author, handoffs } = parseBody(body);
  if (!author) {
    failures.push(
      'the first non-empty line of the PR body is not `Owner agent: <name>` (bp-<seat>, delivery-lead or owner)',
    );
    return { failures, notes };
  }
  notes.push(`PR owner agent: ${author}`);
  const ownsPackageJson = changed.some(
    (f) => /(^|\/)package\.json$/.test(f) && ownersOf(map, f)?.includes(author),
  );
  for (const file of changed) {
    const owners = ownersOf(map, file);
    if (!owners) {
      failures.push(
        `${file}: matches no ownership key; the map change must merge first, in its own PR (the map is read from the base commit)`,
      );
      continue;
    }
    if (owners.includes(author)) continue;
    if (file === LOCKFILE && ownsPackageJson) {
      notes.push(`${file}: allowed, the PR also changes a package.json owned by ${author}`);
      continue;
    }
    const h = handoffs.find((x) => x.re.test(file) && owners.includes(x.from));
    if (h)
      notes.push(
        `${file}: owned by ${owners.join(' and ')}; allowed by "Handoff: ${h.glob} from ${h.from} - ${h.reason}"`,
      );
    else
      failures.push(
        `${file}: owned by ${owners.join(' and ')}, but this PR's owner agent is ${author}, and no \`Handoff: <path> from ${owners[0]} - <reason>\` line covers it`,
      );
  }
  return { failures, notes };
}

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : def;
}

/** Every tracked path must match a key (spec 2.14: the map is complete). Owners may be any name. */
export function unmatched(map, files) {
  return files.filter((f) => !ownersOf(map, f));
}

function mainComplete() {
  const map = loadOwnership(readFileSync(join(ROOT, '.github/ownership.yaml'), 'utf8'));
  const files = execFileSync('git', ['ls-files', '-z'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 << 20,
  })
    .split('\0')
    .filter(Boolean);
  const bad = unmatched(map, files);
  console.log(`ownership map: ${files.length} tracked path(s), ${bad.length} match no key`);
  if (bad.length > 0) {
    console.error('ownership map is INCOMPLETE; no key matches:');
    for (const f of bad) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log('ownership map is complete');
}

function main() {
  if (process.argv.includes('--complete')) return mainComplete();
  const base = arg('--base');
  const head = arg('--head', 'HEAD');
  const bodyEnv = arg('--body-env', 'PR_BODY');
  if (!base) {
    console.error('usage: check-ownership.mjs --base <ref> [--head <ref>] [--body-env PR_BODY]');
    process.exit(2);
  }
  const git = (...a) =>
    execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  const changed = git('diff', '--name-only', '--no-renames', '-z', `${base}...${head}`)
    .split('\0')
    .filter(Boolean);
  // The map and this script come from the BASE commit, so a PR cannot grant itself ownership. When the base has no
  // map yet (the PR that introduces it), the head's map is used. Touching either file is flagged for the reviewer.
  let mapText;
  try {
    mapText = git('show', `${base}:.github/ownership.yaml`);
  } catch {
    mapText = readFileSync(join(ROOT, '.github/ownership.yaml'), 'utf8');
    console.log("ownership: base has no .github/ownership.yaml; using the PR head's map");
  }
  const map = loadOwnership(mapText);
  for (const guarded of ['.github/ownership.yaml', 'scripts/check-ownership.mjs'])
    if (changed.includes(guarded))
      console.log(
        `::warning::this PR changes ${guarded}, which defines the ownership rules. The rules applied are the BASE commit's; review this change by hand.`,
      );
  const { failures, notes } = check({ map, body: process.env[bodyEnv] ?? '', changed });
  console.log(`ownership: ${changed.length} changed path(s) between ${base} and ${head}`);
  for (const n of notes) console.log(`  ${n}`);
  if (failures.length > 0) {
    console.error(`ownership check FAILED (${failures.length}):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log('ownership check passed');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
