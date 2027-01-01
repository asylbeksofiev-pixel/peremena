import { LAYER, clamp, wrap, yawQ } from '../sim/phys.js';
export const HALF = 4.3, LAPS = 3, TALL = 5.4; // полширины дороги, круги, высота коридора
/**
 * Трасса идёт по школе: холл, коридор, оранжерея, второй этаж, спортзал, столовая, длинный коридор с шкафчиками.
 * Углы: [x, z]. Между ними прямые коридоры, на углах плавный поворот.
 */
const CTRL = [[-82, 0], [56, 0], [56, 36], [14, 36], [14, 72], [60, 72], [60, 112], [-14, 112], [-14, 40], [-44, 40], [-44, 112], [-82, 112]], ROUND = 11.5;
/** большие комнаты, через которые едем: [имя, x0, x1, z0, z1, высота] */
export const ROOMS = [['hall', -64, -4, -13, 11, 8], ['green', 3, 68, 24, 49, 9.5], ['gym', 2, 73, 97, 126, 10.5], ['cafe', -57, -2, 27, 57, 7.5]];
/** горки: [начало, конец, подъём]. Числа это метры трассы от старта */
const smooth = (u) => u * u * (3 - 2 * u), HILLS = [], hill = (a, b, h) => HILLS.push([a, b, h]);
/** ось трассы: точки через метр, касательные, высота */
export const TRACK = (() => {
  const n = CTRL.length, pts = [], line = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.round(l * 4); for (let k = 0; k < m; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]); };
  const cut = CTRL.map((p, i) => [CTRL[(i + n - 1) % n], CTRL[(i + 1) % n]].map((q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) / l) * ROUND, p[1] + ((q[1] - p[1]) / l) * ROUND]; }));
  for (let i = 0; i < n; i++) { const [a, b] = cut[i], p = CTRL[i], cx = a[0] + b[0] - p[0], cz = a[1] + b[1] - p[1]; line(cut[(i + n - 1) % n][1], a); const t0 = Math.atan2(a[1] - cz, a[0] - cx), d = wrap(Math.atan2(b[1] - cz, b[0] - cx) - t0), m = 72; for (let k = 0; k < m; k++) pts.push([cx + Math.cos(t0 + (d * k) / m) * ROUND, cz + Math.sin(t0 + (d * k) / m) * ROUND]); }
  const len = pts.reduce((s, q, i) => { const w = pts[(i + 1) % pts.length]; return s + Math.hypot(w[0] - q[0], w[1] - q[1]); }, 0), N = Math.round(len), step = len / N, even = []; let left = 0; // шаг ровно метр, чтобы прогресс по кругу был честным
  pts.forEach(([x, z], i) => { const [a, b] = pts[(i + 1) % pts.length], l = Math.hypot(a - x, b - z); let d = left; for (; d < l - 1e-6 && even.length < N; d += step) even.push([x + ((a - x) * d) / l, z + ((b - z) * d) / l]); left = d - l; });
  let s0 = 0, best = 1e9; even.forEach(([x, z], i) => { const e = Math.hypot(x + 40, z); if (e < best) { best = e; s0 = i; } }); const tr = even.map((_, i) => even[(i + s0) % even.length]); // старт в холле
  const M = tr.length; return tr.map(([x, z], i) => { const [ax, az] = tr[(i + M - 1) % M], [bx, bz] = tr[(i + 1) % M], l = Math.hypot(bx - ax, bz - az); return { x, z, tx: (bx - ax) / l, tz: (bz - az) / l, y: 0 }; });
})();
const N = TRACK.length, near = (x, z) => TRACK.reduce((b, p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; return d < b[1] ? [i, d] : b; }, [0, 1e9])[0];
// рельеф: бугры в коридоре, подъём на второй этаж в оранжерее, трамплин в спортзале, горка в столовой, волны в длинном коридоре
export const UP = near(50, 36), GYM = near(48, 112), CAFE = near(-29, 40), LONG = near(-82, 78);
{ const k0 = near(8, 0); hill(k0, k0 + 9, 1); hill(k0 + 9, k0 + 18, -1); hill(k0 + 24, k0 + 32, 1.3); hill(k0 + 32, k0 + 40, -1.3);
  hill(UP, UP + 20, 3.2); hill(GYM, GYM + 9, 1.5); hill(GYM + 9, GYM + 13, -4.7); hill(CAFE - 11, CAFE - 3, 1.4); hill(CAFE + 3, CAFE + 11, -1.4); for (let q = 0; q < 4; q++) { hill(LONG + q * 14, LONG + q * 14 + 6, 0.8); hill(LONG + q * 14 + 6, LONG + q * 14 + 12, -0.8); } }
