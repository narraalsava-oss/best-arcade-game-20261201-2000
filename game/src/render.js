// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred, the
// margin filled with the backdrop colour. Every sprite is drawn from canvas
// paths — no image files — so the look is one signature palette: deep indigo
// water, a cyan lantern skiff, magenta and orange threats, gold light motes.
// The HUD is built to stay readable when the screenshot is shrunk to a
// contact sheet: SCORE big at the top centre, WAVE at the top left, lives
// as skiff icons at the top right.

import { ENEMY, FIELD, FONT, LIVES_MAX, PALETTE, PLAYER } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, line: 32 };
const LIFE_R = 11;

function hashSeed(index) {
  let a = (index * 2654435761) | 0;
  a = Math.imul(a ^ (a >>> 15), 1 | a);
  return ((a ^ (a >>> 13)) >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function font(size, weight) {
    const key = `${weight || 700} ${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 700} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Window (client) coordinates into playfield coordinates, for the mouse. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / (rect.width / FIELD.width),
      y: (clientY - rect.top) / (rect.height / FIELD.height),
    };
  }

  function drawWater(time) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.waterTop);
    gradient.addColorStop(1, PALETTE.waterBottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // God-rays: slow diagonal shafts of light from the surface.
    context.save();
    context.globalAlpha = 0.025;
    context.fillStyle = '#bfe9ff';
    for (let i = 0; i < 4; i += 1) {
      const x = ((i * 320 + time * 12) % 1500) - 120;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x + 60, 0);
      context.lineTo(x - 40, FIELD.height);
      context.lineTo(x - 100, FIELD.height);
      context.closePath();
      context.fill();
    }
    context.restore();
    // Reef silhouettes along the floor, deterministic per index.
    context.fillStyle = PALETTE.reef;
    for (let i = 0; i < 14; i += 1) {
      const x = hashSeed(i) * FIELD.width;
      const w = 60 + hashSeed(i + 40) * 130;
      const h = 26 + hashSeed(i + 80) * 66;
      context.beginPath();
      context.moveTo(x - w / 2, FIELD.height);
      context.quadraticCurveTo(x, FIELD.height - h * 1.7, x + w / 2, FIELD.height);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.reefGlow;
    for (let i = 0; i < 9; i += 1) {
      const x = hashSeed(i + 200) * FIELD.width;
      const sway = Math.sin(time * 0.8 + i) * 6;
      context.beginPath();
      context.moveTo(x, FIELD.height);
      context.quadraticCurveTo(x + sway, FIELD.height - 46, x + sway * 2, FIELD.height - 78 - hashSeed(i + 300) * 30);
      context.quadraticCurveTo(x + sway * 2 + 8, FIELD.height - 40, x + 10, FIELD.height);
      context.closePath();
      context.fill();
    }
  }

  function drawSkiff(x, y, angle, color, scale, bob) {
    context.save();
    context.translate(x, y + Math.sin(bob) * 2);
    context.rotate(angle + Math.PI / 2);
    context.scale(scale, scale);
    // Glow.
    context.globalAlpha = 0.35;
    context.fillStyle = color;
    context.beginPath();
    context.arc(0, 0, 26, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    // Hull: a little lantern boat.
    context.fillStyle = '#0e2a4a';
    context.beginPath();
    context.moveTo(0, 18);
    context.lineTo(-13, -8);
    context.lineTo(-6, -14);
    context.lineTo(6, -14);
    context.lineTo(13, -8);
    context.closePath();
    context.fill();
    context.strokeStyle = color;
    context.lineWidth = 2.5;
    context.stroke();
    // Lantern orb.
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(0, -4, 6.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = color;
    context.beginPath();
    context.arc(0, -4, 3.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawUrchin(enemy) {
    const spikes = 10;
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(enemy.t * 0.8);
    context.fillStyle = ENEMY.urchin.color;
    for (let i = 0; i < spikes; i += 1) {
      const a = (i / spikes) * Math.PI * 2;
      context.beginPath();
      context.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      context.lineTo(Math.cos(a + 0.12) * 26, Math.sin(a + 0.12) * 26);
      context.lineTo(Math.cos(a - 0.12) * 26, Math.sin(a - 0.12) * 26);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#7a1030';
    context.beginPath();
    context.arc(0, 0, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffd166';
    context.beginPath();
    context.arc(0, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawJelly(enemy) {
    const squash = 1 + enemy.pulse * 0.18;
    context.save();
    context.translate(enemy.x, enemy.y);
    context.scale(1 / squash, squash);
    context.globalAlpha = 0.9;
    context.fillStyle = ENEMY.jelly.color;
    context.beginPath();
    context.arc(0, 0, 19, Math.PI, 0);
    context.closePath();
    context.fill();
    context.globalAlpha = 0.55;
    context.strokeStyle = ENEMY.jelly.color;
    context.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      context.beginPath();
      context.moveTo(i * 7, 2);
      context.quadraticCurveTo(i * 7 + Math.sin(enemy.t * 4 + i) * 6, 16, i * 7, 26 + Math.sin(enemy.t * 3 + i * 2) * 4);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(-6, -6, 2.5, 0, Math.PI * 2);
    context.arc(6, -6, 2.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawEel(enemy) {
    context.save();
    context.translate(enemy.x, enemy.y);
    const dir = enemy.direction;
    context.scale(dir, 1);
    context.strokeStyle = ENEMY.eel.color;
    context.lineCap = 'round';
    for (let i = 0; i < 4; i += 1) {
      context.lineWidth = 13 - i * 2.4;
      context.beginPath();
      context.moveTo(-i * 12, Math.sin(enemy.t * 3 + i * 0.9) * 5);
      context.lineTo(-(i + 1) * 12, Math.sin(enemy.t * 3 + (i + 1) * 0.9) * 5);
      context.stroke();
    }
    // Head with jaw and eye.
    context.fillStyle = ENEMY.eel.color;
    context.beginPath();
    context.arc(4, 0, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#3a0d00';
    context.beginPath();
    context.moveTo(12, -2);
    context.lineTo(20, 2);
    context.lineTo(12, 5);
    context.closePath();
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(7, -4, 2.6, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawBlossom(enemy) {
    const open = 0.7 + enemy.pulse * 0.5;
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(enemy.t * 0.4);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      context.fillStyle = i % 2 === 0 ? ENEMY.blossom.color : '#ff8fa3';
      context.beginPath();
      context.ellipse(Math.cos(a) * 16 * open, Math.sin(a) * 16 * open, 12, 7, a, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#2b0005';
    context.beginPath();
    context.arc(0, 0, 10, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffe66d';
    context.beginPath();
    context.arc(0, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawMaw(enemy) {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(Math.sin(enemy.t * 0.7) * 0.12);
    context.fillStyle = ENEMY.maw.color;
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      context.beginPath();
      context.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
      context.lineTo(Math.cos(a + 0.1) * 58, Math.sin(a + 0.1) * 58);
      context.lineTo(Math.cos(a - 0.1) * 58, Math.sin(a - 0.1) * 58);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#4d0218';
    context.beginPath();
    context.arc(0, 0, 40, 0, Math.PI * 2);
    context.fill();
    // Gaping mouth.
    const gape = 10 + Math.sin(enemy.t * 2.2) * 6;
    context.fillStyle = '#12000a';
    context.beginPath();
    context.ellipse(0, 10, 26, gape, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffffff';
    for (let i = -2; i <= 2; i += 1) {
      context.beginPath();
      context.moveTo(i * 9 - 4, 10 - gape + 2);
      context.lineTo(i * 9, 10 - gape + 12);
      context.lineTo(i * 9 + 4, 10 - gape + 2);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#ffe66d';
    context.beginPath();
    context.arc(-14, -14, 4, 0, Math.PI * 2);
    context.arc(14, -14, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Health bar above the Maw.
    const width = 120;
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(enemy.x - width / 2, enemy.y - 78, width, 9);
    context.fillStyle = ENEMY.maw.color;
    context.fillRect(enemy.x - width / 2, enemy.y - 78, width * (enemy.hp / enemy.maxHp), 9);
    text('GLOOM MAW', enemy.x, enemy.y - 86, 15, '#ff8fa3', 'center', 800);
  }

  function drawEnemy(enemy) {
    if (enemy.flash > 0) {
      context.save();
      context.globalAlpha = 0.85;
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius + 4, 0, Math.PI * 2);
      context.fill();
      context.restore();
      return;
    }
    if (enemy.kind === 'urchin') drawUrchin(enemy);
    else if (enemy.kind === 'jelly') drawJelly(enemy);
    else if (enemy.kind === 'eel') drawEel(enemy);
    else if (enemy.kind === 'blossom') drawBlossom(enemy);
    else if (enemy.kind === 'maw') drawMaw(enemy);
  }

  function drawField(state, time) {
    drawWater(time);
    for (const mote of state.motes) {
      if (!mote.active) continue;
      const blink = 0.75 + 0.25 * Math.sin(time * 6 + mote.x);
      context.save();
      context.globalAlpha = blink;
      if (mote.kind === 'kelp') {
        context.fillStyle = PALETTE.kelp;
        context.beginPath();
        context.arc(mote.x, mote.y, 13, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#053b1e';
        context.font = font(20, 800);
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText('+', mote.x, mote.y + 1);
      } else {
        context.fillStyle = '#ffd60a';
        context.beginPath();
        context.arc(mote.x, mote.y, 10, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#fff3b0';
        context.beginPath();
        context.arc(mote.x, mote.y, 5, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }
    for (const enemy of state.enemies) if (enemy.active) drawEnemy(enemy);
    // Bullets: bright bolts with a short trail.
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      context.strokeStyle = PALETTE.bullet;
      context.lineWidth = 5;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(bullet.x - bullet.vx * 0.02, bullet.y - bullet.vy * 0.02);
      context.lineTo(bullet.x, bullet.y);
      context.stroke();
      context.fillStyle = '#fffbe6';
      context.beginPath();
      context.arc(bullet.x, bullet.y, 3, 0, Math.PI * 2);
      context.fill();
    }
    const player = state.player;
    if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) {
      // Dash trail.
      if (player.dashTime > 0) {
        context.save();
        context.globalAlpha = 0.4;
        context.strokeStyle = PALETTE.player;
        context.lineWidth = 8;
        context.beginPath();
        context.moveTo(player.x - player.dashX * 46, player.y - player.dashY * 46);
        context.lineTo(player.x, player.y);
        context.stroke();
        context.restore();
      }
      drawSkiff(player.x, player.y, player.aimAngle, PALETTE.player, 1.35, player.bob * 2);
    }
    // Dash cooldown ring around the skiff.
    if (player.dashCooldown > 0) {
      const fraction = 1 - player.dashCooldown / PLAYER.dashCooldown;
      context.strokeStyle = 'rgba(55,245,227,0.7)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, 26, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2);
      context.stroke();
    }
  }

  function drawHud(state, best) {
    // Top bar: WAVE left, SCORE centre, lives right — always on screen.
    context.textBaseline = 'alphabetic';
    text(`WAVE ${state.wave}`, 24, 44, 26, PALETTE.text, 'left', 800);
    const waveLabel = state.wavePhase === 'breather' ? 'NEXT WAVE SOON' : '';
    if (waveLabel) text(waveLabel, 24, 70, 14, PALETTE.muted, 'left', 700);
    const scoreText = `SCORE ${state.score.toLocaleString('en-US')}`;
    text(scoreText, FIELD.width / 2, 46, 34, '#ffffff', 'center', 800);
    if (state.combo > 1) {
      text(`COMBO x${state.combo}`, FIELD.width / 2, 74, 18, '#ffd60a', 'center', 800);
      context.fillStyle = 'rgba(255,214,10,0.35)';
      context.fillRect(FIELD.width / 2 - 60, 80, 120, 5);
      context.fillStyle = '#ffd60a';
      context.fillRect(FIELD.width / 2 - 60, 80, 120 * (state.comboTimer / 3), 5);
    }
    text(`BEST ${Math.max(best, state.score).toLocaleString('en-US')}`, FIELD.width - 24, 70, 14, PALETTE.muted, 'right', 700);
    // Lives as little skiffs, top right.
    for (let i = 0; i < LIVES_MAX; i += 1) {
      const x = FIELD.width - 24 - i * 30;
      context.save();
      context.globalAlpha = i < state.lives ? 1 : 0.22;
      context.translate(x, 34);
      context.fillStyle = PALETTE.player;
      context.beginPath();
      context.moveTo(0, 9);
      context.lineTo(-8, -6);
      context.lineTo(8, -6);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.playerCore;
      context.beginPath();
      context.arc(0, -2, 3.5, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    // Wave banner, centre screen.
    if (state.bannerTimer > 0 && state.banner) {
      const alpha = Math.min(1, state.bannerTimer / 0.6);
      context.save();
      context.globalAlpha = alpha;
      text(state.banner, FIELD.width / 2, 150, 40, '#ffffff', 'center', 800);
      context.restore();
    }
    // Wave-clear bonus callout.
    if (state.wavePhase === 'breather' && state.waveClearBonus > 0 && state.wave > 1) {
      text(`WAVE CLEAR  +${state.waveClearBonus}`, FIELD.width / 2, 190, 20, '#ffd60a', 'center', 800);
    }
  }

  function drawParticles(fx) {
    for (const spark of fx.sparks) {
      if (!spark.active) continue;
      context.save();
      context.globalAlpha = Math.max(0, spark.life / spark.max);
      context.fillStyle = spark.color;
      context.beginPath();
      context.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    for (const popup of fx.texts) {
      if (!popup.active) continue;
      context.save();
      context.globalAlpha = Math.min(1, popup.life / 0.4);
      text(popup.value, popup.x, popup.y, popup.size, popup.color, 'center', 800);
      context.restore();
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = 150 + lines.length * 36 + 74;
    const width = PANEL.width;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 74, 52, PALETTE.text, 'center', 800);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 128 + i * PANEL.line, 22, PALETTE.muted, 'center', 600);
    }
    text(prompt, FIELD.width / 2, y + height - 34, 24, '#ffd60a', 'center', 700);
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const rest = Math.floor(seconds % 60);
    return `${minutes}:${String(rest).padStart(2, '0')}`;
  }

  /** Paint one frame: the field, the HUD, the particles, then a panel for the screen. */
  function draw(state, screen, best, fx, aimPoint, muted) {
    const time = state.elapsed;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shake = fx ? fx.shakeOffset() : { x: 0, y: 0 };
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shake.x * view.scale, view.y + shake.y * view.scale);
    drawField(state, time);
    if (fx) drawParticles(fx);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Steer with WASD or arrow keys — your lantern fires on its own.',
        'Dash through danger with SHIFT or SPACE. Grab gold motes —',
        'brave harvests near the gloom pay double. Chain kills for COMBO x8.',
        'Urchins drift, Jellies sting, Eels slice, Blossoms burst.',
        'Every 5th wave the GLOOM MAW rises. 3 lives. Best score wins.',
        '',
        'An original arcade game — its own art, sounds and names.',
      ];
      drawPanel('LUMEN REEF', lines, 'Press SPACE or click to dive in', PALETTE.panelEdge);
      return;
    }
    drawHud(state, best);
    // Aim reticle at the mouse.
    if (aimPoint && screen === SCREEN_PLAY) {
      context.save();
      context.globalAlpha = 0.65;
      context.strokeStyle = PALETTE.player;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(aimPoint.x, aimPoint.y, 12, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(aimPoint.x - 18, aimPoint.y);
      context.lineTo(aimPoint.x - 6, aimPoint.y);
      context.moveTo(aimPoint.x + 6, aimPoint.y);
      context.lineTo(aimPoint.x + 18, aimPoint.y);
      context.moveTo(aimPoint.x, aimPoint.y - 18);
      context.lineTo(aimPoint.x, aimPoint.y - 6);
      context.moveTo(aimPoint.x, aimPoint.y + 6);
      context.lineTo(aimPoint.x, aimPoint.y + 18);
      context.stroke();
      context.restore();
    }
    // Red flash on a hit, and a low-lives warning.
    if (state.hitFlash > 0) {
      context.save();
      context.globalAlpha = state.hitFlash * 0.5;
      context.fillStyle = '#ff2e4d';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.restore();
    }
    if (state.lives === 1 && screen === SCREEN_PLAY) {
      context.save();
      context.globalAlpha = 0.5 + 0.3 * Math.sin(time * 6);
      text('LAST LIFE', FIELD.width / 2, FIELD.height - 24, 20, '#ff5964', 'center', 800);
      context.restore();
    }
    if (muted) text('MUTED — M FOR SOUND', FIELD.width - 24, FIELD.height - 24, 14, PALETTE.muted, 'right', 700);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The reef waits for you.'], 'Press P to keep diving', PALETTE.panelEdge);
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `FINAL SCORE  ${state.score.toLocaleString('en-US')}`,
        `BEST  ${Math.max(best, state.score).toLocaleString('en-US')}`,
        `Reached WAVE ${state.wave}`,
        `${state.kills} creatures sunk  ·  ${state.motesCollected} motes gathered  ·  ${formatTime(state.elapsed)}`,
        state.deathCause ? `You were ${state.deathCause}.` : 'The reef went dark.',
        '',
        'Dive again and beat it — the reef remembers your best.',
      ];
      drawPanel('GAME OVER', lines, 'Press SPACE or click to dive again', '#ff5964');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
