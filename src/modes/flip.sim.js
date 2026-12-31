import { rng, clamp } from '../sim/phys.js';
export const CELL = 1.6, H = 4.8, SLAB = 0.6, STEP = H + SLAB, LEN = 460, BLOCK = 1.15, LATE = 9.5; // клетка коридора, высота этажа, перекрытие, подъём на этаж, длина, высота препятствия, на сколько можно отстать
/**
 * f и c: пол и потолок по клеткам. 0 = дыра, 1 = целый, 2 = с препятствием. Хотя бы одна сторона всегда проходима.
 * lv: на каком этаже идёт коридор; up: клетка подъёма, потолка нет и дорога продолжается этажом выше.
 */
export function level(seed) {
  const r = rng(seed), f = new Array(LEN).fill(1), c = new Array(LEN).fill(1), lv = new Array(LEN).fill(0), up = new Array(LEN).fill(0);
  let i = 13, k = 0, next = 30;
  while (i < LEN - 24) {
    const hard = Math.min(1, i / 160);
    if (i >= next) { // подъём: пол цел, в потолке длинная дыра, за ней тупик
      const n = 9 + Math.round(hard * 5); for (let q = 0; q < n; q++) { up[i + q] = 1; lv[i + q] = k; } k++; for (let q = i + n; q < LEN; q++) lv[q] = k;
      i += n + 5; next = i + 34 + Math.floor(r() * 12); continue;
    }
    const side = r() < 0.5 ? f : c;
    if (r() < 0.62) { const n = 2 + Math.floor(r() * (3 + hard * 4)); for (let q = 0; q < n; q++) side[i + q] = 0; i += n; } else { side[i] = 2; i += 1; }
    i += Math.max(3, Math.round(5.5 - hard * 2 + r() * 2.5));
  }
  return { f, c, lv, up };
}
export const speed = (t) => 7.2 + t * 0.1;
const at = (a, x, d = 1) => a[Math.floor(x / CELL)] ?? d;
/** низ и верх прохода в точке x */
export const span = (s, x) => { const lo = at(s.lv, x, 0) * STEP; return [lo, lo + H + at(s.up, x, 0) * STEP]; };
export default {
  id: 'flip', doze: 0.12, name: 'Вверх ногами', rule: 'Беги и не отстань. Побеждает тот, кто продержится дольше.',
  how: ['Ученик бежит сам. Кнопка переносит его с пола на потолок и обратно.', 'Увидел в потолке дыру со стрелками: прыгай в неё. Дальше дорога идёт этажом выше.', 'Врезался в коробку или стену: отстаёшь и уже не догонишь. Ушёл за край экрана или упал: выбыл.'], act: 'Переворот', time: 70, flat: true, solo: true,
  cam: { side: true, fov: 40 },
  arena() {},
  start(g) {
    Object.assign(g.st, level(g.seed)); g.st.x = 0;
    g.ps.forEach((p, i) => { Object.assign(p, { x: -0.6 - (i % 4) * 0.35, y: 0.87, z: ((i % 8) - (g.ps.length - 1) / 2) * 0.3, vx: 0, vy: 0, vz: 0, dir: -1, on: true, yaw: Math.PI / 2, fb: 0 }); });
  },
  tick(g, dt) {
    const s = g.st, sp = speed(g.t); s.x += sp * dt;
    for (const p of g.live) {
      if (p.inp.press) p.fb = 0.14; else p.fb -= dt;
      if (p.fb > 0 && p.on) { p.dir *= -1; p.on = false; p.fb = 0; p.vy = p.dir * 3; g.ev('flip', { id: p.id }); }
      p.vy = clamp(p.vy + p.dir * 38 * dt, -19, 19); let y = p.y + p.vy * dt, x = p.x + sp * dt;
      // впереди коробка или стена: упёрся и теряешь время, а догнать остальных уже нельзя
      const [a, b] = span(s, x + 0.35), block = (at(s.f, x + 0.35) === 2 && y - 0.87 - a < BLOCK - 0.12) || (at(s.c, x + 0.35) === 2 && b - y - 0.87 < BLOCK - 0.12) || y - 0.5 < a - 1.2 && y > a - STEP + 0.5 && at(s.lv, x + 0.35, 0) > at(s.lv, p.x, 0);
      if (block) { if (!p.bump) g.ev('bump', { id: p.id }); p.bump = true; x = p.x; } else p.bump = false;
      const [lo, hi] = span(s, x), under = at(p.dir < 0 ? s.f : s.c, x), top = under === 2 ? BLOCK : 0, foot = p.dir < 0 ? y - 0.87 - lo : hi - y - 0.87; // расстояние до поверхности, к которой тянет
      p.on = false;
      if (under && foot <= top && foot > top - 0.7) { y = p.dir < 0 ? lo + top + 0.87 : hi - top - 0.87; if (Math.abs(p.vy) > 9) g.ev('land', { id: p.id }); p.vy = 0; p.on = true; }
      p.vx = (x - p.x) / dt; p.x = x; p.y = y;
      p.score = Math.max(p.score, Math.floor(x));
      if (y < lo - 3 || y > hi + 3) g.out(p, 'fall'); else if (p.x < s.x - LATE) g.out(p, 'late');
    }
    if (g.live.length <= 1) g.finish(); else if (g.t > this.time) g.finish((p) => (p.alive ? 1e6 : p.outT));
  },
  snap: (g) => ({ x: +g.st.x.toFixed(2), d: g.ps.map((p) => (p.dir < 0 ? 0 : 1)).join('') }),
  bot(g, p) {
    const s = g.st, a = p.dir < 0 ? s.f : s.c, o = p.dir < 0 ? s.c : s.f, sp = speed(g.t);
    if (at(s.up, p.x + sp * 0.12, 0)) return { x: 0, z: 0, press: p.dir < 0 && p.on && g.rnd() < 0.25 };
    if (p.ai.at === undefined || p.x > p.ai.at + 3) { p.ai.at = p.x; p.ai.err = g.rnd() < 0.2 + g.t * 0.01 ? 0.3 : 0; } // иногда зевает
    const need = [0.1, 0.22, 0.32].some((k) => at(a, p.x + sp * (k - p.ai.err)) !== 1), ok = [0.3, 0.42, 0.52].every((k) => at(o, p.x + sp * k) === 1);
    return { x: 0, z: 0, press: need && (ok || at(a, p.x + sp * 0.12) !== 1) && p.on };
  },
};
