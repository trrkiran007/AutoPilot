// `pnpm contracts:check [--input <file>] [--dir <dir>]` (spec §2.1, §2.6 item 2). Without running a generator,
// verifies that MANIFEST.json matches the contract's sha256, the pinned generator versions (package.json, the
// installed package and the manifest must agree), the configuration inputs, and the sha256 and banner of every
// file, and that the directory holds no other file. Exit 0 consistent; 1 on any mismatch, naming each file.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_GENERATED_DIR,
  PACKAGE_ROOT,
  UsageError,
  installedVersion,
  isObj,
  parseArgs,
  sha256,
} from './lib/common.ts';
import { GENERATOR_PACKAGES } from './lib/generators.ts';
import { GENERATED_FILES, banner, configInputs } from './generate.ts';

export function check(argv: string[]): string[] {
  const args = parseArgs(argv, ['input', 'dir']);
  const dir = args.dir ?? DEFAULT_GENERATED_DIR;
  const errors: string[] = [];
  const manifestPath = join(dir, 'MANIFEST.json');
  if (!existsSync(manifestPath)) return [`MANIFEST.json: missing in ${dir}`];
  let manifest: unknown;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return ['MANIFEST.json: not valid JSON'];
  }
  if (
    !isObj(manifest) ||
    !isObj(manifest.contract) ||
    !isObj(manifest.files) ||
    !Array.isArray(manifest.generators)
  )
    return ['MANIFEST.json: missing contract, generators or files'];

  const contractSha = sha256(readFileSync(args.input));
  if (manifest.contract.sha256 !== contractSha)
    errors.push(
      `MANIFEST.json: contract sha256 is ${String(manifest.contract.sha256)}, the contract is ${contractSha}; run pnpm contracts:generate`,
    );

  // Generator pins: package.json, installed and manifest must name the same version.
  const pkg = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8')) as {
    devDependencies?: Record<string, string>;
  };
  const expected: string[] = [];
  for (const name of GENERATOR_PACKAGES) {
    const pinned = pkg.devDependencies?.[name];
    const installed = installedVersion(name);
    if (pinned !== installed)
      errors.push(
        `${name}: package.json pins ${String(pinned)} but ${installed} is installed; run pnpm install`,
      );
    expected.push(`${name}@${String(pinned)}`);
  }
  const listed = manifest.generators.map(String);
  if (listed.join(',') !== expected.join(','))
    errors.push(
      `MANIFEST.json: generators ${listed.join(', ')} differ from the pins ${expected.join(', ')}; run pnpm contracts:generate`,
    );
  const inputs = configInputs(args.input);
  const mInputs = isObj(manifest.inputs) ? manifest.inputs : {};
  for (const [file, h] of Object.entries(inputs))
    if (mInputs[file] !== h)
      errors.push(`MANIFEST.json: ${file} changed since generation; run pnpm contracts:generate`);

  // Files: exactly the generated set plus the manifest, each with its recorded hash and the banner.
  const present = readdirSync(dir).sort();
  const allowed = new Set<string>([...GENERATED_FILES, 'MANIFEST.json']);
  for (const f of present)
    if (!allowed.has(f)) errors.push(`${f}: extra file in the generated directory`);
  const head = banner(contractSha, expected);
  for (const f of GENERATED_FILES) {
    const path = join(dir, f);
    if (!existsSync(path)) {
      errors.push(`${f}: missing`);
      continue;
    }
    const text = readFileSync(path, 'utf8');
    if (manifest.files[f] !== sha256(text))
      errors.push(`${f}: sha256 differs from MANIFEST.json (edited by hand?)`);
    if (!text.startsWith(head))
      errors.push(`${f}: banner missing or not for this contract and these generators`);
  }
  for (const f of Object.keys(manifest.files))
    if (!allowed.has(f)) errors.push(`MANIFEST.json: lists ${f}, which is not a generated file`);
  return errors;
}

if (import.meta.main) {
  try {
    const errors = check(process.argv.slice(2));
    for (const e of errors) console.log(`FAIL ${e}`);
    console.log(
      errors.length ? `contracts:check: FAILED (${errors.length})` : 'contracts:check: OK',
    );
    process.exitCode = errors.length ? 1 : 0;
  } catch (err) {
    console.error(err instanceof UsageError ? `usage: ${err.message}` : err);
    process.exitCode = 1;
  }
}
