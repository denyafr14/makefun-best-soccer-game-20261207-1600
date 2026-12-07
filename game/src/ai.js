// The brains of every player the human does not steer: teammates holding a
// shape, opponents pressing the carrier, and goalkeepers guarding the line.
// The same decisions steer the home team in the title screen's attract mode
// and in the staged screenshot scenes.

import { BALL, FORMATION, GOAL, PITCH, PLAYER, STEP } from './config.js';

/** The centre of the goal `team` defends. */
export function ownGoalCentre(team) {
  const x = team === 0 ? PITCH.x0 : PITCH.x1;
  return { x, y: (PITCH.y0 + PITCH.y1) / 2 };
}

/** The centre of the goal `team` attacks. */
export function attackGoalCentre(team) {
  return ownGoalCentre(team === 0 ? 1 : 0);
}

/** A player's formation anchor, mirrored for the away team. */
export function formationAnchor(player) {
  const spot = FORMATION[player.idx];
  const fx = player.team === 0 ? spot.x : 1 - spot.x;
  return {
    x: PITCH.x0 + fx * (PITCH.x1 - PITCH.x0),
    y: PITCH.y0 + spot.y * (PITCH.y1 - PITCH.y0),
  };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The nearest player of `team` to `point`, excluding `except`. */
function nearestTo(world, team, point, except) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    if (player.team !== team || player === except) continue;
    const d = distance(player, point);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return { player: best, distance: bestDistance };
}

/** The opponents closest to `player`, nearest first. */
function nearestOpponents(world, player, count) {
  return world.players
    .filter((other) => other.team !== player.team)
    .map((other) => ({ player: other, distance: distance(player, other) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, count);
}

/** Steer `player` toward `target` at `speed`, returned as a move intent. */
function steerToward(player, target, speed) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy);
  if (length < 6) return { move: { x: 0, y: 0 }, sprint: false };
  return { move: { x: (dx / length) * Math.min(1, speed / 240), y: (dy / length) * Math.min(1, speed / 240) }, sprint: speed > PLAYER.speed * 1.15 };
}

/** Pick the teammate a pass should go to: most forward, most open. */
function bestPassTarget(world, passer) {
  const goal = attackGoalCentre(passer.team);
  const forward = passer.team === 0 ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'GK') continue;
    const ahead = (mate.x - passer.x) * forward;
    const openness = nearestOpponents(world, mate, 1)[0]?.distance ?? 400;
    const goalDistance = distance(mate, goal);
    const score = ahead * 0.9 + Math.min(240, openness) * 0.7 - goalDistance * 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * Decide one frame for an AI player. Returns the same shape `input.read()`
 * returns, so the world consumes human and AI intents identically.
 */
