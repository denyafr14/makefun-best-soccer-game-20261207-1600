// The ball's flight and everything a boot does to it: dribbling, passing,
// shooting, tackling, saves, goals and restarts.

import { BALL, GOAL, PITCH, PLAYER } from './config.js';
import { attackGoalCentre, formationAnchor, ownGoalCentre } from './ai.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** Move `player` by an intent for one step, keeping them on the pitch. */
export function movePlayer(player, intent, dt) {
  const speed = playerSpeed(player, intent.sprint);
  player.vx = intent.move.x * speed;
  player.vy = intent.move.y * speed;
  player.x = clamp(player.x + player.vx * dt, PITCH.x0 + 8, PITCH.x1 - 8);
  player.y = clamp(player.y + player.vy * dt, PITCH.y0 + 8, PITCH.y1 - 8);
  if (intent.move.x !== 0 || intent.move.y !== 0) {
    const length = Math.hypot(intent.move.x, intent.move.y);
    player.dirX = intent.move.x / length;
    player.dirY = intent.move.y / length;
  }
  if (intent.sprint && (intent.move.x !== 0 || intent.move.y !== 0)) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
  }
}

/** A player's top speed right now: sprinting costs stamina, tired legs slow. */
export function playerSpeed(player, sprinting) {
  const fitness = PLAYER.tiredFloor + (1 - PLAYER.tiredFloor) * (player.stamina / 100);
  const base = sprinting ? PLAYER.sprintSpeed : PLAYER.speed;
  return base * fitness;
}

