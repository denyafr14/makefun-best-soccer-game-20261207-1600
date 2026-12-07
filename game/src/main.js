// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and full time. On the title screen the match plays itself
// behind the menu, so the pitch is alive before kick-off.
//
// ?seed=N fixes the crowd and the bounces. ?shot=start|play|goal|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createSoundBoard } from './audio.js';
import { createWorld, PHASE_FULLTIME, resetMatch, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const random = createRandom(seed);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const sounds = createSoundBoard();
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed + 7));

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result lasts one visit.
  }
}

/** Turn the world's queued events into sounds and the status line. */
function drainEvents() {
  let kicked = false;
  for (const event of world.events) {
    if (event === 'kick') sounds.kick(0.6);
    else if (event === 'bounce') sounds.bounce();
    else if (event === 'goal') sounds.cheer();
    else if (event === 'whistle' || event === 'fulltime') sounds.whistle(event === 'fulltime' ? 3 : 1);
    else if (event === 'save') sounds.cheer();
    if (event === 'kick') kicked = true;
  }
  world.events.length = 0;
  if (kicked && status !== null) {
    status.textContent = `Skor ${world.score[0]}-${world.score[1]}, menit ${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, '0')}`;
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function onAction(action) {
    sounds.unlock();
    if (action === ACTION_CONFIRM) {
      sounds.click();
      if (screen === SCREEN_TITLE) {
        resetMatch(world);
        screen = SCREEN_PLAY;
      } else if (screen === SCREEN_FULLTIME) {
        resetMatch(world);
        screen = SCREEN_PLAY;
      }
    } else if (action === ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    } else if (action === ACTION_RESTART) {
      if (screen !== SCREEN_TITLE) {
        resetMatch(world);
        screen = SCREEN_PLAY;
      }
    }
  }

  const input = createInput(canvas, onAction);

  /** Convert a click on the scaled canvas back to logical pitch pixels. */
  function toLogical(x, y) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (x / rect.width) * 1280,
      y: (y / rect.height) * 720,
    };
  }

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const raw = input.read(elapsed);
    const intent = {
      move: raw.move,
      sprint: raw.sprint,
      pass: raw.pass,
      shoot: raw.shoot,
      shootPower: raw.shootPower,
      click: raw.click,
      clickX: raw.click ? toLogical(raw.clickX, raw.clickY).x : 0,
      clickY: raw.click ? toLogical(raw.clickX, raw.clickY).y : 0,
    };

    if (screen === SCREEN_TITLE) {
      // Attract mode: the AI plays both sides behind the menu.
      accumulator += elapsed;
      while (accumulator >= STEP) {
        stepWorld(world, STEP, intent, true);
        accumulator -= STEP;
      }
      if (world.phase === PHASE_FULLTIME) resetMatch(world);
      renderer.draw(world, SCREEN_TITLE, best);
    } else if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        stepWorld(world, STEP, intent, false);
        accumulator -= STEP;
      }
      drainEvents();
      if (world.phase === PHASE_FULLTIME) {
        screen = SCREEN_FULLTIME;
        const line = `Hasil terbaik: ${world.score[0] === world.score[1] ? 'imbang' : ''} Banteng ${world.score[0]} - ${world.score[1]} Elang`;
        best = line;
        saveBest(line);
      }
      renderer.draw(world, SCREEN_PLAY, best);
    } else if (screen === SCREEN_PAUSED) {
      renderer.draw(world, SCREEN_PAUSED, best);
    } else {
      renderer.draw(world, SCREEN_FULLTIME, best);
    }
    requestAnimationFrame(frame);
  }

  // A click on the title or full-time screen starts (or restarts) the match.
  canvas.addEventListener('mousedown', () => {
    sounds.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME) onAction(ACTION_CONFIRM);
  });

  requestAnimationFrame(frame);
}

if (shot !== null) runShot(shot);
else runGame();
