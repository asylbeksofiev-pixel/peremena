// Экраны и надписи поверх игры. Имена и коды вставляются только через textContent.
import qrcode from '../vendor/qrcode.js';
import { LEN, fixCode } from './net.js';
import { DEFAULT, FACE_MAX, HAIR, TOP, cleanLook } from './sim/look.js';
import { GAMES, byId } from './modes/index.js';
import { LAPS, TRACK } from './modes/race.sim.js';
import { boardSpots } from './modes/hub.sim.js';
import { iconURL } from './view/common.js';
import { COLORS } from './view/avatar.js';
import { bindTouch, input, look as view, touch } from './input.js';
import { play, sound } from './sfx.js';

const $ = (s) => document.querySelector(s);
/** h('div.a.b', { onclick }, дети...) */
export function h(tag, o, ...kids) {
  if (o instanceof Node || typeof o === 'string' || Array.isArray(o)) { kids.unshift(o); o = {}; }
  const [t, ...cl] = tag.split('.'), e = document.createElement(t || 'div'); if (cl.length) e.className = cl.join(' ');
  for (const [k, v] of Object.entries(o ?? {})) { if (v === undefined || v === null || (v === false && !k.startsWith('aria'))) continue; if (k.startsWith('aria')) e.setAttribute(k, v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') Object.assign(e.style, v); else if (k in e) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false)); return e;
}
const btn = (cls, text, f, o = {}) => h('button.btn' + cls, { type: 'button', onclick: () => { play('click'); f(); }, ...o }, text);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { toast('Память браузера заполнена: удали пару фото из списка'); return false; } } };
let cls = store.get('prmn-class', []).map(cleanLook); // список класса: живёт только в этом браузере
const uid = () => Math.random().toString(36).slice(2, 10);
const icons = new Map(), icon = (id) => { if (!icons.has(id)) icons.set(id, iconURL(id)); return icons.get(id); };
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);

