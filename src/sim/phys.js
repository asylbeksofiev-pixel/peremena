// Физика игры. Этот код без изменений работает у хоста, у клиента (предсказание) и в тесте на Node.
export const DT = 1 / 60;
export const BODY = { r: 0.4, half: 0.47, h: 0.87 }; // капсула человека: радиус, полувысота цилиндра, центр над полом
const bits = (is, hits) => ((is << 16) | hits) >>> 0;
export const LAYER = {
  world: bits(1, 0xffff),
  air: bits(32, 2 | 4), // невидимая стенка: держит людей и предметы, а камера её не замечает
  player: bits(2, 1 | 2 | 4 | 32),
  prop: bits(4, 1 | 2 | 4 | 32),
  debris: bits(8, 1 | 8 | 16), // обломки: только картинка, на игру не влияют
  ghost: bits(16, 8), // тела игроков для обломков
};
const WORLD_ONLY = bits(0xffff, 1 | 4);
/** во что упирается камера: только видимые неподвижные стены */
export const SEEN = bits(0xffff, 1);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const yawQ = (y) => ({ x: 0, y: Math.sin(y / 2), z: 0, w: Math.cos(y / 2) });
export const rng = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export class Phys {
  constructor(R, gravity = -22) {
    this.R = R;
    this.w = new R.World({ x: 0, y: gravity, z: 0 });
    this.w.timestep = DT;
    this.parts = new Map(); // разрушаемые куски: номер -> коллайдер
  }
  add(desc, x, y, z, o = {}) {
    desc.setFriction(o.f ?? 0.8).setRestitution(o.e ?? 0.1).setCollisionGroups(o.layer ?? LAYER.world);
    if (o.mass) desc.setMass(o.mass);
    if (o.f === 0) desc.setFrictionCombineRule(this.R.CoefficientCombineRule.Min); // трение ног и колёс считаем сами
    if (o.body) {
      desc.setTranslation(x, y, z);
      if (o.ry) desc.setRotation(yawQ(o.ry));
      return this.w.createCollider(desc, o.body);
    }
    desc.setTranslation(x, y, z);
    if (o.q) desc.setRotation(o.q);
    else if (o.ry) desc.setRotation(yawQ(o.ry));
    const c = this.w.createCollider(desc);
    if (o.part !== undefined) this.parts.set(o.part, c);
    return c;
  }
  box(x, y, z, w, h, d, o) { return this.add(this.R.ColliderDesc.cuboid(w / 2, h / 2, d / 2), x, y, z, o); }
  cyl(x, y, z, r, h, o) { return this.add(this.R.ColliderDesc.cylinder(h / 2, r), x, y, z, o); }
  /** закрытая комната: пол, четыре стены, потолок. Камера упирается в те же стены, что видит игрок */
  room(w, d, h, o) {
    this.box(0, -0.5, 0, w + 4, 1, d + 4); this.box(0, h + 0.5, 0, w + 2, 1, d + 2);
    for (const s of [-1, 1]) { this.box((s * (w + 1)) / 2, h / 2, 0, 1, h, d + 2, o); this.box(0, h / 2, (s * (d + 1)) / 2, w + 2, h, 1, o); }
  }
  /** горка: поднимается от 0 до h вдоль своей оси z */
  ramp(x, z, w, h, d, ry = 0, y = 0, o = {}) {
    const c = Math.cos(ry), n = Math.sin(ry), pts = []; for (const a of [-w / 2, w / 2]) for (const [b, e] of [[-d / 2, 0], [d / 2, 0], [d / 2, h]]) pts.push(x + a * c + b * n, y + e, z - a * n + b * c);
    return this.hull(new Float32Array(pts), o);
  }
  /** холм со срезанной верхушкой: заехать можно с любой стороны */
  mound(x, z, w, d, top, deep, h, o = {}) { const p = []; for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(x + (a * w) / 2, 0, z + (b * d) / 2, x + (a * top) / 2, h, z + (b * deep) / 2); return this.hull(new Float32Array(p), o); }
  ball(x, y, z, r, o) { return this.add(this.R.ColliderDesc.ball(r), x, y, z, o); }
  hull(points, o) { const d = this.R.ColliderDesc.convexHull(points); return d && this.add(d, 0, 0, 0, o); }
  cut(id) {
    const c = this.parts.get(id);
    if (c) { this.w.removeCollider(c, true); this.parts.delete(id); }
    return !!c;
  }
  body(x, y, z, o = {}) {
    const D = this.R.RigidBodyDesc, d = o.kin ? D.kinematicPositionBased() : D.dynamic();
    d.setTranslation(x, y, z).setLinearDamping(o.lin ?? 0.05).setAngularDamping(o.ang ?? 0.2);
    if (o.q) d.setRotation(o.q); else if (o.ry) d.setRotation(yawQ(o.ry));
    if (o.ccd) d.setCcdEnabled(true);
    if (o.upright) d.enabledRotations(false, true, false); // катится по полу, но не опрокидывается
    if (o.lock) d.lockRotations();
    return this.w.createRigidBody(d);
  }
  /** расстояние вниз до опоры или null */
  down(x, y, z, len, skip) {
    const h = this.w.castRay(new this.R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), len, true, undefined, WORLD_ONLY, undefined, skip);
    return h ? h.timeOfImpact : null;
  }
  step() { this.w.step(); }
  free() { this.w.free(); }
}

