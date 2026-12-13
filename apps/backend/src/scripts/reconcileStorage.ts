import { initDatabase, closeDatabase, getDatabase } from '../repositories/db.js';
import { storageService } from '../services/storage.service.js';
import { logger } from '../utils/logger.js';

async function main() {
  logger.info('[CLI Maintenance] Starting storage and database consistency reconciliation...');
  initDatabase();
  const db = getDatabase();

  // 1. Fetch all photos
  const stmt = db.prepare('SELECT id, client_id, storage_key, thumbnail_key, file_size FROM photos');
  const photos = stmt.all() as {
    id: string;
    client_id: string;
    storage_key: string;
    thumbnail_key: string;
    file_size: number;
  }[];

  logger.info(`[CLI Maintenance] Reconciling ${photos.length} photo records...`);

  let verified = 0;
  let missingFiles = 0;

  for (const photo of photos) {
    const mainExists = await storageService.exists(photo.storage_key);
    const thumbExists = await storageService.exists(photo.thumbnail_key);

    if (mainExists && thumbExists) {
      verified++;
    } else {
      missingFiles++;
      logger.warn(`[CLI Maintenance] Missing storage artifact for photo ${photo.id}: main=${mainExists}, thumb=${thumbExists}`);
    }
  }

  logger.info(`[CLI Maintenance] Reconciliation complete: ${verified} verified, ${missingFiles} inconsistencies detected.`);
  closeDatabase();
  process.exit(0);
}

main().catch((err) => {
  logger.error('[CLI Maintenance] Error during reconciliation:', { error: err.message || String(err) });
  process.exit(1);
});
