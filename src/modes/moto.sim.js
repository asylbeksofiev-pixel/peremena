import { LAYER, clamp, wrap } from '../sim/phys.js';
export const W = 84, D = 62, STEP = 0.5, TAIL = 170, TALL = 1; // площадка, шаг следа, сколько точек живёт след, его высота
/** скейт-парк. Холм посередине: [x, z, ширина, глубина, ширина верха, глубина верха, высота]; ящики [x, z, ширина, высота, глубина] и горки [x, z, ширина, высота, длина, поворот] */
export const HILL = [0, 0, 21, 18, 9, 6, 1.7], BLOCKS = [[-25, 14, 5, 1.2, 5], [25, -14, 5, 1.2, 5]];
export const RAMPS = [
  [-25, 18.8, 5, 1.2, 4.6, Math.PI], [-25, 9.2, 5, 1.2, 4.6, 0], [25, -9.2, 5, 1.2, 4.6, Math.PI], [25, -18.8, 5, 1.2, 4.6, 0],
  [-27, -14, 7, 1.5, 5, 0.6], [27, 14, 7, 1.5, 5, 0.6 + Math.PI], [0, 22, 6, 1.3, 4.6, Math.PI / 2], [0, -22, 6, 1.3, 4.6, -Math.PI / 2],
];
const yawOf = (b) => { const q = b.rotation(); return 2 * Math.atan2(q.y, q.w); }, SOLID = ((0xffff << 16) | 1) >>> 0;
export function spawnBike(ph, x, y, z, yaw) {
  const b = ph.body(x, y + 0.45, z, { upright: true, lin: 0, ang: 0.5, ry: yaw, ccd: true });
  ph.add(ph.R.ColliderDesc.roundCuboid(0.16, 0.25, 0.6, 0.14), 0, 0, 0, { body: b, layer: LAYER.player, f: 0, e: 0.2, mass: 120 });
  return { b, yaw, on: true, stun: 0, dash: 0, cd: 0, air: 0 };
}
/** байк едет сам: руль влево-вправо, газ и тормоз меняют скорость, с горки летит */
export function ride(ph, p, inp, dt) {
  const v = p.b.linvel(), t = p.b.translation(), w = p.b.angvel().y, yaw = (p.yaw = yawOf(p.b)), fx = Math.sin(yaw), fz = Math.cos(yaw);
  p.cd = Math.max(0, p.cd - dt); p.dash = Math.max(0, p.dash - dt); p.on = ph.down(t.x, t.y, t.z, 0.75, p.b) !== null;
  if (inp.press && p.cd <= 0) { p.dash = 1.1; p.cd = 4.5; p.fire = true; }
  let f = v.x * fx + v.z * fz, r = v.x * fz - v.z * fx; const go = inp.idle ? 0 : p.dash > 0 ? 21 : 13 - inp.z * (inp.z > 0 ? 5 : 2.5);
  f += clamp(go - f, -16 * dt, (p.dash > 0 ? 30 : 13) * dt); r -= clamp(r, -30 * dt, 30 * dt) * (p.on ? 1 : 0.2);
  const turn = -inp.x * 2.7 * (inp.idle ? 0 : clamp(f / 5, 0.6, 1)) * (p.on ? 1 : 0.55); // упёрся в борт: всё равно поворачивает
  p.b.setAngvel({ x: 0, y: w + (turn - w) * Math.min(1, 11 * dt), z: 0 }, true); p.b.setLinvel({ x: fx * f + fz * r, y: v.y, z: fz * f - fx * r }, true);
}
export default {
  id: 'moto', doze: 0.015, name: 'Байки', rule: 'За байком тянется светящийся след. Врезался в след, чужой или свой: вылетел.',
  how: ['Байк едет сам, ты рулишь. Перекрывай дорогу соперникам.', 'С горок можно перелететь через следы.', 'Нитро заряжается четыре секунды. След не вечный: конец тает, а у выбывшего он исчезает.'], rounds: 3, act: 'Нитро', steer: 'руль, газ и тормоз', cool: 4.5, time: 90, raw: true, control: (ph, p, inp, dt) => ride(ph, p, inp, dt), spawn: spawnBike,
  cam: { chase: true },
  arena(ph) {
    ph.box(0, -0.5, 0, W + 8, 1, D + 8);
    for (const s of [-1, 1]) { ph.box(s * (W / 2 + 0.5), 0.6, 0, 1, 1.3, D + 2, { f: 0 }); ph.box(0, 0.6, s * (D / 2 + 0.5), W + 2, 1.3, 1, { f: 0 }); ph.box(s * (W / 2 + 0.5), 7, 0, 1, 14, D + 3, { layer: LAYER.air, f: 0 }); ph.box(0, 7, s * (D / 2 + 0.5), W + 3, 14, 1, { layer: LAYER.air, f: 0 }); }
    ph.mound(...HILL, { f: 0 }); for (const [x, z, w, h, d] of BLOCKS) ph.box(x, h / 2, z, w, h, d, { f: 0 }); for (const [x, z, w, h, d, ry] of RAMPS) ph.ramp(x, z, w, h, d, ry, 0, { f: 0 });
  },
  start(g) {
    g.st.grid = new Map(); g.st.out = []; g.st.tr = new Map();
    g.ps.forEach((p, i) => { const a = (i / g.ps.length) * Math.PI * 2 + 0.25; g.put(p, Math.cos(a) * 35, 0, Math.sin(a) * 26, Math.atan2(-Math.sin(a) * 35, Math.cos(a) * 26)); p.n = 0; g.st.tr.set(p.id, []); });
  },
  key: (x, z) => Math.floor(x + 50) * 128 + Math.floor(z + 50),
  /** есть ли в этой точке след: свой только что оставленный не в счёт */
  crash(g, p, x, y, z, skip = 5, r2 = 0.12) {
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const q of g.st.grid.get(this.key(x + i, z + k)) ?? []) {
      const own = q[0] === p, o = q[0]; if (!o.alive || o.n - q[4] > TAIL || (own && p.n - q[4] < skip) || Math.abs(y - q[2]) > TALL - 0.12) continue;
      if ((q[1] - x) ** 2 + (q[3] - z) ** 2 < r2) return true;
    }
    return false;
  },
  tick(g, dt) {
    const st = g.st;
    for (const p of g.live) {
      ride(g.ph, p, p.inp, dt); if (p.fire) { p.fire = false; g.ev('nitro', { id: p.id }); }
      const t = p.b.translation(), y = t.y - 0.4, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), v = p.b.linvel();
      if (g.t > 1.2 && this.crash(g, p, t.x + fx * 0.6, y, t.z + fz * 0.6)) { g.out(p, 'trail'); continue; }
      const x = t.x - fx * 0.75, z = t.z - fz * 0.75, l = p.lp ? Math.hypot(x - p.lp[0], z - p.lp[1]) : 9;
      if (g.t > 0.7 && l >= STEP && Math.hypot(v.x, v.z) > 1) {
        p.lp = [x, z]; const q = [p, x, y, z, ++p.n], k = this.key(x, z); (st.grid.get(k) ?? st.grid.set(k, []).get(k)).push(q); const m = [p.id, +x.toFixed(2), +y.toFixed(2), +z.toFixed(2)]; st.out.push(m); const a = st.tr.get(p.id); a.push(m); if (a.length > TAIL) a.shift();
      }
      p.score = Math.floor(g.t);
    }
    if (st.out.length && (st.ot = (st.ot ?? 0) + dt) > 0.05) { g.ev('ink', { p: st.out }); st.out = []; st.ot = 0; }
    if (g.live.length <= 1) g.finish(); else if (g.t > this.time) g.finish((p) => (p.alive ? 1e6 : p.outT));
  },
  full: (g) => (g.over || !g.st.tr ? {} : { ink: g.live.flatMap((p) => g.st.tr.get(p.id) ?? []) }), // опоздавшему: следы тех, кто ещё едет
  /** бот мысленно проезжает вперёд по пяти дугам и выбирает ту, где дольше нет ни следов, ни стенок */
  bot(g, p, dt) {
    const a = p.ai, t = p.b.translation(), w0 = p.b.linvel(); a.t = (a.t ?? 0) - dt;
    a.slow = Math.hypot(w0.x, w0.z) < 2 ? (a.slow ?? 0) + dt : 0; if (a.slow > 0.4) a.turn = g.t + 0.5; if (a.turn > g.t) return { x: p.id % 2 ? 1 : -1, z: 1 }; // упёрся: разворачивается
    if (a.t <= 0) {
      a.t = 0.1 + g.rnd() * 0.04; let best = -1e9; const v = p.b.linvel(), sp = Math.max(8, Math.hypot(v.x, v.z)), q = g.near(p), u = q?.b.translation(), Ray = g.ph.R.Ray;
      const far = u ? Math.hypot(u.x - t.x, u.z - t.z) : 99, cut = g.t > 6 && far < 22 && far > 5 ? Math.atan2(u.x + Math.sin(q.yaw) * 9 - t.x, u.z + Math.cos(q.yaw) * 9 - t.z) : null;
      const foes = g.live.flatMap((o) => { if (o === p) return []; const c = o.b.translation(), m = o.b.linvel(); return Math.hypot(c.x - t.x, c.z - t.z) < 26 ? [[c.x, c.z, m.x, m.z]] : []; });
      /** за это время соперник проедет вот столько: туда ляжет его след */
      const meet = (x, z, T) => foes.some(([a, b, u, w]) => { const l = (u * u + w * w) * T * T || 1, k = Math.max(0, Math.min(1, ((x - a) * u * T + (z - b) * w * T) / l)); return (a + u * T * k - x) ** 2 + (b + w * T * k - z) ** 2 < 1.4; });
      for (const w of [0, 0.4, -0.4, 1, -1]) {
        let yaw = p.yaw, x = t.x, z = t.z, y = t.y, d = 0; const arc = w ? 7 : 0;
        for (; d < 34; d += 0.5) {
          if (d < arc) yaw -= (w * 2.7 * 0.5) / sp; const sx = Math.sin(yaw), sz = Math.cos(yaw);
          if (d % 2 === 0) { const h = g.ph.w.castRayAndGetNormal(new Ray({ x, y: y - 0.2, z }, { x: sx, y: 0, z: sz }), 2.6, true, undefined, SOLID); if (h && h.normal.y < 0.5) break; const k = g.ph.down(x + sx, y + 1.5, z + sz, 5, p.b); if (k !== null) y = y + 1.5 - k + 0.42; }
          x += sx * 0.5; z += sz * 0.5; if (d > 0.4 && (this.crash(g, p, x, y - 0.4, z, 9, d < 3 ? 0.35 : 1) || meet(x, z, d / sp))) break;
        }
        const s = d - Math.abs(w) * 1.5 - (cut === null ? 0 : Math.abs(wrap(cut - yaw)) * 1.6) + g.rnd(); if (s > best) { best = s; a.w = w; a.near = d; }
      }
    }
    return { x: a.w, z: a.near < 6 ? 1 : 0, press: a.near >= 34 && g.rnd() < 0.003 };
  },
};
