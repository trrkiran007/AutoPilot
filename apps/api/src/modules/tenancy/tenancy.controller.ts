import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { ContractOperation, InvalidCursorError } from '../../platform/contract';
import { RequestDb } from '../../platform/database';
import { TenancyRepository, type TenantRow, type WorkspaceRow } from './tenancy.repository';

const toTenant = (t: TenantRow) => ({
  id: t.id,
  name: t.name,
  legal_name: t.legal_name,
  gstin: t.gstin,
  status: t.status,
  plan_code: t.plan_code,
  created_at: t.created_at.toISOString(),
});
const toWorkspace = (w: WorkspaceRow) => ({
  id: w.id,
  name: w.name,
  slug: w.slug,
  timezone: w.timezone,
  created_at: w.created_at.toISOString(),
});

// Parameters arrive already parsed by the contract boundary (generated zod schemas); nothing is validated here.
@Controller('tenant')
export class TenantController {
  constructor(private readonly repo: TenancyRepository) {}

  @Get()
  @ContractOperation('getTenant')
  async getTenant() {
    const tenant = await this.repo.tenant();
    if (!tenant) throw new NotFoundException();
    return toTenant(tenant);
  }
}

@Controller('workspaces')
export class WorkspacesController {
  constructor(
    private readonly repo: TenancyRepository,
    private readonly db: RequestDb,
  ) {}

  @Get()
  @ContractOperation('listWorkspaces')
  async listWorkspaces(@Query() query: { limit: number; cursor?: string }) {
    // Cursors are signed (contract), and no signing key exists yet: this API issues none, so any presented cursor is
    // one it did not issue. Governed v1 allows one workspace per tenant, so the first page is the whole list.
    if (query.cursor !== undefined) throw new InvalidCursorError();
    const rows = await this.repo.workspaces(query.limit);
    // `has_more: true` with `next_cursor: null` would promise a page nobody can fetch. With one workspace per tenant
    // (limit >= 1) it cannot happen; if it ever does, fail closed (generic 500) rather than silently truncate.
    if (rows.length > query.limit)
      throw new Error('more workspaces than one page, and no cursor to offer');
    return {
      data: rows.map(toWorkspace),
      page: { limit: query.limit, next_cursor: null, has_more: false },
    };
  }

  @Get(':workspaceId')
  @ContractOperation('getWorkspace')
  async getWorkspace(@Param('workspaceId') workspaceId: string) {
    // Another tenant's id, an id with no membership, a revoked membership and an id that does not exist are one and
    // the same answer: the 404 envelope.
    const workspace = await this.repo.workspace(workspaceId);
    if (!workspace) throw new NotFoundException();
    // The contract derives the ETag from the row's version: stable while unchanged, new when the row changes.
    // Sent only once the transaction has committed (the interceptor applies it).
    this.db.setResponseHeader('ETag', `"${workspace.version}"`);
    return toWorkspace(workspace);
  }
}
