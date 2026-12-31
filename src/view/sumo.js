// Сумо: круглый помост с татами в спортзале. Куски края дрожат и падают настоящими телами.
import { THREE, patch } from './engine.js';
import { Batch, M4, box, canvasTex, cyl, flat, inst, mat, mesh, meters, put, white } from './kit.js';
import { decal, poster, room } from './common.js';
import { HALL, RINGS, TOP_Y, sector } from '../modes/sumo.sim.js';
import { net } from './hub.js';
const secGeo = (ring, inset = 0) => { const n = ring.n, s = (Math.PI * 2) / n, sh = new THREE.Shape(), r0 = ring.r0 + inset, r1 = ring.r1 - inset, a = s / 2 - 0.012 - inset * 0.12; sh.absarc(0, 0, r1, -a, a, false); sh.absarc(0, 0, r0, a, -a, true); sh.closePath(); const mid = (ring.r0 + ring.r1) / 2, g = new THREE.ExtrudeGeometry(sh, { depth: 0.55 - (inset ? 0.52 : 0.05), bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 6 }); g.rotateX(-Math.PI / 2); g.translate(-mid, inset ? 0.265 : -0.25, 0); return meters(g); };
/** щит с кольцом и сеткой; m ставит его на стену */
function hoop(scene, b, m) {
  const q = (...a) => m.clone().multiply(M4(...a)), red = flat('#c9352f'), st = flat('#5d666d', { metalness: 0.7, roughness: 0.4 }), y = 3.9; b.add(flat('#f6f6f2', { roughness: 0.25 }), box(1.9, 1.15, 0.05, 0.02), q(0, y, 0.75)); for (const k of [-0.2, 0.22]) b.add(red, box(0.62, 0.04, 0.01), q(0, y + k, 0.785)); for (const k of [-1, 1]) { b.add(red, box(0.04, 0.45, 0.01), q(k * 0.3, y, 0.785)); b.add(st, box(0.05, 0.05, 0.75), q(k * 0.6, y, 0.37)); } b.add(flat('#e8641f', { metalness: 0.4, roughness: 0.4 }), new THREE.TorusGeometry(0.29, 0.02, 8, 28).rotateX(Math.PI / 2), q(0, y - 0.42, 1.15));
  const P = [], c = new THREE.Vector3(), put1 = (a, r, h) => { c.set(Math.cos(a) * r, y - 0.42 - h, 1.15 + Math.sin(a) * r).applyMatrix4(m); P.push(c.x, c.y, c.z); }; for (let i = 0; i < 12; i++) for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const a = (i / 12) * 6.283 + (k % 2) * 0.26; put1(a, 0.29 - k * 0.05, k * 0.15); put1(a + s * 0.26, 0.24 - k * 0.05, (k + 1) * 0.15); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); scene.add(new THREE.LineSegments(lg, patch(new THREE.LineBasicMaterial({ color: '#f5f3ea' }))));
}
/** спортзал: шведская стенка, щиты, маты, разметка, фермы под потолком */
export function gym(scene, w, d, h = 8) {
  room(scene, { w, d, h, floor: mat('floor', { roughness: 0.5, size: 2.6 }), dado: '#a9cfe2', bays: 5, win: 'lr', top: 5.4, doors: [['b', -0.42], ['f', 0.4]], lamps: 6 }); const b = new Batch(), wood = mat('planks', { size: 0.9 }), white1 = flat('#e9edf0', { metalness: 0.3, roughness: 0.5 });
  decal(scene, canvasTex(1024, 768, (g, W, H) => { g.lineWidth = 7; g.strokeStyle = '#f2efe4'; g.strokeRect(26, 26, W - 52, H - 52); g.strokeStyle = '#d8453a'; g.beginPath(); g.arc(W / 2, H / 2, 250, 0, 7); g.stroke(); g.strokeStyle = '#2f6fc4'; g.beginPath(); g.moveTo(W / 2, 26); g.lineTo(W / 2, H - 26); for (const s of [0, 1]) { const y = (v) => (s ? H - v : v); g.moveTo(W * 0.38, y(26)); g.lineTo(W * 0.38, y(230)); g.lineTo(W * 0.62, y(230)); g.lineTo(W * 0.62, y(26)); } g.stroke(); }), w - 1, d - 1, 0, 0, { rough: 0.4, a: 0.85 });
  for (const [s, ry] of [[-1, 0], [1, Math.PI]]) { const m = M4(0, 0, (s * d) / 2, ry), q = (...a) => m.clone().multiply(M4(...a)); hoop(scene, b, m);
    for (const x of [-9.2, -8, -6.8, -5.6, 5.6, 6.8, 8, 9.2]) { if (Math.abs(x) > w / 2 - 2) continue; for (const k of [-1, 1]) b.add(wood, box(0.05, 3.2, 0.13), q(x + k * 0.55, 1.65, 0.17), { c: '#d6a266' }); for (let i = 0; i < 14; i++) b.add(wood, cyl(0.02, 0.02, 1.08, 6).rotateZ(Math.PI / 2), q(x, 0.28 + i * 0.22, 0.2), { c: '#e2b67c' }); }
    for (const x of [-3.2, 3.2]) { b.add(wood, box(2.9, 0.06, 0.32, 0.02), q(x, 0.38, 0.55), { c: '#e8a25a' }); for (const k of [-1, 1]) b.add(white1, box(0.06, 0.36, 0.28), q(x + k * 1.2, 0.18, 0.55)); } }
  for (let i = 0; i < 5; i++) { const x = ((i + 0.5) / 5 - 0.5) * w; b.box(white1, x, h - 0.85, 0, 0.12, 0.12, d, { noCast: true }); for (let k = 0; k < 14; k++) b.box(white1, x, h - 0.5, ((k + 0.5) / 14 - 0.5) * d, 0.06, 0.95, 0.06, { rx: k % 2 ? 0.9 : -0.9, noCast: true }); }
  for (let i = 0; i < 4; i++) b.box(mat('cloth', { size: 0.6 }), -w / 2 + 1.7, 0.1 + i * 0.17, -d / 2 + 1.5, 2.1, 0.16, 1.4, { r: 0.05, ry: 0.04 * (i - 1), c: ['#3f7fd0', '#3f7fd0', '#e8862e', '#3f7fd0'][i] });
  b.build(scene); put(scene, 'football', [M4(w / 2 - 1.4, 0, -d / 2 + 1.1), M4(w / 2 - 1.9, 0, -d / 2 + 0.8)], { fit: [1, 0.24] });
  poster(scene, -3.2, 3.3, -d / 2 + 0.03, 1.9, 1.25, (g, W, H) => { g.fillStyle = '#e8862e'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = '800 74px "Golos Text"'; g.textAlign = 'center'; g.fillText('БЫСТРЕЕ', W / 2, 110); g.fillText('ВЫШЕ', W / 2, 195); g.fillText('СИЛЬНЕЕ', W / 2, 280); }); poster(scene, 3.2, 3.3, -d / 2 + 0.03, 1.6, 1.25, (g, W, H) => { g.fillStyle = '#fbf8ee'; g.fillRect(0, 0, W, H); g.fillStyle = '#22408e'; g.font = '700 40px "Golos Text"'; g.fillText('НОРМАТИВЫ', 60, 60); g.fillStyle = '#444'; g.font = '500 30px "Golos Text"'; ['Бег 60 м', 'Отжимания', 'Подтягивания', 'Прыжок', 'Кросс 2 км'].forEach((t, i) => { g.fillText(t, 30, 118 + i * 42); g.fillText(['9,4', '30', '10', '2,1', '9:20'][i], W - 96, 118 + i * 42); }); });
}
export default {
  mood: { sun: [-0.72, 0.5, 0.32], sunCol: '#ffd3a0', sunI: 4.2, env: 0.5, hemi: ['#dce8fa', '#a97c50', 0.75], fog: '#d8c9ae', fogR: [40, 120], span: 17, at: [0, 0, 0], sky: false, bg: '#3a3833', exp: 0.95 },
  build(c) {
    const { scene, fx, ph } = c, b = new Batch(); gym(scene, HALL.w, HALL.d, HALL.h); const tat = mat('tatami', { size: 1.4 }), red = flat('#b3352b', { roughness: 0.55 }), sideM = mat('planks', { size: 0.8 });
    b.add(sideM, cyl(RINGS[0].r0 - 0.05, RINGS[0].r0 + 0.12, TOP_Y - 0.06, 48), M4(0, (TOP_Y - 0.06) / 2, 0), { c: '#a56b3f', ao: 0.45 }); b.add(tat, cyl(RINGS[0].r0 - 0.03, RINGS[0].r0 - 0.03, 0.08, 64), M4(0, TOP_Y - 0.036, 0)); for (const y of [0.18, 0.95]) b.add(flat('#8d2b24'), new THREE.TorusGeometry(RINGS[0].r0 + 0.08 - y * 0.08, 0.05, 8, 60).rotateX(Math.PI / 2), M4(0, y, 0)); b.build(scene);
    decal(scene, canvasTex(512, 512, (g) => { g.translate(256, 256); g.strokeStyle = '#f4ecd8'; g.lineWidth = 15; g.beginPath(); g.arc(0, 0, 236, 0, 7); g.stroke(); g.fillStyle = '#f4ecd8'; for (const s of [-1, 1]) g.fillRect(s * 60 - 9, -52, 18, 104); g.globalAlpha = 0.16; g.fillStyle = '#7c2330'; g.beginPath(); g.arc(0, 0, 150, 0, 7); g.fill(); }), RINGS[0].r0 * 2, RINGS[0].r0 * 2, 0, 0, { y: TOP_Y + 0.008 });
    // подпорки под краем и маты вокруг
    const mats = new Batch(); for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; mats.box(mat('cloth', { size: 0.7 }), Math.cos(a) * 10.5, 0.09, Math.sin(a) * 10.5, 3.3, 0.18, 1.9, { ry: -a + Math.PI / 2, r: 0.06, c: i % 2 ? '#3a78c9' : '#2d63ad' }); } mats.build(scene);
    const g0 = RINGS.map((r) => white(secGeo(r))), g1 = RINGS.map((r) => white(secGeo(r, 0.16))), Q = new THREE.Quaternion(), secs = Array.from({ length: RINGS[0].n + RINGS[1].n }, (_, id) => { const s = sector(id), k = id >= RINGS[1].n ? 0 : 1, m = new THREE.Group(), R = (s.r0 + s.r1) / 2, a = new THREE.Mesh(g0[k], red), t = new THREE.Mesh(g1[k], tat); a.castShadow = a.receiveShadow = t.receiveShadow = true; m.add(a, t); m.position.set(Math.cos(s.mid) * R, TOP_Y - 0.275, Math.sin(s.mid) * R); m.rotation.y = -s.mid; m.userData = { x: m.position.x, z: m.position.z, s, k }; scene.add(m); return m; });
    const posts = new Batch(); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + 0.22; posts.add(sideM, cyl(0.09, 0.11, 1.05, 10), M4(Math.cos(a) * 7.8, 0.52, Math.sin(a) * 7.8), { c: '#8d5c36' }); } posts.build(scene); let t = 0; const st = new Array(secs.length).fill('0');
    return {
      dust: '#d9c8a4', floor: (s) => (Math.hypot(s.x, s.z) < 9 ? TOP_Y : 0),
      update(dt) { t += dt; const s = c.s.g.s ?? ''; secs.forEach((m, i) => { const v = s[i] ?? '0'; if (v === '2') m.visible = false; if (v === '1') { m.position.x = m.userData.x + Math.sin(t * 61 + i) * 0.022; m.position.y = TOP_Y - 0.275 + Math.sin(t * 47) * 0.014; m.children[0].material = hot; } st[i] = v; }); },
      ev(m) {
        if (m.k === 'crack') { const q = secs[m.i].userData; c.play('crack'); fx.dust(q.x, TOP_Y - 0.4, q.z, 9); }
        if (m.k === 'drop') { const q = secs[m.i], u = q.userData, s = u.s; q.visible = false; c.play('stone'); c.eng.shake(0.3); const pts = [], R = (s.r0 + s.r1) / 2, h = (s.a1 - s.a0) / 2; for (const y of [-0.27, 0.27]) for (const r of [s.r0, s.r1]) for (const a of [-h, 0, h]) pts.push(Math.cos(a) * r - R, y, Math.sin(a) * r); Q.setFromEuler(q.rotation); const d = ph.R.ColliderDesc.convexHull(new Float32Array(pts)); if (d) { const e = fx.piece(g0[u.k], red, d, { x: u.x, y: TOP_Y - 0.275, z: u.z }, { q: Q, mass: 30, w: 1.6, life: 9, v: [u.x * 0.12, -0.5, u.z * 0.12] }); const top = new THREE.Mesh(g1[u.k], tat); e.m.add(top); } setTimeout(() => { fx.dust(u.x, 0, u.z, 16); c.play('land', 1); }, 420); }
      },
    };
  },
};
const hot = flat('#e0683a', { roughness: 0.5, emissive: '#a03010', emissiveIntensity: 0.5 });
