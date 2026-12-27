import * as THREE from 'three';
import { STICKER_PARTS, type StickerId } from '../stickers';
import { stampDate } from '../segments';

/** A sticker with its white, die-cut edge. */
export function drawSticker(id: StickerId, font: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2.56, 2.56);
  ctx.translate(50, 50);
  ctx.scale(0.86, 0.86);
  ctx.translate(-50, -50);
  ctx.lineJoin = ctx.lineCap = 'round';
  const parts = STICKER_PARTS[id].map((part) => ({ ...part, path: new Path2D(part.d) }));
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  for (const part of parts) {
    ctx.lineWidth = (part.width ?? 0) + 11;
    ctx.stroke(part.path);
    if (part.fill) ctx.fill(part.path);
  }
  for (const part of parts) {
    if (part.fill) {
      ctx.fillStyle = part.fill;
      ctx.fill(part.path);
    }
    if (part.stroke) {
      ctx.strokeStyle = part.stroke;
      ctx.lineWidth = part.width!;
      ctx.stroke(part.path);
    }
  }
  if (id === 'aww') {
    ctx.fillStyle = '#fff';
    ctx.font = `800 27px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('aww', 50, 47);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** What a digicam writes over its picture: battery, how many photos are left, and the date. */
export class ScreenMenu {
  private canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;

  constructor(private font: string) {
    this.canvas.width = 1024;
    this.canvas.height = 768;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  draw(look: string, left: number) {
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 1024, 768);
    ctx.shadowColor = '#0009';
    ctx.shadowBlur = 10;
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(868, 46, 92, 44, 8);
    ctx.stroke();
    ctx.fillRect(964, 58, 8, 20);
    for (let i = 0; i < 3; i++) ctx.fillRect(879 + i * 25, 56, 20, 24);
    ctx.font = `700 44px ${this.font}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(look, 52, 70);
    ctx.textAlign = 'left';
    ctx.fillText(`${left} left`, 52, 700);
    // The frame it focuses with
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(512 + sx * 130, 384 + sy * 62);
      ctx.lineTo(512 + sx * 130, 384 + sy * 100);
      ctx.lineTo(512 + sx * 90, 384 + sy * 100);
      ctx.stroke();
    }
    stampDate(ctx, 972, 716, 40);
    this.texture.needsUpdate = true;
  }
}

/** A soft round spot, for shadows. */
export function softSpot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    gradient.addColorStop(t, `rgba(255,255,255,${(1 - t) ** 2 * (1 + 2 * t)})`);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

/** The four-pointed glint of the logo, for the sparkles on the chrome. */
export function glint() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#ffd3e3';
  ctx.shadowBlur = 10;
  ctx.fill(new Path2D('M64 10Q69 59 118 64Q69 69 64 118Q59 69 10 64Q59 59 64 10z'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
