import { initDatabase, closeDatabase, getDatabase } from '../repositories/db.js';
import { storageService } from '../services/storage.service.js';
import { logger } from '../utils/logger.js';

async function main() {
  logger.info('[CLI Maintenance] Starting storage and database consistency reconciliation...');
  initDatabase();
  const db = getDatabase();

  const stmt = db.prepare(
    'SELECT id, user_id, original_storage_key, processed_storage_key, thumbnail_key, file_size FROM photos WHERE deleted_at IS NULL'
  );
  const photos = stmt.all() as {
    id: string;
    user_id: string;
    original_storage_key: string;
    processed_storage_key: string;
    thumbnail_key: string;
    file_size: number;
  }[];

  logger.info(`[CLI Maintenance] Reconciling ${photos.length} photo records...`);

  let verified = 0;
  let missingFiles = 0;

  for (const photo of photos) {
    const processedExists = await storageService.exists(photo.processed_storage_key);
    const originalExists =
      photo.original_storage_key === photo.processed_storage_key
        ? processedExists
        : await storageService.exists(photo.original_storage_key);
    const thumbExists = await storageService.exists(photo.thumbnail_key);

    if (processedExists && originalExists && thumbExists) {
      verified++;
    } else {
      missingFiles++;
      logger.warn(
        `[CLI Maintenance] Missing storage artifact for photo ${photo.id}: processed=${processedExists}, original=${originalExists}, thumb=${thumbExists}`
      );
    }
  }

  logger.info(
    `[CLI Maintenance] Reconciliation complete: ${verified} verified, ${missingFiles} inconsistencies detected.`
  );
  closeDatabase();
  process.exit(0);
}

main().catch((err) => {
  logger.error('[CLI Maintenance] Error during reconciliation:', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
