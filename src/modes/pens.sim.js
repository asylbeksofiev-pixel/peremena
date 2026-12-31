import { clamp, wrap } from '../sim/phys.js';
export const W = 34, D = 21.5, STEP = 0.16, FAT = 0.3; // лист тетради, шаг линии, толщина касания
export default {
  id: 'pens', doze: 0.1, name: 'Змейка в тетради', rule: 'Веди линию и не врежься. Последний побеждает.',
  how: ['Ручка едет сама, ты только поворачиваешь.', 'Нельзя касаться линий, даже своей, и края листа.', 'Прыжок переносит через линию, он заряжается 3 секунды.'], rounds: 3, act: 'Прыжок', time: 80, flat: true, raw: true, solo: true, cool: 3.2, steer: 'поворот',
  cam: { pos: [0, 24.6, 12], look: [0, 0, 1], fov: 46 },
  arena() {},
  start(g) {
    g.st.tr = []; g.st.grid = new Map(); g.st.out = [];
    g.ps.forEach((p, i) => { const a = (i / g.ps.length) * Math.PI * 2 + 0.3, x = Math.cos(a) * 12.5, z = Math.sin(a) * 7.4; Object.assign(p, { x, y: 0, z, vx: 0, vy: 0, vz: 0, on: true, yaw: Math.atan2(-Math.sin(a) * 12.5 - x * 0.25, Math.cos(a) * 7.4 - z * 0.25), dist: 0, up: 0, cd: 0, gap: 2 + g.rnd() * 2 }); }); // старт по кругу друг за другом: никто не едет сразу в лоб
  },
  key: (x, z) => Math.floor(x + 50) * 128 + Math.floor(z + 50),
  crash(g, p, x, z, skip = 7) {
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const q of g.st.grid.get(this.key(x + i, z + k)) ?? []) if (!(q[0] === p.id && p.n - q[3] < skip) && (q[1] - x) ** 2 + (q[2] - z) ** 2 < FAT * FAT) return true;
    return Math.abs(x) > W / 2 - 0.2 || Math.abs(z) > D / 2 - 0.2;
  },
  tick(g, dt) {
    const sp = 5 + g.t * 0.035;
    for (const p of g.live) {
      p.yaw = wrap(p.yaw - clamp(p.inp.x, -1, 1) * 3.1 * dt); p.vx = Math.sin(p.yaw) * sp; p.vz = Math.cos(p.yaw) * sp; p.x += p.vx * dt; p.z += p.vz * dt;
      p.cd = Math.max(0, p.cd - dt); p.up = Math.max(0, p.up - dt);
      if (p.inp.press && p.cd <= 0) { p.up = 0.42; p.cd = 3.2; g.ev('hop', { id: p.id }); }
      p.y = p.up > 0 ? Math.sin((1 - p.up / 0.42) * Math.PI) * 1.1 : 0; p.on = p.up <= 0;
      const wall = Math.abs(p.x) > W / 2 - 0.2 || Math.abs(p.z) > D / 2 - 0.2;
      if (wall || (p.up <= 0 && g.t > 0.4 && this.crash(g, p, p.x, p.z))) { g.out(p, 'blot'); continue; }
      p.dist += sp * dt; p.gap -= dt; if (p.gap < -0.22) p.gap = 2.4 + g.rnd() * 2.5; // ручка иногда пропускает
      if (p.dist >= STEP && p.up <= 0 && p.gap > 0) {
        p.dist = 0; p.n = (p.n ?? 0) + 1; const q = [p.id, +p.x.toFixed(2), +p.z.toFixed(2), p.n], k = this.key(p.x, p.z);
        (g.st.grid.get(k) ?? g.st.grid.set(k, []).get(k)).push(q); g.st.tr.push(q); g.st.out.push(q);
      }
      p.score = Math.floor(g.t);
    }
    if (g.st.out.length && (g.st.ot = (g.st.ot ?? 0) + dt) > 0.07) { g.ev('ink', { p: g.st.out.map((q) => q.slice(0, 3)) }); g.st.out = []; g.st.ot = 0; }
    if (g.live.length <= 1) g.finish(); else if (g.t > this.time) g.finish((p) => (p.alive ? 1e6 : p.outT));
  },
  snap: (g) => ({ cd: g.ps.map((p) => +p.cd.toFixed(1)) }),
  full: (g) => ({ ink: g.st.tr.map((q) => q.slice(0, 3)) }), // опоздавшему: весь рисунок
  bot(g, p, dt) {
    const a = p.ai; a.t = (a.t ?? 0) - dt;
    if (a.t <= 0) { // щупает пять направлений и едет туда, где свободнее
      a.t = 0.09 + g.rnd() * 0.05; let best = -1; a.near = 9;
      for (const w of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4]) {
        let d = 0; for (; d < 7; d += 0.45) if (this.crash(g, p, p.x + Math.sin(p.yaw + w) * (d + 0.5), p.z + Math.cos(p.yaw + w) * (d + 0.5), 12)) break;
        if (w === 0) a.near = d; const s = d - Math.abs(w) * 0.6 + g.rnd() * 0.5; if (s > best) { best = s; a.w = w; }
      }
      a.best = best;
    }
    return { x: clamp(-a.w * 2.2, -1, 1), z: 0, press: a.near < 0.9 && a.best < 1.6 && g.rnd() < 0.4 };
  },
};
