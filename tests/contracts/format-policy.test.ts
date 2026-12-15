// ARC-001 QA-1: the owner's D-3 closure rulings on formats (2026-12-15) and the email boundary.
//   V1-V5   "Accept as explicit Zod-versus-JSON-Schema exceptions. Keep current Zod behavior."
//   V6-V8   "Reject these three listed email forms as product policy. QA must establish the wider validation boundary."
//   V9-V12  "Tighten Ajv in the QA differential harness. No Zod or generator change."
// Part A uses zod 4.6.7 and Ajv directly (the same primitives orval emits), so it runs without the pipeline.
// Part B checks the generated zod.gen.ts (the subject) and fails until B1 produces it.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CONTRACT } from './support/repo';
import { loadGeneratedZod, type ZodLike } from './support/zodload';
import { makeAjv, oracleFor } from './support/oracle.cjs';

const require = createRequire(import.meta.url);
const stock = (() => {
  // a stock (untightened) Ajv, to show the V9-V12 deviations the owner asked to tighten
  const { makeAjv: mk } = require('./support/oracle.cjs');
  return mk({ tightened: false });
})();

const ajvTight = makeAjv();
const fmt = (ajv: ReturnType<typeof makeAjv>, f: string) => {
  const v = ajv.compile({ type: 'string', format: f });
  return (s: string) => v(s) === true;
};
const zodDT = z.iso.datetime({ offset: true });
const zodUuid = z.uuid();
const zodEmail = z.email();
const zodOK = (s: ZodLike | z.ZodType) => (v: string) => s.safeParse(v).success;

const V = {
  V1: ['date-time', '2016-12-31T23:59:60Z'],
  V2: ['date-time', '2026-12-14t10:00:00z'],
  V3: ['uuid', '00000000-0000-0000-0000-000000000001'],
  V4: ['uuid', '6f1c2d3e-4b5a-9c6d-8e7f-0a1b2c3d4e5f'],
  V5: ['uuid', '6f1c2d3e-4b5a-4c6d-0e7f-0a1b2c3d4e5f'],
  V6: ['email', 'synthetic@localhost'],
  V7: ['email', '"quoted local"@example.test'],
  V8: ['email', 'synthetic@[192.0.2.1]'],
  V9: ['date-time', '2026-12-14 10:00:00Z'],
  V10: ['date-time', '2026-12-14T10:00:00+0530'],
  V11: ['date-time', '2026-12-14T10:00:00+05'],
  V12: ['uuid', 'urn:uuid:6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f'],
} as const;

