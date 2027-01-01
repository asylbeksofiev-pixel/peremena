// Комната: живёт только у хоста. Принимает нажатия, считает игру, рассылает снимки.
import { DT, LAYER, Phys, WALK, clamp, rng, spawnBody } from './phys.js';
import { BOTS, cleanLook } from './look.js';
import { GAMES, byId, hub } from '../modes/index.js';
import { boardSpots } from '../modes/hub.sim.js';

export const MAX = 8;
export const VERSION = 4; // менять, когда меняются правила или сообщения: гость со старой страницей увидит просьбу обновить
const fives = (p) => p.grades.filter((g) => g === 5).length;
export const GRADE = [5, 4, 3, 2]; // место -> оценка в дневник
const INTRO = 16, AGAIN = 8, GO = 3.2, RESULT = 7.5, FINAL = 14;
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const idle = () => ({ x: 0, z: 0, press: false, hold: false, act: false, slide: false });

export class Room {
  /** out: { send(кому, сообщение), all(сообщение), fast(кому или null, сообщение) } */
  constructor(R, out, seed = (Math.random() * 1e9) | 0) {
    Object.assign(this, { R, out, players: new Map(), nextId: 1, bots: 0, cup: null, tickN: 0, rnd: rng(seed), roster: [], podium: null, known: new Set() });
    this.load('hub');
  }

  // ---------- игроки
  humans() { return [...this.players.values()].filter((p) => !p.bot); }
  join(conn, slot, look) {
    look = cleanLook(look);
    let p = [...this.players.values()].find((q) => q.conn === conn && q.slot === slot);
    if (conn !== null && this.humans().some((q) => q !== p && q.look.name.toLowerCase() === look.name.toLowerCase())) return this.out.send(conn, { t: 'taken', slot, name: look.name }); // двух одинаковых учеников не бывает
    if (p) p.look = look;
    else {
      if (this.players.size >= MAX) { const bot = [...this.players.values()].reverse().find((q) => q.bot); if (bot) this.drop(bot.id); else return this.out.send(conn, { t: 'full', slot }); }
      const used = new Set([...this.players.values()].map((q) => q.c)); let c = 0; while (used.has(c)) c++;
      p = { id: this.nextId++, conn, slot, look, bot: conn === null, c, total: 0, grades: [], inp: idle(), q: 0, n: 0, k: 0, s: 0, ack: 0 };
      this.players.set(p.id, p);
      if (this.mode === hub) this.addToHub(p);
    }
    this.sendPlayers();
    if (this.phase === 'hub' && !p.bot) this.syncBots();
    return p;
  }
  drop(id) {
    const p = this.players.get(id); if (!p) return;
    this.players.delete(id);
    const g = this.g, q = g.ps.find((a) => a.id === id);
    if (q) {
      if (this.mode !== hub) { this.mode.drop?.(q); if (q.alive) g.out(q, 'left'); q.gone = true; } // ушёл с мячом в руках: мяч падает
      else { if (q.b) g.ph.w.removeRigidBody(q.b); g.ps = g.ps.filter((a) => a !== q); }
      g.live = g.ps.filter((a) => a.alive);
    }
    this.sendPlayers();
  }
  /** арена у этого человека загрузилась, или он вышел */
  seen(conn) { if (this.wait.delete(conn) && !this.wait.size && this.phase === 'intro') this.tell({ t: 'phase', ...this.state() }); }
  /** прочитал правила и готов: когда готовы все, сразу 3-2-1 */
  okay(conn) {
    if (!this.asks() || !this.conns().includes(conn) || this.go.has(conn)) return; this.go.add(conn); this.count();
  }
  /** правила, итоги и пьедестал можно закрыть раньше времени, если согласны все */
  asks() { return this.phase === 'intro' ? this.left > GO : ['result', 'final'].includes(this.phase); }
  count() { const c = this.conns(); if (!this.asks()) return; if (c.length && c.every((k) => this.go.has(k))) this.left = this.phase === 'intro' ? GO : 0.01; this.tell({ t: 'phase', ...this.state() }); }
  /** кого ждём перед стартом: только тех, кто в этой игре; вошедший позже и вышедший не в счёт */
  conns() { return [...new Set(this.g.ps.filter((p) => !p.pl.bot && !p.gone).map((p) => p.pl.conn))]; }
  leave(conn) { this.seen(conn); for (const p of [...this.players.values()]) if (p.conn === conn) this.drop(p.id); this.count(); if (!p0(this)) this.syncBots(); }
  setBots(n) { this.bots = clamp(n | 0, 0, MAX - 1); this.syncBots(); }
  syncBots() {
    if (this.phase !== 'hub') return;
    const bots = [...this.players.values()].filter((p) => p.bot), want = Math.min(this.bots, MAX - this.humans().length);
    for (const b of bots.slice(want)) this.drop(b.id);
    for (let i = bots.length; i < want; i++) { const used = new Set([...this.players.values()].map((p) => p.look.name)); this.join(null, -this.nextId, BOTS.find((b) => !used.has(b.name)) ?? BOTS[0]); }
  }
  /** главные сообщения пронумерованы: гость, у которого номер не сошёлся, просит всё заново */
  tell(m) { this.out.all({ ...m, r: (this.rev = (this.rev ?? 0) + 1) }); }
  sendPlayers() { this.tell({ t: 'players', list: this.list(), bots: this.bots }); }
  list() { return [...this.players.values()].map(({ id, conn, slot, look, bot, c, total, grades }) => ({ id, conn, slot, look, bot, c, total, grades })); }

