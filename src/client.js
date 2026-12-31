// Игрок: связь с комнатой (своей или чужой), плавность чужих движений, предсказание своих.
import R from '../vendor/rapier.js';
import { GuestNet, HostNet, newCode } from './net.js';
import { BODY, DT, LAYER, Phys, WALK, clamp, dash, lerp, slide, spawnBody, walk, wrap } from './sim/phys.js';
import { Room, VERSION } from './sim/room.js';
import { cleanLook } from './sim/look.js';
import { GAMES, byId } from './modes/index.js';
import { read } from './input.js';
export { R };

/** Часы хоста в отдельном потоке: вкладку свернули, а игра у друзей не замирает */
function ticker(f) {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000/120)'], { type: 'text/javascript' }))); let t = performance.now(), acc = 0;
  w.onmessage = () => { const n = performance.now(); acc = Math.min(acc + (n - t) / 1000, 0.25); t = n; let k = 0; while (acc >= DT && k++ < 8) { acc -= DT; f(); } };
  return () => w.terminate();
}

export class Session {
  /** kind: 'host' | 'solo' | 'guest'; ui: обработчики { state, phase, players, roster, ev, kicked, full, keep } */
  constructor(kind, ui, o = {}) {
    Object.assign(this, { kind, ui, players: new Map(), roster: [], phase: null, g: {}, sc: [], snaps: [], objs: [], joined: new Map(), seq: 0, hist: [], net: null, off: null, me: 'host', rtt: 0, mode: byId('hub'), sent: {}, sendT: 0, sd: null, o });
  }
  /** отдельно от конструктора: обработчикам уже нужен готовый объект */
  begin() {
    const { kind, ui, o } = this;
    if (kind === 'guest') {
      this.net = new GuestNet(o.code, { msg: (m) => this.recv(m), state: (s) => { if (s === 'open') this.hi(); ui.state(s); }, mode: (m) => ui.link?.(m) }); this.code = o.code;
    } else {
      this.room = new Room(R, { send: (c, m) => (c === 'host' ? this.recv(m) : this.net?.send(c, m)), all: (m) => { this.recv(m); this.net?.all(m); }, fast: (m, net) => { this.recv(m); if (net) this.net?.fast(m); } });
      this.room.onKeep = (look) => ui.keep?.(look); this.room.onGuest = () => ui.guest?.(); this.room.onOld = () => ui.stale?.(); this.room.onKick = (c) => setTimeout(() => this.net?.drop(c), 400);
      if (kind === 'host') this.open(o.code);
      this.stop = ticker(() => { if (performance.now() - (this.at ?? 0) > 100) this.room.tick(); }); // обычно игру двигает step() вместе с кадром, а часы подхватывают, когда вкладка свёрнута
      this.room.handle('host', { t: 'hi' });
    }
  }
  open(code = newCode()) { this.code = code; this.net = new HostNet(code, { msg: (c, m) => this.room.handle(c, m), leave: (c) => this.room.leave(c), state: (s) => this.ui.state(s), mode: () => this.ui.link?.() }); }
  hi() { this.net.send({ t: 'hi', v: VERSION, again: !!this.hello }); }
  get host() { return this.kind !== 'guest'; }
  cmd(m) { if (this.room) this.room.handle('host', m); else this.net.send(m); }
  join(slot, look, keep) { this.joined.set(slot, look); this.cmd({ t: 'join', slot, look, keep }); }
  quit(slot) { this.joined.delete(slot); this.cmd({ t: 'quit', slot }); }
  mine(slot) { for (const p of this.players.values()) if (p.conn === this.me && p.slot === slot) return p; return null; }
  look(l) { if (l?.face?.[0] === '#') { const f = this.net?.face?.(l.face); return { ...cleanLook({ ...l, face: f }), wait: f ? undefined : l.face }; } return this.host ? l : cleanLook(l); }
  close() { this.stop?.(); this.net?.close(); this.dead = true; this.freeWorld(); this.room?.g.ph.free(); }

