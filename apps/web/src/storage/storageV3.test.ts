import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getDB, closeDB } from './db';
import { photoRepository } from './photoRepository';
import { albumRepository } from './albumRepository';
import { customProfileRepository } from './customProfileRepository';
import { editRecipeRepository } from './editRecipeRepository';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';
import { CCD_03_POCKET, createCustomProfileVariation } from '../digicams/registry';

describe('IndexedDB v3 Storage (Albums, Custom Profiles, Edit Recipes, Favorites, EXIF)', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('photos');
    await db.clear('albums');
    await db.clear('customProfiles');
    await db.clear('editRecipes');
  });

  afterEach(async () => {
    await closeDB();
  });

  it('preserves rawBlob, toggles favorites, and updates non-destructive editRecipes and EXIF metadata', async () => {
    const rawBlob = new Blob(['raw-frame'], { type: 'image/jpeg' });
    const editedBlob = new Blob(['edited-frame'], { type: 'image/jpeg' });

    const saved = await photoRepository.savePhoto({
      blob: editedBlob,
      rawBlob,
      filterId: 'classic',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3',
      width: 1920,
      height: 1440,
      filmProfileId: 'ccd-03',
    });

    expect(saved.rawBlob).toBe(rawBlob);

    const isFav = await photoRepository.toggleFavorite(saved.id);
    expect(isFav).toBe(true);

    const updatedMeta = await photoRepository.updatePhotoMetadata(saved.id, {
      title: 'Golden Dusk',
      tags: ['street', '35mm'],
      gpsStripped: true,
    });
    expect(updatedMeta?.exifMetadata?.title).toBe('Golden Dusk');

    const newRecipeBlob = new Blob(['re-graded'], { type: 'image/jpeg' });
    const updatedRecipe = await photoRepository.updatePhotoRecipe(saved.id, {
      blob: newRecipeBlob,
      filmProfileId: 'film-07',
      editRecipe: {
        schemaVersion: 1,
        filmProfileId: 'film-07',
        filmStrength: 0.8,
        filterId: 'none',
        photoMode: 'none',
        paletteId: 'none',
        aspectRatio: '4:3',
        frameStyle: 'none',
        adjustments: { exposure: 0.2 },
        mirrorSelfie: false,
      },
    });
    expect(updatedRecipe?.rawBlob).toBeDefined();
    expect(updatedRecipe?.blob).toBe(newRecipeBlob);
    expect(updatedRecipe?.filmProfileId).toBe('film-07');

    const storedRecipe = await editRecipeRepository.getRecipe(saved.id);
    expect(storedRecipe?.filmProfileId).toBe('film-07');
    expect(storedRecipe?.filmStrength).toBe(0.8);
  });

  it('creates, updates, populates, and deletes albums', async () => {
    const album = await albumRepository.createAlbum({ name: 'Tokyo Night Roll' });
    expect(album.name).toBe('Tokyo Night Roll');

    const saved = await photoRepository.savePhoto({
      blob: new Blob(['p1'], { type: 'image/jpeg' }),
      filterId: 'none',
      adjustments: DEFAULT_ADJUSTMENT_VALUES,
      aspectRatio: '4:3',
      width: 1200,
      height: 900,
    });

    const updated = await albumRepository.addPhotosToAlbum(album.id, [saved.id]);
    expect(updated?.photoIds).toEqual([saved.id]);

    const photo = await photoRepository.getPhoto(saved.id);
    expect(photo?.albumIds).toContain(album.id);

    await albumRepository.removePhotoFromAlbum(album.id, saved.id);
    const afterRemove = await albumRepository.getAlbum(album.id);
    expect(afterRemove?.photoIds).toEqual([]);
  });

  it('saves and lists custom film variations in customProfiles store', async () => {
    const custom = createCustomProfileVariation({
      baseProfile: CCD_03_POCKET,
      name: 'Pocket Warm Bloom',
      bloomStrength: 0.35,
      defaultStrength: 0.9,
    });

    await customProfileRepository.saveCustomProfile(custom);
    const list = await customProfileRepository.listCustomProfiles();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('POCKET WARM BLOOM');
    expect(list[0].bloom?.strength).toBe(0.35);
  });
});