export function decidePlayer(world, player) {
  const ball = world.ball;
  const carrier = ball.owner;
  const goal = attackGoalCentre(player.team);
  const anchor = formationAnchor(player);
  const random = world.random;

  // --- Goalkeeper: hold the line between ball and goal, rush a loose ball. ---
  if (player.role === 'GK') {
    // With the ball, the keeper distributes after a beat: a pass to the
    // most open defender, never a punt into the stands.
    if (carrier === player) {
      player.holdT = (player.holdT ?? 0) + STEP;
      if (player.holdT > 0.8) {
        player.holdT = 0;
        const target = bestPassTarget(world, player);
        if (target !== null) return { move: { x: 0, y: 0 }, sprint: false, pass: true, passTarget: target, shoot: false, click: false };
      }
      return { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, click: false };
    }
    player.holdT = 0;
    const own = ownGoalCentre(player.team);
    const inBox = ball.owner === null && Math.abs(ball.x - own.x) < 190 && Math.abs(ball.y - own.y) < 150;
    if (inBox && nearestTo(world, player.team, ball, null).player === player) {
      return steerToward(player, ball, PLAYER.sprintSpeed);
    }
    const t = Math.min(1, Math.max(0, (ball.x - PITCH.x0) / (PITCH.x1 - PITCH.x0)));
    const lineX = player.team === 0 ? own.x + 16 : own.x - 16;
    const ballY = ball.y + (ball.vx !== 0 ? (ball.vy / Math.max(1, Math.abs(ball.vx))) * Math.abs(lineX - ball.x) * 0.4 : 0);
    const targetY = own.y + (ballY - own.y) * 0.3;
    // A shot in flight gets a sprinting dive; anything else is a shuffle.
    const speed = ball.shot === true ? PLAYER.sprintSpeed : PLAYER.speed * 1.05;
    return steerToward(player, { x: lineX, y: Math.max(own.y - GOAL.halfMouth - 26, Math.min(own.y + GOAL.halfMouth + 26, targetY)) }, speed);
  }

  // --- With the ball: dribble upfield, pass when pressed, shoot when close. ---
  if (carrier === player) {
    const goalDistance = distance(player, goal);
    const pressers = nearestOpponents(world, player, 1);
    const pressed = pressers.length > 0 && pressers[0].distance < 45;
    if (goalDistance < 300 && Math.abs(player.y - goal.y) < 190) {
      return { move: { x: 0, y: 0 }, sprint: false, shoot: true, shootPower: 0.55 + random() * 0.4, pass: false, click: false };
    }
    if (pressed) {
      const target = bestPassTarget(world, player);
      if (target !== null) return { move: { x: 0, y: 0 }, sprint: false, pass: true, passTarget: target, shoot: false, click: false };
    }
    const nearest = pressers[0]?.player;
    let target = { x: goal.x, y: goal.y + (random() - 0.5) * 60 };
    if (nearest !== undefined && distance(player, nearest) < 70) {
      // Sidestep the presser instead of running straight into them.
      const away = { x: player.x - nearest.x, y: player.y - nearest.y };
      const length = Math.hypot(away.x, away.y) || 1;
      target = { x: player.x + (away.x / length) * 90 + (goal.x - player.x) * 0.25, y: player.y + (away.y / length) * 90 };
    }
    const intent = steerToward(player, target, PLAYER.speed * 1.02);
    return { ...intent, pass: false, shoot: false, click: false };
  }

  // --- Loose ball: the nearest player of each side chases it. ---
  if (carrier === null) {
    const nearest = nearestTo(world, player.team, ball, null);
    if (nearest.player === player) {
      // Sprint only for a ball within reach; further out, jog to save legs.
      const chaseSpeed = nearest.distance < 200 ? PLAYER.sprintSpeed : PLAYER.speed * 1.05;
      return { ...steerToward(player, ball, chaseSpeed), pass: false, shoot: false, click: false };
    }
  }

  // --- Teammate has the ball: hold a shape pulled toward the play. ---
  if (carrier !== null && carrier.team === player.team) {
    const pull = 0.32;
    const support = {
      x: anchor.x + (ball.x - anchor.x) * pull + (player.role === 'FW' ? 70 * (player.team === 0 ? 1 : -1) : 0),
      y: anchor.y + (ball.y - anchor.y) * pull,
    };
    return { ...steerToward(player, support, PLAYER.speed * 0.9), pass: false, shoot: false, click: false };
  }

  // --- Defending: the two nearest press the carrier, the rest cover the goal. ---
  if (carrier !== null && carrier.team !== player.team) {
    const pressers = world.players
      .filter((other) => other.team === player.team && other.role !== 'GK')
      .map((other) => ({ player: other, distance: distance(other, carrier) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 2)
      .map((entry) => entry.player);
    if (pressers.includes(player)) {
      // Aim a step ahead of the carrier, to cut them off. Sprint only when
      // close enough that the burst wins the ball.
      const ahead = { x: carrier.x + (carrier.vx ?? 0) * 0.22, y: carrier.y + (carrier.vy ?? 0) * 0.22 };
      const pressSpeed = distance(player, carrier) < 130 ? PLAYER.sprintSpeed : PLAYER.speed * 1.05;
      return { ...steerToward(player, ahead, pressSpeed), pass: false, shoot: false, click: false };
    }
    const own = ownGoalCentre(player.team);
    const cover = {
      x: anchor.x * 0.55 + own.x * 0.45 + (ball.x - anchor.x) * 0.18,
      y: anchor.y * 0.6 + own.y * 0.4 + (ball.y - anchor.y) * 0.18,
    };
    return { ...steerToward(player, cover, PLAYER.speed * 0.95), pass: false, shoot: false, click: false };
  }

  return { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, click: false };
}
