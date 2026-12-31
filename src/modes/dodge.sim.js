import { WALK, walk, fell, knock, wrap } from '../sim/phys.js';
export const W = 32, D = 22, TALL = 8, BR = 0.3;
/** маты, за которыми можно укрыться: [x, z, ширина, высота, глубина, поворот] */
export const MATS = [[-8, -4, 3, 1.3, 0.6, 0.4], [8, 4, 3, 1.3, 0.6, 0.4], [-8, 5, 3, 1.3, 0.6, -0.5], [8, -5, 3, 1.3, 0.6, -0.5], [0, 0, 1.8, 1.3, 1.8, 0.78]];
export default {
  id: 'dodge', name: 'Вышибалы', rule: 'Попади в других мячом. У каждого три жизни, последний побеждает.',
  how: ['Подбеги к мячу, и он окажется в руках.', 'Бросок летит туда, куда ты смотришь, и чуть доворачивает к ближайшему сопернику.', 'От мяча можно отпрыгнуть или спрятаться за матом.'], rounds: 2, act2: 'Бросок', time: 100, walk: { ...WALK, jump: 8 }, cam: { dist: 6 },
  arena(ph) { ph.room(W, D, TALL, { e: 0.5 }); for (const [x, z, w, h, d, ry] of MATS) ph.box(x, h / 2, z, w, h, d, { ry, e: 0.3 }); },
  start(g) {
    const n = Math.min(8, 3 + g.ps.length); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.4, b = g.ph.body(Math.cos(a) * 4, 0.5, Math.sin(a) * 4, { ccd: true, lin: 0.4, ang: 0.7 }), c = g.ph.add(g.ph.R.ColliderDesc.ball(BR), 0, 0, 0, { body: b, layer: g.PROP, mass: 0.9, e: 0.6, f: 0.7 }); g.objs.push({ k: 'ball', b, c, hot: 0 }); }
    g.ring(9.4, 0); for (const p of g.ps) { p.hp = 3; p.score = 3; }
  },
  drop(p) { const o = p.have; if (!o) return; p.have = null; o.own = null; o.c.setEnabled(true); o.b.setGravityScale(1, true); },
  tick(g, dt) {
    for (const p of g.live) {
      walk(g.ph, p, p.inp, dt, this.walk); const t = p.b.translation(), v = p.b.linvel(); p.free = (p.free ?? 0) - dt; if (p.down && p.have) this.drop(p);
      if (p.have && p.inp.act && !p.down) { // бросок: небольшой доворот к тому, кто почти на линии
        const o = p.have, l = Math.hypot(p.inp.x, p.inp.z); let yaw = l > 0.3 ? Math.atan2(p.inp.x, p.inp.z) : p.yaw, up = 2.6, best = 0.45; const y0 = yaw;
        for (const q of g.live) if (q !== p) { const u = q.b.translation(), w = q.b.linvel(), k = Math.hypot(u.x - t.x, u.z - t.z) / 21, a = Math.atan2(u.x + w.x * k * 0.7 - t.x, u.z + w.z * k * 0.7 - t.z), e = Math.abs(wrap(a - y0)); if (e < best && k < 0.9) { best = e; yaw = a; up = 11 * k - 0.3 + (u.y - t.y) / Math.max(k, 0.2) * 0.8; } }
        this.drop(p); p.yaw = yaw; p.free = 0.35; p.act = 0.3; o.own = p; o.hot = 1.3; const x = Math.sin(yaw), z = Math.cos(yaw); o.b.setTranslation({ x: t.x + x * 0.75, y: t.y + 0.35, z: t.z + z * 0.75 }, true); o.b.setLinvel({ x: x * 21, y: up, z: z * 21 }, true); o.b.setAngvel({ x: z * 18, y: 0, z: -x * 18 }, true); g.ev('throw', { id: p.id, x: t.x, y: t.y, z: t.z });
      }
      p.act = Math.max(0, (p.act ?? 0) - dt);
      if (p.have) { p.have.b.setTranslation({ x: t.x, y: t.y + 1.28, z: t.z }, true); p.have.b.setLinvel(v, true); continue; }
      if (!p.down && p.free <= 0) for (const o of g.objs) { const u = o.b.translation(); if (!o.held && o.hot <= 0 && (u.x - t.x) ** 2 + (u.z - t.z) ** 2 < 0.8 && Math.abs(u.y - t.y) < 1.1 && !g.live.some((q) => q.have === o)) { p.have = o; o.c.setEnabled(false); o.b.setGravityScale(0, true); g.ev('take', { id: p.id }); break; } }
    }
    for (const o of g.objs) {
      if (o.hot <= 0) continue; const u = o.b.translation(), v = o.b.linvel(), sp = Math.hypot(v.x, v.y, v.z); o.hot -= dt; if (sp < 9) { o.hot = 0; continue; }
      for (const p of g.live) { const t = p.b.translation(); if (p === o.own || p.safe > 0 || (u.x - t.x) ** 2 + (u.z - t.z) ** 2 > 0.55 || Math.abs(u.y - t.y) > 1.1) continue; o.hot = 0; p.score = --p.hp; g.ev('hit', { x: u.x, y: u.y, z: u.z, f: 1, id: p.id }); knock(p, v.x, v.z, 6, 3, 0.1); fell(p, 1); o.b.setLinvel({ x: -v.x * 0.25, y: 4, z: -v.z * 0.25 }, true); if (p.hp <= 0) { this.drop(p); g.out(p, 'ball'); } break; }
    }
    if (g.live.length <= 1) g.finish(); else if (g.t > this.time) g.finish((p) => (p.alive ? 1000 + p.hp : p.outT));
  },
  snap: (g) => ({ hv: g.ps.map((p) => (p.have ? 1 : 0)).join(''), hot: g.objs.map((o) => (o.hot > 0 ? 1 : 0)).join('') }),
  bot(g, p, dt) {
    const a = p.ai, t = p.b.translation(); a.t = (a.t ?? 0) - dt; if (a.t <= 0) { a.t = 0.6 + g.rnd(); a.s = g.rnd() < 0.5 ? 1 : -1; } let x, z, act = false, press = false;
    if (p.have) { const q = g.near(p); if (!q) return { x: 0, z: 0 }; const u = q.b.translation(), dx = u.x - t.x, dz = u.z - t.z, l = Math.hypot(dx, dz) || 1; a.aim = (a.aim ?? 0) + dt; act = l < 13 && a.aim > 0.6 && g.rnd() < 0.05; if (act) a.aim = 0; x = dx / l * (l > 6 ? 1 : 0.3) - (act ? 0 : (dz / l) * 0.6 * a.s); z = dz / l * (l > 6 ? 1 : 0.3) + (act ? 0 : (dx / l) * 0.6 * a.s); }
    else { let best = null, d = 1e9; for (const o of g.objs) { const u = o.b.translation(), e = Math.hypot(u.x - t.x, u.z - t.z); if (o.hot > 0) { if (e < 5 && o.own !== p && g.rnd() < 0.1) press = true; continue; } if (e < d && !g.live.some((q) => q.have === o)) { d = e; best = u; } } if (best) { x = (best.x - t.x) / d; z = (best.z - t.z) / d; } else { x = Math.sin(g.t + p.id); z = Math.cos(g.t * 1.3 + p.id); } }
    for (const [mx, mz] of MATS) { const dx = t.x - mx, dz = t.z - mz, l = Math.hypot(dx, dz); if (l < 2.2 && l > 0.01) { x += (dx / l) * 0.6 - (dz / l) * 0.8 * a.s; z += (dz / l) * 0.6 + (dx / l) * 0.8 * a.s; } }
    const l = Math.max(1, Math.hypot(x, z)); return { x: x / l, z: z / l, act, press };
  },
};
