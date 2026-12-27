import * as THREE from 'three';
import { slab } from './shapes';

const WIDTH = 1.62;
const HEIGHT = 3.44;

/** A phone with screens of the real app. `page` slides from one to the next, like a swipe. */
export class Phone {
  readonly group = new THREE.Group();
  readonly screen: THREE.ShaderMaterial;

  constructor(pages: THREE.Texture[]) {
    const edge = new THREE.MeshStandardMaterial({ color: '#f7dfe8', roughness: 0.2, metalness: 1 });
    const glass = new THREE.MeshPhysicalMaterial({ color: '#0b0307', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02 });
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
    };
    add(slab(WIDTH, HEIGHT, 0.27, 0.17, 0.05, 6), edge, 0, 0, 0);
    add(slab(WIDTH - 0.05, HEIGHT - 0.05, 0.25, 0.04, 0.015, 3), glass, 0, 0, 0.075);
    this.screen = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { a: { value: pages[0] }, b: { value: pages[1] }, c: { value: pages[2] }, page: { value: 0 }, light: { value: 0 } },
      vertexShader: `varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec2 v;
        uniform sampler2D a;
        uniform sampler2D b;
        uniform sampler2D c;
        uniform float page;
        uniform float light;
        void main() {
          float x = v.x + page;
          vec3 color = x < 1.0 ? texture2D(a, vec2(x, v.y)).rgb : x < 2.0 ? texture2D(b, vec2(x - 1.0, v.y)).rgb : texture2D(c, vec2(x - 2.0, v.y)).rgb;
          // Round corners of the screen
          vec2 size = vec2(0.45, 1.0);
          vec2 q = abs(v - 0.5) * size - (size * 0.5 - 0.066);
          float corner = length(max(q, 0.0)) - 0.066;
          gl_FragColor = vec4(mix(color, vec3(1.0, 0.86, 0.92), light), smoothstep(0.002, -0.002, corner));
        }`,
    });
    const plane = new THREE.PlaneGeometry(1.503, 3.34);
    add(plane, this.screen, 0, 0, 0.098);
    const button = slab(0.03, 0.34, 0.014, 0.07, 0.01, 2);
    add(button, edge, WIDTH / 2 + 0.006, 0.55, 0);
  }
}
