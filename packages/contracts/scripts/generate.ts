// `pnpm contracts:generate [--input <file>] [--out <dir>]` (spec §2.1, §2.3.1, §2.4).
// Sequence:
//   1. the lint gate (contracts:lint on --input); stop with exit 1 if it fails;
//   2. the unsupported-construct check, part 2 (AC-69): orval's own error mode against the register; exit 1;
//   3. openapi-typescript --redocly redocly.generate.yaml, then orval (locked configuration), then
//      operations.gen.ts and type-conformance.gen.ts, then Prettier and the banner; MANIFEST.json last.
// Everything is written to a temporary directory next to --out and renamed into place, so a failure writes
// nothing (exit 2) and files in --out that this run did not write are gone. No clock, no environment, no machine
// path reaches the output (R2).
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import * as prettier from 'prettier';
import {
  CONTRACT_REPO_PATH,
  DEFAULT_GENERATED_DIR,
  PACKAGE_ROOT,
  REPO_ROOT,
  UsageError,
  configPath,
  fmtFinding,
  installedVersion,
  parseArgs,
  readYaml,
  sha256,
} from './lib/common.ts';
import { emitOperations, emitTypeConformance } from './lib/emit.ts';
import { GENERATOR_PACKAGES, runOpenapiTypescript, runOrval } from './lib/generators.ts';
import { readRegister, unsupportedOrval } from './lib/unsupported.ts';
import { lint } from './lint.ts';

export const GENERATED_FILES = [
  'operations.gen.ts',
  'type-conformance.gen.ts',
  'types.gen.ts',
  'zod.gen.ts',
] as const;

export const generatorList = (): string[] =>
  GENERATOR_PACKAGES.map((p) => `${p}@${installedVersion(p)}`);

export function banner(contractSha: string, generators: string[]): string {
  return [
    `// GENERATED FILE. DO NOT EDIT. Source: ${CONTRACT_REPO_PATH} (sha256 ${contractSha}).`,
    `// Generators: ${generators.join(', ')}. Regenerate with: pnpm contracts:generate`,
    '',
  ].join('\n');
}

/** Files whose content decides the output besides the contract: recorded in the manifest. */
export function configInputs(input: string): Record<string, string> {
  return {
    'packages/contracts/orval.config.ts': sha256(
      readFileSync(join(PACKAGE_ROOT, 'orval.config.ts')),
    ),
    'docs/03-build-pack/contracts/redocly.generate.yaml': sha256(
      readFileSync(configPath(input, 'redocly.generate.yaml')),
    ),
  };
}

export interface GenerateResult {
  code: 0 | 1 | 2;
  log: string[];
}

export async function generate(argv: string[]): Promise<GenerateResult> {
  const args = parseArgs(argv, ['input', 'out', 'base']);
  const out = args.out ?? DEFAULT_GENERATED_DIR;
  const log: string[] = [];

  // 1. The gate.
  const gate = lint(['--input', args.input, ...(args.base ? ['--base', args.base] : [])]);
  for (const n of gate.notes) log.push(`note: ${n}`);
  for (const f of gate.findings) log.push(fmtFinding(f));
  if (!gate.ok) {
    log.push('contracts:generate: the lint gate failed; nothing written');
    return { code: 1, log };
  }
  log.push('contracts:generate: lint gate passed');

  // 2. Unsupported constructs, as orval itself reports them.
  const doc = readYaml(args.input);
  const registerPath = configPath(args.input, 'unsupported-constructs.yaml');
  const { register, findings } = readRegister(readYaml(registerPath), registerPath);
  const unsupported = register ? await unsupportedOrval(doc, register) : findings;
  for (const f of unsupported) log.push(fmtFinding(f));
  if (unsupported.length) {
    log.push('contracts:generate: the unsupported-construct check failed; nothing written');
    return { code: 1, log };
  }
  log.push('contracts:generate: unsupported-construct check passed');

  // 3. Generation, into a temporary directory.
  log.push('contracts:generate: generating');
  const raw = mkdtempSync(join(tmpdir(), 'bp-contracts-raw-'));
  mkdirSync(dirname(out), { recursive: true });
  const stage = mkdtempSync(join(dirname(out), `.${basename(out)}.tmp-`));
  chmodSync(stage, 0o755);
  try {
    const contractSha = sha256(readFileSync(args.input));
    const generators = generatorList();
    const ots = runOpenapiTypescript(args.input, join(raw, 'types.gen.ts'));
    if (ots.status !== 0)
      throw new Error(`openapi-typescript exited ${ots.status}: ${ots.output.slice(0, 2000)}`);
    await runOrval(args.input, raw);
    const zodRaw = readFileSync(join(raw, 'zod.gen.ts'), 'utf8');
    const zodExports = new Set(
      [...zodRaw.matchAll(/^export const (\w+)/gm)].map((m) => m[1] ?? ''),
    );
    const bodies: Record<(typeof GENERATED_FILES)[number], string> = {
      'operations.gen.ts': emitOperations(doc),
      'type-conformance.gen.ts': emitTypeConformance(doc, zodExports),
      'types.gen.ts': readFileSync(join(raw, 'types.gen.ts'), 'utf8'),
      'zod.gen.ts': zodRaw,
    };
    const prettierConfig = JSON.parse(
      readFileSync(join(REPO_ROOT, '.prettierrc.json'), 'utf8'),
    ) as prettier.Options;
    const head = banner(contractSha, generators);
    const files: Record<string, string> = {};
    for (const name of GENERATED_FILES) {
      const text = await prettier.format(`${head}${bodies[name]}`, {
        ...prettierConfig,
        parser: 'typescript',
        endOfLine: 'lf',
      });
      writeFileSync(join(stage, name), text);
      files[name] = sha256(text);
    }
    const manifest = {
      contract: { path: CONTRACT_REPO_PATH, sha256: contractSha },
      generators,
      inputs: configInputs(args.input),
      files,
    };
    const manifestText = await prettier.format(JSON.stringify(manifest), {
      ...prettierConfig,
      parser: 'json',
      endOfLine: 'lf',
    });
    writeFileSync(join(stage, 'MANIFEST.json'), manifestText);

    // Swap into place.
    if (existsSync(out)) {
      const old = `${stage}.old`;
      renameSync(out, old);
      renameSync(stage, out);
      rmSync(old, { recursive: true, force: true });
    } else renameSync(stage, out);
    log.push(`contracts:generate: wrote ${GENERATED_FILES.length + 1} files`);
    return { code: 0, log };
  } catch (err) {
    rmSync(stage, { recursive: true, force: true });
    log.push(
      `contracts:generate: generator failure; nothing written: ${err instanceof Error ? err.message : String(err)}`,
    );
    return { code: 2, log };
  } finally {
    rmSync(raw, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    const r = await generate(process.argv.slice(2));
    for (const l of r.log) console.log(l);
    process.exitCode = r.code;
  } catch (err) {
    console.error(err instanceof UsageError ? `usage: ${err.message}` : err);
    process.exitCode = 1;
  }
}
