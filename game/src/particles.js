// Juice: particles, floating score popups, and the screen shake. Everything
// here is visual feedback only — no rules, no scoring. Pools are allocated
// once at boot and reused, so a busy frame allocates nothing.

import { FIELD } from './config.js';

export function createParticles(random) {
  const sparks = [];
  const texts = [];
  for (let i = 0; i < 420; i += 1) {
    sparks.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: '#ffffff' });
  }
  for (let i = 0; i < 32; i += 1) {
    texts.push({ active: false, x: 0, y: 0, life: 0, value: '', color: '#ffffff', size: 20 });
  }
  let shakeTime = 0;
  let shakePower = 0;

  function freeSpark() {
    for (let i = 0; i < sparks.length; i += 1) if (!sparks[i].active) return sparks[i];
    return null;
  }

  function freeText() {
    for (let i = 0; i < texts.length; i += 1) if (!texts[i].active) return texts[i];
    return null;
  }

  return {
    sparks,
    texts,
    /** A burst of sparks at a point, in the given colour. */
    burst(x, y, color, count, speed) {
      for (let i = 0; i < count; i += 1) {
        const spark = freeSpark();
        if (!spark) return;
        const angle = random() * Math.PI * 2;
        const power = speed * (0.3 + random() * 0.7);
        spark.active = true;
        spark.x = x;
        spark.y = y;
        spark.vx = Math.cos(angle) * power;
        spark.vy = Math.sin(angle) * power;
        spark.max = 0.35 + random() * 0.4;
        spark.life = spark.max;
        spark.size = 2 + random() * 3.5;
        spark.color = color;
      }
    },
    /** A ring of bubbles rising — the reef's ambient life, spawned by the world. */
    bubble(x, y) {
      const spark = freeSpark();
      if (!spark) return;
      spark.active = true;
      spark.x = x;
      spark.y = y;
      spark.vx = (random() - 0.5) * 14;
      spark.vy = -26 - random() * 30;
      spark.max = 1.6 + random();
      spark.life = spark.max;
      spark.size = 2 + random() * 3;
      spark.color = '#7dd8ff';
    },
    /** Floating score text that rises and fades. */
    popup(x, y, value, color, size) {
      const text = freeText();
      if (!text) return;
      text.active = true;
      text.x = x;
      text.y = y;
      text.life = 0.9;
      text.value = value;
      text.color = color;
      text.size = size || 20;
    },
    /** A shake that decays; power 1 is a hard hit, 0.3 a kill. */
    shake(power) {
      shakeTime = 0.28;
      shakePower = Math.max(shakePower, power);
    },
    /** Current shake offset, in playfield pixels. */
    shakeOffset() {
      if (shakeTime <= 0) return { x: 0, y: 0 };
      const amount = shakePower * 9 * (shakeTime / 0.28);
      return { x: (random() - 0.5) * amount * 2, y: (random() - 0.5) * amount * 2 };
    },
    step(dt) {
      if (shakeTime > 0) shakeTime -= dt;
      for (let i = 0; i < sparks.length; i += 1) {
        const spark = sparks[i];
        if (!spark.active) continue;
        spark.life -= dt;
        if (spark.life <= 0) {
          spark.active = false;
          continue;
        }
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        spark.vx *= 1 - 1.6 * dt;
        spark.vy *= 1 - 1.6 * dt;
        if (spark.y < 0 || spark.y > FIELD.height || spark.x < 0 || spark.x > FIELD.width) spark.active = false;
      }
      for (let i = 0; i < texts.length; i += 1) {
        const text = texts[i];
        if (!text.active) continue;
        text.life -= dt;
        text.y -= 42 * dt;
        if (text.life <= 0) text.active = false;
      }
    },
    reset() {
      for (const spark of sparks) spark.active = false;
      for (const text of texts) text.active = false;
      shakeTime = 0;
      shakePower = 0;
    },
  };
}
