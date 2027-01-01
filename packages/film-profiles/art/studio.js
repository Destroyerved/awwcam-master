/** Materials, light and the parts that the camera bodies are put together from. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const cache = new Map();
const once = (key, make) => cache.get(key) ?? (cache.set(key, make()), cache.get(key));

function paint(w, h, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

/** Little random bumps, as on leatherette and grippy rubber. */
const grain = () => once('grain', () => {
  const texture = paint(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#777';
    ctx.fillRect(0, 0, w, h);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) {
      const light = 60 + random() * 150;
      ctx.fillStyle = `rgba(${light},${light},${light},.7)`;
      ctx.beginPath();
      ctx.arc(random() * w, random() * h, 1.5 + random() * 3, 0, 7);
      ctx.fill();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
});

export const plastic = (color, roughness = 0.35, more = {}) => once(`p${color}${roughness}${JSON.stringify(more)}`, () =>
  new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: roughness < 0.3 ? 1 : 0.25, clearcoatRoughness: 0.12, ...more }));
export const metal = (color = '#c9ccd2', roughness = 0.28) => once(`m${color}${roughness}`, () =>
  new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0.92 }));
export const leather = (color = '#17161a', repeat = 1) => once(`l${color}${repeat}`, () => {
  const bump = grain().clone();
  bump.repeat.set(repeat, repeat);
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.72, bumpMap: bump, bumpScale: 2.2 });
});
export const glow = (color, strength = 1) => new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: strength, roughness: 0.3 });
export const dark = plastic('#111114', 0.42);
const glass = () => once('glass', () => new THREE.MeshPhysicalMaterial({
  color: '#0a0c22', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02,
  iridescence: 1, iridescenceIOR: 2.1, iridescenceThicknessRange: [260, 520],
  emissive: '#2a1a66', emissiveIntensity: 0.35,
}));

