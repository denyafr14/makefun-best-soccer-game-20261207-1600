// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world, steered by the same AI that steers
// the away team, so the frame is what a real match looks like and the same
// seed always gives the same frame.

import { GOAL, MATCH_SECONDS, PITCH, STEP } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, createWorld, resetMatch, stepWorld } from './world.js';
import { SCREEN_FULLTIME, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { shootBall } from './physics.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const END_SECONDS = 600;
const IDLE_INTENT = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, click: false };

/** Run the world forward `seconds` with the AI steering both teams. */
function simulate(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, STEP, IDLE_INTENT, true);
    if (world.phase === PHASE_FULLTIME) break;
  }
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it and the best line to show.
 */
export function stageShot(name, world) {
  resetMatch(world);
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    simulate(world, START_SECONDS);
    return { screen: SCREEN_TITLE, best: '' };
  }
  if (name === 'play') {
    simulate(world, PLAY_SECONDS);
    // Land on live play, not mid-celebration or mid-restart.
    let guard = 0;
    while (world.phase !== PHASE_PLAY && guard < 360) {
      stepWorld(world, STEP, IDLE_INTENT, true);
      guard += 1;
    }
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'end') {
    // A finished derby, staged at 2-1, so the full-time screen has a result.
    world.score = [2, 1];
    world.time = MATCH_SECONDS - 2;
    simulate(world, END_SECONDS);
    return { screen: SCREEN_FULLTIME, best: 'Hasil terbaik: Banteng 2 - 1 Elang' };
  }
  // Goal: a scripted shot from the edge of the box, finished by the real
  // shooting code, frozen mid-celebration with the crowd on its feet. The
  // keeper is wrong-footed to the near post, so the far-corner shot beats
  // them; the flight, the save check and the goal are all the real rules.
  // The match first plays itself for half a minute, so the clock and the
  // score read like a real mid-match goal, not a kick-off trick.
  simulate(world, 30);
  world.phase = PHASE_PLAY;
  world.phaseT = 0;
  const striker = world.players.find((p) => p.team === 0 && p.role === 'FW');
  const keeper = world.players.find((p) => p.team === 1 && p.role === 'GK');
  const goalX = PITCH.x1;
  const goalY = (PITCH.y0 + PITCH.y1) / 2;
  keeper.x = goalX - 16;
  keeper.y = goalY + 70;
  striker.x = goalX - 150;
  striker.y = goalY - 10;
  striker.dirX = 1;
  striker.dirY = 0;
  world.ball.owner = striker;
  world.ball.x = striker.x + 15;
  world.ball.y = striker.y;
  shootBall(world, striker, 0.95, -0.95);
  let guard = 0;
  while (world.phase !== PHASE_GOAL && guard < 240) {
    stepWorld(world, STEP, IDLE_INTENT, true);
    guard += 1;
  }
  if (world.phase === PHASE_GOAL) {
    // Half a second into the celebration: banner up, crowd jumping.
    for (let i = 0; i < 30; i += 1) stepWorld(world, STEP, IDLE_INTENT, true);
  }
  return { screen: SCREEN_PLAY, best: '' };
}
