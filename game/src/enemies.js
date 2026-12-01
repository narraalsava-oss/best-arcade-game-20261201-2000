// The reef's creatures: what each kind is, how it moves, and the wave
// patterns that bring them in. Movement is pure function of time and the
// seeded random generator, so a wave always reads the same way: urchins
// drift down in a ring, jellies pulse sideways, eels sweep across in a sine,
// blossoms hang and bloom, and every fifth wave a Gloom Maw rises.
//
// Nothing here draws or touches the browser; render.js paints what this
// describes, and world.js owns the pools.

import { ENEMY, FIELD, WAVE } from './config.js';
import { pick } from './random.js';

export const KIND_URCHIN = 'urchin';
export const KIND_JELLY = 'jelly';
export const KIND_EEL = 'eel';
export const KIND_BLOSSOM = 'blossom';
export const KIND_MAW = 'maw';

/** Spawn weights per kind, by wave: eels and blossoms join from wave 2, maws only on boss waves. */
function kindFor(random, wave) {
  const roll = random();
  if (wave % 5 === 0) return KIND_URCHIN;
  if (wave >= 4 && roll < 0.12) return KIND_BLOSSOM;
  if (wave >= 2 && roll < 0.34) return KIND_EEL;
  if (roll < 0.62) return KIND_JELLY;
  return KIND_URCHIN;
}

/** One spawn position + kind, following the wave's named pattern. */
export function patternSpawn(random, wave, index, count) {
  const pattern = WAVE.patterns[(wave - 1) % WAVE.patterns.length];
  const kind = kindFor(random, wave);
  const margin = 60;
  if (pattern === 'RING SURGE') {
    const angle = (index / count) * Math.PI * 2;
    return {
      kind,
      x: FIELD.width / 2 + Math.cos(angle) * 420,
      y: 90 + Math.sin(angle) * 130,
    };
  }
  if (pattern === 'SNAKE CURRENT') {
    return {
      kind,
      x: margin + ((index * 97) % (FIELD.width - margin * 2)),
      y: -30 - index * 46,
    };
  }
  if (pattern === 'SPIRAL BLOOM') {
    const angle = index * 0.9;
    const radius = 60 + index * 26;
    return {
      kind,
      x: FIELD.width / 2 + Math.cos(angle) * radius,
      y: 110 + Math.sin(angle) * radius * 0.55,
    };
  }
  if (pattern === 'CROSS RIP') {
    const fromLeft = index % 2 === 0;
    return {
      kind,
      x: fromLeft ? -30 : FIELD.width + 30,
      y: 70 + ((index * 83) % 420),
    };
  }
  // SWARM TIDE: a loose cloud drifting in from the top.
  return {
    kind,
    x: margin + random() * (FIELD.width - margin * 2),
    y: -30 - random() * 160,
  };
}

export function patternName(wave) {
  return WAVE.patterns[(wave - 1) % WAVE.patterns.length];
}

/** How many creatures a wave holds, and how fast they are. */
export function waveSize(wave) {
  return WAVE.baseCount + WAVE.perWave * wave;
}

export function speedScale(wave) {
  return Math.min(WAVE.maxSpeedScale, 1 + WAVE.speedPerWave * (wave - 1));
}

/** The readable name the game-over screen gives for what killed the player. */
export function deathCause(kind) {
  if (kind === KIND_EEL) return 'sliced by a Razor Eel';
  if (kind === KIND_JELLY) return 'stung by a Drift Jelly';
  if (kind === KIND_BLOSSOM) return 'caught in a Mine Blossom';
  if (kind === KIND_MAW) return 'swallowed by the Gloom Maw';
  return 'spiked by a Gloom Urchin';
}

/**
 * Advance one enemy one fixed step. `t` is the enemy's own clock (seconds
 * since it spawned). Returns nothing; mutates the enemy in place.
 */
export function moveEnemy(enemy, dt, wave) {
  const def = ENEMY[enemy.kind];
  enemy.t += dt;
  const speed = def.speed * speedScale(wave);
  if (enemy.kind === KIND_URCHIN) {
    enemy.y += speed * dt;
    enemy.x += Math.sin(enemy.t * 1.4 + enemy.phase) * 26 * dt;
  } else if (enemy.kind === KIND_JELLY) {
    enemy.y += speed * 0.8 * dt;
    enemy.x += Math.sin(enemy.t * 2.2 + enemy.phase) * 74 * dt;
    enemy.pulse = 0.5 + 0.5 * Math.sin(enemy.t * 5 + enemy.phase);
  } else if (enemy.kind === KIND_EEL) {
    enemy.x += enemy.direction * speed * dt;
    enemy.y += Math.sin(enemy.t * 3.1 + enemy.phase) * 60 * dt + speed * 0.22 * dt;
    if (enemy.x < -40) enemy.direction = 1;
    if (enemy.x > FIELD.width + 40) enemy.direction = -1;
  } else if (enemy.kind === KIND_BLOSSOM) {
    enemy.y += speed * 0.55 * dt;
    enemy.x += Math.sin(enemy.t * 0.9 + enemy.phase) * 14 * dt;
    enemy.pulse = 0.5 + 0.5 * Math.sin(enemy.t * 2.4 + enemy.phase);
  } else if (enemy.kind === KIND_MAW) {
    // The Maw hovers near the top and sweeps side to side, spitting urchins.
    enemy.y = 130 + Math.sin(enemy.t * 0.7) * 46;
    enemy.x += Math.cos(enemy.t * 0.55 + enemy.phase) * 120 * dt;
    enemy.x = Math.max(90, Math.min(FIELD.width - 90, enemy.x));
  }
}

/** A fresh enemy object, filled in by the world's pool when one spawns. */
export function freshEnemy(random, kind, x, y) {
  const def = ENEMY[kind];
  return {
    active: true,
    kind,
    x,
    y,
    radius: def.radius,
    hp: def.hp,
    maxHp: def.hp,
    t: 0,
    phase: random() * Math.PI * 2,
    direction: x < FIELD.width / 2 ? 1 : -1,
    pulse: 0,
    grazed: false,
    flash: 0,
    spitTimer: 2.2,
  };
}

/** Where a slain blossom's shards fly: three urchins bursting outward. */
export function blossomShards(random, x, y) {
  const shards = [];
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2 + random() * 0.6;
    shards.push({ x: x + Math.cos(angle) * 30, y: y + Math.sin(angle) * 30 });
  }
  return shards;
}