let root, screen, hud, over, modal, toasts, A;
export function init(api) {
  A = api; root = $('#ui'); hud = h('div#hud', { hidden: true }); over = h('div#over'); screen = h('div#screen'); modal = h('div#modal'); toasts = h('div#toasts', { role: 'status', 'aria-live': 'polite' }); hud.id = 'hud'; over.id = 'over'; screen.id = 'screen'; modal.id = 'modal'; toasts.id = 'toasts'; root.append(hud, over, screen, modal, toasts);
  input.onKey = (e) => { if (e.code === 'Escape') { if (modal.firstChild) close(); else if (!hud.hidden && !screen.firstChild) settings(); return; } if (screen.firstChild || modal.firstChild) return; if (e.code === 'KeyC') A.camera(); if (e.code === 'KeyF') A.dance(); if (e.code === 'KeyH' && !hud.hidden) help(); if (e.code === 'KeyM' && A.s?.host && !hud.hidden) games(); };
  addEventListener('beforeunload', (e) => { if (A.s?.kind === 'host' && [...A.s.players.values()].some((p) => p.conn !== 'host' && !p.bot)) e.preventDefault(); }); buildHud();
}
export const invited = () => fixCode(location.hash.slice(1)).length === LEN; // пришёл по ссылке или QR
export const loading = (on) => root.classList.toggle('load', on);
export function ready(api) { $('#boot').classList.add('gone'); setTimeout(() => $('#boot').remove(), 600); const code = fixCode(location.hash.slice(1)); if (code.length === LEN) enter(code); else home(api); addEventListener('hashchange', () => { const c = fixCode(location.hash.slice(1)); if (c.length === LEN && A.s?.code !== c) enter(c); }); }
export function fail(e) { $('#boot').replaceChildren(h('p', 'Игра не запустилась. Нужен браузер с WebGL 2: свежий Chrome, Edge, Safari или Firefox.'), h('small', String(e?.message ?? e).slice(0, 200))); }
export function toast(t) { const e = h('div.toast', t); toasts.append(e); while (toasts.children.length > 3) toasts.firstChild.remove(); setTimeout(() => e.classList.add('gone'), 3200); setTimeout(() => e.remove(), 3600); }
const set = (...k) => { screen.replaceChildren(...k); root.classList.toggle('menu', k.length > 0); input.block = k.length > 0 || !!modal.firstChild; };
let back = null; const open = (title, ...k) => { back = document.activeElement; const p = h('section.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', h('h2', title), h('button.x', { type: 'button', 'aria-label': 'Закрыть', onclick: close }, svg('x'))), h('div.body', ...k)); modal.replaceChildren(h('div.veil', { onclick: close }), p); input.block = true; p.querySelector('button:not(.x), input')?.focus({ preventScroll: true }); return p; };
export function close() { modal.dispatchEvent(new Event('close')); modal.replaceChildren(); input.block = !!screen.firstChild; back?.focus?.({ preventScroll: true }); if (document.activeElement?.tagName === 'BUTTON' && !screen.firstChild) document.activeElement.blur(); }
const P = { x: 'M5 5l14 14M19 5L5 19', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6', how: 'M9 9a3 3 0 115 2.2c-1.2.9-2 1.5-2 3M12 18v.2', qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v2M14 20h2M18 18h2v2', cam: 'M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7z', board: 'M4 4h16v11H4zM8 20l2-5M16 20l-2-5M8 8h8M8 11h5', dance: 'M12 3a2 2 0 100 4 2 2 0 000-4M5 6l5 3h4l5-4M10 9v6l-4 6M14 9v5l4 3-1 4', plus: 'M12 5v14M5 12h14', pen: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4', out: 'M10 4H4v16h6M14 8l4 4-4 4M18 12H9', two: 'M2 7h9v10H2zM13 7h9v10h-9zM5 14h3M16 14h3' };
function svg(n) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', P[n]); s.append(p); return s; }
const face = (l, c) => { const i = h('img.face', { alt: '', width: 80, height: 80, draggable: false }); if (c !== undefined) i.style.setProperty('--c', COLORS[c]); A.portrait(l, (u) => (i.src = u)); return i; };

// ---------- первый экран
export function home(api, msg) {
  history.replaceState(null, '', location.pathname + location.search); hud.hidden = true; over.replaceChildren(); close(); A.stage(false);
  const cells = h('input.code', { inputMode: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, maxLength: 9, placeholder: 'КОД', 'aria-label': 'Код комнаты, шесть знаков', oninput: () => { cells.value = fixCode(cells.value); go.disabled = cells.value.length < LEN; if (cells.value.length === LEN) go.focus(); }, onkeydown: (e) => { if (e.key === 'Enter' && cells.value.length === LEN) enter(cells.value); } }), go = btn('.blue', 'Войти', () => enter(cells.value), { disabled: true });
  set(h('main.home', h('div.page', h('p.sub', 'Игры на одном экране и по сети, 2–8 человек'), h('h1', 'Перемена'), msg && h('p.note', { role: 'alert' }, msg),
    btn('.blue.big', 'Создать комнату', () => { A.open('host'); who(0); }), h('div.or', h('span', 'или войди к другу')), h('div.join', cells, go), btn('.line', 'Поиграть с ботами', () => { A.open('solo'); A.s.cmd({ t: 'bots', n: 3 }); who(0); }))), h('div.corner', h('button.ic', { type: 'button', 'aria-label': 'Настройки', onclick: () => settings() }, svg('gear'))));
}
function enter(code) { code = fixCode(code); if (code.length < LEN) return; history.replaceState(null, '', '#' + code); A.open('guest', code); set(h('main.home', h('div.page.wait', h('p.sub', 'Комната ' + code), h('h2.hand', { id: 'waitT' }, 'Ищу комнату'), h('div.dots', h('i'), h('i'), h('i')), h('p.note', { id: 'waitN', hidden: true }), btn('.line', 'Отмена', () => A.leave())))); }
const why = { none: 'Комнаты с таким кодом нет. Проверь код или попроси друга открыть игру.', offline: 'Нет связи с интернетом или сеть блокирует игру. Попробуй раздать интернет с телефона.', gone: 'Хозяин закрыл комнату.' };
export function net(s) {
  if (s === 'welcome') { lostBox(false); if ($('.wait') || (!A.s.joined.size && !$('.who'))) who(0); return; }
  if (A.s?.host) { if (s === 'offline') toast('Нет связи: друзья не смогут войти. Играть на этом экране можно.'); link(); return; }
  if (why[s]) { if (s === 'gone') return A.leave(why.gone); const n = $('#waitN'); if (n) { n.hidden = false; n.textContent = why[s]; $('#waitT').textContent = 'Не нашёл'; $('.dots').hidden = true; } else if (s === 'none') A.leave('Связь с комнатой пропала.'); }
  if (s === 'lost') lostBox(true);
}
let lost; function lostBox(on) { lost?.remove(); lost = null; if (on && !$('.wait')) { lost = h('div.lost', 'Связь пропала, подключаюсь снова'); root.append(lost); } }

// ---------- выбор себя
let slotNow = 0, edit = null, chosen = '', takenKey = '';
const low = (s) => s.toLowerCase(), busy = (slot) => new Set([...A.s.players.values()].filter((p) => !p.bot && !(p.conn === A.s.me && p.slot === slot)).map((p) => low(p.look.name)));
function all() { const s = A.s, own = s.host ? cls : s.roster, me = store.get('prmn-me', null); const list = own.map((l) => ({ ...l })); if (!s.host && me && !list.some((l) => l.name === me.name)) list.unshift({ ...cleanLook(me), mine: true }); return list; }
/** sel: кого человек уже выбрал сам; при обновлении списка выбор не меняем */
export function who(slot, sel) {
  slotNow = slot; edit = null; hud.hidden = true; const st = A.stage(true), list = all(), taken = busy(slot); takenKey = [...taken].join('|'); let cur = list.find((l) => l.name === (sel ?? A.s.joined.get(slot)?.name ?? store.get('prmn-last' + slot, ''))) ?? null; if (cur && taken.has(low(cur.name))) cur = null; if (!cur && sel === undefined && A.s.host) cur = list.find((l) => !taken.has(low(l.name))) ?? null; chosen = cur?.name ?? '';
  st.show(cur ?? cleanLook({ ...DEFAULT, topColor: '#1f5fd6' })); const grid = h('div.grid', { role: 'listbox', 'aria-label': 'Список класса' }), go = btn('.blue.big', '', () => sit(cur), { disabled: !cur }), label = () => { go.textContent = cur ? 'Играть за: ' + cur.name : 'Сначала выбери себя'; go.disabled = !cur; }; label();
  const pickOne = (l, e) => { cur = l; chosen = l.name; st.show(l); st.cheer(); play('click'); for (const x of grid.children) x.setAttribute('aria-selected', x === e); label(); };
  grid.append(...list.map((l) => { const e = h('button.kid', { type: 'button', role: 'option', 'aria-selected': cur === l, disabled: taken.has(low(l.name)), onclick: () => pickOne(l, e) }, face(l), h('b', l.name), taken.has(low(l.name)) && h('small', 'уже играет')); return e; }), h('button.kid.add', { type: 'button', onclick: () => editor(null) }, h('span.plus', svg('plus')), h('b', 'Новый')));
  set(h('main.who' + (sel === undefined ? '' : '.still'), h('div.page', h('p.sub', slot ? 'Второй игрок: стрелки и Enter' : A.s.code ? 'Комната ' + A.s.code : 'Игра с ботами'), h('h2.hand', list.length ? 'Кто ты?' : 'Создай себя'), list.length ? grid : h('div.empty', h('p', 'Добавь себя и друзей: фото лица, причёска, одежда. Потом каждый выберет себя из списка.'), btn('.blue', 'Добавить первого', () => editor(null))),
    list.length > 0 && go, h('div.row', cur && (A.s.host || cur.mine) && btn('.line', 'Изменить', () => cur && editor(cur)), list.length > 0 && btn('.line', 'Список класса', () => klass(), { hidden: !A.s.host }), btn('.line', 'Назад', () => (A.s.joined.size ? enterGame() : A.leave()))))));
  if (!list.length && !A.s.host) editor(null);
}
function sit(l) { const { mine, ...look } = l; A.s.join(slotNow, look, edit === 'keep'); store.set('prmn-last' + slotNow, l.name); if (!A.s.host && !slotNow) store.set('prmn-me', look); input.two = A.s.joined.has(1); enterGame(); }
function enterGame() { A.stage(false); set(); hud.hidden = false; if (A.s.host) A.s.cmd({ t: 'roster', list: cls }); players(); phase(A.s.phase, false); const tip = () => { if (store.get('prmn-tip', 0)) return; store.set('prmn-tip', 1); toast(touch ? 'Стик слева, кнопка справа, камеру крути пальцем' : 'WASD или стрелки: бег. Камеру крути мышью с зажатой кнопкой.'); }; if (A.s.kind === 'host' && !enterGame.seen) { enterGame.seen = true; invite(); modal.addEventListener('close', tip, { once: true }); } else tip(); }
/** гость попросил запомнить его в списке */
export function keep(l) { const i = cls.findIndex((q) => q.name === l.name); if (i >= 0 || cls.length >= 60) return; cls.push({ ...l, id: uid() }); if (store.set('prmn-class', cls)) A.s.cmd({ t: 'roster', list: cls }); }
/** список или занятые места изменились, пока человек выбирает */
function again() { if (!$('.who') || edit) return; const y = $('.grid')?.scrollTop; who(slotNow, chosen); if (y) $('.grid').scrollTop = y; }
export function roster() { if (!A.s?.host) again(); }
export function taken(m) { toast(`«${m.name}» уже играет. Выбери другого ученика или измени имя.`); input.two = A.s.joined.has(1); who(m.slot); }

const SKIN = ['#f7d3b5', '#eebd98', '#dca57c', '#c98f66', '#a06a45', '#6f4630'], HCOL = ['#17151a', '#3a2318', '#6b3a22', '#a8642e', '#d9b36a', '#b8b4ae', '#a33a2a', '#3b5fb5'], CLOTH = ['#1f5fd6', '#e5484d', '#f2b01e', '#2f8f4e', '#7b4fd0', '#e0752c', '#189a94', '#f1f2f4', '#23262e', '#d8599a'], LEGC = ['#1a1c26', '#34507f', '#5b5f68', '#6b4a35', '#b9a27a', '#7a2d3a'];
const HN = { short: 'Короткие', straight: 'Чёлка', wavy: 'Кудри', long: 'Длинные', pony: 'Хвост', none: 'Без волос' }, TN = { hoodie: 'Худи', tee: 'Футболка', shirt: 'Рубашка', suit: 'Костюм' };
function editor(from) {
  const isNew = !from; let l = cleanLook(from ?? { ...DEFAULT, name: '', skin: SKIN[1], hair: HAIR[(Math.random() * 5) | 0], hairColor: HCOL[(Math.random() * 3) | 0], topColor: CLOTH[(Math.random() * 7) | 0] }); if (isNew) l.name = ''; edit = 'edit'; const st = A.stage(true), old = from?.name, upd = (o) => { l = { ...l, ...o }; st.show(l); }; upd({});
  const colors = (title, key, list) => h('fieldset', h('legend', title), h('div.sw', list.map((c, i) => h('button.dot', { type: 'button', 'aria-label': title + ' ' + (i + 1), 'aria-pressed': l[key] === c, style: { background: c }, onclick: (e) => { for (const x of e.currentTarget.parentNode.children) x.setAttribute('aria-pressed', x === e.currentTarget); upd({ [key]: c }); play('click'); } }))));
  const opts = (title, key, map) => h('fieldset', h('legend', title), h('div.opts', Object.entries(map).map(([k, t]) => h('button.chip', { type: 'button', 'aria-pressed': String(l[key]) === k, onclick: (e) => { for (const x of e.currentTarget.parentNode.children) x.setAttribute('aria-pressed', x === e.currentTarget); upd({ [key]: key === 'glasses' ? +k : key === 'tie' ? k === 'true' : key === 'tall' ? +k : k }); play('click'); } }, t))));
  const name = h('input.name', { maxLength: 14, placeholder: 'Имя', value: l.name, 'aria-label': 'Имя', autocomplete: 'off', oninput: () => { l.name = name.value.trim(); save.disabled = !l.name; } }), pic = h('div.pic'), draw = () => pic.replaceChildren(l.face ? h('img', { src: l.face, alt: 'Лицо' }) : h('span', 'Лицо'), h('div', btn('.blue', l.face ? 'Другое фото' : 'Добавить фото', () => photo((f, skin) => { upd({ face: f, ...(skin ? { skin } : {}) }); draw(); })), l.face && btn('.line', 'Убрать', () => { upd({ face: null }); draw(); }), h('small', 'Без фото лицо нарисуем. Фото увидят все, кто войдёт в комнату по коду.'))); draw();
  const remember = h('input', { type: 'checkbox' }), save = btn('.blue.big', isNew ? 'Готово' : 'Сохранить', () => { l = cleanLook(l); if (l.name !== old && (A.s.host ? cls.some((q) => low(q.name) === low(l.name) && q.name !== old) : busy(slotNow).has(low(l.name)))) return toast(`«${l.name}» уже есть. Добавь букву фамилии.`); if (A.s.host) { const list = cls.filter((q) => q.name !== l.name && q.name !== old), i = cls.findIndex((q) => q.name === old); l.id ||= uid(); if (i >= 0) list.splice(i, 0, l); else list.push(l); if (list.length > 60) return toast('В списке уже 60 человек'); if (!store.set('prmn-class', list)) return; cls = list; store.set('prmn-last' + slotNow, l.name); if (A.s.joined.size) A.s.cmd({ t: 'roster', list: cls }); who(slotNow); } else { edit = remember.checked ? 'keep' : ''; sit(l); edit = null; } }, { disabled: !l.name });
  set(h('main.who', h('div.page.edit', h('h2.hand', isNew ? 'Новый ученик' : 'Изменить'), h('div.scroll', name, pic, opts('Причёска', 'hair', HN), colors('Волосы', 'hairColor', HCOL), colors('Кожа', 'skin', SKIN), opts('Верх', 'top', TN), colors('Цвет верха', 'topColor', CLOTH), opts('Низ', 'legs', { pants: 'Штаны', skirt: 'Юбка' }), colors('Цвет низа', 'legColor', LEGC), opts('Очки', 'glasses', { 0: 'Нет', 1: 'Обычные', 2: 'Тёмные' }), opts('Галстук', 'tie', { false: 'Нет', true: 'Есть' }), opts('Рост', 'tall', { 0.92: 'Ниже', 1: 'Средний', 1.08: 'Выше' }), !A.s.host && h('label.chk', remember, 'Сохранить меня в список хозяина, вместе с фото')), save, h('div.row', btn('.line', 'Назад', () => (isNew && !all().length ? A.leave() : who(slotNow))), !isNew && A.s.host && btn('.line.red', 'Удалить', () => { cls = cls.filter((q) => q.name !== old); store.set('prmn-class', cls); if (A.s.joined.size) A.s.cmd({ t: 'roster', list: cls }); who(slotNow); })))));
  if (!touch) name.focus();
}
/** фото -> кадрирование по овалу -> квадрат 256 */
function photo(done) {
  let im = null, z = 1, x = 0, y = 0, stream = null; const C = 320, cv = h('canvas', { width: C, height: C, tabIndex: 0, 'aria-label': 'Двигай фото, чтобы лицо попало в овал' }), g = cv.getContext('2d'), zoom = h('input', { type: 'range', min: 1, max: 5, step: 0.01, value: 1, 'aria-label': 'Масштаб', oninput: () => { z = +zoom.value; draw(); } }), video = h('video', { muted: true, playsInline: true, hidden: true });
  const base = () => Math.max(C / im.width, C / im.height), fit = () => { const w = im.width * base() * z, q = im.height * base() * z; x = Math.min(0, Math.max(C - w, x)); y = Math.min(0, Math.max(C - q, y)); return [w, q]; };
  const guide = () => { g.save(); g.fillStyle = 'rgba(20,28,40,.5)'; g.beginPath(); g.rect(0, 0, C, C); g.moveTo(C * 0.83, C * 0.52); g.ellipse(C / 2, C * 0.52, C * 0.33, C * 0.43, 0, 0, Math.PI * 2); g.fill('evenodd'); g.strokeStyle = '#fff'; g.lineWidth = 2; g.setLineDash([7, 6]); g.beginPath(); g.ellipse(C / 2, C * 0.52, C * 0.33, C * 0.43, 0, 0, 7); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(C * 0.24, C * 0.46); g.lineTo(C * 0.76, C * 0.46); g.stroke(); g.fillStyle = '#fff'; g.font = '600 13px "Golos Text"'; g.textAlign = 'center'; g.fillText('глаза на эту линию', C / 2, C * 0.38); g.restore(); };
  const draw = () => { g.fillStyle = '#dfe6e2'; g.fillRect(0, 0, C, C); if (im) { const [w, q] = fit(); g.drawImage(im, x, y, w, q); } guide(); }, use = (i) => { im = i; z = 1; zoom.value = 1; const w = im.width * base(), q = im.height * base(); x = (C - w) / 2; y = (C - q) * 0.35; ok.disabled = false; zoom.disabled = false; draw(); };
  const zoomAt = (k, cx, cy) => { if (!im) return; const n = Math.min(5, Math.max(1, z * k)), r = n / z; x = cx - (cx - x) * r; y = cy - (cy - y) * r; z = n; zoom.value = z; draw(); }, pts = new Map(); let pd = 0;
  cv.onpointerdown = (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); pd = 0; }; cv.onpointermove = (e) => { const p = pts.get(e.pointerId); if (!p || !im) return; const k = C / cv.clientWidth; if (pts.size === 1) { x += (e.clientX - p[0]) * k; y += (e.clientY - p[1]) * k; draw(); } p[0] = e.clientX; p[1] = e.clientY; if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) zoomAt(d / pd, C / 2, C / 2); pd = d; } }; cv.onpointerup = cv.onpointercancel = (e) => { pts.delete(e.pointerId); pd = 0; }; cv.onwheel = (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.08 : 0.926, (e.offsetX / cv.clientWidth) * C, (e.offsetY / cv.clientWidth) * C); };
  cv.onkeydown = (e) => { const d = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key]; if (d && im) { x += d[0]; y += d[1]; draw(); e.preventDefault(); } };
  const off = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; video.hidden = true; cv.hidden = false; snap.hidden = true; camB.hidden = false; }, load = async (f) => { if (!f) return; try { use(await createImageBitmap(f, { imageOrientation: 'from-image' })); } catch { toast('Этот файл не открывается. Подойдёт JPG или PNG.'); } };
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => load(file.files[0]) }), camB = btn('.line', 'Снять камерой', async () => { try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } } }); if (!modal.contains(video)) return off(); video.srcObject = stream; await video.play(); video.hidden = false; cv.hidden = true; snap.hidden = false; camB.hidden = true; } catch { toast('Камера недоступна. Выбери фото из файлов.'); } }), snap = btn('.blue', 'Снять', async () => { const q = document.createElement('canvas'); q.width = video.videoWidth; q.height = video.videoHeight; q.getContext('2d').drawImage(video, 0, 0); off(); use(q); }, { hidden: true });
  const ok = btn('.blue.big', 'Готово', () => { const out = document.createElement('canvas'); out.width = out.height = 256; const k = 256 / C, [w, q] = fit(), o = out.getContext('2d', { willReadFrequently: true }); o.imageSmoothingQuality = 'high'; o.drawImage(im, x * k, y * k, w * k, q * k); let url, s = 0.86; do url = out.toDataURL('image/jpeg', (s -= 0.08)); while (url.length > FACE_MAX * 0.55 && s > 0.3); const px = []; for (const [cx, cy] of [[0.36, 0.62], [0.64, 0.62], [0.5, 0.28]]) { const d = o.getImageData(256 * cx - 9, 256 * cy - 9, 18, 18).data; for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]); } px.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); const mid = px.slice(px.length * 0.4, px.length * 0.75), av = [0, 1, 2].map((i) => mid.reduce((n, p) => n + p[i], 0) / mid.length), skin = av[0] > av[2] ? '#' + av.map((v) => Math.min(250, Math.round(v * 1.06)).toString(16).padStart(2, '0')).join('') : null; off(); close(); done(url, skin); }, { disabled: true });
  zoom.disabled = true; draw(); open('Лицо', h('div.crop', cv, video, zoom, h('div.row', btn('.blue', 'Выбрать фото', () => file.click()), camB, snap), file, h('p.small', 'Прежде чем добавлять одноклассника, спроси, не против ли он.'), ok)); modal.addEventListener('close', off, { once: true });
  modal.querySelector('.crop').addEventListener('dragover', (e) => e.preventDefault()); modal.querySelector('.crop').addEventListener('drop', (e) => { e.preventDefault(); load(e.dataTransfer.files[0]); });
}
function klass() {
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => { try { const d = JSON.parse(await file.files[0].text()); if (!Array.isArray(d)) throw 0; const list = [...cls]; for (const q of d.slice(0, 60).map(cleanLook)) { const i = list.findIndex((l) => l.name === q.name); if (i >= 0) list[i] = q; else if (list.length < 60) list.push({ ...q, id: uid() }); } if (store.set('prmn-class', list)) { cls = list; close(); who(slotNow); toast('Список загружен'); } } catch { toast('Это не файл списка класса'); } } });
  open('Список класса', h('p', cls.length + ' ' + plural(cls.length, 'человек', 'человека', 'человек') + '. Список и фото лежат только в этом браузере. Сохрани файл, чтобы перенести их на другой ноутбук.'), h('div.row', btn('.blue', 'Сохранить в файл', () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(cls)], { type: 'application/json' })), download: 'peremena-klass.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }), btn('.line', 'Загрузить из файла', () => file.click()), file));
}

