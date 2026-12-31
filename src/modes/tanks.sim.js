import { LAYER, clamp, wrap, rng } from '../sim/phys.js';
export const W = 26, D = 16, BR = { w: 0.9, h: 0.5, d: 0.5 }, SHELL = 17;
/** стены из деревянных кубиков: [x, y, z, поворот, столбик] */
export const BRICKS = (() => {
  const a = [], wall = (x, z, n, along, rows = 3) => {
    for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) { const k = (i - (n - 1) / 2) * (BR.w + 0.02); a.push([x + (along ? k : 0), BR.h * (r + 0.5), z + (along ? 0 : k), along ? 0 : Math.PI / 2, a.length - r]); }
  };
  for (const s of [-1, 1]) { wall(s * 7.5, 0, 6, false); wall(s * 3.6, s * 3.8, 5, true); wall(-s * 3.6, s * 3.8, 5, true); wall(s * 10, s * 5, 3, true, 2); wall(-s * 10, s * 5, 3, true, 2); }
  wall(0, 0, 4, false, 4);
  return a;
})();
export function spawnTank(ph, x, y, z, yaw) {
  const b = ph.body(x, 0.5, z, { lock: true, lin: 0 });
  ph.add(ph.R.ColliderDesc.cylinder(0.45, 0.72), 0, 0, 0, { body: b, layer: LAYER.player, f: 0, mass: 160, e: 0.05 });
  return { b, yaw, on: true, stun: 0, dash: 0, cd: 0, air: 0 };
}
/** гусеницы: корпус доворачивает к направлению стика и только потом разгоняется */
export function tread(ph, p, inp, dt) {
  const l = Math.min(1, Math.hypot(inp.x, inp.z)), v = p.b.linvel(); let go = 0;
  p.cd = Math.max(0, p.cd - dt); p.stun = Math.max(0, p.stun - dt);
  if (l > 0.15) { const d = wrap(Math.atan2(inp.x, inp.z) - p.yaw), back = Math.abs(d) > 2.5; p.yaw += clamp(back ? wrap(d + Math.PI) : d, -4.6 * dt, 4.6 * dt); go = l * Math.max(0, Math.cos(back ? 0 : d)) * (back ? -0.65 : 1); }
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = v.x * fx + v.z * fz, r = v.x * fz - v.z * fx;
  const nf = f + clamp(go * 5.2 - f, -20 * dt, 13 * dt), nr = r - clamp(r, -34 * dt, 34 * dt);
  p.b.setLinvel({ x: fx * nf + fz * nr, y: v.y, z: fz * nf - fx * nr }, true); p.on = true;
}
export default {
  id: 'tanks', name: 'Танчики', rule: 'Подбей чужие танки и останься последним.',
  how: ['Танк стреляет туда, куда повёрнут.', 'У каждого три жизни. Пока танк мигает, его не подбить.', 'Стены из кубиков ломаются, а от края поля снаряд отскакивает.'], rounds: 2, act: 'Огонь', time: 110, control: tread, spawn: spawnTank,
  cam: { pos: [0, 19.4, 14.2], look: [0, 0, 1], fov: 45 },
  arena(ph) {
    ph.box(0, -0.5, 0, W + 10, 1, D + 10);
    for (const s of [-1, 1]) { ph.box(s * (W / 2 + 0.5), 1, 0, 1, 4, D + 3, { part: 'edge' + s }); ph.box(0, 1, s * (D / 2 + 0.5), W + 3, 4, 1, { part: 'side' + s }); }
    BRICKS.forEach(([x, y, z, ry], i) => { ph.box(x, y, z, BR.w, BR.h, BR.d, { ry, part: i }); });
    for (const [k, c] of ph.parts) c.part = k;
  },
  start(g) {
    const s = [[-7.2, -6.4], [7.2, 6.4], [7.2, -6.4], [-7.2, 6.4], [0, -6.4], [0, 6.4], [-11.4, 0], [11.4, 0]];
    g.ps.forEach((p, i) => { const [x, z] = s[i]; g.put(p, x, 0, z, Math.atan2(-x, -z)); p.hp = 3; p.score = 3; p.act = 2.5; });
    g.st.b = new Array(BRICKS.length).fill(1); g.st.sh = []; g.st.id = 0;
  },
  smash(g, x, y, z) { // выбитый кубик роняет всё, что стояло на нём
    const s = g.st.b, gone = [];
    BRICKS.forEach(([bx, by, bz, , base], i) => { if (s[i] && (bx - x) ** 2 + (bz - z) ** 2 + ((by - y) * 0.7) ** 2 < 0.55) gone.push(i); });
    for (const i of [...gone]) for (let k = i + 1; k < BRICKS.length && BRICKS[k][4] === BRICKS[i][4]; k++) if (s[k] && !gone.includes(k)) gone.push(k);
    for (const i of gone) { s[i] = 0; g.ph.cut(i); }
    if (gone.length) g.ev('smash', { i: gone, x, y, z });
  },
  tick(g, dt) {
    const s = g.st;
    for (const p of g.live) {
      tread(g.ph, p, p.inp, dt); p.act = Math.max(0, p.act - dt); // act > 0: танк мигает, снаряды его не берут
      if (p.inp.press) p.kb = 0.2; else p.kb = (p.kb ?? 0) - dt;
      if (p.kb > 0 && p.cd <= 0) {
        p.kb = 0; p.cd = 0.75; const t = p.b.translation(), x = Math.sin(p.yaw), z = Math.cos(p.yaw), v = p.b.linvel();
        s.sh.push({ i: ++s.id, x: t.x + x * 0.6, z: t.z + z * 0.6, vx: x * SHELL, vz: z * SHELL, own: p, hit: 0, life: 2.6 });
        p.b.setLinvel({ x: v.x - x * 2.6, y: v.y, z: v.z - z * 2.6 }, true); // отдача
        g.ev('shot', { x: t.x + x * 1.3, z: t.z + z * 1.3, id: p.id });
      }
    }
    for (const a of s.sh) {
      a.life -= dt; const len = SHELL * dt, dx = a.vx / SHELL, dz = a.vz / SHELL;
      for (const p of g.live) {
        const t = p.b.translation(), ox = t.x - a.x, oz = t.z - a.z;
        if (p === a.own && a.hit === 0 || ox * ox + oz * oz > 0.8) continue;
        a.life = 0; if (p.act > 0) { g.ev('ping', { x: a.x, z: a.z }); break; } p.act = 2; p.score = --p.hp; const v = p.b.linvel(); p.b.setLinvel({ x: v.x + dx * 5, y: v.y, z: v.z + dz * 5 }, true); p.stun = 0.2;
        g.ev('hitTank', { x: a.x, z: a.z, id: p.id }); if (p.hp <= 0) g.out(p, 'wreck'); break;
      }
      if (a.life <= 0) continue;
      const h = g.ph.w.castRayAndGetNormal(new g.ph.R.Ray({ x: a.x, y: 0.62, z: a.z }, { x: dx, y: 0, z: dz }), len + 0.18, true, undefined, ((0xffff << 16) | 1) >>> 0);
      if (h) {
        const k = h.collider.part, x = a.x + dx * h.timeOfImpact, z = a.z + dz * h.timeOfImpact;
        if (typeof k === 'number') { a.life = 0; this.smash(g, x + dx * 0.2, 0.62, z + dz * 0.2); }
        else if (a.hit++) { a.life = 0; g.ev('puff', { x, z }); }
        else { const n = h.normal, d = a.vx * n.x + a.vz * n.z; a.vx -= 2 * d * n.x; a.vz -= 2 * d * n.z; g.ev('ping', { x, z }); } // один рикошет от борта
      } else { a.x += a.vx * dt; a.z += a.vz * dt; }
    }
    s.sh = s.sh.filter((a) => a.life > 0);
    if (g.live.length <= 1) g.finish();
    else if (g.t > this.time) g.finish((p) => (p.alive ? 1000 + p.hp : p.outT));
  },
  snap: (g) => ({ b: g.st.b.join(''), sh: g.st.sh.map((a) => [a.i, +a.x.toFixed(2), +a.z.toFixed(2), +Math.atan2(a.vx, a.vz).toFixed(2)]), hp: g.ps.map((p) => p.hp).join('') }),
  parts: (st) => [...(st.b ?? '')].flatMap((c, i) => (c === '0' ? [i] : [])),
  bot(g, p, dt) {
    const a = p.ai, t = p.b.translation(), q = g.near(p); a.t = (a.t ?? 0) - dt;
    if (!q) return { x: 0, z: 0, press: false };
    const u = q.b.translation(), dx = u.x - t.x, dz = u.z - t.z, l = Math.hypot(dx, dz) || 1;
    if (a.t <= 0) { a.t = 0.8 + g.rnd() * 1.4; const s = g.rnd() < 0.5 ? 1 : -1, far = l > 7 ? 1 : l < 4 ? -0.8 : 0.1; a.x = (dx / l) * far - (dz / l) * s * 0.8; a.z = (dz / l) * far + (dx / l) * s * 0.8; }
    const aim = Math.abs(wrap(Math.atan2(dx, dz) - p.yaw));
    if (p.cd < 0.25 && l < 13) return { x: dx / l, z: dz / l, press: aim < 0.16 && g.rnd() < 0.045 };
    let { x, z } = a; if (Math.abs(t.x) > W / 2 - 1.6) x = -Math.sign(t.x); if (Math.abs(t.z) > D / 2 - 1.6) z = -Math.sign(t.z);
    return { x, z, press: g.rnd() < 0.01 };
  },
};
