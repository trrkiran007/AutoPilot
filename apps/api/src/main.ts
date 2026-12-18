import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DB_CONFIG, type DatabaseConfig } from './platform/database';
import { APP_OPTIONS, configureApp } from './app.setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, APP_OPTIONS);
  // Fail at boot, not on the first request: the API has no tenant context without its database. The config was read
  // and validated once, by DatabaseModule.
  if (!app.get<DatabaseConfig>(DB_CONFIG).databaseUrl) throw new Error('DATABASE_URL is required');
  configureApp(app);
  await app.listen(Number(process.env.PORT ?? 3000));
}

void bootstrap();