/** Collects parts. `at` is the middle of a part; the front of a camera looks along +z. */
export class Body extends THREE.Group {
  put(geometry, material, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = []) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = mesh.receiveShadow = true;
    this.add(mesh);
    return mesh;
  }
  box(w, h, d, r, material, at, turn) {
    return this.put(new RoundedBoxGeometry(w, h, d, 6, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), material, at, turn);
  }
  /** A plate with round corners when seen from the front, and a softened edge. */
  slab(w, h, d, r, material, at, { soft = 0.25, turn } = {}) {
    const a = w / 2 - soft, b = h / 2 - soft, c = Math.min(Math.max(r - soft, 0.02), a, b);
    const shape = new THREE.Shape();
    shape.moveTo(-a + c, -b).lineTo(a - c, -b).absarc(a - c, -b + c, c, -Math.PI / 2, 0)
      .lineTo(a, b - c).absarc(a - c, b - c, c, 0, Math.PI / 2)
      .lineTo(-a + c, b).absarc(-a + c, b - c, c, Math.PI / 2, Math.PI)
      .lineTo(-a, -b + c).absarc(-a + c, -b + c, c, Math.PI, Math.PI * 1.5);
    return this.outline(shape, d, material, at, { soft, turn });
  }
  /** A flat shape with depth, such as the side of a folding camera. */
  outline(shape, d, material, at, { soft = 0.12, turn } = {}) {
    const s = Math.min(soft, d / 2.05);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: d - 2 * s, bevelSize: soft, bevelThickness: s, bevelSegments: 8, curveSegments: 24 });
    geometry.translate(0, 0, -(d - 2 * s) / 2);
    return this.put(geometry, material, at, turn);
  }
  poly(points, d, material, at, options) {
    return this.outline(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), d, material, at, options);
  }
  tube(r1, r2, length, material, at, axis = 'z', turn) {
    const spin = turn ?? { z: [Math.PI / 2, 0, 0], y: [0, 0, 0], x: [0, 0, Math.PI / 2] }[axis];
    return this.put(new THREE.CylinderGeometry(r1, r2, length, 72), material, at, spin);
  }
  ring(r, thick, material, at, turn) { return this.put(new THREE.TorusGeometry(r, thick, 20, 96), material, at, turn); }
  ball(r, material, at, scale = [1, 1, 1]) {
    const mesh = this.put(new THREE.SphereGeometry(r, 48, 32), material, at);
    mesh.scale.set(...scale);
    return mesh;
  }
  /** A wheel with ridges, for dials, knobs and focus rings. */
  knob(r, h, material, at, axis = 'y', ridges = 40) {
    const shape = new THREE.Shape();
    for (let i = 0; i <= ridges * 4; i++) {
      const a = (i / (ridges * 4)) * Math.PI * 2;
      const q = r * (1 - 0.035 * (Math.cos(a * ridges) > 0 ? 1 : 0));
      if (i) shape.lineTo(Math.cos(a) * q, Math.sin(a) * q); else shape.moveTo(q, 0);
    }
    const bevel = Math.min(0.06, h / 4);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: h - bevel * 2, bevelSize: 0.02, bevelThickness: bevel, bevelSegments: 2 });
    geometry.translate(0, 0, -(h - bevel * 2) / 2);
    return this.put(geometry, material, at, { z: [0, 0, 0], y: [-Math.PI / 2, 0, 0], x: [0, Math.PI / 2, 0] }[axis]);
  }
  /** The glass of a lens in its black ring. `z` is where the front edge is. */
  eye(r, [x, y, z], rim = dark) {
    this.ring(r * 1.02, r * 0.075, rim, [x, y, z]);
    this.tube(r, r, 0.06, plastic('#0b0b0f', 0.45), [x, y, z]);
    for (const step of [0.9, 0.78]) this.ring(r * step, r * 0.025, plastic('#2a2a31', 0.25), [x, y, z + 0.03]);
    this.ring(r * 0.67, r * 0.05, metal('#55565f', 0.25), [x, y, z + 0.03]);
    const dome = this.put(new THREE.SphereGeometry(r * 0.66, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), glass(), [x, y, z + 0.02], [Math.PI / 2, 0, 0]);
    dome.scale.set(1, 0.34, 1);
    dome.castShadow = false;
    this.ball(r * 0.1, glow('#ffffff', 0.9), [x - r * 0.24, y + r * 0.26, z + r * 0.18], [1.5, 1, 0.3]).castShadow = false;
  }
  /** Rings from the body to the front: [[radius, length, material], ...]. Ends in the glass. */
  lens([x, y, z], rings, eye = 0.72) {
    let at = z;
    for (const [r, length, material, ridges] of rings) {
      if (ridges) this.knob(r, length, material, [x, y, at + length / 2], 'z', ridges);
      else {
        this.tube(r, r, length - 0.04, material, [x, y, at + length / 2]);
        this.ring(r - 0.03, 0.05, material, [x, y, at + length - 0.03]);
      }
      at += length;
    }
    const last = rings.at(-1);
    this.eye(last[0] * eye, [x, y, at + 0.02], last[2]);
    return at;
  }
  /** A flash tube behind ribbed plastic. */
  flash(w, h, [x, y, z]) {
    this.slab(w + 0.16, h + 0.16, 0.16, 0.16, metal('#8d9097', 0.35), [x, y, z], { soft: 0.05 });
    const ribs = once('ribs', () => paint(128, 64, (ctx, cw, ch) => {
      const shade = ctx.createLinearGradient(0, 0, 0, ch);
      shade.addColorStop(0, '#fff'); shade.addColorStop(0.5, '#dfe7f2'); shade.addColorStop(1, '#aab4c4');
      ctx.fillStyle = shade; ctx.fillRect(0, 0, cw, ch);
      for (let i = 0; i < cw; i += 8) { ctx.fillStyle = 'rgba(70,80,100,.35)'; ctx.fillRect(i, 0, 2.5, ch); }
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(0, ch * 0.42, cw, ch * 0.14);
    }));
    this.slab(w, h, 0.14, 0.1, plastic('#ffffff', 0.12, { map: ribs, emissive: '#cfdcf0', emissiveIntensity: 0.14 }), [x, y, z + 0.06], { soft: 0.04 });
  }
  /** A small dark window, as on viewfinders. */
  pane(w, h, [x, y, z], color = '#0b1020') {
    this.slab(w, h, 0.1, 0.08, plastic(color, 0.06, { iridescence: 0.6 }), [x, y, z], { soft: 0.03 });
  }
  /** Printing on a surface. Transparent around the drawing. */
  print(w, h, draw, [x, y, z], turn, scale = 110) {
    const map = paint(Math.round(w * scale), Math.round(h * scale), draw);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = this.put(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ map, transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }), [x, y, z], turn);
    mesh.castShadow = false;
    return mesh;
  }
  word(text, size, color, at, { weight = 700, turn, font = 'Figtree', spacing = 0 } = {}) {
    const w = size * text.length * 0.9 + 0.4;
    return this.print(w, size * 1.5, (ctx, cw, ch) => {
      ctx.fillStyle = color;
      ctx.font = `${weight} ${ch * 0.64}px ${font}, sans-serif`;
      ctx.letterSpacing = `${spacing}px`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cw / 2, ch / 2);
    }, at, turn, 160);
  }
  /** A paper print coming out of an instant camera. */
  paper(w, h, at, turn, colors = ['#ffb38a', '#ff6fa8', '#8a6bff']) {
    this.box(w, h, 0.06, 0.03, plastic('#f7f4ee', 0.6), at, turn);
    this.print(w * 0.84, h * 0.7, (ctx, cw, ch) => {
      const sky = ctx.createLinearGradient(0, 0, 0, ch);
      colors.forEach((color, i) => sky.addColorStop(i / (colors.length - 1), color));
      ctx.fillStyle = sky; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(cw * 0.66, ch * 0.36, ch * 0.13, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(40,16,50,.55)'; ctx.beginPath(); ctx.moveTo(0, ch); ctx.lineTo(0, ch * 0.72); ctx.quadraticCurveTo(cw * 0.35, ch * 0.5, cw * 0.6, ch * 0.74); ctx.quadraticCurveTo(cw * 0.8, ch * 0.86, cw, ch * 0.66); ctx.lineTo(cw, ch); ctx.fill();
    }, [at[0], at[1] + h * 0.07, at[2] + 0.04], turn);
  }
}

/** A photo studio made of soft boxes, for the reflections. */
export function studioLight(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#1a1820');
  const panel = (w, h, at, color, strength) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }));
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(9, 5, [0, 9, 3], '#ffffff', 9);
  panel(3.2, 9, [-9, 2, 5], '#fff1f6', 7);
  panel(2.2, 9, [9.5, 1, 3], '#e5ecff', 5);
  panel(9, 2, [0, -7, 7], '#ffd9ea', 1.2);
  panel(10, 7, [0, 2, 15], '#ffffff', 0.9);
  const maker = new THREE.PMREMGenerator(renderer);
  return maker.fromScene(room, 0.03).texture;
}