// ---------- в игре
const HU = {}, SPOTS = boardSpots(GAMES.length);
function buildHud() {
  HU.kids = h('ul.kids', { 'aria-label': 'Игроки' }); HU.clock = h('div.clock'); HU.rd = h('div.rd'); HU.code = h('button.codeb', { type: 'button', onclick: () => invite(), 'aria-label': 'Пригласить друзей' }); HU.games = btn('.blue', 'Выбрать игру', () => games()); HU.tip = h('p.tip'); HU.bar = h('div.bar', { hidden: true }, h('i')); HU.big = h('div.bigs'); HU.map = h('canvas.map', { width: 300, height: 260, hidden: true, 'aria-label': 'Карта трассы' });
  HU.cam = h('button.ic', { type: 'button', 'aria-label': 'Камера', title: 'Камера (C)', onclick: () => A.camera() }, svg('cam')); HU.dance = h('button.ic', { type: 'button', 'aria-label': 'Танец', title: 'Танец (F)', onclick: () => A.dance() }, svg('dance'));
  HU.act = h('button.act', { type: 'button', 'aria-label': 'Действие' }, h('span')); const knob = h('i'), stick = h('div.stick', knob); HU.stick = stick; HU.touch = h('div.touch', { hidden: !touch }, stick, HU.act); bindTouch(stick, knob, HU.act);
  hud.addEventListener('click', (e) => e.detail && document.activeElement?.blur()); // иначе пробел снова нажмёт кнопку, а не прыжок
  hud.append(h('div.left', HU.code, HU.kids), h('div.mid', HU.clock, HU.rd), HU.big, h('div.right', h('button.ic', { type: 'button', 'aria-label': 'Как играть', title: 'Как играть (H)', onclick: () => help() }, svg('how')), HU.dance, HU.cam, h('button.ic', { type: 'button', 'aria-label': 'Меню', onclick: () => settings() }, svg('gear')), HU.map), h('div.foot', HU.tip, HU.games), HU.touch);
}
export function players() {
  const s = A.s; if (s && $('.who') && !edit && [...busy(slotNow)].join('|') !== takenKey) again(); if (!s || hud.hidden) return; const ph = s.phase, list = [...s.players.values()], ids = ph.ids ?? [], game = ph.mode !== 'hub'; list.sort((a, b) => a.id - b.id);
  HU.kids.replaceChildren(...list.map((p) => { const e = h('li', { className: p.conn === s.me ? 'me' : '' }, face(p.look, p.c), h('b', p.look.name), h('span')); e.dataset.i = game ? ids.indexOf(p.id) : -1; e.style.setProperty('--c', COLORS[p.c]); return e; })); HU.key = '';
  if ($('.menuGames')) $('.cnt')?.replaceChildren(String(s.phase.bots ?? 0));
}
export function link() {
  const s = A.s; if (!s || hud.hidden) return; HU.code.hidden = !s.code; if (s.code) HU.code.replaceChildren(svg('qr'), h('b', s.code)); const relay = s.net && (s.host ? s.net.modes().includes('relay') : s.net.mode === 'relay'); HU.code.classList.toggle('slow', !!relay); HU.code.title = relay ? 'Кто-то подключён через запасной канал: движения чуть с задержкой' : 'Пригласить друзей';
}
/** клавиши этой игры: [[клавиши], что делают] */
const keys = () => {
  const m = A.s.mode, act = (m.act ?? 'Прыжок').toLowerCase(), mv = m.id === 'race' ? 'газ, тормоз и руль' : m.raw ? 'поворот' : m.solo ? '' : m.id === 'tanks' ? 'ехать' : 'бежать', wide = !m.raw || m.id === 'race';
  if (touch) return [mv && [['Стик слева'], mv], [['Красная кнопка'], act]].filter(Boolean);
  return [mv && [wide ? ['W', 'A', 'S', 'D'] : ['A', 'D'], mv], [['Пробел'], act], input.two && [mv ? [wide ? 'Стрелки' : '← →', 'Enter'] : ['Enter'], 'второй игрок'], !input.two && m.cam.follow && [['Мышь'], 'зажми и веди: камера']].filter(Boolean);
};
const keyRow = () => h('p.keys', keys().map(([k, t]) => h('span', k.map((q) => h('kbd', q)), t)));
/** футбол: за кого я и куда бить */
const side = () => { const s = A.s; if (s.mode.id !== 'ball') return ''; const me = [...s.players.values()].filter((p) => p.conn === s.me).map((p) => [p, s.g.tm?.[s.phase.ids.indexOf(p.id)]]).filter((q) => q[1]); return me.map(([p, t]) => `${me.length > 1 ? p.look.name : 'Ты'} за ${t === '0' ? 'красных: бей в синие ворота справа' : 'синих: бей в красные ворота слева'}.`).join(' '); };
const rules = (m) => [h('p.goal', m.rule), side() && h('p.team', side()), h('ul.how', m.how.map((t) => h('li', t)), m.rounds && h('li', `Раундов ${m.rounds}, за место в каждом дают очки.`)), keyRow()];
/** «?» или H: правила той игры, что сейчас идёт, или как всё устроено во дворе */
function help() {
  const s = A.s, m = s.mode; if (m.id !== 'hub') return open(m.name, h('div.rules', rules(m)));
  open('Как играть', h('div.rules', h('p.goal', 'Во дворе десять досок, на каждой своя игра.'), h('ul.how', h('li', 'Встань в круг у доски и постой две секунды. Игра начнётся, когда там больше половины игроков.'), s.host && h('li', 'Ты хозяин комнаты, поэтому можешь просто нажать «Выбрать игру».'), h('li', 'Перед каждой игрой показываются правила. Прочитал: жми ' + (touch ? 'красную кнопку' : 'пробел') + '.'), h('li', 'В «Кубке» идут пять игр подряд, оценки складываются.'), s.code && h('li', 'Друзья заходят по коду или QR слева вверху.')), keyRow()));
}
const readyRow = () => { const m = A.s.phase, e = over.querySelector('.ready'); if (!e) return; const left = Math.ceil(A.s.left - 3.2), t = m.hold ? 'Ждём, пока у всех загрузится' : m.all > 1 && m.go ? `Готовы ${m.go} из ${m.all}` : left > 0 ? `Начнём сами через ${left} с` : ''; if (e.lastChild.textContent !== t) e.lastChild.textContent = t; };
export function phase(m, fresh) {
  const s = A.s; if (!s || !m || hud.hidden) return; const mode = byId(m.mode), hub = m.mode === 'hub'; root.dataset.phase = m.phase; root.dataset.mode = m.mode; players(); link(); HU.games.hidden = !hub || !s.host; HU.cam.hidden = !!(mode.cam.follow || mode.cam.side || mode.cam.chase) || mode.flat; HU.act.firstChild.textContent = mode.act ?? 'Прыжок'; HU.stick.hidden = !!mode.solo && !mode.raw; HU.touch.hidden = !touch || !s.joined.size || ['result'].includes(m.phase); HU.big.replaceChildren(); HU.cnt = null;
  const seat = m.ids?.some((id) => s.players.get(id)?.conn === s.me); HU.near = null; HU.tip.replaceChildren(...(hub ? [m.phase === 'final' ? '' : idle()] : !seat ? ['Игра уже идёт. Войдёшь в следующую.'] : m.phase === 'play' ? [h('b', side() || mode.rule), keyRow()] : [])); HU.map.hidden = mode.id !== 'race' || m.phase !== 'play'; readyRow();
  if (fresh || (m.phase !== 'intro' && HU.ph !== m.seed + m.phase)) over.replaceChildren(); if (modal.querySelector('.menuGames') && !hub) close();
  if (m.phase === 'intro' && fresh) { toasts.replaceChildren(); if (m.rd && m.rd.i > 1) over.replaceChildren(h('div.card.sm', h('h2', 'Раунд ' + m.rd.i))); else { play('bell'); over.replaceChildren(h('div.card', h('img', { src: icon(m.mode), alt: '' }), h('div', m.cup && h('p.sub', `Кубок, игра ${m.cup.i + 1} из ${m.cup.list.length}`), h('h2', mode.name), rules(mode), seat && h('div.ready', btn('.blue', 'Понятно, играем' + (touch ? '' : ' (пробел)'), () => s.cmd({ t: 'go' })), h('span'))))); over.firstChild.classList.add('rule'); readyRow(); } }
  if (HU.ph === m.seed + m.phase && !fresh) return; HU.ph = m.seed + m.phase; // повтор того же состояния: праздновать второй раз не надо
  if (m.phase === 'play') { play('go'); big('Поехали!', 'go'); } if (m.phase === 'round') { const p = s.players.get(m.result?.[0]?.id); over.replaceChildren(h('div.card.sm', { style: { '--c': COLORS[p?.c ?? 0] } }, p && face(p.look, p.c), h('h2', (p?.look.name ?? '') + ' берёт раунд'))); play('lap'); }
  if (m.phase === 'result') { toasts.replaceChildren(); results(m); } if (m.phase === 'final') { play('win'); final(m); }
}
const idle = () => (A.s.host ? 'Встаньте вместе у доски или выбери игру' : 'Встаньте вместе у доски, чтобы начать игру');
export function big(t, c = '') { const e = h('div.shout' + (c && '.' + c), t); HU.big.replaceChildren(e); setTimeout(() => e.remove(), 950); }
export function outed(p, m) { if (!p) return; if (p.conn === A.s.me && !input.two) big('Выбыл', 'bad'); else if (m.how !== 'left') toast(p.look.name + ' выбывает'); }
const GN = { 5: 'пять', 4: 'четыре', 3: 'три', 2: 'два' };
function results(m) {
  const s = A.s, mode = byId(m.mode), rows = m.result.map((r) => ({ ...r, p: s.players.get(r.id) })).filter((r) => r.p), me = rows.find((r) => r.p.conn === s.me); play(me && me.place === 0 ? 'win' : 'lap');
  over.replaceChildren(h('div.diary', h('div.dh', h('span', 'Дневник'), h('b', mode.name), m.cup && h('span', `${m.cup.i + 1} / ${m.cup.list.length}`)), h('table', h('thead', h('tr', h('th'), h('th', 'Ученик'), h('th', 'Итог'), h('th', 'Оценка'), m.cup && h('th', 'Сумма'))), h('tbody', rows.map((r, i) => h('tr', { className: r.p.conn === s.me ? 'me' : '', style: { animationDelay: 0.12 * i + 's' } }, h('td', String(r.place + 1)), h('td.n', face(r.p.look, r.p.c), h('b', r.p.look.name)), h('td', r.label || (r.place ? '' : 'победа')), h('td', h('span.grade', { 'aria-label': GN[r.grade], style: { animationDelay: 0.35 + 0.16 * i + 's' } }, String(r.grade))), m.cup && h('td', String(r.p.total)))))), h('p.sig', me ? { 5: 'Молодец!', 4: 'Хорошо, но можно лучше.', 3: 'Соберись.', 2: 'Без родителей не приходи.' }[me.grade] : '')));
}
function final(m) { // при равной сумме выше тот, у кого больше пятёрок; если и их поровну, кубок общий
  const s = A.s, top = m.podium.map((id) => s.players.get(id)).filter(Boolean), five = (p) => p.grades.filter((g) => g === 5).length, same = (a, b) => a.total === b.total && five(a) === five(b); if (!top[0]) return;
  const win = top.filter((p) => same(p, top[0])), byFives = top[1]?.total === top[0].total && win.length === 1;
  over.replaceChildren(h('div.card.win', face(top[0].look, top[0].c), h('div', h('p.sub', win.length > 1 ? 'Кубок делят' : 'Кубок забирает'), h('h2', win.map((p) => p.look.name).join(' и ')), h('p.top', top.slice(0, 3).map((p) => h('span', `${top.findIndex((q) => same(q, p)) + 1}. ${p.look.name}: ${p.total}`))), byFives && h('p', 'Сумма равная, но пятёрок больше'))));
}

