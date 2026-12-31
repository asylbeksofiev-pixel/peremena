import { LAYER, WALK, walk, wrap } from '../sim/phys.js';
export const HEX = 1.36, FLOORS = 4, GAP = 5.6; // радиус шестиугольника, этажи и расстояние между ними
export const TILES = (() => {
  const a = [], N = 5;
  for (let q = -N; q <= N; q++) for (let r = Math.max(-N, -q - N); r <= Math.min(N, -q + N); r++) a.push([HEX * 1.5 * q * 1.02, HEX * Math.sqrt(3) * (r + q / 2) * 1.02]);
  return a;
})();
export const RIM = HEX * 8.16, PER = TILES.length, topOf = (f) => -f * GAP;
/** на каком этаже стоит или летит игрок: пол под ногами */
export const floorOf = (y) => Math.max(0, Math.min(FLOORS - 1, Math.ceil((-0.5 - (y - 0.87)) / GAP)));
/** трещины всех плиток: по три в одном знаке */
export const pack = (h) => { let o = ''; for (let i = 0; i < h.length; i += 3) o += String.fromCharCode(48 + h[i] + 4 * (h[i + 1] ?? 0) + 16 * (h[i + 2] ?? 0)); return o; };
export const unpack = (o, n = PER * FLOORS) => Array.from({ length: n }, (_, i) => ((o.charCodeAt((i / 3) | 0) - 48) >> (2 * (i % 3))) & 3);
export default {
  id: 'ice', doze: 0.2, name: 'Тонкий лёд', rule: 'Четыре этажа льда. Кто последним останется наверху, тот победил.',
  how: ['Не стой на месте: на третьей трещине плитка падает.', 'Провалился: попал на этаж ниже и играешь дальше. Под последним этажом вода.', 'Через дыру можно перепрыгнуть. Со временем лёд лопается и сам.'], time: 150, walk: { ...WALK, speed: 6.4, acc: 17, air: 9, jump: 8 }, cam: {},
  arena(ph) {
    for (let f = 0; f < FLOORS; f++) TILES.forEach(([x, z], i) => {
      const pts = [];
      for (const y of [-0.35, 0]) for (let k = 0; k < 6; k++) pts.push(x + Math.cos((k * Math.PI) / 3) * HEX, topOf(f) + y, z + Math.sin((k * Math.PI) / 3) * HEX);
      ph.hull(new Float32Array(pts), { part: f * PER + i, f: 0.02 });
    });
    // бортик вокруг каждого этажа: вниз попадают только через дыру
    for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3, x = Math.cos(a) * (RIM + 0.25), z = Math.sin(a) * (RIM + 0.25), o = { ry: Math.PI / 2 - a, f: 0.1 }; for (let f = 0; f < FLOORS; f++) ph.box(x, topOf(f) + 0.45, z, 13.6, 1.1, 0.5, o); ph.box(x, -6, z, 13.6, 34, 0.5, { ...o, layer: LAYER.air }); }
  },
  start(g) { g.ring(6.4, 0); g.st.h = new Array(PER * FLOORS).fill(0); g.st.w = new Array(PER * FLOORS).fill(0); },
  /** номер плитки этажа f под точкой */
  tile(x, z, f = 0) { let b = -1, d = HEX * HEX * 0.95; TILES.forEach((t, i) => { const e = (t[0] - x) ** 2 + (t[1] - z) ** 2; if (e < d) { d = e; b = f * PER + i; } }); return b; },
  hurt(g, i, n) {
    const h = g.st.h; if (i < 0 || h[i] >= 3) return;
    h[i] = Math.min(3, h[i] + n);
    if (h[i] === 3) { g.ph.cut(i); g.ev('drop', { i }); } else g.ev('crack', { i });
  },
  tick(g, dt) {
    for (const p of g.live) {
      walk(g.ph, p, p.inp, dt, this.walk);
      const t = p.b.translation();
      if (p.on) {
        const i = this.tile(t.x, t.z, floorOf(t.y));
        if (p.land > 4 && p.land < 12) this.hurt(g, i, 1);
        if (i >= 0) { g.st.w[i] += dt; if (g.st.w[i] > 0.65) { g.st.w[i] = 0; this.hurt(g, i, 1); } }
      }
      p.score = FLOORS - floorOf(t.y); // на каком этаже: наверху больше
      if (t.y < topOf(FLOORS - 1) - 1.1) g.out(p, 'water');
    }
    const top = Math.min(...g.live.map((p) => floorOf(p.b.translation().y)), FLOORS - 1); // сам лёд лопается там, где держится лучший
    g.st.r = (g.st.r ?? 12) - dt; // со временем лёд лопается сам
    if (g.st.r <= 0) { g.st.r = Math.max(0.12, 1.2 - g.t * 0.016); this.hurt(g, ((g.rnd() * PER) | 0) + top * PER, 1); }
    if (g.live.length <= 1) g.finish(); else if (g.t > this.time) g.finish((p) => (p.alive ? 1e5 + p.b.translation().y : p.outT));
  },
  snap: (g) => ({ h: pack(g.st.h) }),
  parts: (st) => (st.h ? unpack(st.h).flatMap((c, i) => (c === 3 ? [i] : [])) : []),
  bot(g, p, dt) {
    const a = p.ai, t = p.b.translation(), h = g.st.h, f = floorOf(t.y), now = this.tile(t.x, t.z, f);
    if (a.f !== f) { a.f = f; a.t = 0; }
    a.t = (a.t ?? 0) - dt;
    if (a.t <= 0 || h[a.to] >= 2) {
      a.t = 0.5 + g.rnd() * 0.5;
      let best = -1, score = 1e9;
      TILES.forEach(([x, z], k) => {
        const i = f * PER + k; if (h[i] >= 3 || i === now) return;
        const d = Math.hypot(x - t.x, z - t.z); if (d < 1.4 || d > 6) return;
        const turn = Math.abs(wrap(Math.atan2(x - t.x, z - t.z) - p.yaw));
        const s = h[i] * 3 + d * 0.5 + turn * 0.7 + Math.hypot(x, z) * 0.12 + g.rnd() * 2.2;
        if (s < score) { score = s; best = i; }
      });
      a.to = best;
    }
    if (a.to < 0 || a.to === undefined) return { x: 0, z: 0, press: g.rnd() < 0.05 };
    const [x, z] = TILES[a.to % PER], dx = x - t.x, dz = z - t.z, l = Math.hypot(dx, dz) || 1, v = p.b.linvel();
    const ahead = this.tile(t.x + (dx / l) * 1.5, t.z + (dz / l) * 1.5, f), hole = ahead < 0 || h[ahead] >= 3;
    return { x: (dx / l) * 1.2 - v.x * 0.05, z: (dz / l) * 1.2 - v.z * 0.05, press: hole && p.on && g.rnd() < 0.5 };
  },
};
