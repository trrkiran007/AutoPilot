import { Controller, Get } from '@nestjs/common';
import { ContractOperation } from './platform/contract';

@Controller('health')
export class HealthController {
  @Get()
  @ContractOperation('getHealth')
  getHealth(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
