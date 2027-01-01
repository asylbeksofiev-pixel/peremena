// Управление: клавиатура (один или двое), мышь, телефон, геймпад. Взгляд у каждого игрока свой.
export const touch = matchMedia('(pointer: coarse)').matches;
/** куда смотрит камера каждого игрока; moved: когда человек крутил её сам */
export const look = [0, 1].map(() => ({ yaw: 0, pitch: 0.34, moved: -1e9 }));
/** main: у режима одно действие, и его жмут и пробелом, и мышью; free: мышь крутит камеру без зажатой кнопки */
export const input = { two: false, block: false, main: false, free: false, auto: touch, stick: { x: 0, z: 0 }, onKey: null };
// счётчики нажатий: n прыжок, k действие, s подкат. Счётчик не теряется вместе с пакетом
const P = [0, 1].map(() => ({ n: 0, k: 0, s: 0, h: false })), down = new Map(); let tick = 0;
const SOLO = [['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown'], ['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']], ONE = SOLO.map((a) => [a[0]]), TWO = SOLO.map((a) => [a[1]]);
const HIT = { Space: [0, 'n'], KeyF: [0, 'k'], KeyC: [0, 's'], Enter: [1, 'n'], NumpadEnter: [1, 'n'], Slash: [1, 'k'], Period: [1, 's'] };
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? ''), hit = (slot, key) => P[slot][input.main ? 'n' : key]++;
addEventListener('keydown', (e) => {
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(BUTTON|A)$/.test(e.target?.tagName ?? '') && ['Space', 'Enter'].includes(e.code)) return;
  if (!e.repeat) { const q = HIT[e.code]; if (q && (!q[0] || input.two)) hit(...q); else if (e.code === 'Enter') hit(0, 'n'); down.set(e.code, ++tick); input.onKey?.(e); }
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => down.delete(e.code)); // если отпускание клавиши не дошло, персонаж не должен идти сам
const clear = () => { down.clear(); for (const p of P) p.h = false; drop(); }; addEventListener('blur', clear); document.addEventListener('visibilitychange', clear); addEventListener('contextmenu', (e) => { if (!typing(e)) e.preventDefault(); });
export const pressed = (c) => down.has(c);
/** зажаты обе стороны: слушаемся ту, что нажата последней. Иначе «вправо» не работает, пока не отпустишь «влево» */
const axis = (neg, pos) => { const at = (l) => Math.max(0, ...l.map((c) => down.get(c) ?? 0)), a = at(neg), b = at(pos); return a > b ? -1 : b ? 1 : 0; };
const padB = [[], []], padOn = [false, false];
/** направление, зажатый прыжок и счётчики нажатий игрока slot */
export function read(slot) {
  const p = P[slot], out = (x, z, h) => ({ x, z, h: h ? 1 : 0, n: p.n, k: p.k, s: p.s }); if (input.block) return out(0, 0, false);
  const k = slot ? TWO : input.two ? ONE : SOLO; let x = axis(k[2], k[3]), z = axis(k[0], k[1]), h = p.h || down.has(slot ? 'Enter' : 'Space') || (!slot && !input.two && down.has('Enter'));
  const pad = (navigator.getGamepads?.() ?? [])[slot]; padOn[slot] = !!pad && (padOn[slot] || pad.buttons.some((q) => q.pressed)); // пока на геймпаде ничего не нажали, он молчит: у части ноутбуков есть «призрачный» геймпад с уехавшим стиком
  if (padOn[slot]) { const [a, b, c = 0, d = 0] = pad.axes, L = look[slot]; if (Math.hypot(a, b) > 0.2) { x += a; z += b; } if (Math.hypot(c, d) > 0.2) { L.yaw -= c * 0.045; L.pitch = lim(L.pitch + d * 0.03); L.moved = performance.now(); } ['n', 'k', 's'].forEach((q, i) => { const on = !!pad.buttons[i === 1 ? 2 : i === 2 ? 1 : 0]?.pressed; if (on && !padB[slot][i]) hit(slot, q); padB[slot][i] = on; }); h ||= padB[slot][0]; }
  if (!slot) { x += input.stick.x; z += input.stick.z; }
  const l = Math.hypot(x, z); return l > 1 ? out(x / l, z / l, h) : out(x, z, h);
}
let drop = () => {};
const lim = (v) => Math.min(1.25, Math.max(-0.12, v));
/** Мышь: в игре камера крутится сама за мышью (курсор спрятан), левая кнопка это действие, правая подкат. Во дворе камеру крутят с зажатой кнопкой. Телефон: вести пальцем. */
export function bindView(el) {
  const act = new Map(), locked = () => document.pointerLockElement === el, side = (e) => (input.two && e.clientX > innerWidth / 2 ? 1 : 0);
  const spin = (i, dx, dy) => { const L = look[i]; L.yaw -= dx; L.pitch = lim(L.pitch + dy); L.moved = performance.now(); }, lock = () => { try { el.requestPointerLock?.()?.catch?.(() => {}); } catch { /* не дали спрятать курсор: камеру крутят с зажатой кнопкой */ } };
  const end = (e) => { act.delete(e.pointerId); if (!act.size && locked() && !input.free) document.exitPointerLock(); }; drop = () => { act.clear(); if (locked()) document.exitPointerLock(); }; input.lock = () => { if (input.free && !touch && !input.two && !input.block && !locked()) lock(); }; input.unlock = () => { if (locked()) document.exitPointerLock(); };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { if (!input.block && !input.two) { if (e.button === 0) hit(0, 'k'); else if (e.button === 2 && input.free) hit(0, 's'); } if (input.free && !input.two) return locked() ? undefined : lock(); }
    act.set(e.pointerId, [e.clientX, e.clientY, 0, side(e)]); el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && input.free && !input.two && !input.block && !locked()) return spin(0, e.movementX * 0.0034, e.movementY * 0.0026); // браузер не дал спрятать курсор: камера всё равно слушается мыши
    const a = act.get(e.pointerId); if (!a) return; if (e.pointerType === 'mouse' && !e.buttons) return end(e);
    if (locked()) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; a[0] = e.clientX; a[1] = e.clientY; if (act.size === 1) spin(a[3], dx * 0.0062, dy * 0.0045);
    if (e.pointerType === 'mouse' && (a[2] += Math.abs(dx) + Math.abs(dy)) > 5 && !a.ask) { a.ask = true; lock(); } // курсор прячется, поэтому край экрана не мешает
  });
  document.addEventListener('mousemove', (e) => { if (!locked() || input.block || Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; /* браузер иногда выдаёт один огромный скачок */ const a = act.values().next().value; spin(a?.[3] ?? 0, e.movementX * 0.0034, e.movementY * 0.0026); });
  document.addEventListener('pointerlockchange', () => { if (locked() && !act.size && !input.free) document.exitPointerLock(); });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, end);
}
export function bindTouch(stick, knob, btns) {
  let id = null, cx = 0, cy = 0; const R = 52, set = (e) => { let x = e.clientX - cx, y = e.clientY - cy; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; } knob.style.transform = `translate(${x}px,${y}px)`; const k = Math.min(1, l / R); input.stick.x = l < 7 ? 0 : (x / Math.min(l, R)) * k; input.stick.z = l < 7 ? 0 : (y / Math.min(l, R)) * k; };
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; set(e); e.preventDefault(); });
  stick.addEventListener('pointermove', (e) => e.pointerId === id && set(e)); const end = (e) => { if (e.pointerId === id) { id = null; input.stick.x = input.stick.z = 0; knob.style.transform = ''; } }; stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  for (const [key, b] of Object.entries(btns)) { b.addEventListener('pointerdown', (e) => { P[0][key]++; if (key === 'n') P[0].h = true; b.classList.add('on'); navigator.vibrate?.(8); b.setPointerCapture(e.pointerId); e.preventDefault(); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { b.classList.remove('on'); if (key === 'n') P[0].h = false; }); }
}
