// The match itself: the clock, the score, the phases (kick-off, play, goal,
// restart, full time) and the one step that advances all of it.

import { FORMATION, GOAL, MATCH_SECONDS, PITCH, STEP, TEAM_SIZE, TEAMS } from './config.js';
import { decidePlayer } from './ai.js';
import { lineUpForRestart, movePlayer, passBall, shootBall, stepBall, tryTackle, tryTrapBall } from './physics.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_RESTART = 'restart';
export const PHASE_FULLTIME = 'fulltime';

/** A fresh match, lined up for kick-off, home team with the ball. */
export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let idx = 0; idx < TEAM_SIZE; idx += 1) {
      players.push({
        team,
        idx,
        role: FORMATION[idx].role,
        number: idx === 0 ? 1 : idx + 1,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        dirX: team === 0 ? 1 : -1,
        dirY: 0,
        stamina: 100,
        tackleT: 0,
      });
    }
  }
  const world = {
    random,
    time: 0,
    score: [0, 0],
    phase: PHASE_KICKOFF,
    phaseT: 0,
    players,
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, receiver: null, shot: false, lastTouch: 0, kicked: false },
    restart: null,
    goalTeam: null,
    excitement: 0.25,
    controlled: null,
    events: [],
  };
  lineUpForRestart(world, 0);
  world.controlled = nearestOutfield(world, 0);
  return world;
}

