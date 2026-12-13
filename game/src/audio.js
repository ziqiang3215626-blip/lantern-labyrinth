// Lantern Labyrinth — tiny WebAudio bleeps. Silent when muted or when the
// page has no AudioContext (headless renders). Same shape as the farm game.
export function createAudio() {
  const audio = {
    context: null,
    muted: false,
    ensure() {
      if (!audio.context && typeof AudioContext !== 'undefined') {
        try { audio.context = new AudioContext(); } catch { audio.context = null; }
      }
      return audio.context;
    },
    tone(freq, dur, type = 'sine', gain = 0.12) {
      if (audio.muted) return;
      const ctx = audio.ensure();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type; osc.frequency.value = freq;
        g.gain.setValueAtTime(gain, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + dur);
      } catch { /* sound is decoration, never fatal */ }
    },
    move() { audio.tone(320, 0.05, 'triangle', 0.04); },
    pickup() { audio.tone(660, 0.09, 'sine', 0.12); audio.tone(990, 0.12, 'sine', 0.1); },
    exit() { audio.tone(523, 0.14, 'sine', 0.12); audio.tone(784, 0.2, 'sine', 0.12); },
    level() { [523, 659, 784].forEach((f, i) => setTimeout(() => audio.tone(f, 0.16, 'sine', 0.12), i * 90)); },
    toggleMute() { audio.muted = !audio.muted; return audio.muted; },
  };
  return audio;
}
