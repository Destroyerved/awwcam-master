import { initDatabase, closeDatabase } from '../repositories/db.js';
import { maintenanceService } from '../services/maintenance.service.js';
import { logger } from '../utils/logger.js';

async function main() {
  logger.info('[CLI Maintenance] Initializing database and storage audit...');
  initDatabase();

  const audit = await maintenanceService.auditOrphans();
  logger.info(`[CLI Maintenance] Audit Summary:`);
  logger.info(`- Total storage files: ${audit.totalStorageFiles}`);
  logger.info(`- Total DB records: ${audit.totalDbRecords}`);
  logger.info(`- Unreferenced storage files: ${audit.unreferencedFiles.length}`);
  logger.info(`- DB records with missing files: ${audit.missingFiles.length}`);

  if (audit.unreferencedFiles.length > 0) {
    logger.info(`[CLI Maintenance] Cleaning ${audit.unreferencedFiles.length} orphaned storage files...`);
    const cleanup = await maintenanceService.cleanupOrphans({ deleteUnreferenced: true });
    logger.info(`[CLI Maintenance] Successfully removed ${cleanup.deletedStorageFiles.length} orphaned files.`);
  } else {
    logger.info('[CLI Maintenance] No orphaned files detected. Storage is clean!');
  }

  closeDatabase();
  process.exit(0);
}

main().catch((err) => {
  logger.error('[CLI Maintenance] Error running cleanup:', err);
  process.exit(1);
});
