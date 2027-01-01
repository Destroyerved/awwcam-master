/**
 * What the cameras look like. All of them are our own designs, made after the kind of camera
 * that was around in those years; no brand names, logos or copies of one exact model.
 */
import { Body, dark, glow, leather, metal, plastic } from './studio.js';

const silver = metal('#cfd2d8', 0.3);
const chrome = metal('#e6e8ec', 0.14);
const gold = metal('#e0b765', 0.25);
const black = plastic('#1a1a1e', 0.4);
const gloss = plastic('#0d0d10', 0.12);
const rubber = leather('#1b1b1f', 1.2);
const HALF = Math.PI / 2;

/** A single-lens reflex: body, prism, grip, dials and a lens made of rings. */
function reflex({ w = 13.4, h = 8.2, d = 4, shell = black, skin = rubber, prism = [4.6, 2.3], grip = true, rings, lensAt = [0.6, -0.4], tall = 0 }) {
  const b = new Body();
  b.slab(w, h, d, 1.1, shell, [0, 0, 0], { soft: 0.5 });
  if (tall) b.slab(w * 0.98, tall, d, 0.9, shell, [0, -h / 2 - tall / 2 + 0.5, 0], { soft: 0.45 });
  b.slab(w * 0.985, h * 0.5, d + 0.12, 0.4, skin, [0, -0.5, 0], { soft: 0.1 });
  const [pw, ph] = prism;
  b.poly([[-pw / 2, 0], [pw / 2, 0], [pw * 0.34, ph * 0.72], [pw * 0.24, ph], [-pw * 0.24, ph], [-pw * 0.34, ph * 0.72]], d * 0.86, shell, [lensAt[0], h / 2 - 0.5, 0.1], { soft: 0.3 });
  b.box(1.9, 0.18, 1.7, 0.05, metal('#9a9da4', 0.3), [lensAt[0], h / 2 + ph - 0.1, -0.4]);
  if (grip) {
    b.slab(3, h * 0.94 + tall * 0.9, 2.2, 1, skin, [-w / 2 + 1.55, -0.25 - tall * 0.45, d / 2 + 0.55], { soft: 0.7 });
    b.tube(0.5, 0.55, 0.35, metal('#3b3c42', 0.3), [-w / 2 + 1.6, h / 2 + 0.05, d / 2 + 0.4], 'y');
  }
  b.knob(1.05, 0.7, black, [w / 2 - 1.9, h / 2 + 0.3, 0], 'y', 44);
  b.tube(2.9, 3.1, 0.5, metal('#b9bcc4', 0.25), [lensAt[0], lensAt[1], d / 2 + 0.15]);
  b.lens([lensAt[0], lensAt[1], d / 2 + 0.3], rings);
  return b;
}

