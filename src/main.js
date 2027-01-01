import { Engine, THREE, dispose } from './view/engine.js';
import { wait } from './view/kit.js';
import { Avatar, COLORS } from './view/avatar.js';
import { Fx } from './view/fx.js';
import { Portraits, stage } from './view/stage.js';
import { FILES, VIEWS } from './view/index.js';
import { R, Session } from './client.js';
import './sim/look.js';
import { SEEN, clamp, wrap } from './sim/phys.js';
import { bindView, input, look, pressed } from './input.js';
import { engine as motor, play, tempo, wake } from './sfx.js';
import * as ui from './ui.js';

const $ = (s) => document.querySelector(s), canvas = $('#c'), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let eng, S = null, demo = null, room = null, pick = null, port;
const cam = { pos: V(0, 9, 26), look: V(0, 2, 0), fov: 45, intro: 0 };

// ---------- сцена режима
class View {
  constructor(s) {
    this.s = s; const m = (this.mode = s.mode), W = VIEWS[m.id], scene = (this.scene = new THREE.Scene()), ph = s.world(); this.actors = new Map(); this.dolls = [];
    this.mood = typeof W.mood === 'function' ? W.mood(s.phase.seed) : W.mood; eng.mood(scene, this.mood); this.look = { exp: eng.exp, vig: eng.vig, tint: eng.tint, span: eng.span, at: eng.shadowAt }; this.fx = new Fx(scene, ph, eng);
    this.ctx = { big: ui.big, motor, back: (yaw, pitch, want, dt, i = 0) => back(ph, eyes[i], { yaw: yaw + Math.PI + (performance.now() - look[i].moved < 1500 ? look[i].yaw : (look[i].yaw *= 0.9)), pitch, car: true }, want, dt, cam.snap || eyes[i].fresh), at: B, scene, eng, fx: this.fx, ph, s, mode: m, seed: s.phase.seed, objs: s.objs, podium: s.phase.podium, play, cam, actors: this.actors, info: (id) => s.players.get(id), color: (id) => COLORS[s.players.get(id)?.c ?? 0], colors: COLORS, idx: (id) => s.phase.ids.indexOf(id), mine: (id) => s.players.get(id)?.conn === s.me };
    this.fog = [scene.fog.near, scene.fog.far]; this.v = W.build(this.ctx); for (const p of s.players.values()) this.actor(p); cam.intro = s.phase.phase === 'intro' ? 1 : 0; cam.snap = true; for (const e of eyes) e.fresh = true; tempo(m.id === 'hub' ? 92 : 122);
  }
  actor(p) {
    let a = this.actors.get(p.id); if (a) return a; a = this.v.actor?.(p, COLORS[p.c]) ?? new Avatar(this.v.look?.(p) ?? p.look, p.c); this.actors.set(p.id, a); this.scene.add(a.root);
    a.onLand ??= (q, v) => { if (v > 5) { play('land', clamp(v / 12, 0.3, 1)); this.fx.dust(q.root.position.x, q.root.position.y, q.root.position.z, 6, this.v.dust); } }; a.onStep ??= (q, st) => { play('step', this.ctx.mine(p.id) ? 1 : 0.35, 0.06); if (Math.hypot(st.vx, st.vz) > 4.5) this.fx.dust(st.x, st.y - 0.87, st.z, 1, this.v.dust); }; return a;
  }
  left(p) { const a = this.actors.get(p.id); if (a) { a.dispose(); dispose(a.root); this.actors.delete(p.id); } }
  update(dt) {
    const s = this.s, list = [], me = []; s.objects();
    for (const p of s.players.values()) {
      const st0 = s.sample(p.id), mine = p.conn === s.me, st = mine ? s.own(p.id, st0) : st0, a = st || this.actors.has(p.id) ? this.actor(p) : null; if (!a) continue;
      if (!st) { if (!a.doll) a.root.visible = false; else a.update(dt); continue; } if (a.doll) continue; a.root.visible = true; a.update(dt, st, this.v.floor?.(st) ?? 0); if (a.label) { const d = Math.hypot(st.x - cam.pos.x, st.y - cam.pos.y, st.z - cam.pos.z); a.label.visible = !(mine && !this.mode.flat && !this.mode.cam.side) && d > 3.2; const k = clamp(d / 12, 0.42, 1.3); a.label.scale.set(2.1 * k, 0.46 * k, 1); } if (!this.mode.flat) list.push([p.id, st, mine]);
      if (mine) { const L = look[p.slot], e = eyes[p.slot]; if (behind(this)) { if (!a.st || Math.hypot(a.st.x - st.x, a.st.z - st.z) > 4) { L.yaw = st.yaw + Math.PI; L.pitch = 0.34; e.fresh = true; } /* начало раунда: камера за спиной */ if (e.d < 0.8) a.root.visible = false; /* камера вплотную: не показываем затылок изнутри */ } me.push([p, st, a]); } a.st = st;
    }
    s.ghosts(list); this.me = me.sort((a, b) => a[0].slot - b[0].slot); s.syncParts(); this.v.update(dt, this); this.v.late?.(); this.fx.update(dt);
  }
  ev(m) {
    const a = this.actors.get(m.id);
    if (m.k === 'dance' && a && !a.doll) a.dance = 3; if (m.k === 'dash') { play('dash', 1, 0.05); if (a?.st) this.fx.dust(a.st.x, a.st.y - 0.87, a.st.z, 7, this.v.dust); }
    if (m.k === 'hit') { play('hit', m.f); this.fx.burst(m.x, m.y, m.z, { n: 9, c: ['#fff6dc', '#ffd75e'], sp: 4, up: 2, size: 0.16, life: 0.3, kind: 2, a: 1, glow: 1.6 }); if (this.ctx.mine(m.id)) { eng.shake(0.5 * m.f); eng.flash = 0.12; } else eng.shake(0.16); }
    if (m.k === 'out') { play('out'); if (this.ctx.mine(m.id)) eng.shake(0.6); ui.outed(this.s.players.get(m.id), m); if (this.v.out?.(m, a) !== true && a?.ragdoll && !a.doll) { a.root.visible = true; a.ragdoll(this.ctx.ph, m, 1.1); } }
    this.v.ev?.(m);
  }
  dispose() { this.v.dispose?.(); motor(null); this.fx.dispose(); for (const a of this.actors.values()) { a.dispose(); dispose(a.root); } eng.dome.removeFromParent(); eng.blur = 0; eng.split(false); document.body.classList.remove('split'); junk.push(this.scene); }
}
let view = null;
/** Сцена показывается, когда загружены фото и собраны шейдеры. Старая живёт до этого момента, чтобы общие шейдеры не собирались заново. */
const junk = [], cap = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
function heat(scene) {
  const d = scene.userData; if (d.hot !== undefined) return d.hot; d.hot = false;
  cap(Promise.all(wait), 9000).then(() => cap(eng.warm(scene), 12000)).catch((e) => console.warn(e)).then(() => { d.hot = true; for (const s of junk.splice(0)) if (s.userData.hot) dispose(s); else junk.push(s); if (view?.scene === scene) S?.cmd({ t: 'ready', sd: S.sd }); });
  return false;
}
let due = 0; // через сколько кадров собирать сцену: сборка идёт почти секунду, поэтому сперва на экране появляется доска с правилами
function show(s) { const old = view; view = null; old?.dispose(); if (s?.phase) { due = 2; if (document.hidden) make(); } }
function make() { due = 0; view = new View(S); pick?.light(); /* свет один на всех: пока выбирают себя, он в примерочной */ heat(view.scene); }

