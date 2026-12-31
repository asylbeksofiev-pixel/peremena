// Каждая игра доигрывается ботами до победителя. Запуск: node test/bots.test.mjs (частями: см. only)
import assert from 'node:assert/strict';
import R from '../vendor/rapier.js';
import { Room, MAX } from '../src/sim/room.js';
import { cleanLook, FACE_MAX } from '../src/sim/look.js';
import { GAMES } from '../src/modes/index.js';
import race, { TRACK, HALF } from '../src/modes/race.sim.js';
import { level } from '../src/modes/flip.sim.js';
await R.init();

const only = process.argv[2]?.split(','); // node test/bots.test.mjs ball,race: только эти игры; rules: только правила
for (const n of [2, 4, 8]) for (const m of GAMES.filter((g) => !only || only.includes(g.id))) {
  const evs = {}, res = []; let bytes = 0, snaps = 0;
  const room = new Room(R, { send() {}, all(e) { if (e.t === 'ev') evs[e.k] = (evs[e.k] ?? 0) + 1; if (e.t === 'phase' && e.phase === 'result') res.push(e.result); }, fast(s, net) { const j = JSON.stringify(s); if (net) { snaps++; bytes += j.length; } assert(!j.includes('null') || s.g.b === null || j.replace(/"b":null/, '').includes('null') === false, m.id + ': NaN в снимке ' + j.slice(0, 300)); } }, 7 + n);
  room.setBots(n - 1); room.join(null, -99, { name: 'x' });
  assert.equal(room.players.size, n);
  room.startGame(m.id); const t0 = performance.now(); let k = 0;
  while (!res.length && k < 60 * 240) { room.tick(); k++; }
  assert(res.length, m.id + ': нет победителя');
  assert.equal(res[0].length, n); assert.equal(res[0][0].place, 0);
  console.log(`${m.id.padEnd(7)} n=${n} ${(k / 60).toFixed(0).padStart(3)} с, шаг ${((performance.now() - t0) / k).toFixed(2)} мс, снимок ${Math.round(bytes / snaps)} б`, JSON.stringify(evs), res[0].map((r) => r.grade + (r.label ? '(' + r.label + ')' : '')).join(' '));
  while (room.mode.id !== 'hub') room.tick();
}
if (only && !only.includes('rules')) process.exit(0);
// турнир до пьедестала
{ let fin = 0; const room = new Room(R, { send() {}, all(e) { if (e.t === 'phase' && e.phase === 'final') fin++; }, fast() {} }, 3); room.setBots(3); room.join(null, -99, {}); room.startCup(2); for (let k = 0; k < 60 * 400 && !fin; k++) room.tick(); assert(fin, 'турнир не дошёл до финала'); assert([...room.players.values()].every((p) => p.grades.length === 2)); for (let k = 0; k < 300; k++) room.tick(); { const w = room.g.ps.find((p) => p.id === room.podium[0]); assert(w.b.translation().y > 1.34 + 0.8, 'победитель стоит на пьедестале'); } while (room.phase === 'final') room.tick(); assert.equal(room.phase, 'hub'); }
// выход игрока посреди игры и переполнение
{ const sent = []; const room = new Room(R, { send: (c, m) => sent.push([c, m.t]), all() {}, fast() {} }, 5); for (let i = 0; i < MAX; i++) room.join('c' + i, 0, { name: 'И' + i }); room.join('c9', 0, {}); assert.deepEqual(sent.at(-1), ['c9', 'full']); room.startGame('sumo'); for (let i = 0; i < 400; i++) room.tick(); room.leave('c0'); room.leave('c1'); for (let i = 0; i < 100; i++) room.tick(); assert.equal(room.players.size, MAX - 2); }
// чужие данные не проходят
{ const l = cleanLook({ name: '<img onerror=1>\u202e\n' + 'я'.repeat(99), face: 'javascript:alert(1)', skin: 'url(x)', hair: '__proto__', tall: 1e9 }); assert.equal(l.face, null); assert.equal(l.skin, '#eebd98'); assert.equal(l.hair, 'straight'); assert(l.name.length <= 14); assert.equal(l.tall, 1.1); assert.equal(cleanLook({ face: 'data:image/jpeg;base64,' + 'A'.repeat(FACE_MAX) }).face, null); assert.equal(cleanLook(null).name, 'Игрок'); }
// гости не командуют
{ const room = new Room(R, { send() {}, all() {}, fast() {} }, 5); room.join('c1', 0, {}); for (const m of [{ t: 'start', id: 'sumo' }, { t: 'bots', n: 7 }, { t: 'cup' }, null, 5, { t: 'in', a: 'x' }, { t: 'in', a: [[0, 1, 1e9, NaN, 1]] }]) room.handle('c1', m); assert.equal(room.phase, 'hub'); assert.equal(room.players.size, 1); assert.equal([...room.players.values()][0].inp.x, 1); }
// трасса не пересекает сама себя, коридор всегда проходим
for (let i = 0; i < TRACK.length; i++) for (let k = i + 16; k < TRACK.length; k++) if (TRACK.length - k + i > 16) assert(Math.hypot(TRACK[i].x - TRACK[k].x, TRACK[i].z - TRACK[k].z) > HALF * 2 + 0.9, `трасса: ${i} и ${k} слишком близко`);
for (let s = 0; s < 300; s++) { const { f, c } = level(s); f.forEach((v, i) => assert(v === 1 || c[i] === 1, 'коридор')); }
// гость обновил страницу: персонаж тот же и слушается
{ const room = new Room(R, { send() {}, all() {}, fast() {} }, 5); room.join('c1', 0, { name: 'Г' }); const p = [...room.players.values()][0]; room.handle('c1', { t: 'in', a: [[0, 900, 1, 0, 3]] }); room.handle('c1', { t: 'hi' }); room.handle('c1', { t: 'join', slot: 0, look: { name: 'Г' } }); room.handle('c1', { t: 'in', a: [[0, 1, 0, -1, 0]] }); assert.equal(room.players.size, 1); assert.equal(p.inp.z, -1); }
// занятое имя, вышедшие на заставке, пустая игра, конец по времени
{ const sent = []; const room = new Room(R, { send: (c, m) => sent.push(c + m.t), all() {}, fast() {} }, 5); room.join('c1', 0, { name: 'Бек' }); room.join('c2', 0, { name: 'бек' }); assert.deepEqual([room.players.size, sent.at(-1)], [1, 'c2taken']);
  room.join('c2', 0, { name: 'Дана' }); room.setBots(2); room.startGame('paint'); const ids = room.state().ids; room.leave('c1'); assert.deepEqual(room.state().ids, ids, 'номера игроков не сдвигаются'); }
{ const room = new Room(R, { send() {}, all() {}, fast() {} }, 5); room.join('c1', 0, { name: 'А' }); room.join('c2', 0, { name: 'Б' }); room.startGame('potato'); room.leave('c1'); room.leave('c2'); for (let i = 0; i < 60 * 30; i++) room.tick(); assert.equal(room.mode.id, 'hub'); }
for (const id of ['sumo', 'flip']) { let res = null; const room = new Room(R, { send() {}, all: (e) => { if (e.phase === 'result') res ??= e.result; }, fast() {} }, 5); room.join('c1', 0, { name: 'А' }); room.join('c2', 0, { name: 'Б' }); room.startGame(id);
  for (let i = 0; i < 60 * 400 && !res; i++) { for (const p of room.players.values()) if (p.conn && id === 'sumo') { const q = room.g.ps.find((a) => a.id === p.id), t = q?.b?.translation(); if (t) { p.inp.x = Math.max(-1, Math.min(1, (p.slot + (p.conn === 'c1' ? -1 : 1) - t.x))); p.inp.z = Math.max(-1, Math.min(1, -t.z)); } } room.tick(); } assert(res, id + ' не закончилась'); if (id === 'sumo') assert.deepEqual(res.map((r) => r.place), [0, 0]); }
