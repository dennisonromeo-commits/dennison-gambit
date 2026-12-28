// js/app.js — Orchestrator: boots data, chess, and navigation first,
// then layers on scenes, WebGL2 transitions, margin creatures, and optional audio in isolation.

import { renderStats } from "./stats.js";
import { initChess } from "./chess.js";
import { initNav } from "./nav.js";
import { initAudio } from "./audio.js";
import { initGL } from "./gl.js";
import { initScenes } from "./scenes.js";

async function boot() {
  const res = await fetch("data/gambit.json");
  if (!res.ok) throw new Error("Failed to load data/gambit.json (" + res.status + ")");
  const DATA = await res.json();

  // Core layer: data, chess, and navigation MUST always succeed
  renderStats(DATA);
  const nav = initNav();
  const audio = initAudio();
  const chess = initChess(DATA, {
    onMate: () => audio.playMateBell(),
    onCapture: () => audio.playSteelClash(),
    onMove: (inCheck) => (inCheck ? audio.playSteelClash() : audio.playHoofbeats()),
  });

  // Theatrics layer: isolated so any WebGL/scene error never breaks chess or stats
  try {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = reduced ? null : initGL(document.getElementById("gl-stage"));
    initScenes({ chess, nav, gl, audio });
  } catch (err) {
    console.warn("Storybook theatrics fallback active:", err);
  }

  // C3: land hash links precisely after initScenes and font loading
  const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (target) {
    await document.fonts.ready;
    requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: "instant", block: "start" });
    });
  }
}

boot().catch((err) => {
  console.error("Boot error:", err);
});
