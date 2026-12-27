import fs from 'fs';
import path from 'path';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { PostgresSync } from './db/postgres-sync.js';
import { UserService } from './services/user.service.js';
import { TestEngineService } from './services/test-engine.service.js';
import { UserRole } from './common/types.js';

async function bootstrap() {
  console.log('========================================================');
  console.log('  NAPOLI-01A: Psychological Assessment Platform Core    ');
  console.log('========================================================');

  // 0. Connect to PostgreSQL via Prisma (when configured) and hydrate state
  await PostgresSync.initialize();

  // 1. Bootstrap Initial Super Administrators (Constanciai@gmail.com, i.constancia@rvrconsult.com)
  const invitations = await UserService.bootstrapSuperAdmins();
  console.log(`[Bootstrap] Generated ${invitations.length} initial Super Administrator invitation tokens:`);
  for (const inv of invitations) {
    const protocol = config.NODE_ENV === 'production' ? 'https' : 'http';
    console.log(`  > SuperAdmin: ${inv.email}`);
    console.log(`    Activation Token: ${inv.activationToken}`);
    console.log(`    Link: ${protocol}://${config.APP_DOMAIN}/activate?token=${inv.activationToken}`);
  }

  // 2. Load and publish default validated synthetic psychological tests
  try {
    const synthBdiPath = path.resolve(process.cwd(), '../sample-tests/synthetic_bdi_inventory.json');
    if (fs.existsSync(synthBdiPath)) {
      const bdiJson = JSON.parse(fs.readFileSync(synthBdiPath, 'utf8'));
      const imported = await TestEngineService.importTestDefinition(
        { id: 'SYSTEM_BOOTSTRAP', role: UserRole.SUPER_ADMIN },
        bdiJson
      );
      await TestEngineService.publishTestVersion(
        { id: 'SYSTEM_BOOTSTRAP', role: UserRole.SUPER_ADMIN },
        imported.versionId
      );
      console.log(`[Bootstrap] Ingested and published default test: ${bdiJson.test.code} (v${imported.version})`);
    }
  } catch (err: any) {
    console.warn('[Bootstrap] Notice loading default test:', err.message);
  }

  const app = createApp();
  const server = app.listen(config.PORT, () => {
    console.log(`[Server] NAPOLI API server running on http://localhost:${config.PORT} (db=${PostgresSync.getMode()})`);
    console.log(`[Server] Health check: http://localhost:${config.PORT}/health`);
  });

  const handleShutdown = async (signal: string) => {
    console.log(`[Server] Received ${signal}. Flushing database writes and shutting down...`);
    server.close(async () => {
      await PostgresSync.shutdown();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void handleShutdown('SIGTERM'));
  process.on('SIGINT', () => void handleShutdown('SIGINT'));
}

bootstrap().catch(err => {
  console.error('[Fatal Bootstrap Error]', err);
  process.exit(1);
});
