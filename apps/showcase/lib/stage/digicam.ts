import * as THREE from 'three';
import { extrude, slab, tube } from './shapes';

const WIDTH = 3.3;
const HEIGHT = 2.02;
const DEPTH = 0.8;
const BEVEL = 0.17;
const LENS = { x: 0.62, y: -0.06 };

/** The screen on the back, in the camera's own space. */
export const SCREEN = { width: 2, height: 1.5, x: 0.4, y: 0.02, z: -(DEPTH / 2 + 0.036) };

/** The place on the front where a sticker lands: as close as possible, but next to the lens and not over an edge. */
export const stickerSpot = (x: number, y: number): [number, number] | null => {
  const inside = (value: number, most: number) => Math.min(most, Math.max(-most, value));
  let left = inside(x, WIDTH / 2 - 0.3);
  let up = inside(y, HEIGHT / 2 - 0.27);
  const away = Math.hypot(left - LENS.x, up - LENS.y);
  if (away < 0.75) return null;
  const push = Math.max(1, 1.03 / away);
  left = LENS.x + (left - LENS.x) * push;
  up = LENS.y + (up - LENS.y) * push;
  return Math.abs(left) < WIDTH / 2 - 0.28 && Math.abs(up) < HEIGHT / 2 - 0.25 ? [left, up] : null;
};
export const FRONT = DEPTH / 2;

export const BODY_COLORS = [
  { id: 'pink', name: 'Hot pink', color: '#ff2e7e' },
  { id: 'lilac', name: 'Lilac', color: '#b79cff' },
  { id: 'butter', name: 'Butter', color: '#ffd84d' },
  { id: 'ice', name: 'Ice', color: '#8edcff' },
  { id: 'cherry', name: 'Black cherry', color: '#4a0a24' },
] as const;
export type BodyColor = (typeof BODY_COLORS)[number]['id'];

/** The lashes from the logo, around a lens with radius 140 at the center. */
const LASHES = [
  'M28.1 123.7Q30.4 160.2 9.9 190Q2.1 163.2 -1.7 126.9z',
  'M-23.7 124.8Q-37.4 161.6 -73.9 182.1Q-66.3 152.2 -54.2 114.9z',
  'M-72.4 104.3Q-101 133.7 -147.2 136.6Q-123.6 113.4 -96.2 82.9z',
  'M-108.6 65.9Q-145.9 80.7 -189 62.3Q-158.2 52.9 -121.6 36.6z',
];

function lash(path: string) {
  const [mx, my, q1, q2, x1, y1, q3, q4, x2, y2] = path.match(/-?[\d.]+/g)!.map(Number);
  const s = 0.84 / 140;
  const shape = new THREE.Shape();
  shape.moveTo(mx * s, my * s);
  shape.quadraticCurveTo(q1 * s, q2 * s, x1 * s, y1 * s);
  shape.quadraticCurveTo(q3 * s, q4 * s, x2 * s, y2 * s);
  shape.closePath();
  return shape;
}

