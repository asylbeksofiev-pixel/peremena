// Внешность персонажа. Приходит из сети, поэтому здесь же проверяется.
export const HAIR = ['short', 'straight', 'wavy', 'long', 'pony', 'none'];
export const TOP = ['hoodie', 'tee', 'shirt', 'suit', 'vest'];
export const LEGS = ['pants', 'skirt'];
export const FACE_MAX = 60000; // символов в dataURL: фото 256x256 в JPEG занимает 10-25 тысяч
export const DEFAULT = { name: 'Игрок', face: null, skin: '#eebd98', hair: 'straight', hairColor: '#17151a', top: 'hoodie', topColor: '#1f5fd6', legs: 'pants', legColor: '#1a1c26', shoes: '#eef0f4', glasses: 0, tie: false, tall: 1 };
const color = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);

export function cleanName(v) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14) || DEFAULT.name;
}
export function cleanLook(l) {
  const d = DEFAULT;
  l = l && typeof l === 'object' ? l : {};
  return {
    id: typeof l.id === 'string' ? l.id.replace(/[^\w-]/g, '').slice(0, 24) : '',
    name: cleanName(l.name),
    face: typeof l.face === 'string' && l.face.length <= FACE_MAX && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(l.face) ? l.face : null,
    skin: color(l.skin, d.skin), hair: pick(l.hair, HAIR, d.hair), hairColor: color(l.hairColor, d.hairColor),
    top: pick(l.top, TOP, d.top), topColor: color(l.topColor, d.topColor),
    legs: pick(l.legs, LEGS, d.legs), legColor: color(l.legColor, d.legColor), shoes: color(l.shoes, d.shoes),
    glasses: pick(l.glasses, [0, 1, 2], 0), tie: !!l.tie,
    tall: Math.min(1.1, Math.max(0.9, Number(l.tall) || 1)),
  };
}
const L = (name, o) => cleanLook({ ...DEFAULT, name, ...o });
// Боты: школьный персонал и типажи, без реальных имён
export const BOTS = [
  L('Физрук', { hair: 'short', hairColor: '#2b1d18', top: 'tee', topColor: '#c23b2e', legColor: '#22315e', tall: 1.08 }),
  L('Завуч', { hair: 'pony', hairColor: '#6b3a22', top: 'suit', topColor: '#6a2f45', legs: 'skirt', legColor: '#33202b', shoes: '#1d1416', glasses: 1, tall: 1.04 }),
  L('Охранник', { hair: 'none', skin: '#d9a27c', top: 'shirt', topColor: '#2f3a48', legColor: '#1c2129', shoes: '#111316', tie: true, tall: 1.1 }),
  L('Отличница', { hair: 'long', hairColor: '#20140f', top: 'vest', topColor: '#22315e', legs: 'skirt', legColor: '#26345e', glasses: 1, tie: true, tall: 0.96 }),
  L('Двоечник', { hair: 'wavy', hairColor: '#8a4a21', top: 'shirt', topColor: '#eef1f6', legColor: '#26345e', tie: true, tall: 0.98 }),
  L('Повар', { hair: 'short', hairColor: '#8d8a86', top: 'shirt', topColor: '#f4f4f0', legColor: '#d9dbe0', shoes: '#30343c', tall: 1.02 }),
  L('Дежурный', { hair: 'straight', hairColor: '#120f12', skin: '#c98f66', top: 'vest', topColor: '#22315e', legColor: '#23262f', tie: true }),
];
