import { describe, expect, it } from 'vitest';
import { run } from './run';

describe('run', () => {
  it('starts and exits cleanly', () => {
    const lines: string[] = [];
    expect(run((m) => lines.push(m))).toBe(0);
    expect(lines).toEqual(['worker started']);
  });
});