const EYE = {
  vertexShader: `varying vec2 v; void main() { v = position.xy / 0.3; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  // The glass elements deep in the lens. They follow the pointer, and two lids close when it shoots.
  fragmentShader: `
    varying vec2 v;
    uniform vec2 look;
    uniform float open;
    uniform vec3 lid;
    float glint(vec2 p, float size) {
      vec2 a = sqrt(abs(p) / size);
      return smoothstep(1.0, 0.82, a.x + a.y);
    }
    void main() {
      float r = length(v);
      vec2 near = v - look * 0.10;
      vec2 deep = v - look * 0.22;
      float d = length(deep);
      vec3 color = mix(vec3(0.030, 0.004, 0.018), vec3(0.10, 0.008, 0.06), smoothstep(1.0, 0.45, d));
      // Coatings of the glass: thin colored rings that shift with the angle
      float angle = atan(near.y, near.x);
      float rings = smoothstep(0.03, 0.0, abs(length(near) - 0.80)) * 0.5 + smoothstep(0.05, 0.0, abs(d - 0.60)) * 0.8 + smoothstep(0.02, 0.0, abs(d - 0.46)) * 0.6;
      vec3 coat = mix(vec3(0.75, 0.05, 0.55), vec3(0.05, 0.35, 0.65), 0.5 + 0.5 * sin(angle * 2.0 + 0.6));
      color += coat * rings * 0.55;
      color += coat * smoothstep(0.62, 0.0, length(near - vec2(0.18, -0.35))) * 0.35;
      color = mix(color, vec3(0.004, 0.0, 0.002), smoothstep(0.34, 0.30, d));
      // The glint from the logo
      color = mix(color, vec3(1.0), glint(v - vec2(0.26, 0.30) - look * 0.05, 0.42));
      color = mix(color, vec3(1.0), smoothstep(0.10, 0.07, length(v - vec2(-0.36, -0.34) - look * 0.05)));
      float gap = abs(v.y) - open * 1.05;
      color = mix(color, lid * (0.55 + 0.45 * smoothstep(0.0, 0.5, gap)), smoothstep(-0.01, 0.01, gap));
      color *= smoothstep(1.0, 0.93, r) * 0.9 + 0.1;
      gl_FragColor = vec4(color, 1.0);
    }`,
};

const DISPLAY = {
  vertexShader: `varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    varying vec2 v;
    uniform sampler2D day;
    uniform sampler2D night;
    uniform sampler2D menu;
    uniform float dark;
    uniform float menuOpacity;
    uniform float power;
    uniform vec2 drift;
    vec2 crop(vec2 uv) { return (uv - 0.5) * vec2(0.96, 0.72) + 0.5 + drift; }
    void main() {
      // The night comes down over the picture like a shutter
      float edge = 1.0 - dark * 1.02;
      vec3 color = v.y > edge ? texture2D(night, crop(v)).rgb : texture2D(day, crop(v)).rgb;
      vec4 over = texture2D(menu, v);
      color = mix(color, over.rgb, over.a * menuOpacity);
      gl_FragColor = vec4(color * power, 1.0);
    }`,
};

function wordmark(font: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.font = `800 132px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText('awwcam', 384, 92);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The writing around the lens. */
function lensRing(font: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c0408';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.translate(512, 512);
  ctx.fillStyle = '#ffd3e3';
  ctx.font = `600 46px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const write = (text: string, middle: number) => {
    const step = 0.108;
    [...text].forEach((letter, index) => {
      ctx.save();
      ctx.rotate(middle + (index - (text.length - 1) / 2) * step);
      ctx.fillText(letter, 0, -432);
      ctx.restore();
    });
  };
  write('AWWCAM LENS', 0);
  write('18 LOOKS', Math.PI);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export class Digicam {
  readonly group = new THREE.Group();
  readonly lug = new THREE.Object3D();
  readonly front: THREE.Mesh;
  readonly shutter: THREE.Mesh;
  readonly display: THREE.ShaderMaterial;
  readonly eye: THREE.ShaderMaterial;
  private body: THREE.MeshPhysicalMaterial;
  private flash: THREE.MeshPhysicalMaterial;
  private barrels: [THREE.Group, THREE.Group];
  private lashes = new THREE.Group();
  private bodyColor = new THREE.Color(BODY_COLORS[0].color);
  private lashSize = 0;
  private wantLashes = false;

  constructor(font: string, textures: { day: THREE.Texture; night: THREE.Texture; menu: THREE.Texture }) {
    const { group } = this;
    this.body = new THREE.MeshPhysicalMaterial({ color: this.bodyColor, roughness: 0.34, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#f4eef1', roughness: 0.14, metalness: 1 });
    const satin = new THREE.MeshStandardMaterial({ color: '#cfc4ca', roughness: 0.34, metalness: 1 });
    const black = new THREE.MeshPhysicalMaterial({ color: '#0d0509', roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.1 });

    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = group) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    add(slab(WIDTH, HEIGHT, 0.52, DEPTH, BEVEL, 10), this.body);
    add(slab(WIDTH + 0.035, HEIGHT + 0.035, 0.535, 0.17, 0.02, 3), chrome);

    // Lens
    add(tube(0.86, 0.6, 0.12, 0.05), chrome, LENS.x, LENS.y, FRONT - 0.02);
    const first = new THREE.Group();
    const second = new THREE.Group();
    first.position.set(LENS.x, LENS.y, FRONT);
    first.add(second);
    group.add(first);
    this.barrels = [first, second];
    add(tube(0.69, 0.5, 0.42, 0.035), satin, 0, 0, -0.32, first);
    add(tube(0.695, 0.66, 0.05, 0.015), chrome, 0, 0, 0.02, first);
    add(tube(0.57, 0.49, 0.42, 0.03), chrome, 0, 0, -0.32, second);
    add(new THREE.CircleGeometry(0.5, 64), new THREE.MeshStandardMaterial({ map: lensRing(font), roughness: 0.5 }), 0, 0, 0.055, second);
    add(tube(0.335, 0.29, 0.05, 0.015), satin, 0, 0, 0.045, second);
    this.eye = new THREE.ShaderMaterial({
      ...EYE,
      uniforms: { look: { value: new THREE.Vector2() }, open: { value: 0 }, lid: { value: new THREE.Color('#ff86b5') } },
    });
    add(new THREE.CircleGeometry(0.3, 48), this.eye, 0, 0, 0.062, second);
    const glass = new THREE.SphereGeometry(0.62, 40, 12, 0, Math.PI * 2, 0, Math.asin(0.3 / 0.62));
    glass.rotateX(Math.PI / 2);
    glass.translate(0, 0, -Math.sqrt(0.62 ** 2 - 0.3 ** 2));
    add(
      glass,
      new THREE.MeshPhysicalMaterial({ color: '#000', roughness: 0.02, transparent: true, opacity: 0.16, clearcoat: 1, clearcoatRoughness: 0, iridescence: 1, iridescenceIOR: 1.7, envMapIntensity: 1.6, depthWrite: false }),
      0,
      0,
      0.075,
      second
    );

    // Lashes, like in the logo
    this.lashes.position.set(LENS.x, LENS.y, FRONT + 0.05);
    for (const path of LASHES) add(extrude(lash(path), 0.07, 0.02, 3), black, 0, 0, 0, this.lashes);
    this.lashes.scale.setScalar(0.001);
    group.add(this.lashes);

    // Flash, light and name
    add(slab(0.72, 0.36, 0.1, 0.06, 0.02, 3), chrome, -0.62, 0.55, FRONT);
    this.flash = new THREE.MeshPhysicalMaterial({ color: '#f6f1f4', roughness: 0.25, clearcoat: 1, emissive: '#fff', emissiveIntensity: 0.12 });
    add(slab(0.62, 0.26, 0.06, 0.05, 0.012, 2), this.flash, -0.62, 0.55, FRONT + 0.02);
    const rib = slab(0.02, 0.23, 0.01, 0.02, 0.006, 2);
    for (let i = -4; i <= 4; i++) add(rib, this.flash, -0.62 + i * 0.06, 0.55, FRONT + 0.047);
    add(new THREE.SphereGeometry(0.05, 20, 12), new THREE.MeshStandardMaterial({ color: '#ff9a2e', emissive: '#ff7a1a', emissiveIntensity: 0.7, roughness: 0.3 }), -0.12, 0.55, FRONT - 0.01);
    add(new THREE.PlaneGeometry(1.12, 0.28), new THREE.MeshStandardMaterial({ map: wordmark(font), transparent: true, metalness: 0.5, roughness: 0.25, depthWrite: false }), -0.86, -0.6, FRONT + 0.004);

    // Buttons on top
    const top = new THREE.Group();
    top.rotation.x = -Math.PI / 2;
    top.position.y = HEIGHT / 2 - 0.02;
    group.add(top);
    add(tube(0.33, 0.24, 0.13, 0.03), chrome, -0.95, 0, 0, top);
    this.shutter = add(tube(0.23, 0, 0.2, 0.05), this.body, -0.95, 0, 0, top);
    add(tube(0.11, 0, 0.07, 0.02), chrome, -0.35, 0, 0, top);

    // Back: screen, pad and two buttons
    const back = new THREE.Group();
    back.rotation.y = Math.PI;
    back.position.z = -DEPTH / 2;
    group.add(back);
    add(slab(SCREEN.width + 0.26, SCREEN.height + 0.26, 0.15, 0.06, 0.02, 3), black, -SCREEN.x, SCREEN.y, 0, back);
    this.display = new THREE.ShaderMaterial({
      ...DISPLAY,
      uniforms: {
        day: { value: textures.day },
        night: { value: textures.night },
        menu: { value: textures.menu },
        dark: { value: 0 },
        menuOpacity: { value: 1 },
        power: { value: 1 },
        drift: { value: new THREE.Vector2() },
      },
    });
    add(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), this.display, -SCREEN.x, SCREEN.y, 0.036, back);
    add(tube(0.27, 0.14, 0.06, 0.025), chrome, 1.12, 0.02, 0, back);
    add(tube(0.115, 0, 0.06, 0.02), this.body, 1.12, 0.02, 0, back);
    for (const y of [0.52, -0.48]) add(tube(0.1, 0, 0.05, 0.02), chrome, 1.12, y, 0, back);

    // Where the strap hangs
    add(new THREE.TorusGeometry(0.09, 0.028, 10, 24), chrome, -WIDTH / 2 - 0.05, 0.5, 0);
    this.lug.position.set(-WIDTH / 2 - 0.13, 0.46, 0);
    group.add(this.lug);

    // Only there to be touched
    this.front = add(new THREE.PlaneGeometry(WIDTH, HEIGHT), new THREE.MeshBasicMaterial({ visible: false }), 0, 0, FRONT);
  }

  setColor(id: BodyColor) {
    this.bodyColor.set(BODY_COLORS.find((body) => body.id === id)!.color);
  }

  setLashes(on: boolean) {
    this.wantLashes = on;
  }

  /** `out` moves the lens out (1) or in (0), `press` pushes the shutter button, `light` fires the flash. */
  update(dt: number, { out, press, light }: { out: number; press: number; light: number }) {
    const ease = 1 - Math.exp(-dt * 7);
    this.body.color.lerp(this.bodyColor, ease);
    (this.eye.uniforms.lid.value as THREE.Color).copy(this.body.color);
    this.barrels[0].position.z = FRONT - 0.02 + out * 0.3;
    this.barrels[1].position.z = -0.02 + out * 0.26;
    this.shutter.position.z = -press * 0.07;
    this.flash.emissiveIntensity = 0.12 + light * 9;
    this.lashSize += ((this.wantLashes ? 1 : 0.001) - this.lashSize) * ease;
    this.lashes.scale.setScalar(Math.max(this.lashSize, 0.001));
    this.lashes.visible = this.lashSize > 0.01;
  }
}