// старт ждёт, пока арена загрузится у всех людей, но не вечно
{ const ph = []; const room = new Room(R, { send() {}, all: (e) => e.t === 'phase' && ph.push([e.phase, e.hold]), fast() {} }, 5); room.join('host', 0, {}); room.join('c1', 0, {}); room.startGame('sumo'); const sd = room.g.seed;
  for (let i = 0; i < 400; i++) room.tick(); assert.equal(room.phase, 'intro'); room.handle('host', { t: 'ready', sd }); room.handle('c1', { t: 'ready', sd: 1 }); for (let i = 0; i < 100; i++) room.tick(); assert.equal(room.phase, 'intro');
  room.handle('c1', { t: 'ready', sd }); assert.deepEqual(ph.at(-1), ['intro', false]); for (let i = 0; i < 60 * 16.5; i++) room.tick(); assert.equal(room.phase, 'play');
  room.startGame('ice'); for (let i = 0; i < 60 * 29; i++) room.tick(); assert.notEqual(room.phase, 'intro'); room.startGame('sumo'); room.leave('c1'); room.handle('host', { t: 'ready', sd: room.g.seed }); assert.equal(room.wait.size, 0); }
// правила есть у каждой игры, и если все нажали «понятно», ждать не надо
for (const m of GAMES) assert(m.rule && m.how.length >= 2, m.id + ': нет объяснения');
{ const room = new Room(R, { send() {}, all() {}, fast() {} }, 5); room.join('host', 0, { name: 'А' }); room.join('c1', 0, { name: 'Б' }); room.startGame('sumo'); for (const c of ['host', 'c1']) room.handle(c, { t: 'ready', sd: room.g.seed });
  room.handle('c1', { t: 'in', a: [[0, 1, 0, 0, 1]] }); room.tick(); assert.equal(room.state().go, 0, 'случайный пробел закрыл правила'); room.handle('host', { t: 'go' }); for (let i = 0; i < 240; i++) room.tick(); assert.deepEqual([room.phase, room.state().go, room.state().all], ['intro', 1, 2]); room.handle('c1', { t: 'in', a: [[0, 2, 0, 0, 2]] }); for (let i = 0; i < 200; i++) room.tick(); assert.equal(room.phase, 'play'); }
