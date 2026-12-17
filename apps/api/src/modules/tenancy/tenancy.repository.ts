import { Injectable } from '@nestjs/common';
import { RequestDb } from '../../platform/database';

export interface TenantRow {
  id: string;
  name: string;
  legal_name: string | null;
  gstin: string | null;
  status: 'active' | 'suspended' | 'closed';
  plan_code: string;
  created_at: Date;
}
export interface WorkspaceRow {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  created_at: Date;
}

// A workspace is visible to a user only through their own live (not revoked) membership of that workspace. The tenant
// boundary is the database's (forced RLS on the transaction's app.tenant_id); the membership test is the caller's.
const VISIBLE = `w.archived_at IS NULL AND EXISTS (
  SELECT 1 FROM memberships m
   WHERE m.tenant_id = w.tenant_id AND m.workspace_id = w.id AND m.user_id = $1 AND m.revoked_at IS NULL)`;
const COLUMNS = 'w.id, w.name, w.slug, w.timezone, w.created_at';

/** Tenancy reads. Every query runs in the request's transaction (RequestDb), so RLS applies and no tenant is chosen here. */
@Injectable()
export class TenancyRepository {
  constructor(private readonly db: RequestDb) {}

  async tenant(): Promise<TenantRow | null> {
    const r = await this.db.query<TenantRow>(
      'SELECT id, name, legal_name, gstin, status, plan_code, created_at FROM tenants WHERE id = $1',
      [this.db.tenantId],
    );
    return r.rows[0] ?? null;
  }

  async workspace(id: string): Promise<WorkspaceRow | null> {
    const r = await this.db.query<WorkspaceRow>(
      `SELECT ${COLUMNS} FROM workspaces w WHERE w.id = $2 AND ${VISIBLE}`,
      [this.db.userId, id],
    );
    return r.rows[0] ?? null;
  }

  /** Up to `limit + 1` rows, so the caller can tell whether there are more. */
  async workspaces(limit: number): Promise<WorkspaceRow[]> {
    const r = await this.db.query<WorkspaceRow>(
      `SELECT ${COLUMNS} FROM workspaces w WHERE ${VISIBLE} ORDER BY w.created_at, w.id LIMIT $2`,
      [this.db.userId, limit + 1],
    );
    return r.rows;
  }
}