// ---------- камера
const A = V(), B = V(), DIR = V(), eyes = [0, 1].map(() => ({ d: 5.6, up: 0, side: 0, pos: V(), look: V(), fresh: true })), SHORT = 3;
/** пешком камера за спиной: только она поворачивает и вид, и направление ходьбы, поэтому они не могут разойтись */
const behind = (v) => v.s.kind !== 'demo' && !v.s.phase.podium && !v.mode.flat && !v.mode.cam.chase && !v.mode.cam.side;
/** сколько места от точки from по направлению dir: шар размером с камеру упирается в стены и потолок */
let probe; const room4 = (ph, from, dir, want) => { probe ??= new R.Ball(0.24); const h = ph.w.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, probe, 0, want, true, undefined, SEEN); return h ? h.time_of_impact : want; };
/** куда отойти, если сзади тесно: [подъём, поворот]. Пешком только вверх, машина поперёк коридора: камера уходит вбок, иначе виден один потолок кабины */
const WALK = [0.25, 0.5, 0.75, 1, 1.25, -0.3, -0.6].map((u) => [u, 0]), CAR = [[0.2, 0], [0.1, 0.6], [0.1, -0.6], [0.15, 1.1], [0.15, -1.1], [0.5, 0], [0.9, 0]];
/** ставит камеру A за спину точки B. Сзади тесно: поднимает её над головой, под потолком опускает, но не вжимает в стену */
function back(ph, e, dir0, want, dt, snap, fall) {
  const at = (up, side) => { const y = dir0.yaw + side, p = Math.max(-0.12, Math.min(1.42, dir0.pitch + up)); return DIR.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)); };
  let up = fall ? 1.1 : 0, side = 0, best = fall ? want : room4(ph, B, at(0, 0), want); for (const [u, w] of dir0.car ? CAR : WALK) { if (best >= SHORT) break; const d = room4(ph, B, at(u, w), want); if (d > best + 0.15) { best = d; up = u; side = w; } }
  e.side = snap ? side : e.side + (side - e.side) * (1 - Math.exp(-dt * 4));
  e.up = snap ? up : e.up + (up - e.up) * (1 - Math.exp(-dt * (Math.abs(up) > Math.abs(e.up) ? 11 : 3))); const dir = at(e.up, e.side), d = fall ? want : room4(ph, B, dir, want); e.d = snap || d < e.d ? d : e.d + (d - e.d) * (1 - Math.exp(-dt * 5)); return A.copy(DIR).multiplyScalar(e.d).add(B);
}
/** чей взгляд: свой у каждого из двоих, наблюдатель смотрит первым */
const eye = (f) => (f[3] ? 0 : f[0].slot);
/** камера одного игрока; возвращает угол обзора */
function follow(v, f, asp, dt) {
  const st = f[1], i = eye(f), L = look[i], e = eyes[i], c = v.mode.cam, now = performance.now(), sp = Math.hypot(st.vx, st.vz);
  if (!input.two) { if (pressed('KeyQ')) L.yaw += dt * 2.4; if (pressed('KeyE')) L.yaw -= dt * 2.4; }
  if (f[3] || ((input.auto || input.two) && sp > 2 && now - L.moved > 1400)) { const d = wrap(st.yaw + Math.PI - L.yaw); if (f[3] || Math.abs(d) < 2.4) L.yaw += d * Math.min(1, dt * (f[3] ? 1.6 : 0.95)); } // телефон, экран пополам и наблюдатель: камера сама встаёт за спину
  B.set(st.x, st.y + 0.75, st.z); back(v.ctx.ph, e, L, (c.dist ?? 5.6) * (asp < 1 ? 1.25 : 1), dt, cam.snap || e.fresh, v.mode.id === 'ice' && st.vy < -6 /* проваливается: смотрим сверху в ту же дыру, лёд не заслоняет */); const k = Math.min(1, e.d / 4) * clamp(1 - e.up * 1.2, 0, 1); B.x -= Math.sin(L.yaw) * 0.9 * k; B.z -= Math.cos(L.yaw) * 0.9 * k; B.y += 0.3 * k; return (asp < 1 ? 66 : 56) + Math.max(0, e.up) * 12;
}
/** кого показываем: своих; если свои выбыли, полторы секунды место, где это случилось, потом живого игрока */
function whom(v, me) {
  if (me.length || v.s.kind === 'demo') { v.last = me[0]; v.lost = 0; return me; } const now = performance.now(); v.lost ||= now;
  if (v.last && now - v.lost < 1500) return [[v.last[0], { ...v.last[1], vx: 0, vy: 0, vz: 0 }, v.last[2]]];
  let p = v.s.players.get(v.watch), a = v.actors.get(v.watch); if (!p || !a?.st || !v.s.sample(v.watch)) { p = null; for (const q of v.s.players.values()) if (v.s.sample(q.id)) { p = q; break; } v.watch = p?.id; if (p && v.last) ui.watch(p.look.name); eyes[0].fresh = true; cam.mix = 0.6; a = p && v.actors.get(p.id); if (p) look[0].yaw = (a?.st?.yaw ?? 0) + Math.PI; }
  return p && a?.st ? [[p, a.st, a, true]] : [];
}
function camera(dt) {
  const v = view, m = v.mode, c = m.cam, podium = v.s.phase.podium, walkCam = behind(v), focus = c.side || m.flat ? v.me ?? [] : whom(v, v.me ?? []), asp = eng.cam.aspect, two = focus.length === 2 && !m.flat && !c.side && !podium; let fov = c.fov ?? 45, hard = false;
  const rate = cam.snap ? 1 : 1 - Math.exp(-dt * 7); eng.split(two); document.body.classList.toggle('split', two);
  if (two) { // двое за одним ноутбуком: у каждого своя половина экрана
    focus.forEach((f, i) => { const q = eng.pair[i], s = eyes[eye(f)], k = walkCam || s.fresh || cam.snap ? 1 : Math.min(1, rate * 1.6); fov = v.v.camera ? v.v.camera(A, B, [f], dt, asp / 2, eye(f)) : follow(v, f, asp / 2, dt); s.pos.lerp(A, k); s.look.lerp(B, walkCam || s.fresh ? 1 : Math.min(1, rate * 2.2)); s.fresh = false; q.userData.at = B.clone(); q.position.copy(s.pos); q.up.set(0, 1, 0); q.lookAt(s.look); q.fov += (fov - q.fov) * rate; q.updateProjectionMatrix(); });
    cam.pos.copy(eng.pair[0].position); cam.intro = 0; cam.snap = false; return;
  }
  if (v.s.kind === 'demo') fov = v.v.demo(A, B, eng.t);
  else if (v.v.camera) fov = v.v.camera(A, B, focus, dt, asp, focus[0] ? eye(focus[0]) : 0) ?? fov;
  else if (podium) fov = v.v.stand(A, B, eng.t, asp);
  else if (walkCam && focus.length) { fov = follow(v, focus[0], asp, dt); eyes[eye(focus[0])].fresh = false; hard = true; }
  else {
    const fit = Math.max(1, (c.asp ?? 1.62) / asp) ** 0.92, k = Math.min(fit, 1.5), near = 1 - k / fit; A.set(...(c.pos ?? [0, 14, 14])).sub(B.set(...(c.look ?? [0, 0, 0]))).multiplyScalar(k).add(B); v.scene.fog.near = v.fog[0] * k; v.scene.fog.far = v.fog[1] * k;
    if (focus[0]) { const { x, z } = focus[0][1]; A.x += x * (0.1 + near * 0.95); B.x += x * (0.07 + near * 0.95); A.z += z * near * 0.5; B.z += z * near * 0.5; } // на узком экране арена не влезает целиком, камера едет за игроком
  }
  if (v.s.phase.phase === 'play') cam.intro = 0; // игра уже идёт: облёт не должен путать стороны
  if (cam.intro > 0 && !hard) { cam.intro = Math.max(0, cam.intro - dt / 2.8); const k = cam.intro ** 2 * (3 - 2 * cam.intro), r = A.distanceTo(B); cam.pos.set(B.x + Math.sin(k * 1.2) * r * (1 - k * 0.25), A.y * (1 - k * 0.55) + 1.2 * k, B.z + (A.z - B.z) * (1 - k * 0.35)); cam.look.copy(B); cam.fov = fov; }
  else if (hard && (cam.mix = Math.max(0, (cam.mix ?? 0) - dt)) === 0) { cam.pos.copy(A); cam.look.copy(B); cam.fov += (fov - cam.fov) * rate; } // вид поворачивается сразу за мышью, без догоняния
  else { const q = hard || c.chase || c.side; cam.pos.lerp(A, q ? Math.min(1, rate * 1.6) : rate); cam.look.lerp(B, q ? Math.min(1, rate * 2.2) : rate); cam.fov += (fov - cam.fov) * rate; }
  if (!hard) cam.mix = 0.45; cam.snap = false; const q = eng.cam; q.position.copy(cam.pos); q.up.set(0, 1, 0); q.lookAt(cam.look); if (Math.abs(q.fov - cam.fov) > 0.02) { q.fov = cam.fov; q.updateProjectionMatrix(); }
}
const turn = (r, slot) => { const y = view && behind(view) ? look[slot].yaw : 0, s = Math.sin(y), k = Math.cos(y); return { ...r, x: r.x * k + r.z * s, z: -r.x * s + r.z * k }; };

