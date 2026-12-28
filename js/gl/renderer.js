// js/gl/renderer.js — Unified single-canvas WebGL2 renderer with cached uniforms,
// ordered passes, quality tiers, idle suspension, and context-loss recovery.

import { resolveInitialTier, createTierMonitor, TIER_CONFIG } from "./tiers.js";

export function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error("Shader compile error: " + log);
  }
  return s;
}

export function createProgram(gl, vertSrc, fragSrc, uniformNames = []) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error("Program link error: " + log);
  }
  const uniforms = {};
  for (let i = 0; i < uniformNames.length; i++) {
    const name = uniformNames[i];
    uniforms[name] = gl.getUniformLocation(prog, name);
  }
  return { prog, uniforms };
}

export function createFullscreenQuad(gl, posLoc) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { vao, vbo };
}

export function createGridMesh(gl, cols, rows, posLoc) {
  const verts = [];
  const idx = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      verts.push(c / cols, r / rows);
    }
  }
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * stride + c;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, vbo, ebo, count: idx.length };
}

const HELPERS = { compileShader, createProgram, createFullscreenQuad, createGridMesh };

export function createRenderer(canvas, { onTierChange } = {}) {
  const { tier: initialTier, locked } = resolveInitialTier();
  let tierCfg = TIER_CONFIG[initialTier];

  let gl = null;
  let contextLost = false;
  let disabled = !tierCfg.webgl;
  let canvasVisible = false;
  let restoreCount = 0;

  const passes = [];        // ordered array of { name, pass, state }
  const passMap = new Map();

  let vpWidth = window.innerWidth;
  let vpHeight = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, tierCfg.dprCap);

  const tierMonitor = createTierMonitor({
    initialTier,
    locked,
    onChange(nextCfg, reason) {
      tierCfg = nextCfg;
      disabled = !nextCfg.webgl;
      if (disabled) {
        setCanvasVisible(false);
      } else if (!gl && canvas) {
        initContext();
      } else if (gl && !contextLost) {
        resize();
      }
      if (typeof onTierChange === "function") onTierChange(nextCfg, reason);
    },
  });

  function setCanvasVisible(visible) {
    if (!canvas || visible === canvasVisible) return;
    canvasVisible = visible;
    canvas.style.opacity = visible ? "1" : "0";
  }

  function resize() {
    if (!canvas || !gl || contextLost) return;
    vpWidth = Math.max(1, window.innerWidth);
    vpHeight = Math.max(1, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, tierCfg.dprCap);
    const w = Math.max(1, Math.round(vpWidth * dpr));
    const h = Math.max(1, Math.round(vpHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  function initAllPasses() {
    if (!gl || contextLost) return;
    for (let i = 0; i < passes.length; i++) {
      const entry = passes[i];
      try {
        if (typeof entry.pass.init === "function") {
          entry.pass.init(gl, HELPERS);
        }
      } catch (err) {
        console.warn(`GL pass "${entry.name}" init failed:`, err);
      }
    }
  }

  function initContext() {
    if (!canvas || disabled) return false;
    gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      depth: true,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });
    if (!gl) {
      disabled = true;
      tierMonitor.setTier("light");
      return false;
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    resize();
    initAllPasses();
    return true;
  }

  if (canvas) {
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      contextLost = true;
      setCanvasVisible(false);
    }, false);

    canvas.addEventListener("webglcontextrestored", () => {
      contextLost = false;
      restoreCount++;
      if (!disabled && gl) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        resize();
        initAllPasses();
        requestRender();
      }
    }, false);
  }

  if (!disabled) {
    initContext();
  } else {
    setCanvasVisible(false);
  }

  window.addEventListener("resize", () => {
    resize();
    requestRender();
  }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) requestRender();
  });

  // Render loop: runs ONLY when dirty or when an active pass needs continuous time (e.g. comet fire)
  let rafId = 0;
  let dirty = false;
  let lastRenderTime = 0;

  function renderFrame(now) {
    rafId = 0;
    dirty = false;

    if (document.hidden || disabled || contextLost || !gl) {
      setCanvasVisible(false);
      return;
    }

    const dtMs = lastRenderTime > 0 ? now - lastRenderTime : 16.67;
    lastRenderTime = now;
    tierMonitor.recordFrameInterval(dtMs);

    if (disabled) {
      setCanvasVisible(false);
      return;
    }

    let anyActive = false;
    let needsContinuous = false;
    for (let i = 0; i < passes.length; i++) {
      const entry = passes[i];
      if (entry.state && entry.state.active) {
        anyActive = true;
        if (entry.pass.continuous) needsContinuous = true;
      }
    }

    if (!anyActive) {
      setCanvasVisible(false);
      lastRenderTime = 0;
      return;
    }

    resize();
    setCanvasVisible(true);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const vp = {
      width: vpWidth,
      height: vpHeight,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
      aspect: vpWidth / Math.max(1, vpHeight),
      dpr,
      time: now * 0.001,
      dt: Math.min(0.05, Math.max(0.001, dtMs * 0.001)),
      tier: tierCfg,
    };

    for (let i = 0; i < passes.length; i++) {
      const entry = passes[i];
      if (!entry.state || !entry.state.active) continue;
      entry.pass.render(gl, entry.state, vp);
    }

    if (needsContinuous) {
      rafId = requestAnimationFrame(renderFrame);
    } else {
      lastRenderTime = 0;
    }
  }

  function requestRender() {
    if (disabled || contextLost || !gl || document.hidden) return;
    dirty = true;
    if (!rafId) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  function registerPass(name, pass) {
    const entry = { name, pass, state: { active: false } };
    passes.push(entry);
    passMap.set(name, entry);
    if (gl && !contextLost && !disabled && typeof pass.init === "function") {
      try {
        pass.init(gl, HELPERS);
      } catch (err) {
        console.warn(`GL pass "${name}" init failed:`, err);
      }
    }
    return entry;
  }

  function setPassState(name, patch) {
    const entry = passMap.get(name);
    if (!entry) return false;
    Object.assign(entry.state, patch);
    if (entry.state.active && !disabled && !contextLost && gl) {
      requestRender();
      return true;
    }
    // If deactivating, still schedule one render so canvas clears/hides if no passes remain
    if (!entry.state.active && canvasVisible) {
      requestRender();
    }
    return false;
  }

  const api = {
    registerPass,
    setPassState,
    requestRender,
    isReady: () => !disabled && !contextLost && !!gl,
    isContextLost: () => contextLost,
    getRestoreCount: () => restoreCount,
    getTier: () => tierMonitor.getTier(),
    getTierConfig: () => tierMonitor.getConfig(),
    setTier: (t) => tierMonitor.setTier(t),
    getContext: () => gl,
    disable() {
      tierMonitor.setTier("light");
    },
  };

  // Expose lightweight diagnostic handle for automated tests (?tier= & context-loss recovery)
  window.__ROMEO_GL__ = api;
  return api;
}
