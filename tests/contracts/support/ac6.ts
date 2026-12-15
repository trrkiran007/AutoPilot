// AC-6 (amended by the owner, 2026-12-15) checker. Pure functions over two generated directories, so that the same
// checks can run on a real description-only mutation (must report nothing) and on deliberately broken scenarios (must
// report something). Each violation string starts with the AC-6 condition it breaks:
//   BANNER    the contract sha256 stays in line 1 of every generated .ts file and tracks the contract
//   IDENTICAL operations.gen.ts and type-conformance.gen.ts are byte-identical after normalising only that sha256
//   DESC      description-bearing outputs change only where they embed the changed description
//   MANIFEST  MANIFEST.json changes only in the contract hash and the per-file hashes of the generated outputs
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';

export const TS_FILES = [
  'operations.gen.ts',
  'type-conformance.gen.ts',
  'types.gen.ts',
  'zod.gen.ts',
] as const;
export const MUST_BE_IDENTICAL = ['operations.gen.ts', 'type-conformance.gen.ts'] as const;

// Only the 64 hex digits of the source sha256 are captured as the normalisable part; the text around them is compared.
export const BANNER_RE =
  /^(\/\/ GENERATED FILE\. DO NOT EDIT\. Source: \S+ \(sha256 )([0-9a-f]{64})(\)\.)$/;
export const ZERO_SHA = '0'.repeat(64);

export const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

export interface Banner {
  prefix: string;
  sha: string;
  suffix: string;
}
export function parseBanner(text: string): Banner | null {
  const m = BANNER_RE.exec(text.split('\n')[0] ?? '');
  return m ? { prefix: m[1]!, sha: m[2]!, suffix: m[3]! } : null;
}
/** Replaces ONLY the sha256 value in line 1. Returns the text unchanged if line 1 is not a recognised banner. */
export function normaliseBanner(text: string): string {
  const i = text.indexOf('\n');
  const first = i < 0 ? text : text.slice(0, i);
  const m = BANNER_RE.exec(first);
  if (!m) return text;
  return `${m[1]}${ZERO_SHA}${m[3]}${i < 0 ? '' : text.slice(i)}`;
}

