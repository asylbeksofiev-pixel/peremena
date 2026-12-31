// Блочный персонаж: тело, волосы прядями, лицо (рисованное или фото), походка от физики, ragdoll.
import { THREE, patch } from './engine.js';
import { Batch, box, canvasTex, flat, mat, meters, white, M4 } from './kit.js';
import { LAYER, clamp, rng, wrap } from '../sim/phys.js';
export const COLORS = ['#e5484d', '#2f7de1', '#f2b01e', '#3fa34d', '#9b5de5', '#f07f2f', '#1fa7a0', '#e568a8'];
export const S = 0.33; // модель высотой 5,34 единицы -> 1,76 м
const V = (x, y, z) => new THREE.Vector3(x, y, z), shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
const keep = (m) => { m.userData.keep = true; return m; };

const strands = canvasTex(128, 128, (g) => { const r = rng(4); g.fillStyle = '#777'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 130; i++) { const x = r() * 128, v = 40 + r() * 215; g.strokeStyle = `rgba(${v},${v},${v},.75)`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + r() * 6 - 3, 42, x + r() * 6 - 3, 85, x, 128); g.stroke(); } }, { linear: true, keep: true, repeat: true });
/** прядь волос: трубка переменной толщины */
function lock(pts, rad, flat = 0.55, seg = 9, rs = 6) {
  const c = new THREE.CatmullRomCurve3(pts), pos = [], idx = [], uv = [], p = V(), t = V(), out = V(), side = V(), nor = V();
  for (let i = 0; i <= seg; i++) { const u = i / seg; c.getPoint(u, p); c.getTangent(u, t); out.set(p.x, 0.15, p.z).normalize(); side.crossVectors(t, out).normalize(); nor.crossVectors(side, t).normalize(); const R = rad(u); for (let k = 0; k < rs; k++) { const a = (k / rs) * Math.PI * 2, q = p.clone().addScaledVector(side, Math.cos(a) * R).addScaledVector(nor, Math.sin(a) * R * flat); pos.push(q.x, q.y, q.z); uv.push(k / rs, u); } }
  for (let i = 0; i < seg; i++) for (let k = 0; k < rs; k++) { const a = i * rs + k, b = i * rs + ((k + 1) % rs); idx.push(a, b, a + rs, b, b + rs, a + rs); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** тело вращения с «квадратным» сечением: голова */
function loft(secs, sq) {
  const N = 32, H = 26, pos = [], uv = [], idx = [], n = secs.length - 1;
  const at = (u, k) => { const t = u * n, i = Math.min(n - 1, Math.floor(t)), f = t - i, g = (j) => secs[clamp(j, 0, n)][k], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
  for (let i = 0; i <= H; i++) for (let k = 0; k <= N; k++) { const u = i / H, y = at(u, 0), w = Math.max(0.001, at(u, 1)), d = Math.max(0.001, at(u, 2)), a = (k / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = Math.pow(Math.pow(Math.abs(c), sq) + Math.pow(Math.abs(s), sq), -1 / sq); pos.push(c * q * w, y, s * q * d); uv.push(k / N, u); }
  for (let i = 0; i < H; i++) for (let k = 0; k < N; k++) { const a = i * (N + 1) + k, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const r = g.attributes.normal; for (let i = 0; i <= H; i++) { const a = i * (N + 1), b = a + N, v = V(r.getX(a) + r.getX(b), r.getY(a) + r.getY(b), r.getZ(a) + r.getZ(b)).normalize(); r.setXYZ(a, v.x, v.y, v.z); r.setXYZ(b, v.x, v.y, v.z); } return g;
}
const HEAD = loft([[0.63, 0.02, 0.02], [0.625, 0.4, 0.36], [0.56, 0.6, 0.55], [0.44, 0.665, 0.62], [0.1, 0.675, 0.63], [-0.3, 0.67, 0.625], [-0.48, 0.64, 0.6], [-0.585, 0.54, 0.5], [-0.62, 0.34, 0.32], [-0.625, 0.02, 0.02]], 4.6); HEAD.userData.keep = true;
const FACE = HEAD.clone(); { const p = FACE.attributes.position, u = FACE.attributes.uv; for (let i = 0; i < p.count; i++) { const f = p.getZ(i) > 0.1; u.setXY(i, f ? p.getX(i) / 1.44 + 0.5 : -9, f ? p.getY(i) / 1.24 + 0.47 : -9); } FACE.scale(1.004, 1.004, 1.004); FACE.userData.keep = true; }

const lensG = THREE.mergeGeometries([-1, 1].map((s) => new THREE.PlaneGeometry(0.44, 0.3).translate(s * 0.272, 0.03, 0.722))); lensG.userData.keep = true;
const hairs = new Map();
function hairGeo(kind) { // центр головы в начале координат
  if (hairs.has(kind)) return hairs.get(kind);
  const r = rng(kind.length * 97 + 5), L = [], add = (g, m) => { if (m) g.applyMatrix4(m); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); L.push(g.index ? g.toNonIndexed() : g); };
  const wavy = kind === 'wavy', long = kind === 'long' || kind === 'pony', D = Math.PI / 180;
  if (kind === 'short') { add(box(1.42, 0.62, 1.38, 0.28), M4(0, 0.43, -0.03)); add(box(1.42, 0.7, 0.8, 0.24), M4(0, 0.2, -0.31)); }
  else {
    add(new THREE.SphereGeometry(0.79, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), new THREE.Matrix4().compose(V(0, 0.14, -0.06), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, 0)), V(1, 0.92, 1)));
    add(box(1.42, kind === 'long' ? 1.9 : 0.95, kind === 'long' ? 0.78 : 0.62, 0.15), M4(0, kind === 'long' ? -0.42 : 0.06, kind === 'long' ? -0.52 : -0.44)); // закрывает затылок и капюшон
    const make = (az, from, to, R, thick, wave) => { const pts = [], sway = (r() - 0.5) * 0.5, ph = r() * 6.28; for (let i = 0; i <= 6; i++) { const u = i / 6, q = (from + (to - from) * u) * D, a = az + sway * u + wave * Math.sin(u * 7.5 + ph) * 0.16, b = R * (1 + 0.1 * Math.sin(u * Math.PI)) + wave * 0.05 * Math.sin(u * 9 + ph); pts.push(V(Math.sin(a) * Math.sin(q) * b, 0.12 + Math.cos(q) * b * 0.98, Math.cos(a) * Math.sin(q) * b - 0.04)); } add(lock(pts, (u) => thick * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + u * 0.84)), 0.7) + 0.004, wavy ? 0.72 : 0.55)); };
    const N = wavy ? 40 : 34, M = wavy ? 26 : 22;
    for (let i = 0; i < N; i++) { const az = (i / N) * Math.PI * 2 + (r() - 0.5) * 0.12, f = Math.cos(az); make(az, 24, f > 0.35 ? 77 + r() * 8 : f > -0.2 ? 112 + r() * 10 : 122, (wavy ? 0.9 : 0.85) + r() * 0.07, wavy ? 0.13 : 0.125, wavy ? 1.1 : 0.45); }
    for (let i = 0; i < M; i++) make((i / M) * Math.PI * 2 + r() * 0.3, 3, (wavy ? 64 : 50) + r() * 14, (wavy ? 0.95 : 0.9) + r() * 0.08, wavy ? 0.13 : 0.125, wavy ? 1.4 : 0.6);
    if (long) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(lock([V(s * 0.72, 0.4, 0.2 - i * 0.24), V(s * 0.84, -0.2, 0.22 - i * 0.24), V(s * 0.78, kind === 'long' ? -0.9 : -0.5, 0.24 - i * 0.24), V(s * 0.7, kind === 'long' ? -1.45 : -0.7, 0.26 - i * 0.2)], (u) => 0.19 * Math.sin(Math.PI * (0.2 + u * 0.8)) + 0.004));
    if (kind === 'pony') for (let i = 0; i < 5; i++) add(lock([V(0, 0.55, -0.7), V((i - 2) * 0.1, 0.5, -1.15), V((i - 2) * 0.16, -0.2, -1.3 - (i % 2) * 0.12), V((i - 2) * 0.12, -1.1, -1.05)], (u) => 0.22 * Math.sin(Math.PI * (0.15 + u * 0.85)) + 0.004));
  }
  const g = white(THREE.mergeGeometries(L)); g.userData.keep = true; hairs.set(kind, g); return g;
}

