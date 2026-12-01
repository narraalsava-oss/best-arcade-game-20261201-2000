// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and game over.
//
// ?seed=N fixes the reef's pattern. ?shot=title|cover|late|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_DASH, EVENT_GRAZE, EVENT_HIT, EVENT_KILL, EVENT_LIFE, EVENT_MOTE, EVENT_OVER, EVENT_WAVE } from './world.js';
import { ACTION_CONFIRM, ACTION_DASH, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createParticles } from './particles.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const fx = createParticles(createRandom(seed + 1));

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, fx, null, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toField(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let bubbleTimer = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    fx.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Diving in. Three lives. Steer with WASD or arrow keys.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    const state = world.state;
    if (events & EVENT_KILL && state.lastKill) {
      const kill = state.lastKill;
      fx.burst(kill.x, kill.y, '#ffd60a', kill.kind === 'maw' ? 42 : 14, 260);
      fx.popup(kill.x, kill.y - 10, `+${kill.points.toLocaleString('en-US')}`, '#ffd60a', 22);
      fx.shake(kill.kind === 'maw' ? 1 : 0.25);
      audio.kill();
    }
    if (events & EVENT_MOTE && state.lastMote) {
      const mote = state.lastMote;
      if (mote.kind === 'brave') fx.popup(mote.x, mote.y - 12, `BRAVE +${mote.value}`, '#80ed99', 20);
      else fx.popup(mote.x, mote.y - 12, `+${mote.value}`, '#ffd60a', 18);
      audio.mote();
    }
    if (events & EVENT_GRAZE && state.lastGraze) {
      fx.popup(state.lastGraze.x, state.lastGraze.y, 'GRAZE +25', '#7dd8ff', 18);
      audio.graze();
    }
    if (events & EVENT_HIT) {
      fx.burst(state.player.x, state.player.y, '#ff5964', 30, 320);
      fx.shake(1);
      audio.hit();
      announce(state.lives === 1 ? 'Hit. Last life.' : `Hit. ${state.lives} lives left.`);
    }
    if (events & EVENT_LIFE) {
      fx.popup(state.player.x, state.player.y - 40, '+1 LIFE', '#80ed99', 24);
    }
    if (events & EVENT_WAVE) {
      audio.waveHorn();
      if (state.waveClearBonus > 0) fx.popup(640, 220, `WAVE CLEAR +${state.waveClearBonus}`, '#ffd60a', 26);
    }
    if (events & EVENT_DASH) audio.dash();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    return Boolean(actions & ACTION_DASH);
  }

  function step(dashPressed) {
    if (screen === SCREEN_TITLE) {
      // The title screen's reef lives: creatures drift behind the panel.
      world.step(STEP, { x: 0, y: 0 }, null, false, true);
      return;
    }
    const steering = input.steering();
    const aim = input.aim();
    const events = world.step(STEP, steering, aim.seen ? { x: aim.x, y: aim.y } : null, dashPressed, false);
    handleEvents(events);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const dashPressed = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(dashPressed);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // Ambient bubbles rise through the reef whether playing or not.
    bubbleTimer -= 1 / 60;
    if (bubbleTimer <= 0) {
      bubbleTimer = 0.4 + Math.random() * 0.8;
      fx.bubble(40 + Math.random() * 1200, 700);
    }
    fx.step(1 / 60);
    audio.music(1 / 60, screen === SCREEN_PLAY);
    const aim = input.aim();
    renderer.draw(world.state, screen, best, fx, screen === SCREEN_PLAY && aim.seen ? { x: aim.x, y: aim.y } : null, audio.isMuted());
  }

  // Leaving the tab pauses a running game rather than letting the reef feed unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lumen Reef. Press Space or click to dive in.');
  window.__lumenState = () => ({
    score: world.state.score,
    lives: world.state.lives,
    wave: world.state.wave,
    combo: world.state.combo,
    kills: world.state.kills,
    screen,
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
