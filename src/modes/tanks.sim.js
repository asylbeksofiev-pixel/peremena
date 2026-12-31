import { LAYER, clamp, wrap } from '../sim/phys.js';
export const W = 56, D = 38, SHELL = 22, BARREL = 0.62; // парта, скорость снаряда, высота ствола
/** книги и пеналы: [x, z, ширина, высота, глубина, поворот, вид]. На книги ведут горки, за пеналами прячутся */
export const BLOCKS = [
  [0, 0, 13, 1.3, 9, 0, 'book'], [-0.4, 0.2, 6.4, 1.1, 4.4, 0.12, 'top'],
  [-19, -10, 8, 1.2, 6.4, 0, 'book'], [19, 10, 8, 1.2, 6.4, 0, 'book'],
  [-19, 9.5, 7, 1.9, 1.7, 0.5, 'case'], [19, -9.5, 7, 1.9, 1.7, 0.5, 'case'],
  [-10.5, 12.4, 1.5, 1.7, 5, 0, 'case'], [10.5, -12.4, 1.5, 1.7, 5, 0, 'case'],
  [-12.6, -3.6, 3.4, 1.5, 1.9, 0.3, 'rubber'], [12.6, 3.6, 3.4, 1.5, 1.9, 0.3, 'rubber'],
  [3.4, 13.4, 3.4, 1.5, 1.9, -0.4, 'rubber'], [-3.4, -13.4, 3.4, 1.5, 1.9, -0.4, 'rubber'],
  [-23.6, 1.2, 1.6, 1.8, 4.4, 0.1, 'sharp'], [23.6, -1.2, 1.6, 1.8, 4.4, 0.1, 'sharp'],
];
/** горки: [x, z, ширина, высота, длина, поворот]; поднимаются вдоль своей оси z */
export const RAMPS = [[0, 7.7, 4.6, 1.3, 6.4, Math.PI], [0, -7.7, 4.6, 1.3, 6.4, 0], [-9.7, 0, 4.2, 1.3, 6.4, Math.PI / 2], [9.7, 0, 4.2, 1.3, 6.4, -Math.PI / 2], [-19, -3.9, 4.2, 1.2, 5.8, Math.PI], [19, 3.9, 4.2, 1.2, 5.8, 0]];
export const SPOTS = [[-25, -15.5], [25, 15.5], [25, -15.5], [-25, 15.5], [0, -16.6], [0, 16.6], [-14, 3], [14, -3]];
export function spawnTank(ph, x, y, z, yaw) {
  const b = ph.body(x, y + 0.5, z, { lock: true, lin: 0 });
  ph.add(ph.R.ColliderDesc.cylinder(0.45, 0.72), 0, 0, 0, { body: b, layer: LAYER.player, f: 0, mass: 160, e: 0.05 });
  return { b, yaw, on: true, stun: 0, dash: 0, cd: 0, air: 0 };
}
/** гусеницы: газ и тормоз вдоль корпуса, поворот на месте */
export function tread(ph, p, inp, dt) {
  const v = p.b.linvel(); p.cd = Math.max(0, p.cd - dt); p.stun = Math.max(0, p.stun - dt);
  const go = clamp(-inp.z, -0.7, 1), back = go < -0.05 ? -1 : 1; p.spin = (p.spin ?? 0) + (-inp.x * 2.3 * back - (p.spin ?? 0)) * Math.min(1, 10 * dt); p.yaw = wrap(p.yaw + p.spin * dt); // задним ходом руль работает как у машины
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = v.x * fx + v.z * fz, r = v.x * fz - v.z * fx;
  const nf = f + clamp(go * 6.6 - f, -22 * dt, 14 * dt), nr = r - clamp(r, -34 * dt, 34 * dt);
  p.b.setLinvel({ x: fx * nf + fz * nr, y: v.y, z: fz * nf - fx * nr }, true); p.on = true;
}
const SOLID = ((0xffff << 16) | 1) >>> 0;
export default {
  id: 'tanks', name: 'Танчики', rule: 'Подбей чужие танки и останься последним.',
  how: ['Танк стреляет туда, куда повёрнут корпус.', 'У каждого три жизни. Пока танк мигает, его не подбить.', 'На книги можно заехать по линейкам. За пеналами и ластиками удобно прятаться, их не пробить.'], rounds: 2, act: 'Огонь', steer: 'ехать и поворачивать', cool: 0.75, time: 130, raw: true, control: tread, spawn: spawnTank,
  cam: { chase: true },
  arena(ph) {
    ph.box(0, -0.5, 0, W + 10, 1, D + 10);
    for (const s of [-1, 1]) { ph.box(s * (W / 2 + 0.5), 0.6, 0, 1, 1.2, D + 2); ph.box(0, 0.6, s * (D / 2 + 0.5), W + 2, 1.2, 1); ph.box(s * (W / 2 + 0.5), 5, 0, 1, 10, D + 3, { layer: LAYER.air }); ph.box(0, 5, s * (D / 2 + 0.5), W + 3, 10, 1, { layer: LAYER.air }); }
    for (const [x, z, w, h, d, ry, k] of BLOCKS) ph.box(x, (k === 'top' ? 1.3 : 0) + h / 2, z, w, h, d, { ry });
    for (const [x, z, w, h, d, ry] of RAMPS) ph.ramp(x, z, w, h, d, ry);
  },
  start(g) {
    g.ps.forEach((p, i) => { const [x, z] = SPOTS[i]; g.put(p, x, 0, z, Math.atan2(-x, -z)); p.hp = 3; p.score = 3; p.act = 2.5; });
    g.st.sh = []; g.st.id = 0;
  },
  /** высота земли под точкой; снаряд едет над ней: по горке поднимается, с книги плавно снижается */
  under(g, x, y, z) { const h = g.ph.w.castRay(new g.ph.R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 6, true, undefined, SOLID); return h ? y - h.timeOfImpact : 0; },
  tick(g, dt) {
    const s = g.st, { Ray } = g.ph.R;
    for (const p of g.live) {
      tread(g.ph, p, p.inp, dt); p.act = Math.max(0, p.act - dt); // act > 0: танк мигает, снаряды его не берут
      if (p.inp.press || p.inp.hold) p.kb = 0.2; else p.kb = (p.kb ?? 0) - dt;
      if (p.kb > 0 && p.cd <= 0) {
        p.kb = 0; p.cd = this.cool; const t = p.b.translation(), x = Math.sin(p.yaw), z = Math.cos(p.yaw), v = p.b.linvel();
        s.sh.push({ i: ++s.id, x: t.x + x * 0.6, y: t.y - 0.45 + BARREL, z: t.z + z * 0.6, vx: x * SHELL, vz: z * SHELL, own: p, hit: 0, life: 2.4 });
        p.b.setLinvel({ x: v.x - x * 2.4, y: v.y, z: v.z - z * 2.4 }, true); // отдача
        g.ev('shot', { x: t.x + x * 1.3, y: t.y - 0.45, z: t.z + z * 1.3, id: p.id });
      }
    }
    for (const a of s.sh) {
      a.life -= dt; const len = SHELL * dt, dx = a.vx / SHELL, dz = a.vz / SHELL;
      for (const p of g.live) {
        const t = p.b.translation(), ox = t.x - a.x, oz = t.z - a.z;
        if (p === a.own && a.hit === 0 || ox * ox + oz * oz > 0.85 || Math.abs(t.y - a.y) > 1) continue;
        a.life = 0; if (p.act > 0) { g.ev('ping', { x: a.x, y: a.y, z: a.z }); break; } p.act = 2; p.score = --p.hp; const v = p.b.linvel(); p.b.setLinvel({ x: v.x + dx * 5, y: v.y, z: v.z + dz * 5 }, true); p.stun = 0.2;
        g.ev('hitTank', { x: a.x, y: a.y, z: a.z, id: p.id }); if (p.hp <= 0) g.out(p, 'wreck'); break;
      }
      if (a.life <= 0) continue;
      const h = g.ph.w.castRayAndGetNormal(new Ray({ x: a.x, y: a.y, z: a.z }, { x: dx, y: 0, z: dz }), len + 0.18, true, undefined, SOLID), n = h?.normal;
      if (h && n.y < 0.5) {
        const x = a.x + dx * h.timeOfImpact, z = a.z + dz * h.timeOfImpact;
        if (a.hit++) { a.life = 0; g.ev('puff', { x, y: a.y, z }); }
        else { const l = Math.hypot(n.x, n.z) || 1, k = (2 * (a.vx * n.x + a.vz * n.z)) / (l * l); a.vx -= k * n.x; a.vz -= k * n.z; g.ev('ping', { x, y: a.y, z }); } // один рикошет от стенки
      } else { a.x += a.vx * dt; a.z += a.vz * dt; const y = this.under(g, a.x, a.y + 0.5, a.z) + BARREL; a.y = y > a.y ? y : Math.max(y, a.y - 5 * dt); }
    }
    s.sh = s.sh.filter((a) => a.life > 0);
    if (g.live.length <= 1) g.finish();
    else if (g.t > this.time) g.finish((p) => (p.alive ? 1000 + p.hp : p.outT));
  },
  snap: (g) => ({ sh: g.st.sh.map((a) => [a.i, +a.x.toFixed(2), +a.z.toFixed(2), +Math.atan2(a.vx, a.vz).toFixed(2), +a.y.toFixed(2)]), hp: g.ps.map((p) => p.hp).join('') }),
  bot(g, p, dt) {
    const a = p.ai, t = p.b.translation(), q = g.near(p), v = p.b.linvel(); a.t = (a.t ?? 0) - dt; if (!q) return { x: 0, z: 0 };
    const u = q.b.translation(), dx = u.x - t.x, dz = u.z - t.z, l = Math.hypot(dx, dz) || 1, see = (yaw, len) => { const h = g.ph.w.castRayAndGetNormal(new g.ph.R.Ray({ x: t.x, y: t.y + 0.15, z: t.z }, { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) }), len, true, undefined, SOLID); return h && h.normal.y < 0.5 ? h.timeOfImpact : len; };
    const to = Math.atan2(dx, dz), aim = wrap(to - p.yaw), clear = l < 24 && see(to, l) > l - 0.8;
    if (a.t <= 0) { // выбирает, куда ехать: к сопернику, но в обход стенок
      a.t = 0.35 + g.rnd() * 0.4; a.side ??= g.rnd() < 0.5 ? 1 : -1; if (g.rnd() < 0.15) a.side *= -1; let best = -1e9;
      for (const w of [0, 0.5, -0.5, 1.1, -1.1, 1.8, -1.8, 2.7]) { const s = Math.min(see(to + w, 7), 7) * 1.1 - Math.abs(w - (clear && l < 9 ? a.side * 1.4 : 0)) * 2 + g.rnd(); if (s > best) { best = s; a.yaw = to + w; } }
    }
    a.slow = Math.hypot(v.x, v.z) < 0.8 ? (a.slow ?? 0) + dt : 0; if (a.slow > 1.1) { a.back = g.t + 0.7; a.slow = 0; }
    if (a.back > g.t) return { x: a.side, z: 0.8 };
    if (clear && p.cd < 0.35) return { x: clamp(-aim * 3, -1, 1), z: Math.abs(aim) < 0.4 && l > 8 ? -0.7 : 0, press: Math.abs(aim) < 0.07 + 0.5 / l && g.rnd() < 0.05 };
    const d = wrap(a.yaw - p.yaw); return { x: clamp(-d * 2.4, -1, 1), z: Math.abs(d) < 0.9 ? -1 : -0.1 };
  },
};
