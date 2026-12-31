import { LAYER, WALK, walk, dash, dashHits, fell, clamp } from '../sim/phys.js';
export const W = 32, D = 22, TALL = 7, C = 0.5, NX = W / C, NZ = D / C; // оранжерея и клетка
/** столы, аквариум и грядки: [x, z, ширина, высота, глубина] */
export const TABLES = [[-8.5, -4.5], [8.5, -4.5], [-8.5, 4.8], [8.5, 4.8]], TANK = [0, 0.2, 4.4, 1.9, 1.5];
/** клетки, которые не закрасить: на них стоит аквариум */
const free = (() => { let n = 0; for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) if (Math.abs((i + 0.5) * C - W / 2 - TANK[0]) > TANK[2] / 2 || Math.abs((k + 0.5) * C - D / 2 - TANK[1]) > TANK[4] / 2) n++; return n; })();
/** пол одной строкой: знак и сколько раз подряд; вчетверо короче, чем как есть */
export const pack = (c) => { let o = ''; for (let i = 0; i < c.length; ) { let n = 1; while (n < 80 && c[i + n] === c[i]) n++; o += c[i] + String.fromCharCode(40 + n); i += n; } return o; };
export const unpack = (o) => { let s = ''; for (let i = 0; i < o.length; i += 2) s += o[i].repeat(o.charCodeAt(i + 1) - 40); return s; };
export default {
  id: 'paint', name: 'Малярка', rule: 'Урок ИЗО в оранжерее. Закрась больше пола, чем другие, за минуту.',
  how: ['Краска ложится сама там, где ты бежишь, и перекрывает чужую.', 'Добеги до ведра: получится большая клякса твоего цвета.', 'Врежься рывком: соперник упадёт на две секунды.'], act2: 'Рывок', dp: 10.5, time: 60, walk: { ...WALK, jump: 7.6, speed: 6.8 }, cam: {},
  arena(ph) {
    ph.room(W, D, TALL); const [x, z, w, h, d] = TANK; ph.box(x, h / 2, z, w, h, d);
    for (const [a, b] of TABLES) ph.cyl(a, 0.38, b, 1.15, 0.76);
  },
  start(g) {
    for (const [x, z] of TABLES) for (let i = 0; i < 3; i++) { const a = i * 2.09 + x, b = g.ph.body(x + Math.cos(a) * 1.9, 0.26, z + Math.sin(a) * 1.9, { lin: 1.4, ang: 1.6 }); g.ph.add(g.ph.R.ColliderDesc.cylinder(0.22, 0.42), 0, 0, 0, { body: b, layer: LAYER.prop, mass: 9, f: 0.8 }); g.objs.push({ k: 'pouf', b }); }
    g.ring(6.4, 0); g.st.c = new Array(NX * NZ).fill('.'); g.st.b = null; g.st.bt = 5; g.ps.forEach((p, i) => (p.ch = String(i))); },
  blot(g, p, x, z, r) {
    const c = g.st.c, i0 = clamp(Math.floor((x - r + W / 2) / C), 0, NX - 1), i1 = clamp(Math.floor((x + r + W / 2) / C), 0, NX - 1);
    const k0 = clamp(Math.floor((z - r + D / 2) / C), 0, NZ - 1), k1 = clamp(Math.floor((z + r + D / 2) / C), 0, NZ - 1);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) if (((i + 0.5) * C - W / 2 - x) ** 2 + ((k + 0.5) * C - D / 2 - z) ** 2 < r * r) c[k * NX + i] = p.ch;
  },
  tick(g, dt) {
    for (const p of g.live) {
      if (dash(p, p.inp, 10.5)) g.ev('dash', { id: p.id });
      walk(g.ph, p, p.inp, dt, this.walk);
      const t = p.b.translation();
      this.blot(g, p, t.x + Math.sin(p.yaw) * 0.45, t.z + Math.cos(p.yaw) * 0.45, 0.72);
      const b = g.st.b;
      if (b && (b[0] - t.x) ** 2 + (b[1] - t.z) ** 2 < 1) { this.blot(g, p, b[0], b[1], 3.6); g.ev('splat', { x: b[0], z: b[1], id: p.id }); g.st.b = null; g.st.bt = 6; }
    }
    dashHits(g, 8, (p, q) => fell(q));
    if (!g.st.b && (g.st.bt -= dt) <= 0) { const x = (g.rnd() - 0.5) * (W - 5), z = (g.rnd() < 0.5 ? -1 : 1) * (2.2 + g.rnd() * (D / 2 - 4.4)); if (TABLES.every(([a, b]) => Math.hypot(a - x, b - z) > 2)) g.st.b = [+x.toFixed(1), +z.toFixed(1)]; }
    const n = {}; for (const ch of g.st.c) n[ch] = (n[ch] ?? 0) + 1;
    for (const p of g.ps) p.score = Math.round(((n[p.ch] ?? 0) / free) * 100);
    if (g.t > this.time) g.finish((p) => n[p.ch] ?? 0, (p) => p.score + '%');
  },
  // сетка тяжёлая, поэтому шлём её каждый третий снимок
  snap: (g) => ({ b: g.st.b, ...(g.snaps % 3 ? {} : { c: pack(g.st.c) }) }),
  bot(g, p, dt) {
    const a = p.ai, t = p.b.translation(); a.t = (a.t ?? 0) - dt;
    if (a.t <= 0) {
      a.t = 0.6 + g.rnd() * 0.9; let best = -1;
      for (let k = 0; k < 9; k++) {
        const x = (g.rnd() - 0.5) * (W - 2), z = (g.rnd() - 0.5) * (D - 2); let n = 0;
        for (let q = 0; q < 6; q++) { const u = q / 6, i = Math.floor((t.x + (x - t.x) * u + W / 2) / C), j = Math.floor((t.z + (z - t.z) * u + D / 2) / C); if (g.st.c[clamp(j, 0, NZ - 1) * NX + clamp(i, 0, NX - 1)] !== p.ch) n++; }
        const s = n - Math.hypot(x - t.x, z - t.z) * 0.12; if (s > best) { best = s; a.x = x; a.z = z; }
      }
      if (g.st.b && Math.hypot(g.st.b[0] - t.x, g.st.b[1] - t.z) < 7) [a.x, a.z] = g.st.b;
    }
    const dx = a.x - t.x, dz = a.z - t.z, l = Math.hypot(dx, dz) || 1, v = p.b.linvel(); if (l < 0.6 || Math.hypot(v.x, v.z) < 0.5) a.t = Math.min(a.t, 0.2);
    return { x: dx / l, z: dz / l, act: l > 4 && g.rnd() < 0.02 };
  },
};
