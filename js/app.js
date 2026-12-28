// js/app.js — Orchestrator: boots data, chess, and navigation first,
// then mounts the single-scroll Director, modular scenes, WebGL2 layer, and optional audio.

import { renderStats } from "./stats.js";
import { initChess } from "./chess.js";
import { initNav } from "./nav.js";
import { initAudio } from "./audio.js";
import { initGL } from "./gl.js";
import { createDirector } from "./director.js";
import { createCoverScene } from "./scenes/cover.js";
import { createGiftScene, createCurlScene } from "./scenes/gift.js";
import { createDoorsScene, createInkScene } from "./scenes/doors.js";
import { createLedgerScene, createCreaseScene } from "./scenes/ledger.js";
import { createMapScene, createLoomScene } from "./scenes/map.js";
import { createTapestriesScene } from "./scenes/tapestries.js";
import { createColophonScene } from "./scenes/colophon.js";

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
    const director = createDirector({ nav, audio, stillMode: reduced });

    director.registerScene(createCoverScene({ reducedMotion: reduced }));
    director.registerScene(createGiftScene({ chess, gl }));
    director.registerScene(createCurlScene({ gl }));
    director.registerScene(createDoorsScene());
    director.registerScene(createInkScene({ chess, gl }));
    director.registerScene(createLedgerScene());
    director.registerScene(createCreaseScene());
    director.registerScene(createMapScene());
    director.registerScene(createLoomScene({ gl }));
    director.registerScene(createTapestriesScene());
    director.registerScene(createColophonScene());

    director.start();
  } catch (err) {
    console.warn("Storybook theatrics fallback active:", err);
  }

  // C3: land hash links precisely after director init and font loading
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
