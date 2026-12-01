// The game's rules and state, with no drawing and no browser in it: the
// lantern skiff, its bullets, the reef's creatures, the light motes, the
// waves and their patterns, the combo that pays for risk, and the lives.
// step() advances one fixed step and returns what happened as bit flags, so
// the caller can react (sounds, shake, popups) without the world knowing
// about screens or sound. Pools are allocated once, at boot.

import {
  BONUS_LIFE_EVERY, COMBO, ENEMY, FIELD, KELPP, LIVES_MAX, LIVES_START,
  MOTE, PLAYER, POOL, STEP, WAVE,
} from './config.js';
import {
  KIND_BLOSSOM, KIND_MAW, blossomShards, deathCause, freshEnemy,
  moveEnemy, patternName, patternSpawn, waveSize,
} from './enemies.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_MOTE = 16;
export const EVENT_GRAZE = 32;
export const EVENT_LIFE = 64;
export const EVENT_DASH = 128;

function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height - 120, radius: PLAYER.radius,
    dashTime: 0, dashCooldown: 0, dashX: 0, dashY: -1,
    invulnerable: 0, fireTimer: 0, aimAngle: -Math.PI / 2, bob: 0,
  };
  const bullets = [];
  for (let i = 0; i < POOL.bullets; i += 1) {
    bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  }
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) {
    enemies.push({
      active: false, kind: 'urchin', x: 0, y: 0, radius: 18, hp: 1, maxHp: 1,
      t: 0, phase: 0, direction: 1, pulse: 0, grazed: false, flash: 0, spitTimer: 2,
    });
  }
  const motes = [];
  for (let i = 0; i < POOL.motes; i += 1) {
    motes.push({ active: false, kind: 'mote', x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  }
  const state = {
    player, bullets, enemies, motes,
    score: 0, lives: LIVES_START, wave: 1, combo: 1, comboTimer: 0,
    comboKills: 0, wavePhase: 'breather', waveTimer: 1.4, spawnQueue: [],
    spawnTimer: 0, elapsed: 0, kills: 0, motesCollected: 0, grazes: 0,
    hitFlash: 0, deathCause: '', nextBonusLifeAt: BONUS_LIFE_EVERY,
    waveClearBonus: 0, banner: '', bannerTimer: 0,
  };

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height - 120;
    player.dashTime = 0;
    player.dashCooldown = 0;
    player.invulnerable = 0;
    player.fireTimer = 0;
    player.aimAngle = -Math.PI / 2;
    for (const bullet of bullets) bullet.active = false;
    for (const enemy of enemies) enemy.active = false;
    for (const mote of motes) mote.active = false;
    state.score = 0;
    state.lives = LIVES_START;
    state.wave = 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.comboKills = 0;
    state.wavePhase = 'breather';
    state.waveTimer = 1.4;
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.elapsed = 0;
    state.kills = 0;
    state.motesCollected = 0;
    state.grazes = 0;
    state.hitFlash = 0;
    state.deathCause = '';
    state.nextBonusLifeAt = BONUS_LIFE_EVERY;
    state.waveClearBonus = 0;
    state.banner = 'WAVE 1 — RING SURGE';
    state.bannerTimer = 1.4;
  }

  function freeBullet() {
    for (const bullet of bullets) if (!bullet.active) return bullet;
    return null;
  }

  function freeEnemy() {
    for (const enemy of enemies) if (!enemy.active) return enemy;
    return null;
  }

  function freeMote() {
    for (const mote of motes) if (!mote.active) return mote;
    return null;
  }

  function spawnEnemy(kind, x, y) {
    const slot = freeEnemy();
    if (!slot) return null;
    const fresh = freshEnemy(random, kind, x, y);
    Object.assign(slot, fresh);
    return slot;
  }

  function dropMote(x, y, kind) {
    const mote = freeMote();
    if (!mote) return;
    const angle = random() * Math.PI * 2;
    mote.active = true;
    mote.kind = kind;
    mote.x = x;
    mote.y = y;
    mote.vx = Math.cos(angle) * 40;
    mote.vy = Math.sin(angle) * 40 - 20;
    mote.life = MOTE.lifetime;
  }

  function startWave() {
    const count = waveSize(state.wave);
    const queue = [];
    if (state.wave % 5 === 0) {
      queue.push({ kind: KIND_MAW, x: FIELD.width / 2, y: -60 });
      for (let i = 0; i < 6; i += 1) {
        queue.push({ kind: 'urchin', x: 80 + random() * (FIELD.width - 160), y: -40 - i * 50 });
      }
    } else {
      for (let i = 0; i < count; i += 1) queue.push(patternSpawn(random, state.wave, i, count));
    }
    state.spawnQueue = queue;
    state.spawnTimer = 0;
    state.wavePhase = 'fight';
    state.banner = `WAVE ${state.wave} — ${patternName(state.wave)}`;
    if (state.wave % 5 === 0) state.banner = `WAVE ${state.wave} — THE GLOOM MAW`;
    state.bannerTimer = 2.2;
  }

  function killEnemy(enemy, events) {
    enemy.active = false;
    state.kills += 1;
    state.comboKills += 1;
    state.combo = Math.min(COMBO.max, 1 + Math.floor(state.comboKills / 4));
    state.comboTimer = COMBO.window;
    const gained = ENEMY[enemy.kind].points * state.combo;
    state.score += gained;
    state.lastKill = { x: enemy.x, y: enemy.y, points: gained, kind: enemy.kind };
    if (enemy.kind === KIND_MAW) {
      for (let i = 0; i < 6; i += 1) dropMote(enemy.x, enemy.y, 'mote');
      dropMote(enemy.x, enemy.y, 'kelp');
      for (let i = 0; i < 4; i += 1) {
        spawnEnemy('urchin', enemy.x + (random() - 0.5) * 120, enemy.y + (random() - 0.5) * 60);
      }
    } else if (enemy.kind === KIND_BLOSSOM) {
      for (const shard of blossomShards(random, enemy.x, enemy.y)) {
        spawnEnemy('urchin', shard.x, shard.y);
      }
      dropMote(enemy.x, enemy.y, 'mote');
    } else {
      dropMote(enemy.x, enemy.y, 'mote');
      if (random() < KELPP.dropChance) dropMote(enemy.x, enemy.y, 'kelp');
    }
    if (state.score >= state.nextBonusLifeAt) {
      state.nextBonusLifeAt += BONUS_LIFE_EVERY;
      if (state.lives < LIVES_MAX) {
        state.lives += 1;
        events |= EVENT_LIFE;
      }
    }
    return events | EVENT_KILL;
  }

  function damageEnemy(enemy, amount, events) {
    enemy.hp -= amount;
    enemy.flash = 0.12;
    if (enemy.hp <= 0) return killEnemy(enemy, events);
    return events;
  }

  /**
   * One fixed step. `steering` is {x, y} in -1..1; `aim` is the playfield
   * point the cannon points at (or null to auto-aim at the nearest enemy);
   * `dash` asks for a dash this step. With `harmless` set (the title
   * screen's backdrop) creatures drift but nothing scores and nothing dies.
   */
  function step(dt, steering, aim, dash, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt);
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 1;
        state.comboKills = 0;
      }
    }
    player.bob += dt;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);

    // --- waves ---
    if (!harmless) {
      if (state.wavePhase === 'breather') {
        state.waveTimer -= dt;
        if (state.waveTimer <= 0) startWave();
      } else if (state.spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          const next = state.spawnQueue.shift();
          spawnEnemy(next.kind, next.x, next.y);
          state.spawnTimer += 0.06;
        }
      } else {
        let alive = false;
        for (const enemy of enemies) if (enemy.active) { alive = true; break; }
        if (!alive) {
          state.waveClearBonus = 100 * state.wave;
          state.score += state.waveClearBonus;
          state.wave += 1;
          state.wavePhase = 'breather';
          state.waveTimer = WAVE.breather;
          state.banner = `WAVE ${state.wave} — ${patternName(state.wave)}`;
          state.bannerTimer = WAVE.breather;
          events |= EVENT_WAVE;
        }
      }
    }

    // --- player movement + dash ---
    if (dash && player.dashCooldown <= 0 && player.dashTime <= 0) {
      const dx = steering.x !== 0 || steering.y !== 0 ? steering.x : Math.cos(player.aimAngle);
      const dy = steering.x !== 0 || steering.y !== 0 ? steering.y : Math.sin(player.aimAngle);
      const length = Math.sqrt(dx * dx + dy * dy) || 1;
      player.dashX = dx / length;
      player.dashY = dy / length;
      player.dashTime = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      player.invulnerable = Math.max(player.invulnerable, PLAYER.invulnerableAfterDash);
      events |= EVENT_DASH;
    }
    if (player.dashTime > 0) {
      player.dashTime -= dt;
      player.x += player.dashX * PLAYER.dashSpeed * dt;
      player.y += player.dashY * PLAYER.dashSpeed * dt;
    } else {
      player.x += steering.x * PLAYER.speed * dt;
      player.y += steering.y * PLAYER.speed * dt;
    }
    player.x = Math.max(24, Math.min(FIELD.width - 24, player.x));
    player.y = Math.max(84, Math.min(FIELD.height - 24, player.y));

    // --- aim + auto-fire ---
    let target = aim;
    if (!target) {
      let nearest = null;
      let nearestDist = Infinity;
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const d = distance(player.x, player.y, enemy.x, enemy.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = enemy;
        }
      }
      target = nearest ? { x: nearest.x, y: nearest.y } : { x: player.x, y: player.y - 200 };
    }
    player.aimAngle = Math.atan2(target.y - player.y, target.x - player.x);
    if (!harmless) {
      player.fireTimer -= dt;
      if (player.fireTimer <= 0) {
        const bullet = freeBullet();
        if (bullet) {
          bullet.active = true;
          bullet.x = player.x + Math.cos(player.aimAngle) * 22;
          bullet.y = player.y + Math.sin(player.aimAngle) * 22;
          bullet.vx = Math.cos(player.aimAngle) * PLAYER.bulletSpeed;
          bullet.vy = Math.sin(player.aimAngle) * PLAYER.bulletSpeed;
          bullet.life = 1.1;
        }
        player.fireTimer += PLAYER.fireInterval;
      }
    }

    // --- bullets ---
    for (const bullet of bullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
        bullet.active = false;
        continue;
      }
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        if (distance(bullet.x, bullet.y, enemy.x, enemy.y) < enemy.radius + PLAYER.bulletRadius) {
          bullet.active = false;
          events = damageEnemy(enemy, 1, events);
          break;
        }
      }
    }

    // --- enemies: move, spit, graze, collide ---
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      if (enemy.flash > 0) enemy.flash = Math.max(0, enemy.flash - dt);
      moveEnemy(enemy, dt, state.wave);
      if (enemy.kind === KIND_MAW) {
        enemy.spitTimer -= dt;
        if (enemy.spitTimer <= 0) {
          enemy.spitTimer = 2.6;
          spawnEnemy('urchin', enemy.x, enemy.y + 40);
        }
      }
      if (enemy.y > FIELD.height + 70 || enemy.y < -260) {
        // Anything that drifts off the field leaves: a wave must always be
        // able to clear, never stall on a creature nobody can reach.
        if (enemy.kind !== KIND_MAW) enemy.active = false;
        continue;
      }
      const d = distance(player.x, player.y, enemy.x, enemy.y);
      if (!harmless && d < enemy.radius + player.radius) {
        if (player.dashTime > 0) {
          // Dashing through a creature hurts it instead of the player.
          events = damageEnemy(enemy, 1, events);
        } else if (player.invulnerable <= 0) {
          enemy.active = false;
          state.lives -= 1;
          state.hitFlash = 0.5;
          state.combo = 1;
          state.comboKills = 0;
          state.comboTimer = 0;
          state.deathCause = deathCause(enemy.kind);
          events |= EVENT_HIT;
          player.invulnerable = PLAYER.invulnerableAfterHit;
          if (state.lives <= 0) {
            events |= EVENT_OVER;
            return events;
          }
        }
      } else if (!harmless && !enemy.grazed && d < enemy.radius + COMBO.grazeRadius && d > enemy.radius + player.radius) {
        enemy.grazed = true;
        state.grazes += 1;
        state.score += COMBO.grazePoints;
        state.comboTimer = Math.max(state.comboTimer, 1.2);
        state.lastGraze = { x: player.x, y: player.y - 30 };
        events |= EVENT_GRAZE;
      }
    }

    // --- motes: drift, magnet, collect ---
    for (const mote of motes) {
      if (!mote.active) continue;
      mote.life -= dt;
      if (mote.life <= 0) {
        mote.active = false;
        continue;
      }
      const d = distance(player.x, player.y, mote.x, mote.y);
      if (d < MOTE.magnetRadius) {
        const pull = MOTE.magnetSpeed * dt / Math.max(1, d);
        mote.x += (player.x - mote.x) * pull * 0.12;
        mote.y += (player.y - mote.y) * pull * 0.12;
      } else {
        mote.x += mote.vx * dt;
        mote.y += mote.vy * dt;
        mote.vx *= 1 - 0.4 * dt;
        mote.vy *= 1 - 0.4 * dt;
      }
      if (d < 30) {
        mote.active = false;
        state.motesCollected += 1;
        if (mote.kind === 'kelp') {
          if (state.lives < LIVES_MAX) state.lives += 1;
          state.lastMote = { x: mote.x, y: mote.y, value: 0, kind: 'kelp' };
          events |= EVENT_LIFE;
        } else {
          let nearThreat = false;
          for (const enemy of enemies) {
            if (enemy.active && distance(mote.x, mote.y, enemy.x, enemy.y) < MOTE.braveRadius) {
              nearThreat = true;
              break;
            }
          }
          const value = MOTE.value * state.combo * (nearThreat ? MOTE.braveMultiplier : 1);
          state.score += value;
          state.lastMote = { x: mote.x, y: mote.y, value, kind: nearThreat ? 'brave' : 'mote' };
          events |= EVENT_MOTE;
        }
      }
    }

    return events;
  }

  reset();
  return { state, reset, step };
}
