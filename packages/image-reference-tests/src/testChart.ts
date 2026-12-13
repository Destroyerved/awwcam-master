export const CHART_WIDTH = 192;
export const CHART_HEIGHT = 128;

export interface RectRegion {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface SpecularTargetGeometry {
  readonly cx: number;
  readonly cy: number;
  readonly coreRadius: number;
  readonly haloInnerRadius: number;
  readonly haloOuterRadius: number;
  readonly baselineInnerRadius: number;
  readonly baselineOuterRadius: number;
  readonly box: RectRegion;
}

export interface SyntheticTestChart {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
  readonly floatData: Float32Array;
  readonly specularTarget: SpecularTargetGeometry;
  readonly regions: {
    readonly colorPatches: RectRegion;
    readonly specularBox: RectRegion;
    readonly lumaWedge: RectRegion;
    readonly resolutionGrid: RectRegion;
  };
}

/**
 * 24 Macbeth-inspired reference patches (6 columns x 4 rows) spanning skin tones,
 * natural foliage/sky, saturated primaries/secondaries, and a 6-step neutral gray ramp.
 */
const COLOR_PATCHES_RGB: ReadonlyArray<readonly [number, number, number]> = [
  // Row 1: natural tones
  [115, 82, 68],   // Dark skin
  [194, 150, 130], // Light skin
  [98, 122, 157],  // Blue sky
  [87, 108, 67],   // Foliage
  [133, 128, 177], // Blue flower
  [103, 189, 170], // Bluish green
  // Row 2: chromatic accents
  [214, 126, 44],  // Orange
  [80, 91, 166],   // Purplish blue
  [193, 90, 99],   // Moderate red
  [94, 60, 108],   // Purple
  [157, 188, 64],  // Yellow green
  [224, 163, 46],  // Orange yellow
  // Row 3: additive/subtractive primaries
  [56, 61, 150],   // Blue
  [70, 148, 73],   // Green
  [175, 54, 60],   // Red
  [231, 199, 31],  // Yellow
  [187, 86, 149],  // Magenta
  [8, 133, 161],   // Cyan
  // Row 4: 6-step neutral gray scale
  [243, 243, 242], // White
  [200, 200, 200], // Neutral 8
  [160, 160, 160], // Neutral 6.5
  [122, 122, 121], // Neutral 5
  [85, 85, 85],    // Neutral 3.5
  [36, 36, 38],    // Black
];

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function setPixel(
  data: Uint8ClampedArray,
  floatData: Float32Array,
  width: number,
  x: number,
  y: number,
  rByte: number,
  gByte: number,
  bByte: number,
  aByte = 255
): void {
  const idx = (y * width + x) * 4;
  const r = Math.max(0, Math.min(255, Math.round(rByte)));
  const g = Math.max(0, Math.min(255, Math.round(gByte)));
  const b = Math.max(0, Math.min(255, Math.round(bByte)));
  const a = Math.max(0, Math.min(255, Math.round(aByte)));

  data[idx] = r;
  data[idx + 1] = g;
  data[idx + 2] = b;
  data[idx + 3] = a;

  floatData[idx] = r / 255.0;
  floatData[idx + 1] = g / 255.0;
  floatData[idx + 2] = b / 255.0;
  floatData[idx + 3] = a / 255.0;
}

/**
 * Generates a deterministic 192x128 RGBA synthetic calibration chart containing:
 * 1. 24 ColorChecker-style reference patches
 * 2. High-intensity specular light disk on dark ground for halation/bloom tests
 * 3. Smooth 0..1 grayscale luma wedge + 8-step ramp
 * 4. Fine horizontal/vertical/checker resolution grid bars
 */
export function createSyntheticTestChart(): SyntheticTestChart {
  const width = CHART_WIDTH;
  const height = CHART_HEIGHT;
  const data = new Uint8ClampedArray(width * height * 4);
  const floatData = new Float32Array(width * height * 4);

  const regions = {
    colorPatches: { x0: 4, y0: 4, x1: 99, y1: 67 },
    specularBox: { x0: 108, y0: 4, x1: 187, y1: 67 },
    lumaWedge: { x0: 4, y0: 72, x1: 187, y1: 95 },
    resolutionGrid: { x0: 4, y0: 100, x1: 187, y1: 123 },
  };

  const specularTarget: SpecularTargetGeometry = {
    cx: 148,
    cy: 36,
    coreRadius: 9,
    haloInnerRadius: 11,
    haloOuterRadius: 18,
    baselineInnerRadius: 26,
    baselineOuterRadius: 31,
    box: regions.specularBox,
  };

  // Fill neutral slate background
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      setPixel(data, floatData, width, x, y, 24, 24, 28);
    }
  }

  // 1. 24 Color Patches (6 cols x 4 rows, each cell 16x16 with 1px dark border)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const [pr, pg, pb] = COLOR_PATCHES_RGB[row * 6 + col];
      const cellX0 = regions.colorPatches.x0 + col * 16;
      const cellY0 = regions.colorPatches.y0 + row * 16;
      for (let dy = 0; dy < 16; dy++) {
        for (let dx = 0; dx < 16; dx++) {
          const isBorder = dx === 0 || dy === 0 || dx === 15 || dy === 15;
          if (isBorder) {
            setPixel(data, floatData, width, cellX0 + dx, cellY0 + dy, 16, 16, 20);
          } else {
            setPixel(data, floatData, width, cellX0 + dx, cellY0 + dy, pr, pg, pb);
          }
        }
      }
    }
  }

  // 2. High-Intensity Specular Light Circle in dark night chamber
  const bgR = 10;
  const bgG = 10;
  const bgB = 14;
  for (let y = regions.specularBox.y0; y <= regions.specularBox.y1; y++) {
    for (let x = regions.specularBox.x0; x <= regions.specularBox.x1; x++) {
      const dist = Math.hypot(x - specularTarget.cx, y - specularTarget.cy);
      if (dist <= specularTarget.coreRadius - 0.5) {
        setPixel(data, floatData, width, x, y, 255, 255, 255);
      } else if (dist <= specularTarget.coreRadius + 0.5) {
        const t = clamp01(specularTarget.coreRadius + 0.5 - dist);
        const r = bgR + (255 - bgR) * t;
        const g = bgG + (255 - bgG) * t;
        const b = bgB + (255 - bgB) * t;
        setPixel(data, floatData, width, x, y, r, g, b);
      } else {
        setPixel(data, floatData, width, x, y, bgR, bgG, bgB);
      }
    }
  }

  // 3. Smooth 0..1 Grayscale Wedge + 8-step tonal ramp
  const wedgeSpan = regions.lumaWedge.x1 - regions.lumaWedge.x0;
  for (let y = regions.lumaWedge.y0; y <= regions.lumaWedge.y1; y++) {
    for (let x = regions.lumaWedge.x0; x <= regions.lumaWedge.x1; x++) {
      if (y <= regions.lumaWedge.y0 + 17) {
        const t = (x - regions.lumaWedge.x0) / wedgeSpan;
        const val = Math.round(t * 255);
        setPixel(data, floatData, width, x, y, val, val, val);
      } else {
        const stepIdx = Math.min(7, Math.floor(((x - regions.lumaWedge.x0) / (wedgeSpan + 1)) * 8));
        const val = Math.round((stepIdx / 7) * 255);
        setPixel(data, floatData, width, x, y, val, val, val);
      }
    }
  }

  // 4. Fine Resolution Grid Bars (1px vertical, 2px horizontal, and color micro-grid)
  for (let y = regions.resolutionGrid.y0; y <= regions.resolutionGrid.y1; y++) {
    for (let x = regions.resolutionGrid.x0; x <= regions.resolutionGrid.x1; x++) {
      if (x <= 67) {
        // 1px vertical resolution bars
        const v = x % 2 === 0 ? 245 : 14;
        setPixel(data, floatData, width, x, y, v, v, v);
      } else if (x <= 127) {
        // 2px horizontal resolution bars
        const v = Math.floor(y / 2) % 2 === 0 ? 245 : 14;
        setPixel(data, floatData, width, x, y, v, v, v);
      } else {
        // Fine 2x2 high-contrast RGB edge grid
        const cx = Math.floor((x - 128) / 2);
        const cy = Math.floor((y - regions.resolutionGrid.y0) / 2);
        const phase = (cx + cy) % 4;
        if (phase === 0) {
          setPixel(data, floatData, width, x, y, 235, 45, 45);
        } else if (phase === 1) {
          setPixel(data, floatData, width, x, y, 45, 225, 65);
        } else if (phase === 2) {
          setPixel(data, floatData, width, x, y, 55, 115, 240);
        } else {
          setPixel(data, floatData, width, x, y, 240, 240, 240);
        }
      }
    }
  }

  return {
    width,
    height,
    data,
    floatData,
    specularTarget,
    regions,
  };
}
