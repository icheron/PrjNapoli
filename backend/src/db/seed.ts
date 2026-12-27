import fs from 'fs';
import path from 'path';
import { config } from '../config/index.js';
import { PostgresSync } from './postgres-sync.js';
import { UserService } from '../services/user.service.js';
import { TestEngineService } from '../services/test-engine.service.js';
import { UserRole } from '../common/types.js';

/**
 * Idempotent production/development seed script.
 * - Bootstraps initial Super Administrator invitation tokens (no hardcoded passwords).
 * - Imports & publishes default sample test definitions if not already present.
 */
async function seed() {
  console.log('[Seed] Initializing database connection...');
  await PostgresSync.initialize();

  const invitations = await UserService.bootstrapSuperAdmins();
  const protocol = config.NODE_ENV === 'production' ? 'https' : 'http';

  if (invitations.length > 0) {
    console.log(`[Seed] Ready Super Administrator invitations (${invitations.length}):`);
    for (const inv of invitations) {
      console.log(`  > ${inv.email}`);
      console.log(`    Activation URL: ${protocol}://${config.APP_DOMAIN}/activate?token=${inv.activationToken}`);
    }
  } else {
    console.log('[Seed] Initial Super Administrator accounts already exist and are active.');
  }

  const sampleFiles = [
    '../sample-tests/synthetic_bdi_inventory.json',
    '../sample-tests/workplace_stress_multilingual.json'
  ];

  for (const relPath of sampleFiles) {
    const fullPath = path.resolve(process.cwd(), relPath);
    if (!fs.existsSync(fullPath)) continue;

    try {
      const json = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      const imported = await TestEngineService.importTestDefinition(
        { id: 'SYSTEM_BOOTSTRAP', role: UserRole.SUPER_ADMIN },
        json
      );
      await TestEngineService.publishTestVersion(
        { id: 'SYSTEM_BOOTSTRAP', role: UserRole.SUPER_ADMIN },
        imported.versionId
      );
      console.log(`[Seed] Imported & published ${json.test.code} (v${imported.version})`);
    } catch (err: any) {
      if (err?.message?.includes('immutable')) {
        console.log(`[Seed] Sample test already published (${path.basename(fullPath)}), skipping.`);
      } else {
        console.warn(`[Seed] Notice for ${path.basename(fullPath)}:`, err?.message || err);
      }
    }
  }

  await PostgresSync.shutdown();
  console.log('[Seed] Done.');
}

seed().catch(async (err) => {
  console.error('[Seed] Fatal error:', err);
  await PostgresSync.shutdown().catch(() => {});
  process.exit(1);
});