// пропала связь или уснула вкладка: персонаж не должен идти сам
{ const room = new Room(R, { send() {}, all() {}, fast() {} }, 5); room.join('c1', 0, { name: 'Г' }); room.handle('c1', { t: 'in', a: [[0, 1, 1, 0, 0]] }); const p = [...room.players.values()][0]; for (let i = 0; i < 60; i++) room.tick(); assert.equal(p.inp.x, 1); for (let i = 0; i < 30; i++) room.tick(); assert.equal(p.inp.x, 0); }
// список для догрузки совпадает с папкой
{ const { readFileSync, readdirSync } = await import('node:fs'), list = new Function(readFileSync(new URL('../src/view/index.js', import.meta.url), 'utf8').match(/export const FILES = [\s\S]*?;\n/)[0].replace('export const FILES =', 'return'))(), root = new URL('../assets/', import.meta.url); assert.deepEqual([...list].sort(), ['models', 'tex'].flatMap((d) => readdirSync(new URL(d, root)).map((f) => `assets/${d}/${f}`)).sort()); }
// новичок на гонках успевает доехать, даже если боты уже финишировали
{ const room = new Room(R, { send() {}, all() {}, fast() {} }, 5); room.join('host', 0, { name: 'Я' }); room.setBots(7); room.startGame('race'); room.handle('host', { t: 'ready', sd: room.g.seed }); let me;
  for (let k = 0; k < 60 * 300 && room.phase !== 'result'; k++) { me = room.g.ps.find((q) => !q.pl.bot); if (room.phase === 'play') { me.ai.off = 0; const i = race.bot(room.g, me), v = me.b.linvel(); room.handle('host', { t: 'in', a: [[0, k + 1, i.x, Math.hypot(v.x, v.z) > 11 && i.z < 0 ? 0 : i.z, 0]] }); } room.tick(); } assert(me.done, 'новичок не доехал'); }
