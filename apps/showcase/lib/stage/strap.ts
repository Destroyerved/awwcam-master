import * as THREE from 'three';
import { extrude, heartShape, starShape } from './shapes';

export const CHARMS = ['star', 'cherry', 'heart'] as const;
export type CharmId = (typeof CHARMS)[number];
export const CHARM_NAMES: Record<CharmId, string> = { star: 'Star', cherry: 'Cherries', heart: 'Heart' };

const LINKS = 13;
const LENGTH = 0.145;

function letterCube(letter: string, font: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff7fa';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#2b0716';
  ctx.font = `800 78px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 64, 66);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.19), new THREE.MeshPhysicalMaterial({ map, roughness: 0.35, clearcoat: 0.8 }));
}

/** The strap with beads and a charm. It hangs in the room, so it swings by itself when the camera moves. */
export class Strap {
  readonly group = new THREE.Group();
  private points = Array.from({ length: LINKS }, () => new THREE.Vector3());
  private before = Array.from({ length: LINKS }, () => new THREE.Vector3());
  private cord: THREE.InstancedMesh;
  private beads: { mesh: THREE.Object3D; at: number }[] = [];
  private charms: Record<CharmId, THREE.Group>;
  private charm: CharmId = 'star';
  private ready = false;
  private time = 0;

  constructor(font: string) {
    const cord = new THREE.CylinderGeometry(0.02, 0.02, 1, 8);
    this.cord = new THREE.InstancedMesh(cord, new THREE.MeshStandardMaterial({ color: '#fff3f7', roughness: 0.7 }), LINKS - 1);
    this.cord.frustumCulled = false;
    this.group.add(this.cord);

    const gloss = (color: string) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 });
    const ball = new THREE.SphereGeometry(0.095, 24, 16);
    const bead = (mesh: THREE.Object3D, at: number) => {
      this.beads.push({ mesh, at });
      this.group.add(mesh);
    };
    bead(new THREE.Mesh(ball, gloss('#a9e5ff')), 2.6);
    bead(new THREE.Mesh(ball, gloss('#ffd84d')), 3.95);
    ['A', 'W', 'W'].forEach((letter, index) => bead(letterCube(letter, font), 5.4 + index * 1.42));
    bead(new THREE.Mesh(ball, gloss('#ff5a9d')), 9.75);
    bead(new THREE.Mesh(ball, gloss('#b79cff')), 11.05);

    const chrome = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.1, metalness: 1 });
    const star = new THREE.Group();
    star.add(new THREE.Mesh(extrude(starShape(5, 0.36, 0.17), 0.16, 0.06, 5), chrome));
    const heart = new THREE.Group();
    heart.add(new THREE.Mesh(extrude(heartShape(0.4), 0.2, 0.09, 7), gloss('#ff2e7e')));
    const cherry = new THREE.Group();
    const stem = (x: number) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.34, 0), new THREE.Vector3(x * 0.2, 0.1, 0), new THREE.Vector3(x, -0.08, 0)), 12, 0.018, 8);
    for (const x of [-0.17, 0.18]) {
      cherry.add(new THREE.Mesh(stem(x), new THREE.MeshStandardMaterial({ color: '#4f9a45', roughness: 0.6 })));
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.17, 32, 20), gloss('#d40a35'));
      fruit.position.set(x, -0.22, 0);
      cherry.add(fruit);
    }
    this.charms = { star, cherry, heart };
    for (const [id, group] of Object.entries(this.charms)) {
      group.visible = id === this.charm;
      this.group.add(group);
    }
  }

  setCharm(id: CharmId) {
    this.charm = id;
    for (const [name, group] of Object.entries(this.charms)) group.visible = name === id;
    // A little push, so the new one arrives swinging
    this.before[LINKS - 1].x += 0.12;
  }

  private at(position: number, target: THREE.Vector3) {
    const index = Math.min(Math.floor(position), LINKS - 2);
    return target.lerpVectors(this.points[index], this.points[index + 1], position - index);
  }

  update(dt: number, from: THREE.Vector3, scale: number, facing: number, still: boolean) {
    const { points, before } = this;
    const link = LENGTH * scale;
    if (!this.ready || points[0].distanceTo(from) > 4 * scale + 1) {
      points.forEach((point, index) => {
        point.set(from.x, from.y - index * link, from.z);
        before[index].copy(point);
      });
      this.ready = true;
    }
    const steps = 4;
    const h = Math.min(dt, 1 / 30) / steps;
    const start = points[0].clone();
    for (let step = 1; step <= steps; step++) {
      this.time += h;
      const wind = still ? 0 : Math.sin(this.time * 1.3) * 0.5;
      points[0].lerpVectors(start, from, step / steps);
      for (let i = 1; i < LINKS; i++) {
        const point = points[i];
        const last = before[i];
        const drag = still ? 0.96 : 0.992;
        // After a big jump on the page it shouldn't whirl around like a propeller
        const speed = point.distanceTo(last);
        const keep = drag * Math.min(1, (0.03 * scale) / Math.max(speed, 1e-5));
        const x = (point.x - last.x) * keep;
        const y = (point.y - last.y) * keep;
        const z = (point.z - last.z) * keep;
        last.copy(point);
        point.set(point.x + x + wind * h * h, point.y + y - 16 * h * h, point.z + z);
      }
      for (let pass = 0; pass < 12; pass++) {
        for (let i = 1; i < LINKS; i++) {
          const a = points[i - 1];
          const b = points[i];
          const gap = b.clone().sub(a);
          const excess = (gap.length() - link) / Math.max(gap.length(), 1e-5);
          if (i === 1) b.addScaledVector(gap, -excess);
          else {
            // The charm at the end is heavy, so the light links give way
            const heavy = i === LINKS - 1 ? 0.12 : 0.5;
            b.addScaledVector(gap, -excess * heavy);
            a.addScaledVector(gap, excess * (1 - heavy));
          }
        }
      }
    }

    const up = new THREE.Vector3(0, 1, 0);
    const direction = new THREE.Vector3();
    const matrix = new THREE.Matrix4();
    const middle = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const face = new THREE.Quaternion().setFromAxisAngle(up, facing);
    for (let i = 0; i < LINKS - 1; i++) {
      direction.subVectors(points[i], points[i + 1]);
      const length = direction.length();
      turn.setFromUnitVectors(up, direction.divideScalar(length || 1));
      middle.lerpVectors(points[i], points[i + 1], 0.5);
      matrix.compose(middle, turn, new THREE.Vector3(scale, length * 1.03, scale));
      this.cord.setMatrixAt(i, matrix);
    }
    this.cord.instanceMatrix.needsUpdate = true;
    for (const { mesh, at } of this.beads) {
      this.at(at, mesh.position);
      const index = Math.min(Math.floor(at), LINKS - 2);
      direction.subVectors(points[index], points[index + 1]).normalize();
      mesh.quaternion.setFromUnitVectors(up, direction).multiply(face);
      mesh.scale.setScalar(scale);
    }
    const end = this.charms[this.charm];
    direction.subVectors(points[LINKS - 2], points[LINKS - 1]).normalize();
    end.position.copy(points[LINKS - 1]).addScaledVector(direction, -0.3 * scale);
    end.quaternion.setFromUnitVectors(up, direction).multiply(face);
    end.scale.setScalar(scale);
  }
}
