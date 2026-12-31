// Управление: два человека за одной клавиатурой, телефон (стик и кнопка), геймпад, поворот камеры мышью.
const down = new Set(), P = [{ n: 0 }, { n: 0 }]; // n: сколько раз нажато действие; счётчик не теряется вместе с пакетом
export const touch = matchMedia('(pointer: coarse)').matches;
export const look = { yaw: 0, pitch: 0.42, moved: 0 };
export const input = { two: false, block: false, auto: touch /* камера сама встаёт за спину: только там, где её нечем вертеть */, stick: { x: 0, z: 0 }, onKey: null };
const SOLO = [['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown'], ['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']], ONE = ['KeyW', 'KeyS', 'KeyA', 'KeyD'], TWO = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '');
addEventListener('keydown', (e) => {
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const ui = /^(BUTTON|A)$/.test(e.target?.tagName ?? '') && ['Space', 'Enter'].includes(e.code); if (ui) return;
  if (!e.repeat) { if (e.code === 'Space' || (!input.two && e.code === 'Enter')) P[0].n++; if (input.two && (e.code === 'Enter' || e.code === 'NumpadEnter')) P[1].n++; input.onKey?.(e); }
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); down.add(e.code); input.auto = touch;
});
addEventListener('keyup', (e) => down.delete(e.code)); // если отпускание клавиши не дошло, персонаж не должен идти сам
const clear = () => { down.clear(); drop(); }; addEventListener('blur', clear); document.addEventListener('visibilitychange', clear); addEventListener('contextmenu', (e) => { if (!typing(e)) e.preventDefault(); });
export const pressed = (c) => down.has(c);
let padB = [0, 0], padOn = [false, false];
/** направление и счётчик нажатий игрока slot */
export function read(slot) {
  if (input.block) return { x: 0, z: 0, n: P[slot].n };
  const d = (c) => (down.has(c) ? 1 : 0), k = slot ? TWO.map(d) : input.two ? ONE.map(d) : SOLO.map((a) => Math.max(...a.map(d)));
  let x = k[3] - k[2], z = k[1] - k[0];
  const pads = navigator.getGamepads?.() ?? [], pad = pads[slot]; padOn[slot] = !!pad && (padOn[slot] || pad.buttons.some((q) => q.pressed)); /* пока на геймпаде ничего не нажали, он молчит: у части ноутбуков есть «призрачный» геймпад с уехавшим стиком */ if (padOn[slot]) { const [a, b] = pad.axes; if (Math.hypot(a, b) > 0.2) { x += a; z += b; input.auto = true; } const p = pad.buttons[0]?.pressed ? 1 : 0; if (p && !padB[slot]) P[slot].n++; padB[slot] = p; }
  if (!slot) { x += input.stick.x; z += input.stick.z; }
  const l = Math.hypot(x, z); return l > 1 ? { x: x / l, z: z / l, n: P[slot].n } : { x, z, n: P[slot].n };
}
let drop = () => {};
/** Поворот камеры. Мышь: зажать любую кнопку и вести; курсор прячется, поэтому край экрана не мешает, как в Roblox. Телефон: вести пальцем. */
export function bindView(el) {
  const act = new Map(), spin = (dx, dy) => { look.yaw -= dx * 0.0062; look.pitch = Math.min(1.2, Math.max(0.05, look.pitch + dy * 0.0045)); look.moved = performance.now(); }, locked = () => document.pointerLockElement === el;
  const end = (e) => { act.delete(e.pointerId); if (!act.size && locked()) document.exitPointerLock(); }; drop = () => { act.clear(); if (locked()) document.exitPointerLock(); };
  el.addEventListener('pointerdown', (e) => { act.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    const a = act.get(e.pointerId); if (!a) return; if (e.pointerType === 'mouse' && !e.buttons) return end(e);
    if (locked()) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) spin(e.movementX, e.movementY); return; } // браузер иногда выдаёт один огромный скачок
    if (act.size === 1) spin(e.clientX - a[0], e.clientY - a[1]); a[0] = e.clientX; a[1] = e.clientY;
    if (e.pointerType === 'mouse' && !a.ask) { a.ask = true; try { el.requestPointerLock?.()?.catch?.(() => {}); } catch { /* не дали спрятать курсор: камера крутится до края экрана */ } }
  });
  document.addEventListener('pointerlockchange', () => { if (locked() && !act.size) document.exitPointerLock(); });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, end);
}
export function bindTouch(stick, knob, btn) {
  let id = null, cx = 0, cy = 0; const R = 52, set = (e) => { let x = e.clientX - cx, y = e.clientY - cy; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; } knob.style.transform = `translate(${x}px,${y}px)`; const k = Math.min(1, l / R); input.stick.x = l < 7 ? 0 : (x / Math.min(l, R)) * k; input.stick.z = l < 7 ? 0 : (y / Math.min(l, R)) * k; };
  stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; set(e); e.preventDefault(); });
  stick.addEventListener('pointermove', (e) => e.pointerId === id && set(e)); const end = (e) => { if (e.pointerId === id) { id = null; input.stick.x = input.stick.z = 0; knob.style.transform = ''; } }; stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  btn.addEventListener('pointerdown', (e) => { P[0].n++; btn.classList.add('on'); navigator.vibrate?.(8); e.preventDefault(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(t, () => btn.classList.remove('on'));
}
export const bump = (slot = 0) => P[slot].n++;
