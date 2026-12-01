// LUMEN REEF — every tuning number and colour in one place.
//
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// fit the window, so no rule below depends on the screen size. Colours are a
// high-contrast neon reef: deep indigo water, cyan player, magenta/orange
// threats, gold pickups — the nearest threat is always the brightest thing
// after the player.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 340,
  fireInterval: 0.16,
  bulletSpeed: 720,
  bulletRadius: 5,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.1,
  invulnerableAfterHit: 1.6,
  invulnerableAfterDash: 0.25,
};

export const LIVES_START = 3;
export const LIVES_MAX = 5;
export const BONUS_LIFE_EVERY = 10000;

/** Combo: kills within COMBO_WINDOW seconds of each other raise the multiplier. */
export const COMBO = { window: 3.0, max: 8, grazePoints: 25, grazeRadius: 46 };

export const MOTE = {
  radius: 9,
  value: 50,
  braveRadius: 130,
  braveMultiplier: 2,
  lifetime: 9,
  magnetRadius: 110,
  magnetSpeed: 260,
};

export const KELPP = { radius: 12, dropChance: 0.012 };

/** Enemy kinds. Points are multiplied by the combo multiplier at the kill. */
export const ENEMY = {
  urchin: { radius: 18, hp: 1, speed: 78, points: 100, color: '#ff5d8f' },
  jelly: { radius: 20, hp: 1, speed: 92, points: 150, color: '#c77dff' },
  eel: { radius: 15, hp: 2, speed: 225, points: 250, color: '#ff9f1c' },
  blossom: { radius: 22, hp: 1, speed: 40, points: 200, color: '#ff5964' },
  maw: { radius: 52, hp: 26, speed: 46, points: 2000, color: '#ff2e63' },
};

/** A wave is a named pattern: the name is shown on the banner, the pattern
 *  is what the player reads and learns. Count and speed grow with the wave. */
export const WAVE = {
  breather: 2.6,
  baseCount: 9,
  perWave: 3,
  speedPerWave: 0.075,
  maxSpeedScale: 2.1,
  patterns: ['RING SURGE', 'SNAKE CURRENT', 'SWARM TIDE', 'SPIRAL BLOOM', 'CROSS RIP'],
};

/** How many of each thing can exist at once; pools are allocated once, at boot. */
export const POOL = { enemies: 72, bullets: 96, motes: 64, particles: 420, texts: 32 };

export const PALETTE = {
  backdrop: '#050914',
  waterTop: '#0a1230',
  waterBottom: '#0d1f3c',
  reef: '#12294d',
  reefGlow: '#1b3a66',
  player: '#37f5e3',
  playerCore: '#eafffb',
  bullet: '#ffe66d',
  mote: '#ffd60a',
  kelp: '#80ed99',
  text: '#f4f7ff',
  muted: '#9fb4d8',
  danger: '#ff5964',
  panel: 'rgba(6, 12, 30, 0.88)',
  panelEdge: '#37f5e3',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-reef.best';
