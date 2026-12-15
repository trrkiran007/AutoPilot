import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// tests/contracts/support -> repo root. BP_QA_REPO lets a run target another checkout (AC-8).
export const REPO: string = process.env.BP_QA_REPO
  ? resolve(process.env.BP_QA_REPO)
  : resolve(here, '..', '..', '..');

export const CONTRACTS_DIR = join(REPO, 'docs/03-build-pack/contracts');
export const CONTRACT = join(CONTRACTS_DIR, 'openapi.yaml');
export const PKG = join(REPO, 'packages/contracts');
export const GENERATED = join(PKG, 'src/generated');
export const EVIDENCE = join(REPO, 'docs/03-build-pack/evidence');
export const SPEC = join(REPO, 'docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md');

export const GENERATED_FILES = [
  'types.gen.ts',
  'zod.gen.ts',
  'operations.gen.ts',
  'type-conformance.gen.ts',
  'MANIFEST.json',
] as const;
