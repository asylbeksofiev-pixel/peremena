// Байки: ночной скейт-парк за школой. За каждым байком тянется светящаяся стенка.
import { THREE, patch } from './engine.js';
import { Batch, M4, box, canvasTex, cyl, flat, glow, ground, mat, mesh, trees, white } from './kit.js';
import { blocks, chaser, decal, fence, lie, textTex, wedge } from './common.js';
import { Avatar } from './avatar.js';
import { arc } from './school.js';
import { BLOCKS, D, HILL, RAMPS, STEP, TAIL, TALL, W } from '../modes/moto.sim.js';
import { clamp, wrap } from '../sim/phys.js';
const POSE = { x: 0, y: 0.87, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, f: 1 };
class Bike {
  constructor(p, col, fx) {
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.fx = fx; this.col = col; const b = new Batch(), body = flat(col, {}), dark = flat('#1b1e24'), neon = flat(col, { emissive: col, emissiveIntensity: 3.4 }), lamp = flat('#fff', { emissive: '#f4faff', emissiveIntensity: 4 });
    for (const z of [-0.66, 0.68]) { b.add(dark, new THREE.TorusGeometry(0.27, 0.11, 12, 28).rotateY(Math.PI / 2), M4(0, 0.38, z)); b.add(neon, new THREE.TorusGeometry(0.2, 0.028, 8, 28).rotateY(Math.PI / 2), M4(0.08, 0.38, z)); b.add(neon, new THREE.TorusGeometry(0.2, 0.028, 8, 28).rotateY(Math.PI / 2), M4(-0.08, 0.38, z)); b.add(dark, cyl(0.12, 0.12, 0.2, 16).rotateZ(Math.PI / 2), M4(0, 0.38, z)); }
    b.box(body, 0, 0.62, 0.32, 0.3, 0.3, 0.72, { r: 0.1, rx: 0.32 }); b.box(body, 0, 0.72, -0.62, 0.3, 0.14, 0.66, { r: 0.06, rx: 0.16 }); b.box(dark, 0, 0.42, 0, 0.34, 0.34, 0.66, { r: 0.08 }); b.box(dark, 0, 0.75, -0.2, 0.3, 0.1, 0.62, { r: 0.04 }); b.box(neon, 0, 0.56, -0.02, 0.355, 0.035, 0.92); b.box(lamp, 0, 0.7, 0.75, 0.2, 0.08, 0.05, { rx: -0.3 }); b.box(neon, 0, 0.78, -0.95, 0.24, 0.05, 0.04); for (const s of [-1, 1]) { b.add(dark, cyl(0.035, 0.035, 0.56, 8), M4(s * 0.14, 0.62, 0.62, 0, 1, -0.32)); b.add(dark, cyl(0.024, 0.024, 0.3, 8).rotateZ(Math.PI / 2), M4(s * 0.24, 0.95, 0.42)); b.add(neon, cyl(0.05, 0.03, 0.32, 10).rotateX(Math.PI / 2), M4(s * 0.17, 0.4, -0.7)); }
    b.build(this.root); this.av = new Avatar(p.look, p.c); this.av.mode = 'sit'; this.av.ring.visible = this.av.shadow.visible = false; this.av.root.scale.setScalar(0.82); this.root.add(this.av.root); this.label = this.av.label; this.label.position.y = 2; this.root.add(this.label);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.3).rotateX(-Math.PI / 2), this.av.shadow.material); this.shadow.position.y = 0.03; this.shadow.renderOrder = 1; this.root.add(this.shadow); this.x = this.z = this.lean = 0;
  }
  dress(l) { this.av.dress(l); }
  update(dt, s) {
    const e = Math.min(1, dt * 10), v = Math.hypot(s.vx, s.vz), tn = clamp(wrap(s.yaw - (this.py ?? s.yaw)) / Math.max(dt, 1e-3), -3, 3); this.py = s.yaw; const air = !(s.f & 1), [tx, tz] = air ? [clamp(-s.vy * 0.05, -0.4, 0.4), 0] : lie(this.fx.ph, s, 0.7, 0.3, 0.39);
    this.x += (tx - this.x) * e; this.z += (tz - this.z) * e; this.lean += (tn * Math.min(1, v / 9) * 0.2 - this.lean) * e; this.root.position.set(s.x, s.y - 0.39, s.z); this.root.rotation.set(this.x, s.yaw, this.z - this.lean); this.shadow.visible = !air;
    this.av.update(dt, POSE); this.av.root.position.set(0, 0.1, -0.2); this.av.root.rotation.y = 0; this.av.shadow.visible = this.av.ring.visible = false; if (s.f & 4) this.fx.sparks(s.x - Math.sin(s.yaw) * 1.1, s.y, s.z - Math.cos(s.yaw) * 1.1, 2, this.col);
  }
  dispose() { this.root.removeFromParent(); this.av.dispose(); }
}
/** стенка света за байком: лента из четырёхугольников, старые затираются новыми */
class Trail {
  constructor(scene, col, tex) { this.n = 0; this.p = new Float32Array(TAIL * 18); this.uv = new Float32Array(TAIL * 12); for (let i = 0; i < TAIL; i++) this.uv.set([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], i * 12); const g = (this.g = new THREE.BufferGeometry()); this.at = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.at); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2)); this.m = new THREE.Mesh(g, glow(col, 2.6, { map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); this.m.frustumCulled = false; this.m.renderOrder = 2; scene.add(this.m); }
  quad(i, a, b) { const o = i * 18; this.p.set([a[0], a[1], a[2], b[0], b[1], b[2], b[0], b[1] + TALL, b[2], a[0], a[1], a[2], b[0], b[1] + TALL, b[2], a[0], a[1] + TALL, a[2]], o); this.at.addUpdateRange(o, 18); this.at.needsUpdate = true; }
  add(x, y, z) { const q = [x, y, z], l = this.last; this.last = q; if (l && Math.hypot(l[0] - x, l[2] - z) < STEP * 4) this.quad(this.n % TAIL, l, q); this.n++; }
  /** последний кусок тянется прямо к колесу */
  tip(s) { if (this.last && s) this.quad(this.n % TAIL, this.last, [s.x - Math.sin(s.yaw) * 0.72, s.y - 0.4, s.z - Math.cos(s.yaw) * 0.72]); }
}
export default {
  mood: { neon: true, sun: [-0.4, 0.7, 0.5], sunCol: '#aabfff', sunI: 1.5, glow: 0.4, env: 0.26, hemi: ['#5b6fae', '#2a2f45', 0.9], fog: '#1d2745', fogR: [34, 150], fogY: 0.05, span: 24, at: [0, 0, 0], skyTint: '#34487f', skyGain: 0.3, exp: 1.12, tint: [0.97, 1, 1.06], vig: 0.4 },
  build(c) {
    const { scene, fx } = c, b = new Batch(), conc = mat('concrete', { size: 3 }), X = W / 2, Z = D / 2; ground(scene, mat('asphalt', { gain: 1.3 }), 190, 170, -0.03); ground(scene, mat('concrete', { size: 3.4, color: '#8f97aa' }), W, D, 0); arc(scene, { z: -Z - 44, night: true });
    decal(scene, canvasTex(1428, 1054, (g, w, h) => { const k = w / W; g.strokeStyle = 'rgba(150,175,235,.35)'; g.lineWidth = 2; for (let x = 0; x <= W; x += 3) { g.beginPath(); g.moveTo(x * k, 0); g.lineTo(x * k, h); g.stroke(); } for (let y = 0; y <= D; y += 3) { g.beginPath(); g.moveTo(0, y * k); g.lineTo(w, y * k); g.stroke(); } g.lineWidth = 9; g.strokeStyle = '#f6a63c'; g.beginPath(); g.arc(w / 2, h / 2, 300, 0, 7); g.stroke(); g.strokeStyle = '#4fc3ff'; g.beginPath(); g.arc(w / 2, h / 2, 330, 0, 7); g.stroke(); g.font = '800 120px "Fira Sans Extra Condensed"'; g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.5)'; for (const [x, y, t, a] of [[190, 800, 'РОЛЛЕРЫ', -0.3], [1110, 190, 'СКЕЙТ', -0.3], [220, 150, 'BMX', 0.2]]) { g.save(); g.translate(x, y); g.rotate(a); g.fillText(t, 0, 0); g.restore(); } }), W, D, 0, 0, { a: 0.7 });
    // горки, холм и ящики с яркими кромками
    const edge = ['#4fc3ff', '#f6a63c', '#ff5fa8', '#7be07b'], lit = (c1) => flat(c1, { emissive: c1, emissiveIntensity: 2 });
    RAMPS.forEach(([x, z, w, h, d, ry], i) => { const m = M4(x, 0, z, ry), l = Math.hypot(d, h), a = -Math.atan2(h, d); b.add(conc, wedge(w, h, d), m, { c: '#b9c1d2' }); for (const s of [-1, 1]) b.add(lit(edge[i % 4]), box(0.09, 0.05, l), m.clone().multiply(M4(s * (w / 2 - 0.05), h / 2 + 0.03, 0, 0, 1, a))); b.add(lit(edge[i % 4]), box(w, 0.06, 0.1), m.clone().multiply(M4(0, h + 0.02, d / 2 - 0.05))); for (let k = 0; k < 3; k++) b.add(flat('#e9edf6'), box(w * 0.3, 0.02, 0.22), m.clone().multiply(M4(0, h * (0.3 + k * 0.2) + 0.02, d * (-0.2 + k * 0.2), 0, 1, a))); });
    BLOCKS.forEach(([x, z, w, h, d], i) => { b.box(conc, x, h / 2, z, w, h, d, { c: '#aab3c6' }); for (const s of [-1, 1]) { b.box(lit(edge[(i + 1) % 4]), x + s * (w / 2 - 0.05), h + 0.02, z, 0.1, 0.06, d); } });
    { const [x, z, w, d, tw, td, h] = HILL, v = (a, k) => [x + (a[0] * (k ? tw : w)) / 2, k ? h : 0, z + (a[1] * (k ? td : d)) / 2], Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = []; const tri = (...q) => { for (const p of q) P.push(...p); }; Q.forEach((a, i) => { const e = Q[(i + 1) % 4]; tri(v(a), v(a, 1), v(e, 1)); tri(v(a), v(e, 1), v(e)); }); tri(v(Q[0], 1), v(Q[2], 1), v(Q[1], 1)); tri(v(Q[0], 1), v(Q[3], 1), v(Q[2], 1)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); g.computeVertexNormals(); b.add(conc, g, null, { c: '#b9c1d2' }); for (const s of [-1, 1]) { b.box(lit('#4fc3ff'), x, h + 0.02, z + (s * td) / 2, tw, 0.06, 0.1); b.box(lit('#f6a63c'), x + (s * tw) / 2, h + 0.02, z, 0.1, 0.06, td); } }
    // борта с огнями, прожекторы, забор и дома вокруг
    for (const s of [-1, 1]) { b.box(conc, s * (X + 0.5), 0.6, 0, 1, 1.25, D + 2, { c: '#8791a8' }); b.box(conc, 0, 0.6, s * (Z + 0.5), W, 1.25, 1, { c: '#8791a8' }); b.box(lit('#4fc3ff'), s * (X + 0.02), 1.05, 0, 0.06, 0.1, D); b.box(lit('#ff5fa8'), 0, 1.05, s * (Z + 0.02), W, 0.1, 0.06); }
    const pole = flat('#39414f'), beam = []; for (const [x, z] of [[-X - 3, -Z - 3], [X + 3, -Z - 3], [-X - 3, Z + 3], [X + 3, Z + 3]]) { b.add(pole, cyl(0.14, 0.2, 13, 12), M4(x, 6.5, z)); const ry = Math.atan2(-x, -z), m = M4(x, 13, z, ry); b.add(pole, box(3.4, 1.7, 0.3), m.clone().multiply(M4(0, 0, 0, 0, 1, 0.5))); for (let i = 0; i < 6; i++) beam.push(m.clone().multiply(M4(-1.1 + (i % 3) * 1.1, 0.4 - ((i / 3) | 0) * 0.8, 0.22, 0, 1, 0.5))); }
    const lm = glow('#eaf2ff', 0.9), lg = white(new THREE.PlaneGeometry(0.9, 0.65)), li = new THREE.InstancedMesh(lg, lm, beam.length); beam.forEach((m, i) => li.setMatrixAt(i, m)); scene.add(li); fence(b, -X - 6, -Z - 6, X + 6, -Z - 6); fence(b, -X - 6, Z + 6, X + 6, Z + 6); fence(b, -X - 6, Z + 6, -X - 6, -Z - 6); fence(b, X + 6, -Z - 6, X + 6, Z + 6); b.build(scene);
    for (const [x, ry] of [[-X * 0.5, 0], [X * 0.5, 0]]) mesh(scene, new THREE.PlaneGeometry(13, 1), patch(new THREE.MeshBasicMaterial({ map: textTex('НЕ ВРЕЖЬСЯ В СЛЕД', { font: 'Fira Sans Extra Condensed', bg: '#141c33', c: '#7fe0ff', w: 1024, h: 80, size: 70 }), color: new THREE.Color(1.6, 1.6, 1.6) })), x, 2.2, -Z - 0.9, { cast: false, ry });
    blocks(scene, [[-X - 34, 0, 60, 9, Math.PI / 2, '#5d6684'], [X + 34, 0, 60, 9, -Math.PI / 2, '#66607c'], [-26, Z + 40, 44, 9, Math.PI, '#5d6684'], [28, Z + 42, 44, 5, Math.PI, '#6a6f86']]); trees(scene, [[-X - 11, -18, 1.2], [-X - 12, 6, 1.1], [X + 11, -10, 1.2], [X + 12, 14, 1.1], [-14, Z + 12, 1.1], [16, Z + 13, 1.2]]);
    const tex = canvasTex(8, 128, (g) => { const a = g.createLinearGradient(0, 0, 0, 128); a.addColorStop(0, '#fff'); a.addColorStop(0.1, '#fff'); a.addColorStop(0.16, 'rgba(255,255,255,.34)'); a.addColorStop(0.9, 'rgba(255,255,255,.22)'); a.addColorStop(1, 'rgba(255,255,255,.7)'); g.clearRect(0, 0, 8, 128); g.fillStyle = a; g.fillRect(0, 0, 8, 128); }, { keep: true }), trails = new Map(), get = (id) => { if (!trails.has(id)) trails.set(id, new Trail(scene, c.color(id), tex)); return trails.get(id); }, add = ([id, x, y, z]) => get(id).add(x, y, z);
    c.s.phase.ids.forEach(get); for (const q of c.s.g.ink ?? []) add(q);
    const view = chaser(c, { d: 6, h: 1.1, pitch: 0.32, ahead: 3, k: 6, fov: 64, sp: 0.06, fk: 0.4 });
    return {
      dust: '#9fb0d8', actor: (p, col) => new Bike(p, col, fx), camera: view,
      update() { const me = c.s.players && [...c.actors].find(([id]) => c.mine(id))?.[1]; c.motor(c.s.phase.phase === 'play' && me?.st && me.root.visible ? clamp(Math.hypot(me.st.vx, me.st.vz) / 21, 0, 1) : null); for (const [id, a] of c.actors) if (a.st && a.root.visible) get(id).tip(a.st); },
      ev(m) { if (m.k === 'ink') m.p.forEach(add); if (m.k === 'nitro') { c.play('nitro'); if (c.mine(m.id)) c.eng.shake(0.3); } },
      out(m, a) { get(m.id).m.visible = false; if (!a) return true; const y = a.st?.y ?? 0.5; a.root.visible = false; c.play('shatter'); c.eng.shake(c.mine(m.id) ? 0.9 : 0.3); fx.burst(m.x, y + 0.4, m.z, { n: 70, c: [a.col, a.col, '#ffffff'], sp: 7, up: 6, size: 0.2, life: 0.9, g: 12, kind: 2, a: 1, glow: 2.4 }); fx.sparks(m.x, y + 0.4, m.z, 30, a.col); const R = () => (Math.random() - 0.5) * 9; for (let i = 0; i < 6; i++) fx.chunk(i % 2 ? flat('#1b1e24') : flat(a.col), m.x, y + 0.5, m.z, 0.3 + Math.random() * 0.3, 0.2, 0.4 + Math.random() * 0.4, { v: [R(), 4 + Math.random() * 5, R()], mass: 2 }); return true; },
    };
  },
};