describe('D-3 owner rulings, Part A: zod and Ajv primitives (no pipeline needed)', () => {
  it('V1-V5: zod rejects, the tightened Ajv accepts (explicit zod-versus-JSON-Schema exceptions)', () => {
    const z_ = { 'date-time': zodOK(zodDT), uuid: zodOK(zodUuid) } as Record<
      string,
      (s: string) => boolean
    >;
    for (const k of ['V1', 'V2', 'V3', 'V4', 'V5'] as const) {
      const [f, v] = V[k];
      expect(z_[f]!(v), `${k} zod`).toBe(false);
      expect(fmt(ajvTight, f)(v), `${k} tightened Ajv`).toBe(true);
    }
  });

  it('V6-V8: rejected by BOTH validators (product policy)', () => {
    for (const k of ['V6', 'V7', 'V8'] as const) {
      const v = V[k][1];
      expect(zodOK(zodEmail)(v), `${k} zod`).toBe(false);
      expect(fmt(ajvTight, 'email')(v), `${k} Ajv`).toBe(false);
    }
  });

  it('V9-V12: stock Ajv accepts them (the deviation), the tightened harness rejects them, zod rejects them', () => {
    const z_ = { 'date-time': zodOK(zodDT), uuid: zodOK(zodUuid) } as Record<
      string,
      (s: string) => boolean
    >;
    for (const k of ['V9', 'V10', 'V11', 'V12'] as const) {
      const [f, v] = V[k];
      expect(fmt(stock, f)(v), `${k} stock Ajv (documents why tightening is needed)`).toBe(true);
      expect(fmt(ajvTight, f)(v), `${k} tightened Ajv`).toBe(false);
      expect(z_[f]!(v), `${k} zod`).toBe(false);
    }
  });

  it('tightening is limited to V9-V12: RFC-valid values that V1/V2 depend on stay accepted by the harness', () => {
    const dt = fmt(ajvTight, 'date-time');
    for (const s of [
      '2026-12-14T10:00:00Z',
      '2026-12-14T10:00:00.123456Z',
      '2026-12-14T10:00:00+05:30',
      '2026-12-14T10:00:00-00:00',
      '2024-02-29T10:00:00Z',
      V.V1[1],
      V.V2[1],
      '2026-12-14T10:00:00z',
    ])
      expect(dt(s), s).toBe(true);
    for (const s of [
      '2026-02-29T10:00:00Z',
      '2026-13-01T10:00:00Z',
      '2026-12-14T24:00:00Z',
      '2026-12-14T10:00Z',
      '2026-12-14',
      '2026-12-14T10:00:00',
      '2026-12-14T10:00:00+24:00',
    ])
      expect(dt(s), s).toBe(false);
    const u = fmt(ajvTight, 'uuid');
    expect(u('6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f')).toBe(true);
    expect(u('6F1C2D3E-4B5A-4C6D-8E7F-0A1B2C3D4E5F')).toBe(true);
    expect(u('6f1c2d3e4b5a4c6d8e7f0a1b2c3d4e5f')).toBe(false);
    expect(u('6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5')).toBe(false);
    expect(u('6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5g')).toBe(false);
  });

  it('V1-V5 are the EXACT accepted exception set: uuid (exhaustive over version x variant x case)', () => {
    const hex = '0123456789abcdef';
    const strings: string[] = [];
    for (const ver of hex)
      for (const varr of hex)
        for (const up of [false, true]) {
          const s = `6f1c2d3e-4b5a-${ver}c6d-${varr}e7f-0a1b2c3d4e5f`;
          strings.push(up ? s.toUpperCase() : s);
        }
    strings.push(
      '00000000-0000-0000-0000-000000000000',
      'ffffffff-ffff-ffff-ffff-ffffffffffff',
      'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF',
      'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFf',
    );
    const rfc4122Syntax = fmt(ajvTight, 'uuid');
    const isNil = (s: string) => /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(s);
    const isMaxLower = (s: string) => s === 'ffffffff-ffff-ffff-ffff-ffffffffffff';
    const isMaxAnyCase = (s: string) => /^f{8}-f{4}-f{4}-f{4}-f{12}$/i.test(s);
    // the owner-accepted exception set, stated independently of zod (RFC 9562 version 1-8, variant 10xx)
    const inRfc9562Core = (s: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
    const expectedZodAccept = (s: string) => isNil(s) || isMaxLower(s) || inRfc9562Core(s);
    const wrong: string[] = [];
    const exceptions: string[] = [];
    for (const s of strings) {
      expect(rfc4122Syntax(s), `harness accepts ${s}`).toBe(true);
      const zOk = zodUuid.safeParse(s).success;
      if (zOk !== expectedZodAccept(s)) wrong.push(`${s}: zod=${zOk}`);
      if (!zOk) exceptions.push(s);
    }
    expect(wrong, 'zod behaves exactly as the accepted exception describes').toEqual([]);
    // exact exception set: wrong version, wrong variant, or Max with any upper-case letter
    const upperMax = exceptions.filter((s) => isMaxAnyCase(s));
    expect(upperMax.sort()).toEqual([
      'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF',
      'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFf',
    ]);
    const others = exceptions.filter((s) => !isMaxAnyCase(s));
    for (const s of others) {
      const ver = s[14]!.toLowerCase();
      const varr = s[19]!.toLowerCase();
      expect('09abcdef'.includes(ver) || !'89ab'.includes(varr), s).toBe(true);
    }
    // 16 versions x 16 variants x 2 cases = 512; accepted core = 8 x 4 x 2 = 64
    expect(strings.length - exceptions.length).toBe(64 + 2 /* nil and lower-case max */);
    expect(exceptions.length).toBe(512 - 64 + 2 /* the two upper-case-letter max forms */);
  });

  it('V1-V2 are the EXACT date-time exception classes: leap second and lower-case t/z (grid)', () => {
    const dt = fmt(ajvTight, 'date-time');
    const diffs: string[] = [];
    let n = 0;
    for (const sep of ['T', 't'])
      for (const sec of ['00', '30', '59', '60', '61'])
        for (const hm of ['23:59', '10:00', '00:00'])
          for (const tz of ['Z', 'z', '+00:00', '+05:30', '-05:30', '-00:00', '+23:59'])
            for (const frac of ['', '.5', '.123456789']) {
              const s = `2016-12-31${sep}${hm}:${sec}${frac}${tz}`;
              n++;
              if (dt(s) !== zodOK(zodDT)(s)) diffs.push(s);
            }
    expect(n).toBe(2 * 5 * 3 * 7 * 3);
    expect(diffs.length).toBeGreaterThan(0);
    const leap = (s: string) => /:60(\.\d+)?(Z|z|[+-]\d\d:\d\d)$/.test(s);
    const lower = (s: string) => /t/.test(s) || /z$/.test(s);
    for (const s of diffs) expect(leap(s) || lower(s), `unexplained difference: ${s}`).toBe(true);
    // zod rejects EVERY :60 and every lower-case t/z, and accepts the rest of the valid grid
    for (const s of diffs) expect(zodOK(zodDT)(s), s).toBe(false);
    expect(diffs.some(leap)).toBe(true);
    expect(diffs.some((s) => lower(s) && !leap(s))).toBe(true);
  });
});

describe('Email boundary between zod 4.6.7 email() and Ajv (ajv-formats 3.0.1) email, beyond V6-V8 (owner: "QA must establish the wider validation boundary")', () => {
  const ajvEmail = fmt(ajvTight, 'email');
  const zE = zodOK(zodEmail);
  const cls = (s: string) => `${zE(s) ? 'zod+' : 'zod-'}/${ajvEmail(s) ? 'ajv+' : 'ajv-'}`;

  it("BOTH ACCEPT: the ordinary internet address (dot-atom local of A-Za-z0-9_'+- ; two or more LDH labels; alphabetic TLD of 2+ letters), any case, no length enforcement", () => {
    for (const s of [
      'synthetic@example.test',
      'a.b@example.test',
      'a+tag@example.test',
      "o'brien@example.test",
      'a_b@example.test',
      'a-b@example.test',
      'A@EXAMPLE.TEST',
      '1@example.test',
      '-a@example.test',
      'a@1.example.test',
      'a@ex-ample.test',
      'a@ex--ample.test',
      'a@b.co',
      'a@x.technology',
    ])
      expect(cls(s), s).toBe('zod+/ajv+');
    // Neither format check enforces the RFC 5321 length limits (64-char local, 63-char label, 254 total).
    // The contract's maxLength: 254 (AC-21) is what bounds length; the formats do not.
    expect(cls(`${'x'.repeat(65)}@example.test`)).toBe('zod+/ajv+');
    expect(cls(`a@${'x'.repeat(64)}.test`)).toBe('zod+/ajv+');
  });

  it('BOTH REJECT: quoted local part, address literal, single label (V6-V8) and malformed shapes', () => {
    for (const s of [
      V.V6[1],
      V.V7[1],
      V.V8[1],
      '"a"@example.test',
      'a@localhost.',
      'a@[IPv6:::1]',
      'a..b@example.test',
      '.a@example.test',
      'a.@example.test',
      'a b@example.test',
      'a@exa mple.test',
      'a@example.test.',
      'a@.example.test',
      'a@example..test',
      'a@-example.test',
      'a@ex_ample.test',
      '@example.test',
      'a@',
      'a',
      '',
      'a@@example.test',
      'a@b@example.test',
      'a\n@example.test',
      'a@example.test\n',
      ' a@example.test',
      'a@example.test ',
      'é@example.test',
      'a@exämple.test',
    ])
      expect(cls(s), JSON.stringify(s)).toBe('zod-/ajv-');
  });

  it('DIFFER (zod rejects, Ajv accepts): RFC 5322 atext punctuation in the local part', () => {
    for (const ch of '!#$%&*/=?^`{|}~') expect(cls(`a${ch}b@example.test`), ch).toBe('zod-/ajv+');
  });

  it("DIFFER (zod rejects, Ajv accepts): a local part ending in an apostrophe (zod's last-character class excludes it)", () => {
    expect(cls("a'@example.test")).toBe('zod-/ajv+');
    expect(cls("'a@example.test")).toBe('zod+/ajv+'); // leading apostrophe is fine for both
  });

  it('DIFFER (zod rejects, Ajv accepts): the top-level label is not 2+ letters (single character, digits, hyphen, punycode)', () => {
    for (const s of [
      'a@example.t',
      'a@x.y',
      'a@example.1a',
      'a@example.a1',
      'a@example.123',
      'a@example.te-st',
      'a@example.xn--p1ai',
      'a@1.2.3.4',
      'a@a.b.c',
    ])
      expect(cls(s), s).toBe('zod-/ajv+');
  });

  it('DIFFER (zod accepts, Ajv rejects): a domain label ending in a hyphen', () => {
    for (const s of ['a@example-.test', 'a@x-.com', 'a@ex-.ample.test'])
      expect(cls(s), s).toBe('zod+/ajv-');
  });

  it('sweep over every printable ASCII character at four positions pins the boundary as sets', () => {
    const chars = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter(
      (c) => c !== '@',
    );
    const bucket = (make: (c: string) => string) => {
      const m: Record<string, string> = {};
      for (const c of chars) m[cls(make(c))] = (m[cls(make(c))] ?? '') + c;
      return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v].sort().join('')]));
    };
    const alnum = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz']
      .sort()
      .join('');
    const sorted = (s: string) => [...s].sort().join('');
    // local part, middle
    expect(bucket((c) => `a${c}b@example.test`)).toEqual({
      'zod+/ajv+': sorted(`${alnum}'+-._`),
      'zod-/ajv+': sorted('!#$%&*/=?^`{|}~'),
      'zod-/ajv-': sorted('"(),:;<>[\\]'),
    });
    // local part, last character
    expect(bucket((c) => `a${c}@example.test`)).toEqual({
      'zod+/ajv+': sorted(`${alnum}+-_`),
      'zod-/ajv+': sorted("!#$%&'*/=?^`{|}~"),
      'zod-/ajv-': sorted('"(),.:;<>[\\]'),
    });
    // second-level domain label, middle
    expect(bucket((c) => `a@exa${c}mple.test`)).toEqual({
      'zod+/ajv+': sorted(`${alnum}-.`),
      'zod-/ajv-': sorted('!"#$%&\'()*+,/:;<=>?[\\]^_`{|}~'),
    });
    // top-level label, last character (label "te?")
    expect(bucket((c) => `a@example.te${c}`)).toEqual({
      'zod+/ajv+': sorted('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'),
      'zod-/ajv+': '0123456789',
      'zod-/ajv-': sorted('!"#$%&\'()*+,-./:;<=>?[\\]^_`{|}~'),
    });
  });

  it('prints the boundary summary used in the PR (informational)', () => {
    console.log(
      [
        'EMAIL BOUNDARY (zod 4.6.7 email() vs ajv-formats 3.0.1 email):',
        "  agree-accept : A-Za-z0-9_'+- dot-atoms, 2+ LDH labels, 2+ letter TLD, any case, no length enforcement",
        '  agree-reject : quoted local, address literal, single label, empty parts, spaces, control chars, non-ASCII, "(),:;<>[\\] in local, "_" in domain',
        "  zod-stricter : !#$%&*/=?^`{|}~ in local; local ending in '; TLD that is 1 char, has a digit or a hyphen (xn--p1ai)",
        '  ajv-stricter : a domain label ending in a hyphen',
      ].join('\n'),
    );
    expect(true).toBe(true);
  });

  it('the three contract email fields keep their maxLength 254 (the format checks do not bound length)', () => {
    const o = oracleFor(CONTRACT);
    for (const p of [
      '#/components/schemas/OtpStartRequest/properties/email',
      '#/components/schemas/OtpVerifyRequest/properties/email',
      '#/components/schemas/InvitationCreate/properties/email',
    ]) {
      const s = p
        .split('/')
        .slice(1)
        .reduce((a: any, k) => a[k], o.doc); // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(s.format).toBe('email');
      expect(s.maxLength).toBe(254);
    }
  });
});

