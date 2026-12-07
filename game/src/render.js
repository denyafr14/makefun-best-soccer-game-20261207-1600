// Everything the eye sees: the stands and their crowd, the marked pitch, the
// goals and nets, the two kits, the ball in the air, and every screen.

import { BALL, FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, TEAMS } from './config.js';
import { clockText, resultText, winnerTeam } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

const CENTRE_Y = (PITCH.y0 + PITCH.y1) / 2;
const CROWD_ROWS = 3;

/** Build the renderer for `canvas` (fixed 1280x720 logical pixels). */
export function createRenderer(canvas, random) {
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');
  const crowd = buildCrowd(random);
  const trail = [];

  /** One crowd dot in a stand: a seat, a colour, a phase for the bounce. */
  function buildCrowd(random) {
    const dots = [];
    for (const stand of [0, 1]) {
      const top = stand === 0 ? 26 : PITCH.y1 + 14;
      for (let row = 0; row < CROWD_ROWS; row += 1) {
        for (let x = PITCH.x0 + 6; x < PITCH.x1 - 6; x += 17) {
          dots.push({
            x: x + random() * 8,
            y: top + row * 16 + random() * 5,
            colour: PALETTE.crowd[Math.floor(random() * PALETTE.crowd.length)],
            phase: random() * Math.PI * 2,
            stand,
          });
        }
      }
    }
    return dots;
  }

  function drawCrowd(now, excitement) {
    ctx.fillStyle = '#122b1a';
    ctx.fillRect(0, 0, FIELD.width, PITCH.y0 - 8);
    ctx.fillRect(0, PITCH.y1 + 8, FIELD.width, FIELD.height - PITCH.y1 - 8);
    for (const dot of crowd) {
      const bounce = excitement > 0.45 ? Math.abs(Math.sin(now * 0.016 + dot.phase)) * excitement * 7 : 0;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 10;
    const stripeWidth = (PITCH.x1 - PITCH.x0) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassLight : PALETTE.grassDark;
      ctx.fillRect(PITCH.x0 + i * stripeWidth, PITCH.y0, stripeWidth + 1, PITCH.y1 - PITCH.y0);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
    // Halfway line, centre circle and spot.
    ctx.beginPath();
    ctx.moveTo((PITCH.x0 + PITCH.x1) / 2, PITCH.y0);
    ctx.lineTo((PITCH.x0 + PITCH.x1) / 2, PITCH.y1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc((PITCH.x0 + PITCH.x1) / 2, CENTRE_Y, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc((PITCH.x0 + PITCH.x1) / 2, CENTRE_Y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, arcs and corner arcs, each end.
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.x0 : PITCH.x1;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x, x + dir * 150), CENTRE_Y - 130, 150, 260);
      ctx.strokeRect(Math.min(x, x + dir * 62), CENTRE_Y - 78, 62, 156);
      ctx.beginPath();
      ctx.arc(x + dir * 104, CENTRE_Y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + dir * 104, CENTRE_Y, 62, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      ctx.stroke();
      for (const cornerY of [PITCH.y0, PITCH.y1]) {
        ctx.beginPath();
        ctx.arc(x, cornerY, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.x0 : PITCH.x1;
      const dir = side === 0 ? -1 : 1;
      // The net, a shallow box behind the line.
      ctx.fillStyle = 'rgba(223, 231, 223, 0.16)';
      ctx.fillRect(Math.min(x, x + dir * GOAL.depth), CENTRE_Y - GOAL.halfMouth, GOAL.depth, GOAL.halfMouth * 2);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i += 1) {
        const gx = x + (dir * GOAL.depth * i) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, CENTRE_Y - GOAL.halfMouth);
        ctx.lineTo(gx, CENTRE_Y + GOAL.halfMouth);
        ctx.stroke();
      }
      for (let i = 0; i <= 4; i += 1) {
        const gy = CENTRE_Y - GOAL.halfMouth + (GOAL.halfMouth * 2 * i) / 4;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x + dir * GOAL.depth, gy);
        ctx.stroke();
      }
      // The posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, CENTRE_Y - GOAL.halfMouth);
      ctx.lineTo(x, CENTRE_Y + GOAL.halfMouth);
      ctx.stroke();
    }
  }

  function drawPlayer(player, isControlled, now) {
    const team = TEAMS[player.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + 9, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isControlled) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 20 + Math.sin(now * 0.008) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      // Stamina bar under the controlled player.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(player.x - 18, player.y + 22, 36, 6);
      ctx.fillStyle = player.stamina > 35 ? '#7ed957' : '#ff9f1c';
      ctx.fillRect(player.x - 17, player.y + 23, 34 * (player.stamina / 100), 4);
    }
    // Shirt, shorts and number.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 0.5);
    // A tick showing which way they face.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(player.x + player.dirX * 13, player.y + player.dirY * 13);
    ctx.lineTo(player.x + player.dirX * 19, player.y + player.dirY * 19);
    ctx.stroke();
  }

  function drawBall(ball) {
    // The trail, so a shot reads at speed.
    trail.push({ x: ball.x, y: ball.y - ball.z, speed: Math.hypot(ball.vx, ball.vy) });
    if (trail.length > 10) trail.shift();
    for (let i = 0; i < trail.length; i += 1) {
      const dot = trail[i];
      if (dot.speed < 420) continue;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.05 + (i / trail.length) * 0.16})`;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 4 + (i / trail.length) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shadow on the ground, shrinking as the ball rises.
    const shadowScale = Math.max(0.35, 1 - ball.z / 220);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 6, 8 * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball itself, lifted by its height.
    const y = ball.y - ball.z;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, y, BALL.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(ball.x - 2, y - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 4, y + 3, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 3, y - 4, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(world) {
    const w = 500;
    const h = 46;
    const x = (FIELD.width - w) / 2;
    const y = 10;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillText(TEAMS[0].short, x + 52, y + h / 2 + 1);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillText(TEAMS[1].short, x + w - 190, y + h / 2 + 1);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${world.score[0]}  -  ${world.score[1]}`, x + w / 2 - 42, y + h / 2 + 1);
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(clockText(world), x + w - 62, y + h / 2 + 1);
  }

  function drawGoalBanner(world) {
    const team = TEAMS[world.goalTeam ?? 0];
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(0, 250, FIELD.width, 130);
    ctx.font = `bold 92px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = team.shirt;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeText('GOOOL!', FIELD.width / 2, 300);
    ctx.fillText('GOOOL!', FIELD.width / 2, 300);
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${team.name} mencetak gol!  ${world.score[0]} - ${world.score[1]}`, FIELD.width / 2, 352);
  }

  function drawHint(world) {
    ctx.font = `14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(242, 246, 240, 0.85)';
    const controlled = world.controlled;
    const stamina = controlled !== null ? Math.round(controlled.stamina) : 100;
    ctx.fillText(`Gerak: WASD / panah   •   Operan: Spasi atau klik   •   Tembak: tahan X lalu lepas   •   Sprint: Shift (stamina ${stamina}%)   •   Jeda: P`, FIELD.width / 2, FIELD.height - 16);
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(6, 16, 10, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('SEPAK KAMPUNG', FIELD.width / 2, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText('Banteng  vs  Elang', FIELD.width / 2, 258);
    ctx.font = `19px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Lima lawan lima, dua menit, satu trofi kampung. Oper, tekan, tembak — dan jaga stamina.', FIELD.width / 2, 306);
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('WASD / panah bergerak  •  Spasi atau klik: operan  •  Tahan X lalu lepas: tembakan melambung', FIELD.width / 2, 356);
    ctx.fillText('Shift: sprint (menguras stamina)  •  P: jeda  •  R: mulai lagi', FIELD.width / 2, 384);
    if (best !== null && best !== '') {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText(best, FIELD.width / 2, 424);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 26px ${FONT}`;
    const pulse = 0.65 + Math.sin(Date.now() * 0.005) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillText('Klik atau tekan Enter untuk kick-off', FIELD.width / 2, 480);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6, 16, 10, 0.7)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('JEDA', FIELD.width / 2, 320);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Tekan P atau Esc untuk lanjut • R untuk mulai lagi', FIELD.width / 2, 372);
  }

  function drawFullTime(world, best) {
    ctx.fillStyle = 'rgba(6, 16, 10, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('FULL-TIME', FIELD.width / 2, 240);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(resultText(world), FIELD.width / 2, 316);
    const winner = winnerTeam(world);
    ctx.font = `22px ${FONT}`;
    ctx.fillStyle = winner === -1 ? PALETTE.muted : TEAMS[winner].shirt;
    ctx.fillText(winner === -1 ? 'Imbang! Kampung belum punya juara malam ini.' : `${TEAMS[winner].name} juara kampung!`, FIELD.width / 2, 366);
    if (best !== null && best !== '') {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText(best, FIELD.width / 2, 406);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 24px ${FONT}`;
    const pulse = 0.65 + Math.sin(Date.now() * 0.005) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillText('Tekan R atau klik untuk main lagi', FIELD.width / 2, 470);
    ctx.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  return {
    canvas,
    /** Paint one frame: the world as it is, under the named screen. */
    draw(world, screen, best) {
      const now = Date.now();
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      drawCrowd(now, world.excitement);
      drawPitch();
      drawGoals();
      for (const player of world.players) {
        drawPlayer(player, screen === SCREEN_PLAY && player === world.controlled, now);
      }
      drawBall(world.ball);
      drawScoreboard(world);
      if (world.phase === 'goal' && screen === SCREEN_PLAY) drawGoalBanner(world);
      if (screen === SCREEN_PLAY) drawHint(world);
      if (screen === SCREEN_TITLE) drawTitle(world, best);
      if (screen === SCREEN_PAUSED) drawPaused();
      if (screen === SCREEN_FULLTIME) drawFullTime(world, best);
    },
  };
}
