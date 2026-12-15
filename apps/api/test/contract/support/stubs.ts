// The standard stub set for AC-18..AC-31 and AC-53..AC-57: three real operations named by the spec (startOtp,
// listSessions, getJob) plus the operations AC-23 and AC-53 need (listPauses, deleteAsset, putBrandRule,
// createBrandProfileVersion). Handlers return canned SYNTHETIC data and record what they received.
import { vi } from 'vitest';
import { doc, makeStubController, opById, startApp, synth, type J } from './harness';
import type { INestApplication } from '@nestjs/common';

export type JobMode = 'ok' | 'extra-field' | 'unsafe-key' | 'bad-enum' | 'throw';
export const state: { jobMode: JobMode } = { jobMode: 'ok' };

export const spies = {
  startOtp: vi.fn(),
  listSessions: vi.fn(),
  getJob: vi.fn(),
  listPauses: vi.fn(),
  deleteAsset: vi.fn(),
  putBrandRule: vi.fn(),
  createBrandProfileVersion: vi.fn(),
  getUsage: vi.fn(),
  verifyOtp: vi.fn(),
};

export function validBody(opId: string): J {
  const o = opById(opId);
  const code = Object.keys(o.op.responses).find((c) => /^2/.test(c))!;
  const r = o.op.responses[code];
  const schema = r?.content?.['application/json']?.schema;
  return schema
    ? synth(doc, schema, `${o.base}/responses/${code}/content/application~1json/schema`)
    : undefined;
}

export async function bootStubs(): Promise<INestApplication> {
  const job = validBody('getJob');
  const C = await makeStubController([
    {
      operationId: 'startOtp',
      name: 'startOtpStub',
      status: 202,
      handler: (a) => {
        spies.startOtp(a.body);
        return undefined;
      },
    },
    {
      operationId: 'listSessions',
      name: 'listSessionsStub',
      handler: (a) => {
        spies.listSessions(a.query);
        return validBody('listSessions');
      },
    },
    {
      operationId: 'getJob',
      name: 'getJobStub',
      handler: (a) => {
        spies.getJob({ params: a.params, prefer: a.headers?.prefer ?? a.headers?.Prefer });
        if (state.jobMode === 'throw') throw new Error('SYNTHETIC-INTERNAL at /srv/app.js:12');
        if (state.jobMode === 'extra-field') return { ...job, internal_note: 'SYNTHETIC-SECRET' };
        if (state.jobMode === 'unsafe-key') return { ...job, '<img src=x>': 'SYNTHETIC-SECRET' };
        if (state.jobMode === 'bad-enum') return { ...job, state: 'exploded' };
        return job;
      },
    },
    {
      operationId: 'listPauses',
      name: 'listPausesStub',
      handler: (a) => {
        spies.listPauses(a.query);
        return validBody('listPauses');
      },
    },
    {
      operationId: 'deleteAsset',
      name: 'deleteAssetStub',
      status: 202,
      handler: (a) => {
        spies.deleteAsset(a.query);
        return validBody('deleteAsset');
      },
    },
    {
      operationId: 'putBrandRule',
      name: 'putBrandRuleStub',
      handler: (a) => {
        spies.putBrandRule(a.body);
        return validBody('putBrandRule');
      },
    },
    {
      operationId: 'getUsage',
      name: 'getUsageStub',
      handler: (a) => {
        spies.getUsage(a.query);
        return validBody('getUsage');
      },
    },
    {
      operationId: 'verifyOtp',
      name: 'verifyOtpStub',
      status: 200,
      handler: (a) => {
        spies.verifyOtp(a.body);
        return validBody('verifyOtp');
      },
    },
    {
      operationId: 'createBrandProfileVersion',
      name: 'createBrandProfileVersionStub',
      status: 201,
      handler: (a) => {
        spies.createBrandProfileVersion(a.body);
        return validBody('createBrandProfileVersion');
      },
    },
  ]);
  return startApp([C]);
}
