import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { TenancyModule } from './modules/tenancy/tenancy.module';
import { ContractModule } from './platform/contract';
import { DatabaseModule } from './platform/database';
import { IdempotencyModule } from './platform/idempotency';

// Production routes are the contract operations that are built: getHealth, plus the tenancy reads getTenant,
// listWorkspaces and getWorkspace (BE-004).
// DatabaseModule is listed BEFORE ContractModule on purpose: the session and transaction interceptor then wraps the
// contract interceptor (see database.module.ts). IdempotencyModule comes after both: its interceptor runs inside the
// tenant transaction and after the contract boundary (BE-007).
@Module({
  imports: [DatabaseModule, ContractModule, IdempotencyModule, TenancyModule],
  controllers: [HealthController],
})
export class AppModule {}
