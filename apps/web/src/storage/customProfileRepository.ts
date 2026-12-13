import { getDB, type StoredCustomProfileRecord } from './db';
import type { DigicamProfile } from '../digicams/types';

export const customProfileRepository = {
  async listCustomProfiles(): Promise<DigicamProfile[]> {
    try {
      const db = await getDB();
      const records = await db.getAllFromIndex('customProfiles', 'by-updatedAt');
      return records.reverse().map((r) => r.profile);
    } catch {
      return [];
    }
  },

  async saveCustomProfile(profile: DigicamProfile): Promise<StoredCustomProfileRecord> {
    const db = await getDB();
    const now = Date.now();
    const record: StoredCustomProfileRecord = {
      id: profile.id,
      name: profile.name,
      code: profile.code || 'CU',
      baseProfileId: profile.baseProfileId || profile.id,
      category: profile.filmCategory || profile.category || 'experimental',
      description: profile.description,
      profile: {
        ...profile,
        isCustom: true,
      },
      createdAt: now,
      updatedAt: now,
    };
    await db.put('customProfiles', record);
    return record;
  },

  async deleteCustomProfile(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('customProfiles', id);
  },
};
