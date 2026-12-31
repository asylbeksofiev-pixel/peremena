import hub from './hub.sim.js';
import sumo from './sumo.sim.js';
import ice from './ice.sim.js';
import paint from './paint.sim.js';
import potato from './potato.sim.js';
import ball from './ball.sim.js';
import tanks from './tanks.sim.js';
import race from './race.sim.js';
import buns from './buns.sim.js';
import flip from './flip.sim.js';
import pens from './pens.sim.js';
export { hub };
/** порядок = порядок досок во дворе; новая игра добавляется сюда и в view/index.js */
export const GAMES = [sumo, ball, ice, race, paint, tanks, potato, buns, flip, pens];
export const byId = (id) => (id === 'hub' ? hub : GAMES.find((m) => m.id === id));
