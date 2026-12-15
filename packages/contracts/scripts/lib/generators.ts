// The only module that runs the generators (spec §2.3.1, AC-64). lint-baseline.ts checks that no other script
// file and no package.json script invokes them, and that this module gives openapi-typescript the generation-only
// configuration (redocly.generate.yaml), never the strict gate configuration.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { binOf, configPath } from './common.ts';
import { orvalOptions } from '../../orval.config.ts';

/**
 * The tools that decide the generated output, recorded in the banner and MANIFEST.json in a fixed order: the lint
 * gate (Redocly CLI decides whether anything is generated), the two generators and the formatter. These are the
 * §2.2 packages other than the runtime ones (spec AC-10; §2.13 checks Redocly CLI against MANIFEST.json too).
 */
export const GENERATOR_PACKAGES = [
  '@redocly/cli',
  'openapi-typescript',
  'orval',
  'prettier',
] as const;

/**
 * openapi-typescript with `--redocly redocly.generate.yaml` (spec §2.3.1 step 2). `nodeArgs` lets the D-12 proof
 * load the generator under another TypeScript; the generator command line is the same.
 */
export function runOpenapiTypescript(
  input: string,
  outFile: string,
  nodeArgs: string[] = [],
): { status: number | null; output: string } {
  const generateConfig = configPath(input, 'redocly.generate.yaml');
  const r = spawnSync(
    process.execPath,
    [
      ...nodeArgs,
      binOf('openapi-typescript', 'openapi-typescript'),
      input,
      '--redocly',
      generateConfig,
      '--output',
      outFile,
    ],
    { cwd: tmpdir(), encoding: 'utf8', maxBuffer: 1 << 28 },
  );
  return { status: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

/**
 * orval with the locked configuration (orval.config.ts), writing `<outDir>/zod.gen.ts`. `unsupportedError` turns
 * on orval's `unsupported: 'error'` mode for the unsupported-construct scan (AC-69); generation itself never
 * uses it (it cannot be combined with the refinements: round-2 README §6 item 2).
 */
export async function runOrval(
  input: string,
  outDir: string,
  opts: { unsupportedError?: boolean } = {},
): Promise<void> {
  const { generate } = await import('orval');
  const options = orvalOptions(input, outDir);
  if (opts.unsupportedError)
    (options.output.override.zod as Record<string, unknown>).unsupported = 'error';
  // An empty workspace directory, so no tsconfig.json or package.json near the caller can change the output.
  const workspace = mkdtempSync(join(tmpdir(), 'bp-contracts-orval-ws-'));
  try {
    await generate(options as never, workspace, {
      throwOnError: true,
      logLevel: 'silent',
    } as never);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}
