import { Global, Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import pg from 'pg';
import { RELEASE, writeRecord } from '../contract/telemetry';
import { DB_CONFIG, loadDatabaseConfig, type DatabaseConfig } from './config';
import { PG_POOL } from './pool.token';
import { RequestDb } from './request-context';
import { TenantTransactionInterceptor } from './tenant-transaction.interceptor';

/**
 * The application pool, from `DATABASE_URL` (a login that is a member of `brandpilot_app`, never the table owner).
 * With no DATABASE_URL there is no pool: the app still starts (health is public, and the unit specs boot it bare), but
 * every request that needs the database fails closed with the generic 500. main.ts refuses to start without it.
 */
export function createPool(url: string | undefined): pg.Pool | null {
  if (!url) return null;
  const pool = new pg.Pool({
    connectionString: url,
    max: 10,
    // A request that dies mid-transaction must not hold its connection (and its locks) forever.
    idle_in_transaction_session_timeout: 30_000,
  });
  // An idle client can fail (database restart); without a listener that is an uncaught exception. The record carries
  // no error message and no connection detail: those can hold the connection string.
  pool.on('error', () => {
    writeRecord({ event: 'db.pool_error', level: 'error', release: RELEASE });
  });
  return pool;
}

@Global()
@Module({
  providers: [
    { provide: DB_CONFIG, useFactory: () => loadDatabaseConfig(process.env) },
    {
      provide: PG_POOL,
      inject: [DB_CONFIG],
      useFactory: (config: DatabaseConfig) => createPool(config.databaseUrl),
    },
    RequestDb,
    // Registered by this module, which AppModule imports BEFORE ContractModule, so it wraps the contract interceptor:
    // a request with no session is refused (401) before its parameters are parsed, and a response that breaks the
    // contract rolls the transaction back.
    { provide: APP_INTERCEPTOR, useClass: TenantTransactionInterceptor },
  ],
  exports: [PG_POOL, DB_CONFIG, RequestDb],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool | null) {}

  /** `app.close()` ends the pool: no connection outlives the app. */
  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
  }
}
