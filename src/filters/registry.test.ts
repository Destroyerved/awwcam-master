import { describe, it, expect } from 'vitest';
import { FILTER_REGISTRY, DEFAULT_FILTER_ID, getFilterById } from './registry';

describe('FILTER_REGISTRY', () => {
  it('contains exactly 8 ordered filter definitions', () => {
    expect(FILTER_REGISTRY).toHaveLength(8);
    const expectedIds = [
      'classic',
      'soft-mono',
      'noir',
      'silver',
      'high-contrast',
      'grain',
      'faded',
      'deep-black',
    ];
    expect(FILTER_REGISTRY.map((f) => f.id)).toEqual(expectedIds);
  });

  it('verifies 1. CLASSIC values', () => {
    const classic = FILTER_REGISTRY[0];
    expect(classic.id).toBe('classic');
    expect(classic.label).toBe('CLASSIC');
    expect(classic.blackPoint).toBe(0.03);
    expect(classic.whitePoint).toBe(0.97);
    expect(classic.gamma).toBe(1.0);
    expect(classic.contrast).toBe(1.05);
    expect(classic.grain).toBe(0.02);
    expect(classic.vignette).toBe(0.05);
  });

  it('verifies 2. SOFT MONO values', () => {
    const filter = FILTER_REGISTRY[1];
    expect(filter.label).toBe('SOFT MONO');
    expect(filter.blackPoint).toBe(0.08);
    expect(filter.whitePoint).toBe(0.92);
    expect(filter.gamma).toBe(0.92);
    expect(filter.contrast).toBe(0.85);
    expect(filter.grain).toBe(0.03);
    expect(filter.vignette).toBe(0.03);
  });

  it('verifies 3. NOIR values', () => {
    const filter = FILTER_REGISTRY[2];
    expect(filter.label).toBe('NOIR');
    expect(filter.blackPoint).toBe(0.0);
    expect(filter.whitePoint).toBe(1.0);
    expect(filter.gamma).toBe(1.15);
    expect(filter.contrast).toBe(1.35);
    expect(filter.grain).toBe(0.05);
    expect(filter.vignette).toBe(0.25);
  });

  it('verifies 4. SILVER values', () => {
    const filter = FILTER_REGISTRY[3];
    expect(filter.label).toBe('SILVER');
    expect(filter.blackPoint).toBe(0.05);
    expect(filter.whitePoint).toBe(1.0);
    expect(filter.gamma).toBe(1.0);
    expect(filter.contrast).toBe(0.95);
    expect(filter.exposure).toBe(0.05);
    expect(filter.grain).toBe(0.015);
    expect(filter.vignette).toBe(0.05);
  });

  it('verifies 5. HIGH CONTRAST values', () => {
    const filter = FILTER_REGISTRY[4];
    expect(filter.label).toBe('HIGH CONTRAST');
    expect(filter.blackPoint).toBe(0.0);
    expect(filter.whitePoint).toBe(1.0);
    expect(filter.gamma).toBe(1.0);
    expect(filter.contrast).toBe(1.6);
    expect(filter.grain).toBe(0.02);
    expect(filter.vignette).toBe(0.08);
  });

  it('verifies 6. GRAIN values', () => {
    const filter = FILTER_REGISTRY[5];
    expect(filter.label).toBe('GRAIN');
    expect(filter.blackPoint).toBe(0.03);
    expect(filter.whitePoint).toBe(0.97);
    expect(filter.gamma).toBe(1.0);
    expect(filter.contrast).toBe(1.05);
    expect(filter.grain).toBe(0.12);
    expect(filter.vignette).toBe(0.05);
    expect(filter.grainSize).toBeGreaterThan(1.0);
  });

  it('verifies 7. FADED values', () => {
    const filter = FILTER_REGISTRY[6];
    expect(filter.label).toBe('FADED');
    expect(filter.blackPoint).toBe(0.15);
    expect(filter.whitePoint).toBe(0.85);
    expect(filter.gamma).toBe(0.9);
    expect(filter.contrast).toBe(0.7);
    expect(filter.grain).toBe(0.04);
    expect(filter.vignette).toBe(0.02);
  });

  it('verifies 8. DEEP BLACK values', () => {
    const filter = FILTER_REGISTRY[7];
    expect(filter.label).toBe('DEEP BLACK');
    expect(filter.blackPoint).toBe(0.0);
    expect(filter.whitePoint).toBe(0.95);
    expect(filter.gamma).toBe(1.1);
    expect(filter.contrast).toBe(1.25);
    expect(filter.grain).toBe(0.03);
    expect(filter.vignette).toBe(0.15);
  });

  it('defaults to CLASSIC filter ID', () => {
    expect(DEFAULT_FILTER_ID).toBe('classic');
  });

  it('safely falls back to CLASSIC if unknown or malformed ID is requested', () => {
    expect(getFilterById('non-existent-filter').id).toBe('classic');
    expect(getFilterById('').id).toBe('classic');
    expect(getFilterById('NOIR').id).toBe('noir');
    expect(getFilterById('silver').id).toBe('silver');
  });
});
