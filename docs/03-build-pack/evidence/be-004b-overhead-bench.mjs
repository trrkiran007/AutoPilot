// BE-004b: per-query and per-request cost of the tenant-integrity layer. Run against any throwaway Postgres:
//   BENCH_DATABASE_URL=postgres://postgres:x@localhost:5432/postgres node docs/03-build-pack/evidence/be-004b-overhead-bench.mjs
// Prints microseconds per operation as JSON. SYNTHETIC: it only runs SELECTs and BEGIN/COMMIT/DISCARD ALL.
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../../apps/api/package.json', import.meta.url));
const pg = require('pg');

const url = process.env.BENCH_DATABASE_URL;
if (!url) throw new Error('set BENCH_DATABASE_URL');
const c = new pg.Client({ connectionString: url });
await c.connect();
const ext = (text, values = []) => ({ text, values, queryMode: 'extended' });
const CHECK =
  "SELECT pg_catalog.current_setting('app.tenant_id', true) AS tenant, (pg_catalog.pg_backend_pid()::pg_catalog.text || ':' || pg_catalog.date_part('epoch', pg_catalog.transaction_timestamp())::pg_catalog.text) AS txn";
const N = 20000;
const M = 3000;
const us = async (n, f) => {
  for (let i = 0; i < n / 10; i++) await f();
  const s = process.hrtime.bigint();
  for (let i = 0; i < n; i++) await f();
  return Number(process.hrtime.bigint() - s) / n / 1000;
};

await c.query('BEGIN');
await c.query("SELECT set_config('app.tenant_id','t1',true)");
const txn = (await c.query(CHECK)).rows[0].txn;
const query = () => c.query(ext('SELECT $1::int AS x', [1]));
const base = await us(N, query);
const withCheck = await us(N, async () => {
  await query();
  const r = (await c.query(ext(CHECK))).rows[0];
  if (r.tenant !== 't1' || r.txn !== txn) throw new Error('check failed');
});
await c.query('COMMIT');
const plainTxn = await us(M, async () => {
  await c.query('BEGIN');
  await c.query('COMMIT');
});
const txnReset = await us(M, async () => {
  await c.query('BEGIN');
  await c.query('COMMIT');
  await c.query('DISCARD ALL');
});
console.log(
  JSON.stringify({
    query_us: base,
    query_plus_check_us: withCheck,
    check_overhead_us_per_query: withCheck - base,
    discard_all_us_per_request: txnReset - plainTxn,
  }),
);
await c.end();
