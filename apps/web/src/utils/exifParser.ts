import type { ExifMetadata } from '@awwcam/shared-types';

const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    if (offset + i >= view.byteLength) break;
    const byte = view.getUint8(offset + i);
    if (byte === 0) break;
    if (byte >= 32 && byte <= 126) {
      out += String.fromCharCode(byte);
    }
  }
  return out.trim();
}

function readTagValue(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  littleEndian: boolean
): string | number | number[] | undefined {
  if (entryOffset + 12 > view.byteLength) return undefined;
  const type = view.getUint16(entryOffset + 2, littleEndian);
  const count = view.getUint32(entryOffset + 4, littleEndian);

  const typeSizeMap: Record<number, number> = {
    1: 1, // BYTE
    2: 1, // ASCII
    3: 2, // SHORT
    4: 4, // LONG
    5: 8, // RATIONAL
    7: 1, // UNDEFINED
    9: 4, // SLONG
    10: 8, // SRATIONAL
  };

  const unitSize = typeSizeMap[type];
  if (!unitSize || count === 0) return undefined;

  const totalBytes = unitSize * count;
  const valueOffset =
    totalBytes <= 4
      ? entryOffset + 8
      : tiffStart + view.getUint32(entryOffset + 8, littleEndian);

  if (valueOffset < 0 || valueOffset + totalBytes > view.byteLength) {
    return undefined;
  }

  if (type === 2) {
    return readAscii(view, valueOffset, count);
  }

  if (type === 3) {
    if (count === 1) return view.getUint16(valueOffset, littleEndian);
    const arr: number[] = [];
    for (let i = 0; i < count; i++) {
      arr.push(view.getUint16(valueOffset + i * 2, littleEndian));
    }
    return arr;
  }

  if (type === 4) {
    if (count === 1) return view.getUint32(valueOffset, littleEndian);
    const arr: number[] = [];
    for (let i = 0; i < count; i++) {
      arr.push(view.getUint32(valueOffset + i * 4, littleEndian));
    }
    return arr;
  }

  if (type === 5) {
    const num = view.getUint32(valueOffset, littleEndian);
    const den = view.getUint32(valueOffset + 4, littleEndian);
    return den === 0 ? 0 : num / den;
  }

  if (type === 10) {
    const num = view.getInt32(valueOffset, littleEndian);
    const den = view.getInt32(valueOffset + 4, littleEndian);
    return den === 0 ? 0 : num / den;
  }

  return undefined;
}

function readIfdTags(
  view: DataView,
  tiffStart: number,
  ifdOffset: number,
  littleEndian: boolean
): Map<number, string | number | number[]> {
  const tags = new Map<number, string | number | number[]>();
  const start = tiffStart + ifdOffset;
  if (start < 0 || start + 2 > view.byteLength) return tags;

  const count = view.getUint16(start, littleEndian);
  for (let i = 0; i < count; i++) {
    const entryOffset = start + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tagId = view.getUint16(entryOffset, littleEndian);
    const val = readTagValue(view, tiffStart, entryOffset, littleEndian);
    if (val !== undefined) {
      tags.set(tagId, val);
    }
  }
  return tags;
}

export function formatShutterSpeed(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds >= 1) {
    return `${seconds >= 10 ? Math.round(seconds) : Number(seconds.toFixed(1))}s`;
  }
  const denom = Math.round(1 / seconds);
  return `1/${Math.max(1, denom)}s`;
}

/**
 * Pure TypeScript JPEG/EXIF binary metadata parser (zero native dependencies).
 */