/** рисованное лицо: спокойное, радость, испуг */
function drawFace(g, Z, mood, blink, dark, lid) {
  const P = (v) => v * Z, ink = dark ? '#0a0605' : '#17100e'; g.lineCap = g.lineJoin = 'round'; const wide = mood === 'fear', ey = 0.5;
  for (const x of [0.2, 0.8]) { const b = g.createRadialGradient(P(x), P(0.66), 0, P(x), P(0.66), P(0.13)); b.addColorStop(0, dark ? 'rgba(150,50,35,.16)' : 'rgba(235,80,80,.4)'); b.addColorStop(1, 'rgba(225,90,80,0)'); g.fillStyle = b; g.fillRect(0, P(0.5), Z, P(0.34)); }
  const el = (c, x, y, a, b) => { g.fillStyle = c; g.beginPath(); g.ellipse(P(x), P(y), P(a), P(b), 0, 0, 7); g.fill(); };
  for (const s of [-1, 1]) {
    const x = 0.5 + s * 0.185;
    if (blink) { g.strokeStyle = ink; g.lineWidth = P(0.024); g.beginPath(); g.moveTo(P(x - 0.06), P(ey)); g.quadraticCurveTo(P(x), P(ey + 0.03), P(x + 0.06), P(ey)); g.stroke(); }
    else { el('#fff', x, ey, wide ? 0.082 : 0.068, wide ? 0.1 : 0.076); el('#1d120e', x, ey + 0.004, wide ? 0.038 : 0.05, wide ? 0.046 : 0.06); el('#050303', x, ey + 0.004, 0.028, 0.034); el('#fff', x - 0.02, ey - 0.016, 0.014, 0.014); if (!wide) { g.save(); g.beginPath(); g.ellipse(P(x), P(ey), P(0.071), P(0.08), 0, 0, 7); g.clip(); g.fillStyle = lid; g.fillRect(P(x - 0.09), P(ey - 0.1), P(0.18), P(0.055)); g.restore(); } g.strokeStyle = ink; g.lineWidth = P(0.022); g.beginPath(); g.moveTo(P(x - 0.078), P(ey - 0.04)); g.quadraticCurveTo(P(x), P(ey - (wide ? 0.13 : 0.085)), P(x + 0.078), P(ey - 0.04)); g.stroke(); }
    const by = ey - (wide ? 0.2 : 0.15), tilt = wide ? -0.045 : 0.008; g.strokeStyle = ink; g.lineWidth = P(0.026); g.beginPath(); g.moveTo(P(x + s * 0.085), P(by - tilt)); g.quadraticCurveTo(P(x), P(by - 0.03), P(x - s * 0.075), P(by + tilt)); g.stroke();
  }
  g.strokeStyle = 'rgba(90,40,25,.5)'; g.lineWidth = P(0.016); g.beginPath(); g.moveTo(P(0.475), P(0.635)); g.quadraticCurveTo(P(0.5), P(0.655), P(0.525), P(0.635)); g.stroke();
  if (mood === 'calm') { g.strokeStyle = '#7a2f2c'; g.lineWidth = P(0.026); g.beginPath(); g.moveTo(P(0.4), P(0.79)); g.quadraticCurveTo(P(0.51), P(0.835), P(0.62), P(0.775)); g.stroke(); }
  else { const w = wide ? 0.06 : 0.11, h = wide ? 0.07 : 0.07; el('#4a1216', 0.5, 0.79, w, h); g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(P(0.5 - w), P(0.79 - h), P(w * 2), P(h * 0.5)); g.restore(); }
}
const photos = new Map();
const photo = (d) => { if (!photos.has(d)) photos.set(d, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = d; })); return photos.get(d); };
const blob = canvasTex(64, 64, (g) => { const a = g.createRadialGradient(32, 32, 0, 32, 32, 32); a.addColorStop(0, 'rgba(0,0,0,.62)'); a.addColorStop(0.55, 'rgba(0,0,0,.3)'); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(0, 0, 64, 64); }, { keep: true });
const blobM = keep(patch(new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))), blobG = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), ringG = new THREE.RingGeometry(0.5, 0.6, 40).rotateX(-Math.PI / 2); blobG.userData.keep = ringG.userData.keep = true;

