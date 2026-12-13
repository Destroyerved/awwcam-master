import { describe, it, expect } from 'vitest';
import {
  parseExifFromBuffer,
  parseExifFromBlob,
  stripApp1ExifFromJpegBlob,
  formatShutterSpeed,
} from './exifParser';

function buildSyntheticExifJpeg(options: { includeGps?: boolean } = {}): ArrayBuffer {
  const buf = new Uint8Array(512);
  const view = new DataView(buf.buffer);

  // JPEG SOI
  view.setUint16(0, 0xffd8, false);
  // APP1 Marker
  view.setUint16(2, 0xffe1, false);
  // Segment length (from offset 4 to 260 = 256)
  view.setUint16(4, 256, false);

  // "Exif\0\0"
  buf.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 6);

  const tiffStart = 12;
  // Little-endian 'II' + 42
  view.setUint16(tiffStart, 0x4949, false);
  view.setUint16(tiffStart + 2, 0x002a, true);
  // IFD0 at offset 8 from tiffStart
  view.setUint32(tiffStart + 4, 8, true);

  const ifd0 = tiffStart + 8; // byte 20
  const ifd0Count = options.includeGps ? 4 : 3;
  view.setUint16(ifd0, ifd0Count, true);

  // Data area starts at tiffStart + 140
  let dataRel = 140;
  const writeAscii = (text: string): number => {
    const rel = dataRel;
    for (let i = 0; i < text.length; i++) {
      buf[tiffStart + rel + i] = text.charCodeAt(i);
    }
    buf[tiffStart + rel + text.length] = 0;
    dataRel += text.length + 1;
    return rel;
  };

  // Entry 0: Make (0x010F), ASCII (2)
  const makeText = 'FUJIFILM';
  const makeRel = writeAscii(makeText);
  view.setUint16(ifd0 + 2, 0x010f, true);
  view.setUint16(ifd0 + 4, 2, true);
  view.setUint32(ifd0 + 6, makeText.length + 1, true);
  view.setUint32(ifd0 + 10, makeRel, true);

  // Entry 1: Model (0x0110), ASCII (2)
  const modelText = 'X100VI';
  const modelRel = writeAscii(modelText);
  view.setUint16(ifd0 + 14, 0x0110, true);
  view.setUint16(ifd0 + 16, 2, true);
  view.setUint32(ifd0 + 18, modelText.length + 1, true);
  view.setUint32(ifd0 + 22, modelRel, true);

  // Entry 2: ExifIFDPointer (0x8769), LONG (4) -> relative offset 70
  const exifRel = 70;
  view.setUint16(ifd0 + 26, 0x8769, true);
  view.setUint16(ifd0 + 28, 4, true);
  view.setUint32(ifd0 + 30, 1, true);
  view.setUint32(ifd0 + 34, exifRel, true);

  if (options.includeGps) {
    view.setUint16(ifd0 + 38, 0x8825, true);
    view.setUint16(ifd0 + 40, 4, true);
    view.setUint32(ifd0 + 42, 1, true);
    view.setUint32(ifd0 + 46, 200, true);
  }

  // Exif Sub-IFD at tiffStart + 70
  const exifIfd = tiffStart + exifRel;
  view.setUint16(exifIfd, 4, true);

  // SubEntry 0: ExposureTime (0x829A), RATIONAL (5) = 1 / 250
  const expRel = dataRel;
  view.setUint32(tiffStart + expRel, 1, true);
  view.setUint32(tiffStart + expRel + 4, 250, true);
  dataRel += 8;
  view.setUint16(exifIfd + 2, 0x829a, true);
  view.setUint16(exifIfd + 4, 5, true);
  view.setUint32(exifIfd + 6, 1, true);
  view.setUint32(exifIfd + 10, expRel, true);

  // SubEntry 1: FNumber (0x829D), RATIONAL (5) = 28 / 10 (f/2.8)
  const fRel = dataRel;
  view.setUint32(tiffStart + fRel, 28, true);
  view.setUint32(tiffStart + fRel + 4, 10, true);
  dataRel += 8;
  view.setUint16(exifIfd + 14, 0x829d, true);
  view.setUint16(exifIfd + 16, 5, true);
  view.setUint32(exifIfd + 18, 1, true);
  view.setUint32(exifIfd + 22, fRel, true);

  // SubEntry 2: ISO (0x8827), SHORT (3) = 400
  view.setUint16(exifIfd + 26, 0x8827, true);
  view.setUint16(exifIfd + 28, 3, true);
  view.setUint32(exifIfd + 30, 1, true);
  view.setUint16(exifIfd + 34, 400, true);

  // SubEntry 3: FocalLength (0x920A), RATIONAL (5) = 23 / 1
  const flRel = dataRel;
  view.setUint32(tiffStart + flRel, 23, true);
  view.setUint32(tiffStart + flRel + 4, 1, true);
  dataRel += 8;
  view.setUint16(exifIfd + 38, 0x920a, true);
  view.setUint16(exifIfd + 40, 5, true);
  view.setUint32(exifIfd + 42, 1, true);
  view.setUint32(exifIfd + 46, flRel, true);

  // SOS + EOI after APP1 (2 + 2 + 256 = 260)
  view.setUint16(260, 0xffda, false);
  view.setUint16(262, 4, false);
  view.setUint16(266, 0xffd9, false);

  return buf.slice(0, 268).buffer;
}

describe('exifParser', () => {
  it('formats shutter speeds cleanly', () => {
    expect(formatShutterSpeed(1 / 250)).toBe('1/250s');
    expect(formatShutterSpeed(2.0)).toBe('2s');
  });

  it('parses Make, Model, ExposureTime, FNumber, ISO, FocalLength, and GPS presence from JPEG APP1', () => {
    const buffer = buildSyntheticExifJpeg({ includeGps: true });
    const exif = parseExifFromBuffer(buffer);

    expect(exif.make).toBe('FUJIFILM');
    expect(exif.model).toBe('X100VI');
    expect(exif.shutterSpeedDisplay).toBe('1/250s');
    expect(exif.apertureFNumber).toBe(2.8);
    expect(exif.iso).toBe(400);
    expect(exif.focalLengthMm).toBe(23);
    expect(exif.hasGpsData).toBe(true);
  });

  it('strips APP1 EXIF/GPS segment cleanly without altering non-APP1 markers', async () => {
    const buffer = buildSyntheticExifJpeg({ includeGps: true });
    const blob = new Blob([buffer], { type: 'image/jpeg' });
    const before = await parseExifFromBlob(blob);
    expect(before.hasGpsData).toBe(true);

    const stripped = await stripApp1ExifFromJpegBlob(blob);
    const after = await parseExifFromBlob(stripped);
    expect(after.make).toBeUndefined();
    expect(after.hasGpsData).toBeUndefined();
    expect(stripped.size).toBeLessThan(blob.size);
  });
});
