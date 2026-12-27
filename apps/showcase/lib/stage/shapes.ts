import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function roundedRect(width: number, height: number, radius: number) {
  const x = width / 2;
  const y = height / 2;
  const r = Math.min(radius, x, y);
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - r);
  shape.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, y);
  shape.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -y + r);
  shape.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/** Gives an extruded shape round edges that catch the light, instead of flat facets. */
export function extrude(shape: THREE.Shape, depth: number, bevel: number, segments = 4) {
  const inner = Math.max(depth - 2 * bevel, 0.001);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: inner,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: segments,
    curveSegments: 12,
  });
  geometry.translate(0, 0, -inner / 2);
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  const smooth = mergeVertices(geometry, 1e-4);
  smooth.computeVertexNormals();
  return smooth;
}

/** A block with round corners, centered on 0. */
export const slab = (width: number, height: number, radius: number, depth: number, bevel: number, segments = 4) =>
  extrude(roundedRect(width, height, radius), depth, bevel, segments);

/** A ring along the z axis, from z = 0 to z = height, with a rounded front edge. */
export function tube(outer: number, inner: number, height: number, round = 0.03) {
  const points: THREE.Vector2[] = [new THREE.Vector2(outer, 0)];
  for (let i = 0; i <= 5; i++) {
    const angle = (i / 5) * (Math.PI / 2);
    points.push(new THREE.Vector2(outer - round + Math.cos(angle) * round, height - round + Math.sin(angle) * round));
  }
  if (inner > 0) {
    for (let i = 0; i <= 5; i++) {
      const angle = Math.PI / 2 + (i / 5) * (Math.PI / 2);
      points.push(new THREE.Vector2(inner + round + Math.cos(angle) * round, height - round + Math.sin(angle) * round));
    }
    points.push(new THREE.Vector2(inner, 0));
  } else {
    points.push(new THREE.Vector2(0, height));
  }
  const geometry = new THREE.LatheGeometry(points, 72);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

export function starShape(points: number, outer: number, inner: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / points;
    const radius = i % 2 ? inner : outer;
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  shape.closePath();
  return shape;
}

export function heartShape(size: number) {
  const s = size / 50;
  const shape = new THREE.Shape();
  shape.moveTo(0, -36 * s);
  shape.bezierCurveTo(-30 * s, -14 * s, -40 * s, 2 * s, -40 * s, 16 * s);
  shape.bezierCurveTo(-40 * s, 40 * s, -10 * s, 44 * s, 0, 22 * s);
  shape.bezierCurveTo(10 * s, 44 * s, 40 * s, 40 * s, 40 * s, 16 * s);
  shape.bezierCurveTo(40 * s, 2 * s, 30 * s, -14 * s, 0, -36 * s);
  return shape;
}