describe('D-3 owner rulings, Part B: the GENERATED zod schemas behave the same way (subject; fails until B1)', () => {
  const sites: [string, string, string[]][] = [
    ['OtpStartRequest', 'email', ['email']],
    ['Session', 'id', ['uuid']],
    ['Session', 'created_at', ['date-time']],
  ];
  const sampleOf = (name: string, prop: string, Z: Record<string, ZodLike>, value: string) => {
    const base = {
      OtpStartRequest: { email: 'synthetic+1@example.test' },
      Session: {
        id: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
        created_at: '2026-12-14T10:00:00Z',
        expires_at: '2026-12-14T10:00:00Z',
        current: true,
      },
    }[name]!;
    return Z[name]!.safeParse({ ...base, [prop]: value }).success;
  };

  it('generated schemas reject V1-V8 and V9-V12 at the format sites (zod unchanged: all twelve rejected)', async () => {
    const Z = await loadGeneratedZod();
    for (const [name, prop, [f]] of sites) {
      for (const [k, [vf, v]] of Object.entries(V)) {
        if (vf !== f) continue;
        expect(sampleOf(name, prop, Z, v), `${k} at ${name}.${prop}`).toBe(false);
      }
    }
  });

  it('generated schemas accept the ordinary values at the same sites', async () => {
    const Z = await loadGeneratedZod();
    expect(sampleOf('OtpStartRequest', 'email', Z, 'synthetic+1@example.test')).toBe(true);
    expect(sampleOf('Session', 'id', Z, '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f')).toBe(true);
    expect(sampleOf('Session', 'created_at', Z, '2026-12-14T10:00:00+05:30')).toBe(true);
  });

  it('the generated email schema agrees with zod.email() on the boundary table', async () => {
    const Z = await loadGeneratedZod();
    for (const s of [
      'a!b@example.test',
      "a'@example.test",
      'a@example.t',
      'a@example-.test',
      'a@ex-ample.test',
      'synthetic@localhost',
    ])
      expect(sampleOf('OtpStartRequest', 'email', Z, s), s).toBe(zodEmail.safeParse(s).success);
  });
});
