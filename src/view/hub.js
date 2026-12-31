// Школьный двор на закате: школа, спортплощадка, доски с играми.
import { THREE, U, patch } from './engine.js';
import { Batch, M4, box, canvasTex, cyl, flat, glow, grass, ground, inst, mat, mesh, meters, put, trees, windowMat } from './kit.js';
import { Movers, blocks, boardTex, chalk, coneMovers, decal, easel, facade, fence, leaves, puddles, textTex } from './common.js';
import { rng } from '../sim/phys.js';
import { BARS, BENCHES, GOAL, LAMPS, SCHOOL, TREES, YARD, boardSpots } from '../modes/hub.sim.js';
import { GAMES } from '../modes/index.js';
export const mood = { sun: [0.55, 0.36, 0.72], sunCol: '#ffc48a', sunI: 4.4, env: 0.62, fog: '#c4b6a6', fogR: [26, 135], fogY: 0.1, span: 26, exp: 1.02, skyTint: '#ffeedd' };

export function school(scene) {
  const { z, w, d, floors, fh } = SCHOOL, H = floors * fh + 0.7, g = new THREE.Group(); scene.add(g);
  const f = facade(g, { y: 0.7, z, w, floors, fh, seed: 5, wall: mat('brick'), c: '#ffe9d8', bc: '#f1e2c4', skip: (i, k, n) => !k && Math.abs(i - (n - 1) / 2) < 1.6 });
  for (const s of [-1, 1]) facade(g, { x: s * w / 2, y: 0.7, z: z - d / 2, w: d, floors, fh, ry: s * Math.PI / 2, seed: 9, c: '#ffe9d8', bc: '#f1e2c4', detail: false });
  const b = new Batch(), pl = mat('plaster'), con = mat('concrete'), metal = flat('#8d9399', { metalness: 0.85, roughness: 0.38 }), iron = flat('#39424a', { metalness: 0.6, roughness: 0.45 });
  b.box(mat('tiles', { size: 1.2 }), 0, 0.35, z - d / 2, w + 0.35, 0.7, d + 0.35, { c: '#9b8f84', ao: 0.4 }); b.box(con, 0, 0.72, z - d / 2, w + 0.5, 0.06, d + 0.5);
  b.box(pl, 0, H + 0.4, z - 0.12, w + 0.3, 0.9, 0.35, { c: '#f1e2c4' }); b.box(metal, 0, H + 0.88, z - 0.1, w + 0.6, 0.06, 0.55); b.box(con, 0, H + 0.05, z - d / 2, w, 0.12, d);
  // центральный ризалит: светлые пилястры, фронтон с часами
  for (const s of [-1, 1]) for (const k of [4.35, 4.95]) b.box(pl, s * k, H / 2 + 0.4, z + 0.1, 0.42, H - 0.6, 0.24, { c: '#f7ecd4', r: 0.02 });
  b.box(pl, 0, H + 1.35, z - 0.02, 10.4, 1.5, 0.5, { c: '#f7ecd4', r: 0.03 }); b.add(pl, new THREE.ExtrudeGeometry(new THREE.Shape([[-5.4, 0], [5.4, 0], [0, 1.5]].map((q) => new THREE.Vector2(...q))), { depth: 0.5, bevelEnabled: false }), M4(0, H + 2.1, z - 0.27), { c: '#f1e2c4' }); b.box(metal, -2.72, H + 2.92, z, 5.7, 0.07, 0.75, { rz: 0.271 }); b.box(metal, 2.72, H + 2.92, z, 5.7, 0.07, 0.75, { rz: -0.271 });
  // часы
  const clock = canvasTex(256, 256, (c) => { c.fillStyle = '#f8f5ea'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.strokeStyle = '#2a2f36'; c.lineWidth = 9; c.beginPath(); c.arc(128, 128, 120, 0, 7); c.stroke(); c.save(); c.translate(128, 128); for (let i = 0; i < 60; i++) { c.lineWidth = i % 5 ? 3 : 8; c.beginPath(); c.moveTo(0, -108); c.lineTo(0, i % 5 ? -99 : -88); c.stroke(); c.rotate(Math.PI / 30); } c.lineCap = 'round'; for (const [a, l, q] of [[4.4, 56, 12], [1.35, 84, 8]]) { c.save(); c.rotate(a); c.lineWidth = q; c.beginPath(); c.moveTo(0, 14); c.lineTo(0, -l); c.stroke(); c.restore(); } c.restore(); });
  b.add(iron, new THREE.TorusGeometry(0.78, 0.07, 10, 40), M4(0, H + 1.4, z + 0.27)); mesh(g, new THREE.CircleGeometry(0.76, 40), patch(new THREE.MeshStandardMaterial({ map: clock, roughness: 0.3, emissive: '#fff', emissiveMap: clock, emissiveIntensity: 0.25 })), 0, H + 1.4, z + 0.26, { cast: false });
  // крыльцо
  b.box(con, 0, 0.12, z + 2.1, 9, 0.24, 4.2, { ao: 0.3 }); b.box(con, 0, 0.3, z + 1.6, 8, 0.2, 3.2); b.box(mat('tiles', { size: 0.9 }), 0, 0.405, z + 1.6, 7.7, 0.02, 3); b.box(iron, 0, 0.42, z + 1.1, 2.6, 0.02, 1.1);
  for (const s of [-1, 1]) { b.add(pl, new THREE.CylinderGeometry(0.2, 0.25, 3.35, 22), M4(s * 3.6, 2.1, z + 2.8), { c: '#fbf3df' }); b.box(pl, s * 3.6, 0.5, z + 2.8, 0.62, 0.22, 0.62, { r: 0.03, c: '#e6d8bd' }); b.box(pl, s * 3.6, 3.76, z + 2.8, 0.58, 0.16, 0.58, { r: 0.03, c: '#fbf3df' }); b.box(con, s * 7.4, 0.35, z + 1, 4.4, 0.7, 1.1, { ao: 0.3 }); b.box(mat('grass', { size: 1 }), s * 7.4, 0.7, z + 1, 4.1, 0.05, 0.85, { c: '#7a6a52' }); }
  b.box(pl, 0, 4.0, z + 1.75, 8.6, 0.34, 3.5, { c: '#f7ecd4', r: 0.03 }); b.box(metal, 0, 4.2, z + 1.75, 8.8, 0.05, 3.7); b.box(flat('#f3efe4'), 0, 3.82, z + 1.75, 8.2, 0.03, 3.1); for (const x of [-2.2, 0, 2.2]) mesh(g, new THREE.CylinderGeometry(0.16, 0.16, 0.04, 20), glow('#ffdca6', 5), x, 3.79, z + 1.8, { cast: false });
  // вход: тёмный тамбур, стеклянные двери с ручками
  b.box(pl, 0, 2.15, z + 0.03, 8.3, 3.5, 0.1, { c: '#e9dcc0' }); b.box(pl, 0, 4.12, z + 0.1, 8.3, 0.5, 0.3, { c: '#e9dcc0' }); const fr = flat('#2e4a52', { metalness: 0.4, roughness: 0.4 }); for (const x of [-1.95, -0.65, 0.65, 1.95]) { for (const s of [-1, 1]) b.box(fr, x + s * 0.6, 1.72, z + 0.14, 0.09, 2.65, 0.1); for (const y of [0.45, 1.35, 3.02]) b.box(fr, x, y, z + 0.14, 1.2, 0.09, 0.1); } for (const s of [-1, 1]) b.add(metal, new THREE.CapsuleGeometry(0.022, 0.6, 4, 8), M4(s * 0.12, 1.45, z + 0.26)); inst(g, new THREE.PlaneGeometry(1, 1), windowMat(), [-1.95, -0.65, 0.65, 1.95].map((x) => M4(x, 1.72, z + 0.1, 0, [1.15, 2.6, 1])), { cast: false });
  mesh(g, new THREE.PlaneGeometry(6.6, 0.62), patch(new THREE.MeshStandardMaterial({ map: textTex('МЕКТЕП · ШКОЛА', { bg: '#1e4d5c', c: '#ffe9b8', h: 96, size: 66 }), roughness: 0.35, emissive: '#ffe0a0', emissiveIntensity: 0.05 })), 0, 4.02, z + 3.53, { cast: false }); b.box(fr, 0, 4.02, z + 3.5, 6.8, 0.74, 0.05);
  for (const s of [-1, 1]) { const x = s * 1.05; b.box(metal, s * 3.1, 0.95, z + 3.7, 0.045, 1.1, 0.045); b.box(metal, s * 3.1, 0.95, z + 1.4, 0.045, 1.1, 0.045); b.box(metal, s * 3.1, 1.5, z + 2.5, 0.05, 0.05, 2.5); }
  // трубы, карниз, решётки, провода
  for (const x of [-28.6, -17.4, -5.9, 5.9, 17.4, 28.6]) { b.add(metal, cyl(0.075, 0.075, H + 0.3, 10), M4(x, H / 2 + 0.2, z + 0.14)); for (let y = 1; y < H; y += 2.4) b.box(metal, x, y, z + 0.1, 0.24, 0.05, 0.16); b.add(metal, new THREE.CylinderGeometry(0.16, 0.08, 0.22, 10), M4(x, H + 0.35, z + 0.14)); b.add(metal, cyl(0.075, 0.075, 0.4, 10), M4(x, 0.28, z + 0.26, 0, 1, 0.9)); }
  b.box(iron, 9.8, 3.9, z + 0.06, 0.03, 6.2, 0.03); b.box(iron, 20, 7.7, z + 0.05, 17, 0.03, 0.03); for (let i = 0; i < 5; i++) b.box(metal, -24 + i * 11.2, H + 1.1 - (i === 2) * 9, z - 5, 0.9, 1.7, 0.9); b.add(metal, new THREE.SphereGeometry(0.7, 18, 8, 0, 6.3, 0, 0.9), M4(13, H + 1.5, z - 1.2, 0.4, 1, 1.9)); b.add(iron, cyl(0.03, 0.03, 4, 6), M4(-9, H + 2.6, z - 3)); for (let i = 0; i < 5; i++) b.box(iron, -9, H + 3.2 + i * 0.32, z - 3, 1.3 - i * 0.2, 0.025, 0.025);
  // пожарная лестница
  for (const s of [-1, 1]) b.box(iron, 25.4 + s * 0.28, 6.6, z + 0.32, 0.04, 9.6, 0.04); for (let y = 2.2; y < 11.4; y += 0.34) b.box(iron, 25.4, y, z + 0.32, 0.56, 0.03, 0.03); for (let y = 3; y < 11; y += 2.6) b.box(iron, 25.4, y, z + 0.16, 0.6, 0.04, 0.32);
  b.build(g);
  put(g, 'exterior_aircon_unit', [[-20.3, 4.55], [-11.6, 8.1], [8.7, 4.55], [14.5, 8.15], [23.2, 4.55]].map(([x, y]) => M4(x, y, z + 0.32)), { fit: [0, 0.95] }); put(g, 'security_camera_02', [M4(5.4, 3.7, z + 0.3), M4(-28.2, 4.4, z + 0.3)], { fit: [2, 0.5] }); put(g, 'utility_box_02', [M4(12.6, 0, z + 0.45)], { fit: [1, 1.5] }); put(g, 'planter_box_01', [M4(-3.6, 0.4, z + 3.7), M4(3.6, 0.4, z + 3.7)].map((m, i) => M4((i ? 1 : -1) * 4.7, 0.24, z + 3.4)), { fit: [0, 0.9] }); put(g, 'shrub_04', [-9, -8, -6.6, -5.9, 5.9, 6.9, 8.1, 9].map((x, i) => M4(x, 0.68, z + 1 + (i % 2) * 0.15, i * 1.7, 0.8 + (i % 3) * 0.2)), { fit: [1, 0.75] });
  return g;
}

