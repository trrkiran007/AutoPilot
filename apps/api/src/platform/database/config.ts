import { z } from 'zod';

export const DB_CONFIG = Symbol('DB_CONFIG');

// D-014: configuration is validated with zod, once, at boot. The URL carries credentials, so it is never part of an error.
const DatabaseConfigSchema = z.object({
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\/\S+$/)
    .optional(),
});

export interface DatabaseConfig {
  /** Absent only where the app is booted without a database (unit specs); main.ts refuses to start without it. */
  readonly databaseUrl: string | undefined;
}

/** The only reader of DATABASE_URL. An empty value counts as unset; a malformed one fails with a fixed message. */
export function loadDatabaseConfig(env: NodeJS.ProcessEnv): DatabaseConfig {
  const raw = env.DATABASE_URL === '' ? undefined : env.DATABASE_URL;
  const parsed = DatabaseConfigSchema.safeParse({ DATABASE_URL: raw });
  if (!parsed.success) throw new Error('DATABASE_URL is not a postgres connection URL');
  return { databaseUrl: parsed.data.DATABASE_URL };
}
