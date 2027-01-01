// Школьный двор: здесь ждут друзей, гуляют и выбирают игру, вставая у меловых досок.
import { LAYER, WALK, walk, clamp } from '../sim/phys.js';

export const YARD = { x: 28, z0: -14, z1: 22, wall: 32, south: 25 };
/** школа: дуга вокруг двора. front: где вход, C: середина дуги, r2: радиус выступающей середины */
export const SCHOOL = { front: -15.5, R: 32, C: 4, mid: 0.35, half: 1.5, r2: 11.5 };
export const boardSpots = (n) => Array.from({ length: n }, (_, i) => {
  const right = i % 2 === 0, k = i >> 1, a = ((77 - k * 14.5) * Math.PI) / 180, x = (right ? 1 : -1) * Math.cos(a) * 18.5, z = 3 - Math.sin(a) * 13;
  return { x, z, ry: Math.atan2(-x, 5 - z) };
});
export const TREES = [[-29, 9, 1.15], [-28.6, 17, 1], [-21, 22.6, 1.2], [-12, 22.8, 0.95], [12.4, 22.8, 1.05], [21, 22.6, 1.15], [28.6, 17, 1.05], [29, 9, 1.2]];
export const LAMPS = [[-20, 15], [20, 15], [-24.5, -6], [24.5, -6]];
export const BENCHES = [[-23.5, 4, Math.PI / 2], [-23.5, 8, Math.PI / 2], [23.5, 2, -Math.PI / 2], [-6, 18.2, Math.PI], [6, 18.2, Math.PI]];
export const BARS = { x: 21, z: 10 }; // турники
export const GOAL = { x: -14, z: 17 };

