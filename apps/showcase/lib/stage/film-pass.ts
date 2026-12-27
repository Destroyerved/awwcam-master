import * as THREE from 'three';
import type { Look } from '../film/looks';
import { baseFragmentShader } from '../film/shader';
import { filmUniforms, NEUTRAL, type UniformValue } from '../film/uniforms';

const triangle = () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return geometry;
};

const toUniform = (value: UniformValue) => {
  if (typeof value === 'number') return value;
  if (value.length === 2) return new THREE.Vector2().fromArray(value);
  if (value.length === 3) return new THREE.Vector3().fromArray(value);
  return new THREE.Matrix3().fromArray(value);
};

/**
 * Takes a picture of the 3D scene, like a sensor does, and develops it with the app's own film
 * shader. Every pixel behind the text of this site has been through it.
 */
export class FilmPass {
  private light: THREE.WebGLRenderTarget;
  private photo = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  private probe = new THREE.WebGLRenderTarget(16, 16, { depthBuffer: false });
  private camera = new THREE.Camera();
  private scene = new THREE.Scene();
  private quad: THREE.Mesh;
  private sensor: THREE.RawShaderMaterial;
  private looks = new Map<string, THREE.RawShaderMaterial>();

  constructor(private renderer: THREE.WebGLRenderer) {
    // Small floats: half the memory of the usual format, which built-in graphics notice. Some phones don't have them.
    const small = renderer.extensions.has('EXT_color_buffer_float');
    this.light = new THREE.WebGLRenderTarget(4, 4, {
      ...(small ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType }),
      samples: 4,
      resolveDepthBuffer: false,
    });
    this.sensor = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: { light: { value: this.light.texture }, flash: { value: 0 } },
      // Upside down on purpose: the film shader expects the top of the picture first
      vertexShader: `in vec3 position; out vec2 v; void main() { v = vec2(position.x, -position.y) * 0.5 + 0.5; gl_Position = vec4(position, 1.0); }`,
      fragmentShader: `precision highp float;
        in vec2 v;
        out vec4 color;
        uniform sampler2D light;
        uniform float flash;
        void main() {
          vec3 c = max(texture(light, v).rgb, 0.0) * (1.0 + flash * 1.6) + flash * 0.05;
          c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
          // Bright spots roll off softly instead of tearing holes into the picture
          c = mix(c, 0.82 + 0.18 * tanh((c - 0.82) / 0.18), step(0.82, c));
          color = vec4(c, 1.0);
        }`,
    });
    this.quad = new THREE.Mesh(triangle(), this.sensor);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  setSize(width: number, height: number) {
    this.light.setSize(width, height);
    this.photo.setSize(width, height);
  }

  /** Lets the graphics card prepare everything in the background, so the first frame doesn't freeze the page. */
  async prepare(scene: THREE.Scene, camera: THREE.Camera, look: Look) {
    const { renderer } = this;
    const jobs: Promise<unknown>[] = [];
    renderer.setRenderTarget(this.light);
    jobs.push(renderer.compileAsync(scene, camera));
    renderer.setRenderTarget(this.photo);
    for (const material of [this.sensor, this.film(look)]) {
      this.quad.material = material;
      jobs.push(renderer.compileAsync(this.scene, this.camera));
    }
    renderer.setRenderTarget(null);
    await Promise.all(jobs);
  }

  private film(look: Look) {
    let material = this.looks.get(look.id);
    if (!material) {
      const uniforms: Record<string, THREE.IUniform> = { u_videoTexture: { value: this.photo.texture } };
      for (const [name, value] of Object.entries({ ...NEUTRAL, ...filmUniforms(look), u_texelSize: [1, 1], u_resolution: [1, 1], u_grainSeed: 1 })) {
        uniforms[name] = { value: toUniform(value) };
      }
      material = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        depthTest: false,
        depthWrite: false,
        uniforms,
        vertexShader: `in vec3 position; out vec2 v_texCoord; void main() { v_texCoord = vec2(position.x, -position.y) * 0.5 + 0.5; gl_Position = vec4(position, 1.0); }`,
        // three.js adds the version line itself
        fragmentShader: baseFragmentShader.replace(/^#version 300 es\s*/, ''),
      });
      this.looks.set(look.id, material);
    }
    return material;
  }

  private develop(look: Look, seed: number, strength: number) {
    const material = this.film(look);
    const { width, height } = this.photo;
    // The effects are made for a photo of about 1440 pixels, so they keep their size on any screen
    const texel = Math.max(1, Math.max(width, height) / 1440);
    material.uniforms.u_texelSize.value.set(texel / width, texel / height);
    material.uniforms.u_resolution.value.set(width, height);
    material.uniforms.u_grainSeed.value = seed;
    material.uniforms.u_filmStrength.value = strength * look.defaultStrength;
    this.quad.material = material;
    this.renderer.render(this.scene, this.camera);
  }

  render(
    scene: THREE.Scene,
    camera: THREE.Camera,
    { look, next, wipe, seed, flash, strength }: { look: Look; next: Look | null; wipe: number; seed: number; flash: number; strength: number }
  ) {
    const { renderer } = this;
    renderer.setRenderTarget(this.light);
    renderer.clear();
    renderer.render(scene, camera);
    this.sensor.uniforms.flash.value = flash;
    this.quad.material = this.sensor;
    renderer.setRenderTarget(this.photo);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
    if (!next) {
      this.develop(look, seed, strength);
      return;
    }
    // The next look slides over the old one. A negative wipe comes from the left.
    const size = renderer.getSize(new THREE.Vector2());
    const edge = Math.round(size.x * Math.abs(wipe));
    const from = wipe > 0 ? size.x - edge : 0;
    renderer.setScissorTest(true);
    renderer.setScissor(wipe > 0 ? 0 : edge, 0, size.x - edge, size.y);
    if (edge < size.x) this.develop(look, seed, strength);
    renderer.setScissor(from, 0, edge, size.y);
    if (edge > 0) this.develop(next, seed, strength);
    renderer.setScissorTest(false);
  }

  /** How bright the page is behind the text, from 0 to 1. Needs a frame to have been rendered. */
  async brightness(look: Look, [left, right, bottom, top]: [number, number, number, number]) {
    const { renderer, probe } = this;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(probe);
    this.develop(look, 1, 1);
    renderer.setRenderTarget(before);
    const pixels = new Uint8Array(16 * 16 * 4);
    await renderer.readRenderTargetPixelsAsync(probe, 0, 0, 16, 16, pixels);
    let sum = 0;
    let count = 0;
    for (let y = Math.floor(bottom * 16); y < Math.ceil(top * 16); y++) {
      for (let x = Math.floor(left * 16); x < Math.ceil(right * 16); x++) {
        const i = (y * 16 + x) * 4;
        sum += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
        count++;
      }
    }
    return sum / Math.max(count, 1) / 255;
  }

  dispose() {
    for (const target of [this.light, this.photo, this.probe]) target.dispose();
    for (const material of [this.sensor, ...this.looks.values()]) material.dispose();
    this.quad.geometry.dispose();
  }
}
