import { WALK, walk, dash, dashHits, clamp } from '../sim/phys.js';
export const W = 22, D = 14, C = 0.5, NX = W / C, NZ = D / C; // зал и клетка
export default {
  id: 'paint', name: 'Малярка', rule: 'Закрась больше пола, чем другие, за 45 секунд.',
  how: ['Краска ложится сама там, где ты бежишь, и перекрывает чужую.', 'Добеги до ведра: получится большая клякса твоего цвета.', 'Рывком можно оттолкнуть соперника.'], act: 'Рывок', dp: 10.5, time: 45, walk: { ...WALK, jump: 0, speed: 6.4 },
  cam: { pos: [0, 15.5, 13], look: [0, 0, 0.6], fov: 46 },
  arena(ph) {
    ph.box(0, -0.5, 0, W + 8, 1, D + 8);
    for (const s of [-1, 1]) { ph.box((s * (W + 1)) / 2, 1.5, 0, 1, 5, D + 3); ph.box(0, 1.5, (s * (D + 1)) / 2, W + 3, 5, 1); }
  },
  start(g) { g.ring(4.6, 0); g.st.c = new Array(NX * NZ).fill('.'); g.st.b = null; g.st.bt = 5; g.ps.forEach((p, i) => (p.ch = String(i))); },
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
      if (b && (b[0] - t.x) ** 2 + (b[1] - t.z) ** 2 < 1) { this.blot(g, p, b[0], b[1], 3.1); g.ev('splat', { x: b[0], z: b[1], id: p.id }); g.st.b = null; g.st.bt = 6; }
    }
    dashHits(g, 8);
    if (!g.st.b && (g.st.bt -= dt) <= 0) g.st.b = [+((g.rnd() - 0.5) * (W - 4)).toFixed(1), +((g.rnd() - 0.5) * (D - 4)).toFixed(1)];
    const n = {}; for (const ch of g.st.c) n[ch] = (n[ch] ?? 0) + 1;
    for (const p of g.ps) p.score = Math.round(((n[p.ch] ?? 0) / (NX * NZ)) * 100);
    if (g.t > this.time) g.finish((p) => n[p.ch] ?? 0, (p) => p.score + '%');
  },
  // сетка тяжёлая, поэтому шлём её каждый третий снимок
  snap: (g) => ({ b: g.st.b, ...(g.snaps % 3 ? {} : { c: g.st.c.join('') }) }),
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
    const dx = a.x - t.x, dz = a.z - t.z, l = Math.hypot(dx, dz) || 1; if (l < 0.6) a.t = 0;
    return { x: dx / l, z: dz / l, press: l > 4 && g.rnd() < 0.02 };
  },
};