export interface Hunk {
  removed: string[];
  added: string[];
}
export function lineHunks(a: string, b: string): Hunk[] {
  const d = mkdtempSync(join(tmpdir(), 'ac6-'));
  try {
    writeFileSync(join(d, 'a'), a);
    writeFileSync(join(d, 'b'), b);
    const r = spawnSync('diff', ['-U0', join(d, 'a'), join(d, 'b')], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
    if (r.status !== 0 && r.status !== 1) throw new Error(`diff failed: ${r.stderr}`);
    const hunks: Hunk[] = [];
    let cur: Hunk | null = null;
    for (const l of r.stdout.split('\n')) {
      if (l.startsWith('---') || l.startsWith('+++')) continue;
      if (l.startsWith('@@')) {
        cur = { removed: [], added: [] };
        hunks.push(cur);
      } else if (cur && l.startsWith('-')) cur.removed.push(l.slice(1));
      else if (cur && l.startsWith('+')) cur.added.push(l.slice(1));
    }
    return hunks;
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

const count = (hay: string, needle: string) => (needle ? hay.split(needle).length - 1 : 0);
const lines = (t: string) => t.split('\n').length;

export interface Scenario {
  /** sha256 of the original contract file, and of the mutated one. */
  oldSha: string;
  newSha: string;
  /** Text that exists only in the mutated description (e.g. "SYNTHETIC extra sentence."). */
  marker: string;
  /** Text of the ORIGINAL description that every embedding of it contains. */
  anchor: string;
}
export interface FileDetail {
  added: number;
  removed: number;
  lineDelta: number;
  markerOccurrences: number;
  anchorOccurrences: number;
  hunks: number;
}
export interface Result {
  violations: string[];
  files: Record<string, FileDetail>;
}

const read = (dir: string, f: string) => readFileSync(join(dir, f), 'utf8');

export function checkAc6(aDir: string, bDir: string, sc: Scenario): Result {
  const v: string[] = [];
  const files: Record<string, FileDetail> = {};

  for (const f of TS_FILES) {
    const a = read(aDir, f);
    const b = read(bDir, f);
    // BANNER
    const ba = parseBanner(a);
    const bb = parseBanner(b);
    if (!ba) v.push(`BANNER: ${f}: reference line 1 is not the provenance banner with a sha256`);
    if (!bb)
      v.push(
        `BANNER: ${f}: line 1 is not the provenance banner with a sha256 (removed or reshaped)`,
      );
    if (ba && bb) {
      if (ba.sha !== sc.oldSha)
        v.push(`BANNER: ${f}: reference banner sha256 is not the original contract's`);
      if (bb.sha !== sc.newSha)
        v.push(
          `BANNER: ${f}: banner sha256 ${bb.sha} is not the changed contract's (${sc.newSha})`,
        );
      if (ba.prefix !== bb.prefix || ba.suffix !== bb.suffix)
        v.push(`BANNER: ${f}: line 1 differs outside the sha256 value`);
    }
    const na = normaliseBanner(a);
    const nb = normaliseBanner(b);

    // IDENTICAL
    if ((MUST_BE_IDENTICAL as readonly string[]).includes(f)) {
      if (na !== nb) {
        const h = lineHunks(na, nb);
        v.push(
          `IDENTICAL: ${f} differs after normalising line 1 (${h.length} hunk(s); first: ${JSON.stringify(
            (h[0]?.added[0] ?? h[0]?.removed[0] ?? '').slice(0, 80),
          )})`,
        );
      }
      if (count(b, sc.marker) > 0) v.push(`IDENTICAL: ${f} contains the changed description text`);
    }

    // DESC (the two files that must be identical are covered above and need no hunk analysis)
    const hunks = na === nb ? [] : lineHunks(na, nb);
    const added = hunks.reduce((n, h) => n + h.added.length, 0);
    const removed = hunks.reduce((n, h) => n + h.removed.length, 0);
    const detail: FileDetail = {
      added,
      removed,
      lineDelta: lines(nb) - lines(na),
      markerOccurrences: count(nb, sc.marker),
      anchorOccurrences: count(na, sc.anchor),
      hunks: hunks.length,
    };
    files[f] = detail;
    if (detail.lineDelta !== added - removed)
      v.push(
        `DESC: ${f}: line count change ${detail.lineDelta} != added ${added} - removed ${removed}`,
      );
    if ((MUST_BE_IDENTICAL as readonly string[]).includes(f)) continue;
    for (const [i, h] of hunks.entries()) {
      const markerLines = h.added.filter((l) => l.includes(sc.marker));
      if (markerLines.length === 0) {
        v.push(
          `DESC: ${f}: hunk ${i + 1} changed lines that do not contain the changed description: ${JSON.stringify(
            (h.added[0] ?? h.removed[0] ?? '').slice(0, 100),
          )}`,
        );
        continue;
      }
      // A multi-line embedding adds blank comment separator lines; a single-line one replaces the old line with the new.
      for (const l of h.added)
        if (!l.includes(sc.marker) && !/^\s*(\*|\/\/)?\s*$/.test(l))
          v.push(
            `DESC: ${f}: added line is neither the changed description nor a blank separator: ${JSON.stringify(l.slice(0, 100))}`,
          );
      // a removed line is the old embedding of the description being replaced by its new text
      for (const l of h.removed)
        if (!l.includes(sc.anchor))
          v.push(
            `DESC: ${f}: removed line is not an embedding of the old description: ${JSON.stringify(l.slice(0, 100))}`,
          );
    }
    // "only where they actually embed the changed description": every embedding of the old text gets the new text,
    // and the new text appears nowhere else.
    if (detail.markerOccurrences !== detail.anchorOccurrences)
      v.push(
        `DESC: ${f}: changed text appears ${detail.markerOccurrences}x but the old description was embedded ${detail.anchorOccurrences}x`,
      );
    if (detail.anchorOccurrences > 0 !== hunks.length > 0)
      v.push(
        `DESC: ${f}: changed=${hunks.length > 0} but embeds the description=${detail.anchorOccurrences > 0}`,
      );
  }

  // MANIFEST
  const ma = JSON.parse(read(aDir, 'MANIFEST.json'));
  const mb = JSON.parse(read(bDir, 'MANIFEST.json'));
  if (mb.contract?.sha256 !== sc.newSha)
    v.push(`MANIFEST: contract.sha256 ${mb.contract?.sha256} is not the changed contract's`);
  if (ma.contract?.sha256 === mb.contract?.sha256)
    v.push('MANIFEST: contract.sha256 did not change');
  for (const f of TS_FILES) {
    const want = sha256(readFileSync(join(bDir, f)));
    if (mb.files?.[f] !== want) v.push(`MANIFEST: files[${f}] is not the sha256 of the new ${f}`);
    if (ma.files?.[f] !== sha256(readFileSync(join(aDir, f))))
      v.push(`MANIFEST: reference files[${f}] is not the sha256 of the reference ${f}`);
    // every banner changes, so every per-file hash must change
    if (ma.files?.[f] === mb.files?.[f])
      v.push(`MANIFEST: files[${f}] did not change though its banner did`);
  }
  if (!isDeepStrictEqual(Object.keys(ma.files ?? {}), Object.keys(mb.files ?? {})))
    v.push('MANIFEST: the list of generated files (or its order) changed');
  const restoreA = structuredClone(mb);
  if (restoreA.contract) restoreA.contract.sha256 = ma.contract?.sha256;
  for (const f of Object.keys(restoreA.files ?? {})) restoreA.files[f] = ma.files?.[f];
  if (!isDeepStrictEqual(restoreA, ma))
    v.push(
      'MANIFEST: something other than the contract hash and the per-file hashes changed (generators, inputs, paths, keys)',
    );
  if (JSON.stringify(Object.keys(mb)) !== JSON.stringify(Object.keys(ma)))
    v.push('MANIFEST: top-level key order changed');
  for (const k of ['generators', 'inputs'] as const)
    if (!isDeepStrictEqual(ma[k], mb[k])) v.push(`MANIFEST: ${k} changed`);
  return { violations: v, files };
}

export const byCondition = (r: Result, c: 'BANNER' | 'IDENTICAL' | 'DESC' | 'MANIFEST') =>
  r.violations.filter((x) => x.startsWith(`${c}:`));