export default (c) => {
  const { scene, fx, seed } = c, b = new Batch(), r = rng(3);
  ground(scene, mat('asphalt', { gain: 1.55, n: 0.7 }), 62, 46, 0, 0, 3); ground(scene, mat('pavers'), 60, 4.6, 0.004, 0, -17.7); ground(scene, mat('grass', { size: 3 }), 150, 120, -0.03, 0, 0);
  // газоны с бордюром
  const lawn = [[-28.4, 3, 5, 42], [28.4, 3, 5, 42], [0, 22.6, 52, 4.6]]; for (const [x, z, w, d] of lawn) { ground(scene, mat('grass'), w, d, 0.02, x, z); for (const [px, pz, pw, pd] of [[x - w / 2, z, 0.14, d], [x + w / 2, z, 0.14, d], [x, z - d / 2, w, 0.14], [x, z + d / 2, w, 0.14]]) b.box(mat('concrete'), px, 0.05, pz, pw, 0.16, pd, { c: '#d9d5cc' }); }
  grass(scene, (q) => { const l = lawn[(q() * 3) | 0], x = l[0] + (q() - 0.5) * (l[2] - 0.3), z = l[1] + (q() - 0.5) * (l[3] - 0.3); return [x, z]; }, c.eng.q ? 5200 : 2200);
  leaves(scene, 900, (q) => { const t = TREES[(q() * TREES.length) | 0], a = q() * 6.28, d = Math.sqrt(q()) * 6.5; return [t[0] + Math.cos(a) * d, t[1] + Math.sin(a) * d]; });
  // разметка: круг, классики, полоса; стёртая краска
  decal(scene, canvasTex(1024, 1024, (g) => { const q = chalk(g, '#efe9d6', 9, 5); g.translate(512, 512); g.strokeStyle = '#f2ead2'; g.lineWidth = 13; g.beginPath(); g.arc(0, 0, 330, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 90, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-500, 0); g.lineTo(500, 0); g.stroke(); g.globalCompositeOperation = 'destination-out'; const k = rng(6); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${k() * 0.8})`; g.beginPath(); g.arc((k() - 0.5) * 1024, (k() - 0.5) * 1024, 1 + k() * 9, 0, 7); g.fill(); } }), 11, 11, 0, 3, { a: 0.75 });
  decal(scene, canvasTex(256, 768, (g) => { const q = chalk(g, '#f6f3ea', 5, 9), n = (t, x, y) => { g.fillStyle = '#ffd9d9'; g.font = '700 52px "Fira Sans Extra Condensed"'; g.textAlign = 'center'; g.fillText(t, x, y + 18); }; let y = 700; [[1], [2], [3], [4, 5], [6], [7, 8], [9, 10]].forEach((row) => { row.forEach((t, i) => { const x = 128 + (row.length > 1 ? (i ? 45 : -45) : 0); q.line([[x - 42, y - 42], [x + 42, y - 42], [x + 42, y + 42], [x - 42, y + 42]], true); n(t, x, y); }); y -= 90; }); q.arc(128, 60, 60, 40, Math.PI, 6.28); }), 1.9, 5.7, -11.5, 6.5, { ry: 0.12, a: 0.9 });
  puddles(scene, [[5.5, 9.5, 3.6, 0.4], [-7.5, 14.5, 2.8, 1.4], [-17.8, 1.5, 3.4, 2.2], [15.8, 6.5, 2.6, 0.9]]);
  // люки, трещины-заплатки
  for (const [x, z] of [[8.5, 14.5], [-16, -8]]) { b.add(mat('iron'), cyl(0.42, 0.42, 0.03, 28), M4(x, 0.01, z)); for (let i = 0; i < 3; i++) b.add(mat('iron'), new THREE.TorusGeometry(0.12 + i * 0.11, 0.012, 6, 28).rotateX(Math.PI / 2), M4(x, 0.028, z)); }
  // забор, ворота, дома за ним
  fence(b, -YARD.wall - 0.6, -18, -YARD.wall - 0.6, YARD.south + 1); fence(b, YARD.wall + 0.6, -18, YARD.wall + 0.6, YARD.south + 1); fence(b, -YARD.wall - 0.6, YARD.south + 1.1, YARD.wall + 0.6, YARD.south + 1.1); b.build(scene);
  blocks(scene, [[-24, 58, 34, 5, Math.PI, '#d9c7ab'], [18, 62, 40, 9, Math.PI, '#c9ced2'], [62, 34, 36, 5, -Math.PI / 2, '#d3bda2'], [66, -14, 34, 9, -Math.PI / 2, '#c4cbd0'], [-60, 26, 36, 5, Math.PI / 2, '#cdd0cf'], [-66, -16, 30, 9, Math.PI / 2, '#d8c3a6'], [-44, -52, 30, 9, 0, '#c8c2b8'], [46, -54, 34, 9, 0.1, '#cfc4b0']]);
  trees(scene, [...TREES, [-36, 30, 1.2], [38, 28, 1.3], [-38, 4, 1.25], [38, 0, 1.1], [-20, 34, 1.3], [8, 35, 1.2], [26, 33, 1.1]]); school(scene);
  // турники, ворота, лавки, урны, фонари
  const m = new Batch(), pipe = flat('#d9a32a', { metalness: 0.4, roughness: 0.4 }), pipe2 = flat('#3f6fb0', { metalness: 0.4, roughness: 0.4 }); [2.35, 2.05, 1.7].forEach((h, i) => { if (i < 2) m.add(pipe, cyl(0.022, 0.022, 1.5, 10).rotateZ(Math.PI / 2), M4(BARS.x - 0.75 + i * 1.5, h, BARS.z)); }); for (const x of [-1.5, 0, 1.5]) m.add(pipe2, cyl(0.045, 0.045, 2.45, 12), M4(BARS.x + x, 1.22, BARS.z)); ground(scene, mat('track', { size: 2 }), 5.4, 3.4, 0.012, BARS.x, BARS.z);
  for (const s of [-1, 1]) m.add(flat('#f4f4f0', { roughness: 0.4 }), cyl(0.06, 0.06, 2, 14), M4(GOAL.x + s * 1.5, 1, GOAL.z)); m.add(flat('#f4f4f0', { roughness: 0.4 }), cyl(0.06, 0.06, 3.1, 14).rotateZ(Math.PI / 2), M4(GOAL.x, 2, GOAL.z)); m.build(scene); net(scene, [GOAL.x - 1.5, 0, GOAL.z], [GOAL.x + 1.5, 2, GOAL.z], 0.9);
  put(scene, 'painted_wooden_bench', BENCHES.map(([x, z, ry]) => M4(x, 0, z, ry)), { fit: [0, 1.9] }); put(scene, 'metal_trash_can', [[-22, 6], [22.3, 4.4], [4.2, 18], [6.4, -16.6]].map(([x, z]) => M4(x, 0, z, x)), { fit: [1, 0.85] }); put(scene, 'street_lamp_01', LAMPS.map(([x, z]) => M4(x, 0, z, x > 0 ? Math.PI : 0)), { fit: [1, 4.6] });
  for (const [x, z] of LAMPS) mesh(scene, new THREE.SphereGeometry(0.09, 10, 8), glow('#ffe2b0', 4), x, 4.2, z, { cast: false });
  put(scene, 'boombox', [M4(6.7, 0.5, 18.2, Math.PI + 0.3)], { fit: [0, 0.5] });
  // тёплый свет из окон на плитке
  decal(scene, canvasTex(512, 64, (g, W, H) => { for (let i = 0; i < 9; i++) { const a = g.createRadialGradient(30 + i * 56, 0, 0, 30 + i * 56, 0, 46); a.addColorStop(0, 'rgba(255,190,110,.5)'); a.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = a; g.fillRect(0, 0, W, H); } }), 56, 5, 0, -19, { a: 0.5, order: 1 });
  // доски с играми
  const spots = boardSpots(GAMES.length), ring = canvasTex(256, 256, (g) => { const k = chalk(g, '#fff6dc', 7, 3); k.arc(128, 128, 112); g.setLineDash([16, 14]); k.arc(128, 128, 90); k.crumbs(256, 256); }, { keep: true }), boards = spots.map((s, i) => { const nx = Math.sin(s.ry), nz = Math.cos(s.ry); easel(scene, s.x - nx * 0.8, s.z - nz * 0.8, s.ry, boardTex(GAMES[i], i)); const m = decal(scene, ring, 2.9, 2.9, s.x + nx * 0.25, s.z + nz * 0.25, { ry: i, order: 1 }); m.material.emissive = new THREE.Color('#ffdf9a'); m.material.emissiveMap = ring; const arc = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.3, 48, 1, 0, 0.01).rotateX(-Math.PI / 2), glow('#ffcf5a', 2.4, { transparent: true })); arc.position.set(m.position.x, 0.02, m.position.z); scene.add(arc); return { m, arc, k: 0 }; });
  const mv = new Movers(scene, c.objs, (k, n) => k === 'cone' ? coneMovers(scene, n) : put(scene, { football: 'football', box: 'cardboard_box_01', tyre: 'old_tyre' }[k], Array.from({ length: n }, () => M4(0, -50, 0)), { dyn: true, mid: true, fit: { football: [1, 0.68], box: [0, 0.74], tyre: [0, 0.84] }[k] }));
  // пьедестал после кубка
  let pod; if (c.podium) { pod = new Batch(); [[0, 1.3, '#f2c33d', '1'], [-2.1, 0.9, '#c9ced6', '2'], [2.1, 0.6, '#c98a4b', '3']].forEach(([x, h, col, n]) => { pod.box(mat('planks'), x, h / 2, 2, 2, h, 1.8, { r: 0.03, c: '#d9a066' }); pod.box(flat(col, { metalness: 0.7, roughness: 0.3 }), x, h + 0.02, 2, 2.06, 0.08, 1.86, { r: 0.02 }); mesh(scene, new THREE.PlaneGeometry(0.8, 0.5), patch(new THREE.MeshStandardMaterial({ map: textTex(n, { w: 128, h: 80, size: 72, font: 'Fira Sans Extra Condensed', c: col }), transparent: true })), x, h / 2, 2.91, { cast: false }); }); pod.build(scene); for (const [x, h] of [[0, 1.3], [-2.1, 0.9], [2.1, 0.6]]) { c.ph.box(x, h / 2, 2, 2, h, 1.8); } }
  // птицы над двором
  const birds = Array.from({ length: 7 }, (_, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0, 0, 0.16, 0, 0, -0.12, 0.5, 0, 0, 0, 0, 0.16, 0, 0, -0.12], 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#2b2a2e', side: THREE.DoubleSide })); scene.add(m); return m; }); let t = 0, cf = 0;
  return {
    update(dt) {
      t += dt; mv.update(c.objs); const { v = [], pk = -1, hl = 0 } = c.s.g; boards.forEach((q, i) => { const on = (v[i] ?? 0) > 0, k = (q.k += ((on ? 1 : 0) - q.k) * Math.min(1, dt * 8)); q.m.material.emissiveIntensity = 0.12 + 0.05 * Math.sin(t * 2 + i) + k * 0.9; q.m.rotation.y = i + t * 0.25 * k; const a = pk === i ? hl : 0; q.arc.visible = a > 0.01; if (q.arc.visible && Math.abs((q.a ?? 0) - a) > 0.008) { q.a = a; q.arc.geometry.dispose(); q.arc.geometry = new THREE.RingGeometry(1.12, 1.3, 48, 1, -Math.PI / 2, Math.PI * 2 * a).rotateX(-Math.PI / 2); } });
      birds.forEach((m, i) => { const a = t * 0.13 + i * 0.12, R = 27 + (i % 3) * 2; m.position.set(Math.cos(a) * R, 17 + Math.sin(t * 0.5 + i) * 1.2 + (i % 2), Math.sin(a) * R - 8); m.rotation.y = -a; const w = Math.sin(t * 9 + i * 2) * 0.32, p = m.geometry.attributes.position; p.setY(0, w); p.setY(3, w); p.needsUpdate = true; });
      if (c.podium && (cf -= dt) < 0) { cf = 1.1; fx.confetti((Math.random() - 0.5) * 8, 4.5, 1 + Math.random() * 3, 40); }
    },
    demo(A, B, time) { const q = time * 0.05; A.set(Math.sin(q) * 15 + 4, 4.6 + Math.sin(q * 1.7) * 1.2, 15 + Math.cos(q * 1.3) * 3); B.set(Math.sin(q) * 3 - 4, 3.6, -14); return 44; },
    /** пьедестал после кубка */
    stand(A, B, time, asp) { const tall = asp < 1; /* на вертикальном экране шире угол, а не дальше камера: сзади деревья */ A.set(Math.sin(time * 0.25) * (tall ? 1.5 : 3), 3.4, tall ? 1 + 6 / asp : 11.5 * Math.max(1, 1.3 / asp)); B.set(0, 2.1, 1); return tall ? 62 : 42; },
    ev(m) { if (m.k === 'kick') { c.play('kick', 0.8); fx.dust(m.x, 0, m.z, 5); } },
  };
};
/** сетка ворот: клетки из линий, назад и вниз */
export function net(scene, a, b, depth, mir = 1, axis = 0) {
  const P = [], [x0, , z0] = a, [x1, h, z1] = b, n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.16), v = Math.round(h / 0.16), dx = (x1 - x0) / n, dz = (z1 - z0) / n, L = Math.hypot(dx, dz), bx = (-dz / L) * depth * mir, bz = (dx / L) * depth * mir, q = (i, k) => { const u = k / v, s = Math.pow(1 - u, 0.6); return [x0 + dx * i + bx * (0.35 + 0.65 * s), h * u, z0 + dz * i + bz * (0.35 + 0.65 * s)]; };
  for (let i = 0; i <= n; i++) for (let k = 0; k < v; k++) P.push(...q(i, k), ...q(i, k + 1)); for (let k = 0; k <= v; k++) for (let i = 0; i < n; i++) P.push(...q(i, k), ...q(i + 1, k));
  for (const i of [0, n]) for (let k = 0; k <= v; k++) { const t = q(i, k); P.push(x0 + dx * i, h * (k / v), z0 + dz * i, ...t); } for (let i = 0; i <= n; i++) P.push(x0 + dx * i, h, z0 + dz * i, ...q(i, v));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.LineSegments(g, patch(new THREE.LineBasicMaterial({ color: '#f2f0e8', transparent: true, opacity: 0.55 }))); scene.add(m); return m;
}
