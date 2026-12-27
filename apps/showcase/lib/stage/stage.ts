import * as THREE from 'three';
import { lookById, lookTitle, type Look } from '../film/looks';
import { stampDate } from '../segments';
import type { StickerId } from '../stickers';
import { Digicam, FRONT, SCREEN, stickerSpot, type BodyColor } from './digicam';
import { FilmPass } from './film-pass';
import { Phone } from './phone';
import { Strap, type CharmId } from './strap';
import { drawSticker, glint, ScreenMenu, softSpot } from './textures';

/** Everything about the scene that changes with scrolling. */
type Pose = {
  x: number;
  y: number;
  z: number;
  tilt: number;
  turn: number;
  roll: number;
  size: number;
  /** 1 while the camera's screen fills the page */
  inside: number;
  menu: number;
  lens: number;
  phoneX: number;
  phoneY: number;
  phoneTurn: number;
  phoneSize: number;
  page: number;
  glow: number;
  shadow: number;
  r: number;
  g: number;
  b: number;
};
type Key = { at: number; pose: Pose };

/** The parts of the page the scene follows, in pixels from the top. */
export type Marks = Record<'hero' | 'looks' | 'style' | 'booth' | 'phone' | 'roll' | 'get', { top: number; bottom: number }>;

/** On tall screens: the free space above or under the text of a part, in pixels from the top of the window. */
export type Rooms = Record<'hero' | 'style' | 'phone' | 'get', [number, number]>;

export type StageEvents = {
  onTone: (tone: 'light' | 'dark') => void;
  onStickers: (count: number) => void;
  onShutter: () => void;
  onReady: () => void;
};

const FOV = 28;
const DISTANCE = 12;
const VIEW = 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const BACKDROPS = { blush: '#ff9fc3', night: '#2a0f1c', butter: '#ffcb2e', ice: '#58b4ea' };

/** Frames per second that look smooth. Faster screens get every second or third frame. */
const SMOOTH = 60;
/** Fewer pixels than this per point on the page gets too blurry. */
const LEAST = 0.6;

const TOUCH = '(pointer: coarse)';
/** Phones pack their pixels so tightly that fewer of them look the same. */
const pixelRatio = (quality = 1) => Math.min(window.devicePixelRatio || 1, window.matchMedia(TOUCH).matches ? 1.5 : 1.75) * quality;

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

type Options = { font: string; still: boolean; events: StageEvents };
type Parts = { renderer: THREE.WebGLRenderer; menu: ScreenMenu; digicam: Digicam; strap: Strap; phone: Phone; reflections: THREE.Texture };

/** Lets the browser paint and react before the next piece of work. A hidden tab has no frames, so the timer is there too. */
const rest = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    setTimeout(resolve, 100);
  });

