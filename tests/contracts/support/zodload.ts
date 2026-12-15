import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GENERATED } from './repo';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ZodLike {
  safeParse(v: unknown): { success: boolean; data?: any; error?: { issues: any[] } };
}

export class MissingOutput extends Error {
  constructor(file: string) {
    super(`MISSING OUTPUT: ${file} does not exist (contracts:generate has not produced it yet)`);
  }
}

/** Loads the generated zod schemas (the SUBJECT under test). The oracle never calls this. */
export async function loadGeneratedZod(
  dir: string = process.env.BP_QA_ZOD_DIR ?? GENERATED,
): Promise<Record<string, ZodLike>> {
  const file = join(dir, 'zod.gen.ts');
  if (!existsSync(file)) throw new MissingOutput(file);
  return (await import(/* @vite-ignore */ pathToFileURL(file).href)) as Record<string, ZodLike>;
}

export function pickZod(Z: Record<string, ZodLike>, names: string[]): ZodLike | undefined {
  for (const n of names) if (Z[n] && typeof Z[n]!.safeParse === 'function') return Z[n];
  return undefined;
}
