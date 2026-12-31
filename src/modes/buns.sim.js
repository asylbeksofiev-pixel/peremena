import { WALK, walk, dash, dashHits, clamp } from '../sim/phys.js';
export const W = 18, D = 12, KINDS = { b: 1, g: 3, o: -2 }; // булочка, золотая, лук
export default {
  id: 'buns', doze: 0.5, name: 'Булочки', rule: 'Собери больше булочек, чем другие, за 50 секунд.',
  how: ['Обычная булочка даёт 1 очко, золотая 3.', 'Лук отнимает 2 очка, обходи его.', 'Врежься рывком: соперник выронит две булочки.'], act: 'Рывок', dp: 9, time: 50, walk: { ...WALK, jump: 0 },
  cam: { pos: [0, 13.2, 12.8], look: [0, 0, 0.7], fov: 43 },
  arena(ph) {
    ph.box(0, -0.5, 0, W + 8, 1, D + 8);
    for (const s of [-1, 1]) { ph.box((s * (W + 1)) / 2, 3, 0, 1, 12, D + 3, { e: 0.5 }); ph.box(0, 3, (s * (D + 1)) / 2, W + 3, 12, 1, { e: 0.5 }); }
    for (const [x, z] of [[-6.2, -3.4], [6.2, -3.4], [-6.2, 3.4], [6.2, 3.4]]) ph.box(x, 0.38, z, 2.4, 0.76, 1);
  },
  start(g) { g.ring(4, 0); g.st.it = []; g.st.id = 0; g.st.n = 0.2; },
  spawn1(g, k, x, y, z, v) {
    const b = g.ph.body(x, y, z, { lin: 0.15, ang: 0.8 });
    g.ph.add(g.ph.R.ColliderDesc.ball(0.3), 0, 0, 0, { body: b, layer: g.PROP, mass: 0.6, e: 0.45, f: 1 });
    if (v) b.setLinvel(v, true);
    g.st.it.push({ i: ++g.st.id, k, b, t: g.t });
  },
  tick(g, dt) {
    const s = g.st;
    if ((s.n -= dt) <= 0 && s.it.length < 26) { s.n = Math.max(0.16, 0.5 - g.t * 0.006) * (4 / (g.ps.length + 2)) * 1.3; const r = g.rnd(); this.spawn1(g, r < 0.1 ? 'g' : r < 0.32 ? 'o' : 'b', (g.rnd() - 0.5) * (W - 2), 8 + g.rnd() * 2, (g.rnd() - 0.5) * (D - 2)); }
    for (const p of g.live) {
      if (dash(p, p.inp, 9)) g.ev('dash', { id: p.id });
      walk(g.ph, p, p.inp, dt, this.walk);
      const t = p.b.translation();
      for (const a of s.it) {
        const u = a.b.translation();
        if (a.gone || g.t - a.t < 0.5 || (u.x - t.x) ** 2 + (u.z - t.z) ** 2 > 0.72 || Math.abs(u.y - t.y) > 1.2) continue;
        a.gone = true; p.score = Math.max(0, p.score + KINDS[a.k]); if (a.k === 'o') p.stun = 0.35;
        g.ev('eat', { x: u.x, y: u.y, z: u.z, kind: a.k, id: p.id });
      }
    }
    dashHits(g, 8, (p, q) => { for (let i = 0; i < 2 && q.score > 0; i++) { q.score--; const t = q.b.translation(); this.spawn1(g, 'b', t.x, t.y + 1.2, t.z, { x: (g.rnd() - 0.5) * 7, y: 6, z: (g.rnd() - 0.5) * 7 }); } });
    s.it = s.it.filter((a) => { const dead = a.gone || g.t - a.t > 11; if (dead) g.ph.w.removeRigidBody(a.b); return !dead; });
    if (g.t > this.time) g.finish((p) => p.score, (p) => String(p.score));
  },
  snap: (g) => ({ it: g.st.it.map((a) => { const t = a.b.translation(); return [a.i, a.k, +t.x.toFixed(2), +t.y.toFixed(2), +t.z.toFixed(2)]; }) }),
  bot(g, p) {
    const t = p.b.translation(); let x = 0, z = 0, best = -1e9, tx = 0, tz = 0;
    for (const a of g.st.it) { const u = a.b.translation(), dx = u.x - t.x, dz = u.z - t.z, l = Math.hypot(dx, dz); if (a.k === 'o') { if (l < 1.6 && u.y < 2) { x -= (dx / l) * 1.2; z -= (dz / l) * 1.2; } continue; } const s = KINDS[a.k] * 3 - l - u.y * 0.35; if (s > best) { best = s; tx = dx; tz = dz; } }
    if (best > -1e8) { const l = Math.hypot(tx, tz) || 1; x += tx / l; z += tz / l; }
    for (const [ox, oz] of [[-6.2, -3.4], [6.2, -3.4], [-6.2, 3.4], [6.2, 3.4]]) { const dx = t.x - ox, dz = t.z - oz; if (Math.abs(dx) < 1.9 && Math.abs(dz) < 1.2) { x += Math.sign(dx) * 0.6; z += Math.sign(dz) * 0.8; } }
    const l = Math.hypot(x, z) || 1, q = g.near(p), u = q?.b.translation();
    return { x: x / Math.max(1, l), z: z / Math.max(1, l), press: !!u && q.score > 2 && Math.hypot(u.x - t.x, u.z - t.z) < 2.2 && g.rnd() < 0.03 };
  },
};
