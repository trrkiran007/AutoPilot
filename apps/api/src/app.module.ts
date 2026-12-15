import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { ContractModule } from './platform/contract';

// Production routes are exactly the contract's implemented set: GET /api/v1/health → getHealth (spec AC-4).
@Module({ imports: [ContractModule], controllers: [HealthController] })
export class AppModule {}
