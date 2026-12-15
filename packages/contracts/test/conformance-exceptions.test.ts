// conformance-exceptions.yaml (spec §2.7 item 3): every entry carries the fields the review needs, and the list
// is exactly the owner's D-3 closure ruling (V1-V5). Whether each entry still matches a real difference is
// checked by bp-qa's differential test (AC-30), which reads this file.
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { PACKAGE_ROOT, readYaml } from '../scripts/lib/common.ts';

it('lists V1-V5 only, each with scope, instance class, reason, approval and PR', () => {
  const doc = readYaml(join(PACKAGE_ROOT, 'conformance-exceptions.yaml')) as {
    exceptions: Record<string, unknown>[];
  };
  expect(doc.exceptions.map((e) => e.id)).toEqual(['V1', 'V2', 'V3', 'V4', 'V5']);
  for (const e of doc.exceptions) {
    for (const k of [
      'scope',
      'instance_class',
      'direction',
      'reason',
      'approved_by',
      'approved_on',
      'decision',
      'pr',
    ])
      expect(e[k], `${String(e.id)}.${k}`).toBeTruthy();
    expect(['date-time', 'uuid']).toContain((e.scope as { format: string }).format);
  }
});