export const BODIES = {
  // ── Digicams ────────────────────────────────────────────────────────────
  'cam-steel-shot'() {
    const b = new Body();
    b.slab(9.6, 6, 2.1, 0.9, silver, [0, 0, 0], { soft: 0.4 });
    b.slab(9.3, 0.5, 2.16, 0.2, metal('#8f949d', 0.22), [0, 1.75, 0], { soft: 0.05 });
    b.slab(1.25, 4.9, 2.5, 0.5, plastic('#2a2d35', 0.5), [-4, -0.15, 0.08], { soft: 0.3 });
    b.lens([1.55, -0.45, 1.05], [[2.15, 0.35, chrome], [1.95, 0.55, silver], [1.65, 0.5, metal('#aeb2ba', 0.25)]], 0.66);
    b.flash(1.7, 0.62, [-1.75, 2.1, 1.06]);
    b.pane(0.72, 0.5, [1.5, 2.15, 1.07]);
    b.ball(0.17, glow('#ff7a2e', 0.9), [-0.15, 2.15, 1.02]);
    b.tube(0.55, 0.55, 0.3, chrome, [-2.9, 3.05, 0], 'y');
    b.knob(0.85, 0.42, metal('#a9adb6', 0.3), [3.3, 3.05, 0], 'y', 30);
    b.word('awwcam', 0.46, '#3b3f49', [-2.05, 0.95, 1.07], { weight: 800, font: 'Unbounded' });
    b.word('5.0 MEGA PIXELS', 0.3, '#555a66', [-1.55, -2.3, 1.07]);
    return b;
  },
  'cam-bubblegum'() {
    const b = new Body();
    const pink = plastic('#ff5c9d', 0.14);
    b.slab(9.2, 5.6, 1.7, 1.15, pink, [0, 0, 0], { soft: 0.45 });
    b.slab(5.4, 5.05, 0.5, 1, plastic('#ff86b8', 0.1), [-1.55, 0, 0.72], { soft: 0.2 });
    b.lens([2.35, 0.35, 0.85], [[1.65, 0.22, chrome], [1.42, 0.4, metal('#f2c9da', 0.2)]], 0.7);
    b.flash(1.25, 0.5, [-0.05, 1.85, 1.02]);
    b.ball(0.13, glow('#fff3c2', 1), [1.05, 1.95, 0.9]);
    b.tube(0.5, 0.5, 0.24, chrome, [-2.6, 2.85, 0], 'y');
    b.print(2.5, 2.3, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.beginPath(); ctx.moveTo(w / 2, h * 0.9); ctx.bezierCurveTo(-w * 0.18, h * 0.42, w * 0.18, -h * 0.06, w / 2, h * 0.3); ctx.bezierCurveTo(w * 0.82, -h * 0.06, w * 1.18, h * 0.42, w / 2, h * 0.9); ctx.fill();
    }, [-2.35, 0.1, 0.985]);
    b.word('slim', 0.55, '#ffffff', [2.35, -2.05, 0.87], { weight: 800, font: 'Unbounded' });
    for (const [i, color] of ['#ffe066', '#9be7ff', '#ffffff', '#c9a6ff'].entries()) b.ball(0.2, plastic(color, 0.08), [-4.75 - i * 0.05, 1.3 - i * 0.46, 0.5]);
    b.put(b.children.at(-1).geometry, chrome, [-4.55, 1.75, 0.5]).scale.setScalar(0.6);
    return b;
  },
  'cam-weekend-zoom'() {
    const b = new Body();
    const shell = metal('#d9cfbd', 0.34);
    b.slab(10.6, 6.5, 2.9, 1.1, shell, [0, 0, 0], { soft: 0.55 });
    b.slab(2.7, 6.3, 3.9, 1.1, shell, [-3.9, -0.05, 0.35], { soft: 0.8 });
    b.slab(1.1, 3.6, 0.5, 0.4, plastic('#4a4741', 0.6), [-3.9, -0.5, 2.22], { soft: 0.15 });
    b.lens([1.5, -0.5, 1.45], [[2.35, 0.45, plastic('#35343a', 0.35)], [2.05, 0.75, silver], [1.75, 0.7, metal('#b8bcc4', 0.25)], [1.5, 0.3, black]], 0.68);
    b.flash(1.8, 0.75, [3.6, 2.3, 1.46]);
    b.pane(0.95, 0.62, [1.5, 2.45, 1.48]);
    b.ball(0.2, glow('#ffb45a', 1), [-0.9, 2.35, 1.4]);
    b.tube(0.62, 0.66, 0.4, chrome, [-3.8, 3.35, 0.9], 'y');
    b.knob(1.15, 0.5, metal('#8e8a80', 0.35), [-1.1, 3.4, 0], 'y', 36);
    b.word('awwcam', 0.34, '#4d483f', [-1.45, 1.4, 1.47], { weight: 800, font: 'Unbounded' });
    b.word('3x ZOOM', 0.3, '#6d675b', [4.1, -2.55, 1.47]);
    return b;
  },
  'cam-twist'() {
    const b = new Body();
    const shell = plastic('#3d4450', 0.42);
    b.slab(6.3, 6.6, 3.4, 0.8, shell, [2.1, 0, 0], { soft: 0.45 });
    b.slab(0.28, 6.1, 3.1, 0.1, dark, [-1.15, 0, 0], { soft: 0.05 });
    b.slab(3.7, 6.6, 3.5, 1.2, metal('#a7b0bc', 0.34), [-3.1, 0, 0.55], { soft: 0.6, turn: [-0.3, 0, 0] });
    b.lens([-3.1, 1.25, 2.6], [[1.45, 0.3, black], [1.25, 0.45, metal('#6b7280', 0.3)]], 0.72);
    b.flash(1.6, 0.7, [-3.1, -0.85, 1.95]);
    b.slab(2, 5.4, 4.2, 0.9, leather('#23262d', 1), [4.2, -0.1, 0.1], { soft: 0.6 });
    b.pane(0.9, 0.6, [0.6, 2.2, 1.72]);
    b.tube(0.55, 0.58, 0.34, metal('#c44', 0.35), [4.1, 3.4, 0.6], 'y');
    b.knob(0.8, 0.45, metal('#8f97a3', 0.3), [1.8, 3.4, 0], 'y', 30);
    b.word('twist', 0.8, '#d6dde8', [1.35, 0.3, 1.72], { weight: 800, font: 'Unbounded' });
    b.word('3.34 MEGA', 0.34, '#9fd6c4', [1.3, -1.9, 1.72]);
    return b;
  },
  'cam-disk'() {
    const b = new Body();
    const shell = plastic('#b9b6c6', 0.48);
    b.slab(13, 9.6, 5, 0.9, shell, [0, 0, 0], { soft: 0.5 });
    b.slab(12.4, 1, 5.1, 0.3, plastic('#8b88a0', 0.5), [0, -3.4, 0], { soft: 0.1 });
    b.slab(5.6, 5.2, 1.2, 0.8, plastic('#6d6a82', 0.45), [2.9, 1.3, 2.4], { soft: 0.35 });
    b.lens([2.9, 1.3, 3], [[2.1, 0.5, black], [1.85, 0.7, plastic('#26252c', 0.35)]], 0.74);
    b.flash(2.3, 0.95, [-3.4, 3.1, 2.52]);
    // The floppy disk on its way in
    b.box(6, 3.2, 0.34, 0.08, plastic('#3a5bd6', 0.4), [-1.9, 5.7, -0.5]);
    b.box(2.6, 1.9, 0.4, 0.05, metal('#d4d7dd', 0.25), [-1.4, 6.35, -0.5]);
    b.box(0.6, 1.3, 0.42, 0.04, plastic('#3a5bd6', 0.4), [-0.9, 6.4, -0.5]);
    b.slab(7, 0.5, 1.2, 0.2, dark, [-1.9, 4.85, -0.5], { soft: 0.1 });
    b.tube(0.75, 0.8, 0.45, plastic('#e05a7a', 0.35), [-5, 4.95, 0.8], 'y');
    b.word('awwcam', 0.72, '#3c3a4c', [-3.3, 0.9, 2.53], { weight: 800, font: 'Unbounded' });
    b.word('DIGITAL STILL CAMERA', 0.42, '#55536a', [-3, -0.9, 2.53]);
    b.word('1.4 MB DISK', 0.42, '#e7e5f0', [-3.6, -3.4, 2.58]);
    return b;
  },
  'cam-long-zoom'() {
    const b = new Body();
    b.slab(11, 7.2, 3.6, 1.1, black, [0, 0, 0], { soft: 0.6 });
    b.slab(3, 7.4, 3.4, 1.2, rubber, [-4.1, -0.1, 1.4], { soft: 0.9 });
    b.poly([[-2.3, 0], [2.3, 0], [1.7, 1.9], [-1.7, 1.9]], 4, black, [1, 3.2, 0.4], { soft: 0.4 });
    b.flash(2.4, 0.62, [1, 4.45, 2.62]);
    b.lens([1, -0.35, 1.8], [[3.15, 0.7, metal('#55585f', 0.3)], [3, 1.9, black], [3.06, 1.1, rubber, 60], [2.85, 1.5, gloss], [2.9, 0.35, metal('#b9bcc4', 0.25)]], 0.8);
    b.tube(0.6, 0.65, 0.4, silver, [-4.1, 3.75, 2], 'y');
    b.knob(0.95, 0.5, metal('#777a82', 0.3), [-2.3, 3.75, 0.2], 'y', 34);
    b.word('18x', 0.8, '#ff7ab0', [4.6, 2.3, 1.82], { weight: 800, font: 'Unbounded' });
    return b;
  },
  'cam-splash'() {
    const b = new Body();
    b.slab(10.2, 6.5, 2.3, 1.7, plastic('#1468c9', 0.34), [0, 0, 0], { soft: 0.7 });
    b.slab(8.9, 5.3, 0.6, 1.2, plastic('#ffd13b', 0.16), [0, 0, 0.98], { soft: 0.25 });
    b.slab(3.3, 3.3, 0.5, 1, plastic('#0f2e52', 0.25), [2.5, 0.55, 1.3], { soft: 0.18 });
    b.eye(1.02, [2.5, 0.55, 1.62], chrome);
    b.flash(1.3, 0.6, [-0.2, 1.65, 1.28]);
    for (const [x, y] of [[-3.9, 2.05], [3.9, 2.05], [-3.9, -2.05], [3.9, -2.05]]) b.tube(0.22, 0.22, 0.14, chrome, [x, y, 1.3]);
    b.box(1.5, 0.4, 0.9, 0.2, plastic('#ff5a4a', 0.3), [-2.7, 3.2, 0]);
    b.word('splash', 0.8, '#0f2e52', [-1.9, -0.25, 1.29], { weight: 800, font: 'Unbounded' });
    b.word('10 m WATERPROOF', 0.3, '#0f2e52', [-1.9, -1.45, 1.29]);
    return b;
  },

  // ── DSLRs and friends ───────────────────────────────────────────────────
  'cam-campus'() {
    const b = reflex({ w: 12.6, h: 8, rings: [[2.7, 0.7, black], [2.75, 1.5, rubber, 64], [2.6, 0.5, metal('#c9ccd2', 0.3)], [2.5, 1.1, black], [2.62, 0.5, rubber, 64]] });
    b.word('awwcam', 0.6, '#e9e6ea', [0.6, 4.75, 2.06], { weight: 800, font: 'Unbounded', turn: [-0.1, 0, 0] });
    b.word('6 MP', 0.5, '#ff7ab0', [4.7, 2.55, 2.02], { weight: 800, font: 'Unbounded' });
    return b;
  },
  'cam-studio'() {
    const b = reflex({ w: 14.2, h: 8.6, d: 4.6, tall: 3.4, prism: [5.2, 2.7], rings: [[3, 0.8, black], [3.35, 1.7, rubber, 70], [3.4, 0.9, black], [3.6, 0.35, gold], [3.7, 1, gloss]] });
    b.word('awwcam', 0.7, '#f1eef2', [0.6, 5.2, 2.36], { weight: 800, font: 'Unbounded', turn: [-0.1, 0, 0] });
    b.word('FULL FRAME', 0.4, '#e0b765', [5.3, 2.9, 2.32]);
    return b;
  },
  'cam-cream'() {
    const b = new Body();
    const cream = plastic('#efe2cb', 0.3);
    b.slab(11.4, 6.5, 2.7, 1.4, cream, [0, 0, 0], { soft: 0.45 });
    b.slab(11.42, 3.3, 2.78, 0.3, leather('#b06f3f', 1), [0, -0.5, 0], { soft: 0.08 });
    b.slab(10.6, 1.4, 2.5, 0.6, silver, [0, 2.9, 0], { soft: 0.3 });
    b.lens([0.9, -0.4, 1.35], [[2.45, 0.35, chrome], [2.35, 0.75, silver, 60], [2.15, 0.45, metal('#aaaeb6', 0.25)]], 0.66);
    b.pane(1, 0.6, [3.9, 2.35, 1.38]);
    b.box(1.6, 0.16, 1.4, 0.05, metal('#8b8e95', 0.3), [0.9, 3.65, -0.1]);
    b.knob(0.95, 0.5, silver, [-2.3, 3.75, 0], 'y', 34);
    b.knob(0.72, 0.42, silver, [3.7, 3.72, 0], 'y', 28);
    b.tube(0.42, 0.42, 0.4, chrome, [-4.1, 3.72, 0], 'y');
    b.word('awwcam', 0.5, '#4a3523', [-3.1, 2.25, 1.38], { weight: 800, font: 'Unbounded' });
    return b;
  },

  // ── Instant ─────────────────────────────────────────────────────────────
  'cam-sunset'() {
    const b = new Body();
    const cream = plastic('#f3eee2', 0.34);
    b.slab(11, 4.2, 8, 0.9, cream, [0, -3, 0], { soft: 0.4 });
    b.outline(wedge(), 11, cream, [0, 0, 0], { soft: 0.35, turn: [0, HALF, 0] });
    b.slab(10.2, 2.6, 0.6, 0.6, dark, [0, 3.05, 3.15], { soft: 0.2, turn: [-0.14, 0, 0] });
    b.flash(3, 1.5, [-3, 3.05, 3.5]);
    b.pane(1.5, 1.4, [3.6, 3.05, 3.48]);
    b.lens([0, -0.05, 3.55], [[2.35, 0.5, dark], [1.95, 0.35, gloss]], 0.66);
    b.ball(0.5, plastic('#e8344a', 0.25), [-3.7, 0.1, 3.72], [1, 1, 0.5]);
    // A little sun going down over the slot
    for (const [i, color] of ['#ff5c9d', '#ff8a5c', '#ffc86b'].entries()) b.tube(1.75 - i * 0.5, 1.75 - i * 0.5, 0.1 + i * 0.05, plastic(color, 0.35), [0, -3.55, 4.02]);
    b.box(4.2, 2, 0.5, 0.05, cream, [0, -4.55, 3.89]);
    b.slab(9.4, 0.5, 0.5, 0.15, dark, [0, -4.35, 3.95], { soft: 0.08 });
    b.paper(8.2, 5.2, [0, -5.1, 5.6], [-1.2, 0, 0]);
    return b;
  },
  'cam-leather-fold'() {
    const b = new Body();
    const tan = leather('#a9683a', 1);
    b.slab(9.4, 1.7, 12, 0.5, chrome, [0, -3.5, 0.6], { soft: 0.25 });
    b.slab(8.7, 0.3, 9.6, 0.3, tan, [0, -2.62, -0.4], { soft: 0.06 });
    b.poly([[-5.4, -2.7], [4.9, -2.7], [4.1, 1.7], [1.4, 4.2], [0.3, 4.2]], 8, leather('#151417', 1), [0, 0, 0], { soft: 0.12, turn: [0, -HALF, 0] });
    b.slab(9, 6, 0.9, 0.5, chrome, [0, -0.35, 4.7], { soft: 0.25, turn: [-0.18, 0, 0] });
    b.slab(8.3, 2.3, 0.3, 0.3, tan, [0, -2, 5.48], { soft: 0.06, turn: [-0.18, 0, 0] });
    b.lens([0, 0.85, 4.75], [[1.75, 0.5, black], [1.5, 0.3, gloss]], 0.68);
    b.ball(0.42, plastic('#e8344a', 0.25), [2.9, 0.9, 5.15], [1, 1, 0.6]);
    b.pane(1.3, 1.1, [-2.9, 0.95, 5.06]);
    b.slab(6.2, 1.5, 4, 0.4, chrome, [0, 4.1, -0.4], { soft: 0.25, turn: [0.5, 0, 0] });
    b.slab(5.4, 0.3, 3.3, 0.2, tan, [0, 4.9, -0.2], { soft: 0.06, turn: [0.5, 0, 0] });
    return b;
  },
  'cam-mini-instant'() {
    const b = new Body();
    const mint = plastic('#a9e6dc', 0.22);
    b.slab(9.6, 10.6, 4.6, 3.1, mint, [0, 0, 0], { soft: 1.3 });
    b.slab(7.8, 7.8, 0.8, 3, plastic('#f7fffd', 0.2), [-0.1, -0.7, 2.1], { soft: 0.35 });
    b.lens([-0.1, -0.7, 2.4], [[2.9, 0.7, plastic('#8fd6cb', 0.2)], [2.45, 0.8, plastic('#f7fffd', 0.2)], [1.85, 0.5, metal('#b9c4c6', 0.25)]], 0.62);
    b.flash(1.9, 1.5, [2.6, 3.4, 2.3]);
    b.pane(1.1, 1.1, [-2.7, 3.55, 2.32]);
    b.ball(0.55, plastic('#ff7ab0', 0.2), [-3.55, -3.4, 2.1], [1, 1, 0.6]);
    b.paper(4.8, 5, [0, 6.2, -0.4], [0, 0, 0], ['#9be7ff', '#c9a6ff', '#ff8fbe']);
    b.slab(6, 0.5, 1, 0.2, dark, [0, 5.2, -0.4], { soft: 0.1 });
    return b;
  },

  // ── Film cameras ────────────────────────────────────────────────────────
  'cam-party'() {
    const b = new Body();
    b.slab(11.4, 6.2, 2.6, 0.35, dark, [0, 0, 0], { soft: 0.2 });
    b.box(11.5, 5, 2.72, 0.12, plastic('#ffcf3f', 0.5), [0, -0.5, 0]);
    b.print(11.3, 4.8, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, w, h);
      sky.addColorStop(0, '#ff3d8b'); sky.addColorStop(0.55, '#ff8a3d'); sky.addColorStop(1, '#ffd23f');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffe45c';
      const star = (x, y, r) => { ctx.beginPath(); for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, q = i % 2 ? r * 0.72 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.fill(); };
      star(w * 0.16, h * 0.34, h * 0.3); star(w * 0.9, h * 0.8, h * 0.18);
      ctx.fillStyle = '#d1164f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 ${h * 0.3}px Unbounded`; ctx.fillText('27', w * 0.16, h * 0.35);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = `900 ${h * 0.24}px Unbounded`; ctx.fillText('PARTY', w * 0.05, h * 0.82);
    }, [0, -0.5, 1.375]);
    b.slab(3.2, 3.2, 0.5, 0.6, black, [0.5, 0, 1.4], { soft: 0.16 });
    b.eye(0.72, [0.5, 0, 1.76], dark);
    b.pane(1.2, 0.9, [0.5, 2.45, 1.3]);
    b.flash(2.3, 1.5, [4, 1.35, 1.42]);
    b.knob(1.3, 0.55, black, [4.1, 3, -0.3], 'y', 36);
    b.tube(0.5, 0.5, 0.3, plastic('#ff3d8b', 0.3), [-3.9, 3.15, 0], 'y');
    return b;
  },
  'cam-night-compact'() {
    const b = new Body();
    const shell = metal('#b7a78d', 0.36);
    b.slab(11.2, 6.1, 2.9, 1.3, shell, [0, 0, 0], { soft: 0.6 });
    b.slab(10.4, 0.16, 3, 0.05, metal('#7d715e', 0.3), [0, 1.55, 0], { soft: 0.02 });
    b.lens([0, -0.4, 1.45], [[2.05, 0.3, metal('#8f836e', 0.3)], [1.75, 0.45, shell], [1.35, 0.35, black]], 0.7);
    b.flash(2, 0.85, [-3.6, 2.2, 1.47]);
    b.pane(1.3, 0.75, [0, 2.3, 1.47]);
    b.pane(0.55, 0.55, [1.6, 2.3, 1.47], '#3a0f1a');
    b.tube(0.6, 0.62, 0.34, plastic('#f0913a', 0.3), [-3.7, 3.15, 0], 'y');
    b.knob(0.95, 0.4, metal('#9c8f78', 0.3), [3.3, 3.15, 0], 'y', 34);
    b.word('night', 0.66, '#3d3528', [3.4, 0.35, 1.47], { weight: 800, font: 'Unbounded' });
    b.word('35mm AUTOFOCUS', 0.3, '#4f4636', [-3.1, -2.1, 1.47]);
    return b;
  },
  'cam-classic-slr'() {
    const b = reflex({
      w: 13.6, h: 8.2, d: 3.4, shell: silver, skin: leather('#17161a', 1), grip: false, prism: [5, 2.7], lensAt: [0, -0.5],
      rings: [[2.9, 0.6, black], [3.05, 0.9, rubber, 54], [2.8, 0.7, black], [2.9, 0.6, metal('#33343a', 0.3), 54], [2.7, 0.5, black]],
    });
    b.knob(1, 0.7, silver, [-5.1, 4.5, 0], 'y', 36);
    b.tube(0.5, 0.5, 0.6, chrome, [-3.5, 4.4, 0], 'y');
    b.box(3, 0.22, 0.7, 0.1, chrome, [-5.8, 4.95, 0.9], [0, 0.5, 0]);
    b.word('awwcam', 0.58, '#1d1d21', [0, 4.75, 1.72], { weight: 800, font: 'Unbounded', turn: [-0.05, 0, 0] });
    b.tube(0.35, 0.35, 0.3, black, [-4.1, 1.6, 1.85]);
    return b;
  },
  'cam-half-frame'() {
    const b = new Body();
    b.slab(10.4, 6.1, 2.8, 1.2, silver, [0, 0, 0], { soft: 0.45 });
    b.slab(10.45, 3.1, 2.88, 0.3, leather('#5c6b60', 1), [0, -0.35, 0], { soft: 0.08 });
    b.tube(2.35, 2.45, 0.5, chrome, [0, -0.25, 1.6]);
    // The ring of little lenses that once measured the light
    for (let i = 0; i < 26; i++) for (const r of [1.62, 1.98]) {
      const a = (i / 26) * Math.PI * 2 + (r > 1.7 ? 0.12 : 0);
      b.ball(0.18, plastic('#cfe2ea', 0.06), [Math.cos(a) * r, -0.25 + Math.sin(a) * r, 1.84], [1, 1, 0.6]);
    }
    b.lens([0, -0.25, 1.75], [[1.35, 0.55, black]], 0.74);
    b.pane(1, 0.85, [0, 2.3, 1.42]);
    b.knob(0.9, 0.45, silver, [-3.3, 3.15, 0], 'y', 32);
    b.tube(0.42, 0.42, 0.4, chrome, [-1.7, 3.15, 0], 'y');
    b.box(1.5, 0.3, 1.3, 0.08, chrome, [2.9, 3.1, 0]);
    b.word('awwcam', 0.5, '#2c3530', [-3.2, 2.2, 1.43], { weight: 800, font: 'Unbounded' });
    return b;
  },
  'cam-toy'() {
    const b = new Body();
    const teal = plastic('#2fb9a0', 0.38);
    b.slab(12.6, 7.9, 4, 0.8, teal, [0, -0.4, 0], { soft: 0.4 });
    b.slab(12.7, 3.6, 4.1, 0.3, leather('#15514a', 1), [0, -0.9, 0], { soft: 0.08 });
    b.slab(5, 2.1, 3.8, 0.5, teal, [0, 4, 0], { soft: 0.3 });
    b.pane(1.7, 1, [0, 4.1, 1.95]);
    b.slab(4.4, 2.3, 2.8, 0.4, black, [0, 6, -0.2], { soft: 0.25 });
    b.flash(3.3, 1.3, [0, 6.05, 1.24]);
    b.lens([0, -0.9, 2], [[2.9, 0.8, black], [2.6, 1, plastic('#1d8f7c', 0.35), 40], [2.5, 0.8, black]], 0.58);
    b.knob(1.2, 0.8, black, [4.5, 3.9, 0], 'y', 30);
    b.word('TOY', 0.8, '#fff3c2', [-4.4, 2.35, 2.03], { weight: 900, font: 'Unbounded' });
    return b;
  },
  'cam-pocket-110'() {
    const b = new Body();
    b.slab(15, 3.4, 3, 0.45, black, [0, 0, 0], { soft: 0.2 });
    b.slab(14.6, 1.5, 3.12, 0.2, metal('#c9b28b', 0.3), [0, 0.55, 0], { soft: 0.08 });
    b.slab(6, 2.7, 0.5, 0.3, gloss, [3.6, 0, 1.45], { soft: 0.12 });
    b.eye(0.75, [4.6, 0, 1.78], chrome);
    b.pane(1.5, 1, [2, 0, 1.72], '#1a2c3c');
    b.box(1.5, 0.35, 1.4, 0.12, plastic('#e8552e', 0.3), [-4.6, 1.8, 0]);
    b.box(4, 1.7, 2.2, 0.25, plastic('#e9e6df', 0.25), [0.8, 2.5, -0.2]);
    b.slab(3.4, 1.1, 0.16, 0.15, plastic('#dfe9f5', 0.05, { emissive: '#bcd3ee', emissiveIntensity: 0.2 }), [0.8, 2.5, 0.95], { soft: 0.05 });
    b.word('pocket', 0.72, '#4f3d1f', [-4, 0.55, 1.58], { weight: 800, font: 'Unbounded' });
    return b;
  },

  // ── Vintage ─────────────────────────────────────────────────────────────
  'cam-box'() {
    const b = new Body();
    const skin = leather('#1c1815', 1);
    b.box(7.6, 10.2, 12, 0.18, skin, [0, 0, -2]);
    b.box(7.9, 0.5, 12.2, 0.12, metal('#8f7442', 0.4), [0, 5, -2]);
    b.box(7.9, 0.5, 12.2, 0.12, metal('#8f7442', 0.4), [0, -5, -2]);
    b.box(7, 9.2, 0.3, 0.1, metal('#7d653a', 0.42), [0, 0, 4.05]);
    b.box(6.5, 8.7, 0.34, 0.1, skin, [0, 0, 4.09]);
    b.tube(1.75, 1.9, 0.35, metal('#b8975a', 0.3), [0, -0.9, 4.35]);
    b.eye(1.05, [0, -0.9, 4.62], metal('#8f7442', 0.35));
    b.pane(1.1, 1.1, [-2, 3.1, 4.28], '#20303a');
    b.pane(1.1, 1.1, [2, 3.1, 4.28], '#20303a');
    b.print(5.6, 2, (ctx, w, h) => {
      ctx.strokeStyle = '#b8975a'; ctx.lineWidth = h * 0.05;
      for (const s of [0, 0.16, 0.32]) ctx.strokeRect(w * (0.06 + s * 0.3), h * (0.1 + s), w * (0.88 - s * 0.6), h * (0.8 - 2 * s));
    }, [0, -3.4, 4.29]);
    b.box(1.1, 0.24, 7, 0.1, leather('#5a3a20', 1), [0, 5.9, -2]);
    for (const z of [-5.2, 1.2]) b.box(1.3, 0.9, 0.35, 0.08, metal('#b8975a', 0.3), [0, 5.5, z]);
    b.knob(0.9, 0.7, metal('#b8975a', 0.3), [4.1, 1.8, -1], 'x', 26);
    return b;
  },
  'cam-bellows'() {
    const b = new Body();
    const skin = leather('#1b191c', 1);
    b.slab(15, 8.2, 2.4, 1.1, skin, [0, 0, -4], { soft: 0.25 });
    b.slab(15.1, 0.35, 2.5, 0.15, chrome, [0, 4, -4], { soft: 0.1 });
    b.slab(7, 0.5, 8, 0.2, black, [0, -3.5, 0.4], { soft: 0.15 });
    for (const x of [-2.9, 2.9]) b.box(0.25, 0.25, 7.4, 0.08, chrome, [x, -3.1, 0.6]);
    for (let i = 0; i < 9; i++) { const s = 6.9 - i * 0.34; b.box(s, s, 0.44, 0.12, leather('#2a1418', 1), [0, -0.15, -2.6 + i * 0.58]); }
    b.slab(4.9, 5.4, 0.4, 0.7, black, [0, 0, 2.7], { soft: 0.15 });
    b.tube(2.35, 2.35, 0.5, chrome, [0, 0.1, 3.1]);
    b.lens([0, 0.1, 3.3], [[1.95, 0.35, black], [1.35, 0.55, chrome, 40]], 0.72);
    for (const [x, y] of [[-1.7, 1.9], [1.7, 1.9]]) b.tube(0.28, 0.28, 0.4, chrome, [x, y, 3.25]);
    b.slab(2.2, 1.9, 1.1, 0.3, chrome, [0, 4.9, -3.9], { soft: 0.15 });
    b.pane(1.3, 1.1, [0, 4.95, -3.3]);
    b.knob(0.9, 0.6, chrome, [5.6, 4.5, -4], 'y', 30);
    b.knob(0.9, 0.6, chrome, [-5.6, 4.5, -4], 'y', 30);
    return b;
  },
  'cam-press'() {
    const b = new Body();
    const skin = leather('#1a181b', 1);
    b.box(11.5, 11, 4.6, 0.3, skin, [0, 0, -2]);
    b.box(11.7, 0.35, 4.8, 0.1, chrome, [0, 5.4, -2]);
    b.box(8.4, 0.6, 6.6, 0.15, skin, [0, -4.6, 3]);
    for (let i = 0; i < 6; i++) { const s = 7.4 - i * 0.5; b.box(s, s, 0.5, 0.12, leather('#151318', 1), [0, 0, 0.5 + i * 0.66]); }
    b.slab(5.2, 5.2, 0.4, 0.3, metal('#9ea2aa', 0.3), [0, 0, 4.4], { soft: 0.1 });
    b.lens([0, 0, 4.6], [[2, 0.5, black], [1.7, 0.6, chrome, 44]], 0.72);
    b.box(1.6, 1.7, 2, 0.15, black, [0, 6.4, -2]);
    b.pane(1.1, 1.1, [0, 6.4, -0.98]);
    // The flash gun
    b.tube(0.95, 0.95, 11.5, chrome, [-7.6, -0.6, -0.6], 'y');
    b.knob(1.02, 1, black, [-7.6, -5.9, -0.6], 'y', 24);
    b.put(new Body().ball(3.3, metal('#f3f1ea', 0.16)).geometry, metal('#f3f1ea', 0.16), [-7.6, 6.6, 0]).scale.set(1, 1, 0.3);
    b.ring(3.25, 0.16, chrome, [-7.6, 6.6, 0.35]);
    b.tube(3.1, 2.2, 0.5, metal('#ffffff', 0.08), [-7.6, 6.6, 0.75]);
    b.ball(1.05, plastic('#eaf3ff', 0.04, { emissive: '#dbe9ff', emissiveIntensity: 0.55 }), [-7.6, 6.6, 1.6], [0.9, 1.2, 0.9]);
    return b;
  },
  'cam-rangefinder'() {
    const b = new Body();
    b.slab(13.6, 7.4, 3, 1.5, silver, [0, 0, 0], { soft: 0.4 });
    b.slab(13.65, 4, 3.08, 0.3, leather('#151416', 1), [0, -0.5, 0], { soft: 0.06 });
    b.slab(12.9, 1.5, 2.6, 0.9, chrome, [0, 3.3, 0], { soft: 0.3 });
    b.pane(1.5, 0.9, [-4.7, 2.75, 1.52]);
    b.pane(1, 0.6, [-1, 2.75, 1.52], '#3a4654');
    b.pane(0.5, 0.5, [1.2, 2.75, 1.52]);
    b.lens([0.9, -0.5, 1.5], [[2.5, 0.4, chrome], [2.35, 0.7, silver, 56], [1.75, 0.9, chrome], [1.95, 0.5, silver, 50]], 0.66);
    b.knob(0.95, 0.9, silver, [5.1, 4.4, 0], 'y', 38);
    b.knob(0.85, 0.6, silver, [-2.7, 4.3, 0], 'y', 32);
    b.tube(0.45, 0.45, 0.5, chrome, [-4.2, 4.25, 0], 'y');
    b.box(2.6, 0.2, 0.6, 0.09, chrome, [-5.7, 4.25, 0.5], [0, 0.4, 0]);
    b.box(1.8, 0.16, 1.5, 0.05, metal('#9fa2a9', 0.3), [1.1, 4.1, 0]);
    b.tube(0.3, 0.3, 0.3, chrome, [-3, 0.8, 1.62]);
    return b;
  },
  'cam-twin-lens'() {
    const b = new Body();
    const skin = leather('#1b1a1d', 1);
    b.box(7.8, 10.2, 7.6, 0.4, skin, [0, -0.6, -1]);
    for (const y of [-5.55, 4.4]) b.box(8, 0.3, 7.8, 0.1, chrome, [0, y, -1]);
    b.slab(5.4, 9, 0.9, 1.6, metal('#aeb2ba', 0.3), [0, -0.5, 3.1], { soft: 0.25 });
    b.slab(5, 8.6, 0.3, 1.5, black, [0, -0.5, 3.55], { soft: 0.1 });
    b.lens([0, 1.9, 3.6], [[1.75, 0.4, chrome], [1.5, 0.45, black]], 0.78);
    b.lens([0, -2.3, 3.6], [[2.1, 0.5, chrome], [1.8, 0.5, black]], 0.74);
    for (const x of [-2.05, 2.05]) b.knob(0.55, 0.4, chrome, [x, -0.25, 3.8], 'z', 22);
    // The open hood on top
    b.box(6.8, 4, 0.25, 0.08, skin, [0, 6.4, -4.3], [-0.06, 0, 0]);
    b.box(0.25, 3.2, 5.8, 0.08, skin, [-3.5, 6, -1.4], [0, 0, 0.05]);
    b.box(0.25, 3.2, 5.8, 0.08, skin, [3.5, 6, -1.4], [0, 0, -0.05]);
    b.box(6.8, 2.5, 0.25, 0.08, skin, [0, 5.7, 1.5], [0.08, 0, 0]);
    b.box(6.2, 0.15, 5.4, 0.05, plastic('#9fc0cf', 0.06), [0, 4.75, -1.4]);
    b.knob(1.5, 0.9, chrome, [4.3, -1.3, -0.4], 'x', 44);
    b.knob(0.9, 0.7, chrome, [4.2, 2.6, -2], 'x', 30);
    return b;
  },

  // ── Video and phones ────────────────────────────────────────────────────
  'cam-super-8'() {
    const b = new Body();
    b.yaw = -0.95;
    b.slab(13, 7.2, 4.4, 1.2, black, [0, 0, 0], { soft: 0.4, turn: [0, HALF, 0] });
    b.slab(12.6, 2.6, 4.5, 0.4, leather('#7a4b2a', 1), [0, -0.9, 0], { soft: 0.08, turn: [0, HALF, 0] });
    b.slab(12.4, 0.3, 4.55, 0.1, chrome, [0, 1.15, 0], { soft: 0.05, turn: [0, HALF, 0] });
    b.lens([0, 0.5, 6.5], [[2.3, 0.6, chrome], [2, 2, black], [2.15, 1.2, rubber, 46], [1.9, 1.3, metal('#3a3b41', 0.3)], [2.2, 0.7, black]], 0.74);
    b.box(1.7, 1.7, 9.5, 0.3, black, [0, 4.2, -1]);
    b.pane(1.2, 1.2, [0, 4.2, 3.8]);
    b.tube(1.1, 0.9, 1.6, rubber, [0, 4.2, -6.3]);
    b.slab(3, 7, 2.6, 1, leather('#1b1a1d', 1), [0, -6.3, 0.4], { soft: 0.7, turn: [0.12, HALF, 0] });
    b.box(0.9, 1.3, 0.7, 0.2, plastic('#d8342c', 0.3), [0, -4.3, 2.2]);
    b.knob(1.1, 0.4, chrome, [2.3, 0.2, -3.6], 'x', 34);
    b.word('SUPER 8', 1, '#f0d9b0', [2.3, 2.35, 0.6], { weight: 900, font: 'Unbounded', turn: [0, HALF, 0] });
    return b;
  },
  'cam-tape'() {
    const b = new Body();
    b.yaw = -0.92;
    const shell = plastic('#2b2c33', 0.5);
    b.slab(19, 8, 6, 0.9, shell, [0, 0, -1], { soft: 0.4, turn: [0, HALF, 0] });
    b.slab(9.5, 5.6, 0.5, 0.5, plastic('#3a3c45', 0.4), [3.05, 0.1, -4.6], { soft: 0.2, turn: [0, HALF, 0] });
    b.slab(7, 1.7, 0.3, 0.2, plastic('#14151a', 0.1), [3.3, 1, -4.6], { soft: 0.08, turn: [0, HALF, 0] });
    b.lens([0, 0.6, 8.4], [[2.9, 0.8, shell], [2.5, 2, rubber, 50], [2.7, 0.8, shell]], 0.7);
    b.slab(6.6, 5, 1.6, 0.5, shell, [0, 0.6, 12.5], { soft: 0.25 });
    b.slab(5.4, 3.9, 0.3, 0.3, plastic('#08080a', 0.6), [0, 0.6, 13.3], { soft: 0.1 });
    b.eye(1.65, [0, 0.6, 13.6], dark);
    b.box(1.5, 1, 13, 0.4, shell, [0, 6.2, -0.5]);
    for (const z of [5, -6]) b.box(1.5, 2.6, 1.5, 0.3, shell, [0, 5, z]);
    b.tube(0.85, 0.85, 5.6, leather('#101013', 1.4), [-1.8, 5.7, 9.3]);
    b.box(2.2, 2.2, 4.4, 0.4, shell, [3.6, 4.4, 4.2]);
    b.tube(1.2, 1.5, 1.6, rubber, [3.6, 4.4, 1.4]);
    b.ball(0.32, glow('#ff2d3a', 2), [2, 3, 8.7]);
    b.word('awwcam', 1.1, '#dfe1ea', [3.06, 2.15, 3.6], { weight: 800, font: 'Unbounded', turn: [0, HALF, 0] });
    b.word('TAPE  12x', 0.8, '#8f9bff', [3.06, -2.6, 4.3], { weight: 800, turn: [0, HALF, 0] });
    return b;
  },
  'cam-handy'() {
    const b = new Body();
    b.yaw = -0.62;
    const shell = metal('#c3c8d1', 0.3);
    b.slab(11.5, 6.6, 4.4, 2, shell, [-0.6, 0, -0.5], { soft: 0.8, turn: [0, HALF, 0] });
    b.slab(8.2, 1.2, 4.5, 0.5, plastic('#3c4048', 0.4), [-0.6, 2, -1], { soft: 0.2, turn: [0, HALF, 0] });
    b.lens([-0.6, 0.35, 5], [[2.3, 0.5, chrome], [2.05, 1.1, plastic('#33363e', 0.35)], [2.2, 0.4, shell]], 0.72);
    b.slab(2.4, 0.8, 0.3, 0.3, plastic('#1b1d22', 0.2), [-0.6, -2.3, 5.05], { soft: 0.1 });
    // The screen, folded out
    b.slab(7.4, 5.2, 0.7, 0.6, shell, [5.6, 0.4, 1.5], { soft: 0.25, turn: [0, 0.18, 0] });
    b.print(6.1, 4.1, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#7cc8ff'); sky.addColorStop(0.6, '#ffd0e2'); sky.addColorStop(1, '#58a06a');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#3f7d50'; ctx.beginPath(); ctx.ellipse(w * 0.4, h * 1.05, w * 0.7, h * 0.34, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff3048'; ctx.beginPath(); ctx.arc(w * 0.1, h * 0.14, h * 0.05, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `700 ${h * 0.12}px Figtree`; ctx.fillText('REC  0:07:21', w * 0.16, h * 0.185);
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.strokeRect(w * 0.84, h * 0.09, w * 0.09, h * 0.09);
    }, [5.68, 0.4, 1.88], [0, 0.18, 0]);
    b.slab(0.9, 4.6, 0.9, 0.3, plastic('#3c4048', 0.4), [1.85, 0.4, 1], { soft: 0.2 });
    b.box(1.8, 1.5, 3.2, 0.5, plastic('#3c4048', 0.4), [-0.6, 3.7, -4.3], [0.12, 0, 0]);
    return b;
  },
  'cam-flip'() {
    const b = new Body();
    b.yaw = -0.34;
    const pink = metal('#ff7bb0', 0.26);
    b.slab(5.4, 8.6, 0.9, 0.9, pink, [0, -4.5, 0.35], { soft: 0.28, turn: [-0.16, 0, 0] });
    b.slab(5.4, 8.8, 0.8, 0.9, pink, [0, 4.7, -0.1], { soft: 0.26, turn: [0.1, 0, 0] });
    b.tube(0.62, 0.62, 5.2, metal('#e0659a', 0.22), [0, 0, 0.1], 'x');
    b.slab(4.7, 6.9, 0.16, 0.35, gloss, [0, 4.9, 0.36], { soft: 0.05, turn: [0.1, 0, 0] });
    b.print(3.9, 5.4, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, w, h);
      sky.addColorStop(0, '#6f5bff'); sky.addColorStop(0.5, '#ff5fa5'); sky.addColorStop(1, '#ffc46b');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.font = `800 ${h * 0.13}px Unbounded`; ctx.textAlign = 'center'; ctx.fillText('21:05', w / 2, h * 0.34);
      ctx.font = `700 ${h * 0.062}px Figtree`; ctx.fillText('1 new picture', w / 2, h * 0.45);
      ctx.beginPath(); ctx.arc(w / 2, h * 0.7, h * 0.11, 0, 7); ctx.lineWidth = h * 0.02; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.beginPath(); ctx.arc(w / 2, h * 0.7, h * 0.055, 0, 7); ctx.fill();
    }, [0, 4.9, 0.46], [0.1, 0, 0]);
    const key = plastic('#ffd9e8', 0.25, { emissive: '#ff9cc6', emissiveIntensity: 0.25 });
    const onPad = (x, y) => [x, -4.5 + y, 0.84 - y * 0.16];
    b.ring(0.82, 0.16, chrome, onPad(0, 2.5), [-0.16, 0, 0]);
    b.tube(0.5, 0.5, 0.2, key, onPad(0, 2.5), 'z', [HALF - 0.16, 0, 0]);
    for (const x of [-1.75, 1.75]) b.slab(1, 0.55, 0.2, 0.25, key, onPad(x, 2.6), { soft: 0.08, turn: [-0.16, 0, 0] });
    for (let row = 0; row < 4; row++) for (let column = 0; column < 3; column++) b.slab(1.25, 0.66, 0.2, 0.28, key, onPad(-1.5 + column * 1.5, 0.95 - row * 1.02), { soft: 0.08, turn: [-0.16, 0, 0] });
    b.tube(0.2, 0.2, 1.6, metal('#d85a90', 0.3), [2.25, 9.5, -0.4], 'y');
    return b;
  },
  'cam-webcam'() {
    const b = new Body();
    b.ball(4.3, plastic('#e9ecf4', 0.16), [0, 2.4, 0]);
    b.ring(2.85, 0.42, plastic('#4b86e8', 0.16), [0, 2.4, 3.15]);
    b.tube(2.7, 2.7, 1.2, gloss, [0, 2.4, 3.9]);
    b.eye(1.45, [0, 2.4, 4.55], chrome);
    b.ball(0.2, glow('#54ff8a', 2), [1.55, 3.95, 4.5]);
    b.tube(0.8, 1.1, 2, plastic('#c9cedb', 0.25), [0, -2.6, 0], 'y');
    for (const a of [0.5, 2.6, 4.7]) {
      const leg = b.box(1.5, 0.8, 5, 0.4, plastic('#4b86e8', 0.2), [Math.sin(a) * 2.1, -3.9, Math.cos(a) * 2.1], [0.2, a, 0]);
      leg.rotation.order = 'YXZ';
    }
    for (let i = 0; i < 26; i++) b.ball(0.28, plastic('#3a3d46', 0.5), [3 + i * 0.16, -4 + Math.sin(i * 0.33) * 0.7, -3 + Math.cos(i * 0.3)]);
    return b;
  },
  'cam-big-screen'() {
    const b = new Body();
    b.yaw = -0.98;
    const shell = plastic('#35445c', 0.42);
    b.slab(15, 9, 6.4, 0.8, shell, [0, -1, -1], { soft: 0.3, turn: [0, HALF, 0] });
    // Two film magazines
    for (const z of [3.4, -5.2]) {
      b.tube(4.7, 4.7, 3.6, shell, [0, 7.4, z], 'x');
      b.ring(4.35, 0.2, metal('#8fa6c8', 0.3), [1.82, 7.4, z], [0, HALF, 0]);
      b.knob(1.1, 0.5, chrome, [2, 7.4, z], 'x', 28);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.tube(0.72, 0.72, 0.12, plastic('#1d2735', 0.4), [1.86, 7.4 + Math.sin(a) * 2.7, z + Math.cos(a) * 2.7], 'x'); }
    }
    b.lens([0, -0.8, 6.5], [[3, 0.8, chrome], [2.7, 2, black], [2.95, 1.1, rubber, 60], [2.8, 0.9, black]], 0.78);
    b.slab(9.4, 7.6, 1, 0.3, black, [0, -0.8, 12], { soft: 0.15 });
    b.slab(8.2, 6.2, 0.9, 0.2, plastic('#060608', 0.7), [0, -0.8, 12.25], { soft: 0.06 });
    b.eye(2.3, [0, -0.8, 12.9], dark);
    b.slab(9.6, 0.2, 3.6, 0.1, black, [0, 3.7, 13.6], { soft: 0.06, turn: [-0.35, 0, 0] });
    b.box(3, 2.4, 6.4, 0.3, black, [4.5, 1.6, -3.4]);
    b.tube(1, 1.4, 1.6, rubber, [4.5, 1.6, -7.2]);
    b.box(7.6, 1, 11, 0.3, metal('#8b93a1', 0.35), [0, -6, -1]);
    b.word('70 mm', 1.6, '#f3d28a', [3.25, -2.6, 2.3], { weight: 900, font: 'Unbounded', turn: [0, HALF, 0] });
    return b;
  },
};

/** Side view of an instant camera with a sloping front, seen from its right. */
function wedge() {
  const b = new Body();
  const shape = b.poly([[-4, -2.2], [4, -2.2], [3.2, 4.3], [-1.4, 4.3], [-4, 0.4]], 1, dark).geometry.parameters.shapes;
  return shape;
}
