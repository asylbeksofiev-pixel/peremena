import { WALK, walk, dash, dashHits } from '../sim/phys.js';
export const TOP_Y = 1.6;
export const RINGS = [{ r0: 3.5, r1: 5.4, n: 10, at: 42 }, { r0: 5.4, r1: 7.4, n: 14, at: 18 }];
/** точки куска кольца: из них делается и коллайдер, и картинка, и обломок */
export function sector(id, grow = 0) {
  let i = id, ring = RINGS[1];
  if (i >= ring.n) { i -= ring.n; ring = RINGS[0]; }
  const s = (Math.PI * 2) / ring.n, a0 = i * s + 0.004, a1 = (i + 1) * s - 0.004;
  return { ...ring, a0, a1, mid: (a0 + a1) / 2, y0: TOP_Y - 0.55 - grow, y1: TOP_Y };
}
const COUNT = RINGS[0].n + RINGS[1].n;
export default {
  id: 'sumo', name: 'Сумо', rule: 'Вытолкни всех с помоста и останься последним.',
  how: ['Подбеги к сопернику и жми рывок: он отлетит.', 'Упал с помоста: ждёшь следующий раунд.', 'Края помоста осыпаются, держись ближе к середине.'], rounds: 3, act: 'Рывок', dp: 9.5, time: 80, walk: { ...WALK, jump: 0, speed: 5.4, acc: 34 },
  cam: { pos: [0, 11.5, 14.5], look: [0, 0.6, 0.6], fov: 42 },
  arena(ph) {
    ph.box(0, -0.5, 0, 60, 1, 60);
    ph.cyl(0, TOP_Y / 2, 0, RINGS[0].r0, TOP_Y);
    for (let id = 0; id < COUNT; id++) {
      const s = sector(id), pts = [];
      for (const y of [s.y0, s.y1]) for (const r of [s.r0, s.r1]) for (let k = 0; k <= 3; k++) { const a = s.a0 + ((s.a1 - s.a0) * k) / 3; pts.push(Math.cos(a) * r, y, Math.sin(a) * r); }
      ph.hull(new Float32Array(pts), { part: id });
    }
  },
  start(g) { g.ring(5, TOP_Y); g.st.s = new Array(COUNT).fill(0); g.st.next = 0; },
  tick(g, dt) {
    for (const p of g.live) {
      if (dash(p, p.inp, 9.5)) g.ev('dash', { id: p.id });
      walk(g.ph, p, p.inp, dt, this.walk);
      if (p.b.translation().y < TOP_Y + 0.2) g.out(p, 'fall');
    }
    dashHits(g, 9.5);
    // внешнее кольцо сыплется с 18-й секунды, внутреннее с 42-й: кусок сначала дрожит, потом падает
    const s = g.st.s, ring = g.t > RINGS[0].at ? 0 : g.t > RINGS[1].at ? 1 : -1;
    g.st.next -= dt;
    if (ring >= 0 && g.st.next <= 0) {
      g.st.next = 0.95;
      const from = ring ? 0 : RINGS[1].n, n = RINGS[ring].n, free = [];
      for (let i = 0; i < RINGS[1].n + (ring ? 0 : n); i++) if (!s[i]) free.push(i);
      if (free.length) { const i = free[(g.rnd() * free.length) | 0]; s[i] = 1; (g.st.fall ??= []).push([i, g.t + 1.4]); g.ev('crack', { i }); }
    }
    while (g.st.fall?.length && g.st.fall[0][1] < g.t) { const [i] = g.st.fall.shift(); s[i] = 2; g.ph.cut(i); g.ev('drop', { i }); }
    if (g.live.length <= 1) g.finish(); else if (g.t > this.time) g.finish((p) => (p.alive ? 1e6 : p.outT)); // устояли до конца: место общее
  },
  snap: (g) => ({ s: g.st.s.join('') }),
  parts: (st) => [...(st.s ?? '')].flatMap((c, i) => (c === '2' ? [i] : [])),
  bot(g, p) {
    const t = p.b.translation(), r = Math.hypot(t.x, t.z), safe = g.t > RINGS[0].at - 3 ? 3 : g.t > RINGS[1].at - 3 ? 4.9 : 6.8;
    if (r > safe - 0.9) return { x: -t.x / r, z: -t.z / r, press: false };
    const q = g.near(p); if (!q) return { x: -t.x * 0.3, z: -t.z * 0.3, press: false };
    const u = q.b.translation(), v = q.b.linvel(), dx = u.x + v.x * 0.15 - t.x, dz = u.z + v.z * 0.15 - t.z, l = Math.hypot(dx, dz) || 1;
    // бьёт, только если жертва ближе к краю, чем он сам
    return { x: dx / l, z: dz / l, press: l < 2.6 && Math.hypot(u.x, u.z) > r - 0.6 && g.rnd() < 0.07 };
  },
};
