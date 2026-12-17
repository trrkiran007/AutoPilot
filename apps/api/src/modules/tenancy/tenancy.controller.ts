import { Controller, Get, NotFoundException, Param, Query, Res } from '@nestjs/common';
import { ContractOperation, InvalidCursorError } from '../../platform/contract';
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
  constructor(private readonly repo: TenancyRepository) {}

  @Get()
  @ContractOperation('listWorkspaces')
  async listWorkspaces(@Query() query: { limit: number; cursor?: string }) {
    // Cursors are signed (contract), and no signing key exists yet: this API issues none, so any presented cursor is
    // one it did not issue. Governed v1 allows one workspace per tenant, so the first page is the whole list.
    if (query.cursor !== undefined) throw new InvalidCursorError();
    const rows = await this.repo.workspaces(query.limit);
    return {
      data: rows.slice(0, query.limit).map(toWorkspace),
      page: { limit: query.limit, next_cursor: null, has_more: rows.length > query.limit },
    };
  }

  @Get(':workspaceId')
  @ContractOperation('getWorkspace')
  async getWorkspace(
    @Param('workspaceId') workspaceId: string,
    @Res({ passthrough: true }) res: { setHeader(name: string, value: string): void },
  ) {
    // Another tenant's id, an id with no membership, a revoked membership and an id that does not exist are one and
    // the same answer: the 404 envelope.
    const workspace = await this.repo.workspace(workspaceId);
    if (!workspace) throw new NotFoundException();
    // The contract derives the ETag from the row's version: stable while unchanged, new when the row changes.
    res.setHeader('ETag', `"${workspace.version}"`);
    return toWorkspace(workspace);
  }
}
