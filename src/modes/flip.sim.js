import { rng, clamp } from '../sim/phys.js';
export const CELL = 1.6, H = 4.8, LEN = 420, BLOCK = 1.15; // клетка коридора, высота, длина, высота препятствия
/** 0 = дыра, 1 = пол, 2 = пол с препятствием. Хотя бы одна сторона всегда проходима. */
export function level(seed) {
  const r = rng(seed), f = new Array(LEN).fill(1), c = new Array(LEN).fill(1);
  let i = 13;
  while (i < LEN - 6) {
    const hard = Math.min(1, i / 160), side = r() < 0.5 ? f : c, kind = r();
    if (kind < 0.62) { const n = 2 + Math.floor(r() * (3 + hard * 4)); for (let k = 0; k < n && i + k < LEN; k++) side[i + k] = 0; i += n; } else { side[i] = 2; i += 1; }
    i += Math.max(3, Math.round(5.5 - hard * 2 + r() * 2.5));
  }
  return { f, c };
}
export default {
  id: 'flip', name: 'Вверх ногами', rule: 'Беги и не упади. Побеждает тот, кто продержится дольше.',
  how: ['Ученик бежит сам. Кнопка переносит его с пола на потолок и обратно.', 'Жми перед дырой и перед коробками.', 'Упал в дыру или отстал за край экрана: выбыл.'], act: 'Переворот', time: 60, flat: true, solo: true,
  cam: { side: true, fov: 40 },
  arena() {},
  start(g) {
    Object.assign(g.st, level(g.seed)); g.st.x = 0;
    g.ps.forEach((p, i) => { Object.assign(p, { x: -1.5 - i * 0.7, y: 0.87, z: ((i % 4) - 1.5) * 0.42, vx: 0, vy: 0, vz: 0, dir: -1, on: true, yaw: Math.PI / 2, fb: 0 }); });
  },
  tick(g, dt) {
    const s = g.st, sp = 7.2 + g.t * 0.11; s.x += sp * dt;
    const cell = (a, x) => a[Math.floor(x / CELL)] ?? 1;
    for (const p of g.live) {
      const a = p.dir < 0 ? s.f : s.c, want = Math.min(sp * (p.x < s.x - 0.4 ? 1.07 : 1), sp * 1.07);
      if (p.inp.press) p.fb = 0.14; else p.fb -= dt;
      if (p.fb > 0 && p.on) { p.dir *= -1; p.on = false; p.fb = 0; p.vy = p.dir * 3; g.ev('flip', { id: p.id }); }
      p.vy = clamp(p.vy + p.dir * 38 * dt, -19, 19); let y = p.y + p.vy * dt, x = p.x + want * dt;
      const b = p.dir < 0 ? s.f : s.c, foot = p.dir < 0 ? y - 0.87 : H - (y + 0.87); // расстояние до поверхности, к которой тянет
      // препятствие впереди: упёрся и теряешь скорость
      const block = (arr, gap) => cell(arr, x + 0.35) === 2 && gap < BLOCK - 0.12;
      if (block(s.f, y - 0.87) || block(s.c, H - y - 0.87)) { if (!p.bump) g.ev('bump', { id: p.id }); p.bump = true; x = p.x; } else p.bump = false;
      const under = cell(b, x), top = under === 2 ? BLOCK : 0;
      p.on = false;
      if (under && foot <= top && foot > top - 0.7) { y = p.dir < 0 ? top + 0.87 : H - top - 0.87; if (Math.abs(p.vy) > 9) g.ev('land', { id: p.id }); p.vy = 0; p.on = true; }
      p.vx = (x - p.x) / dt; p.x = x; p.y = y;
      p.score = Math.max(p.score, Math.floor(x));
      if (y < -3 || y > H + 3) g.out(p, 'fall'); else if (p.x < s.x - 9.5) g.out(p, 'late');
    }
    if (g.live.length <= 1) g.finish(); else if (g.t > this.time) g.finish((p) => (p.alive ? 1e6 : p.outT));
  },
  snap: (g) => ({ x: +g.st.x.toFixed(2), d: g.ps.map((p) => (p.dir < 0 ? 0 : 1)).join('') }),
  bot(g, p) {
    const s = g.st, a = p.dir < 0 ? s.f : s.c, o = p.dir < 0 ? s.c : s.f, sp = 7.2 + g.t * 0.11, at = (arr, x) => arr[Math.floor(x / CELL)] ?? 1;
    if (p.ai.at === undefined || p.x > p.ai.at + 3) { p.ai.at = p.x; p.ai.err = g.rnd() < 0.2 + g.t * 0.01 ? 0.3 : 0; } // иногда зевает
    const need = [0.1, 0.22, 0.32].some((k) => at(a, p.x + sp * (k - p.ai.err)) !== 1), ok = [0.3, 0.42, 0.52].every((k) => at(o, p.x + sp * k) === 1);
    return { x: 0, z: 0, press: need && (ok || at(a, p.x + sp * 0.12) !== 1) && p.on };
  },
};