TRACK.forEach((p, i) => { p.y = HILLS.reduce((s, [a, b, h]) => s + h * smooth(clamp((i - a) / (b - a), 0, 1)), 0); });
/** высота дороги под точкой рядом с метром k */
export const high = (x, z, k = near(x, z)) => { const p = TRACK[(k + N) % N], u = (x - p.x) * p.tx + (z - p.z) * p.tz, q = TRACK[(k + (u < 0 ? -1 : 1) + N) % N]; return p.y + (q.y - p.y) * Math.min(1, Math.abs(u)); };
export const edge = (i, s, off = HALF) => { const p = TRACK[(i + N) % N]; return [p.x + p.tz * s * off, p.z - p.tx * s * off]; };
/** синие стрелки на дороге: проехал и получил ускорение. Место: метр трассы и сторона */
export const PADS = [[70, 0.42], [148, -0.4], [near(14, 60), 0.4], [GYM - 9, 0.02], [near(-14, 86), -0.4], [near(-44, 70), 0.42], [near(-82, 92), -0.4]].map(([i, s]) => { const [x, z] = edge(i, s), t = TRACK[i]; return { x, z, i, ry: Math.atan2(t.tx, t.tz) }; });
/** кривизна: радиус поворота и сторона, куда он уходит */
export const bend = (i) => { const a = TRACK[(i + N - 4) % N], b = TRACK[(i + 4) % N], d = wrap(Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz)); return { r: 8 / Math.max(1e-3, Math.abs(d)), s: Math.sign(d) }; };
/** комната, в которой лежит точка */
export const inRoom = (x, z, m = 0) => ROOMS.find(([, a, b, c, d]) => x > a - m && x < b + m && z > c - m && z < d + m);
const yawOf = (b) => { const q = b.rotation(); return 2 * Math.atan2(q.y, q.w); };
export function spawnCar(ph, x, y, z, yaw) {
  const b = ph.body(x, y + 0.42, z, { upright: true, lin: 0, ang: 0.5, ry: yaw, ccd: true });
  ph.add(ph.R.ColliderDesc.roundCuboid(0.55, 0.22, 0.95, 0.14), 0, 0, 0, { body: b, layer: LAYER.player, f: 0, e: 0.35, mass: 150 });
  return { b, yaw, on: true, stun: 0, dash: 0, cd: 0, air: 0 };
}
/** машина: тяга вдоль корпуса, боковое сцепление ограничено, поэтому на скорости её сносит */
export function drive(ph, p, inp, dt) {
  const v = p.b.linvel(), w = p.b.angvel().y, yaw = (p.yaw = yawOf(p.b)), fx = Math.sin(yaw), fz = Math.cos(yaw);
  p.cd = Math.max(0, p.cd - dt); p.dash = Math.max(0, p.dash - dt); p.stun = 0;
  if (inp.press && p.cd <= 0) { p.dash = 1.2; p.cd = 5; p.fire = true; }
  { const t = p.b.translation(); for (const q of PADS) if ((t.x - q.x) ** 2 + (t.z - q.z) ** 2 < 2.9) { if (p.dash < 0.3) p.fire = true; p.dash = Math.max(p.dash, 0.8); } }
  let f = v.x * fx + v.z * fz, r = v.x * fz - v.z * fx; const th = clamp(-inp.z, -1, 1), max = (p.dash > 0 ? 23 : 16.5) * (p.pace ?? 1);
  if (th > 0.05) f += (p.dash > 0 ? 28 : 13) * th * clamp(1.15 - f / max, -1, 1) * dt;
  else if (th < -0.05) f += (f > 0.5 ? -24 : -9 * clamp(1 + f / 5, 0, 1)) * dt; else f -= clamp(f, -4 * dt, 4 * dt);
  const grip = Math.abs(inp.x) > 0.6 && f > 10 ? 18 : 28; p.slip = r; r -= clamp(r, -grip * dt, grip * dt);
  // упёрся в стену, давит газ и руль: карт сам чуть отъезжает и поворачивает куда просят
  p.jam = th > 0.05 && Math.abs(inp.x) > 0.2 && Math.abs(f) < 1.2 && !(p.free > 0) ? (p.jam ?? 0) + dt : 0; if (p.jam > 0.18) { p.jam = 0; p.free = 0.4; } if (p.free > 0) { p.free -= dt; f = -3; }
  const turn = -inp.x * 2.75 * (p.free > 0 ? 0.85 : clamp((inp.z > 0.1 ? f : Math.abs(f)) / 4.5, -1, 1)) * (1 - clamp((f - 10) / 40, 0, 0.25));
  p.b.setAngvel({ x: 0, y: w + (turn - w) * Math.min(1, 9 * dt), z: 0 }, true);
  p.b.setLinvel({ x: fx * f + fz * r, y: v.y, z: fz * f - fx * r }, true); p.on = true;
}
export default {
  id: 'race', name: 'Гонки', rule: 'Гонка по школе. Проедь три круга раньше остальных.',
  how: ['Синие стрелки на полу разгоняют. С трамплина в спортзале далеко летишь.', 'Нитро заряжается 5 секунд, береги его для прямых.', 'Когда первый финиширует, у остальных будет 45 секунд.'], act: 'Нитро', steer: 'газ, тормоз и руль', cool: 5, time: 260, raw: true, doze: 0, control: drive, spawn: spawnCar,
  cam: { chase: true },
  arena(ph) {
    // пол: лента по дороге, одна сетка без внутренних швов
    const v = new Float32Array(N * 6), q = new Uint32Array(N * 6); for (let i = 0; i < N; i++) { [-1, 1].forEach((s, k) => { const [x, z] = edge(i, s, HALF + 0.8); v.set([x, TRACK[i].y, z], i * 6 + k * 3); }); const a = i * 2, b = ((i + 1) % N) * 2; q.set([a, b, a + 1, a + 1, b, b + 1], i * 6); }
    ph.add(ph.R.ColliderDesc.trimesh(v, q, ph.R.TriMeshFlags.FIX_INTERNAL_EDGES), 0, 0, 0, { f: 0 }); ph.box(0, -3, 56, 220, 1, 200);
    for (const s of [-1, 1]) for (let i = 0; i < N; i += 2) { const [ax, az] = edge(i, s, HALF + 0.45), [bx, bz] = edge(i + 2, s, HALF + 0.45), l = Math.hypot(bx - ax, bz - az); if (l > 0.05) { const o = { ry: Math.atan2(bx - ax, bz - az), f: 0.1, e: 0.25 }, x = (ax + bx) / 2, z = (az + bz) / 2, y = TRACK[i].y; if (inRoom(x, z)) { ph.box(x, y + 1.5, z, 0.7, 3.2, l + 0.35, o); /* выше нарисованного: камера не уходит за барьер */ ph.box(x, y + 5, z, 0.7, 10, l + 0.35, { ...o, layer: LAYER.air }); } else ph.box(x, y + TALL / 2, z, 0.7, TALL + 1, l + 0.35, o); } }
    for (let i = 0; i < N; i += 4) { const p = TRACK[i], r = inRoom(p.x, p.z); if (!r) ph.box(p.x, p.y + TALL + 0.5, p.z, HALF * 2 + 1.6, 1, 5, { ry: Math.atan2(p.tx, p.tz) }); }
    for (const [, x0, x1, z0, z1, h] of ROOMS) { const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; ph.box(cx, h + 0.5, cz, w, 1, d); }
  },
  start(g) {
    g.ps.forEach((p, i) => { const k = N - 3 - (i >> 1) * 3, [x, z] = edge(k, i % 2 ? 0.45 : -0.45), t = TRACK[k]; g.put(p, x, t.y, z, Math.atan2(t.tx, t.tz)); p.k = k; p.lap = 0; p.ai.off = (g.rnd() - 0.5) * 1.1; p.ai.sk = 0.84 + g.rnd() * 0.14; });
  },
  tick(g, dt) {
    const at = (p) => p.lap * N + p.k, best = Math.max(...g.live.filter((p) => !p.pl.bot).map(at), -1e9);
    for (const p of g.live) {
      if (p.pl.bot && best > -1e8) p.pace = clamp(p.ai.sk + (best - at(p)) / 260, 0.62, 1.05); // боты держатся рядом с людьми, а не уезжают на полкруга
      drive(g.ph, p, p.done ? { x: 0, z: 0, press: false } : p.inp, dt);
      if (p.fire) { p.fire = false; g.ev('nitro', { id: p.id }); }
      const t = p.b.translation(); let b = p.k, d = 1e9;
      for (let q = -5; q <= 7; q++) { const i = (p.k + q + N) % N, e = (TRACK[i].x - t.x) ** 2 + (TRACK[i].z - t.z) ** 2; if (e < d) { d = e; b = i; } }
      if (p.k > N * 0.85 && b < N * 0.15) { p.lap++; if (p.lap > LAPS && !p.done) { p.done = g.t; g.st.end ??= g.t + 45; g.ev('lap', { id: p.id, fin: 1 }); } else if (p.lap > 1) g.ev('lap', { id: p.id, n: p.lap }); }
      else if (p.k < N * 0.15 && b > N * 0.85) p.lap--;
      if (t.y < TRACK[b].y - 1.5) { const q = TRACK[b]; p.b.setTranslation({ x: q.x, y: q.y + 0.6, z: q.z }, true); p.b.setLinvel({ x: 0, y: 0, z: 0 }, true); } // провалился: обратно на дорогу
      p.k = b; p.score = clamp(p.lap, 1, LAPS);
    }
    const run = g.live.filter((p) => !p.done), man = run.some((p) => !p.pl.bot);
    if (!run.length || g.t > (g.st.end ?? this.time) || (g.st.end && !man)) g.finish((p) => (p.done ? 1e6 - p.done : p.lap * N + p.k), (p) => (p.done ? p.done.toFixed(1) + ' с' : 'круг ' + clamp(p.lap, 1, LAPS)));
  },
  snap: (g) => ({ lp: g.ps.map((p) => [clamp(p.lap, 0, LAPS), p.k, p.done ? +p.done.toFixed(2) : 0]), end: g.st.end ?? 0 }),
  bot(g, p) {
    const t = p.b.translation(), v = p.b.linvel(), sp = Math.hypot(v.x, v.z), look = 5 + Math.round(sp * 0.42), [x, z] = edge(p.k + look, p.ai.off), yaw = yawOf(p.b);
    const d = wrap(Math.atan2(x - t.x, z - t.z) - yaw); let r = 1e9; for (let k = 2; k < 4 + sp * 0.9; k += 3) r = Math.min(r, bend((p.k + k) % N).r); const safe = Math.sqrt(r * 21);
    p.ai.slow = sp < 1.2 ? (p.ai.slow ?? 0) + 1 / 60 : 0; if (p.ai.slow > 0.9) { p.ai.back = g.t + 0.8; p.ai.slow = 0; }
    if (p.ai.back > g.t) return { x: clamp(d * 2.6, -1, 1), z: 1, press: false }; // уткнулся: сдаёт назад
    return { x: clamp(-d * 2.6, -1, 1), z: Math.abs(d) > 1.6 ? (sp > 6 ? 0.4 : -0.6) : sp > safe + 1.5 ? 0.6 : sp > safe ? 0 : -0.95, press: r > 45 && Math.abs(d) < 0.15 && g.rnd() < 0.02 };
  },
};
export { yawQ };