export const WALK = { speed: 6.2, acc: 46, air: 13, jump: 8.4 };

export function spawnBody(ph, x, y, z, yaw = 0) {
  const b = ph.body(x, y + BODY.h, z, { lock: true, lin: 0 });
  ph.add(ph.R.ColliderDesc.capsule(BODY.half, BODY.r), 0, 0, 0, { body: b, layer: LAYER.player, f: 0, e: 0.05, mass: 60 });
  return { b, yaw, on: true, air: 0, jb: 0, stun: 0, dash: 0, cd: 0 };
}

/**
 * Ходьба: ноги отталкиваются от пола с ограниченной силой. Отсюда разгон, торможение, скольжение на льду
 * и толчки между игроками: их считает решатель контактов, у тел настоящая масса.
 */
export function walk(ph, p, inp, dt, o = WALK) {
  const v = p.b.linvel(), t = p.b.translation(), reach = BODY.h + 0.12;
  let on = false;
  if (v.y < 2.5) for (const [ox, oz] of [[0, 0], [0.26, 0], [-0.26, 0], [0, 0.26], [0, -0.26]]) if (ph.down(t.x + ox, t.y, t.z + oz, reach, p.b) !== null) { on = true; break; }
  p.land = on && !p.on ? -(p.vy ?? 0) : 0;
  p.on = on;
  p.air = on ? 0 : p.air + dt;
  p.stun = Math.max(0, p.stun - dt);
  p.dash = Math.max(0, p.dash - dt);
  p.cd = Math.max(0, p.cd - dt);
  p.down = Math.max(0, (p.down ?? 0) - dt); // лежит: сбили с ног
  p.safe = Math.max(0, (p.safe ?? 0) - dt);
  p.slide = Math.max(0, (p.slide ?? 0) - dt);
  p.sc = Math.max(0, (p.sc ?? 0) - dt);
  const free = p.stun <= 0 && p.down <= 0;
  let len = p.down > 0 ? 0 : Math.hypot(inp.x, inp.z), ix = len && inp.x, iz = len && inp.z;
  if (len > 1) { ix /= len; iz /= len; len = 1; }
  const grip = (on ? o.acc : o.air) * (p.stun > 0 ? 0.1 : p.down > 0 ? 0.3 : p.slide > 0 ? 0.12 : p.dash > 0 ? 0.35 : 1);
  const dx = ix * o.speed - v.x, dz = iz * o.speed - v.z, d = Math.hypot(dx, dz), k = d > 1e-4 ? Math.min(1, (grip * dt) / d) : 0;
  let vy = v.y;
  p.jb = inp.press || inp.hold ? 0.13 : p.jb - dt; // нажатие чуть раньше приземления не теряется, а зажатая кнопка прыгает снова и снова
  if (o.jump && p.jb > 0 && p.air < 0.1 && free && p.slide <= 0) { vy = o.jump; p.jb = 0; p.air = 1; p.on = false; p.hop = true; }
  if (vy < 0 && !on) vy -= 9 * dt; // падаем быстрее, чем взлетаем: прыжок не «ватный»
  p.vy = vy;
  p.b.setLinvel({ x: v.x + dx * k, y: vy, z: v.z + dz * k }, true);
  if (len > 0.12 && free && p.slide <= 0) p.yaw += clamp(wrap(Math.atan2(ix, iz) - p.yaw), -13 * dt, 13 * dt);
}

