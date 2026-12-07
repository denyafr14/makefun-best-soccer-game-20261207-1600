// Every sound in the game, synthesised with WebAudio at run time: no audio
// files, nothing fetched. The context is created on the first gesture, so a
// browser's autoplay rules never block it.

/** Build the sound board. Call `unlock()` from a user gesture first. */
export function createSoundBoard() {
  let context = null;
  let master = null;
  let noiseBuffer = null;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (AudioContext === undefined) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      const length = Math.floor(context.sampleRate * 1.5);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      return false;
    }
  }

  /** Create the context (and resume it) from a click or key press. */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(frequency, duration, type, volume, slideTo) {
    if (!ensure() || context.state !== 'running') return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo !== undefined) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function noise(duration, volume, filterFrequency, filterType) {
    if (!ensure() || context.state !== 'running') return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = filterType ?? 'bandpass';
    filter.frequency.value = filterFrequency;
    filter.Q.value = 0.8;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  return {
    unlock,
    /** A boot striking the ball: a low thump. */
    kick(power) {
      tone(150 + power * 60, 0.09, 'sine', 0.5, 55);
      noise(0.06, 0.25, 900, 'lowpass');
    },
    /** The ball bouncing off a boot or the ground. */
    bounce() {
      tone(220, 0.05, 'sine', 0.18, 120);
    },
    /** A short referee's whistle; `blasts` blows it that many times. */
    whistle(blasts) {
      for (let i = 0; i < blasts; i += 1) {
        window.setTimeout(() => tone(2350, 0.28, 'square', 0.12), i * 340);
        window.setTimeout(() => tone(2380, 0.28, 'square', 0.08), i * 340);
      }
    },
    /** The crowd roaring for a goal: noise that swells, then a rising chant. */
    cheer() {
      noise(1.6, 0.55, 1100);
      window.setTimeout(() => noise(1.1, 0.35, 1600), 250);
      tone(392, 0.5, 'triangle', 0.1, 523);
      tone(523, 0.5, 'triangle', 0.08, 659);
    },
    /** A soft click for menus and buttons. */
    click() {
      tone(660, 0.05, 'sine', 0.15, 520);
    },
  };
}