/** Put the ball at a dribbling carrier's feet, just ahead of them. */
export function glueBallToCarrier(ball, carrier) {
  ball.x = carrier.x + carrier.dirX * 15;
  ball.y = carrier.y + carrier.dirY * 15;
  // Never let the glued ball poke over a line: a loose ball there would
  // restart play the moment the carrier lets go of it.
  ball.x = Math.max(PITCH.x0 + 4, Math.min(PITCH.x1 - 4, ball.x));
  ball.y = Math.max(PITCH.y0 + 4, Math.min(PITCH.y1 - 4, ball.y));
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

/**
 * Kick the loose ball from `from` toward `target` at `speed`, with `rise`
 * height. Returns the kick's power (0..1) for the sound.
 */
export function kickBall(world, from, target, speed, rise) {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  world.ball.owner = null;
  world.ball.vx = (dx / length) * speed;
  world.ball.vy = (dy / length) * speed;
  world.ball.vz = rise;
  world.ball.lastTouch = from.team;
  world.ball.kicked = true;
  world.events.push('kick');
}

/** Pass from `passer` to `target`: lead them a little, so the ball arrives. */
export function passBall(world, passer, target) {
  const lead = {
    x: Math.max(PITCH.x0 + 24, Math.min(PITCH.x1 - 24, target.x + (target.vx ?? 0) * BALL.passLead)),
    y: Math.max(PITCH.y0 + 24, Math.min(PITCH.y1 - 24, target.y + (target.vy ?? 0) * BALL.passLead)),
  };
  kickBall(world, passer, lead, BALL.passSpeed, 40);
  world.ball.receiver = target;
}

/**
 * Shoot at the goal `shooter` attacks. `power` (0..1) sets pace and height;
 * `aim` (-1..1) picks a corner. A tired shooter sprays it wider.
 */
export function shootBall(world, shooter, power, aim) {
  const goal = attackGoalCentre(shooter.team);
  const spread = (1 - shooter.stamina / 100) * 26 + (1 - power) * 10;
  const targetY = goal.y + aim * (GOAL.halfMouth - 12) + (world.random() - 0.5) * spread;
  const speed = BALL.shotSpeed * (0.82 + 0.34 * power);
  kickBall(world, shooter, { x: goal.x, y: targetY }, speed, BALL.shotRise * (0.45 + 0.75 * power));
  world.ball.shot = true;
}

/** A shot the goalkeeper gets a glove to: parry it away from the goal. */
function goalkeeperSave(world, keeper, ball) {
  const away = keeper.team === 0 ? 1 : -1;
  ball.vx = away * (260 + world.random() * 160);
  ball.vy = (world.random() - 0.5) * 520;
  ball.vz = 120 + world.random() * 120;
  ball.owner = null;
  ball.shot = false;
  ball.lastTouch = keeper.team;
  world.events.push('save');
}

/**
 * Advance the loose ball one step: gravity, friction, the net, the lines.
 * Returns 'goal' with the scoring team, 'out' when play must restart, or null.
 */
export function stepBall(world, dt) {
  const ball = world.ball;
  if (ball.owner !== null) {
    glueBallToCarrier(ball, ball.owner);
    return null;
  }
  ball.vz -= BALL.gravity * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z < 0) {
    ball.z = 0;
    if (Math.abs(ball.vz) > 90) {
      ball.vz = -ball.vz * 0.42;
      world.events.push('bounce');
    } else {
      ball.vz = 0;
    }
  }
  const groundFriction = ball.z === 0 ? BALL.friction : BALL.friction * 0.25;
  const damp = Math.max(0, 1 - groundFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 12 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const centreY = (PITCH.y0 + PITCH.y1) / 2;
  const inMouth = Math.abs(ball.y - centreY) < GOAL.halfMouth;

  // Across a goal line, inside the mouth, under the bar: a goal.
  if ((ball.x < PITCH.x0 || ball.x > PITCH.x1) && inMouth && ball.z < GOAL.crossbar) {
    const scoringTeam = ball.x < PITCH.x0 ? 1 : 0;
    const keeper = world.players.find((p) => p.team !== scoringTeam && p.role === 'GK');
    const keeperClose = keeper !== undefined && Math.hypot(keeper.x - ball.x, keeper.y - ball.y) < 26 && ball.shot === true;
    if (keeperClose) {
      goalkeeperSave(world, keeper, ball);
      ball.x = clamp(ball.x, PITCH.x0 - 4, PITCH.x1 + 4);
      return null;
    }
    ball.x = ball.x < PITCH.x0 ? PITCH.x0 - GOAL.depth + 6 : PITCH.x1 + GOAL.depth - 6;
    ball.vx *= 0.12;
    ball.vy *= 0.12;
    return { type: 'goal', team: scoringTeam };
  }

  // Over a touchline: a throw-in for the team that did not touch it last.
  if (ball.y < PITCH.y0 || ball.y > PITCH.y1) {
    const team = ball.lastTouch === 0 ? 1 : 0;
    return {
      type: 'out',
      kind: 'throw',
      team,
      x: clamp(ball.x, PITCH.x0 + 30, PITCH.x1 - 30),
      y: ball.y < PITCH.y0 ? PITCH.y0 : PITCH.y1,
    };
  }
  // Over a goal line outside the mouth: a goal kick for the defending team.
  if (ball.x < PITCH.x0 || ball.x > PITCH.x1) {
    const defending = ball.x < PITCH.x0 ? 0 : 1;
    const own = ownGoalCentre(defending);
    return {
      type: 'out',
      kind: 'goalkick',
      team: defending,
      x: own.x + (defending === 0 ? 90 : -90),
      y: centreY,
    };
  }
  return null;
}

/** Whoever is closest to a loose, low ball traps it. */
export function tryTrapBall(world) {
  const ball = world.ball;
  if (ball.owner !== null || ball.z > BALL.trapHeight) return;
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    // The intended receiver reads the pass early and traps it cleanly.
    const reach = player.role === 'GK' ? 24 : ball.receiver === player ? 26 : 16;
    const d = Math.hypot(player.x - ball.x, player.y - ball.y);
    if (d < reach && d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  if (best !== null) {
    ball.owner = best;
    ball.receiver = null;
    ball.shot = false;
    best.tackleT = 0;
  }
}

/**
 * An opponent glued to the carrier for long enough wins the ball loose.
 * Returns true when a tackle happened.
 */
export function tryTackle(world, dt) {
  const ball = world.ball;
  const carrier = ball.owner;
  if (carrier === null) return false;
  let presser = null;
  for (const other of world.players) {
    if (other.team === carrier.team) continue;
    if (Math.hypot(other.x - carrier.x, other.y - carrier.y) < 24) {
      presser = other;
      break;
    }
  }
  if (presser === null) {
    carrier.tackleT = 0;
    return false;
  }
  carrier.tackleT += dt;
  if (carrier.tackleT < PLAYER.tackleTime) return false;
  const away = { x: carrier.x - presser.x, y: carrier.y - presser.y };
  const length = Math.hypot(away.x, away.y) || 1;
  ball.owner = null;
  ball.vx = (away.x / length) * 170;
  ball.vy = (away.y / length) * 170;
  ball.vz = 30;
  ball.lastTouch = presser.team;
  ball.shot = false;
  carrier.tackleT = 0;
  world.events.push('tackle');
  return true;
}

/** Line every player up at their formation anchor for a restart. */
export function lineUpForRestart(world, kickoffTeam) {
  for (const player of world.players) {
    const anchor = formationAnchor(player);
    player.x = anchor.x;
    player.y = anchor.y;
    player.vx = 0;
    player.vy = 0;
    player.tackleT = 0;
  }
  const ball = world.ball;
  ball.x = (PITCH.x0 + PITCH.x1) / 2;
  ball.y = (PITCH.y0 + PITCH.y1) / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.shot = false;
  const taker = world.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  if (taker !== undefined) {
    taker.x = ball.x - (kickoffTeam === 0 ? 22 : -22);
    taker.y = ball.y;
    ball.owner = taker;
  } else {
    ball.owner = null;
  }
}