/** The home outfield player nearest the ball: the one the human steers. */
function nearestOutfield(world, team) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    if (player.team !== team || player.role === 'GK') continue;
    const d = Math.hypot(player.x - world.ball.x, player.y - world.ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/** Start a fresh match from kick-off. */
export function resetMatch(world) {
  world.time = 0;
  world.score = [0, 0];
  world.phase = PHASE_KICKOFF;
  world.phaseT = 0;
  world.restart = null;
  world.goalTeam = null;
  world.excitement = 0.25;
  world.events.length = 0;
  lineUpForRestart(world, 0);
  world.controlled = nearestOutfield(world, 0);
}

/** Begin a restart: the ball is placed, the teams walk back, play resumes. */
function startRestart(world, restart) {
  world.phase = PHASE_RESTART;
  world.phaseT = 0;
  world.restart = restart;
  world.ball.x = restart.x;
  world.ball.y = restart.y;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.owner = null;
  world.ball.receiver = null;
  world.ball.shot = false;
  // The taker jogs to the ball; the rest drift back to their shape.
  const taker = nearestOutfield(world, restart.team) ?? world.players.find((p) => p.team === restart.team);
  if (taker !== undefined) {
    taker.x = restart.x + (restart.team === 0 ? -26 : 26);
    taker.y = restart.y;
  }
  world.restart.taker = taker ?? null;
}

/** Hand the ball to the restart taker and play on. */
function finishRestart(world) {
  const restart = world.restart;
  world.restart = null;
  if (restart !== null && restart.taker !== undefined && restart.taker !== null) {
    world.ball.owner = restart.taker;
    world.ball.x = restart.taker.x + (restart.team === 0 ? 15 : -15);
    world.ball.y = restart.taker.y;
  }
  world.phase = PHASE_PLAY;
  world.phaseT = 0;
}

/** A goal: the score, the celebration, then the other team kicks off. */
function onGoal(world, team) {
  world.score[team] += 1;
  world.goalTeam = team;
  world.phase = PHASE_GOAL;
  world.phaseT = 0;
  world.excitement = 1;
  world.events.push('goal');
}

/**
 * Advance the match one fixed step. `intent` steers the controlled player;
 * when `autopilot` is true the home team is steered by the AI instead, for
 * the title screen and the screenshot scenes. Returns nothing; sounds and
 * banners are read from `world.events`.
 */
export function stepWorld(world, dt, intent, autopilot) {
  world.excitement = Math.max(0.15, world.excitement - dt * 0.06);
  if (world.phase === PHASE_FULLTIME) return;

  if (world.phase === PHASE_GOAL) {
    world.phaseT += dt;
    for (const player of world.players) movePlayer(player, { move: { x: 0, y: 0 }, sprint: false }, dt);
    if (world.phaseT >= 2.6) {
      lineUpForRestart(world, world.goalTeam === 0 ? 1 : 0);
      world.phase = PHASE_PLAY;
      world.phaseT = 0;
      world.goalTeam = null;
    }
    return;
  }

  if (world.phase === PHASE_RESTART) {
    world.phaseT += dt;
    for (const player of world.players) {
      if (player === world.restart?.taker) {
        movePlayer(player, { move: { x: 0, y: 0 }, sprint: false }, dt);
        continue;
      }
      const target = formationTarget(world, player);
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const length = Math.hypot(dx, dy);
      const step = length > 4 ? { move: { x: dx / length, y: dy / length }, sprint: false } : { move: { x: 0, y: 0 }, sprint: false };
      movePlayer(player, step, dt);
    }
    if (world.phaseT >= 0.9) finishRestart(world);
    return;
  }

  if (world.phase === PHASE_KICKOFF) {
    world.phaseT += dt;
    if (world.phaseT >= 0.6) {
      world.phase = PHASE_PLAY;
      world.phaseT = 0;
      world.events.push('whistle');
    }
    return;
  }

  // --- PHASE_PLAY ---
  world.time += dt;
  if (world.time >= MATCH_SECONDS) {
    world.time = MATCH_SECONDS;
    world.phase = PHASE_FULLTIME;
    world.phaseT = 0;
    world.events.push('fulltime');
    return;
  }

  const carrier = world.ball.owner;
  for (const player of world.players) {
    let playerIntent;
    if (!autopilot && player === world.controlled) {
      playerIntent = intent;
    } else {
      playerIntent = decidePlayer(world, player);
    }
    movePlayer(player, playerIntent, dt);

    // The controlled carrier's pass and shot.
    if (player === world.ball.owner) {
      if (playerIntent.shoot === true) {
        const aim = playerIntent.move.y !== 0 ? playerIntent.move.y * 0.7 : (world.random() - 0.5) * 0.6;
        shootBall(world, player, playerIntent.shootPower ?? 0.5, aim);
        world.controlled = nearestOutfield(world, player.team);
      } else if (playerIntent.pass === true) {
        const target = playerIntent.passTarget ?? bestPassTargetFor(world, player, playerIntent);
        if (target !== null) {
          passBall(world, player, target);
          world.controlled = target.role === 'GK' ? world.controlled : target;
        }
      }
    }
  }

  // A mouse click passes toward the clicked spot, from the carrier.
  if (!autopilot && intent.click === true && world.ball.owner !== null && world.ball.owner.team === 0) {
    const passer = world.ball.owner;
    const target = bestPassTargetFor(world, passer, { clickX: intent.clickX, clickY: intent.clickY });
    if (target !== null) {
      passBall(world, passer, target);
      world.controlled = target.role === 'GK' ? world.controlled : target;
    }
  }

  tryTackle(world, dt);
  const result = stepBall(world, dt);
  if (result !== null && result.type === 'goal') {
    onGoal(world, result.team);
    return;
  }
  if (result !== null && result.type === 'out') {
    startRestart(world, result);
    return;
  }
  tryTrapBall(world);

  // The human steers the home outfield player nearest the ball.
  if (!autopilot) {
    const next = nearestOutfield(world, 0);
    if (next !== null && next !== world.controlled) world.controlled = next;
  }
}

/** A formation anchor for `player`, used when the teams walk back. */
function formationTarget(world, player) {
  const spot = FORMATION[player.idx];
  const fx = player.team === 0 ? spot.x : 1 - spot.x;
  return {
    x: PITCH.x0 + fx * (PITCH.x1 - PITCH.x0),
    y: PITCH.y0 + spot.y * (PITCH.y1 - PITCH.y0),
  };
}

/**
 * The teammate a pass should find. With a click, the teammate most in line
 * with the clicked spot; with a direction, the most forward open teammate.
 */
export function bestPassTargetFor(world, passer, hint) {
  const forward = passer.team === 0 ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'GK') continue;
    let score;
    if (hint.clickX !== undefined) {
      const dx = hint.clickX - passer.x;
      const dy = hint.clickY - passer.y;
      const length = Math.hypot(dx, dy) || 1;
      const tx = mate.x - passer.x;
      const ty = mate.y - passer.y;
      const tLength = Math.hypot(tx, ty) || 1;
      const alignment = (dx * tx + dy * ty) / (length * tLength);
      const distance = Math.hypot(mate.x - hint.clickX, mate.y - hint.clickY);
      score = alignment * 2 - distance / 500;
    } else {
      const ahead = (mate.x - passer.x) * forward;
      const open = Math.min(200, nearestOpponentDistance(world, mate));
      score = ahead * 0.01 + open * 0.004 + (hint.move?.x ?? 0) * forward * 0.2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function nearestOpponentDistance(world, player) {
  let best = Infinity;
  for (const other of world.players) {
    if (other.team === player.team) continue;
    best = Math.min(best, Math.hypot(other.x - player.x, other.y - player.y));
  }
  return best;
}

/** The match clock as "MM:SS". */
export function clockText(world) {
  const total = Math.floor(world.time);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** "Banteng 2 - 1 Elang", for the full-time screen. */
export function resultText(world) {
  return `${TEAMS[0].name} ${world.score[0]} - ${world.score[1]} ${TEAMS[1].name}`;
}

/** Which team won, or -1 for a draw. */
export function winnerTeam(world) {
  if (world.score[0] > world.score[1]) return 0;
  if (world.score[1] > world.score[0]) return 1;
  return -1;
}

export { GOAL, STEP };
