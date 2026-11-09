import { describe, it, expect, beforeEach } from 'vitest';
import { compositeFrame } from './frameCompositor';
import { DEFAULT_FRAME_SETTINGS, FRAME_REGISTRY, GUIDES_REGISTRY } from './frameRegistry';
import { FrameSettings } from '../types/frame';

describe('frameCompositor — Frame and Viewfinder System', () => {
  let baseCanvas: HTMLCanvasElement;

  function createSourceCanvas(width: number, height: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  beforeEach(() => {
    baseCanvas = createSourceCanvas(1920, 1440); // 4:3 default capture
  });

  describe('Registry Integrity', () => {
    it('contains all 12 photographic frame styles', () => {
      const expectedIds = [
        'clean_border',
        'instant_print',
        'digicam_date',
        'negative_35mm',
        'medium_format_120',
        'cinema_matte',
        'gallery_print',
        'contact_sheet',
        'viewfinder_corners',
        'minimal_white',
        'minimal_black',
        'none',
      ];

      expect(FRAME_REGISTRY).toHaveLength(12);
      expectedIds.forEach((id) => {
        const found = FRAME_REGISTRY.find((f) => f.id === id);
        expect(found, `Frame ${id} must exist in FRAME_REGISTRY`).toBeDefined();
      });
    });

    it('contains all 9 composition viewfinder guides plus none', () => {
      const expectedGuides = [
        'rule_of_thirds',
        'golden_ratio',
        'golden_spiral',
        'center_crosshair',
        'horizon_level',
        'portrait_safe_zone',
        'cinema_safe_area',
        'focus_brackets',
        'anamorphic_guides',
        'none',
      ];

      expect(GUIDES_REGISTRY).toHaveLength(10);
      expectedGuides.forEach((id) => {
        const found = GUIDES_REGISTRY.find((g) => g.id === id);
        expect(found, `Guide ${id} must exist in GUIDES_REGISTRY`).toBeDefined();
      });
    });
  });

  describe('6 Mandatory Verification Combinations at Full Capture Resolution', () => {
    // Combination 1: 4:3 + Clean Border
    it('verifies 4:3 (1920×1440) + Clean Border at capture resolution', () => {
      const canvas4x3 = createSourceCanvas(1920, 1440);
      const settings: FrameSettings = {
        ...DEFAULT_FRAME_SETTINGS,
        frameId: 'clean_border',
        borderWidth: 4,
        innerPadding: 0,
        borderColor: '#F5F5F0',
      };

      const framed = compositeFrame({
        sourceCanvas: canvas4x3,
        settings,
      });

      expect(framed).toBeDefined();
      // Outer border expands dimensions proportionally: longest side 1920 * 0.04 = 77px margin each side
      expect(framed.width).toBeGreaterThan(1920);
      expect(framed.height).toBeGreaterThan(1440);
      // Maintains photographic proportions
      expect(framed.width / framed.height).toBeCloseTo(1920 / 1440, 0.05);
    });

    // Combination 2: 4:3 + Digicam Date
    it('verifies 4:3 (1920×1440) + Digicam Date at capture resolution', () => {
      const canvas4x3 = createSourceCanvas(1920, 1440);
      const settings: FrameSettings = {
        ...DEFAULT_FRAME_SETTINGS,
        frameId: 'digicam_date',
        showDate: true,
        showTime: true,
        showCameraLabel: true,
        cameraLabel: 'AWWCAM CCD-03',
      };

      const framed = compositeFrame({
        sourceCanvas: canvas4x3,
        settings,
        activeDigicamName: 'AWWCAM CCD-03',
      });

      expect(framed).toBeDefined();
      // Inner overlay maintains exact original dimensions
      expect(framed.width).toBe(1920);
      expect(framed.height).toBe(1440);
    });

    // Combination 3: 3:2 + 35mm Negative
    it('verifies 3:2 (2160×1440) + 35mm Negative at capture resolution', () => {
      const canvas3x2 = createSourceCanvas(2160, 1440);
      const settings: FrameSettings = {
        ...DEFAULT_FRAME_SETTINGS,
        frameId: 'negative_35mm',
        showMarkings: true,
        cameraLabel: 'AWWCAM 400 FILM',
      };

      const framed = compositeFrame({
        sourceCanvas: canvas3x2,
        settings,
      });

      expect(framed).toBeDefined();
      // 35mm negative adds top and bottom perforated rails and side margin
      expect(framed.width).toBeGreaterThan(2160);
      expect(framed.height).toBeGreaterThan(1440);
    });

    // Combination 4: 1.43:1 + Cinema Matte
    it('verifies 1.43:1 (2059×1440) + Cinema Matte at capture resolution', () => {
      const canvasIMAX = createSourceCanvas(2059, 1440);
      const settings: FrameSettings = {
        ...DEFAULT_FRAME_SETTINGS,
        frameId: 'cinema_matte',
        borderWidth: 4,
        cornerRadius: 12,
      };

      const framed = compositeFrame({
        sourceCanvas: canvasIMAX,
        settings,
      });

      expect(framed).toBeDefined();
      // Cinema matte is an inner overlay matte
      expect(framed.width).toBe(2059);
      expect(framed.height).toBe(1440);
    });

    // Combination 5: 1:1 + Instant Print
    it('verifies 1:1 (1440×1440) + Instant Print at capture resolution', () => {
      const canvas1x1 = createSourceCanvas(1440, 1440);
      const settings: FrameSettings = {
        ...DEFAULT_FRAME_SETTINGS,
        frameId: 'instant_print',
        caption: 'SUMMER MOMENTS',
        showDate: true,
        borderColor: '#F8F6F0',
      };

      const framed = compositeFrame({
        sourceCanvas: canvas1x1,
        settings,
      });

      expect(framed).toBeDefined();
      // Instant print expands width (side borders) and height (top border + wide bottom chin)
      expect(framed.width).toBeGreaterThan(1440);
      expect(framed.height).toBeGreaterThan(1440);
      // Bottom chin makes the card taller than it is wide
      expect(framed.height).toBeGreaterThan(framed.width);
    });

    // Combination 6: 16:9 + Gallery Print
    it('verifies 16:9 (1920×1080) + Gallery Print at capture resolution', () => {
      const canvas16x9 = createSourceCanvas(1920, 1080);
      const settings: FrameSettings = {
        ...DEFAULT_FRAME_SETTINGS,
        frameId: 'gallery_print',
        borderWidth: 6,
        innerPadding: 2,
        caption: 'ARCHIVAL STUDY #09',
        borderColor: '#FAF9F6',
      };

      const framed = compositeFrame({
        sourceCanvas: canvas16x9,
        settings,
      });

      expect(framed).toBeDefined();
      // Museum matting adds wide outer border and inner padding
      expect(framed.width).toBeGreaterThan(1920);
      expect(framed.height).toBeGreaterThan(1080);
    });
  });

  describe('All 12 Frame Styles Execution', () => {
    it('renders 120 Medium Format rebate', () => {
      const framed = compositeFrame({
        sourceCanvas: baseCanvas,
        settings: {
          ...DEFAULT_FRAME_SETTINGS,
          frameId: 'medium_format_120',
          showMarkings: true,
        },
      });
      expect(framed.width).toBeGreaterThan(1920);
      expect(framed.height).toBeGreaterThan(1440);
    });

    it('renders Contact Sheet rebate with grease pencil marks', () => {
      const framed = compositeFrame({
        sourceCanvas: baseCanvas,
        settings: {
          ...DEFAULT_FRAME_SETTINGS,
          frameId: 'contact_sheet',
          caption: 'ROLL #04',
          showMarkings: true,
        },
      });
      expect(framed.width).toBeGreaterThan(1920);
      expect(framed.height).toBeGreaterThan(1440);
    });

    it('renders Viewfinder Corners overlay', () => {
      const framed = compositeFrame({
        sourceCanvas: baseCanvas,
        settings: {
          ...DEFAULT_FRAME_SETTINGS,
          frameId: 'viewfinder_corners',
          showMarkings: true,
        },
      });
      expect(framed.width).toBe(1920);
      expect(framed.height).toBe(1440);
    });

    it('renders Minimal White Border', () => {
      const framed = compositeFrame({
        sourceCanvas: baseCanvas,
        settings: {
          ...DEFAULT_FRAME_SETTINGS,
          frameId: 'minimal_white',
          borderWidth: 3,
        },
      });
      expect(framed.width).toBeGreaterThan(1920);
      expect(framed.height).toBeGreaterThan(1440);
    });

    it('renders Minimal Black Border', () => {
      const framed = compositeFrame({
        sourceCanvas: baseCanvas,
        settings: {
          ...DEFAULT_FRAME_SETTINGS,
          frameId: 'minimal_black',
          borderWidth: 3,
        },
      });
      expect(framed.width).toBeGreaterThan(1920);
      expect(framed.height).toBeGreaterThan(1440);
    });

    it('returns untouched canvas when frameId is "none"', () => {
      const framed = compositeFrame({
        sourceCanvas: baseCanvas,
        settings: {
          ...DEFAULT_FRAME_SETTINGS,
          frameId: 'none',
        },
      });
      expect(framed).toBe(baseCanvas);
      expect(framed.width).toBe(1920);
      expect(framed.height).toBe(1440);
    });
  });

  describe('Viewfinder Composition Guides Baking Behavior', () => {
    it('does NOT bake composition guide into export when bakeGuideIntoExport is false', () => {
      const settings: FrameSettings = {
        ...DEFAULT_FRAME_SETTINGS,
        frameId: 'none',
        activeGuideId: 'rule_of_thirds',
        bakeGuideIntoExport: false,
      };

      const result = compositeFrame({
        sourceCanvas: baseCanvas,
        settings,
      });

      // Pure source is returned without any guide baked in
      expect(result).toBe(baseCanvas);
    });

    it('bakes composition guide when explicitly requested with bakeGuideIntoExport: true', () => {
      const settings: FrameSettings = {
        ...DEFAULT_FRAME_SETTINGS,
        frameId: 'none',
        activeGuideId: 'rule_of_thirds',
        bakeGuideIntoExport: true,
      };

      const result = compositeFrame({
        sourceCanvas: baseCanvas,
        settings,
      });

      expect(result).not.toBe(baseCanvas);
      expect(result.width).toBe(baseCanvas.width);
      expect(result.height).toBe(baseCanvas.height);
    });
  });
});
