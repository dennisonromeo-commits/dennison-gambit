// js/audio.js — Off by default; corner bell toggles synthesized Web Audio storybook foley.
// Zero external audio files: page rustle, quill scratch, hoofbeats, steel clash, cathedral bell.

export function initAudio() {
  let enabled = false;
  let ctx = null;
  let noiseBuf = null;
  const btn = document.getElementById("btn-sound");

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    if (ctx && !noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.4);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
  }

  function playPageRustle() {
    if (!enabled) return;
    ensureCtx();
    if (!ctx || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(1400, now);
    filt.frequency.exponentialRampToValueAtTime(620, now + 0.22);
    filt.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    src.connect(filt).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.28);
  }

  function playQuill() {
    if (!enabled) return;
    ensureCtx();
    if (!ctx || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = "highpass";
    filt.frequency.setValueAtTime(2800, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.02, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    src.connect(filt).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.09);
  }

  function playHoofbeats() {
    if (!enabled) return;
    ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.075].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(i === 0 ? 155 : 122, now + offset);
      osc.frequency.exponentialRampToValueAtTime(58, now + offset + 0.055);
      gain.gain.setValueAtTime(0.055, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.065);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });
  }

  function playSteelClash() {
    if (!enabled) return;
    ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1318, 1975, 2793].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? "sawtooth" : "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.86, now + 0.24);
      gain.gain.setValueAtTime(0.024 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    });
  }

  function playMateBell() {
    if (!enabled) return;
    ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Cathedral bell partials
    [220, 440, 523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.055 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (1.5 - i * 0.2));
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.6);
    });
  }

  if (btn) {
    btn.addEventListener("click", () => {
      enabled = !enabled;
      btn.setAttribute("aria-pressed", enabled ? "true" : "false");
      btn.setAttribute("aria-label", enabled ? "Toggle sound effects (currently on)" : "Toggle sound effects (currently off)");
      btn.title = enabled ? "Sound on" : "Sound off";
      if (enabled) playMateBell();
    });
  }

  return {
    playPageRustle,
    playQuill,
    playHoofbeats,
    playSteelClash,
    playMateBell,
    isEnabled: () => enabled,
  };
}
