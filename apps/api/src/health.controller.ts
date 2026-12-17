import { Controller, Get } from '@nestjs/common';
import { ContractOperation } from './platform/contract';
import { PublicRoute } from './platform/database';

@Controller('health')
export class HealthController {
  @Get()
  @PublicRoute()
  @ContractOperation('getHealth')
  getHealth(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
