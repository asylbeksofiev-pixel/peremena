import { WALK, walk, dash, dashHits, knock, clamp } from '../sim/phys.js';
export const W = 18, D = 12;
export const DESKS = [-5.6, 0, 5.6].flatMap((x) => [-3.3, 0.4, 4.1].map((z) => [x, z])).filter(([x, z]) => x || z !== 0.4);
export default {
  id: 'potato', name: 'Горячая картошка', rule: 'Не останься с картошкой в руках, когда она лопнет.',
  how: ['Картошка у тебя? Догони любого и коснись: она перейдёт к нему.', 'У кого лопнула, тот выбыл. Последний побеждает.', 'Чем чаще она мигает, тем меньше времени.'], act: 'Рывок', dp: 9, time: 120, walk: { ...WALK, jump: 0 },
  cam: { pos: [0, 13.8, 12.5], look: [0, 0, 0.8], fov: 43 },
  arena(ph) {
    ph.box(0, -0.5, 0, W + 8, 1, D + 8);
    for (const s of [-1, 1]) { ph.box((s * (W + 1)) / 2, 2, 0, 1, 6, D + 3); ph.box(0, 2, (s * (D + 1)) / 2, W + 3, 6, 1); }
    ph.box(0, 0.5, -D / 2 + 1.1, 2.6, 1, 0.9); // стол учителя
  },
  start(g) {
    g.ring(4.7, 0, 0.4); // круг между партами
    const B = g.ph.R.ColliderDesc;
    for (const [x, z] of DESKS) { const b = g.ph.body(x, 0.4, z, { lin: 2.2, ang: 2.5 }); g.ph.add(B.cuboid(0.62, 0.38, 0.36), 0, 0, 0, { body: b, layer: g.PROP, mass: 26, f: 0.9 }); g.objs.push({ k: 'desk', b }); }
    g.st.h = 0; g.st.wait = 1; g.st.n = 0;
  },
  give(g, p) { g.st.h = p.id; g.st.since = g.t; },
  tick(g, dt) {
    if (g.live.length <= 1) return g.finish();
    const s = g.st, holder = g.live.find((p) => p.id === s.h);
    for (const p of g.live) {
      if (dash(p, p.inp, 9)) g.ev('dash', { id: p.id });
      walk(g.ph, p, p.inp, dt, p === holder ? { ...this.walk, speed: 6.9 } : this.walk);
    }
    dashHits(g, 7);
    if (!holder) {
      if ((s.wait -= dt) <= 0) { const a = g.live; this.give(g, a[(g.rnd() * a.length) | 0]); s.fuse = s.left = Math.max(5, 11 - s.n * 1.2) + g.rnd() * 3; s.n++; g.ev('got', { id: s.h }); }
      return;
    }
    s.left -= dt;
    const t = holder.b.translation();
    if (g.t - s.since > 0.55) for (const q of g.live) {
      if (q === holder) continue;
      const u = q.b.translation();
      if ((u.x - t.x) ** 2 + (u.z - t.z) ** 2 < 1.15) { this.give(g, q); knock(holder, t.x - u.x, t.z - u.z, 2.5, 1, 0.05); q.stun = 0.28; g.ev('got', { id: q.id, x: u.x, z: u.z }); break; }
    }
    if (s.left <= 0) { // лопнула: разлетаются парты и соседи
      g.ev('boom', { x: t.x, z: t.z, id: holder.id });
      for (const o of g.objs) { const u = o.b.translation(), dx = u.x - t.x, dz = u.z - t.z, l = Math.hypot(dx, dz) || 1, k = clamp(1 - l / 6, 0, 1); if (k) { o.b.applyImpulse({ x: (dx / l) * 260 * k, y: 190 * k, z: (dz / l) * 260 * k }, true); o.b.applyTorqueImpulse({ x: (g.rnd() - 0.5) * 60 * k, y: (g.rnd() - 0.5) * 60 * k, z: (g.rnd() - 0.5) * 60 * k }, true); } }
      for (const q of g.live) if (q !== holder) { const u = q.b.translation(), l = Math.hypot(u.x - t.x, u.z - t.z); if (l < 4.5) knock(q, u.x - t.x, u.z - t.z, 11 * (1 - l / 6), 4, 0.5); }
      g.out(holder, 'boom'); s.h = 0; s.wait = 1.6;
    }
  },
  snap: (g) => ({ h: g.st.h, k: g.st.h ? +clamp(1 - g.st.left / g.st.fuse, 0, 1).toFixed(2) : 0 }),
  bot(g, p) {
    const t = p.b.translation(), hold = g.st.h === p.id, h = g.live.find((q) => q.id === g.st.h);
    let x = 0, z = 0, press = false;
    if (hold) { const q = g.near(p); if (q) { const u = q.b.translation(), v = q.b.linvel(); x = u.x + v.x * 0.25 - t.x; z = u.z + v.z * 0.25 - t.z; press = Math.hypot(x, z) < 3.4 && g.rnd() < 0.08; } }
    else if (h) {
      const u = h.b.translation(), dx = t.x - u.x, dz = t.z - u.z, l = Math.hypot(dx, dz) || 1;
      if (l < 6.5) { x = dx / l; z = dz / l; press = l < 2 && g.rnd() < 0.05; }
      x -= t.x * 0.13 * (Math.abs(t.x) > W / 2 - 2 ? 3 : 1); z -= t.z * 0.16 * (Math.abs(t.z) > D / 2 - 2 ? 3 : 1);
      p.ai.s = (p.ai.s ?? (g.rnd() < 0.5 ? 1 : -1)); if (g.rnd() < 0.01) p.ai.s *= -1; x += -dz / l * 0.5 * p.ai.s; z += dx / l * 0.5 * p.ai.s;
    } else { x = -t.x * 0.1; z = -t.z * 0.1; }
    // обход парт
    for (const o of g.objs) { const u = o.b.translation(), dx = t.x - u.x, dz = t.z - u.z, l = Math.hypot(dx, dz); if (l < 1.7 && l > 0.01) { x += (dx / l) * (1.7 - l) * 1.4 - (dz / l) * 0.4; z += (dz / l) * (1.7 - l) * 1.4 + (dx / l) * 0.4; } }
    const l = Math.hypot(x, z); return l > 0.15 ? { x: x / Math.max(1, l), z: z / Math.max(1, l), press } : { x: 0, z: 0, press: false };
  },
};