export function parseExifFromBuffer(buffer: ArrayBuffer): ExifMetadata {
  const view = new DataView(buffer);
  if (view.byteLength < 12) return {};

  // Check JPEG SOI marker (0xFFD8)
  if (view.getUint16(0, false) !== 0xffd8) {
    return {};
  }

  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset, false);
    if ((marker & 0xff00) !== 0xff00) break;
    // Start of Scan or EOI -> stop parsing markers
    if (marker === 0xffda || marker === 0xffd9) break;

    const segmentLength = view.getUint16(offset + 2, false);
    if (segmentLength < 2) break;

    if (marker === 0xffe1 && offset + 10 <= view.byteLength) {
      const isExif = EXIF_HEADER.every(
        (byte, idx) => view.getUint8(offset + 4 + idx) === byte
      );
      if (isExif) {
        const tiffStart = offset + 10;
        if (tiffStart + 8 > view.byteLength) break;
        const endianMark = view.getUint16(tiffStart, false);
        const littleEndian = endianMark === 0x4949; // 'II' vs 'MM'
        if (!littleEndian && endianMark !== 0x4d4d) break;

        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const ifd0 = readIfdTags(view, tiffStart, firstIfdOffset, littleEndian);

        const result: ExifMetadata = {};

        const make = ifd0.get(0x010f);
        if (typeof make === 'string' && make) result.make = make;

        const model = ifd0.get(0x0110);
        if (typeof model === 'string' && model) result.model = model;

        const description = ifd0.get(0x010e);
        if (typeof description === 'string' && description) result.caption = description;

        const dateTime = ifd0.get(0x0132);
        if (typeof dateTime === 'string' && dateTime) result.dateTimeOriginal = dateTime;

        const gpsIfdPointer = ifd0.get(0x8825);
        if (typeof gpsIfdPointer === 'number' && gpsIfdPointer > 0) {
          result.hasGpsData = true;
          result.gpsStripped = false;
        }

        const exifIfdPointer = ifd0.get(0x8769);
        if (typeof exifIfdPointer === 'number') {
          const exifIfd = readIfdTags(view, tiffStart, exifIfdPointer, littleEndian);

          const exposureTime = exifIfd.get(0x829a);
          if (typeof exposureTime === 'number' && exposureTime > 0) {
            result.exposureTimeSec = Number(exposureTime.toFixed(6));
            result.shutterSpeedDisplay = formatShutterSpeed(exposureTime);
          }

          const fNumber = exifIfd.get(0x829d);
          if (typeof fNumber === 'number' && fNumber > 0) {
            result.apertureFNumber = Number(fNumber.toFixed(1));
          }

          const iso = exifIfd.get(0x8827);
          if (typeof iso === 'number' && iso > 0) {
            result.iso = Math.round(iso);
          } else if (Array.isArray(iso) && iso.length > 0 && iso[0] > 0) {
            result.iso = Math.round(iso[0]);
          }

          const focalLength = exifIfd.get(0x920a);
          if (typeof focalLength === 'number' && focalLength > 0) {
            result.focalLengthMm = Number(focalLength.toFixed(1));
          }

          const exposureBias = exifIfd.get(0x9204);
          if (typeof exposureBias === 'number') {
            result.exposureBiasEv = Number(exposureBias.toFixed(2));
          }

          const flash = exifIfd.get(0x9209);
          if (typeof flash === 'number') {
            result.flashFired = (flash & 0x01) === 1;
          }

          const wb = exifIfd.get(0xa403);
          if (typeof wb === 'number') {
            result.whiteBalanceMode = wb === 1 ? 'Manual' : 'Auto';
          }

          const dateOriginal = exifIfd.get(0x9003);
          if (typeof dateOriginal === 'string' && dateOriginal) {
            result.dateTimeOriginal = dateOriginal;
          }

          const lensModel = exifIfd.get(0xa434);
          if (typeof lensModel === 'string' && lensModel) {
            result.lensModel = lensModel;
          }
        }

        return result;
      }
    }

    offset += 2 + segmentLength;
  }

  return {};
}

export async function parseExifFromBlob(blob: Blob): Promise<ExifMetadata> {
  try {
    if (typeof blob.arrayBuffer === 'function') {
      const slice = blob.slice(0, Math.min(blob.size || 262144, 262144));
      const buf = await slice.arrayBuffer();
      return parseExifFromBuffer(buf);
    }
  } catch {
    // Ignore read failure
  }
  return {};
}

/**
 * Removes APP1 (EXIF / GPS / XMP) segments from a JPEG Blob cleanly without re-encoding pixels.
 */
export async function stripApp1ExifFromJpegBlob(blob: Blob): Promise<Blob> {
  try {
    if (typeof blob.arrayBuffer !== 'function') return blob;
    const buffer = await blob.arrayBuffer();
    const view = new DataView(buffer);
    if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
      return blob;
    }

    const bytes = new Uint8Array(buffer);
    const chunks: Uint8Array[] = [bytes.slice(0, 2)];
    let offset = 2;

    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset, false);
      if ((marker & 0xff00) !== 0xff00) {
        chunks.push(bytes.slice(offset));
        break;
      }
      if (marker === 0xffda || marker === 0xffd9) {
        chunks.push(bytes.slice(offset));
        break;
      }
      const segLen = view.getUint16(offset + 2, false);
      const nextOffset = offset + 2 + segLen;
      if (segLen < 2 || nextOffset > view.byteLength) {
        chunks.push(bytes.slice(offset));
        break;
      }
      // Drop APP1 (EXIF/XMP/GPS) when stripping location & camera metadata
      if (marker !== 0xffe1) {
        chunks.push(bytes.slice(offset, nextOffset));
      }
      offset = nextOffset;
    }

    const blobParts = chunks.map((chunk) => {
      const copy = new Uint8Array(chunk.byteLength);
      copy.set(chunk);
      return copy.buffer;
    });
    return new Blob(blobParts, { type: blob.type || 'image/jpeg' });
  } catch {
    return blob;
  }
}
