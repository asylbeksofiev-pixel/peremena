import hub, { mood as hubMood } from './hub.js';
import sumo from './sumo.js';
import ice from './ice.js';
import paint from './paint.js';
import potato from './potato.js';
import ball from './ball.js';
import tanks from './tanks.js';
import race from './race.js';
import buns from './buns.js';
import flip from './flip.js';
import pens from './pens.js';
import moto from './moto.js';
import quiet from './quiet.js';
import dodge from './dodge.js';
/** картинка каждого режима: { mood, build(контекст) } */
/** все файлы игр: двор открыт, а они тихо качаются заранее, чтобы выбранная игра открылась сразу. Список сверяет тест */
export const FILES = [
  ...'boombox cardboard_box_01 dartboard exterior_aircon_unit football korean_fire_extinguisher_01 metal_trash_can old_tyre painted_wooden_bench planter_box_01 plastic_crate_02 rollershutter_door schoolchair_01 schooldesk_01 security_camera_02 shrub_04 standing_chalkboard_01 street_lamp_01 utility_box_02 wetfloorsign_01 wooden_crate_02'.split(' ').map((n) => `models/${n}.glb`),
  ...'asphalt bark brick cloth concrete denim floor grass iron metal pavers planks plaster road snow tatami tiles track'.split(' ').flatMap((n) => ['d', 'n', 'a'].map((k) => `tex/${n}_${k}.webp`)),
].map((f) => 'assets/' + f);
export const VIEWS = { hub: { mood: hubMood, build: hub }, sumo, ice, paint, potato, ball, tanks, race, buns, flip, pens, moto, quiet, dodge };