// ---------- тело одной сеткой: каждая вершина жёстко привязана к своей кости, поэтому хватает одной матрицы вместо четырёх
Object.assign(THREE.ShaderChunk, { skinbase_vertex: '#ifdef USE_SKINNING\n mat4 boneMatX = bindMatrixInverse * getBoneMatrix(skinIndex.x);\n#endif', skinning_vertex: '#ifdef USE_SKINNING\n transformed = (boneMatX * vec4(transformed, 1.0)).xyz;\n#endif', skinnormal_vertex: '#ifdef USE_SKINNING\n objectNormal = mat3(boneMatX) * objectNormal;\n#ifdef USE_TANGENT\n objectTangent = mat3(boneMatX) * objectTangent;\n#endif\n#endif' });
const BONES = 10, geos = new Map(), casterM = keep(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
/** склеивает детали всех костей по материалам; одинаково одетые берут готовое */
function skin(key, make) {
  if (geos.has(key)) return geos.get(key);
  const by = new Map(); make((i, b) => { for (const { material, list } of b.m.values()) { if (!by.has(material)) by.set(material, []); for (const g of list) { const n = g.attributes.position.count, a = new Uint8Array(n * 4); for (let k = 0; k < n; k++) a[k * 4] = i; g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); by.get(material).push(g); } } });
  const out = [...by].map(([m, list]) => { const g = THREE.mergeGeometries(list); list.forEach((q) => q.dispose()); g.userData.keep = true; return [m, g]; });
  if (geos.size > 60) { const [k, old] = geos.entries().next().value; geos.delete(k); old.forEach(([, g]) => g.dispose()); } geos.set(key, out); return out;
}
/** полосатый галстук: полотно режется на косые полосы, поэтому он рисуется вместе с одеждой */
const TIE = (() => {
  const P = [[-0.1, 0], [0.1, 0], [0.21, -1.25], [0, -1.5], [-0.21, -1.25]], h = ([x, y]) => -y - x * 0.8, cut = (poly, f) => poly.flatMap((a, i) => { const b = poly[(i + 1) % poly.length], u = f(a), v = f(b), k = u / (u - v), m = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; return u >= 0 ? (v >= 0 ? [b] : [m]) : v >= 0 ? [m, b] : []; }), out = [];
  for (let y = -0.2, i = 0; y < 1.7; i++) { const w = [0.2, 0.045, 0.2, 0.045][i % 4], q = cut(cut(P, (p) => h(p) - y), (p) => y + w - h(p)); if (q.length > 2) out.push([['#b3202e', '#f4f4f4', '#1c2a5a', '#f4f4f4'][i % 4], q]); y += w; }
  return out;
})();
export class Avatar {
  constructor(look, color = 0, o = {}) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.body.scale.setScalar(S); this.root.add(this.body); this.lean = new THREE.Group(); this.body.add(this.lean);
    const G = () => new THREE.Group(); this.head = G(); this.sh = [G(), G()]; this.el = [G(), G()]; this.hip = [G(), G()]; this.kn = [G(), G()]; this.skel = new THREE.Skeleton([...this.bones()], Array.from({ length: BONES }, () => new THREE.Matrix4()));
    this.shadow = new THREE.Mesh(blobG, blobM); this.shadow.position.y = 0.015; this.shadow.renderOrder = 1; this.root.add(this.shadow);
    if (!o.plain) { this.ring = new THREE.Mesh(ringG, patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(COLORS[color]).multiplyScalar(1.25), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }))); this.ring.position.y = 0.022; this.ring.renderOrder = 2; this.root.add(this.ring); }
    this.head.position.set(0, 4.72, 0); this.head.scale.setScalar(0.94); this.lean.add(this.head);
    [0, 1].forEach((i) => { const k = i ? -1 : 1, sh = this.sh[i], el = this.el[i], hip = this.hip[i], kn = this.kn[i]; sh.rotation.order = 'ZXY'; sh.position.set(k * 1.345, 3.68, 0); el.position.set(0, -0.62, 0); sh.add(el); hip.position.set(k * 0.455, 2.1, 0); kn.position.set(0, -0.98, 0); hip.add(kn); this.lean.add(sh, hip); });
    this.ph = 0; this.sq = 0; this.sqv = 0; this.pv = V(0, 0, 0); this.pyaw = 0; this.idle = Math.random() * 9; this.color = color; this.a = {}; this.mode = 'walk'; this.dress(look);
    if (!o.plain) this.tag(look.name);
  }
  dress(look) {
    const key = JSON.stringify({ ...look, face: 0, name: 0, id: 0 }); this.look = look;
    if (key !== this.key) {
      this.key = key; for (const b of [this.root, ...this.bones()]) for (const c of [...b.children]) if (c.isMesh && c.userData.dress) { b.remove(c); if (!c.material.userData.keep && c.material !== this.fm) c.material.dispose(); }
      const cloth = mat('cloth', { size: 0.9, n: 0.8, macro: false, envMapIntensity: 0.6 }), denim = mat('denim', { size: 1.1, n: 0.8, macro: false }), skinM = flat('#fff', { roughness: 0.56 }), hard = flat('#fff', { roughness: 0.3 });
      const B = () => new Batch(), W = 0.9, T = look.topColor, bare = look.top === 'tee', vest = look.top === 'vest', TS = vest ? '#eef1f6' : T, skirt = look.legs === 'skirt', boost = (c) => shade(c, 1.9); // фактура ткани тёмная, поэтому цвет поднят
      const body = JSON.stringify([look.top, T, look.legs, look.legColor, look.shoes, look.skin, !!look.tie, look.glasses]), list = skin(body, (at) => {
      let b = B(); b.box(cloth, 0, 3.12, 0, W * 2, 2.06, 0.9, { r: 0.09, c: boost(T) }); b.box(hard, 0, 2.12, 0, W * 2 + 0.02, 0.14, 0.92, { r: 0.03, c: '#1b1512' }); b.box(hard, 0, 2.12, 0.47, 0.26, 0.17, 0.05, { r: 0.02, c: '#b9b2a2' });
      if (look.top === 'hoodie') {
        b.add(cloth, new THREE.TorusGeometry(0.56, 0.17, 9, 26), new THREE.Matrix4().compose(V(0, 4.12, -0.08), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.2, 0, 0)), V(1.12, 0.92, 1)), { c: boost(shade(T, 0.92)) });
        const k = new THREE.Shape([[-0.32, 0.36], [0.32, 0.36], [0.56, -0.3], [-0.56, -0.3]].map((q) => new THREE.Vector2(...q))); b.add(cloth, new THREE.ExtrudeGeometry(k, { depth: 0.03, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.025, bevelSegments: 2 }), M4(0, 2.62, 0.445), { c: boost(shade(T, 0.94)) });
        for (const q of [-1, 1]) { b.add(cloth, new THREE.CapsuleGeometry(0.026, 0.55, 3, 6), M4(q * 0.17, 3.66, 0.475), { c: '#fff' }); b.box(hard, q * 0.17, 3.33, 0.475, 0.06, 0.1, 0.06, { r: 0.01, c: '#c9ccd2' }); }
      } else if (bare) b.add(cloth, new THREE.TorusGeometry(0.4, 0.045, 8, 26).rotateX(Math.PI / 2), M4(0, 4.15, 0), { c: boost(shade(T, 0.75)) });
      else {
        if (look.top === 'suit' || vest) { b.add(cloth, new THREE.ShapeGeometry(new THREE.Shape([[-0.34, 0], [0.34, 0], [0, -1.15]].map((q) => new THREE.Vector2(...q)))), M4(0, 4.12, 0.457), { c: '#fff' }); for (const q of [-1, 1]) b.box(cloth, q * 0.27, 3.6, 0.465, 0.2, 1.2, 0.04, { r: 0.015, rz: -q * 0.29, c: boost(shade(T, 0.8)) }); }
        else for (let i = 0; i < 4; i++) b.add(hard, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8).rotateX(Math.PI / 2), M4(0, 3.75 - i * 0.42, 0.46), { c: '#d8d4c8' });
        for (const q of [-1, 1]) b.box(cloth, q * 0.2, 4.05, 0.47, 0.44, 0.17, 0.07, { r: 0.02, rz: q * 0.42, c: '#fff' });
      }
      if (look.tie) { for (const [c, p] of TIE) b.add(hard, new THREE.ExtrudeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(...q))), { depth: 0.035, bevelEnabled: false }), M4(0, 3.95, 0.475), { c }); b.box(hard, 0, 4.0, 0.51, 0.27, 0.21, 0.1, { r: 0.03, c: '#b3202e' }); }
      if (skirt) { const g = new THREE.CylinderGeometry(1.28, 1.62, 0.95, 4, 1).toNonIndexed(); g.computeVertexNormals(); g.rotateY(Math.PI / 4); g.scale(1, 1, 0.6); b.add(cloth, g, M4(0, 1.85, 0), { c: boost(look.legColor) }); }
      at(0, b);
      [0, 1].forEach((i) => {
        const pants = skirt ? skinM : denim, pc = skirt ? look.skin : shade(look.legColor, 2.4);
        const round = (q, w, d, m, c) => q.add(m, new THREE.CylinderGeometry(d / 2 - 0.004, d / 2 - 0.004, w - 0.06, 18).rotateZ(Math.PI / 2), null, { c });
        b = B(); b.box(cloth, 0, -0.095, 0, 0.86, 1.13, 0.9, { r: 0.09, c: boost(TS) }); at(2 + i, b);
        b = B(); round(b, 0.83, 0.87, bare ? skinM : cloth, bare ? look.skin : boost(TS));
        if (bare) b.box(skinM, 0, -0.42, 0, 0.81, 1.02, 0.85, { r: 0.08, c: look.skin }); else { b.box(cloth, 0, -0.29, 0, 0.86, 0.72, 0.9, { r: 0.08, c: boost(TS) }); b.box(cloth, 0, -0.6, 0, 0.88, 0.14, 0.92, { r: 0.04, c: boost(shade(TS, 0.82)) }); b.box(skinM, 0, -0.72, 0, 0.8, 0.44, 0.84, { r: 0.08, c: look.skin }); }
        at(4 + i, b);
        b = B(); b.box(pants, 0, -0.5, 0, 0.89, 1.12, 0.9, { r: 0.07, c: pc }); at(6 + i, b);
        b = B(); round(b, 0.88, 0.88, pants, pc); b.box(pants, 0, -0.4, 0, 0.89, 0.92, 0.9, { r: 0.07, c: pc }); if (skirt) b.box(cloth, 0, -0.62, 0, 0.9, 0.4, 0.91, { r: 0.05, c: '#fff' });
        b.box(hard, 0, -0.9, 0.05, 0.92, 0.24, 1.04, { r: 0.08, c: look.shoes }); b.box(hard, 0, -1.03, 0.06, 0.95, 0.11, 1.1, { r: 0.04, c: shade(look.shoes, 0.55) }); for (let j = 0; j < 3; j++) b.box(hard, 0, -0.775 + j * 0.002, 0.2 + j * 0.14, 0.42, 0.025, 0.05, { c: '#f7f7f4' }); at(8 + i, b);
      });
      b = B(); b.add(skinM, HEAD, null, { c: look.skin, uv: 1 }); b.add(skinM, new THREE.CylinderGeometry(0.34, 0.38, 0.35, 16), M4(0, -0.66, 0), { c: shade(look.skin, 0.8) }); for (const q of [-1, 1]) b.box(skinM, q * 0.69, -0.02, -0.02, 0.12, 0.27, 0.2, { r: 0.05, c: shade(look.skin, 0.95) });
      if (look.glasses) { for (const s of [-1, 1]) { for (const [x, y, w, h] of [[0, 0.165, 0.5, 0.045], [0, -0.165, 0.5, 0.045], [0.235, 0, 0.045, 0.34], [-0.235, 0, 0.045, 0.34]]) b.box(hard, s * 0.272 + x, 0.03 + y, 0.72, w, h, 0.05, { r: 0.015, c: '#0c0b0d' }); b.box(hard, s * 0.62, 0.08, 0.36, 0.04, 0.05, 0.72, { c: '#0c0b0d' }); } b.box(hard, 0, 0.08, 0.72, 0.1, 0.045, 0.045, { c: '#0c0b0d' }); }
      at(1, b); });
      const long = ['long', 'pony'].includes(look.hair), cast = skin('тень' + skirt + long, (at) => { const one = (i, ...a) => { const b = B(); for (const q of a) b.box(hard, ...q); at(i, b); }; one(0, [0, 3.12, 0, W * 2, 2.06, 0.9], ...(skirt ? [[0, 1.85, 0, 2, 0.95, 1.2]] : [])); one(1, [0, 0.06, -0.03, 1.5, 1.4, 1.42], ...(long ? [[0, -0.7, -0.5, 1.4, 1.2, 0.5]] : [])); for (const i of [0, 1]) { one(2 + i, [0, -0.095, 0, 0.86, 1.13, 0.9]); one(4 + i, [0, -0.45, 0, 0.84, 1.0, 0.88]); one(6 + i, [0, -0.5, 0, 0.89, 1.12, 0.9]); one(8 + i, [0, -0.5, 0.04, 0.9, 1.15, 1]); } }); // тень бросает упрощённая фигура
      for (const [m, g, c] of [...list, [casterM, cast[0][1], 1]]) { const q = new THREE.SkinnedMesh(g, m); q.bind(this.skel, new THREE.Matrix4()); q.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.9); q.receiveShadow = !c; q.castShadow = !!c; q.userData = c ? { dress: 1, caster: 1 } : { dress: 1 }; q.visible = !c; this.root.add(q); }
      if (look.hair !== 'none') { const m = patch(new THREE.MeshStandardMaterial({ color: look.hairColor, roughness: look.hair === 'short' ? 0.92 : 0.55, bumpMap: strands, bumpScale: 1.6, side: THREE.DoubleSide, envMapIntensity: 0.8 })), h = new THREE.Mesh(hairGeo(look.hair), m); h.receiveShadow = true; h.userData.dress = 1; this.head.add(h); }
      if (look.glasses) { const lens = look.glasses === 2 ? keep(Avatar.dark ??= patch(new THREE.MeshPhysicalMaterial({ color: '#050508', roughness: 0.06, clearcoat: 1, envMapIntensity: 1.8 }))) : keep(Avatar.clear ??= patch(new THREE.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: 0.13, roughness: 0.03, depthWrite: false }))); const q = new THREE.Mesh(lensG, lens); q.userData.dress = 1; this.head.add(q); }
      this.fc ??= Object.assign(document.createElement('canvas'), { width: 512, height: 512 }); this.ft ??= Object.assign(new THREE.CanvasTexture(this.fc), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
      const f = new THREE.Mesh(FACE, (this.fm ??= patch(new THREE.MeshStandardMaterial({ map: this.ft, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })))); f.receiveShadow = true; f.renderOrder = 2; f.userData.dress = 1; this.head.add(f); this.body.scale.setScalar(S * look.tall); this.mk = '';
    }
    this.img = null; if (look.face) photo(look.face).then((i) => { if (this.look === look) { this.img = i; this.mk = ''; this.face('calm'); } }).catch(() => {}); this.mk = ''; this.face('calm');
  }
  *bones() { yield this.lean; yield this.head; yield* this.sh; yield* this.el; yield* this.hip; yield* this.kn; }
  face(mood, blink = false) {
    const k = this.img ? 'p' : mood + blink; if (k === this.mk) return; this.mk = k; const g = this.fc.getContext('2d'), Z = 512; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, Z, Z);
    if (this.img) { // фото ложится на лицо и растворяется к краям в цвет кожи
      g.drawImage(this.img, Z * -0.045, Z * -0.08, Z * 1.09, Z * 1.15); g.globalCompositeOperation = 'destination-in'; g.save(); g.translate(Z / 2, Z * 0.51); g.scale(0.74, 1.02); const a = g.createRadialGradient(0, 0, Z * 0.34, 0, 0, Z * 0.49); a.addColorStop(0, '#000'); a.addColorStop(0.5, 'rgba(0,0,0,.85)'); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(-Z, -Z, Z * 2, Z * 2); g.restore(); g.globalCompositeOperation = 'source-over';
    } else { const hsl = { h: 0, s: 0, l: 0 }; new THREE.Color(this.look.skin).getHSL(hsl); drawFace(g, Z, mood, blink, hsl.l < 0.3, shade(this.look.skin, 0.86)); }
    this.ft.needsUpdate = true;
  }
  tag(name) {
    this.label?.removeFromParent(); this.label?.material.map.dispose(); this.label?.material.dispose();
    const t = canvasTex(512, 112, (g) => { g.font = '700 58px "Golos Text", sans-serif'; const w = Math.min(470, g.measureText(name).width + 74); g.fillStyle = 'rgba(16,20,26,.62)'; g.beginPath(); g.roundRect(256 - w / 2, 12, w, 86, 43); g.fill(); g.fillStyle = COLORS[this.color]; g.beginPath(); g.arc(256 - w / 2 + 36, 55, 15, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(name, 256 - w / 2 + 60, 58, w - 74); });
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false })); this.label.scale.set(2.1, 0.46, 1); this.label.position.y = 2.15 * this.look.tall; this.label.renderOrder = 9; this.root.add(this.label);
  }
  /** st: x,y,z, vx,vy,vz, yaw, f (флаги из снимка) */
  update(dt, st, floor = null) {
    if (this.doll) return this.sync();
    const on = !!(st.f & 1), stun = st.f & 2, dash = st.f & 4, act = st.f & 8, r = this.root, sp = Math.hypot(st.vx, st.vz), ax = clamp((sp - (this.psp ?? 0)) / Math.max(dt, 1e-3), -40, 40), turn = clamp(wrap(st.yaw - this.pyaw) / Math.max(dt, 1e-3), -9, 9);
    r.position.set(st.x, st.y - 0.87, st.z); r.rotation.y = st.yaw; this.psp = sp; this.pyaw = st.yaw; this.acc = (this.acc ?? 0) + (ax - (this.acc ?? 0)) * Math.min(1, dt * 9); this.trn = (this.trn ?? 0) + (turn - (this.trn ?? 0)) * Math.min(1, dt * 8);
    if (on && this.wasOn === false) { this.sqv -= clamp(-(this.pvy ?? 0), 0, 14) * 0.55; this.onLand?.(this, -(this.pvy ?? 0)); } this.wasOn = on; this.pvy = st.vy;
    this.sqv += (-this.sq * 260 - this.sqv * 17) * dt; this.sq = clamp(this.sq + this.sqv * dt, -0.32, 0.25); this.idle += dt; this.ph += dt * sp * 2.35;
    const A = clamp(sp / 5.5, 0, 1.1), s = Math.sin(this.ph), c = Math.cos(this.ph), n = {}; const step = Math.floor(this.ph / Math.PI); if (step !== this.step && on && A > 0.3) this.onStep?.(this, st); this.step = step;
    n.hL = s * 0.95 * A; n.hR = -n.hL; n.kL = Math.max(0, -c) * 1.25 * A + 0.04; n.kR = Math.max(0, c) * 1.25 * A + 0.04; n.sL = -s * 0.85 * A; n.sR = -n.sL; n.eL = n.eR = 0.12 + 0.75 * A; n.rL = n.rR = 0.07 + 0.05 * Math.sin(this.idle * 1.8);
    n.pitch = 0.17 * A + clamp(this.acc * 0.012, -0.28, 0.3); n.roll = clamp(-this.trn * sp * 0.012, -0.3, 0.3); n.bob = Math.abs(c) * 0.2 * A; n.hp = -0.06 * A; n.hy = Math.sin(this.idle * 0.7) * 0.18 * (1 - A) + clamp(this.trn * 0.06, -0.4, 0.4); n.twist = s * 0.12 * A;
    if (!on) { const up = clamp(st.vy / 8, -1, 1); n.hL = 0.75 + up * 0.25; n.hR = -0.15 - up * 0.2; n.kL = 0.95; n.kR = 0.7; n.sL = n.sR = -0.4 + up * 0.6; n.rL = n.rR = 0.9 - up * 0.35; n.eL = n.eR = 0.5; n.pitch = 0.1; n.bob = 0; }
    if (dash) { n.pitch = 0.62; n.sL = n.sR = -1.1; n.rL = n.rR = 0.35; n.hp = -0.45; }
    if (act) { n.hR = 1.35; n.kR = 0.1; n.sL = 1.0; n.pitch = -0.16; }
    if (stun) { const q = this.idle * 23; n.sL = Math.sin(q) * 1.3; n.sR = Math.cos(q * 1.1) * 1.3; n.rL = n.rR = 1.1; n.pitch = -0.3; n.roll = Math.sin(q * 0.5) * 0.25; }
    n.lie = 0; if (st.f & 32) { const q = Math.sin(this.idle * 5) * 0.16; n.lie = 1; n.pitch = n.roll = n.bob = n.twist = 0; n.rL = 1.25 + q; n.rR = 1.25 - q; n.sL = n.sR = 0.1; n.eL = n.eR = 0.3; n.hL = 0.12 + q; n.hR = 0.12 - q; n.kL = 0.25; n.kR = 0.4; } // сбили: лежит на спине
    if (st.f & 64) { n.lie = 0.66; n.pitch = n.roll = n.bob = n.twist = 0; n.hL = 0.25; n.hR = 0.9; n.kL = 0.05; n.kR = 1.3; n.sL = -0.9; n.sR = 0.5; n.rL = 0.6; n.rR = 0.9; n.eL = n.eR = 0.2; } // подкат: ногами вперёд
    if (this.mode === 'carry') { n.sL = n.sR = 2.75; n.rL = n.rR = 0.12; n.eL = n.eR = 0.3; }
    if (this.mode === 'push') { n.sL = n.sR = 0.95 + s * 0.06; n.eL = n.eR = 0.35; n.rL = n.rR = -0.12; n.pitch += 0.1; }
    if (this.mode === 'sit') { n.hL = n.hR = 1.45; n.kL = n.kR = 0.75; n.sL = 1.15 + this.trn * 0.06; n.sR = 1.15 - this.trn * 0.06; n.eL = n.eR = 0.45; n.rL = n.rR = -0.16; n.pitch = clamp(this.acc * -0.012, -0.12, 0.16); n.roll = clamp(this.trn * 0.05, -0.22, 0.22); n.bob = 0; n.twist = 0; }
    if (this.dance > 0 && A < 0.25 && on) { this.dance -= dt; const q = this.idle * 8.5, k = Math.floor(this.idle / 1.5) % 3; n.bob = Math.abs(Math.sin(q)) * 0.3; n.twist = Math.sin(q) * 0.35; n.hL = Math.max(0, Math.sin(q)) * 0.5; n.hR = Math.max(0, -Math.sin(q)) * 0.5; n.kL = n.hL * 1.6; n.kR = n.hR * 1.6; if (k === 0) { n.sL = 2.6 + Math.sin(q) * 0.3; n.sR = 2.6 - Math.sin(q) * 0.3; } else if (k === 1) { n.rL = 1.4 + Math.sin(q) * 0.5; n.rR = 1.4 - Math.sin(q) * 0.5; n.eL = n.eR = 1.2; } else { n.sL = 1.3 + Math.sin(q); n.sR = 1.3 - Math.sin(q); n.eL = n.eR = 0.9; } n.hy = Math.sin(q * 0.5) * 0.4; this.face('joy'); } else if (this.dance > 0 && A > 0.4) this.dance = 0;
    const k = 1 - Math.exp(-dt * (stun || act || dash || st.f & 96 ? 26 : 16)), a = this.a; for (const q in n) a[q] = (a[q] ?? n[q]) + (n[q] - (a[q] ?? n[q])) * k; this.pose(a);
    const mood = stun || st.f & 32 || (!on && st.vy < -9) ? 'fear' : this.mood ?? 'calm'; if (!(this.dance > 0)) this.face(mood, mood === 'calm' && this.idle % 3.7 < 0.12);
    const fl = floor ?? 0, h = st.y - 0.87 - fl; this.shadow.position.y = -h + 0.015; if (this.ring) this.ring.position.y = -h + 0.022; const fade = clamp(1 - h / 3.5, 0.25, 1); this.shadow.scale.setScalar(fade); this.shadow.visible = h > -0.4; if (this.ring) this.ring.visible = h > -0.4;
  }
  pose(a) {
    this.hip[0].rotation.set(-a.hL, 0, 0.02); this.hip[1].rotation.set(-a.hR, 0, -0.02); this.kn[0].rotation.x = a.kL; this.kn[1].rotation.x = a.kR; this.sh[0].rotation.set(-a.sL, 0, a.rL); this.sh[1].rotation.set(-a.sR, 0, -a.rR); this.el[0].rotation.x = -a.eL; this.el[1].rotation.x = -a.eR;
    const lie = a.lie ?? 0; this.lean.rotation.set(a.pitch - (lie * Math.PI) / 2, a.twist, a.roll); this.lean.position.set(0, -a.bob * 0.5 + lie * 0.46, lie * 2.1); this.lean.scale.set(1 - this.sq * 0.5, 1 + this.sq, 1 - this.sq * 0.5); this.head.rotation.set(a.hp - a.pitch * 0.55, a.hy - a.twist, 0, 'YXZ');
  }
  /** тело становится настоящими частями на шарнирах */
  ragdoll(ph, st, kick = 1) {
    this.root.updateMatrixWorld(true); const R = ph.R, k = S * this.look.tall, parts = [[this.lean, 0, 3.12, 0, 0.88, 1.0, 0.43, 9], [this.head, 0, 0.05, 0, 0.6, 0.6, 0.56, 3], [this.sh[0], 0, -0.5, 0, 0.36, 0.95, 0.36, 2], [this.sh[1], 0, -0.5, 0, 0.36, 0.95, 0.36, 2], [this.hip[0], 0, -0.95, 0, 0.38, 1.02, 0.4, 3], [this.hip[1], 0, -0.95, 0, 0.38, 1.02, 0.4, 3]];
    for (const q of [...this.el, ...this.kn]) q.rotation.set(q === this.kn[0] || q === this.kn[1] ? 0.25 : -0.3, 0, 0); this.lean.scale.set(1, 1, 1); const P = V(), Q = new THREE.Quaternion(), Z = V();
    this.doll = { ph, parts: parts.map(([o, x, y, z, w, h, d, m]) => { o.matrixWorld.decompose(P, Q, Z); const c = V(x, y, z).applyMatrix4(o.matrixWorld), b = ph.body(c.x, c.y, c.z, { q: Q, lin: 0.12, ang: 1.1 }); ph.add(R.ColliderDesc.cuboid(w * k, h * k, d * k), 0, 0, 0, { body: b, layer: LAYER.debris, mass: m, f: 0.7, e: 0.2 }); b.setLinvel({ x: st.vx * kick, y: st.vy * kick, z: st.vz * kick }, true); b.setAngvel({ x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 9, z: (Math.random() - 0.5) * 9 }, true); return { o, b, off: V(x, y, z).multiplyScalar(k * (o === this.head ? 0.94 : 1)) }; }) };
    const T = this.doll.parts, joint = (i, ax, ay, bx, by) => { const j = ph.w.createImpulseJoint(R.JointData.spherical({ x: ax * k, y: ay * k, z: 0 }, { x: bx * k, y: by * k, z: 0 }), T[0].b, T[i].b, true); j.setContactsEnabled(false); };
    joint(1, 0, 1.12, 0, -0.55); joint(2, 1.2, 0.72, 0, 0.6); joint(3, -1.2, 0.72, 0, 0.6); joint(4, 0.455, -1.02, 0, 0.95); joint(5, -0.455, -1.02, 0, 0.95); this.shadow.visible = false; if (this.ring) this.ring.visible = false; if (this.label) this.label.visible = false; this.root.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; }); this.face('fear'); this.sync();
  }
  sync() {
    const m = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V(), k = S * this.look.tall, inv = new THREE.Matrix4(); this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.updateMatrixWorld(true);
    this.doll.parts.forEach(({ o, b, off }, i) => { const t = b.translation(), q = b.rotation(); Q.set(q.x, q.y, q.z, q.w); P.copy(off).applyQuaternion(Q).negate().add(t); const s = k * (i === 1 ? 0.94 : 1); m.compose(P, Q, V(s, s, s)); inv.copy(o.parent.matrixWorld).invert().multiply(m); inv.decompose(o.position, o.quaternion, o.scale); o.updateMatrixWorld(true); });
  }
  dispose() { this.root.removeFromParent(); this.ft?.dispose(); this.label?.material.map.dispose(); this.skel.dispose(); this.root.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material && !o.material.userData.keep) o.material.dispose(); }); }
}
