// js/gl.js — Single shared WebGL2 canvas for the real 3D page-curl mesh.
// DPR capped at 1.5 on phones, stops rendering off-screen, recovers from context loss.

const VERT_SRC = `#version 300 es
precision highp float;

in vec2 aPos; // [0..1] x [0..1], y=0 top, y=1 bottom
uniform float uProgress;
uniform float uAspect;

out vec2 vUv;
out vec3 vNormal;
out float vShade;

void main() {
  vUv = aPos;

  // Sweep a gentle diagonal curl axis from bottom-right to left edge
  float p = clamp(uProgress, 0.0, 1.0);
  float tilt = 0.14;
  float axisX = mix(1.22, -0.38, p) + (aPos.y - 0.5) * tilt;
  float radius = 0.145;

  float x = aPos.x;
  float y = aPos.y;
  float z = 0.0;
  vec3 n = vec3(0.0, 0.0, 1.0);
  float shade = 1.0;

  float dist = x - axisX;
  if (dist > 0.0 && p > 0.001) {
    float theta = dist / radius;
    float pi = 3.14159265;
    if (theta < pi) {
      x = axisX + sin(theta) * radius;
      z = (1.0 - cos(theta)) * radius;
      n = normalize(vec3(sin(theta), 0.0, cos(theta)));
      shade = 0.72 + 0.28 * cos(theta * 0.5);
    } else {
      float rem = dist - pi * radius;
      x = axisX - rem;
      z = 2.0 * radius + 0.002 * rem;
      n = vec3(0.0, 0.0, -1.0);
      shade = 0.88;
    }
  }

  vNormal = n;
  vShade = shade;

  // Simple perspective projection in clip space
  vec2 ndc = vec2(x * 2.0 - 1.0, 1.0 - y * 2.0);
  float persp = 1.0 / (1.0 + z * 0.55);
  gl_Position = vec4(ndc * persp, -z * 0.25, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
in vec3 vNormal;
in float vShade;

uniform sampler2D uFront;
uniform sampler2D uBack;
uniform float uProgress;

out vec4 outColor;

void main() {
  vec3 lightDir = normalize(vec3(-0.35, -0.45, 0.82));
  vec3 n = gl_FrontFacing ? normalize(vNormal) : normalize(-vNormal);
  float diff = max(dot(n, lightDir), 0.0);

  // Specular gold-leaf glint along the curling crest
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + viewDir);
  float spec = pow(max(dot(n, halfVec), 0.0), 28.0) * 0.32;

  vec4 tex;
  if (gl_FrontFacing) {
    tex = texture(uFront, vUv);
  } else {
    // Back of the curling sheet: warm vellum with faint mirrored ink
    vec2 mirrored = vec2(1.0 - vUv.x, vUv.y);
    tex = texture(uBack, mirrored);
  }

  vec3 col = tex.rgb * (0.48 + 0.56 * diff) * vShade;
  col += vec3(0.97, 0.87, 0.54) * spec;

  // Subtle gutter crease shadow on far left spine
  float spine = smoothstep(0.0, 0.07, vUv.x);
  col *= (0.76 + 0.24 * spine);

  // Smooth fade-out right at completion
  float alpha = 1.0 - smoothstep(0.94, 1.0, uProgress);
  outColor = vec4(col, alpha);
}
`;


const QUAD_VERT_SRC = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
}
`;

const INK_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uProgress;
uniform vec2 uOrigin;
uniform float uAspect;
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.05;
    a *= 0.5;
  }
  return v;
}

void main() {
  float p = clamp(uProgress, 0.0, 1.0);
  vec2 d = vUv - uOrigin;
  d.x *= uAspect;
  float dist = length(d);
  float n = fbm(vUv * 6.5 + vec2(p * 1.4, -p * 0.9)) * 0.24;

  // Phase 1 (0..0.55): dark iron-gall ink spreads outward from mated king square
  float floodP = clamp(p / 0.55, 0.0, 1.0);
  float radius = floodP * 1.85;
  float spreadMask = 1.0 - smoothstep(radius - 0.14, radius + 0.04, dist + n);

  // Phase 2 (0.58..1.0): ink drains into horizontal manuscript text lines revealing warm vellum
  float drainP = clamp((p - 0.58) / 0.42, 0.0, 1.0);
  float lineBand = abs(fract(vUv.y * 14.0) - 0.5);
  float drainMask = 1.0 - smoothstep(drainP * 1.15 - 0.12, drainP * 1.15 + 0.06, lineBand * 1.8 + n * 0.7);
  float alpha = spreadMask * (1.0 - drainMask * drainP);

  // Rich iron-gall midnight ink with subtle gilded wet edge
  float edge = smoothstep(radius - 0.16, radius - 0.04, dist + n) * spreadMask * (1.0 - drainP);
  vec3 inkCol = mix(vec3(0.09, 0.07, 0.12), vec3(0.85, 0.65, 0.18), edge * 0.55);
  outColor = vec4(inkCol, clamp(alpha, 0.0, 0.98));
}
`;

