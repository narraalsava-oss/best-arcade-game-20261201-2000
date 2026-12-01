// The screenshot scenes behind ?shot=cover|title|late|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (flee the nearest threat, dash when cornered, chase
// the nearest mote when it is safe), so the frame is what a real game looks
// like and the same seed always gives the same frame.
//
//   ?shot=title&seed=7   title screen over a living reef
//   ?shot=cover&seed=7   busy mid-game, wave 3, combo running
//   ?shot=late&seed=11   late game, wave 6, screen full of creatures
//   ?shot=end&seed=7     game over, final score shown

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 6;
const SAMPLE = 1 / 30;

/** Seconds until the skiff, moving in `direction`, is hit; Infinity if never. */
function timeToHit(state, dx, dy, horizon) {
  const player = state.player;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - 24, Math.max(24, player.x + dx * 340 * t));
    const y = Math.max(84, Math.min(FIELD.height - 24, player.y + dy * 340 * t));
    for (let i = 0; i < state.enemies.length; i += 1) {
      const enemy = state.enemies[i];
      if (!enemy.active) continue;
      if (Math.abs(enemy.x - x) < enemy.radius + 18 && Math.abs(enemy.y - y) < enemy.radius + 18) return t;
    }
  }
  return Infinity;
}

const DIRECTIONS = [
  { x: 0, y: 0 }, { x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 },
  { x: -0.707, y: -0.707 }, { x: 0.707, y: -0.707 }, { x: -0.707, y: 0.707 }, { x: 0.707, y: 0.707 },
];

/**
 * Steer the skiff: prefer the direction that stays safe longest and drifts
 * toward the nearest mote; dash when every direction is dangerous at once.
 * Returns { steering, dash }.
 */
export function autopilot(state, horizon) {
  const player = state.player;
  let best = DIRECTIONS[0];
  let bestTime = -1;
  let bestMote = Infinity;
  for (const direction of DIRECTIONS) {
    const time = timeToHit(state, direction.x, direction.y, horizon);
    let moteDist = Infinity;
    for (const mote of state.motes) {
      if (!mote.active || mote.kind !== 'mote') continue;
      const nx = player.x + direction.x * 120;
      const ny = player.y + direction.y * 120;
      const d = Math.hypot(mote.x - nx, mote.y - ny);
      if (d < moteDist) moteDist = d;
    }
    const score = time === Infinity ? 10 + (moteDist === Infinity ? 0 : 1 / (1 + moteDist / 400)) : time;
    if (score > bestTime || (score === bestTime && moteDist < bestMote)) {
      bestTime = score;
      bestMote = moteDist;
      best = direction;
    }
  }
  // Dash away from the nearest threat when it is about to touch the skiff.
  let nearest = Infinity;
  let threat = null;
  for (const enemy of state.enemies) {
    if (!enemy.active) continue;
    const d = Math.hypot(enemy.x - player.x, enemy.y - player.y) - enemy.radius;
    if (d < nearest) {
      nearest = d;
      threat = enemy;
    }
  }
  const dash = threat !== null && nearest < 70 && player.dashCooldown <= 0;
  const steering = dash && threat
    ? { x: (player.x - threat.x) / Math.max(1, nearest + 1), y: (player.y - threat.y) / Math.max(1, nearest + 1) }
    : best;
  const length = Math.hypot(steering.x, steering.y) || 1;
  return { steering: { x: steering.x / length, y: steering.y / length }, dash };
}

/** Play the world forward with the autopilot for `seconds`, or until game over. */
function playForward(world, seconds, horizon) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const pilot = autopilot(world.state, horizon);
    // Auto-aim: pass null so the world aims at the nearest creature.
    if (world.step(STEP, pilot.steering, null, pilot.dash, false) & EVENT_OVER) break;
  }
}

/** How many creatures are alive right now. */
function aliveCount(state) {
  let count = 0;
  for (const enemy of state.enemies) if (enemy.active) count += 1;
  return count;
}

/**
 * Play until the target wave is mid-fight with the field busy (at least 8
 * creatures alive), then let it run a little longer so bullets and motes
 * fill the frame. Falls back to a time cap so the scene always terminates.
 */
function playToBusyWave(world, targetWave, maxSeconds, horizon) {
  const maxSteps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    const pilot = autopilot(world.state, horizon);
    if (world.step(STEP, pilot.steering, null, pilot.dash, false) & EVENT_OVER) break;
    const state = world.state;
    if (state.wave === targetWave && state.wavePhase === 'fight' && state.spawnQueue.length === 0 && aliveCount(state) >= 8) {
      // A longer beat: the wave drifts down from the top into the middle of
      // the field, bullets in flight, motes on the water.
      for (let j = 0; j < 240; j += 1) {
        const follow = autopilot(world.state, horizon);
        world.step(STEP, follow.steering, null, follow.dash, false);
      }
      return;
    }
  }
}

/**
 * Play until the skiff really dies: a careful pilot to the target wave, then
 * a doomed one that stands still and never dashes, so the final hit is a
 * real collision with a real cause of death.
 */
function playToRealDeath(world, targetWave, maxSeconds) {
  const maxSteps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    const state = world.state;
    if (state.wave >= targetWave && state.wavePhase === 'fight') break;
    const pilot = autopilot(state, 0.8);
    if (world.step(STEP, pilot.steering, null, pilot.dash, false) & EVENT_OVER) return;
  }
  for (let i = 0; i < maxSteps; i += 1) {
    // Steer straight at the nearest creature: the skiff meets its end by a
    // real collision, with a real cause of death on the game-over screen.
    let nearest = null;
    let nearestDist = Infinity;
    for (const enemy of world.state.enemies) {
      if (!enemy.active) continue;
      const d = Math.hypot(enemy.x - world.state.player.x, enemy.y - world.state.player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = enemy;
      }
    }
    const steering = nearest
      ? { x: (nearest.x - world.state.player.x) / Math.max(1, nearestDist), y: (nearest.y - world.state.player.y) / Math.max(1, nearestDist) }
      : { x: 0, y: 0 };
    if (world.step(STEP, steering, null, false, false) & EVENT_OVER) return;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'title') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) {
      world.step(STEP, { x: 0, y: 0 }, null, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'late') {
    playToBusyWave(world, 6, 240, 0.8);
    return { screen: world.state.lives === 0 ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    playToRealDeath(world, 3, 300);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // cover: a careful pilot mid-game, wave 3, combo running, screen busy.
  playToBusyWave(world, 3, 180, 0.8);
  return { screen: world.state.lives === 0 ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
