// QA-002a, first part: the isolation-suite entries for the routes BE-004 adds (written from the contract, not from code).
// Each later story's QA part appends its own entries. `foreignId` picks, from the SYNTHETIC world, an id that belongs to the
// OTHER tenant; the matrix test calls the route as tenant A with it and expects 404 `not_found`.
import type { World } from '../support/db';

export interface IsolationEntry {
  operationId: string;
  path: string; // contract path
  /** For routes that take a tenant-scoped id: the id of a resource owned by tenant B. */
  foreignId?: (w: World) => string;
  /** Layer from critical-risk-tests.md §2.1. */
  layer: 'L1';
}

export const ENTRIES: IsolationEntry[] = [
  { operationId: 'getTenant', path: '/tenant', layer: 'L1' },
  { operationId: 'listWorkspaces', path: '/workspaces', layer: 'L1' },
  {
    operationId: 'getWorkspace',
    path: '/workspaces/{workspaceId}',
    foreignId: (w) => w.B.ws,
    layer: 'L1',
  },
];

/** Tenant-scoped tables BE-004 touches: the L3 entries (RLS forced, fail-closed, WITH CHECK). */
export const TABLES = ['tenants', 'workspaces', 'memberships', 'auth_sessions'] as const;
