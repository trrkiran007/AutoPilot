import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { TenancyModule } from './modules/tenancy/tenancy.module';
import { ContractModule } from './platform/contract';
import { DatabaseModule } from './platform/database';

// Production routes are the contract operations that are built: getHealth, plus the tenancy reads getTenant,
// listWorkspaces and getWorkspace (BE-004).
// DatabaseModule is listed BEFORE ContractModule on purpose: the session and transaction interceptor then wraps the
// contract interceptor (see database.module.ts).
@Module({
  imports: [DatabaseModule, ContractModule, TenancyModule],
  controllers: [HealthController],
})
export class AppModule {}
