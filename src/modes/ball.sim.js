import { LAYER, WALK, walk, slide, fell, knock, clamp } from '../sim/phys.js';
export const W = 42, D = 26, GW = 6.4, GH = 2.6, BR = 0.4; // поле, ворота, мяч
/** иногда матч идёт вечером, под прожекторами: все игроки видят одно и то же */
export const night = (seed) => seed % 5 < 2;
export default {
  id: 'ball', name: 'Футбол', rule: 'Забей больше голов. Кто первым забьёт три, тот победил.',
  how: ['Подбеги к мячу и ударь: он летит туда, куда ты смотришь. Высокий мяч можно бить в прыжке.', 'Подкатом выбивают мяч и сбивают соперника с ног.', 'Матч идёт две минуты. При ничьей даётся ещё 20 секунд до первого гола.'], act2: 'Удар', act3: 'Подкат', sl: 10.5, time: 120, teams: true, walk: { ...WALK, jump: 7.6, speed: 7, acc: 40 }, cam: { dist: 6.6 },
  arena(ph) {
    ph.box(0, -0.5, 0, W + 40, 1, D + 40, { f: 0.9 }); const air = { e: 0.6, layer: LAYER.air }; // над бортами стоят невидимые стенки: мяч не улетает, а камере они не мешают
    for (const s of [-1, 1]) {
      ph.box(0, 0.5, s * (D / 2 + 0.15), W + 0.6, 1, 0.3, { e: 0.6 }); ph.box(0, 6, s * (D / 2 + 0.5), W + 2, 14, 1, air);
      for (const q of [-1, 1]) { const z = (q * (D / 2 + GW / 2)) / 2, l = D / 2 - GW / 2; ph.box(s * (W / 2 + 0.15), 0.5, z, 0.3, 1, l, { e: 0.6 }); ph.box(s * (W / 2 + 0.5), 6, z, 1, 14, l, air); }
      ph.box(s * (W / 2 + 0.5), GH + 6, 0, 1, 12, GW, air); ph.box(s * W / 2, GH + 0.08, 0, 0.16, 0.16, GW, { e: 0.6 }); // перекладина
      ph.box(s * (W / 2 + 2.4), 2, 0, 0.4, 6, GW + 2, air); // сетка: дальняя стенка и бока
      for (const q of [-1, 1]) ph.box(s * (W / 2 + 1.3), 1.5, q * (GW / 2 + 0.2), 2, 4, 0.4, air);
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
    for (const p of g.ps) { const k = n[p.team]++, s = p.team ? 1 : -1; g.put(p, s * (6 + (k % 2) * 5), 0, (k - (size[p.team] - 1) / 2) * 4.6, s > 0 ? -Math.PI / 2 : Math.PI / 2); }
    const b = g.st.ball; b.setTranslation({ x: 0, y: 1.2, z: 0 }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
  },
  tick(g, dt) {
    const s = g.st, b = s.ball, u = b.translation(), bv = b.linvel();
    for (const p of g.live) {
      if (slide(p, p.inp, this.sl)) g.ev('slide', { id: p.id });
      walk(g.ph, p, p.inp, dt, this.walk);
      if (p.slide > 0) this.tackle(g, p);
      if (p.inp.act && !p.down) p.kb = 0.18; else p.kb = (p.kb ?? 0) - dt; // удар чуть раньше касания засчитывается
      const t = p.b.translation(), dx = u.x - t.x, dz = u.z - t.z, l = Math.hypot(dx, dz) || 1;
      if (p.kb > 0 && l < 1.45 && Math.abs(u.y - t.y) < 1.35 && p.cd <= 0) {
        // направление: туда, куда смотрит игрок, с поправкой на положение мяча
        let x = Math.sin(p.yaw) * 1.4 + dx / l, z = Math.cos(p.yaw) * 1.4 + dz / l; const m = Math.hypot(x, z) || 1; x /= m; z /= m;
        b.setLinvel({ x: x * 20 + bv.x * 0.15, y: p.on ? 4.4 : 1, z: z * 20 + bv.z * 0.15 }, true); b.setAngvel({ x: z * 20, y: 6 * (g.rnd() - 0.5), z: -x * 20 }, true);
        p.kb = 0; p.cd = 0.35; p.act = 0.25; g.ev('kick', { x: u.x, y: u.y, z: u.z, f: 1, id: p.id });
      } else if (l < 0.95 && u.y < 0.9) { const v = p.b.linvel(); b.applyImpulse({ x: (v.x - bv.x) * 0.16, y: 0, z: (v.z - bv.z) * 0.16 }, true); } // ведение
      p.act = Math.max(0, (p.act ?? 0) - dt);
    }
    const sp = Math.hypot(bv.x, bv.z); if (sp > 25) b.setLinvel({ x: (bv.x / sp) * 25, y: bv.y, z: (bv.z / sp) * 25 }, true);
    if (u.y < -2 || Math.abs(u.x) > W / 2 + 4 || Math.abs(u.z) > D / 2 + 2) b.setTranslation({ x: 0, y: 2, z: 0 }, true);
    // мяч застрял у борта: физрук вбрасывает его обратно в поле
    s.stuck = Math.abs(u.z) > D / 2 - 1.1 || Math.abs(u.x) > W / 2 - 1.1 ? (s.stuck ?? 0) + dt : 0;
    if (s.stuck > 2.6 && !s.wait) { s.stuck = 0; b.setLinvel({ x: -u.x * 0.5, y: 7, z: -u.z * 0.7 }, true); g.ev('whistle', {}); }
    if (s.wait > 0) { if ((s.wait -= dt) <= 0) { if (Math.max(...s.s) >= 3 || g.t > this.time) return this.done(g); this.line(g); } return; }
    if (Math.abs(u.x) > W / 2 + BR && Math.abs(u.z) < GW / 2 + 0.3) { const t = u.x > 0 ? 0 : 1; s.s[t]++; s.wait = 2.4; g.ev('goal', { x: u.x, y: u.y, z: u.z, tm: t }); }
    else if (g.t > this.time && s.s[0] !== s.s[1]) this.done(g);
    else if (g.t > this.time + 20) this.done(g);
  },
  /** подкат: выбивает мяч вперёд и роняет соперника */
  tackle(g, p) {
    const t = p.b.translation(), b = g.st.ball, u = b.translation(), x = Math.sin(p.yaw), z = Math.cos(p.yaw);
    if (Math.hypot(u.x - t.x, u.z - t.z) < 1.3 && u.y < 1 && !(p.hitB > g.t)) { p.hitB = g.t + 0.5; b.setLinvel({ x: x * 14, y: 2, z: z * 14 }, true); g.ev('kick', { x: u.x, y: u.y, z: u.z, f: 0.6, id: p.id }); }
    for (const q of g.live) if (q !== p && q.team !== p.team && !q.down) { const v = q.b.translation(); if (Math.hypot(v.x - t.x, v.z - t.z) < 1.15 && v.y - t.y < 0.7 && fell(q, 1.5)) { knock(q, x, z, 4, 2.6, 0.1); g.ev('hit', { x: v.x, y: v.y, z: v.z, f: 0.6, id: q.id }); } }
  },
  done(g) { const s = g.st.s; g.finish((p) => s[p.team], (p) => s[p.team] + ' : ' + s[1 - p.team]); },
  snap: (g) => ({ s: g.st.s, tm: g.ps.map((p) => p.team).join('') }),
  bot(g, p) {
    const t = p.b.translation(), u = g.st.ball.translation(), v = g.st.ball.linvel(), side = p.team ? 1 : -1, goal = -side * (W / 2);
    const mates = g.live.filter((q) => q.team === p.team), d = (q) => { const a = q.b.translation(); return Math.hypot(a.x - u.x, a.z - u.z); }, first = mates.every((q) => q === p || d(q) >= d(p) - 0.01);
    let x, z, act = false;
    if (first) { // заходит за мяч и бьёт к воротам
      const bx = u.x + v.x * 0.2, bz = u.z + v.z * 0.2, gx = goal - bx, gz = -bz, l = Math.hypot(gx, gz) || 1, tx = bx - (gx / l) * 0.9, tz = bz - (gz / l) * 0.9;
      x = clamp(tx, -W / 2 + 0.5, W / 2 - 0.5) - t.x; z = clamp(tz, -D / 2 + 0.5, D / 2 - 0.5) - t.z;
      const behind = (u.x - t.x) * gx + (u.z - t.z) * gz > 0;
      if (d(p) < 1.3 && g.rnd() < 0.03) act = true;
      if (Math.hypot(x, z) < 0.8 && behind) { x = gx; z = gz; act = d(p) < 1.3 && g.rnd() < 0.25; }
    } else { const k = mates.indexOf(p); x = lerpTo(side * W * 0.28, u.x, 0.35) - t.x; z = clamp(u.z * 0.5 + (k % 2 ? 5 : -5), -10, 10) - t.z; }
    const foe = g.near(p), f = foe?.b.translation(), slide = !!f && foe.team !== p.team && !foe.down && Math.hypot(f.x - t.x, f.z - t.z) < 2.4 && Math.hypot(f.x - u.x, f.z - u.z) < 1.6 && g.rnd() < 0.012;
    const l = Math.hypot(x, z); return l > 0.3 ? { x: x / l, z: z / l, act, slide } : { x: 0, z: 0, act };
  },
};
const lerpTo = (a, b, k) => a + (b - a) * k;
