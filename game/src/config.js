// Every tuning number, colour and team name in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

/** The canvas's logical size, in pixels. */
export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, inside the stands. */
export const PITCH = { x0: 70, y0: 96, x1: 1210, y1: 624 };

/** The goals: mouth half-width, net depth and the crossbar height (ball z). */
export const GOAL = { halfMouth: 52, depth: 22, crossbar: 64 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** A match lasts two minutes of play, then the full-time whistle blows. */
export const MATCH_SECONDS = 120;

/** Players a side, goalkeeper included. */
export const TEAM_SIZE = 5;

/** The two clubs. Original names, kits and colours, invented for this game. */
export const TEAMS = [
  {
    name: 'Banteng',
    short: 'BAN',
    shirt: '#d9392b',
    shorts: '#ffffff',
    trim: '#ffd23e',
    attackRight: true,
  },
  {
    name: 'Elang',
    short: 'ELA',
    shirt: '#2563d8',
    shorts: '#0f2a5c',
    trim: '#ffffff',
    attackRight: false,
  },
];

/**
 * Where each role stands at kick-off, as a fraction across (0 = own goal) and
 * down the pitch. The away team mirrors these numbers.
 */
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.26 },
  { role: 'DF', x: 0.24, y: 0.74 },
  { role: 'MF', x: 0.46, y: 0.5 },
  { role: 'FW', x: 0.66, y: 0.5 },
];

export const PLAYER = {
  radius: 13,
  speed: 205,
  sprintSpeed: 298,
  /** Seconds an opponent must stay on the carrier to win the ball. */
  tackleTime: 0.35,
  /** Stamina drained per second of sprinting, and regained while jogging. */
  sprintDrain: 18,
  staminaRegen: 12,
  /** A tired player keeps at least this share of top speed. */
  tiredFloor: 0.68,
};

export const BALL = {
  radius: 8,
  /** How fast a pass leaves the boot, and how much lead it gives the receiver. */
  passSpeed: 560,
  passLead: 0.35,
  /** A shot's speed, and how high it rises off the boot. */
  shotSpeed: 830,
  shotRise: 240,
  /** Gravity pulling the ball back down, in pixels per second squared. */
  gravity: 980,
  /** Rolling friction, as a fraction of speed lost per second. */
  friction: 1.9,
  /** Below this height the ball can be trapped by a player. */
  trapHeight: 26,
};

export const PALETTE = {
  backdrop: '#0d1f14',
  grassLight: '#3f9e4d',
  grassDark: '#378f45',
  line: '#f4f7f2',
  net: '#dfe7df',
  crowd: ['#e8b64c', '#d94f3d', '#4f7dd9', '#e8e4da', '#7bc47f', '#c96fd1', '#e2834f'],
  panel: 'rgba(10, 18, 12, 0.82)',
  panelEdge: '#2c4a33',
  text: '#f2f6f0',
  muted: '#a8bfa9',
  gold: '#ffd23e',
  banner: '#ffd23e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sepak-kampung.best';