let acc = 0;
export function tick(api, dt) {
  const s = api.s; if (!s || hud.hidden) return; const m = s.phase, mode = s.mode, g = s.g; 
  if (m.phase === 'intro') { readyRow(); const n = Math.ceil(s.left - 0.2); if (!m.hold && n <= 3 && n > 0 && n !== HU.cnt) { HU.cnt = n; if (over.firstChild && !over.querySelector('.sm')) over.replaceChildren(); big(String(n)); play('count'); } }
  if ((acc += dt) < 0.12) return; acc = 0; const run = m.phase === 'play', left = Math.ceil(mode.time - (s.gt ?? 0)); let t = '';
  const end = mode.id === 'race' && g.end ? Math.max(0, Math.ceil(g.end - s.gt)) : null; if (run) t = end !== null ? 'До конца ' + end : mode.id === 'race' ? (s.gt ?? 0).toFixed(1) : left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Доигрываем'; if (mode.id === 'ball' && g.s && !['result'].includes(m.phase)) t = `${g.s[0]} : ${g.s[1]}`; if (HU.clock.textContent !== t) { HU.clock.textContent = t; if (run && left <= 5 && left > 0 && mode.id !== 'race') play('tick'); } HU.clock.classList.toggle('hot', run && (mode.id === 'race' ? end !== null : left <= 10)); if (mode.id === 'race' && run) race(s, m, g); if (m.mode === 'hub' && m.phase === 'hub') near(api);
  const rd = mode.id === 'race' && run ? HU.place ?? '' : m.rd && m.phase !== 'result' ? `Раунд ${m.rd.i} из ${m.rd.n}` : mode.id === 'ball' && run ? (left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'до гола') : ''; if (HU.rd.textContent !== rd) HU.rd.textContent = rd;
  const last = s.snaps[s.snaps.length - 1]; for (const e of HU.kids.children) { const i = +e.dataset.i, id = m.ids?.[i]; let v = ''; if (i >= 0 && last) { const alive = last.map.has(id), sc = s.sc[i] ?? 0; e.classList.toggle('dead', !alive); if (mode.id === 'paint') v = sc + '%'; else if (mode.id === 'buns') v = String(sc); else if (mode.id === 'tanks') v = '●'.repeat(Math.max(0, alive ? sc : 0)); else if (mode.id === 'race') { const q = g.lp?.[i]; v = q ? (q[2] ? 'финиш' : `${Math.max(1, q[0])}/3`) : ''; } else if (m.rd) v = m.rd.pts[id] ? String(m.rd.pts[id]) : ''; if (mode.id === 'potato') e.classList.toggle('hot', g.h === id); if (mode.id === 'ball') e.dataset.team = g.tm?.[i] ?? ''; } else if (m.mode === 'hub') { const p = [...s.players.values()].find((q) => q.look.name === e.children[1].textContent); v = p?.total && m.phase === 'final' ? String(p.total) : ''; } if (e.lastChild.textContent !== v) e.lastChild.textContent = v; }
  const cd = api.view?.me?.[0]?.[1]?.cd ?? 0; HU.act.style.setProperty('--cd', Math.min(1, cd / (mode.id === 'race' ? 5 : mode.id === 'pens' ? 3.2 : 1.1)));
}
/** гонки: место, круг и карта трассы */
function race(s, m, g) {
  const lp = g.lp; if (!lp) return; const way = (i) => (lp[i][2] ? 1e6 - lp[i][2] : lp[i][0] * TRACK.length + lp[i][1]), mine = [...s.players.values()].filter((p) => p.conn === s.me && m.ids.includes(p.id));
  HU.place = mine.map((p) => { const i = m.ids.indexOf(p.id), at = lp.filter((_, k) => way(k) > way(i)).length + 1; return `${mine.length > 1 ? p.look.name + ': ' : ''}${at} место, ${lp[i][2] ? 'финиш' : `круг ${Math.max(1, lp[i][0])} из ${LAPS}`}`; }).join('   ·   ');
  const c = HU.map, q = c.getContext('2d'), X = (x) => 150 + x * 1.82, Y = (z) => 14 + (z + 14) * 2.1; q.clearRect(0, 0, 300, 260); q.lineJoin = 'round'; q.beginPath(); for (let i = 0; i < TRACK.length; i += 4) q.lineTo(X(TRACK[i].x), Y(TRACK[i].z)); q.closePath(); q.strokeStyle = 'rgba(12,22,18,.75)'; q.lineWidth = 19; q.stroke(); q.strokeStyle = '#f5f2e6'; q.lineWidth = 11; q.stroke(); q.fillStyle = '#d0342c'; q.fillRect(X(TRACK[0].x) - 3, Y(TRACK[0].z) - 9, 6, 18);
  for (const own of [false, true]) for (const p of s.players.values()) { const st = A.view?.actors.get(p.id)?.st; if (!st || (p.conn === s.me) !== own || !m.ids.includes(p.id)) continue; q.beginPath(); q.arc(X(st.x), Y(st.z), own ? 11 : 7, 0, 7); q.fillStyle = COLORS[p.c]; q.fill(); q.lineWidth = own ? 4 : 2; q.strokeStyle = own ? '#fff' : '#17241f'; q.stroke(); }
}
/** подошёл к доске: сразу видно, что за игра и сколько ещё стоять */
function near(api) {
  const st = api.view?.me?.[0]?.[1], k = st ? SPOTS.findIndex((p) => (p.x - st.x) ** 2 + (p.z - st.z) ** 2 < 5) : -1, s = api.s, v = s.g.v?.[k] ?? 0, need = s.g.need ?? 1, key = k < 0 ? '' : k + '|' + v + '|' + need; if (HU.near === key) return; HU.near = key;
  HU.tip.replaceChildren(...(k < 0 ? [idle()] : [h('b', GAMES[k].name + '. '), GAMES[k].rule, h('small', v >= need ? 'Стой в круге, сейчас начнётся' : v ? `В круге ${v}, нужно ${need}` : 'Встань в круг, чтобы начать')]));
}
// ---------- окна
function invite() {
  const s = A.s; if (!s.code) return; const url = location.origin + location.pathname + '#' + s.code, q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), c = h('canvas', { width: (n + 4) * 8, height: (n + 4) * 8, role: 'img', 'aria-label': 'QR-код для входа' }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#16233f'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 2) * 8, (y + 2) * 8, 8, 8);
  open('Позови друзей', h('div.invite', c, h('div', h('p', 'Наведи камеру телефона на QR или открой'), h('p.url', (location.host + location.pathname.replace(/index\.html$|\/$/, '')).replace(/\//g, '/\u200b')), h('p', 'и введи код'), h('p.codeBig', { 'aria-label': 'Код ' + [...s.code].join(' ') }, s.code), h('div.row', btn('.blue', 'Скопировать ссылку', async () => { try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована'); } catch { toast(url); } }), navigator.share && touch && btn('.line', 'Отправить', () => navigator.share({ title: 'Перемена', text: 'Код ' + s.code, url }).catch(() => {}))))));
}
function games() {
  const s = A.s; if (!s.host) return; const cnt = h('b.cnt', String(s.phase.bots ?? 0)), bots = (d) => { s.cmd({ t: 'bots', n: Math.max(0, Math.min(7, (s.phase.bots ?? 0) + d)) }); s.phase.bots = s.room.bots; cnt.textContent = s.room.bots; };
  open('Во что играем?', h('div.menuGames', h('div.tiles', GAMES.map((m) => h('button.tile', { type: 'button', onclick: () => { play('click'); close(); s.cmd({ t: 'start', id: m.id }); } }, h('img', { src: icon(m.id), alt: '', width: 200, height: 200 }), h('b', m.name), h('small', m.rule)))), h('div.row.end', btn('.blue.big', 'Кубок: пять игр подряд', () => { close(); s.cmd({ t: 'cup', n: 5 }); }), h('div.step', h('span', 'Боты'), h('button', { type: 'button', 'aria-label': 'Меньше ботов', onclick: () => bots(-1) }, '−'), cnt, h('button', { type: 'button', 'aria-label': 'Больше ботов', onclick: () => bots(1) }, '+')))));
}
function settings() {
  const s = A.s, eng = A.eng(), inGame = !hud.hidden, tog = (t, v, f) => { const i = h('input', { type: 'checkbox', checked: v, onchange: () => f(i.checked) }); return h('label.chk', i, t); }, q = localStorage.getItem('prmn-q') ?? 'auto';
  open('Меню', h('div.set', inGame && h('div.row', btn('.blue', 'Сменить персонажа', () => { close(); who(0); }), !touch && (s.joined.has(1) ? btn('.line', 'Убрать второго игрока', () => { s.quit(1); input.two = false; close(); }) : btn('.line', 'Второй игрок за этой клавиатурой', () => { close(); who(1); })), s.host && s.phase.mode !== 'hub' && btn('.line', 'Закончить игру', () => { close(); s.cmd({ t: 'stop' }); })),
    h('fieldset', h('legend', 'Графика'), h('div.opts', Object.entries({ auto: 'Сама', 0: 'Быстрая', 1: 'Обычная', 2: 'Красивая' }).map(([k, t]) => h('button.chip', { type: 'button', 'aria-pressed': k === q, onclick: (e) => { for (const x of e.currentTarget.parentNode.children) x.setAttribute('aria-pressed', x === e.currentTarget); eng.setQ(k); } }, t)))), tog('Звуки', sound.on, (v) => sound.set(v)), tog('Музыка', sound.music, (v) => sound.setMusic(v)), tog('Тряска камеры', eng.shakeK > 0, (v) => (eng.shakeK = v ? 1 : 0)),
    s.host && inGame && [...s.players.values()].some((p) => p.conn !== 'host' && !p.bot) && h('fieldset', h('legend', 'Убрать из комнаты'), h('div.opts', [...s.players.values()].filter((p) => p.conn !== 'host' && !p.bot).map((p) => btn('.chip', p.look.name, () => { s.cmd({ t: 'kick', id: p.id }); close(); })))),
    !touch && h('p.small', 'WASD или стрелки: бег. Пробел: действие. Камера: зажми кнопку мыши и веди, или Q и E. H: правила, C: вид, F: танец, M: игры.'), inGame && btn('.line.red', s.kind === 'host' ? 'Закрыть комнату' : 'Выйти', () => { close(); A.leave(); })));
}
