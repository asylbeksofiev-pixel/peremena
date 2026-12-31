// Частицы и обломки. Это картинка: на правила игры не влияет, у каждого считается своя.
import { THREE, U } from './engine.js';
import { flat, white } from './kit.js';
import { LAYER } from '../sim/phys.js';
const N = 700, V = new THREE.Vector3(), C = new THREE.Color(), rnd = Math.random;

export class Fx {
  constructor(scene, ph, eng) {
    Object.assign(this, { scene, ph, eng, i: 0, live: [], tail: [] });
    const g = (this.g = new THREE.BufferGeometry()), a = (n) => new THREE.BufferAttribute(new Float32Array(N * n), n).setUsage(THREE.DynamicDrawUsage);
    this.p = a(3); this.c = a(4); this.s = a(3); g.setAttribute('position', this.p); g.setAttribute('col', this.c); g.setAttribute('sz', this.s);
    this.v = new Float32Array(N * 3); this.o = Array.from({ length: N }, () => ({ t: 1, life: 0 }));
    const m = Fx.m ??= new THREE.ShaderMaterial({ userData: { keep: true }, transparent: true, depthWrite: false, uniforms: { uH: { value: innerHeight } },
      vertexShader: 'attribute vec4 col; attribute vec3 sz; varying vec4 vC; varying vec2 vK; uniform float uH; void main(){ vC = col; vK = sz.yz; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(sz.x * uH * projectionMatrix[1][1] * 0.5 / max(0.1, -p.z), 220.0); }',
      fragmentShader: `varying vec4 vC; varying vec2 vK; void main(){ vec2 q = gl_PointCoord - 0.5; float c = cos(vK.y), s = sin(vK.y); q = mat2(c, -s, s, c) * q; float a;
        if (vK.x < 0.5) a = pow(max(0.0, 1.0 - length(q) * 2.0), 1.4); // дым, пыль
        else if (vK.x < 1.5) a = smoothstep(0.5, 0.36, length(q)); // капля, искра
        else { q.y *= 1.0 + 1.5 * abs(sin(vK.y * 2.3)); a = step(max(abs(q.x), abs(q.y)), 0.34); } // бумажка
        if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb, vC.a * a); }` });
    this.m = m; this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts);
    for (const inst of [0, 1]) { const g = white(new THREE.BoxGeometry()), d = inst ? new THREE.InstancedMesh(g, flat('#fff'), 1) : new THREE.Mesh(g, flat('#fff')); d.position.y = -9; d.scale.setScalar(0.01); d.castShadow = d.userData.live = true; d.frustumCulled = false; scene.add(d); } // шейдеры тени собираются с первых кадров, а не при первом обломке
  }
  /** n частиц из точки. kind: 0 дым, 1 капля/искра, 2 бумажка */
  burst(x, y, z, o = {}) {
    const { n = 10, c = '#d8cbb6', sp = 2, up = 1.5, size = 0.3, life = 0.7, g = 0, drag = 2, kind = 0, a = 0.6, grow = 1, r = 0.1, dir, glow = 1 } = o, cs = [].concat(c);
    for (let k = 0; k < n; k++) {
      const i = this.i = (this.i + 1) % N, t = rnd() * 6.283, q = sp * (0.35 + rnd() * 0.75), e = this.o[i];
      this.p.setXYZ(i, x + (rnd() - 0.5) * r * 2, y + (rnd() - 0.5) * r, z + (rnd() - 0.5) * r * 2);
      this.v[i * 3] = Math.cos(t) * q + (dir?.[0] ?? 0) * (0.6 + rnd() * 0.6); this.v[i * 3 + 1] = up * (0.3 + rnd()) + (dir?.[1] ?? 0); this.v[i * 3 + 2] = Math.sin(t) * q + (dir?.[2] ?? 0) * (0.6 + rnd() * 0.6);
      C.set(cs[(rnd() * cs.length) | 0]).multiplyScalar(glow); this.c.setXYZW(i, C.r, C.g, C.b, a); this.s.setXYZ(i, size * (0.6 + rnd() * 0.8), kind, rnd() * 6.28);
      Object.assign(e, { t: 0, life: life * (0.6 + rnd() * 0.8), g, drag, a, s0: this.s.getX(i), grow, spin: (rnd() - 0.5) * 12 });
    }
  }
  dust(x, y, z, n = 6, c = '#cdbfa9') { this.burst(x, y + 0.08, z, { n, c, sp: 1.3, up: 0.7, size: 0.42, life: 0.55, a: 0.32, grow: 2.2, drag: 3.5, r: 0.2 }); }
  sparks(x, y, z, n = 12, c = '#ffd27a') { this.burst(x, y, z, { n, c, sp: 6, up: 3.5, size: 0.075, life: 0.45, g: 16, kind: 1, a: 1, drag: 0.6, glow: 3.5, grow: 0.3 }); }
  confetti(x, y, z, n = 60, cols = ['#f2b01e', '#e5484d', '#2f7de1', '#3fa34d', '#f4f1e6']) { this.burst(x, y, z, { n, c: cols, sp: 4.5, up: 9, size: 0.19, life: 2.8, g: 7, drag: 1.4, kind: 2, a: 1, r: 0.5, grow: 1 }); }
  /** материалы будущих обломков собираются вместе со сценой: иначе первый обломок даёт рывок */
  warm(geo, ...mats) { for (const m of mats) { const q = new THREE.Mesh(white(geo), m); q.visible = false; this.scene.add(q); } }
  /** настоящий обломок: своё тело в местном мире. desc: форма коллайдера, geo: такая же картинка */
  piece(geo, mat, desc, pos, o = {}) {
    if (this.live.length > 110) this.kill(this.live.shift());
    const b = this.ph.body(pos.x, pos.y, pos.z, { q: o.q, lin: 0.1, ang: 0.4 }); this.ph.add(desc, 0, 0, 0, { body: b, layer: LAYER.debris, mass: o.mass ?? 2, f: o.f ?? 0.7, e: o.e ?? 0.25 });
    const v = o.v ?? [0, 0, 0], w = o.w ?? 6; b.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); b.setAngvel({ x: (rnd() - 0.5) * w, y: (rnd() - 0.5) * w, z: (rnd() - 0.5) * w }, true);
    const m = new THREE.Mesh(white(geo), mat); m.castShadow = m.receiveShadow = true; if (o.s) m.scale.setScalar(o.s); this.scene.add(m); const e = { b, m, t: 0, life: o.life ?? 7, own: o.own, s: o.s ?? 1, sink: o.sink }; this.live.push(e); return e;
  }
  chunk(mat, x, y, z, w, h, d, o = {}) { const g = new THREE.BoxGeometry(w, h, d); return this.piece(g, mat, this.ph.R.ColliderDesc.cuboid(w / 2, h / 2, d / 2), { x, y, z }, { own: true, ...o }); }
  kill(e) { this.scene.remove(e.m); if (e.own) e.m.geometry.dispose(); this.ph.w.removeRigidBody(e.b); }
  update(dt) {
    const { p, c, s, v, o } = this; this.m.uniforms.uH.value = this.eng.r.domElement.height;
    for (let i = 0; i < N; i++) { const e = o[i]; if (e.t >= e.life) { if (e.life) { c.setW(i, 0); e.life = 0; s.setX(i, 0); } continue; } e.t += dt; const u = e.t / e.life, k = Math.exp(-e.drag * dt); v[i * 3] *= k; v[i * 3 + 2] *= k; v[i * 3 + 1] = v[i * 3 + 1] * (e.g ? 1 - 0.3 * dt * e.drag : k) - e.g * dt; p.setXYZ(i, p.getX(i) + v[i * 3] * dt, Math.max(e.g ? this.floor ?? 0.02 : -9, p.getY(i) + v[i * 3 + 1] * dt), p.getZ(i) + v[i * 3 + 2] * dt); s.setX(i, e.s0 * (1 + (e.grow - 1) * u)); s.setZ(i, s.getZ(i) + e.spin * dt * (e.g ? 1 : 0.1)); c.setW(i, e.a * (u < 0.7 ? 1 : (1 - u) / 0.3)); }
    p.needsUpdate = c.needsUpdate = s.needsUpdate = true;
    this.live = this.live.filter((e) => { e.t += dt; const t = e.b.translation(), q = e.b.rotation(); e.m.position.set(t.x, t.y, t.z); e.m.quaternion.set(q.x, q.y, q.z, q.w); const left = e.life - e.t; if (left < 0.5) e.m.scale.setScalar(Math.max(0.001, left * 2) * e.s); if (left <= 0 || t.y < -14) { this.kill(e); return false; } return true; });
  }
  dispose() { this.live.forEach((e) => this.kill(e)); this.g.dispose(); }
}
/** полоса на полу: следы шин, коньков. Кольцевой буфер четырёхугольников */
export class Marks {
  constructor(scene, material, n = 900, y = 0.012) { this.n = n; this.i = 0; this.y = y; this.p = new Float32Array(n * 18); this.g = new THREE.BufferGeometry(); this.at = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('position', this.at); const nr = new Float32Array(n * 18); for (let i = 1; i < nr.length; i += 3) nr[i] = 1; this.g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); this.m = new THREE.Mesh(this.g, material); this.m.frustumCulled = false; this.m.receiveShadow = true; this.m.renderOrder = 1; scene.add(this.m); this.last = new Map(); }
  add(key, x, z, w, y = this.y) { const a = this.last.get(key); if (a && Math.hypot(a[0] - x, a[1] - z) < 0.12) return; if (a && Math.hypot(a[0] - x, a[1] - z) < 1.4) { const dx = x - a[0], dz = z - a[1], l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w, px = a[2] ?? nx, pz = a[3] ?? nz, o = this.i * 18, e = a[4]; this.p.set([a[0] - px, e, a[1] - pz, x + nx, y, z + nz, x - nx, y, z - nz, a[0] - px, e, a[1] - pz, a[0] + px, e, a[1] + pz, x + nx, y, z + nz], o); this.at.addUpdateRange(o, 18); this.at.needsUpdate = true; this.i = (this.i + 1) % this.n; this.last.set(key, [x, z, nx, nz, y]); } else this.last.set(key, [x, z, undefined, undefined, y]); }
  cut(key) { this.last.delete(key); }
}
