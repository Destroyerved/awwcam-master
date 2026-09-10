import { AspectRatio } from '../types/capture';

/**
 * Converts a string aspect ratio to its numeric value (width / height).
 */
export function aspectRatioToNumeric(ratio: AspectRatio): number {
  switch (ratio) {
    case '1:1':
      return 1.0;
    case '4:3':
      return 4 / 3;
    case '3:2':
      return 3 / 2;
    case '16:9':
      return 16 / 9;
    case '3:7':
      return 3 / 7;
    case '9:21':
      return 9 / 21;
    default:
      return 4 / 3;
  }
}

/**
 * Computes a center-crop rectangle for the given source dimensions and aspect ratio.
 * Returns source coordinates { sx, sy, sw, sh } for use with drawImage or equivalent.
 */
export function computeCropRect(
  videoWidth: number,
  videoHeight: number,
  ratio: AspectRatio
): { sx: number; sy: number; sw: number; sh: number } {
  if (videoWidth <= 0 || videoHeight <= 0) {
    return { sx: 0, sy: 0, sw: 0, sh: 0 };
  }

  const targetAR = aspectRatioToNumeric(ratio);
  const sourceAR = videoWidth / videoHeight;

  let sw: number;
  let sh: number;

  if (sourceAR > targetAR) {
    // Source is wider than target — crop width (pillarbox)
    sh = videoHeight;
    sw = Math.round(videoHeight * targetAR);
  } else {
    // Source is taller than target — crop height (letterbox)
    sw = videoWidth;
    sh = Math.round(videoWidth / targetAR);
  }

  // Ensure dimensions don't exceed source
  sw = Math.min(sw, videoWidth);
  sh = Math.min(sh, videoHeight);

  // Center the crop
  const sx = Math.round((videoWidth - sw) / 2);
  const sy = Math.round((videoHeight - sh) / 2);

  return { sx, sy, sw, sh };
}

/**
 * Generates a filename in the format: mono-YYYY-MM-DD-HH-mm-ss.jpg
 */
export function generateFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');

  const year = now.getFullYear();
  const month = pad(now.getMonth() + 1);
  const day = pad(now.getDate());
  const hours = pad(now.getHours());
  const minutes = pad(now.getMinutes());
  const seconds = pad(now.getSeconds());

  return `mono-${year}-${month}-${day}-${hours}-${minutes}-${seconds}.jpg`;
}