// ---------- связь с комнатой
const handlers = () => ({
  old: () => api.leave('У вас разные версии игры. Обновите страницу на обоих устройствах.'), state: (s) => ui.net(s, api), link: () => ui.link(api), phase: (m, fresh) => { if (fresh) show(S); ui.phase(m, fresh, api); }, players: () => ui.players(api), roster: () => ui.roster(api),
  ev: (m) => { view?.ev(m); }, dress: (p) => view?.actors.get(p.id)?.dress?.(view.v.look?.(p) ?? p.look), joined: (p) => { if (S?.hello && !p.bot) play('join'); }, left: (p) => view?.left(p), kicked: () => api.leave('Тебя убрали из комнаты'), full: (m) => (S.kind === 'guest' && !m.slot ? api.leave('В комнате уже 8 человек.') : ui.toast('В комнате уже 8 человек')), taken: (m) => ui.taken(m), guest: () => ui.toast('Кто-то вошёл по коду и выбирает себя'), stale: () => ui.toast('У друга открыта старая версия игры. Пусть обновит страницу.'), keep: (l) => ui.keep(l, api),
});
function startDemo() { S?.close(); const h = { state() {}, link() {}, phase: (m, f) => f && show(S), players() {}, roster() {}, ev() {}, left: (p) => view?.left(p) }; S = new Session('solo', h); S.begin(); S.kind = 'demo'; S.room.setBots(6); }
export const api = {
  get s() { return S; }, eng: () => eng, get view() { return view; }, portrait: (l, cb) => port.get(l, cb),
  open(kind, code) { const old = S; S = null; old?.close(); view?.dispose(); view = null; S = new Session(kind, handlers(), { code }); S.begin(); },
  leave(msg) { startDemo(); ui.home(api, msg); },
  stage(on) { if (on && !pick) { eng.split(false); document.body.classList.remove('split'); pick = stage(eng); } if (!on && pick) { const p = pick; pick = null; p.av?.dispose(); dispose(p.scene); if (view) { eng.mood(view.scene, view.mood); cam.snap = true; } } return pick; },
  dance() { S?.cmd({ t: 'dance', slot: 0 }); },
};

