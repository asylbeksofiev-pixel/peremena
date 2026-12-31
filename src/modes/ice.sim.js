import { WALK, walk, wrap } from '../sim/phys.js';
export const HEX = 1.12, ICE_Y = 0; // радиус шестиугольника и верх льда
export const TILES = (() => {
  const a = [], N = 5;
  for (let q = -N; q <= N; q++) for (let r = Math.max(-N, -q - N); r <= Math.min(N, -q + N); r++) a.push([HEX * 1.5 * q * 1.02, HEX * Math.sqrt(3) * (r + q / 2) * 1.02]);
  return a;
})();
export default {
  id: 'ice', name: 'Тонкий лёд', rule: 'Не провались под лёд. Побеждает тот, кто продержится дольше.',
  how: ['Не стой на месте: на третьей трещине плитка падает.', 'Через дыру можно перепрыгнуть.', 'Потом лёд начнёт лопаться и сам.'], rounds: 2, act: 'Прыжок', time: 80, walk: { ...WALK, speed: 6.4, acc: 17, air: 9, jump: 8 },
  cam: { pos: [0, 14.5, 13.5], look: [0, 0, 0.9], fov: 44 },
  arena(ph) {
    TILES.forEach(([x, z], i) => {
      const pts = [];
      for (const y of [-0.35, 0]) for (let k = 0; k < 6; k++) pts.push(x + Math.cos((k * Math.PI) / 3) * HEX, y, z + Math.sin((k * Math.PI) / 3) * HEX);
      ph.hull(new Float32Array(pts), { part: i, f: 0.02 });
    });
  },
  start(g) { g.ring(5.2, ICE_Y); g.st.h = new Array(TILES.length).fill(0); g.st.w = new Array(TILES.length).fill(0); },
  tile(x, z) { let b = -1, d = HEX * HEX * 0.95; TILES.forEach((t, i) => { const e = (t[0] - x) ** 2 + (t[1] - z) ** 2; if (e < d) { d = e; b = i; } }); return b; },
  hurt(g, i, n) {
    const h = g.st.h; if (i < 0 || h[i] >= 3) return;
    h[i] = Math.min(3, h[i] + n);
    if (h[i] === 3) { g.ph.cut(i); g.ev('drop', { i }); } else g.ev('crack', { i });
  },
  tick(g, dt) {
    for (const p of g.live) {
      walk(g.ph, p, p.inp, dt, this.walk);
      const t = p.b.translation();
      if (p.on) {
        const i = this.tile(t.x, t.z);
        if (p.land > 4) this.hurt(g, i, 1);
        if (i >= 0) { g.st.w[i] += dt; if (g.st.w[i] > 0.42) { g.st.w[i] = 0; this.hurt(g, i, 1); } }
      }
      if (t.y < -0.9) g.out(p, 'water');
    }
    g.st.r = (g.st.r ?? 12) - dt; // со временем лёд лопается сам
    if (g.st.r <= 0) { g.st.r = Math.max(0.25, 1.5 - g.t * 0.02); this.hurt(g, (g.rnd() * TILES.length) | 0, 1); }
    if (g.live.length <= 1) g.finish();
  },
  snap: (g) => ({ h: g.st.h.join('') }),
  parts: (st) => [...(st.h ?? '')].flatMap((c, i) => (c === '3' ? [i] : [])),
  bot(g, p, dt) {
    const a = p.ai, t = p.b.translation(), h = g.st.h, now = this.tile(t.x, t.z);
    a.t = (a.t ?? 0) - dt;
    if (a.t <= 0 || h[a.to] >= 2) {
      a.t = 0.5 + g.rnd() * 0.5;
      let best = -1, score = 1e9;
      TILES.forEach(([x, z], i) => {
        if (h[i] >= 3 || i === now) return;
        const d = Math.hypot(x - t.x, z - t.z); if (d < 1.2 || d > 5) return;
        const turn = Math.abs(wrap(Math.atan2(x - t.x, z - t.z) - p.yaw));
        const s = h[i] * 3 + d * 0.5 + turn * 0.7 + Math.hypot(x, z) * 0.12 + g.rnd() * 2.2;
        if (s < score) { score = s; best = i; }
      });
      a.to = best;
    }
    if (a.to < 0 || a.to === undefined) return { x: 0, z: 0, press: g.rnd() < 0.05 };
    const [x, z] = TILES[a.to], dx = x - t.x, dz = z - t.z, l = Math.hypot(dx, dz) || 1, v = p.b.linvel();
    const ahead = this.tile(t.x + (dx / l) * 1.3, t.z + (dz / l) * 1.3), hole = ahead < 0 || h[ahead] >= 3;
    return { x: (dx / l) * 1.2 - v.x * 0.05, z: (dz / l) * 1.2 - v.z * 0.05, press: hole && p.on && g.rnd() < 0.5 };
  },
};