  // ---------- сообщения
  handle(conn, m) {
    if (!m || typeof m !== 'object') return;
    const host = conn === 'host', mine = (slot) => [...this.players.values()].find((p) => p.conn === conn && p.slot === slot);
    switch (m.t) {
      case 'hi': if (!m.again) for (const p of this.players.values()) if (p.conn === conn) p.q = p.n = p.k = p.s = 0; // страницу обновили: счёт команд начинается заново
        if (!host && ![...this.players.values()].some((p) => p.conn === conn)) this.onGuest?.();
        if (!host && m.v !== VERSION) this.onOld?.();
        return this.out.send(conn, { t: 'welcome', v: VERSION, r: this.rev, you: conn, roster: this.roster, list: this.list(), ...this.state() });
      case 'join': if (m.slot === 0 || m.slot === 1) { const p = this.join(conn, m.slot, m.look); if (p && m.keep && !host) this.onKeep?.(p.look); } return;
      case 'quit': { const p = mine(m.slot); return p && this.drop(p.id); }
      case 'in':
        if (!Array.isArray(m.a)) return;
        for (const a of m.a.slice(0, 2)) {
          const p = mine(a[0]); if (!p || !(a[1] > p.q)) continue; // старые пакеты отбрасываем
          const x = clamp(+a[2] || 0, -1, 1), z = clamp(+a[3] || 0, -1, 1), n = a[4] | 0;
          p.q = a[1]; p.heard = this.tickN; Object.assign(p.inp, { x, z, hold: !!a[5] }); // счётчики: прыжок, действие, подкат
          for (const [key, v, what] of [['n', n, 'press'], ['k', a[6] | 0, 'act'], ['s', a[7] | 0, 'slide']]) if (v > p[key]) { p[key] = v; p.inp[what] = true; }
        }
        return;
      case 'ready': if (m.sd === this.g.seed) this.seen(conn); return;
      case 'go': return this.okay(conn);
      case 'dance': { const p = mine(m.slot); return p && this.g.ev('dance', { id: p.id }); }
    }
    if (!host) return;
    switch (m.t) {
      case 'start': if (byId(m.id) && m.id !== 'hub') { this.cup = null; this.startGame(m.id); } return;
      case 'cup': return this.startCup(m.n);
      case 'again': if (this.mode !== hub) { if (this.phase === 'result') for (const r of this.result) { const p = this.players.get(r.id); if (p) p.total -= p.grades.pop() ?? 0; } this.startGame(this.mode.id); } return; // та же игра с начала, оценка за прерванную не идёт
      case 'stop': this.cup = null; this.podium = null; return this.load('hub');
      case 'bots': return this.setBots(m.n);
      case 'kick': { const p = this.players.get(m.id); if (p && !p.bot && p.conn !== 'host') { this.out.send(p.conn, { t: 'kicked' }); this.leave(p.conn); this.onKick?.(p.conn); } return; }
      case 'roster': this.roster = (Array.isArray(m.list) ? m.list : []).slice(0, 60).map(cleanLook); return this.tell({ t: 'roster', list: this.roster });
    }
  }