const LOOM_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uProgress;
out vec4 outColor;

void main() {
  float p = clamp(uProgress, 0.0, 1.0);
  // Warp threads drop down (0..0.35), then shuttle weaves row by row (0.25..0.95)
  float warpP = clamp(p / 0.35, 0.0, 1.0);
  float weaveP = clamp((p - 0.20) / 0.72, 0.0, 1.0);
  float fadeOut = 1.0 - smoothstep(0.86, 1.0, p);

  float warpLine = smoothstep(0.42, 0.49, abs(fract(vUv.x * 36.0) - 0.5));
  float warpVisible = step(vUv.y, warpP * 1.08) * warpLine;

  float row = floor(vUv.y * 28.0);
  float woven = step(vUv.y, weaveP);
  float overUnder = mod(row + floor(vUv.x * 36.0), 2.0);
  vec3 plum = vec3(0.43, 0.12, 0.29);
  vec3 madder = vec3(0.58, 0.14, 0.24);
  vec3 gold = vec3(0.88, 0.68, 0.22);

  // Shuttle glint right at the active weave row
  float shuttleY = weaveP;
  float shuttleX = mod(floor(weaveP * 28.0), 2.0) < 0.5 ? fract(weaveP * 28.0) : 1.0 - fract(weaveP * 28.0);
  float shuttleGlow = exp(-length((vUv - vec2(shuttleX, shuttleY)) * vec2(12.0, 32.0)));

  vec3 cloth = mix(plum, madder, overUnder * 0.65);
  cloth = mix(cloth, gold, warpLine * 0.25);

  vec3 col = mix(gold * 0.92, cloth, woven);
  col += gold * shuttleGlow * 0.9;
  float a = max(warpVisible * 0.78, woven * 0.96);
  a = max(a, shuttleGlow * 0.85) * fadeOut;
  outColor = vec4(col, clamp(a, 0.0, 1.0));
}
`;

function compile(gl, type, src) {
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

function buildGrid(cols, rows) {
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
  return { verts: new Float32Array(verts), idx: new Uint16Array(idx) };
}

function bakePageCanvases(img) {
  const w = 512;
  const h = 896;

  // Front canvas: lapis illuminated page with gilded border & Chapter I rubric
  const front = document.createElement("canvas");
  front.width = w;
  front.height = h;
  const fc = front.getContext("2d");
  fc.fillStyle = "#1B2F7A";
  fc.fillRect(0, 0, w, h);
  if (img && img.complete && img.naturalWidth > 0) {
    // Cover-fit image
    const ir = img.naturalWidth / img.naturalHeight;
    const cr = w / h;
    let dw = w, dh = h, dx = 0, dy = 0;
    if (ir > cr) { dw = h * ir; dx = (w - dw) / 2; }
    else { dh = w / ir; dy = (h - dh) / 2; }
    fc.drawImage(img, dx, dy, dw, dh);
  }
  // Subtle dark wash for manuscript frame
  const grad = fc.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(16,29,82,0.58)");
  grad.addColorStop(0.5, "rgba(16,29,82,0.18)");
  grad.addColorStop(1, "rgba(16,29,82,0.72)");
  fc.fillStyle = grad;
  fc.fillRect(0, 0, w, h);

  // Burnished gold-leaf manuscript frame
  fc.strokeStyle = "#D9A62E";
  fc.lineWidth = 6;
  fc.strokeRect(18, 18, w - 36, h - 36);
  fc.strokeStyle = "#F8DF8A";
  fc.lineWidth = 2;
  fc.strokeRect(26, 26, w - 52, h - 52);

  // Folio header & motif
  fc.fillStyle = "#F8DF8A";
  fc.font = "bold 20px Georgia, serif";
  fc.textAlign = "center";
  fc.fillText("CHAPTER I · THE GIFT", w / 2, 76);
  fc.font = "bold 44px Georgia, serif";
  fc.fillText("6.Nxf7!!", w / 2, h * 0.48);
  fc.font = "italic 22px Georgia, serif";
  fc.fillStyle = "#FFF6E0";
  fc.fillText("The knight lands on f7.", w / 2, h * 0.54);

  // Back canvas: warm vellum with faint mirrored ink bleed-through
  const back = document.createElement("canvas");
  back.width = w;
  back.height = h;
  const bc = back.getContext("2d");
  const vGrad = bc.createLinearGradient(0, 0, w, h);
  vGrad.addColorStop(0, "#F5E6BF");
  vGrad.addColorStop(0.5, "#EDD8A5");
  vGrad.addColorStop(1, "#E2C587");
  bc.fillStyle = vGrad;
  bc.fillRect(0, 0, w, h);

  // Faint mirrored ink impression from front
  bc.save();
  bc.globalAlpha = 0.14;
  bc.drawImage(front, 0, 0);
  bc.restore();

  // Subtle parchment ruling lines
  bc.strokeStyle = "rgba(142, 100, 20, 0.22)";
  bc.lineWidth = 1;
  for (let y = 90; y < h - 80; y += 34) {
    bc.beginPath();
    bc.moveTo(42, y);
    bc.lineTo(w - 42, y);
    bc.stroke();
  }
  bc.strokeStyle = "rgba(184, 50, 31, 0.32)";
  bc.lineWidth = 2;
  bc.strokeRect(24, 24, w - 48, h - 48);

  return { front, back };
}

export function initGL(canvas) {
  if (!canvas) return null;
  let gl = null;
  let prog = null;
  let vao = null;
  let indexCount = 0;
  let texFront = null;
  let texBack = null;
  let uProgress = null;
  let uAspect = null;
  let inkProg = null;
  let loomProg = null;
  let quadVao = null;
  let activeMode = 'none';
  let ready = false;
  let disabled = false;
  let lastP = -1;
  let sourceImg = null;

  function makeTexture(source) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    return tex;
  }

  function setup() {
    try {
      gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: false, powerPreference: "default" });
      if (!gl) return false;

      const vs = compile(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error("Program link error: " + gl.getProgramInfoLog(prog));
      }

      const grid = buildGrid(48, 32);
      indexCount = grid.idx.length;
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, grid.verts, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid.idx, gl.STATIC_DRAW);

      uProgress = gl.getUniformLocation(prog, "uProgress");
      uAspect = gl.getUniformLocation(prog, "uAspect");

      const { front, back } = bakePageCanvases(sourceImg);
      texFront = makeTexture(front);
      texBack = makeTexture(back);

      gl.useProgram(prog);
      gl.uniform1i(gl.getUniformLocation(prog, "uFront"), 0);
      gl.uniform1i(gl.getUniformLocation(prog, "uBack"), 1);

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);


      // Fullscreen quad for Ink Flood (II->III) & Loom Weave (IV->V)
      const qvs = compile(gl, gl.VERTEX_SHADER, QUAD_VERT_SRC);
      const ifs = compile(gl, gl.FRAGMENT_SHADER, INK_FRAG_SRC);
      inkProg = gl.createProgram();
      gl.attachShader(inkProg, qvs);
      gl.attachShader(inkProg, ifs);
      gl.linkProgram(inkProg);

      const lfs = compile(gl, gl.FRAGMENT_SHADER, LOOM_FRAG_SRC);
      loomProg = gl.createProgram();
      gl.attachShader(loomProg, qvs);
      gl.attachShader(loomProg, lfs);
      gl.linkProgram(loomProg);

      quadVao = gl.createVertexArray();
      gl.bindVertexArray(quadVao);
      const qbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, qbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0, 1,0, 0,1, 0,1, 1,0, 1,1]), gl.STATIC_DRAW);
      const qLoc = gl.getAttribLocation(inkProg, "aPos");
      gl.enableVertexAttribArray(qLoc);
      gl.vertexAttribPointer(qLoc, 2, gl.FLOAT, false, 0, 0);

      ready = true;
      resize();
      return true;
    } catch (err) {
      console.warn("WebGL2 page curl unavailable, using CSS fallback:", err.message);
      ready = false;
      return false;
    }
  }

  function resize() {
    if (!gl || !ready) return;
    const isPhone = window.innerWidth < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isPhone ? 1.5 : 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  function refreshTextures() {
    if (!gl || !ready) return;
    const { front, back } = bakePageCanvases(sourceImg);
    gl.bindTexture(gl.TEXTURE_2D, texFront);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, front);
    gl.bindTexture(gl.TEXTURE_2D, texBack);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, back);
    lastP = -1;
  }

  // Load lapis night image for front page texture
  sourceImg = new Image();
  sourceImg.src = "img/art/lapis-night-phone.webp";
  sourceImg.addEventListener("load", refreshTextures);

  // Context loss recovery
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ready = false;
    canvas.classList.remove("active");
    document.body.classList.remove("gl-curl-on");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    if (!disabled) setup();
  });

  window.addEventListener("resize", resize, { passive: true });
  setup();

  function renderPageCurl(progress) {
    if (disabled || !ready || !gl) {
      canvas.classList.remove("active");
      document.body.classList.remove("gl-curl-on");
      return false;
    }
    const p = Math.max(0, Math.min(1, progress));
    if (p <= 0.002 || p >= 0.998) {
      canvas.classList.remove("active");
      document.body.classList.remove("gl-curl-on");
      if (lastP !== 0 && lastP !== 1) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        lastP = p <= 0.002 ? 0 : 1;
      }
      return true;
    }
    activeMode = "curl";
    canvas.classList.add("active");
    document.body.classList.add("gl-curl-on");
    if (Math.abs(p - lastP) < 0.0005) return true;
    lastP = p;

    resize();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texFront);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texBack);
    gl.uniform1f(uProgress, p);
    gl.uniform1f(uAspect, canvas.width / Math.max(1, canvas.height));
    gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
    return true;
  }


  function clearStage() {
    if (!gl || !ready) return;
    canvas.classList.remove("active");
    document.body.classList.remove("gl-curl-on");
    if (activeMode !== "none") {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      activeMode = "none";
      lastP = -1;
    }
  }

  function renderInkFlood(progress, originX = 0.5, originY = 0.42) {
    if (disabled || !ready || !gl || !inkProg) return false;
    const p = Math.max(0, Math.min(1, progress));
    if (p <= 0.005 || p >= 0.995) {
      if (activeMode === "ink") clearStage();
      return true;
    }
    activeMode = "ink";
    canvas.classList.add("active");
    document.body.classList.remove("gl-curl-on");
    resize();
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(inkProg);
    gl.bindVertexArray(quadVao);
    gl.uniform1f(gl.getUniformLocation(inkProg, "uProgress"), p);
    gl.uniform2f(gl.getUniformLocation(inkProg, "uOrigin"), originX, originY);
    gl.uniform1f(gl.getUniformLocation(inkProg, "uAspect"), canvas.width / Math.max(1, canvas.height));
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.DEPTH_TEST);
    return true;
  }

  function renderLoomWeave(progress) {
    if (disabled || !ready || !gl || !loomProg) return false;
    const p = Math.max(0, Math.min(1, progress));
    if (p <= 0.005 || p >= 0.995) {
      if (activeMode === "loom") clearStage();
      return true;
    }
    activeMode = "loom";
    canvas.classList.add("active");
    document.body.classList.remove("gl-curl-on");
    resize();
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(loomProg);
    gl.bindVertexArray(quadVao);
    gl.uniform1f(gl.getUniformLocation(loomProg, "uProgress"), p);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.DEPTH_TEST);
    return true;
  }

  function disable() {
    disabled = true;
    canvas.classList.remove("active");
    document.body.classList.remove("gl-curl-on");
  }

  return {
    isReady: () => ready && !disabled,
    renderPageCurl,
    renderInkFlood,
    renderLoomWeave,
    clearStage,
    disable,
  };
}