// главные сообщения идут по порядку номеров, снимок несёт последний номер: так гость замечает потерю
{ let last = 0, snap; const room = new Room(R, { send() {}, all: (m) => { if (m.t === 'ev') return; assert.equal(m.r, last + 1, m.t); last = m.r; }, fast: (m) => { snap = m; } }, 7); room.join('host', 0, { name: 'Я' }); room.setBots(3); room.startGame('sumo'); room.handle('host', { t: 'ready', sd: room.g.seed }); room.handle('host', { t: 'roster', list: [] }); for (let i = 0; i < 60 * 20; i++) room.tick(); assert(last > 5); assert.equal(snap.r, last); }
// готовность: вышедшего не ждём, вошедшего во время правил тоже
{ const room = new Room(R, { send() {}, all() {}, fast() {} }, 9); for (const c of ['host', 'a', 'b']) room.join(c, 0, { name: c }); room.startGame('sumo'); room.join('late', 0, { name: 'late' }); assert.equal(room.state().all, 3); room.handle('late', { t: 'go' }); assert.equal(room.state().go, 0); room.handle('host', { t: 'go' }); room.handle('a', { t: 'go' }); assert(room.left > 5); room.leave('b'); assert(room.left < 4, 'ждём вышедшего'); }
// v2. Управление: зажатый пробел прыгает снова и снова, отпустил и прыжки кончились; рывок роняет на две секунды; подкат выбивает мяч
{ const play = (id, bots = 1) => { const evs = [], room = new Room(R, { send() {}, all: (e) => e.t === 'ev' && evs.push(e), fast() {} }, 5); room.join('host', 0, { name: 'Я' }); room.join('c1', 0, { name: 'Друг' }); room.startGame(id); for (const c of ['host', 'c1']) { room.handle(c, { t: 'ready', sd: room.g.seed }); room.handle(c, { t: 'go' }); } while (room.phase !== 'play') room.tick(); let q = 1; const [a, b] = ['host', 'c1'].map((c) => room.g.ps.find((p) => p.pl.conn === c)); return { room, a, b, evs, send: (x, z, o = {}) => room.handle('host', { t: 'in', a: [[0, ++q, x, z, o.n ?? 0, o.hold ?? 0, o.k ?? 0, o.s ?? 0]] }), run: (sec, f) => { for (let i = 0; i < sec * 60; i++) { f?.(i); room.tick(); } } }; };
  { const t = play('buns'); let hops = 0, was = 0; const count = () => { const v = t.a.b.linvel().y; if (v > 4 && was <= 4) hops++; was = v; }; t.run(4, () => { t.send(0, 0, { hold: 1 }); count(); }); assert(hops >= 4, 'зажатый пробел: прыжков ' + hops); t.run(1.2, () => t.send(0, 0)); hops = 0; t.run(2, () => { t.send(0, 0); count(); }); assert.equal(hops, 0, 'пробел отпущен, а прыжки идут'); }
  { const t = play('buns'), put = (p, x, z) => { p.b.setTranslation({ x, y: 1, z }, true); p.b.setLinvel({ x: 0, y: 0, z: 0 }, true); }; put(t.a, -6, 0); put(t.b, -4.4, 0); t.a.yaw = Math.PI / 2; t.run(0.3, () => t.send(0.01, 0)); t.run(0.35, () => t.send(1, 0, { k: 1 })); assert(t.b.down > 1.4, 'рывок не сбил с ног'); const x = t.b.b.translation().x; t.b.inp.x = 0; let up = 0; for (let i = 0; i < 180 && t.b.down > 0; i++) { t.room.tick(); up++; } assert(up > 70 && up < 125, 'лежит ' + up / 60); void x; }
  { const t = play('ball'), ball = t.room.g.st.ball; t.a.b.setTranslation({ x: 0, y: 1, z: 4 }, true); ball.setTranslation({ x: 3, y: 0.5, z: 4 }, true); ball.setLinvel({ x: 0, y: 0, z: 0 }, true); t.run(0.25, () => t.send(1, 0)); t.run(0.5, () => t.send(1, 0, { s: 1 })); assert(t.evs.some((e) => e.k === 'slide') && t.evs.some((e) => e.k === 'kick'), 'подкат не выбил мяч'); assert(ball.linvel().x > 4); }
  // «начать заново» и пропуск итогов
  { const t = play('sumo'); t.run(3); t.room.handle('c1', { t: 'again' }); assert.equal(t.room.phase, 'play', 'заново жмёт только хозяин'); const sd = t.room.g.seed; t.room.handle('host', { t: 'again' }); assert.equal(t.room.phase, 'intro'); assert.equal(t.room.mode.id, 'sumo'); assert.notEqual(t.room.g.seed, sd); }
  { const t = play('buns'); while (t.room.phase === 'play') t.room.tick(); while (t.room.phase === 'round') t.room.tick(); assert.equal(t.room.phase, 'result'); t.room.handle('host', { t: 'go' }); t.run(0.2); assert.equal(t.room.phase, 'result', 'ждём второго'); t.room.handle('c1', { t: 'go' }); t.run(0.2); assert.notEqual(t.room.phase, 'result', 'итоги не закрылись'); } }
// в «вверх ногами» камера не гонится за игроком: выбывает только тот, кто отстал за край или упал
{ const { default: flip, LATE, span } = await import('../src/modes/flip.sim.js'); assert(LATE > 6 && typeof span === 'function' && flip.id === 'flip'); for (let s = 0; s < 40; s++) { const { up, lv } = level(s); assert(up.some(Boolean) && Math.max(...lv) >= 1, 'нет этажа наверх'); } }
console.log('всё прошло');
