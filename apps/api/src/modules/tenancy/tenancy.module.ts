import { Module } from '@nestjs/common';
import { TenantController, WorkspacesController } from './tenancy.controller';
import { TenancyRepository } from './tenancy.repository';

@Module({
  controllers: [TenantController, WorkspacesController],
  providers: [TenancyRepository],
})
export class TenancyModule {}
