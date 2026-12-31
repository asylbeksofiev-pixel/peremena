import { WALK, walk, dash, dashHits } from '../sim/phys.js';
export const W = 15, L = 72, TALL = 5.4, START = L / 2 - 4, FIN = -L / 2 + 9, EYE = [0, 3.1, -L / 2 + 3]; // коридор, старт, черта у столовой, глаза завуча
/** за чем можно спрятаться: [x, z, ширина, высота, глубина, вид] */
export const COVER = [[-3.8, 20, 2.2, 1.9, 0.9, 'board'], [3.6, 15, 1.2, 1.7, 1.2, 'tub'], [-0.4, 9, 2.6, 0.95, 1, 'bench'], [-5, 5, 1.2, 1.7, 1.2, 'tub'], [4.6, 3, 2.2, 1.9, 0.9, 'board'], [0.8, -4, 1.2, 1.7, 1.2, 'tub'], [-4.2, -9, 2.2, 1.9, 0.9, 'board'], [4.4, -11, 2.6, 0.95, 1, 'bench'], [-1, -17, 1.2, 1.7, 1.2, 'tub']];
const SOLID = ((0xffff << 16) | 1) >>> 0;
export default {
  id: 'quiet', name: 'Завуч не видит', rule: 'Добеги до столовой раньше других. Завуч обернулся: замри!',
  how: ['Пока завуч стоит спиной, беги.', 'Обернулся и увидел, что ты двигаешься: возвращаешься на старт.', 'За стендами и кадками завуч тебя не видит. Рывком можно вытолкнуть соседа.'], rounds: 3, act2: 'Рывок', dp: 9, time: 100, walk: { ...WALK, speed: 5.6, jump: 7.6 }, cam: {},
  arena(ph) { ph.room(W, L, TALL); for (const [x, z, w, h, d] of COVER) ph.box(x, h / 2, z, w, h, d); },
  start(g) { g.ps.forEach((p, i) => this.home(g, p, i)); g.st.m = 0; g.st.left = 2.6; },
  home(g, p, i = g.ps.indexOf(p)) { g.put(p, ((i % 4) - 1.5) * 2.6 + (i > 3 ? 1.1 : 0), 0, START + (i > 3 ? 1.8 : 0), Math.PI); p.ai.stop = 0; },
  /** видит ли завуч этого игрока: между ними ничего нет */
  sees(g, p) { const t = p.b.translation(), [x, y, z] = EYE, dx = t.x - x, dy = t.y + 0.35 - y, dz = t.z - z, l = Math.hypot(dx, dy, dz); return !g.ph.w.castRay(new g.ph.R.Ray({ x, y, z }, { x: dx / l, y: dy / l, z: dz / l }), l - 0.3, true, undefined, SOLID); },
  tick(g, dt) {
    const s = g.st;
    if ((s.left -= dt) <= 0) { // спиной -> оборачивается -> смотрит -> снова спиной
      s.m = (s.m + 1) % 3; s.left = s.m === 0 ? 1.5 + g.rnd() * Math.max(1.2, 3.2 - g.t * 0.03) : s.m === 1 ? Math.max(0.42, 0.75 - g.t * 0.004) : 1.5 + g.rnd() * 1.4; s.at = g.t; g.ev('eye', { m: s.m });
    }
    for (const p of g.live) {
      if (dash(p, p.inp, this.dp)) g.ev('dash', { id: p.id });
      walk(g.ph, p, p.inp, dt, this.walk);
      const t = p.b.translation(), v = p.b.linvel();
      if (p.done) continue;
      if (t.z < FIN) { p.done = g.t; s.end ??= g.t + 25; g.ev('fin', { id: p.id, x: t.x, z: t.z }); continue; }
      p.far = START - t.z; p.score = Math.max(0, Math.round((p.far / (START - FIN)) * 100));
      if (s.m === 2 && g.t - s.at > 0.22 && Math.hypot(v.x, v.y, v.z) > 1.1 && t.z < START - 1.2 && this.sees(g, p)) { g.ev('caught', { id: p.id, x: t.x, y: t.y, z: t.z }); this.home(g, p); }
    }
    dashHits(g, 7);
    const run = g.live.filter((p) => !p.done);
    if (!run.length || g.t > (s.end ?? this.time) || (s.end && !run.some((p) => !p.pl.bot))) g.finish((p) => (p.done ? 1e6 - p.done : p.far ?? 0), (p) => (p.done ? p.done.toFixed(1) + ' с' : p.score + '%'));
  },
  snap: (g) => ({ m: g.st.m, fin: g.ps.map((p) => (p.done ? 1 : 0)).join('') }),
  bot(g, p) {
    const s = g.st, a = p.ai, t = p.b.translation(); if (p.done) return { x: 0, z: t.z > FIN - 2.4 ? -0.6 : 0, press: g.rnd() < 0.02 };
    if (s.m === 1 && a.cy !== s.at) { a.cy = s.at; a.lag = g.t + 0.1 + g.rnd() * (g.rnd() < 0.2 ? 1.1 : 0.45); } // кто-то всегда тормозит поздно
    if (s.m && g.t > a.lag) return { x: 0, z: 0 }; let x = 0; a.lane ??= ((g.ps.indexOf(p) % 4) - 1.5) * 2.8;
    for (const [cx, cz, w] of COVER) if (t.z > cz && t.z - cz < 3.4 && Math.abs(t.x - cx) < w / 2 + 0.8) x = Math.sign(t.x - cx || 1); if (!x) x = (a.lane - t.x) * 0.3;
    const q = g.near(p), u = q?.b.translation(); return { x, z: -1, act: !!u && u.z < t.z && Math.hypot(u.x - t.x, u.z - t.z) < 1.8 && g.rnd() < 0.02 };
  },
};