const HOLD = 2; // секунды в круге до старта
const STEPS = [[0, 1.34], [-2.1, 0.94], [2.1, 0.64]]; // пьедестал: место и высота
export default {
  id: 'hub', walk: WALK, cam: { follow: true },
  arena(ph, podium) {
    if (podium) for (const [x, h] of STEPS) ph.box(x, h / 2, 2, 2, h, 1.8);
    ph.box(0, -0.5, 0, 120, 1, 120);
    const { front, R, C, mid, half, r2 } = SCHOOL, st = (half - mid) / 8, cz = front - r2;
    ph.cyl(0, 8, cz, 9.5, 16); for (let i = 0; i < 6; i++) ph.cyl(0, 0.075 * (i + 1), cz, 14 - i * 0.45, 0.15 * (i + 1)); for (let i = -4; i <= 4; i++) ph.cyl(Math.sin(i * 0.255) * 10.75, 2.3, cz + Math.cos(i * 0.255) * 10.75, 0.24, 4.6);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) { const a = s * (mid + (i + 0.5) * st); ph.box(Math.sin(a) * (R + 0.2), 7, C - Math.cos(a) * (R + 0.2), R * st + 0.5, 14, 1, { ry: -a }); }
      ph.box(s * (YARD.wall + 0.6), 1, 13.5, 0.4, 2, 24); ph.box(s * (YARD.wall - 0.2), 5, 13.5, 2, 12, 26, { layer: LAYER.air }); // ближе к забору не подойти: иначе камера видит забор, а не игрока
    }
    ph.box(0, 1, YARD.south, 66, 2, 1); ph.box(0, 5, YARD.south - 0.8, 66, 12, 2.6, { layer: LAYER.air }); ph.cyl(0, 8, SCHOOL.front - SCHOOL.r2, 12.5, 16, { layer: LAYER.air }); // под козырёк тоже
    for (const [x, zz, s] of TREES) ph.cyl(x, 1.5, zz, 0.26 * s, 3);
    for (const [x, zz] of LAMPS) ph.cyl(x, 2, zz, 0.13, 4);
    for (const [x, zz, r] of BENCHES) ph.box(x, 0.24, zz, 1.9, 0.48, 0.5, { ry: r });
    for (const x of [-1.5, 0, 1.5]) ph.cyl(BARS.x + x, 1.2, BARS.z, 0.05, 2.4);
    for (const s of [-1, 1]) ph.cyl(GOAL.x + s * 1.5, 1, GOAL.z, 0.06, 2);
    ph.box(GOAL.x, 1.98, GOAL.z, 3, 0.1, 0.1);
    for (const b of boardSpots(ph.boards ?? 10)) ph.box(b.x - Math.sin(b.ry) * 0.85, 1.2, b.z - Math.cos(b.ry) * 0.85, 1.75, 2.4, 0.3, { ry: b.ry });
  },
  start(g) {
    g.ps.forEach((p, i) => this.join(g, p, i));
    const add = (k, x, y, z, make, o) => { const b = g.ph.body(x, y, z, o); make(b); g.objs.push({ k, b }); };
    const B = g.ph.R.ColliderDesc, P = g.PROP;
    for (const [x, z] of [[-13, 11], [2, 12]]) add('football', x, 0.5, z, (b) => g.ph.add(B.ball(0.34), 0, 0, 0, { body: b, layer: P, mass: 2.2, e: 0.65, f: 0.7 }), { ccd: true, lin: 0.25, ang: 0.5 });
    for (const [x, y, z, r] of [[14.6, 0.3, 14, 0.2], [15.5, 0.3, 14.2, 0.9], [15, 0.9, 14.1, 0.5], [13.7, 0.3, 14.5, 1.2]]) add('box', x, y, z, (b) => g.ph.add(B.cuboid(0.36, 0.28, 0.36), 0, 0, 0, { body: b, layer: P, mass: 5 }), { ry: r });
    for (const [x, z] of [[17.6, 13], [18.5, 13.8]]) add('tyre', x, 0.2, z, (b) => g.ph.add(B.cylinder(0.13, 0.42), 0, 0, 0, { body: b, layer: P, mass: 9 }), {});
    for (let i = 0; i < 6; i++) add('cone', -20 + i * 1.5, 0.35, 12.5 + (i % 2) * 0.4, (b) => { g.ph.add(B.cylinder(0.03, 0.26), 0, -0.3, 0, { body: b, layer: P, mass: 2 }); g.ph.add(B.cone(0.3, 0.17), 0, 0, 0, { body: b, layer: P, mass: 0.6 }); }, {});
  },
  join(g, p, i) {
    const a = i * 0.9, r = 1.6 + (i % 3) * 0.7;
    if (g.podium) {
      const k = g.podium.indexOf(p.id);
      if (k >= 0 && k < 3) return g.put(p, STEPS[k][0], STEPS[k][1] + 0.06, 2, 0);
      return g.put(p, (k % 2 ? 1 : -1) * (4.6 + ((k - 3) >> 1) * 1.3), 0.1, 3.4, 0); // остальные по бокам, чтобы не закрывать
    }
    g.put(p, Math.sin(a) * r, 0.1, 9 + Math.cos(a) * r, Math.PI);
  },
  tick(g, dt) {
    for (const p of g.ps) {
      walk(g.ph, p, p.inp, dt);
      const t = p.b.translation();
      if (t.y < -6) this.join(g, p, 0);
      if (p.inp.act) for (const o of g.objs) if (o.k === 'football') {
        const u = o.b.translation(), dx = u.x - t.x, dz = u.z - t.z, l = Math.hypot(dx, dz);
        if (l < 1.25 && u.y < 1.2) { o.b.applyImpulse({ x: (dx / l) * 24, y: 9, z: (dz / l) * 24 }, true); g.ev('kick', { x: u.x, y: u.y, z: u.z, f: 0.7 }); }
      }
    }
    if (g.podium) return;
    // голоса: у какой доски стоят
    const spots = g.spots, humans = g.ps.filter((p) => !p.pl.bot), votes = spots.map(() => 0);
    for (const p of humans) {
      const t = p.b.translation(), k = spots.findIndex((s) => (s.x - t.x) ** 2 + (s.z - t.z) ** 2 < 2.4);
      p.vote = k;
      if (k >= 0) votes[k]++;
    }
    const need = Math.floor(humans.length / 2) + 1, best = votes.findIndex((v) => v >= need && humans.length);
    if (best >= 0 && best === g.st.pick) { g.st.hold += dt; if (g.st.hold > HOLD) { g.st.hold = 0; g.want(best); } } else { g.st.pick = best; g.st.hold = 0; }
    g.st.votes = votes; g.st.need = need;
  },
  snap: (g) => ({ v: g.st.votes, pk: g.st.pick, hl: g.st.hold ? +clamp(g.st.hold / HOLD, 0, 1).toFixed(2) : 0, need: g.st.need }),
  // боты гуляют, поворачиваются к людям, иногда прыгают
  bot(g, p, dt) {
    if (g.podium) return { x: 0, z: 0, press: g.rnd() < (g.podium[0] === p.id ? 0.02 : 0.004) }; // победитель прыгает от радости
    const a = p.ai, t = p.b.translation();
    a.t = (a.t ?? 0) - dt;
    if (a.t <= 0) { a.t = 2 + g.rnd() * 5; a.go = g.rnd() < 0.6; a.x = (g.rnd() - 0.5) * 30; a.z = -4 + g.rnd() * 18; }
    const dx = a.x - t.x, dz = a.z - t.z, l = Math.hypot(dx, dz);
    if (!a.go || l < 1) return { x: 0, z: 0, press: false };
    return { x: (dx / l) * 0.5, z: (dz / l) * 0.5, press: g.rnd() < 0.003 };
  },
};