/** бросок тела вперёд: туда, куда жмут, а без нажатия туда, куда смотрит */
function lunge(p, inp, power, up) {
  const l = Math.hypot(inp.x, inp.z), x = l > 0.15 ? inp.x / l : Math.sin(p.yaw), z = l > 0.15 ? inp.z / l : Math.cos(p.yaw), v = p.b.linvel();
  p.b.setLinvel({ x: v.x * 0.4 + x * power, y: v.y + up, z: v.z * 0.4 + z * power }, true);
  p.yaw = Math.atan2(x, z);
}
/** подкат: едет по земле ногами вперёд; true, если получился */
export function slide(p, inp, power = 9) {
  if (!inp.slide || p.sc > 0 || p.stun > 0 || p.down > 0 || !p.on) return false;
  lunge(p, inp, power, 0); p.slide = 0.55; p.sc = 1.6; p.dash = 0; return true;
}
/** рывок вперёд; true, если получился */
export function dash(p, inp, power = 9, cd = 1.1) {
  if (!inp.act || p.cd > 0 || p.stun > 0 || p.down > 0) return false;
  lunge(p, inp, power, 1.2);
  p.dash = 0.28;
  p.cd = cd;
  return true;
}

export function knock(p, x, z, power, up = 2.5, stun = 0.4) {
  const l = Math.hypot(x, z) || 1, v = p.b.linvel();
  p.b.setLinvel({ x: v.x + (x / l) * power, y: Math.max(v.y, 0) + up, z: v.z + (z / l) * power }, true);
  p.stun = Math.max(p.stun, stun);
}

/** сбить с ног: пока лежит, встать нельзя. Сразу после подъёма второй раз не уронят */
export function fell(p, sec = 2) { if (p.safe > 0) return false; p.down = sec; p.safe = sec + 1.4; p.dash = p.slide = 0; return true; }

/** столкновения рывком: кто влетел, тот толкает */
export function dashHits(g, power = 8.5, onHit) {
  const a = g.ps;
  for (const p of a) {
    if (!p.alive || p.dash <= 0) continue;
    const t = p.b.translation();
    for (const q of a) {
      if (q === p || !q.alive || q.hitBy === p.id && g.t - q.hitT < 0.4) continue;
      const u = q.b.translation(), dx = u.x - t.x, dz = u.z - t.z;
      if (dx * dx + dz * dz > 1.05 || Math.abs(u.y - t.y) > 1.2) continue;
      const v = p.b.linvel(), into = (v.x * dx + v.z * dz) / (Math.hypot(dx, dz) || 1);
      if (into < 2) continue;
      q.hitBy = p.id; q.hitT = g.t;
      knock(q, dx, dz, power * clamp(into / 8, 0.5, 1.15));
      p.b.setLinvel({ x: v.x * 0.25, y: v.y, z: v.z * 0.25 }, true); // импульс отдан
      p.dash = 0;
      g.ev('hit', { x: (t.x + u.x) / 2, y: u.y + 0.2, z: (t.z + u.z) / 2, f: clamp(into / 9, 0.4, 1), id: q.id });
      onHit?.(p, q);
    }
  }
}
