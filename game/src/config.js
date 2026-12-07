// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// The pitch sits between two stands of supporters: the crowd rows live in the top and
// bottom margins, the goals on the left and right ends of the pitch.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, inside the stands. Goals sit on its left and right edges. */
export const PITCH = { x: 96, y: 110, width: 1088, height: 500 };

/** The goal mouth, centred on each end line; the net sticks out past the pitch. */
export const GOAL = { halfHeight: 62, depth: 34 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of play; the clock counts down to FULL TIME. */
export const MATCH = { durationSeconds: 120, goalPauseSeconds: 2.4, kickoffPauseSeconds: 0.9 };

/** Two original clubs, invented for this game. Merapi (red) attacks right, Kancil (teal) left. */
export const TEAMS = [
  { key: 'home', name: 'Merapi FC', short: 'MER', shirt: '#d8402f', trim: '#ffffff', attack: 1 },
  { key: 'away', name: 'Kancil United', short: 'KAN', shirt: '#0f8a7a', trim: '#ffe066', attack: -1 },
];

/** Five a side: goalkeeper, two defenders, two forwards. Numbers are shirt numbers. */
export const FORMATION = [
  { role: 'GK', number: 1, home: { x: 0.04, y: 0.5 }, away: { x: 0.96, y: 0.5 } },
  { role: 'DF', number: 4, home: { x: 0.22, y: 0.28 }, away: { x: 0.78, y: 0.28 } },
  { role: 'DF', number: 5, home: { x: 0.22, y: 0.72 }, away: { x: 0.78, y: 0.72 } },
  { role: 'FW', number: 9, home: { x: 0.44, y: 0.32 }, away: { x: 0.56, y: 0.32 } },
  { role: 'FW', number: 10, home: { x: 0.44, y: 0.68 }, away: { x: 0.56, y: 0.68 } },
];

export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 295,
  withBallSpeed: 178,
  acceleration: 2400,
  /** Stamina: sprint drains it, walking and standing refill it; tired legs run slower. */
  staminaMax: 100,
  sprintDrain: 30,
  recoverWalk: 14,
  recoverIdle: 24,
  tiredBelow: 22,
  tiredFactor: 0.78,
  /** A steal needs the presser this close to the carrier, and then rests this long. */
  stealRadius: 26,
  stealCooldown: 0.7,
};

export const BALL = {
  radius: 9,
  /** Rolling friction: each second the ball keeps this much of its speed. */
  friction: 0.42,
  passSpeed: 560,
  shootSpeed: 840,
  /** A shot rises: vertical speed at the kick, pulled back down by this gravity. */
  shootLift: 170,
  gravity: 620,
  /** A loose ball slower than this can be trapped by a player who reaches it. */
  trapSpeed: 300,
  trapRadius: 20,
  dribbleGap: 17,
};

export const PASS = {
  /** A pass leads its receiver by this much of the receiver's velocity. */
  leadSeconds: 0.22,
  /** After passing, the passer cannot trap the ball again for this long. */
  retrapDelay: 0.28,
};

export const PALETTE = {
  backdrop: '#0d1a12',
  standTop: '#1c2b22',
  standBottom: '#18261e',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  net: 'rgba(255,255,255,0.85)',
  ball: '#ffffff',
  ballShadow: 'rgba(0,0,0,0.35)',
  panel: 'rgba(10,24,16,0.92)',
  text: '#f4f7f2',
  muted: '#b9c8b8',
  gold: '#ffd94d',
  homeCrowd: ['#e8543f', '#f2f2f2', '#ffcf3f'],
  awayCrowd: ['#17b39a', '#f2f2f2', '#ffe066'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest win) is kept between visits (this browser only). */
export const BEST_KEY = 'merapi-kancil.best';