  recv(m) {
    if (this.dead || !m || typeof m !== 'object') return;
    if (m.r !== undefined && m.t !== 's') this.rev = m.t === 'welcome' || m.r === this.rev + 1 ? m.r : -1; // -1: сообщение потерялось
    switch (m.t) {
      case 's': if (!this.host) this.whole(m.r); return this.snap(m);
      case 'welcome': if (m.v !== VERSION) return this.ui.old?.(); this.me = m.you; this.hello = true; this.okAt = performance.now(); this.setRoster(m.roster); this.setPlayers(m.list); this.setPhase(m); for (const [slot, look] of this.joined) this.cmd({ t: 'join', slot, look }); return this.ui.state('welcome');
      case 'players': if (this.phase) this.phase.bots = m.bots; return this.setPlayers(m.list);
      case 'phase': return this.setPhase(m);
      case 'roster': return this.setRoster(m.list);
      case 'face': for (const p of this.players.values()) if (p.look.wait === m.k) { p.look = this.look(p.raw); this.ui.dress?.(p); } if (this.rosterRaw) this.setRoster(this.rosterRaw); return this.ui.players();
      case 'ev': return this.ui.ev(m);
      case 'full': case 'taken': this.joined.delete(m.slot); return this.ui[m.t](m);
      case 'kicked': return this.ui.kicked();
    }
  }
  /** всё ли главное дошло; если полторы секунды нет, просим хозяина повторить */
  whole(r) {
    const now = performance.now(); this.okAt ??= now;
    if (this.hello && r === this.rev && [...this.joined.keys()].every((k) => this.mine(k))) this.okAt = now; else if (now - this.okAt > 1500) { this.okAt = now; this.hi(); }
  }
  setRoster(list) { this.rosterRaw = Array.isArray(list) ? list.slice(0, 60) : []; this.roster = this.rosterRaw.map((l) => this.look(l)); this.ui.roster(); }
  setPlayers(list) {
    const seen = new Set(); for (const q of (Array.isArray(list) ? list : []).slice(0, 12)) { seen.add(q.id); const o = this.players.get(q.id), k = JSON.stringify([q.look, q.look?.face?.length]); if (o) { const fresh = o.key !== k; Object.assign(o, q, { raw: q.look, look: fresh ? this.look(q.look) : o.look, key: k }); if (fresh) this.ui.dress?.(o); } else { this.players.set(q.id, { ...q, raw: q.look, look: this.look(q.look), key: k }); this.ui.joined?.(this.players.get(q.id)); } }
    for (const [id, p] of this.players) if (!seen.has(id)) { this.players.delete(id); this.ui.left?.(p); } this.ui.players();
  }
  setPhase(m) {
    const mode = byId(m.mode); if (!mode) return; const fresh = m.seed !== this.sd || mode !== this.mode || !this.phase; this.phase = m; this.mode = mode; this.leftAt = performance.now() + (m.left ?? 0) * 1000; this.g = fresh ? { ...(m.full ?? {}) } : { ...this.g, ...(m.full ?? {}) };
    if (fresh) { this.sd = m.seed; this.snaps = []; this.objs = (m.kinds ?? []).map((k) => ({ k, x: 0, y: -50, z: 0, q: [0, 0, 0, 1] })); this.hist = []; this.sc = []; }
    this.ui.phase(m, fresh);
  }
  get left() { return this.phase?.hold ? this.phase.left : Math.max(0, (this.leftAt - performance.now()) / 1000); }

  // ---------- снимки
  snap(m) {
    if (m.sd !== this.sd || !Array.isArray(m.p)) return; const now = performance.now() / 1000, last = this.snaps[this.snaps.length - 1]; if (last && m.n <= last.n) return;
    const t = m.T - now; this.off = this.off === null || Math.abs(t - this.off) > 1 ? t : t > this.off ? this.off + (t - this.off) * 0.25 : this.off + (t - this.off) * 0.02;
    m.at = now; m.map = new Map(m.p.map((a) => [a[0], a])); this.snaps.push(m); if (this.snaps.length > 40) this.snaps.shift(); Object.assign(this.g, m.g); this.sc = m.sc ?? []; this.gt = m.gt;
    for (const o of m.o ?? []) { const q = this.objs[o[0]]; if (q) (q.buf ??= []).push([m.T, ...o.slice(1)]); }
    for (const p of this.pred ?? []) this.reconcile(p, m);
  }
  /** время, которое сейчас на экране. Хост показывает место между двумя последними шагами, гость отстаёт на запас связи */
  get clock() { return this.host ? (this.room.tickN - 1) * DT + Math.min(this.acc ?? 0, DT) : performance.now() / 1000 + (this.off ?? 0) - (this.net?.mode === 'p2p' ? 0.085 : 0.24); }
  /** положение игрока на экране; null, если он выбыл */
  sample(id) {
    const s = this.snaps, T = this.clock; if (!s.length) return null; let i = s.length - 1; while (i > 0 && s[i].T > T) i--;
    const a = s[i].map.get(id), b = s[i + 1]?.map.get(id); if (!a) return b ? this.st(b) : null; if (!b) { const st = this.st(a), e = clamp(T - s[i].T, 0, s[i + 1] ? 0 : 0.12); st.x += st.vx * e; st.z += st.vz * e; return s[i + 1] ? null : st; }
    const k = clamp((T - s[i].T) / Math.max(0.001, s[i + 1].T - s[i].T), 0, 1), A = this.st(a), B = this.st(b); if (Math.hypot(A.x - B.x, A.z - B.z) > 4) return B;
    for (const q of ['x', 'y', 'z', 'vx', 'vy', 'vz']) A[q] = lerp(A[q], B[q], k); A.yaw += wrap(B.yaw - A.yaw) * k; A.f = B.f; A.cd = B.cd; return A;
  }
  st(a) { return { x: a[1], y: a[2], z: a[3], yaw: a[4], vx: a[5], vy: a[6], vz: a[7], f: a[8], cd: a[10] }; }
  objects() { const T = this.clock; for (const o of this.objs) { const b = o.buf; if (!b?.length) continue; while (b.length > 1 && b[1][0] <= T) b.shift(); const a = b[0], c = b[1], k = c ? clamp((T - a[0]) / Math.max(0.001, c[0] - a[0]), 0, 1) : 0, far = c && c[0] - a[0] > 0.3 ? 0 : k; if (c) { o.x = lerp(a[1], c[1], far); o.y = lerp(a[2], c[2], far); o.z = lerp(a[3], c[3], far); let s = a[4] * c[4] + a[5] * c[5] + a[6] * c[6] + a[7] * c[7] < 0 ? -1 : 1; o.q = [4, 5, 6, 7].map((i) => lerp(a[i], c[i] * s, far)); const l = Math.hypot(...o.q) || 1; o.q = o.q.map((v) => v / l); } else { o.x = a[1]; o.y = a[2]; o.z = a[3]; o.q = a.slice(4, 8); } } return this.objs; }

