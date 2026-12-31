import { WALK, walk, clamp } from '../sim/phys.js';
export const W = 26, D = 16, GW = 4.6, GH = 2.3, BR = 0.4; // поле, ворота, мяч
export default {
  id: 'ball', name: 'Футбол', rule: 'Забей больше голов. Кто первым забьёт три, тот победил.',
  how: ['Подбеги к мячу и жми удар: мяч летит туда, куда ты смотришь.', 'Матч идёт 100 секунд. При ничьей даётся ещё 20 секунд до первого гола.'], act: 'Удар', time: 100, teams: true, walk: { ...WALK, jump: 0, speed: 6.4, acc: 38 },
  cam: { pos: [0, 17.6, 17.6], look: [0, 0, 1], fov: 45 },
  arena(ph) {
    ph.box(0, -0.5, 0, W + 20, 1, D + 20, { f: 0.9 });
    for (const s of [-1, 1]) {
      ph.box(0, 2, s * (D / 2 + 0.5), W + 2, 6, 1, { e: 0.6 });
      for (const q of [-1, 1]) ph.box(s * (W / 2 + 0.5), 2, (q * (D / 2 + GW / 2)) / 2, 1, 6, D / 2 - GW / 2, { e: 0.6 });
      ph.box(s * (W / 2 + 0.5), GH + 2, 0, 1, 4, GW, { e: 0.6 });
      ph.box(s * (W / 2 + 2.2), 2, 0, 0.4, 6, GW + 2); // сетка: дальняя стенка и бока
      for (const q of [-1, 1]) ph.box(s * (W / 2 + 1.3), 1.5, q * (GW / 2 + 0.2), 2, 4, 0.4);
    }
  },
  start(g) {
    g.ps.forEach((p, i) => (p.team = i % 2));
    const b = g.ph.body(0, 1.5, 0, { ccd: true, lin: 0.35, ang: 0.6 });
    g.ph.add(g.ph.R.ColliderDesc.ball(BR), 0, 0, 0, { body: b, layer: g.PROP, mass: 2.4, e: 0.62, f: 0.6 });
    g.objs.push({ k: 'football', b }); g.st.ball = b; g.st.s = [0, 0]; g.st.wait = 0;
    this.line(g);
  },
  line(g) {
    const n = [0, 0], size = [0, 1].map((t) => g.ps.filter((p) => p.team === t).length);
    for (const p of g.ps) { const k = n[p.team]++, s = p.team ? 1 : -1; g.put(p, s * (5 + (k % 2) * 3), 0, (k - (size[p.team] - 1) / 2) * 3.4, s > 0 ? -Math.PI / 2 : Math.PI / 2); }
    const b = g.st.ball; b.setTranslation({ x: 0, y: 1.2, z: 0 }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
  },
  tick(g, dt) {
    const s = g.st, b = s.ball, u = b.translation(), bv = b.linvel();
    for (const p of g.live) {
      walk(g.ph, p, p.inp, dt, this.walk);
      if (p.inp.press) p.kb = 0.18; else p.kb = (p.kb ?? 0) - dt; // удар чуть раньше касания засчитывается
      const t = p.b.translation(), dx = u.x - t.x, dz = u.z - t.z, l = Math.hypot(dx, dz) || 1;
      if (p.kb > 0 && l < 1.35 && u.y < 1.7 && p.cd <= 0) {
        // направление: туда, куда смотрит игрок, с поправкой на положение мяча
        let x = Math.sin(p.yaw) * 1.4 + dx / l, z = Math.cos(p.yaw) * 1.4 + dz / l; const m = Math.hypot(x, z) || 1; x /= m; z /= m;
        b.setLinvel({ x: x * 17 + bv.x * 0.15, y: 3.6, z: z * 17 + bv.z * 0.15 }, true); b.setAngvel({ x: z * 20, y: 6 * (g.rnd() - 0.5), z: -x * 20 }, true);
        p.kb = 0; p.cd = 0.35; p.act = 0.25; g.ev('kick', { x: u.x, y: u.y, z: u.z, f: 1, id: p.id });
      } else if (l < 0.95 && u.y < 0.9) { const v = p.b.linvel(); b.applyImpulse({ x: (v.x - bv.x) * 0.16, y: 0, z: (v.z - bv.z) * 0.16 }, true); } // ведение
      p.act = Math.max(0, (p.act ?? 0) - dt);
    }
    const sp = Math.hypot(bv.x, bv.z); if (sp > 22) b.setLinvel({ x: (bv.x / sp) * 22, y: bv.y, z: (bv.z / sp) * 22 }, true);
    if (u.y < -2 || Math.abs(u.x) > W / 2 + 4 || Math.abs(u.z) > D / 2 + 2) b.setTranslation({ x: 0, y: 2, z: 0 }, true);
    // мяч застрял у борта: физрук вбрасывает его обратно в поле
    s.stuck = Math.abs(u.z) > D / 2 - 1.1 || Math.abs(u.x) > W / 2 - 1.1 ? (s.stuck ?? 0) + dt : 0;
    if (s.stuck > 2.6 && !s.wait) { s.stuck = 0; b.setLinvel({ x: -u.x * 0.5, y: 7, z: -u.z * 0.7 }, true); g.ev('whistle', {}); }
    if (s.wait > 0) { if ((s.wait -= dt) <= 0) { if (Math.max(...s.s) >= 3 || g.t > this.time) return this.done(g); this.line(g); } return; }
    if (Math.abs(u.x) > W / 2 + BR && Math.abs(u.z) < GW / 2 + 0.3) { const t = u.x > 0 ? 0 : 1; s.s[t]++; s.wait = 2.4; g.ev('goal', { x: u.x, y: u.y, z: u.z, tm: t }); }
    else if (g.t > this.time && s.s[0] !== s.s[1]) this.done(g);
    else if (g.t > this.time + 20) this.done(g);
  },
  done(g) { const s = g.st.s; g.finish((p) => s[p.team], (p) => s[p.team] + ' : ' + s[1 - p.team]); },
  snap: (g) => ({ s: g.st.s, tm: g.ps.map((p) => p.team).join('') }),
  bot(g, p) {
    const t = p.b.translation(), u = g.st.ball.translation(), v = g.st.ball.linvel(), side = p.team ? 1 : -1, goal = -side * (W / 2);
    const mates = g.live.filter((q) => q.team === p.team), d = (q) => { const a = q.b.translation(); return Math.hypot(a.x - u.x, a.z - u.z); }, first = mates.every((q) => q === p || d(q) >= d(p) - 0.01);
    let x, z, press = false;
    if (first) { // заходит за мяч и бьёт к воротам
      const bx = u.x + v.x * 0.2, bz = u.z + v.z * 0.2, gx = goal - bx, gz = -bz, l = Math.hypot(gx, gz) || 1, tx = bx - (gx / l) * 0.9, tz = bz - (gz / l) * 0.9;
      x = clamp(tx, -W / 2 + 0.5, W / 2 - 0.5) - t.x; z = clamp(tz, -D / 2 + 0.5, D / 2 - 0.5) - t.z;
      const behind = (u.x - t.x) * gx + (u.z - t.z) * gz > 0;
      if (d(p) < 1.3 && g.rnd() < 0.03) press = true;
      if (Math.hypot(x, z) < 0.8 && behind) { x = gx; z = gz; press = d(p) < 1.3 && g.rnd() < 0.25; }
    } else { const k = mates.indexOf(p); x = lerpTo(side * W * 0.28, u.x, 0.35) - t.x; z = clamp(u.z * 0.5 + (k % 2 ? 3 : -3), -6, 6) - t.z; }
    const l = Math.hypot(x, z); return l > 0.3 ? { x: x / l, z: z / l, press } : { x: 0, z: 0, press };
  },
};
const lerpTo = (a, b, k) => a + (b - a) * k;
