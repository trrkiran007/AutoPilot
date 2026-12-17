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
  version: number;
  created_at: Date;
}

// A workspace is visible to a user through a live (not revoked) membership: of that workspace, or a tenant_owner one
// (workspace_id IS NULL, tenant-wide, ruled by the delivery lead). The tenant boundary is the database's (forced RLS on
// the transaction's app.tenant_id), and the membership is matched on the workspace's own tenant as well.
const VISIBLE = `w.archived_at IS NULL AND EXISTS (
  SELECT 1 FROM memberships m
   WHERE m.tenant_id = w.tenant_id AND m.user_id = $1 AND m.revoked_at IS NULL
     AND (m.workspace_id = w.id OR (m.workspace_id IS NULL AND m.role = 'tenant_owner')))`;
const COLUMNS = 'w.id, w.name, w.slug, w.timezone, w.version, w.created_at';

/** Tenancy reads. Every query runs in the request's transaction (RequestDb), so RLS applies and no tenant is chosen here. */
@Injectable()
export class TenancyRepository {
  constructor(private readonly db: RequestDb) {}

  async tenant(): Promise<TenantRow | null> {
    const r = await this.db.query<TenantRow>(
      `SELECT t.id, t.name, t.legal_name, t.gstin, t.status, t.plan_code, t.created_at FROM tenants t
        WHERE t.id = $1
          AND EXISTS (SELECT 1 FROM memberships m
                       WHERE m.tenant_id = t.id AND m.user_id = $2 AND m.revoked_at IS NULL)`,
      [this.db.tenantId, this.db.userId],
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
