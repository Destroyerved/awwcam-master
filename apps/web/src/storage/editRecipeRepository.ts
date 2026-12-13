import type { EditRecipe } from '@awwcam/shared-types';
import { getDB, type StoredEditRecipeRecord } from './db';

export const editRecipeRepository = {
  async getRecipe(photoId: string): Promise<EditRecipe | undefined> {
    const db = await getDB();
    const rec = await db.get('editRecipes', photoId);
    return rec?.editRecipe;
  },

  async saveRecipe(photoId: string, editRecipe: EditRecipe): Promise<StoredEditRecipeRecord> {
    const db = await getDB();
    const record: StoredEditRecipeRecord = {
      photoId,
      editRecipe,
      updatedAt: Date.now(),
    };
    await db.put('editRecipes', record);
    return record;
  },

  async deleteRecipe(photoId: string): Promise<void> {
    const db = await getDB();
    await db.delete('editRecipes', photoId);
  },
};
