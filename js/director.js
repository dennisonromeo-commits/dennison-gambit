// js/director.js — Single scroll listener, ResizeObserver-cached geometry,
// read-first/write-second discipline, and scene lifecycle orchestration.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createDirector({ nav, audio, stillMode = false, onFrame = null } = {}) {
  const cometRail = document.getElementById("comet-rail");
  const cometTrack = cometRail ? cometRail.querySelector(".comet-track") : null;
  const creatures = Array.from(document.querySelectorAll(".margin-creature"));

  // Margin creatures react to tap/click with a sly hop + optional sound cue
  creatures.forEach((el) => {
    el.addEventListener("click", () => {
      el.classList.remove("creature-hop");
      void el.offsetWidth;
      el.classList.add("creature-hop");
      if (audio && audio.playPageRustle) audio.playPageRustle();
    });
  });

  // Never match <body>: query only chapter sections/transitions/footer
  const chapterEls = Array.from(
    document.querySelectorAll("section[data-chapter], div[data-chapter], footer[data-chapter]")
  );

  const scenes = [];
  let isStill = !!stillMode;

  // Cached layout state (populated ONLY in measure(), NEVER during scroll)
  const metrics = {
    vw: window.innerWidth,
    vh: window.innerHeight,
    scrollHeight: document.documentElement.scrollHeight,
    maxScroll: Math.max(1, document.documentElement.scrollHeight - window.innerHeight),
    cometTrackH: window.innerHeight,
    chapters: [],      // { el, chapter, top, bottom }
    creatures: [],     // { el, top, height }
    heroBoard: null,   // { left, top, width, height } relative to viewport when #gift is pinned
    mainBoard: null,   // { left, top, width, height } document-relative
  };

  const sceneMetrics = new Map(); // scene -> { top, bottom, height, span, isPinned }
  const sceneActive = new Map();  // scene -> boolean

  function docRect(el, sy) {
    const r = el.getBoundingClientRect();
    return {
      left: r.left,
      top: r.top + sy,
      bottom: r.bottom + sy,
      width: r.width,
      height: r.height,
    };
  }

  function measure() {
    const sy = window.scrollY;
    metrics.vw = window.innerWidth;
    metrics.vh = window.innerHeight;
    metrics.scrollHeight = document.documentElement.scrollHeight;
    metrics.maxScroll = Math.max(1, metrics.scrollHeight - metrics.vh);

    if (cometTrack) {
      const tr = cometTrack.getBoundingClientRect();
      metrics.cometTrackH = Math.max(1, tr.height);
      if (cometRail) {
        cometRail.style.setProperty("--comet-track-h", metrics.cometTrackH.toFixed(1) + "px");
      }
    }

    metrics.chapters = chapterEls.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        el,
        chapter: el.dataset.chapter || "cover",
        top: r.top + sy,
        bottom: r.bottom + sy,
      };
    });

    metrics.creatures = creatures.map((el) => {
      const r = el.getBoundingClientRect();
      return { el, top: r.top + sy, height: r.height };
    });

    const heroBoardEl = document.getElementById("hero-board");
    const giftSticky = document.querySelector("#gift .gift-sticky");
    if (heroBoardEl) {
      const hr = heroBoardEl.getBoundingClientRect();
      const sr = giftSticky ? giftSticky.getBoundingClientRect() : { top: 0 };
      // Viewport-relative position while #gift .gift-sticky is pinned at top: 0
      metrics.heroBoard = {
        left: hr.left,
        top: hr.top - sr.top,
        width: hr.width,
        height: hr.height,
      };
    }

    const mainBoardEl = document.getElementById("board-el");
    if (mainBoardEl) {
      metrics.mainBoard = docRect(mainBoardEl, sy);
    }

    for (const scene of scenes) {
      if (!scene.el) continue;
      const r = scene.el.getBoundingClientRect();
      const top = r.top + sy;
      const height = r.height;
      const bottom = top + height;
      const span = Math.max(1, height - metrics.vh);
      sceneMetrics.set(scene, {
        top,
        bottom,
        height,
        span,
        isPinned: height > metrics.vh + 20,
      });
      if (typeof scene.measure === "function") {
        scene.measure({ sy, vw: metrics.vw, vh: metrics.vh });
      }
    }
  }

  let rafPending = false;
  let measurePending = false;
  let lastChapter = "";
  let lastScrollY = window.scrollY;
  let lastTime = performance.now();
  let smoothVelocity = 0;

  function tick(now) {
    rafPending = false;

    // 1. READ ONLY: scrollY + cached metrics (ZERO layout queries!)
    const sy = window.scrollY;
    const dt = Math.max(0.001, Math.min(0.1, (now - lastTime) / 1000));
    const instVel = (sy - lastScrollY) / dt;
    smoothVelocity = smoothVelocity * 0.6 + instVel * 0.4;
    lastScrollY = sy;
    lastTime = now;

    const vh = metrics.vh;
    const vw = metrics.vw;
    const globalP = clamp01(sy / metrics.maxScroll);

    // Active chapter detection from cached chapter bands
    const midDocY = sy + vh * 0.42;
    let activeCh = "cover";
    for (let i = 0; i < metrics.chapters.length; i++) {
      const band = metrics.chapters[i];
      if (band.top <= midDocY && band.bottom >= sy + vh * 0.168) {
        activeCh = band.chapter;
      }
    }

    // 2. WRITE ONLY: comet progress, nav (only on change), active scenes
    if (cometRail) {
      cometRail.style.setProperty("--comet-p", globalP.toFixed(4));
    }

    if (activeCh !== lastChapter) {
      lastChapter = activeCh;
      if (nav) nav.setActiveChapter(activeCh);
    }

    const ctx = {
      scrollY: sy,
      globalP,
      velocity: smoothVelocity,
      dt,
      now,
      vw,
      vh,
      chapter: activeCh,
      metrics,
      stillMode: isStill,
    };

    if (isStill) {
      if (onFrame) onFrame(ctx);
      return;
    }

    // Update only scenes currently in viewport (with clean enter/exit)
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      const m = sceneMetrics.get(scene);
      if (!m) continue;

      const inView = sy + vh > m.top - 24 && sy < m.bottom + 24;
      const wasActive = sceneActive.get(scene) === true;

      if (inView && !wasActive) {
        sceneActive.set(scene, true);
        if (typeof scene.enter === "function") scene.enter(ctx);
      } else if (!inView && wasActive) {
        sceneActive.set(scene, false);
        if (typeof scene.exit === "function") scene.exit(ctx);
      }

      if (inView && typeof scene.update === "function") {
        const progress = m.isPinned
          ? clamp01((sy - m.top) / m.span)
          : clamp01((sy + vh - m.top) / (m.height + vh));
        const pinInView = sy >= m.top - 4 && sy <= m.bottom - vh + 4;
        ctx.sceneRect = m;
        ctx.pinInView = pinInView;
        scene.update(progress, ctx);
      }
    }

    // Update margin creatures currently in viewport from cached positions
    for (let i = 0; i < metrics.creatures.length; i++) {
      const c = metrics.creatures[i];
      if (c.top < sy + vh && c.top + c.height > sy) {
        const p = clamp01((sy + vh - c.top) / (vh + c.height));
        const bob = Math.sin(p * Math.PI * 2 + i) * 6;
        const rot = Math.cos(p * Math.PI * 2 + i) * 4;
        c.el.style.transform = `translate3d(0, ${bob.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`;
      }
    }

    if (onFrame) onFrame(ctx);
  }

  function requestUpdate() {
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(tick);
    }
  }

  function scheduleMeasure() {
    if (!measurePending) {
      measurePending = true;
      requestAnimationFrame(() => {
        measurePending = false;
        measure();
        requestUpdate();
      });
    }
  }

  function registerScene(scene) {
    if (!scene || !scene.el) return;
    scenes.push(scene);
    sceneActive.set(scene, false);
  }

  function applyStillMode() {
    const ctx = {
      scrollY: window.scrollY,
      globalP: clamp01(window.scrollY / metrics.maxScroll),
      velocity: 0,
      dt: 0,
      now: performance.now(),
      vw: metrics.vw,
      vh: metrics.vh,
      chapter: lastChapter || "cover",
      metrics,
      stillMode: true,
    };
    for (const scene of scenes) {
      if (typeof scene.still === "function") scene.still(ctx);
    }
  }

  function setStillMode(flag) {
    isStill = !!flag;
    if (isStill) applyStillMode();
    else requestUpdate();
  }

  function start() {
    measure();
    if (isStill) {
      applyStillMode();
    }
    requestUpdate();

    // THE ONLY scroll listener on the entire page
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", scheduleMeasure, { passive: true });
    window.addEventListener("load", scheduleMeasure, { passive: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(scheduleMeasure);
    }

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(scheduleMeasure);
      ro.observe(document.documentElement);
      for (const scene of scenes) {
        if (scene.el) ro.observe(scene.el);
      }
    }
  }

  return {
    registerScene,
    start,
    refreshMetrics: scheduleMeasure,
    getMetrics: () => metrics,
    getSceneMetrics: (scene) => sceneMetrics.get(scene) || null,
    requestUpdate,
    setStillMode,
  };
}
