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
/** картинка каждого режима: { mood, build(контекст) } */
export const VIEWS = { hub: { mood: hubMood, build: hub }, sumo, ice, paint, potato, ball, tanks, race, buns, flip, pens };
