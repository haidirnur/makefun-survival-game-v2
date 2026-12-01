// LAST EMBER v2 — every sound is synthesized with Web Audio: no audio
// files, no network, nothing to load. A chop is filtered noise, a pickup is
// a blip, a wolf's howl is a sliding sine, the fire is looped brown noise,
// and the rain is a soft looped patter that follows the weather.
let ctx = null;
let muted = false;
let fireGain = null;
let fireSource = null;
let rainGain = null;
let rainSource = null;

/** Create the audio context on the first user gesture (browsers require it). */
export function ensureAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (fireGain) fireGain.gain.value = muted ? 0 : 0.05;
  if (rainGain) rainGain.gain.value = muted ? 0 : 0.03;
  return muted;
}

function tone(freq, dur, type = 'sine', volume = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, filterFreq, volume = 0.15, delay = 0) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ac.createGain();
  gain.gain.value = volume;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  chop() { noiseBurst(0.09, 900, 0.22); tone(140, 0.08, 'triangle', 0.1, 70); tone(190, 0.06, 'triangle', 0.07, 120, 0.02); },
  chip() { noiseBurst(0.06, 1600, 0.18); tone(320, 0.05, 'square', 0.05, 180); },
  pickup() { tone(660, 0.09, 'sine', 0.1, 990); },
  herb() { tone(880, 0.08, 'sine', 0.09, 1174); tone(1174, 0.12, 'sine', 0.08, 1568, 0.08); },
  eat() {
    tone(300, 0.07, 'triangle', 0.12, 220);
    tone(260, 0.07, 'triangle', 0.1, 190, 0.08);
    noiseBurst(0.05, 1400, 0.1, 0.03); // the crunch
  },
  craft() { tone(520, 0.08, 'triangle', 0.1); tone(780, 0.1, 'triangle', 0.1, null, 0.09); },
  craftAxe() {
    tone(1240, 0.07, 'square', 0.06, 900); // the metal clink
    noiseBurst(0.05, 3000, 0.1);
    tone(520, 0.1, 'triangle', 0.1, null, 0.08);
  },
  build() { noiseBurst(0.25, 500, 0.2); tone(180, 0.3, 'triangle', 0.1, 90); },
  buildShelter() {
    noiseBurst(0.2, 400, 0.22); tone(140, 0.2, 'triangle', 0.12, 70);
    noiseBurst(0.18, 400, 0.18, 0.22); tone(120, 0.22, 'triangle', 0.11, 60, 0.22);
    noiseBurst(0.15, 500, 0.15, 0.44); tone(160, 0.2, 'triangle', 0.1, 80, 0.44);
  },
  threw() { noiseBurst(0.12, 2400, 0.1); },
  stoneHit() { tone(200, 0.08, 'square', 0.09, 90); noiseBurst(0.05, 1200, 0.12); },
  bite() { tone(110, 0.18, 'sawtooth', 0.14, 60); noiseBurst(0.1, 700, 0.16); },
  yelp() { tone(320, 0.16, 'sawtooth', 0.09, 90); },
  growl() {
    tone(72, 0.7, 'sawtooth', 0.08, 58);
    tone(96, 0.6, 'sawtooth', 0.05, 84, 0.1);
  },
  howl() { tone(520, 1.4, 'sine', 0.07, 780); tone(780, 1.1, 'sine', 0.05, 520, 0.5); },
  howlOne() { tone(620, 0.9, 'sine', 0.05, 880); },
  dawn() {
    tone(392, 0.4, 'sine', 0.08); tone(523, 0.5, 'sine', 0.08, null, 0.18); tone(659, 0.6, 'sine', 0.07, null, 0.36);
    tone(784, 0.5, 'sine', 0.05, null, 0.5);
  },
  dusk() { tone(330, 0.5, 'sine', 0.07, 262); tone(262, 0.7, 'sine', 0.06, 196, 0.25); },
  sleep() {
    tone(523, 0.5, 'sine', 0.07); tone(392, 0.6, 'sine', 0.07, null, 0.4); tone(330, 0.9, 'sine', 0.06, null, 0.8);
  },
  chirp() {
    tone(2400, 0.06, 'sine', 0.04, 2900);
    tone(2600, 0.05, 'sine', 0.035, 3100, 0.12);
    tone(2300, 0.07, 'sine', 0.035, 2800, 0.26);
  },
  click() { tone(880, 0.05, 'sine', 0.07); },
  gameOver() { tone(220, 0.8, 'triangle', 0.1, 110); tone(165, 1.2, 'triangle', 0.09, 82, 0.4); },
};

/** Start or stop the fire crackle loop; call it when the nearest fire changes. */
export function setFireCrackle(on) {
  if (muted) on = false;
  const ac = ensureAudio();
  if (!ac) return;
  if (on && !fireSource) {
    const len = ac.sampleRate * 2;
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      last = (last + (Math.random() * 2 - 1) * 0.02) * 0.998;
      data[i] = last * 3;
    }
    fireSource = ac.createBufferSource();
    fireSource.buffer = buffer;
    fireSource.loop = true;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    fireGain = ac.createGain();
    fireGain.gain.value = 0.05;
    fireSource.connect(filter).connect(fireGain).connect(ac.destination);
    fireSource.start();
    // Random pops over the loop: a crackle that never quite repeats.
    const pop = () => {
      if (!fireSource) return;
      noiseBurst(0.03, 1800, 0.06);
      setTimeout(pop, 400 + Math.random() * 1400);
    };
    setTimeout(pop, 500);
  } else if (!on && fireSource) {
    try { fireSource.stop(); } catch { /* already stopped */ }
    fireSource.disconnect();
    fireSource = null;
    fireGain = null;
  }
}

/** Start or stop the rain patter loop; call it when the weather changes. */
export function setRainLoop(on, level = 1) {
  if (muted) on = false;
  const ac = ensureAudio();
  if (!ac) return;
  if (on && !rainSource) {
    const len = ac.sampleRate * 2;
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * 0.5;
    rainSource = ac.createBufferSource();
    rainSource.buffer = buffer;
    rainSource.loop = true;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 0.6;
    rainGain = ac.createGain();
    rainGain.gain.value = 0.03 * level;
    rainSource.connect(filter).connect(rainGain).connect(ac.destination);
    rainSource.start();
  } else if (!on && rainSource) {
    try { rainSource.stop(); } catch { /* already stopped */ }
    rainSource.disconnect();
    rainSource = null;
    rainGain = null;
  } else if (on && rainGain) {
    rainGain.gain.value = 0.03 * level;
  }
}