  // ---------- фазы
  startCup(n = 5) {
    const ids = GAMES.map((m) => m.id); for (let i = ids.length - 1; i > 0; i--) { const j = (this.rnd() * (i + 1)) | 0; [ids[i], ids[j]] = [ids[j], ids[i]]; }
    this.cup = { list: ids.slice(0, clamp(n | 0, 2, GAMES.length)), i: 0 };
    for (const p of this.players.values()) { p.total = 0; p.grades = []; }
    this.sendPlayers(); this.startGame(this.cup.list[0]);
  }
  startGame(id) {
    if (this.players.size < 2) { this.phase = 'hub'; const n = this.bots; this.bots = 3; this.syncBots(); this.bots = Math.max(n, 3); }
    this.podium = null; this.load(id);
  }
  load(id, again) {
    const old = this.g, mode = byId(id), seed = (this.rnd() * 1e9) | 0;
    this.mode = mode; this.phase = id === 'hub' ? (this.podium ? 'final' : 'hub') : 'intro'; this.left = this.phase === 'intro' ? (again ? GO : this.known.has(id) ? AGAIN : INTRO) : this.phase === 'final' ? FINAL : 0; this.result = null;
    this.wait = new Set(this.phase === 'intro' ? [...this.players.values()].filter((p) => !p.bot && p.conn).map((p) => p.conn) : []); this.held = 0; this.up = 0; this.go = new Set(); if (this.phase === 'intro') this.known.add(id); // старт ждёт, пока арена загрузится у всех, но не дольше 12 с
    if (!again) this.rd = mode.rounds ? { i: 1, n: mode.rounds, pts: {} } : null;
    const room = this, ph = new Phys(this.R), rnd = rng(seed), spawn = mode.spawn ?? spawnBody;
    ph.boards = GAMES.length;
    const g = (this.g = {
      ph, R: this.R, rnd, seed, t: 0, snaps: 0, st: {}, objs: [], PROP: LAYER.prop, over: false, podium: this.podium, spots: boardSpots(GAMES.length),
      ps: [], live: [],
      ev(k, d = {}) { room.out.all({ t: 'ev', k, ...d }); },
      put(p, x, y, z, yaw = 0) {
        if (!p.b) { Object.assign(p, spawn(ph, x, y, z, yaw)); return; }
        const h = p.b.translation(); p.b.setTranslation({ x, y: y + (spawn === spawnBody ? 0.87 : h.y), z }, true); p.b.setLinvel({ x: 0, y: 0, z: 0 }, true); p.yaw = yaw; p.stun = 0; p.dash = 0;
      },
      ring(r, y = 0, turn = 0) { const n = this.ps.length; this.ps.forEach((p, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / 2 + turn; this.put(p, Math.cos(a) * r, y, Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))); }); },
      near(p) { let b = null, d = 1e9; const t = p.b.translation(); for (const q of this.live) if (q !== p) { const u = q.b.translation(), e = (u.x - t.x) ** 2 + (u.z - t.z) ** 2; if (e < d) { d = e; b = q; } } return b; },
      out(p, how) {
        if (!p.alive) return; const t = p.b ? p.b.translation() : p, v = p.b ? p.b.linvel() : { x: p.vx, y: p.vy, z: p.vz };
        p.alive = false; p.outT = this.t; this.live = this.live.filter((q) => q !== p);
        this.ev('out', { id: p.id, how, x: r2(t.x), y: r2(t.y), z: r2(t.z), vx: r2(v.x), vy: r2(v.y), vz: r2(v.z) });
        if (p.b) { p.last = { x: t.x, y: t.y, z: t.z }; ph.w.removeRigidBody(p.b); p.b = null; }
      },
      finish(score = (p) => (p.alive ? 1e6 : p.outT), label) { if (!this.over) { this.over = true; room.finish(score, label); } },
      want(i) { room.cup = null; room.startGame(GAMES[i].id); },
    });
    mode.arena(ph, !!this.podium);
    g.ps = [...this.players.values()].map((pl) => { pl.inp = idle(); return this.fresh(pl); }); g.live = [...g.ps];
    mode.start(g);
    old?.ph.free();
    this.tell({ t: 'phase', ...this.state() });
  }
  fresh(pl) { return { id: pl.id, pl, inp: idle(), alive: true, score: 0, outT: 0, ai: {}, b: null }; }
  addToHub(pl) { const g = this.g, p = this.fresh(pl); g.ps.push(p); g.live.push(p); hub.join(g, p, g.ps.length); }
  finish(score, label) {
    const ps = this.g.ps.filter((p) => !p.gone).map((p) => ({ id: p.id, s: score(p), label: label?.(p) ?? '' })).sort((a, b) => b.s - a.s);
    if (!ps.length) { this.cup = null; return this.load('hub'); }
    let place = 0;
    if (this.rd) { // несколько раундов: за место в каждом дают очки
      ps.forEach((p, i) => { if (i && p.s < ps[i - 1].s) place = i; this.rd.pts[p.id] = (this.rd.pts[p.id] ?? 0) + ps.length - place; });
      if (this.rd.i < this.rd.n) { this.phase = 'round'; this.left = 2.4; this.result = [{ id: ps[0].id }]; return this.tell({ t: 'phase', ...this.state() }); }
      ps.forEach((p) => { p.s = this.rd.pts[p.id]; p.label = p.s + ' очк.'; }); ps.sort((a, b) => b.s - a.s); place = 0;
    }
    ps.forEach((p, i) => { if (i && p.s < ps[i - 1].s) place = i; p.place = place; p.grade = GRADE[this.mode.teams ? Math.min(place, 1) * 2 : Math.min(place, 3)]; const pl = this.players.get(p.id); if (pl) { pl.total += p.grade; pl.grades.push(p.grade); } });
    this.result = ps.map(({ id, place, grade, label }) => ({ id, place, grade, label }));
    this.phase = 'result'; this.left = RESULT; this.go = new Set();
    this.sendPlayers(); this.tell({ t: 'phase', ...this.state() });
  }
  next() {
    if (this.phase === 'round') { this.rd.i++; return this.load(this.mode.id, true); }
    if (this.phase === 'result' && this.cup && ++this.cup.i < this.cup.list.length) return this.startGame(this.cup.list[this.cup.i]);
    if (this.phase === 'result' && this.cup) { this.podium = [...this.players.values()].sort((a, b) => b.total - a.total || fives(b) - fives(a)).map((p) => p.id); return this.load('hub'); }
    this.cup = null; this.podium = null; this.load('hub'); this.syncBots();
  }
  state() {
    const g = this.g;
    return { phase: this.phase, mode: this.mode.id, seed: g.seed, left: r2(this.left), hold: this.wait.size > 0, go: this.conns().filter((c) => this.go.has(c)).length, all: this.conns().length, gt: r2(g.t), result: this.result, rd: this.rd, cup: this.cup, podium: this.podium, bots: this.bots, ids: g.ps.map((p) => p.id), kinds: g.objs.map((o) => o.k), full: { ...(this.mode.snap?.({ ...g, snaps: 0 }) ?? {}), ...(this.mode.full?.(g) ?? {}) } };
  }

  // ---------- шаг 1/60 с
  tick() {
    const g = this.g, m = this.mode, run = this.phase === 'play' || m === hub;
    this.tickN++;
    if (this.wait.size && ++this.held > 720) { this.wait.clear(); this.tell({ t: 'phase', ...this.state() }); }
    if (!this.wait.size) this.up += DT;
    if (!this.wait.size && this.left > 0 && (this.left -= DT) <= 0) {
      if (this.phase === 'intro') { this.phase = 'play'; this.tell({ t: 'phase', ...this.state() }); }
      else return this.next();
    }
    for (const p of g.live) {
      const i = p.pl.inp; if (this.tickN - p.pl.heard > 75) { i.x = i.z = 0; i.hold = false; } // от игрока больше секунды ничего нет: вкладка уснула или пропала связь
      p.inp = !run ? idle() : p.pl.bot ? this.think(p) : { ...i };
      if (i.press && !p.pl.bot && this.phase === 'intro' && this.up > 1.2) this.okay(p.pl.conn); // пробел, нажатый ещё во дворе или при загрузке, правила не закрывает
      p.pl.ack = p.pl.q; i.press = i.act = i.slide = false;
    }
    if (run) { g.t += DT; m.tick(g, DT); }
    else if (!m.solo) for (const p of g.live) (m.control ?? walkIdle)(g.ph, p, { ...p.inp, idle: true }, DT);
    if (this.g !== g) return; // режим сменился внутри шага
    if (!m.solo) g.ph.step();
    this.snapshot(this.tickN % 2 === 0);
  }
  /** бот решает точно и мгновенно, у живого новичка так нет шансов, поэтому бот то и дело на полсекунды зевает */
  think(p) {
    const g = this.g, m = this.mode, a = p.ai, i = m.bot(g, p, DT); if ((a.nap = (a.nap ?? 0) - DT) <= 0) { a.nap = 0.4 + g.rnd() * 0.4; a.doze = g.rnd() < (m.doze ?? 0.35); }
    return a.doze ? idle() : { ...idle(), ...i };
  }
  /** net: полный снимок для всех; иначе только места тел, для плавности у самого хоста */
  snapshot(net) {
    const g = this.g; if (net) g.snaps++;
    const f = (p) => (p.on ? 1 : 0) | (p.stun > 0 ? 2 : 0) | (p.dash > 0 ? 4 : 0) | (p.act > 0 ? 8 : 0) | (p.up > 0 ? 16 : 0) | (p.down > 0 ? 32 : 0) | (p.slide > 0 ? 64 : 0);
    const p = g.live.map((p) => { const t = p.b ? p.b.translation() : p, v = p.b ? p.b.linvel() : { x: p.vx, y: p.vy, z: p.vz }; return [p.id, r3(t.x), r3(t.y), r3(t.z), r2(p.yaw), r2(v.x), r2(v.y), r2(v.z), f(p), p.pl.ack, r2(p.cd ?? 0)]; });
    const o = []; g.objs.forEach((a, i) => { if (a.b.isSleeping() && (g.snaps + i) % 15) return; const t = a.b.translation(), q = a.b.rotation(); o.push([i, r3(t.x), r3(t.y), r3(t.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w)]); });
    this.out.fast({ t: 's', n: this.tickN, T: r3(this.tickN * DT), gt: r2(g.t), sd: g.seed, r: this.rev, p, o, sc: g.ps.map((p) => p.score), g: net ? this.mode.snap?.(g) ?? {} : {} }, net);
  }
}
import { walk } from './phys.js';
const walkIdle = (ph, p, inp, dt) => walk(ph, p, inp, dt, { ...WALK, jump: 0 });
const p0 = (room) => room.phase !== 'hub';
