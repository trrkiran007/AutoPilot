// QA-I3o item 9 (bp-reviewer follow-up on PR #44): unit specs for BE-007's idempotency config. D-014 (zod at boot);
// architect ruling 3: the wait for an in-flight duplicate is bounded, 100 ms to 15 s, default 5 s; unset or empty is the default.
import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCK_TIMEOUT_MS, loadIdempotencyConfig } from './config';

const load = (v?: string) =>
  loadIdempotencyConfig(v === undefined ? {} : { IDEMPOTENCY_LOCK_TIMEOUT_MS: v });
const MSG = 'IDEMPOTENCY_LOCK_TIMEOUT_MS is not a whole number of milliseconds from 100 to 15000';

describe('loadIdempotencyConfig', () => {
  it('the default is 5000 ms, when the variable is unset or empty', () => {
    expect(DEFAULT_LOCK_TIMEOUT_MS).toBe(5_000);
    expect(load().lockTimeoutMs).toBe(5_000);
    expect(load('').lockTimeoutMs).toBe(5_000);
  });
  it('accepts whole numbers from 100 to 15000 inclusive (the bounds themselves are valid)', () => {
    expect(load('100').lockTimeoutMs).toBe(100);
    expect(load('15000').lockTimeoutMs).toBe(15_000);
    expect(load('2500').lockTimeoutMs).toBe(2_500);
  });
  it.each(['99', '15001', '0', '-1', '100000'])('refuses %s (outside 100 to 15000)', (v) => {
    expect(() => load(v)).toThrow(MSG);
  });
  it.each(['abc', '1.5', '5e3x', 'NaN', 'Infinity'])('refuses the non-whole-number %j', (v) => {
    expect(() => load(v)).toThrow(MSG);
  });
  it('refuses a blank value that is not empty (whitespace coerces to 0, which is below 100)', () => {
    expect(() => load(' ')).toThrow(MSG);
  });
  it('the error is the fixed message and never echoes the value', () => {
    expect(() => load('SYNTHETIC-SECRET-VALUE')).toThrow(MSG);
    try {
      load('SYNTHETIC-SECRET-VALUE');
    } catch (e) {
      expect(String(e)).not.toContain('SYNTHETIC-SECRET-VALUE');
    }
  });
  it('only IDEMPOTENCY_LOCK_TIMEOUT_MS is read: other variables change nothing', () => {
    expect(loadIdempotencyConfig({ DATABASE_URL: 'x', OTHER: '1' }).lockTimeoutMs).toBe(5_000);
  });
});