  // ---------- местный мир: обломки у всех, предсказание у гостя
  freeWorld() { this.w?.free(); this.w = null; this.pred = []; this.gh = new Map(); }
  world() { this.freeWorld(); this.w = new Phys(R); this.w.boards = GAMES.length; this.mode.arena(this.w, !!this.phase?.podium); this.cuts = new Set(); this.pred = []; this.gh = new Map(); this.acc = 0; this.syncParts(); return this.w; }
  syncParts() { if (this.mode.parts) for (const i of this.mode.parts(this.g)) if (!this.cuts.has(i)) { this.cuts.add(i); this.w.cut(i); } }
  /** тела игроков для столкновений с обломками и друг с другом */
  ghosts(list) {
    const bits = (a, b) => ((a << 16) | b) >>> 0;
    for (const [id, st, own] of list) { let b = this.gh.get(id); if (!b) { b = this.w.body(st.x, st.y, st.z, { kin: true }); this.w.add(this.w.R.ColliderDesc.capsule(BODY.half, BODY.r), 0, 0, 0, { body: b, layer: own ? bits(16, 8) : bits(18, 10) }); this.gh.set(id, b); } b.setNextKinematicTranslation({ x: st.x, y: st.y, z: st.z }); }
    for (const [id, b] of this.gh) if (!list.some((a) => a[0] === id)) { this.w.w.removeRigidBody(b); this.gh.delete(id); }
  }
  predictable() { return !this.host && !this.mode.solo && ['play', 'hub', 'final', 'intro', 'round'].includes(this.phase?.phase); }
  reconcile(p, m) {
    const a = m.map.get(p.id); if (!a) { this.unpredict(p); return; } const h = p.hist.find((q) => q[0] === a[9]); p.hist = p.hist.filter((q) => q[0] > a[9]); if (!h) return;
    const ex = a[1] - h[1], ey = a[2] - h[2], ez = a[3] - h[3], e = Math.hypot(ex, ey, ez), vx = a[5] - h[4], vy = a[6] - h[5], vz = a[7] - h[6], ve = Math.hypot(vx, vz); if (e < 0.02 && ve < 0.6) return;
    const t = p.b.translation(), v = p.b.linvel(), kv = ve > 2.2 ? 1 : 0.15; p.b.setTranslation({ x: t.x + ex, y: Math.abs(ey) > 0.3 ? t.y + ey : t.y, z: t.z + ez }, true); p.b.setLinvel({ x: v.x + vx * kv, y: Math.abs(vy) > 3 ? v.y + vy : v.y, z: v.z + vz * kv }, true);
    if (this.mode.raw) { const dy = wrap(a[4] - h[7]); if (Math.abs(dy) > 0.01) { const y = p.yaw + dy * 0.5; p.b.setRotation({ x: 0, y: Math.sin(y / 2), z: 0, w: Math.cos(y / 2) }, true); for (const q of p.hist) q[7] += dy * 0.5; } } if (a[8] & 2) p.stun = Math.max(p.stun, 0.1); if (a[8] & 32) p.down = Math.max(p.down ?? 0, 0.1); else if (p.down < 0.2) p.down = 0; if (Math.abs((a[10] ?? 0) - p.cd) > 0.4) p.cd = a[10];
    for (const q of p.hist) { q[1] += ex; q[3] += ez; if (Math.abs(ey) > 0.3) q[2] += ey; q[4] += vx * kv; q[6] += vz * kv; if (Math.abs(vy) > 3) q[5] += vy; }
    if (e < 3) { p.ox -= ex; p.oz -= ez; if (Math.abs(ey) > 0.3) p.oy -= ey; } else p.ox = p.oy = p.oz = 0;
  }
  unpredict(p) { this.w.w.removeRigidBody(p.b); this.pred = this.pred.filter((q) => q !== p); }
  /** шаг: читает клавиши, шлёт их, считает свои движения. turn(slot, вход) поворачивает вход под камеру */
  step(dt, turn) {
    if (this.host) { const n = performance.now(), e = (n - (this.at ?? n)) / 1000; this.at = n; dt = e > 0.1 ? DT : e; }
    this.acc = Math.min(0.12, (this.acc ?? 0) + dt); const can = this.predictable(), run = ['play', 'hub', 'final'].includes(this.phase?.phase);
    while (this.acc >= DT && !this.dead) {
      this.acc -= DT; this.seq++; const inp = []; for (const slot of [0, 1]) if (this.joined.has(slot)) { const r = read(slot), d = this.mode.raw ? r : turn(r, slot); inp.push([slot, this.seq, +d.x.toFixed(3), +d.z.toFixed(3), r.n, r.h, r.k, r.s]); }
      if (inp.length) { const key = JSON.stringify(inp.map((a) => [a[0], ...a.slice(2)])), hits = (a) => a.slice(4).join(), gap = this.net?.mode === 'relay' ? 5 : 2, ch = key !== this.sentKey; this.sendT++; if (this.host) this.room.handle('host', { t: 'in', a: inp }); else if ((this.sendT >= gap && (ch || this.sendT >= 9)) || (ch && inp.some((a) => hits(a) !== this.sent[a[0]]))) { this.sendT = 0; this.sentKey = key; for (const a of inp) this.sent[a[0]] = hits(a); this.net.fast({ t: 'in', a: inp }); } }
      if (can) for (const a of inp) {
        const me = this.mine(a[0]); let p = this.pred.find((q) => q.id === me?.id); if (!me) continue;
        if (!p) { const s = this.snaps[this.snaps.length - 1]?.map.get(me.id); if (!s) continue; p = { ...(this.mode.spawn ?? spawnBody)(this.w, s[1], 0, s[3], s[4]), id: me.id, hist: [], ox: 0, oy: 0, oz: 0, n: a[4], k: a[6], sl: a[7] }; p.b.setTranslation({ x: s[1], y: s[2], z: s[3] }, true); this.pred.push(p); }
        const press = a[4] > p.n, act = a[6] > p.k, slide = a[7] > p.sl; p.n = a[4]; p.k = a[6]; p.sl = a[7]; const fin = this.g.lp?.[this.phase.ids?.indexOf(me.id)]?.[2]; /* доехал: хозяин руль уже не слушает, и мы не слушаем */ const inpt = run && !fin ? { x: a[2], z: a[3], press, hold: !!a[5], act, slide } : { x: 0, z: 0, idle: true }; if (this.mode.dp) dash(p, inpt, this.mode.dp); if (this.mode.sl) slide(p, inpt, this.mode.sl); if (this.mode.control) this.mode.control(this.w, p, inpt, DT); else walk(this.w, p, inpt, DT, run ? this.mode.walk ?? WALK : { ...WALK, jump: 0 });
      }
      this.room?.tick(); this.w?.step(); if (can) for (const p of this.pred) { const t = p.b.translation(), v = p.b.linvel(); p.hist.push([this.seq, t.x, t.y, t.z, v.x, v.y, v.z, p.yaw]); if (p.hist.length > 150) p.hist.shift(); }
    }
    if (!can && this.pred?.length) for (const p of [...this.pred]) this.unpredict(p);
    for (const p of this.pred ?? []) { const k = Math.exp(-dt * 11); p.ox *= k; p.oy *= k; p.oz *= k; }
  }
  /** своё положение: предсказанное, если есть */
  own(id, s) { const p = this.pred?.find((q) => q.id === id); if (!p) return s; const t = p.b.translation(), v = p.b.linvel(), e = this.acc; return { x: t.x + p.ox + v.x * e, y: t.y + p.oy + (p.on ? 0 : v.y * e), z: t.z + p.oz + v.z * e, vx: v.x, vy: v.y, vz: v.z, yaw: p.yaw, f: (p.on ? 1 : 0) | (p.stun > 0 ? 2 : 0) | (p.dash > 0 ? 4 : 0) | ((s?.f ?? 0) & 120), cd: p.cd }; }
}
