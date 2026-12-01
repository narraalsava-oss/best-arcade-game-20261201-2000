// All sound is synthesised in the browser with the Web Audio API — no audio
// files, no network. Short oscillator blips for shots and kills, filtered
// noise for hits, and a quiet two-bar arpeggio loop that plays under the
// game. Audio starts only after the first key or click (browsers require a
// gesture); until then every call is a safe no-op.

const NOTES = [220.0, 261.63, 329.63, 392.0, 440.0, 523.25, 659.25, 783.99];

export function createAudio() {
  let context = null;
  let master = null;
  let musicTimer = 0;
  let musicStep = 0;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(frequency, duration, type, volume, slideTo) {
    if (!context || muted) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function noise(duration, volume, lowpass) {
    if (!context || muted) return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  /** The music loop: one soft arpeggio note every 0.22 s, called from the game loop. */
  function music(dt, playing) {
    if (!context || muted || !playing) return;
    musicTimer -= dt;
    if (musicTimer > 0) return;
    musicTimer += 0.22;
    const pattern = [0, 2, 4, 7, 4, 2, 5, 7, 0, 2, 4, 7, 9, 7, 5, 4];
    const note = NOTES[pattern[musicStep % pattern.length] % NOTES.length];
    tone(note, 0.2, 'sine', 0.045);
    if (musicStep % 8 === 0) tone(note / 2, 0.4, 'triangle', 0.05);
    musicStep += 1;
  }

  return {
    /** Call on the first user gesture; unlocks the context. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      tone(880, 0.07, 'square', 0.05, 440);
    },
    kill() {
      tone(523.25, 0.12, 'triangle', 0.12, 1046.5);
    },
    mote() {
      tone(1318.5, 0.09, 'sine', 0.09, 1760);
    },
    graze() {
      tone(1567.98, 0.05, 'sine', 0.05);
    },
    dash() {
      noise(0.16, 0.1, 2400);
    },
    hit() {
      noise(0.28, 0.22, 900);
      tone(110, 0.25, 'sawtooth', 0.16, 55);
    },
    waveHorn() {
      tone(261.63, 0.35, 'triangle', 0.12, 392.0);
      tone(392.0, 0.35, 'triangle', 0.08, 523.25);
    },
    gameOver() {
      tone(392.0, 0.5, 'triangle', 0.14, 196.0);
      tone(196.0, 0.8, 'triangle', 0.12, 98.0);
    },
    music,
  };
}
