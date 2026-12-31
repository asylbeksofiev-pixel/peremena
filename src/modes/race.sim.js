import { LAYER, clamp, wrap, yawQ } from '../sim/phys.js';
export const HALF = 4.3, LAPS = 3;
// старт вдоль школы, город, стадион, парк, гаражи с тоннелем и шпилька обратно
const CTRL = [[-34, -7], [-8, -7], [20, -7], [46, -7], [64, 0], [70, 16], [58, 30], [39, 28], [26, 35], [25, 50], [39, 59], [56, 65], [61, 79], [47, 91], [25, 86], [8, 74], [-10, 70], [-25, 78], [-42, 86], [-58, 78], [-60, 61], [-46, 50], [-30, 45], [-20, 36], [-26, 25], [-42, 22], [-58, 20], [-68, 9], [-60, -5]];
/** ось трассы: точки, касательные, длина */
export const TRACK = (() => {
  const n = CTRL.length, pts = [], S = 14;
  for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) {
    const u = k / S, [a, b, c, d] = [-1, 0, 1, 2].map((q) => CTRL[(i + q + n) % n]);
    pts.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u)));
  }
  // через равные ~1 м, чтобы прогресс по кругу был честным
  const even = []; let left = 0;
  pts.forEach(([x, z], i) => { const [a, b] = pts[(i + 1) % pts.length], l = Math.hypot(a - x, b - z); let d = left; for (; d < l; d += 1) even.push([x + ((a - x) * d) / l, z + ((b - z) * d) / l]); left = d - l; });
  const W = 6; pts.splice(0, pts.length, ...even); for (let t = 0; t < 2; t++) pts.splice(0, pts.length, ...pts.map((_, i) => { let x = 0, z = 0; for (let k = -W; k <= W; k++) { const p = pts[(i + k + pts.length) % pts.length]; x += p[0]; z += p[1]; } return [x / (2 * W + 1), z / (2 * W + 1)]; })); // скругление: самый крутой поворот около 8 м
  return pts.map(([x, z], i) => { const [ax, az] = pts[(i + pts.length - 1) % pts.length], [bx, bz] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, bz - az); return { x, z, tx: (bx - ax) / l, tz: (bz - az) / l }; });
})();
const N = TRACK.length;
export const edge = (i, s, off = HALF) => { const p = TRACK[(i + N) % N]; return [p.x + p.tz * s * off, p.z - p.tx * s * off]; };
/** синие стрелки на дороге: проехал и получил ускорение. Место: метр трассы и сторона */
export const PADS = [[62, 0.45], [152, -0.4], [262, 0.4], [312, -0.4], [405, 0.45], [470, -0.4]].map(([i, s]) => { const [x, z] = edge(i, s), t = TRACK[i]; return { x, z, i, ry: Math.atan2(t.tx, t.tz) }; });
/** кривизна: радиус поворота и сторона, куда он уходит */
export const bend = (i) => { const a = TRACK[(i + N - 4) % N], b = TRACK[(i + 4) % N], d = wrap(Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz)); return { r: 8 / Math.max(1e-3, Math.abs(d)), s: Math.sign(d) }; };
const yawOf = (b) => { const q = b.rotation(); return 2 * Math.atan2(q.y, q.w); };
export function spawnCar(ph, x, y, z, yaw) {
  const b = ph.body(x, 0.42, z, { upright: true, lin: 0, ang: 0.5, ry: yaw, ccd: true });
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
  const turn = -inp.x * 2.75 * clamp(f / 4.5, -1, 1) * (1 - clamp((f - 10) / 40, 0, 0.25));
  p.b.setAngvel({ x: 0, y: w + (turn - w) * Math.min(1, 9 * dt), z: 0 }, true);
  p.b.setLinvel({ x: fx * f + fz * r, y: v.y, z: fz * f - fx * r }, true); p.on = true;
}
export default {
  id: 'race', name: 'Гонки', rule: 'Проедь три круга раньше остальных.',
  how: ['Синие стрелки на дороге разгоняют.', 'Нитро заряжается 5 секунд, береги его для прямых.', 'Когда первый финиширует, у остальных будет 45 секунд.'], act: 'Нитро', time: 240, raw: true, doze: 0, control: drive, spawn: spawnCar,
  cam: { chase: true, pos: [0, 40, 24], look: [0, 0, 1], fov: 46 },
  arena(ph) {
    ph.box(0, -0.5, 40, 200, 1, 150);
    for (const s of [-1, 1]) for (let i = 0; i < N; i += 2) { const [ax, az] = edge(i, s, HALF + 0.45), [bx, bz] = edge(i + 2, s, HALF + 0.45), l = Math.hypot(bx - ax, bz - az); if (l > 0.05) ph.box((ax + bx) / 2, 0.6, (az + bz) / 2, 0.7, 1.6, l + 0.35, { ry: Math.atan2(bx - ax, bz - az), f: 0.1, e: 0.25 }); }
  },
  start(g) {
    g.ps.forEach((p, i) => { const k = N - 3 - (i >> 1) * 3, [x, z] = edge(k, i % 2 ? 0.45 : -0.45), t = TRACK[k]; g.put(p, x, 0, z, Math.atan2(t.tx, t.tz)); p.k = k; p.lap = 0; p.ai.off = (g.rnd() - 0.5) * 1.1; p.ai.sk = 0.84 + g.rnd() * 0.14; });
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