export class Stage {
  private renderer: THREE.WebGLRenderer;
  private film: FilmPass;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40);
  private digicam: Digicam;
  private strap: Strap;
  private phone: Phone;
  private menu: ScreenMenu;
  private backdrop: THREE.ShaderMaterial;
  private shadow: THREE.Mesh;
  private phoneShadow: THREE.Mesh;
  private glints: { sprite: THREE.Sprite; phase: number }[] = [];
  private key = new THREE.DirectionalLight('#fff', 2.1);
  private burst = new THREE.PointLight('#fff', 0, 0, 1.2);

  private keys: Key[] = [];
  private pose: Pose | null = null;
  private frame = 0;
  private last = 0;
  private time = 0;
  private running = false;
  private ready = false;
  private quality = 1;
  /** Milliseconds between two frames of this screen, and when the last one was */
  private refresh = 1000 / 60;
  private beat = { at: 0, gap: 0, count: 0 };
  /** Frames since the last look at the speed, and what the last cut in pixels was meant to fix */
  private pace = { time: 0, frames: 0 };
  private cut: { ms: number; quality: number; misses: number } | null = null;
  /** Shows only as many frames as look smooth, because the screen is faster than the graphics card */
  private steady = window.matchMedia(TOUCH).matches;

  private look: Look = lookById('film-17');
  private next: Look | null = null;
  private wipe = 0;
  private wipeFrom = 1;
  private seed = 1;
  private strength = 1;
  private wantStrength = 1;
  private night = 0;
  private wantNight = 0;
  private left = 12;

  private flash = 0;
  private press = 0;
  private blink = 0;
  private lens = 0;

  private pointer = new THREE.Vector2();
  private gaze = new THREE.Vector2();
  private spin = 0;
  private spinSpeed = 0;
  private lean = 0;
  private drag: { x: number; y: number; time: number; moved: number; grabbed: boolean } | null = null;
  private ray = new THREE.Raycaster();

  private sticker: StickerId | null = null;
  private stickers: THREE.Mesh[] = [];
  private stickerTextures = new Map<StickerId, THREE.Texture>();
  private ghost: THREE.Mesh | null = null;
  private popped: { mesh: THREE.Mesh; age: number }[] = [];

  private hold: ReturnType<typeof setTimeout> | undefined;

  private toneBusy = false;
  private levels = new Map<string, number>();
  private toneAt = 0;
  private tone: 'light' | 'dark' = 'light';
  private stopListening = new AbortController();

  /** Builds everything in short steps, so the page can already be read and scrolled. */
  static async create(canvas: HTMLCanvasElement, options: Options) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
    renderer.autoClear = false;
    // Asking for errors makes the page wait for the graphics card
    renderer.debug.checkShaderErrors = process.env.NODE_ENV !== 'production';
    // Before there's any work for the graphics card, because a new size has to wait until all of it is done
    renderer.setDrawingBufferSize(canvas.clientWidth, canvas.clientHeight, pixelRatio());
    renderer.setClearColor('#000');
    await rest();

    const files = ['/scenes/table.webp', '/scenes/street.webp', '/app/swipe.webp', '/app/edit.webp', '/app/gallery.webp'];
    const [day, night, ...pages] = files.map((file) => {
      const texture = new THREE.Texture();
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      texture.flipY = false;
      // Unpacked next to the page's own work, and sent to the graphics card long before it's on screen
      void new THREE.ImageBitmapLoader()
        .setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
        .loadAsync(file)
        .then((image) => {
          texture.image = image;
          texture.needsUpdate = true;
          renderer.initTexture(texture);
        })
        .catch(() => {});
      return texture;
    });

    const menu = new ScreenMenu(options.font);
    const digicam = new Digicam(options.font, { day, night, menu: menu.texture });
    await rest();
    const strap = new Strap(options.font);
    const phone = new Phone(pages);
    await rest();
    const reflections = Stage.studio(renderer);
    await rest();
    return new Stage(canvas, options, { renderer, menu, digicam, strap, phone, reflections });
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    private options: Options,
    parts: Parts
  ) {
    this.renderer = parts.renderer;
    this.film = new FilmPass(this.renderer);
    this.camera.position.z = DISTANCE;
    this.menu = parts.menu;
    this.digicam = parts.digicam;
    this.strap = parts.strap;
    this.phone = parts.phone;
    this.scene.environment = parts.reflections;
    this.scene.environmentIntensity = 1.05;

    this.backdrop = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { color: { value: new THREE.Color(BACKDROPS.blush) }, spot: { value: new THREE.Vector2(0.5, 0.5) }, ratio: { value: 1 } },
      vertexShader: `varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.999, 1.0); }`,
      fragmentShader: `
        varying vec2 v;
        uniform vec3 color;
        uniform vec2 spot;
        uniform float ratio;
        void main() {
          float d = length((v - spot) * vec2(ratio, 1.0));
          vec3 c = mix(color * 1.12 + 0.02, color * 0.7, smoothstep(0.0, 1.2, d));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.backdrop);
    wall.frustumCulled = false;
    wall.renderOrder = -10;

    const spot = softSpot();
    const shade = () => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: spot, color: '#3d0016', transparent: true, opacity: 0.4, depthWrite: false, depthTest: false })
      );
      mesh.renderOrder = -9;
      return mesh;
    };
    this.shadow = shade();
    this.phoneShadow = shade();

    this.key.position.set(-3, 5, 7);
    this.scene.add(wall, this.shadow, this.phoneShadow, this.digicam.group, this.strap.group, this.phone.group, this.key, this.burst);

    const sparkle = glint();
    for (const [x, y, z, phase] of [
      [1.22, 0.5, 0.62, 0],
      [-1.02, 1.12, 0.2, 2.4],
      [-1.68, 0.62, 0.2, 4.4],
    ]) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkle, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
      sprite.position.set(x, y, z);
      sprite.scale.setScalar(0);
      this.digicam.group.add(sprite);
      this.glints.push({ sprite, phase });
    }
    this.drawMenu();
    this.listen();
    void this.film.prepare(this.scene, this.camera, this.look).then(() => {
      this.ready = true;
      options.events.onReady();
    });
  }

  /** The studio around the camera: soft lamps that show up as reflections in the plastic and chrome. */
  private static studio(renderer: THREE.WebGLRenderer) {
    const room = new THREE.Scene();
    room.background = new THREE.Color('#b98a9d');
    const lamp = (color: string, power: number, w: number, h: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      room.add(mesh);
    };
    lamp('#ffffff', 9, 7, 3, -1, 7, 3);
    lamp('#fff2f7', 7, 1.6, 7, -7, 1, 3.5);
    lamp('#ffd3e3', 5, 1.2, 7, 7, 1.5, 2);
    lamp('#ffffff', 4.5, 6, 1.1, 1.5, 3, 7);
    lamp('#fff6fa', 1.7, 5, 5, -4, -1, 8);
    lamp('#2b0716', 1, 14, 1.6, 0, -2.6, 7);
    lamp('#ff8fbb', 1.6, 12, 12, 0, -7, 0);
    lamp('#d8ecff', 3, 6, 3, 2, 3, -8);
    const generator = new THREE.PMREMGenerator(renderer);
    const { texture } = generator.fromScene(room);
    generator.dispose();
    return texture;
  }

  private drawMenu() {
    this.menu.draw(lookTitle(this.next ?? this.look), this.left);
  }

  // What the page tells the stage

  resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const ratio = pixelRatio(this.quality);
    const { x, y } = this.renderer.getSize(new THREE.Vector2());
    if (x !== width || y !== height || this.renderer.getPixelRatio() !== ratio) this.renderer.setDrawingBufferSize(width, height, ratio);
    this.film.setSize(Math.round(width * ratio), Math.round(height * ratio));
    this.backdrop.uniforms.ratio.value = width / height;
  }

  /** Sets where the camera has to be at which scroll position. */
  setMarks(marks: Marks, rooms: Rooms, height: number) {
    const aspect = this.camera.aspect;
    const upright = aspect < 0.9;
    const viewWidth = VIEW * DISTANCE * aspect;
    const color = (name: keyof typeof BACKDROPS) => {
      const { r, g, b } = new THREE.Color(BACKDROPS[name]);
      return { r, g, b };
    };
    const base: Pose = {
      x: 0, y: 0, z: 0, tilt: 0, turn: 0, roll: 0, size: 1, inside: 0, menu: 1, lens: 1,
      phoneX: 0, phoneY: -7, phoneTurn: -0.9, phoneSize: 1, page: 0, glow: 0, shadow: 1, ...color('blush'),
    };
    // The camera next to the text on wide screens, and under it on tall ones
    const unit = height / (VIEW * DISTANCE);
    /** Where something `tall` units high fits in the free space. The charm hangs down, so the camera itself sits `lift` higher. */
    const room = (name: keyof Rooms, tall: number, most: number, lift = 0.25) => {
      const [top, bottom] = rooms[name];
      const size = clamp((bottom - top) / unit / tall, 0.38, most);
      return { y: (height / 2 - (top + bottom) / 2) / unit + lift * size, size };
    };
    const side = upright ? 0 : viewWidth * 0.235;
    const fit = upright ? clamp(viewWidth / 3.95, 0.5, 1.1) : clamp(viewWidth / 7.7, 0.7, 1.35);
    const heroRoom = room('hero', 3.1, fit);
    const hero: Pose = { ...base, x: side + (upright ? 0.12 : 0), y: upright ? heroRoom.y : 0.12, turn: -0.42, tilt: 0.12, roll: 0.05, size: upright ? heroRoom.size : fit };

    // Close enough for the camera's screen to cover the whole page
    const reach = Math.min(SCREEN.height, SCREEN.width / aspect) / VIEW / 1.05;
    const inside: Pose = { ...base, x: SCREEN.x, y: -SCREEN.y, z: DISTANCE - reach + SCREEN.z, turn: Math.PI, inside: 1, menu: 0, shadow: 0, ...color('night') };
    const back: Pose = { ...base, x: 0, y: upright ? -0.1 : -0.62, turn: Math.PI + 0.12, tilt: -0.05, size: fit * (upright ? 1 : 0.95), ...color('night') };

    const full = Math.PI * 2;
    const styleRoom = room('style', 3.1, fit * 1.06);
    const style: Pose = { ...base, x: side, y: upright ? styleRoom.y : 0.12, turn: full - 0.1, tilt: 0.05, size: upright ? styleRoom.size : fit * 1.06, ...color('butter') };
    const phoneRoom = room('phone', 3.8, 1.1, 0);
    const phoneFit = upright ? phoneRoom.size : 1.18;
    const phone: Pose = {
      ...base, x: side, y: upright ? phoneRoom.y : 0, turn: full - 0.3, size: fit * 0.85, phoneX: side, phoneY: upright ? phoneRoom.y : 0.05, phoneTurn: -0.28, phoneSize: phoneFit, ...color('ice'),
    };
    const swallowed: Pose = { ...phone, x: phone.phoneX, y: phone.phoneY, z: -0.6, size: 0.02, turn: full * 1.5, glow: 0, shadow: 0 };
    const getRoom = room('get', 3.1, fit);
    const get: Pose = { ...base, x: side, y: upright ? getRoom.y : 0.25, turn: full * 2 - 0.35, tilt: 0.1, roll: -0.04, size: upright ? getRoom.size : fit * 0.92, ...color('night') };
    // On tall screens the text comes up from under the camera, so the camera moves along with it
    const leave = upright ? (marks.get.bottom - height - marks.get.top) / unit : 0;

    const vh = height;
    const keys: Key[] = [
      { at: 0, pose: hero },
      { at: vh * 0.12, pose: hero },
      { at: marks.looks.top - vh * 0.1, pose: back },
      { at: marks.looks.top + vh * 0.3, pose: { ...back, turn: Math.PI - 0.04 } },
      { at: marks.looks.top + vh * 0.75, pose: inside },
      { at: marks.looks.bottom - vh * 1.45, pose: inside },
      { at: marks.looks.bottom - vh * 0.85, pose: { ...back, y: 0.1, size: fit * (upright ? 1 : 1.15), turn: Math.PI + 0.5 } },
      { at: marks.style.top - vh * 0.05, pose: style },
      { at: marks.booth.top, pose: style },
      // The booth covers the scene, so the next one can be set up behind it
      { at: marks.booth.top + 1, pose: { ...phone, size: fit * 0.95, phoneY: -7 } },
      { at: marks.phone.top - vh * 0.55, pose: { ...phone, size: fit * 0.95, phoneY: -7 } },
      { at: marks.phone.top + vh * 0.1, pose: { ...phone, x: side * 0.9, y: phone.y + 0.4, z: 1.2, size: fit * 0.5, turn: full + 1.2 } },
      { at: marks.phone.top + vh * 0.32, pose: { ...swallowed, glow: 1 } },
      { at: marks.phone.top + vh * 0.5, pose: swallowed },
      ...this.pages(marks.phone, vh, swallowed),
      { at: marks.roll.top, pose: { ...swallowed, page: 2, phoneTurn: 0.3 } },
      { at: marks.roll.top + 1, pose: { ...get, y: get.y - 1.6, turn: full * 2 + 0.9 } },
      { at: marks.get.top - vh * 0.7, pose: { ...get, y: get.y - 1.6, turn: full * 2 + 0.9 } },
      { at: marks.get.top - vh * 0.1, pose: get },
      // Switched off at the very end, like a real one
      { at: marks.get.top, pose: get },
      ...[0.25, 0.5, 0.75].map((t) => ({ at: marks.get.top + (marks.get.bottom - vh - marks.get.top) * t, pose: { ...get, y: get.y + leave * t } })),
      { at: marks.get.bottom - vh, pose: { ...get, y: get.y + leave, lens: 0 } },
    ];
    // On a very low window some of these places can end up in the wrong order
    let floor = 0;
    this.keys = keys.map(({ at, pose }) => ({ at: (floor = Math.max(at, floor)), pose }));
  }

  private pages({ top, bottom }: { top: number; bottom: number }, vh: number, pose: Pose): Key[] {
    const start = top + vh * 0.5;
    const step = (bottom - vh - start) / 3;
    return [
      { at: start + step * 0.8, pose: { ...pose, phoneTurn: -0.2 } },
      { at: start + step * 1.1, pose: { ...pose, page: 1, phoneTurn: 0.02 } },
      { at: start + step * 1.8, pose: { ...pose, page: 1, phoneTurn: 0.08 } },
      { at: start + step * 2.1, pose: { ...pose, page: 2, phoneTurn: 0.24 } },
      { at: bottom - vh, pose: { ...pose, page: 2, phoneTurn: 0.3 } },
    ];
  }

  setLook(id: string, direction: 1 | -1 = 1) {
    const look = lookById(id);
    if (look.id === (this.next ?? this.look).id) return;
    if (this.next) this.look = this.next;
    this.next = look;
    this.wipe = 0;
    this.wipeFrom = direction;
    this.toneAt = 0;
    this.drawMenu();
    if (!this.running) this.settle();
  }

  setNight(on: boolean) {
    this.wantNight = on ? 1 : 0;
  }

  /** Shows the page without the look for as long as it's on. */
  setPlain(on: boolean) {
    this.wantStrength = on ? 0 : 1;
  }

  setLeft(left: number) {
    this.left = left;
    this.drawMenu();
  }

  setColor(id: BodyColor) {
    this.digicam.setColor(id);
  }

  setLashes(on: boolean) {
    this.digicam.setLashes(on);
    if (on) this.blink = 1;
  }

  setCharm(id: CharmId) {
    this.strap.setCharm(id);
  }

  private settle() {
    if (this.next) this.look = this.next;
    this.next = null;
  }

  // Stickers

  setSticker(id: StickerId | null) {
    this.sticker = id;
    if (this.ghost) {
      this.digicam.group.remove(this.ghost);
      (this.ghost.material as THREE.Material).dispose();
    }
    this.ghost = null;
    if (!id) return;
    this.ghost = this.makeSticker(id);
    (this.ghost.material as THREE.MeshPhysicalMaterial).opacity = 0.75;
    this.ghost.visible = false;
    this.digicam.group.add(this.ghost);
  }

  private makeSticker(id: StickerId) {
    if (!this.stickerTextures.has(id)) this.stickerTextures.set(id, drawSticker(id, this.options.font));
    const material = new THREE.MeshPhysicalMaterial({ map: this.stickerTextures.get(id), transparent: true, roughness: 0.3, clearcoat: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    return new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), material);
  }

  private stick(x: number, y: number) {
    const spot = stickerSpot(x, y);
    if (!this.sticker || !spot) return false;
    const mesh = this.makeSticker(this.sticker);
    mesh.position.set(...spot, FRONT + 0.006 + this.stickers.length * 0.0007);
    mesh.renderOrder = 2 + this.stickers.length;
    mesh.rotation.z = (Math.sin(this.stickers.length * 12.9 + x * 7) * 0.5) / 1.4;
    this.digicam.group.add(mesh);
    this.stickers.push(mesh);
    this.popped.push({ mesh, age: 0 });
    this.options.events.onStickers(this.stickers.length);
    return true;
  }

  /** Puts a sticker on a free spot, for people who don't use a pointer. */
  stickAnywhere() {
    const spots = [[-1.12, 0.12], [-0.72, -0.12], [-1.2, 0.62], [-0.62, 0.2], [-1.28, -0.26], [-0.86, 0.62], [-0.52, -0.62], [-1.02, 0.36]];
    const [x, y] = spots[this.stickers.length % spots.length];
    this.stick(x, y);
  }

  removeSticker() {
    const mesh = this.stickers.pop();
    if (!mesh) return;
    this.digicam.group.remove(mesh);
    (mesh.material as THREE.Material).dispose();
    this.options.events.onStickers(this.stickers.length);
  }

  // Touching the camera

  private listen() {
    const { signal } = this.stopListening;
    const { canvas } = this;
    window.addEventListener(
      'pointermove',
      (event) => {
        this.pointer.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
        const { drag } = this;
        if (!drag) return;
        const dx = event.clientX - drag.x;
        const now = performance.now();
        drag.moved += Math.abs(dx) + Math.abs(event.clientY - drag.y);
        if (drag.grabbed) {
          const turn = (dx / Math.min(window.innerWidth, 900)) * 4.4;
          this.spin += turn;
          this.spinSpeed = turn / Math.max((now - drag.time) / 1000, 0.008);
          this.lean = clamp(this.lean + ((event.clientY - drag.y) / window.innerHeight) * 1.6, -0.5, 0.5);
        }
        drag.x = event.clientX;
        drag.y = event.clientY;
        drag.time = now;
      },
      { passive: true, signal }
    );
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        this.pointer.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
        const inside = (this.pose?.inside ?? 0) > 0.6;
        const grabbed = !inside && this.hit(this.digicam.group) !== null;
        this.drag = { x: event.clientX, y: event.clientY, time: performance.now(), moved: 0, grabbed };
        // A finger that starts to scroll isn't holding the picture
        if (inside) this.hold = setTimeout(() => this.setPlain(true), event.pointerType === 'mouse' ? 0 : 180);
        else if (grabbed) canvas.setPointerCapture(event.pointerId);
      },
      { signal }
    );
    for (const type of ['pointerup', 'pointercancel'] as const) {
      window.addEventListener(
        type,
        () => {
          const { drag } = this;
          this.drag = null;
          clearTimeout(this.hold);
          this.setPlain(false);
          if (!drag?.grabbed) return;
          if (performance.now() - drag.time > 90) this.spinSpeed = 0;
          if (type === 'pointerup' && drag.moved < 9) this.tap();
        },
        { signal }
      );
    }
  }

  private hit(object: THREE.Object3D) {
    this.ray.setFromCamera(this.pointer, this.camera);
    return this.ray.intersectObject(object, true).find(({ object: { type } }) => type === 'Mesh') ?? null;
  }

  private tap() {
    this.spinSpeed = 0;
    if (this.hit(this.digicam.shutter)) {
      this.options.events.onShutter();
      return;
    }
    const front = this.facesUs() ? this.hit(this.digicam.front) : null;
    if (!front) return;
    const { x, y } = this.digicam.group.worldToLocal(front.point.clone());
    // Without a sticker in hand, a tap on the camera makes it blink
    if (!this.stick(x, y)) this.blink = 1;
  }

  private facesUs() {
    return new THREE.Vector3(0, 0, 1).applyQuaternion(this.digicam.group.quaternion).z > 0.3;
  }

  // Taking pictures

  /** Fires the flash and returns what the page looked like in it. */
  shoot(): HTMLCanvasElement {
    this.flash = 1;
    this.press = 1;
    this.blink = 1;
    this.render(0.4);
    const { canvas } = this;
    // Moves in on the camera when it stands at the side
    const { pose } = this;
    const inside = pose?.inside ?? 0;
    const onPhone = (pose?.phoneY ?? -7) > -4;
    const upright = canvas.width < canvas.height && (inside > 0.5 || onPhone);
    const ratio = upright ? 3 / 4 : 4 / 3;
    const at = new THREE.Vector3(pose?.x ?? 0, pose?.y ?? 0, pose?.z ?? 0);
    if (onPhone) at.set(pose!.phoneX, pose!.phoneY, 0);
    at.project(this.camera);
    const x = ((at.x * (1 - inside) + 1) / 2) * canvas.width;
    const y = ((1 - at.y * (1 - inside)) / 2) * canvas.height;
    const most = Math.min(canvas.width, canvas.height * ratio);
    const width = clamp(Math.min(x, canvas.width - x) * 2.2, most * 0.68, most);
    const height = width / ratio;
    const cx = clamp(x - width / 2, 0, canvas.width - width);
    const cy = clamp(y - height / 2, 0, canvas.height - height);
    const photo = document.createElement('canvas');
    photo.width = upright ? 768 : 1024;
    photo.height = upright ? 1024 : 768;
    const ctx = photo.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, cx, cy, width, height, 0, 0, photo.width, photo.height);
    stampDate(ctx, photo.width - 46, photo.height - 42, 34);
    return photo;
  }

  // Running

  setRunning(on: boolean) {
    if (on === this.running) return;
    this.running = on;
    if (on) {
      this.last = this.beat.at = performance.now();
      this.restartPace();
      this.frame = requestAnimationFrame(this.tick);
    } else {
      cancelAnimationFrame(this.frame);
    }
  }

  /** After a jump to another part of the page: be there already, instead of flying through all of it. */
  land() {
    const target = this.target();
    if (target) this.pose = { ...target };
  }

  private tick = (now: number) => {
    if (!this.running) return;
    this.frame = requestAnimationFrame(this.tick);
    const { beat } = this;
    const gap = now - beat.at;
    // Two short gaps in a row are the speed of the screen
    if (gap > 4 && Math.abs(gap - beat.gap) < 1) this.refresh = Math.min(this.refresh, gap);
    beat.at = now;
    beat.gap = gap;
    if (!this.ready || ++beat.count % this.every() > 0) return;
    const passed = (now - this.last) / 1000;
    this.last = now;
    this.watchSpeed(passed * 1000);
    this.step(Math.min(passed, 0.05));
    this.render();
    this.watchTone(now);
  };

  private every() {
    return this.steady ? Math.max(1, Math.floor(1000 / SMOOTH / this.refresh + 0.3)) : 1;
  }

  private restartPace() {
    // The first frames after a change are always slow, so they don't count
    this.pace = { time: 0, frames: -4 };
  }

  /** Keeps up with the scrolling: when frames come too slowly, first fewer frames and then fewer pixels. */
  private watchSpeed(passed: number) {
    const { pace } = this;
    if (++pace.frames <= 0) return;
    pace.time += passed;
    if (pace.time < 500 || pace.frames < 3) return;
    const ms = pace.time / pace.frames;
    this.pace = { time: 0, frames: 0 };
    const goal = this.steady ? Math.max(this.refresh * this.every(), 1000 / SMOOTH) : this.refresh;
    if (ms < goal * 1.25) {
      this.cut = null;
      return;
    }
    if (!this.steady && this.refresh < 12) {
      this.steady = true;
      this.restartPace();
      return;
    }
    if (this.cut && ms > this.cut.ms * 0.92) {
      // Fewer pixels didn't help, so it's not the graphics card. Phones that save power stay at 30 frames, for example.
      if (++this.cut.misses < 2) return;
      this.setQuality(this.cut.quality);
      this.cut.misses = -Infinity;
      return;
    }
    const ratio = this.renderer.getPixelRatio();
    if (ratio <= LEAST) return;
    const quality = this.quality * Math.max(clamp(Math.sqrt(goal / ms), 0.6, 0.85), LEAST / ratio);
    this.cut = { ms, quality: this.quality, misses: 0 };
    this.setQuality(quality);
  }

  private setQuality(quality: number) {
    this.quality = quality;
    this.resize(this.canvas.clientWidth, this.canvas.clientHeight);
    this.restartPace();
  }

  private target(): Pose | null {
    const { keys } = this;
    if (!keys.length) return null;
    const y = window.scrollY;
    let index = keys.findIndex((key) => key.at > y);
    if (index < 0) index = keys.length;
    const a = keys[Math.max(index - 1, 0)];
    const b = keys[Math.min(index, keys.length - 1)];
    const t = b.at > a.at ? smooth(clamp((y - a.at) / (b.at - a.at))) : 1;
    if (this.options.still) return t < 0.5 ? a.pose : b.pose;
    const pose = { ...a.pose };
    for (const name of Object.keys(pose) as (keyof Pose)[]) pose[name] += (b.pose[name] - pose[name]) * t;
    return pose;
  }

  private step(dt: number) {
    const { still } = this.options;
    const target = this.target();
    if (!target) return;
    this.time += dt;
    if (!this.pose) {
      this.pose = { ...target };
      // Comes in from below the first time
      if (!still && window.scrollY < 40) {
        this.pose.y -= 3.4;
        this.pose.turn -= 2.2;
      }
    }
    const { pose, digicam } = this;
    const follow = still ? 1 : 1 - Math.exp(-dt * 8);
    for (const name of Object.keys(pose) as (keyof Pose)[]) pose[name] += (target[name] - pose[name]) * follow;

    const approach = (value: number, goal: number, speed: number) => value + (goal - value) * (1 - Math.exp(-dt * speed));
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.press = Math.max(0, this.press - dt * 4);
    this.blink = Math.max(0, this.blink - dt * 3.4);
    this.strength = approach(this.strength, this.wantStrength, 16);
    this.night = approach(this.night, this.wantNight, still ? 60 : 5);
    // A motor moves the lens at one speed
    const lens = pose.lens > 0.5 ? 1 : 0;
    this.lens = still ? lens : clamp(this.lens + Math.sign(lens - this.lens) * dt * 1.5);
    if (this.next) {
      this.wipe = still ? 1 : this.wipe + dt / 0.55;
      if (this.wipe >= 1) this.settle();
    }
    if (!still && this.time * 14 - Math.floor(this.time * 14) < dt * 14) this.seed = 1 + Math.random() * 40;

    const out = 1 - pose.inside;
    if (!this.drag?.grabbed) {
      this.spin += this.spinSpeed * dt;
      this.spinSpeed *= Math.exp(-dt * 2.6);
      // Turns back the short way
      if (Math.abs(this.spinSpeed) < 1.2) this.spin = approach(this.spin, Math.round(this.spin / (Math.PI * 2)) * Math.PI * 2, 2.6);
      this.lean = approach(this.lean, 0, 2.6);
    }
    this.gaze.lerp(this.pointer, still ? 0 : 1 - Math.exp(-dt * 7));

    const { group } = digicam;
    const drift = still ? 0 : out;
    group.position.set(pose.x, pose.y + Math.sin(this.time * 1.1) * 0.05 * drift, pose.z);
    group.rotation.set(
      pose.tilt + (this.lean - this.gaze.y * 0.1 + Math.sin(this.time * 0.8) * 0.015) * drift,
      pose.turn + this.spin * out + (this.gaze.x * 0.16 + Math.sin(this.time * 0.6) * 0.03) * drift,
      pose.roll * out
    );
    group.scale.setScalar(pose.size);
    group.visible = pose.size > 0.04;
    group.updateMatrixWorld(true);

    const { eye, display } = digicam;
    const here = new THREE.Vector3().setFromMatrixPosition(group.matrixWorld).project(this.camera);
    eye.uniforms.look.value.set(clamp((this.gaze.x - here.x) * 1.3, -1, 1), clamp((this.gaze.y - here.y) * 1.3, -1, 1));
    // Quickly shut, slowly open again
    const lid = this.blink > 0.7 ? (1 - this.blink) / 0.3 : this.blink / 0.7;
    eye.uniforms.open.value = clamp((this.lens - 0.55) / 0.45) * (1 - clamp(this.blink > 0 ? 1.6 * Math.min(lid, 1) : 0));
    display.uniforms.dark.value = this.night;
    display.uniforms.menuOpacity.value = pose.menu;
    display.uniforms.drift.value.set(this.gaze.x * 0.012 * pose.inside, this.gaze.y * 0.012 * pose.inside);
    digicam.update(dt, { out: smooth(this.lens), press: Math.min(1, this.press * 1.6), light: this.flash });

    const lug = digicam.lug.getWorldPosition(new THREE.Vector3());
    this.strap.group.visible = pose.size > 0.3 && pose.inside < 0.5;
    if (this.strap.group.visible) this.strap.update(dt, lug, pose.size, group.rotation.y, still);

    const { phone } = this;
    phone.group.visible = pose.phoneY > -6;
    phone.group.position.set(pose.phoneX, pose.phoneY + Math.sin(this.time * 0.9 + 1) * 0.04 * (still ? 0 : 1), 0);
    phone.group.rotation.set(still ? 0 : -this.gaze.y * 0.07, pose.phoneTurn + (still ? 0 : this.gaze.x * 0.14), 0.02);
    phone.group.scale.setScalar(pose.phoneSize);
    phone.screen.uniforms.page.value = pose.page;
    phone.screen.uniforms.light.value = clamp(pose.glow + this.flash * 0.6);

    (this.backdrop.uniforms.color.value as THREE.Color).setRGB(pose.r, pose.g, pose.b);
    this.backdrop.uniforms.spot.value.set(here.x * 0.35 + 0.5, here.y * 0.35 + 0.52);
    const luminance = 0.2126 * pose.r + 0.7152 * pose.g + 0.0722 * pose.b;
    this.place(this.shadow, pose.x, pose.y - 0.32 * pose.size, 5 * pose.size, 3.9 * pose.size, pose.shadow * clamp(pose.size) * (0.12 + luminance * 0.5));
    this.place(this.phoneShadow, pose.phoneX + 0.15, pose.phoneY - 0.35, 3.1 * pose.phoneSize, 5.2 * pose.phoneSize, phone.group.visible ? 0.45 : 0);
    // The room is darker at night, and the flash lights it up
    this.key.intensity = 0.35 + luminance * 2.6;
    this.scene.environmentIntensity = 0.55 + luminance * 0.75;
    this.burst.position.set(pose.x * 0.5, pose.y + 1, 8);
    this.burst.intensity = this.flash * 60;

    for (const { sprite, phase } of this.glints) {
      const wave = still ? 0.4 : Math.max(0, Math.sin(this.time * 0.9 + phase)) ** 14;
      sprite.scale.setScalar(wave * 0.5 * out);
      sprite.material.rotation = wave * 0.5;
      sprite.visible = this.facesUs();
    }

    for (const pop of this.popped) {
      pop.age += dt;
      const t = Math.min(pop.age / 0.35, 1);
      pop.mesh.scale.setScalar(still ? 1 : 1 + (1 - t) ** 2 * 0.7 * Math.cos(t * 5));
    }
    this.popped = this.popped.filter(({ age }) => age < 0.35);
    this.moveGhost();
  }

  private place(mesh: THREE.Mesh, x: number, y: number, width: number, height: number, opacity: number) {
    mesh.position.set(x, y, -0.8);
    mesh.scale.set(width, height, 1);
    mesh.visible = opacity > 0.01;
    (mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
  }

  /** The sticker you're holding follows the pointer over the camera. */
  private moveGhost() {
    const { ghost } = this;
    if (!ghost) return;
    const touch = window.matchMedia('(hover: none)').matches;
    const front = !touch && !this.drag && this.facesUs() ? this.hit(this.digicam.front) : null;
    ghost.visible = false;
    if (!front) {
      this.canvas.style.cursor = '';
      return;
    }
    const { x, y } = this.digicam.group.worldToLocal(front.point.clone());
    const spot = stickerSpot(x, y);
    ghost.visible = spot !== null;
    if (spot) ghost.position.set(...spot, FRONT + 0.05);
    this.canvas.style.cursor = ghost.visible ? 'none' : '';
  }

  private render(flash = this.flash) {
    if (!this.pose) return;
    this.film.render(this.scene, this.camera, {
      look: this.look,
      next: this.next,
      wipe: smooth(clamp(this.wipe)) * this.wipeFrom,
      seed: this.seed,
      flash: flash * 0.8,
      strength: this.strength,
    });
  }

  /** Tells the page whether its text has to be dark or light, now that any look can be on. */
  private watchTone(now: number) {
    const { pose } = this;
    // Inside the camera the text has a color of its own
    if (!pose || pose.inside > 0.4 || this.toneBusy || now < this.toneAt || this.flash > 0.05) return;
    this.toneAt = now + 220;
    const look = this.next ?? this.look;
    const upright = this.camera.aspect < 0.9;
    const under = upright && pose.y < 0;
    // Reading the picture back makes the graphics card wait, so every kind of background is only read once
    const kind = [look.id, upright, under, ...[pose.r, pose.g, pose.b].map((value) => Math.round(value * 10))].join();
    const known = this.levels.get(kind);
    if (known !== undefined) {
      this.setTone(known);
      return;
    }
    this.toneBusy = true;
    this.film
      .brightness(look, upright ? (under ? [0.05, 0.95, 0.68, 0.98] : [0.05, 0.95, 0.12, 0.45]) : [0.04, 0.42, 0.2, 0.85])
      .then((level) => {
        this.levels.set(kind, level);
        this.setTone(level);
      })
      .catch(() => {})
      .finally(() => (this.toneBusy = false));
  }

  private setTone(level: number) {
    const tone = level > (this.tone === 'light' ? 0.4 : 0.47) ? 'light' : 'dark';
    if (tone === this.tone) return;
    this.tone = tone;
    this.options.events.onTone(tone);
  }

  dispose() {
    this.setRunning(false);
    clearTimeout(this.hold);
    this.stopListening.abort();
    this.film.dispose();
    this.scene.environment?.dispose();
    this.scene.traverse((object) => {
      const { geometry, material } = object as THREE.Mesh;
      geometry?.dispose();
      for (const one of [material].flat()) one?.dispose();
    });
    this.renderer.dispose();
  }
}
