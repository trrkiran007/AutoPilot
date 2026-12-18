// QA-I3o item 9 (bp-reviewer follow-up on PR #44): unit specs for BE-007's fingerprint.ts. Architect ruling 2: "the same
// request" is the method, the concrete path (no query string) and the canonical body; the key is not part of it.
import { describe, expect, it } from 'vitest';
import { canonicalJson, requestFingerprint } from './fingerprint';

const hex = (m: string, p: string, b: unknown) => requestFingerprint(m, p, b).toString('hex');

describe('canonicalJson: key order is canonical at every depth', () => {
  it('top-level key order does not matter', () => {
    expect(canonicalJson({ a: 1, b: 2 })).toBe(canonicalJson({ b: 2, a: 1 }));
  });
  it('nested object key order does not matter, at depth 2 and depth 4', () => {
    expect(canonicalJson({ x: { a: 1, b: 2 } })).toBe(canonicalJson({ x: { b: 2, a: 1 } }));
    expect(canonicalJson({ p: { q: { r: { a: 1, b: [1], c: null } } } })).toBe(
      canonicalJson({ p: { q: { r: { c: null, b: [1], a: 1 } } } }),
    );
  });
  it('objects inside arrays are sorted too, but array order is preserved (it is data)', () => {
    expect(
      canonicalJson([
        { a: 1, b: 2 },
        { d: 4, c: 3 },
      ]),
    ).toBe(
      canonicalJson([
        { b: 2, a: 1 },
        { c: 3, d: 4 },
      ]),
    );
    expect(canonicalJson([1, 2, 3])).not.toBe(canonicalJson([3, 2, 1]));
    expect(canonicalJson({ l: [{ z: 1, a: { y: 1, b: 2 } }] })).toBe(
      canonicalJson({ l: [{ a: { b: 2, y: 1 }, z: 1 }] }),
    );
  });
  it('different values, different keys and different types still differ', () => {
    expect(canonicalJson({ a: 1 })).not.toBe(canonicalJson({ a: 2 }));
    expect(canonicalJson({ a: 1 })).not.toBe(canonicalJson({ b: 1 }));
    expect(canonicalJson({ a: '1' })).not.toBe(canonicalJson({ a: 1 }));
    expect(canonicalJson({ a: null })).not.toBe(canonicalJson({}));
  });
  it('scalars, null and an absent body are handled: undefined is the empty string, null is "null"', () => {
    expect(canonicalJson(undefined)).toBe('');
    expect(canonicalJson(null)).toBe('null');
    expect(canonicalJson('s')).toBe('"s"');
    expect(canonicalJson(0)).toBe('0');
  });
});

describe('requestFingerprint: method and path are part of the fingerprint; the body is canonical', () => {
  const body = { name: 'SYNTHETIC', tags: [{ b: 1, a: 2 }] };
  it('is deterministic, 32 bytes (sha256)', () => {
    expect(requestFingerprint('POST', '/x', body)).toHaveLength(32);
    expect(hex('POST', '/x', body)).toBe(hex('POST', '/x', body));
  });
  it('the same body with keys in another order, at any depth, gives the same fingerprint', () => {
    expect(hex('POST', '/x', body)).toBe(
      hex('POST', '/x', { tags: [{ a: 2, b: 1 }], name: 'SYNTHETIC' }),
    );
  });
  it('a different METHOD changes the fingerprint', () => {
    expect(hex('POST', '/x', body)).not.toBe(hex('PUT', '/x', body));
    expect(hex('POST', '/x', body)).not.toBe(hex('PATCH', '/x', body));
  });
  it('the method is case-insensitive (post and POST are one method)', () => {
    expect(hex('post', '/x', body)).toBe(hex('POST', '/x', body));
  });
  it('a different PATH changes the fingerprint (the concrete path, so a different resource id differs)', () => {
    expect(hex('POST', '/workspaces/1/brands', body)).not.toBe(
      hex('POST', '/workspaces/2/brands', body),
    );
    expect(hex('POST', '/a', body)).not.toBe(hex('POST', '/b', body));
  });
  it('a different body changes it, and an absent body differs from an empty object', () => {
    expect(hex('POST', '/x', { a: 1 })).not.toBe(hex('POST', '/x', { a: 2 }));
    expect(hex('POST', '/x', undefined)).not.toBe(hex('POST', '/x', {}));
  });
  it('the method/path boundary is real: a character moved from the path to the method gives a different fingerprint', () => {
    expect(hex('POS', 'T/x', body)).not.toBe(hex('POST', '/x', body));
  });
  it('the path/body boundary is real: a body spelled into the path gives a different fingerprint', () => {
    // canonicalJson('abc') is "abc" (with quotes); without a delimiter these two would hash the same text
    expect(hex('POST', '/x', 'abc')).not.toBe(hex('POST', '/x"abc"', undefined));
  });
});