async function early() { if (!navigator.connection?.saveData) for (const f of FILES) await fetch(f, { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {}); }
let last = 0;
function frame(now) {
  requestAnimationFrame(frame); const real = now - last; last = now; const dt = Math.min(0.05, real / 1000); if (due && !--due && S?.phase) make(); if (S && view) S.step(dt, turn); // шаг может сменить сцену, поэтому он первый
  const sc = pick?.scene ?? view?.scene, hot = !!sc && heat(sc); canvas.classList.toggle('on', hot); ui.loading(!hot && !pick && (!!view || due > 0));
  port.tick();
  if (S && view) view.update(dt);
  if (!hot) eng.ft = Math.min(eng.ft, 18); // пока грузится, качество не снижаем
  else if (pick) { pick.update(dt); eng.scene = pick.scene; eng.rp.scene = pick.scene; const p = eng.cam, a = p.aspect, wide = a > 1.05; p.fov = 30; p.position.set(0, 1.35, wide ? 5.2 : 6.4); p.lookAt(0, wide ? 0.95 : 0.35, 0); if (wide) p.setViewOffset(innerWidth, innerHeight, innerWidth * -0.2, 0, innerWidth, innerHeight); p.updateProjectionMatrix(); eng.render(dt, real); p.clearViewOffset(); cam.fov = 30; }
  else if (view) { camera(dt); eng.fitShadow(false, B); eng.render(dt, real); }
  ui.tick(api, dt);
}
(async () => {
  try {
    eng = new Engine(canvas); ui.init(api); await Promise.all([R.init(), eng.sky(), document.fonts.load('900 40px "Fira Sans Extra Condensed"', 'Аә'), document.fonts.load('600 20px "Golos Text"', 'Аә')]); port = new Portraits(eng); bindView(canvas); if (!ui.invited()) startDemo(); eng.onq = () => eng.fitShadow(true); window.__p = { api, eng, get view() { return view; }, get S() { return S; }, cam, look, input, THREE }; requestAnimationFrame(frame); ui.ready(api); setTimeout(early, 4000);
  } catch (e) { console.error(e); ui.fail(e); }
})();
addEventListener('pagehide', () => { if (S?.kind === 'host') S.net?.all({ t: 'bye' }); });
for (const e of ['pointerdown', 'click', 'touchend', 'keydown']) addEventListener(e, wake); // айфон включает звук только по отпусканию пальца
