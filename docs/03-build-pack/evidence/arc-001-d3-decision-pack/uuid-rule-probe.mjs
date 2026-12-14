#!/usr/bin/env node
// ARC-001 D-3 decision pack: which UUID and date-time rules zod 4.6.7 actually applies, by behaviour.
// Run from the trial directory (zod is resolved from the current directory): node <pack>/uuid-rule-probe.mjs
import { createRequire } from 'node:module';
const req = createRequire(process.cwd() + '/');
const { z } = req('zod'); console.log('zod', req('zod/package.json').version);
const vals = { nil:'00000000-0000-0000-0000-000000000000', max:'ffffffff-ffff-ffff-ffff-ffffffffffff', MAXupper:'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF',
 v4:'6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f', v4upper:'6F1C2D3E-4B5A-4C6D-BE7F-0A1B2C3D4E5F', v7:'01890a5d-ac96-774b-bcce-b302099a8057', v8:'6f1c2d3e-4b5a-8c6d-8e7f-0a1b2c3d4e5f',
 ver0:'00000000-0000-0000-0000-000000000001', ver0b:'6f1c2d3e-4b5a-0c6d-8e7f-0a1b2c3d4e5f', ver9:'6f1c2d3e-4b5a-9c6d-8e7f-0a1b2c3d4e5f', verF:'6f1c2d3e-4b5a-fc6d-8e7f-0a1b2c3d4e5f',
 var0_NCS:'6f1c2d3e-4b5a-4c6d-0e7f-0a1b2c3d4e5f', var7_NCS:'6f1c2d3e-4b5a-4c6d-7e7f-0a1b2c3d4e5f', varC_MS:'6f1c2d3e-4b5a-4c6d-ce7f-0a1b2c3d4e5f', varE_future:'6f1c2d3e-4b5a-4c6d-ee7f-0a1b2c3d4e5f' };
for (const [k,v] of Object.entries(vals)) console.log(k.padEnd(12), v, z.uuid().safeParse(v).success ? 'accept':'reject');
const dt = z.iso.datetime({offset:true});
for (const v of ['2026-12-14T10:00:00Z','2026-12-14 10:00:00Z','2016-12-31T23:59:60Z','2026-12-14T10:00:00+05:30']) console.log(v, dt.safeParse(v).success?'accept':'reject');
