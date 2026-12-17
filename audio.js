// Calming generative pentatonic music + tactile physics SFX (no external files)
export const AudioEngine = (() => {
  let ctx = null, master = null, muted = false, started = false, loopTimer = null;
  const scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];
  let harmony = 0;

  function init() {
    if (started) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.28;
    master.connect(ctx.destination);

    // Warm breathing ambient pad
    [130.81, 196.00, 261.63].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      filter.type = 'lowpass';
      filter.frequency.value = 340 + i * 60;
      gain.gain.value = i === 0 ? 0.11 : 0.035;
      osc.connect(filter).connect(gain).connect(master);
      osc.start();
    });

    started = true;
    scheduleNote();
  }

  function tone(freq, dur = 2.6, vol = 0.12, type = 'sine') {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  function scheduleNote() {
    if (!started) return;
    const maxIdx = Math.min(scale.length - 1, 3 + harmony);
    const note = scale[Math.floor(Math.random() * (maxIdx + 1))];
    tone(note, 3.0 + Math.random() * 1.8, 0.07 + harmony * 0.01);
    if (harmony >= 2 && Math.random() < 0.4) {
      setTimeout(() => tone(note * 1.5, 2.5, 0.045), 340);
    }
    const gap = Math.max(950, 2200 - harmony * 180) + Math.random() * 850;
    loopTimer = setTimeout(scheduleNote, gap);
  }

  function playJump() { tone(330, 0.25, 0.06, 'sine'); }
  function playBump() { tone(140 + Math.random() * 30, 0.18, 0.09, 'triangle'); }
  function playPlate() {
    tone(392.00, 1.4, 0.12, 'sine');
    setTimeout(() => tone(523.25, 1.8, 0.1, 'sine'), 80);
  }
  function playChime(idx = 0) {
    const f = scale[(idx + 2) % scale.length];
    tone(f, 3.6, 0.18, 'sine');
    setTimeout(() => tone(f * 2, 2.4, 0.08, 'triangle'), 45);
  }
  function playVictory() {
    [261.63, 329.63, 392.00, 523.25, 659.25].forEach((f, i) => {
      setTimeout(() => tone(f, 4.0, 0.14, 'sine'), i * 130);
    });
  }

  function setHarmony(h) { harmony = Math.max(0, Math.min(5, h)); }
  function toggleMute() {
    muted = !muted;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.28, ctx.currentTime, 0.15);
    return muted;
  }

  return { init, setHarmony, playJump, playBump, playPlate, playChime, playVictory, toggleMute };
})();