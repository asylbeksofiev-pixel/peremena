// Футбол: площадка за школой.
import { THREE, patch } from './engine.js';
import { Batch, M4, box, canvasTex, cyl, flat, ground, mat, mesh, put, trees } from './kit.js';
import { Movers, blocks, decal, fence, leaves, puddles } from './common.js';
import { net, school } from './hub.js';
import { D, GH, GW, W } from '../modes/ball.sim.js';
import { rng } from '../sim/phys.js';
export const TEAM = ['#e5484d', '#2f7de1'];
export default {
  mood: { sun: [-0.6, 0.55, 0.6], sunCol: '#ffd2a0', sunI: 4.4, env: 0.6, fog: '#c9bba8', fogR: [30, 130], fogY: 0.09, span: 17, at: [0, 0, 0], skyTint: '#ffeedd' },
  build(c) {
    const { scene, fx } = c, b = new Batch(); ground(scene, mat('asphalt', { gain: 1.5, n: 0.7 }), 70, 60, -0.02); ground(scene, mat('grass', { size: 2, roughness: 0.95, color: '#a9d47c' }), W, D, 0); const sch = school(scene); sch.position.z = 1.2;
    // полосы стрижки и разметка
    decal(scene, canvasTex(1040, 640, (g, w, h) => { for (let i = 0; i < 13; i += 2) { g.fillStyle = 'rgba(20,50,10,.16)'; g.fillRect(i * 80, 0, 80, h); } g.strokeStyle = '#f5f3e8'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); g.beginPath(); g.moveTo(w / 2, 14); g.lineTo(w / 2, h - 14); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 96, 0, 7); g.stroke(); g.fillStyle = '#f5f3e8'; g.beginPath(); g.arc(w / 2, h / 2, 9, 0, 7); g.fill(); for (const s of [0, 1]) { g.strokeRect(s ? w - 14 - 150 : 14, h / 2 - 160, 150, 320); g.beginPath(); g.arc(s ? w - 164 : 164, h / 2, 60, s ? 2.0 : -1.14, s ? 4.28 : 1.14); g.stroke(); } g.globalCompositeOperation = 'destination-out'; const r = rng(3); for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.6})`; g.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 3); } }), W, D, 0, 0, { rough: 0.9 });
    // борта: крашеные доски со стойками
    const wd = mat('planks', { size: 1 }), side = (x, z, len, ry, cs) => { const n = Math.round(len / 2.2); for (let i = 0; i < n; i++) { const m = M4(x, 0, z, ry).multiply(M4((i - (n - 1) / 2) * (len / n), 0, 0)), q = (a) => m.clone().multiply(a); for (let k = 0; k < 3; k++) b.add(wd, box(len / n - 0.02, 0.29, 0.05), q(M4(0, 0.2 + k * 0.31, 0)), { c: k === 1 ? '#f4ead2' : cs }); b.add(flat('#5b636b', { metalness: 0.6, roughness: 0.4 }), box(0.08, 1.05, 0.08), q(M4(len / n / 2, 0.52, -0.07))); } };
    side(0, -D / 2 - 0.06, W, 0, '#6b9ad6'); for (const s of [-1, 1]) for (const k of [-1, 1]) side(s * (W / 2 + 0.06), (k * (D / 2 + GW / 2)) / 2, D / 2 - GW / 2, -s * Math.PI / 2, s < 0 ? '#e07a70' : '#6b9ad6'); for (let i = 0; i < 12; i++) b.box(wd, -W / 2 + 1.1 + i * 2.17, 0.12, D / 2 + 0.06, 2.1, 0.24, 0.08, { c: i % 2 ? '#f4ead2' : '#6b9ad6' });
    for (const s of [-1, 1]) { const x = s * W / 2, post = flat(TEAM[s < 0 ? 0 : 1], { roughness: 0.35 }); /* ворота цвета того, кто их защищает */ for (const k of [-1, 1]) b.add(post, cyl(0.075, 0.075, GH, 16), M4(x, GH / 2, (k * GW) / 2)); b.add(post, cyl(0.075, 0.075, GW + 0.15, 16).rotateX(Math.PI / 2), M4(x, GH, 0)); net(scene, [x, 0, -GW / 2], [x, GH, GW / 2], 1.7, s < 0 ? 1 : -1); ground(scene, mat('grass', { size: 2 }), 2.4, GW + 0.6, 0.001, s * (W / 2 + 1.2), 0); }
    // табло, прожекторы, скамейки
    b.box(flat('#1c2a30'), 0, 3.5, -D / 2 - 1.7, 4.4, 1.7, 0.18, { r: 0.04 }); for (const s of [-1, 1]) b.box(flat('#5b636b', { metalness: 0.6, roughness: 0.4 }), s * 1.7, 1.4, -D / 2 - 1.75, 0.12, 2.8, 0.12); const sc = document.createElement('canvas'); sc.width = 512; sc.height = 190; const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace; mesh(scene, new THREE.PlaneGeometry(4.2, 1.5), patch(new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color(1.6, 1.6, 1.6) })), 0, 3.5, -D / 2 - 1.6, { cast: false }); let shown = ''; const board = (s) => { if (s === shown) return; shown = s; const g = sc.getContext('2d'), [a, d] = s.split(','); g.fillStyle = '#0c1417'; g.fillRect(0, 0, 512, 190); g.font = '800 150px "Golos Text"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff6a5c'; g.fillText(a, 130, 104); g.fillStyle = '#5aa8ff'; g.fillText(d, 382, 104); g.fillStyle = '#ffe08a'; g.fillText(':', 256, 92); st.needsUpdate = true; };
    fence(b, -24, 12.5, -24, -17); fence(b, 24, -17, 24, 12.5); b.build(scene); put(scene, 'painted_wooden_bench', [[-7, -9.7], [-4.6, -9.7], [4.6, -9.7], [7, -9.7]].map(([x, z]) => M4(x, 0, z)), { fit: [0, 1.9] }); put(scene, 'street_lamp_01', [M4(-16, 0, -9.5), M4(16, 0, -9.5, Math.PI)], { fit: [1, 5] }); put(scene, 'plastic_crate_02', [M4(9.4, 0, -9.6, 0.3)], { fit: [1, 0.34] }); trees(scene, [[-20, -12, 1.1], [20, -13, 1.2], [-19, 3, 1.1], [19.5, 4, 1], [-20, 13, 1.2], [21, 14, 1.1], [-12, -14, 0.9], [12, -14, 0.95]]); leaves(scene, 260, (q) => [(q() - 0.5) * 44, -9 - q() * 5]); puddles(scene, [[-15.5, -3, 2.6, 1], [15.6, 4.5, 2.4, 2]]); blocks(scene, [[60, 0, 40, 9, -Math.PI / 2, '#cdd0cf'], [-60, 0, 40, 9, Math.PI / 2, '#d8c3a6']]);
    const mv = new Movers(scene, c.objs, (k, n) => put(scene, 'football', [M4(0, -50, 0)], { dyn: true, mid: true, fit: [1, 0.8] })); let t = 0;
    const team = (p) => +(c.s.g.tm?.[c.idx(p.id)] ?? 0);
    return {
      dust: '#a9b27a', look: (p) => ({ ...p.look, top: 'tee', topColor: TEAM[team(p)], tie: false }),
      update(dt) { t += dt; mv.update(c.objs); board((c.s.g.s ?? [0, 0]).join(',')); const o = c.objs[0]; if (o?.buf) { const v = Math.hypot(o.x - (o.px ?? o.x), o.z - (o.pz ?? o.z)) / Math.max(dt, 0.001); if (v > 11) fx.burst(o.x, o.y, o.z, { n: 1, c: '#fff', sp: 0.1, up: 0, size: 0.5, life: 0.22, a: 0.3, grow: 0.3 }); o.px = o.x; o.pz = o.z; } for (const a of c.actors.values()) if (a.ring && !a.team) { a.team = 1; } },
      ev(m) {
        if (m.k === 'kick') { c.play('kick', m.f); fx.burst(m.x, 0.1, m.z, { n: 8, c: ['#6f8a3a', '#8aa04a', '#5a4a30'], sp: 2.2, up: 2.4, size: 0.1, life: 0.5, g: 9, kind: 1, a: 1 }); if (c.mine(m.id)) c.eng.shake(0.18); }
        if (m.k === 'goal') { c.play('goal'); c.eng.shake(0.7); c.big('Гол!'); const k = TEAM[m.tm]; for (const z of [-2, 0, 2]) fx.confetti(m.x * 0.94, 1.6, z, 34, [k, k, '#f6f3e8', '#f2b01e']); for (const [id, a] of c.actors) if (+(c.s.g.tm?.[c.idx(id)]) === m.tm) a.dance = 2.2; } if (m.k === 'whistle') c.play('whistle');
      },
    };
  },
};
