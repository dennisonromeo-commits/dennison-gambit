// js/app.js — Orchestrator: boots data, chess, and navigation first,
// then mounts the unified WebGL2 renderer, single-scroll Director, and modular scenes.

import { renderStats } from "./stats.js";
import { initChess } from "./chess.js";
import { initNav } from "./nav.js";
import { initAudio } from "./audio.js";
import { createRenderer } from "./gl/renderer.js";
import { createCurlPass } from "./gl/pass-curl.js";
import { createInkPass } from "./gl/pass-ink.js";
import { createWeavePass } from "./gl/pass-weave.js";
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
    let director = null;
    const gl = createRenderer(document.getElementById("gl-stage"), {
      onTierChange(cfg) {
        if (director) director.setStillMode(cfg.still);
      },
    });
    gl.registerPass("curl", createCurlPass());
    gl.registerPass("ink", createInkPass());
    gl.registerPass("weave", createWeavePass());

    const stillMode = gl.getTierConfig().still;
    director = createDirector({ nav, audio, stillMode });

    director.registerScene(createCoverScene({ reducedMotion: stillMode }));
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
