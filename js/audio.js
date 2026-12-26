// js/audio.js — Off by default; small bell toggles subtle Web Audio storybook cues.

export function initAudio() {
  let enabled = false;
  let ctx = null;
  const btn = document.getElementById("btn-sound");

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  }

  function playBell() {
    if (!enabled) return;
    ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.exponentialRampToValueAtTime(261.63, now + 1.1);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.25);
  }

  if (btn) {
    btn.addEventListener("click", () => {
      enabled = !enabled;
      btn.setAttribute("aria-pressed", enabled ? "true" : "false");
      btn.setAttribute("aria-label", enabled ? "Toggle sound effects (currently on)" : "Toggle sound effects (currently off)");
      btn.title = enabled ? "Sound on" : "Sound off";
      if (enabled) playBell();
    });
  }

  return {
    playMateBell: playBell,
    isEnabled: () => enabled,
  };
}
