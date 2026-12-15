import { copyFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Round 3: the maximum of 254 is verified SEMANTICALLY, not as the literal text `.max(254)`. orval emits
// `export const otpStartRequestEmailMax = 254;` and `.max(otpStartRequestEmailMax)`. The effective maximum is measured by
// parsing an address of 254 and of 255 characters with the generated OtpStartRequest schema; the mutation raises whichever
// form the generator used (the constant, or a literal) and the test proves the effective maximum became 255.
const emailOfLength = (n: number) => `${'a'.repeat(n - '@example.test'.length)}@example.test`;
export async function effectiveEmailMax(dir: string): Promise<number> {
  const file = join(dir, 'zod.gen.ts');
  if (!existsSync(file)) throw new Error(`MISSING OUTPUT: ${file} does not exist`);
  // A uniquely named copy beside the original (so `zod` still resolves from the same node_modules and nothing is cached by
  // the module loader); removed again at once so contracts:check never sees an extra file.
  const copy = join(
    dir,
    `zod.qa-probe-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.ts`,
  );
  copyFileSync(file, copy);
  try {
    const Z = (await import(/* @vite-ignore */ pathToFileURL(copy).href)) as Record<
      string,
      { safeParse(v: unknown): { success: boolean } } | undefined
    >;
    const sch = Z.OtpStartRequest;
    if (!sch) throw new Error(`MISSING OUTPUT: ${file} does not export OtpStartRequest`);
    let max = 0;
    for (let n = 250; n <= 260; n++)
      if (sch.safeParse({ email: emailOfLength(n) }).success) max = n;
    return max;
  } finally {
    rmSync(copy, { force: true });
  }
}
export function raiseEmailMax(t: string): string {
  const viaConstant = t.replace(/(otpStartRequestEmailMax\s*=\s*)254\b/, '$1255');
  if (viaConstant !== t) return viaConstant;
  const viaLiteral = t.replace('.max(254)', '.max(255)');
  if (viaLiteral === t)
    throw new Error(
      'MISSING PRECONDITION: no email maximum of 254 (constant or literal) in zod.gen.ts',
    );
  return viaLiteral;
}
