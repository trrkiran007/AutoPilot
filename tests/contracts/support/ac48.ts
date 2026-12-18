// AC-48 (a) and (b), static (CONTRACT-PIPELINE-SPEC §3.8; QA-I3o item 6). Owned by bp-qa. Pure functions: no file system.
// Closes the four known gaps of the earlier per-file text match:
//   1. same operation, two files   -> bindings are counted across ALL scanned files;
//   2. comment-only bindings       -> comments are stripped, and so is the inside of string and template literals;
//   3. file names                  -> every non-spec .ts file under apps/api/src is scanned, not only *.controller.ts;
//   4. two decorators, one handler -> bindings are counted per handler (one decorator stack), not per file.
// Known limit, stated: this is a lexical scan, not a parse. A regular-expression literal containing a quote character
// would confuse the string masking. AC-3 (start-up registry) and AC-4 (runtime route table) remain the complete check.

export const ROUTE_DECORATORS = [
  'Get',
  'Post',
  'Put',
  'Patch',
  'Delete',
  'Head',
  'Options',
  'All',
  'Search',
  'Sse',
];

/** `src` with every comment and the inside of every string / template literal replaced by spaces (same length, newlines kept). */
export function maskNonCode(src: string): string {
  const out = src.split('');
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' ';
  };
  const n = src.length;
  // Returns the index just after the template literal that starts at `i` (a backtick); `${...}` holes stay code.
  const template = (i: number): number => {
    let j = i + 1;
    let litStart = j;
    while (j < n) {
      const c = src[j]!;
      if (c === '\\') j += 2;
      else if (c === '`') {
        blank(litStart, j);
        return j + 1;
      } else if (c === '$' && src[j + 1] === '{') {
        blank(litStart, j);
        j = code(j + 2, true);
        litStart = j;
      } else j++;
    }
    blank(litStart, n);
    return n;
  };
  // Scans code from `i`; when `inHole`, stops after the `}` that closes the hole.
  const code = (start: number, inHole: boolean): number => {
    let i = start;
    let depth = 0;
    while (i < n) {
      const c = src[i]!;
      const d = src[i + 1];
      if (c === '/' && d === '/') {
        let e = src.indexOf('\n', i);
        if (e < 0) e = n;
        blank(i, e);
        i = e;
      } else if (c === '/' && d === '*') {
        let e = src.indexOf('*/', i + 2);
        e = e < 0 ? n : e + 2;
        blank(i, e);
        i = e;
      } else if (c === "'" || c === '"') {
        let j = i + 1;
        while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
        blank(i + 1, Math.min(j, n));
        i = j + 1;
      } else if (c === '`') i = template(i);
      else if (inHole && c === '{') {
        depth++;
        i++;
      } else if (inHole && c === '}') {
        if (depth === 0) return i + 1;
        depth--;
        i++;
      } else i++;
    }
    return i;
  };
  code(0, false);
  return out.join('');
}

export interface Handler {
  routes: string[]; // route decorator names, e.g. ['Get']
  bindings: string[]; // @ContractOperation ids
  line: number;
}

/**
 * Splits `src` into decorator stacks: a run of `@Name(...)`, `@Name` entries separated only by whitespace. Each stack
 * belongs to the one declaration that follows it, so for a method it is the handler's whole decorator list.
 */
export function handlersOf(src: string): Handler[] {
  const code = maskNonCode(src);
  const handlers: Handler[] = [];
  const n = code.length;
  const lineAt = (i: number) => code.slice(0, i).split('\n').length;
  let i = 0;
  while (i < n) {
    if (code[i] !== '@') {
      i++;
      continue;
    }
    const h: Handler = { routes: [], bindings: [], line: lineAt(i) };
    // read consecutive decorators
    while (i < n && code[i] === '@') {
      const m = /^@([A-Za-z_$][\w$]*)/.exec(code.slice(i, i + 100));
      if (!m) break;
      const name = m[1]!;
      let j = i + m[0].length;
      const argsStart = j;
      let argsEnd = j;
      if (code[j] === '(') {
        let depth = 0;
        for (; j < n; j++) {
          if (code[j] === '(') depth++;
          else if (code[j] === ')' && --depth === 0) {
            j++;
            break;
          }
        }
        argsEnd = j;
      }
      if (ROUTE_DECORATORS.includes(name)) h.routes.push(name);
      if (name === 'ContractOperation') {
        // the id is read from the ORIGINAL text (the masked copy has blanked it); the call itself is real code
        const arg = /^\(\s*(['"])([A-Za-z0-9_]+)\1\s*\)/.exec(src.slice(argsStart, argsEnd));
        h.bindings.push(arg ? arg[2]! : '<not a string literal>');
      }
      i = argsEnd;
      while (i < n && /\s/.test(code[i]!)) i++;
    }
    if (h.routes.length > 0 || h.bindings.length > 0) handlers.push(h);
  }
  return handlers;
}

export interface SourceFile {
  path: string;
  src: string;
}

/** Every violation of AC-48 (a) and (b) across `files`, as readable lines. Empty means the rule holds. */
export function bindingViolations(files: SourceFile[], operationIds: Set<string>): string[] {
  const out: string[] = [];
  const seen = new Map<string, string[]>(); // operationId -> where
  for (const f of files) {
    for (const h of handlersOf(f.src)) {
      const where = `${f.path}:${h.line}`;
      if (h.routes.length === 0) {
        out.push(`${where}: @ContractOperation on a declaration with no route decorator`);
        continue;
      }
      if (h.routes.length > 1) out.push(`${where}: more than one route decorator on one handler`);
      if (h.bindings.length === 0)
        out.push(`${where}: a route handler (@${h.routes[0]}) with no @ContractOperation`);
      if (h.bindings.length > 1)
        out.push(
          `${where}: a route handler with ${h.bindings.length} @ContractOperation decorators`,
        );
      for (const id of h.bindings) {
        if (!operationIds.has(id)) out.push(`${where}: ${id} is not a contract operationId`);
        seen.set(id, [...(seen.get(id) ?? []), where]);
      }
    }
  }
  for (const [id, wheres] of seen)
    if (wheres.length > 1) out.push(`${id} is bound ${wheres.length} times: ${wheres.join(', ')}`);
  return out;
}
