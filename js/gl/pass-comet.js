// js/gl/pass-comet.js — Living WebGL2 Fire Comet Engine
// White-hot core, turbulent flickering plasma ribbon tail, drifting cooling embers,
// dynamic f7 strike shockwave & burst, and smooth per-chapter material morphing.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / Math.max(1e-5, e1 - e0));
  return t * t * (3 - 2 * t);
};

// Material palettes: [coreRGB, midRGB, outerRGB, turbulence, scale]
// 0: Cover/Ch1 Fire, 1: Ch2 Lantern Flame, 2: Ch3 Wet Ink Gold-Lapis,
// 3: Ch4 Gold Road, 4: Ch5 Gold Loom Thread, 5: Colophon Cooling Wax Ember
const MATERIALS = [
  { core: [1.0, 0.99, 0.94], mid: [1.0, 0.78, 0.22], outer: [0.92, 0.24, 0.08], turb: 1.0,  size: 1.15 },
  { core: [1.0, 0.97, 0.84], mid: [0.98, 0.72, 0.20], outer: [0.82, 0.34, 0.06], turb: 0.75, size: 0.82 },
  { core: [0.98, 0.94, 0.78], mid: [0.86, 0.66, 0.24], outer: [0.18, 0.30, 0.78], turb: 0.62, size: 0.78 },
  { core: [1.0, 0.96, 0.82], mid: [0.95, 0.74, 0.22], outer: [0.76, 0.44, 0.10], turb: 0.68, size: 0.80 },
  { core: [1.0, 0.98, 0.88], mid: [0.98, 0.82, 0.34], outer: [0.72, 0.22, 0.36], turb: 0.55, size: 0.76 },
  { core: [1.0, 0.88, 0.64], mid: [0.94, 0.42, 0.14], outer: [0.68, 0.12, 0.08], turb: 0.50, size: 0.85 },
];

const CHAPTER_MAT_IDX = {
  cover: 0,
  gift: 0,
  doors: 1,
  ledger: 2,
  map: 3,
  tapestries: 4,
  colophon: 5,
};

// ---------------- Shader 1: Turbulent Plasma Ribbon Tail ----------------
const TAIL_VERT = `#version 300 es
precision highp float;
in vec2 aPos;   // viewport px
in vec2 aUv;    // x = along tail (0=head, 1=tip), y = across (-1..1)
uniform vec2 uViewport;
out vec2 vUv;
void main() {
  vUv = aUv;
  vec2 ndc = vec2(
    (aPos.x / uViewport.x) * 2.0 - 1.0,
    1.0 - (aPos.y / uViewport.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const TAIL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uTime;
uniform float uSpeed;
uniform float uTurb;
uniform vec3 uCoreCol;
uniform vec3 uMidCol;
uniform vec3 uOuterCol;
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}

void main() {
  float along = clamp(vUv.x, 0.0, 1.0);
  float across = abs(vUv.y);

  // Advect turbulent plasma backward from head to tail tip
  float flow = uTime * (4.2 + uSpeed * 3.5);
  float n1 = fbm(vec2(along * 7.5 - flow, vUv.y * 2.8 + uTime * 0.6));
  float n2 = fbm(vec2(along * 15.0 - flow * 1.45, vUv.y * 5.2 - uTime * 1.1));
  float turb = (n1 * 0.65 + n2 * 0.35 - 0.5) * uTurb;

  // Tapered flame silhouette with licking flame tongues
  float taper = pow(1.0 - along, 0.72);
  float dist = across + turb * (0.28 + 0.55 * along);

  float outerMask = smoothstep(taper * 1.02, taper * 0.05, dist);
  float midMask   = smoothstep(taper * 0.62, taper * 0.02, dist + turb * 0.14);
  float coreMask  = smoothstep(taper * 0.28, 0.0, across + turb * 0.08) * pow(1.0 - along, 1.35);

  // Flicker pulse along body
  float flicker = 0.86 + 0.22 * sin(uTime * 14.0 - along * 11.0 + n1 * 5.0);

  vec3 col = vec3(0.0);
  col += uOuterCol * outerMask * 1.05;
  col += uMidCol   * midMask   * 1.25;
  col += uCoreCol  * coreMask  * 1.55;
  col *= flicker;

  // Smooth fade at tail tip and subtle boost near head
  float tipFade = smoothstep(1.0, 0.72, along) * (0.85 + 0.35 * (1.0 - along));
  float alpha = clamp((outerMask * 0.78 + midMask * 0.5 + coreMask * 0.6) * tipFade, 0.0, 1.0);
  outColor = vec4(col * alpha, alpha);
}
`;

// ---------------- Shader 2: White-Hot Core, Corona & f7 Shockwave ----------------
const CORE_VERT = `#version 300 es
precision highp float;
in vec2 aQuad; // -1..1
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uViewport;
out vec2 vLocal;
void main() {
  vLocal = aQuad;
  vec2 px = uCenter + aQuad * uRadius;
  vec2 ndc = vec2(
    (px.x / uViewport.x) * 2.0 - 1.0,
    1.0 - (px.y / uViewport.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const CORE_FRAG = `#version 300 es
precision highp float;
in vec2 vLocal;
uniform float uTime;
uniform float uBreath;
uniform float uStrike;   // 0..1 f7 strike shockwave progress
uniform vec3 uCoreCol;
uniform vec3 uMidCol;
uniform vec3 uOuterCol;
out vec4 outColor;

void main() {
  float r = length(vLocal);
  if (r > 1.0) discard;

  float ang = atan(vLocal.y, vLocal.x);
  // Flickering solar flame rays
  float rays = 0.78
    + 0.14 * sin(ang * 5.0 + uTime * 7.5)
    + 0.10 * cos(ang * 8.0 - uTime * 11.0);

  // Tighter core when expanding shockwave so the White Knight on f7 remains visible inside the ring!
  float coreTight = uStrike > 0.001 ? 2.9 : 1.0;
  float rCore = r * coreTight;

  // Layered incandescent fire core
  float nucleus = exp(-rCore * rCore * (48.0 - uBreath * 8.0));
  float body    = exp(-rCore * rCore * 11.5) * rays;
  float halo    = exp(-rCore * rCore * 3.6) * (0.58 + 0.14 * sin(uTime * 9.0));

  vec3 col = uOuterCol * halo * 1.05
           + uMidCol   * body * 1.45
           + uCoreCol  * nucleus * 2.2;

  // f7 Strike: crisp white-hot flash right at f7 + sharp expanding molten gold & vermilion shockwave rings!
  if (uStrike > 0.001) {
    float flash = exp(-pow((uStrike - 0.18) / 0.18, 2.0)) * exp(-r * r * 28.0) * 1.35;
    float ringR = 0.14 + uStrike * 0.78;
    float ringW = mix(0.055, 0.022, uStrike);
    float ring = exp(-pow((r - ringR) / ringW, 2.0)) * (1.0 - uStrike * 0.45);
    float ring2R = 0.08 + uStrike * 0.56;
    float ring2 = exp(-pow((r - ring2R) / (ringW * 0.85), 2.0)) * (1.0 - uStrike * 0.75) * 0.85;

    col += vec3(1.0, 0.99, 0.94) * flash;
    col += mix(uCoreCol, uMidCol, 0.35) * ring * 1.65;
    col += uOuterCol * ring2 * 1.35;
  }

  float edgeFade = smoothstep(1.0, 0.72, r);
  float alpha = clamp((halo * 0.75 + body + nucleus) * edgeFade, 0.0, 1.0);
  outColor = vec4(col * edgeFade, alpha);
}
`;

// ---------------- Shader 3: Drifting Cooling Ember Particles ----------------
const EMBER_VERT = `#version 300 es
precision highp float;
in vec2 aPos;
in float aLife; // 0 (fresh) .. 1 (dead)
in float aSize;
in float aSeed;
uniform vec2 uViewport;
uniform float uDpr;
uniform float uTime;
out float vLife;
out float vSeed;
void main() {
  vLife = aLife;
  vSeed = aSeed;
  vec2 ndc = vec2(
    (aPos.x / uViewport.x) * 2.0 - 1.0,
    1.0 - (aPos.y / uViewport.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
  float pulse = 0.8 + 0.35 * sin(uTime * 16.0 + aSeed * 31.0);
  gl_PointSize = max(2.5, aSize * (1.15 - aLife * 0.5) * pulse * uDpr);
}
`;

const EMBER_FRAG = `#version 300 es
precision highp float;
in float vLife;
in float vSeed;
uniform float uTime;
out vec4 outColor;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  // Blackbody cooling ramp: white-hot -> molten gold -> vermilion -> deep coal
  vec3 whiteHot = vec3(1.0, 0.99, 0.92);
  vec3 gold     = vec3(1.0, 0.78, 0.24);
  vec3 verm     = vec3(0.95, 0.28, 0.08);
  vec3 coal     = vec3(0.42, 0.06, 0.02);

  vec3 col = vLife < 0.28
    ? mix(whiteHot, gold, vLife / 0.28)
    : vLife < 0.65
      ? mix(gold, verm, (vLife - 0.28) / 0.37)
      : mix(verm, coal, (vLife - 0.65) / 0.35);

  float sparkle = 0.75 + 0.35 * sin(uTime * 22.0 + vSeed * 57.0);
  float glow = exp(-r * r * 2.8);
  float fade = (1.0 - smoothstep(0.65, 1.0, vLife)) * smoothstep(0.0, 0.06, vLife);
  float alpha = glow * fade * sparkle;
  outColor = vec4(col * 1.85 * alpha, alpha);
}
`;

const TRAIL_NODES = 64;
const MAX_EMBERS = 220;

export function createCometPass() {
  let tailProg = null, tailU = null, tailVao = null, tailVbo = null;
  let coreProg = null, coreU = null, coreVao = null, coreVbo = null;
  let emberProg = null, emberU = null, emberVao = null, emberVbo = null;

  const tailVerts = new Float32Array(TRAIL_NODES * 2 * 4); // x, y, u, v
  const emberFloats = new Float32Array(MAX_EMBERS * 5);    // x, y, life, size, seed

  // Trail spine history in viewport px
  const spine = [];
  for (let i = 0; i < TRAIL_NODES; i++) {
    spine.push({ x: -100, y: -100 });
  }
  let spineInitialized = false;

  // Ember pool
  const embers = [];
  for (let i = 0; i < MAX_EMBERS; i++) {
    embers.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, maxAge: 1, size: 4, seed: Math.random() });
  }
  let emberCursor = 0;
  let spawnAccum = 0;
  let strikeBurstArmed = true;

  // Smoothly interpolated current material
  const curMat = {
    core: [1.0, 0.99, 0.94],
    mid: [1.0, 0.78, 0.22],
    outer: [0.92, 0.24, 0.08],
    turb: 1.0,
    size: 1.15,
  };

  let curX = 0;
  let curY = 0;
  let prevTargetX = 0;
  let prevTargetY = 0;
  let smoothSpeed = 0;

  function spawnEmber(x, y, vx, vy, size, maxAge) {
    const e = embers[emberCursor];
    emberCursor = (emberCursor + 1) % MAX_EMBERS;
    e.active = true;
    e.x = x;
    e.y = y;
    e.vx = vx;
    e.vy = vy;
    e.age = 0;
    e.maxAge = maxAge;
    e.size = size;
    e.seed = Math.random();
  }

  function triggerStrikeBurst(x, y, count) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 65 + Math.random() * 240;
      spawnEmber(
        x + (Math.random() - 0.5) * 8,
        y + (Math.random() - 0.5) * 8,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 25,
        3.5 + Math.random() * 6.5,
        0.55 + Math.random() * 0.95
      );
    }
  }

  // Deterministic C1-continuous comet head path from Cover through f7 strike to Colophon
  function evaluatePath(state, vp) {
    const vw = vp.width;
    const vh = vp.height;
    const sy = state.scrollY || 0;
    const t = vp.time;
    const bands = state.bands || {};
    const heroBoard = state.heroBoard || null;
    const isPhone = vw < 768;
    const gutterX = isPhone ? 10 : 26;

    // Exact f7 square center on #hero-board (file f = 5.5/8, rank 7 = 1.5/8)
    const f7x = heroBoard ? heroBoard.left + (5.5 / 8) * heroBoard.width : vw * 0.62;
    const f7y = heroBoard ? heroBoard.top + (1.5 / 8) * heroBoard.height : vh * 0.48;

    let x = gutterX;
    let y = vh * 0.4;
    let strikeP = 0;
    let sizeMul = 1.0;

    const cov = bands.cover;
    const gift = bands.gift;
    const curl = bands.curl;
    const col = bands.colophon;

    if (cov && sy < cov.bottom - vh * 0.15) {
      // COVER: dramatic glowing arc orbiting the leather book cover & unlatching clasps
      const p = clamp01((sy - cov.top) / Math.max(1, cov.span));
      const hoverX = Math.sin(t * 1.6) * 8;
      const hoverY = Math.cos(t * 2.1) * 6;
      if (p < 0.55) {
        const u = smoothstep(0, 0.55, p);
        x = lerp(vw * 0.78, vw * 0.87, u) + Math.sin(u * Math.PI) * (isPhone ? 18 : 42) + hoverX;
        y = lerp(vh * 0.24, vh * 0.54, u) + hoverY;
      } else {
        const u = smoothstep(0.55, 1.0, p);
        x = lerp(vw * 0.87, vw * 0.85, u) + Math.sin(u * Math.PI) * -28 + hoverX * 0.5;
        y = lerp(vh * 0.54, vh * 0.15, u) + hoverY * 0.5;
      }
      sizeMul = 1.15;
    } else if (gift && sy < gift.bottom - vh * 0.05) {
      // CHAPTER I (THE GIFT): descends from upper-right lapis sky, sweeps IN FRONT OF board frame,
      // and VISIBLY STRIKES f7 dead-center on 6.Nxf7!!
      const gp = clamp01((sy - gift.top) / Math.max(1, gift.span));
      if (gp < 0.68) {
        // 1.e4 -> 5...h6: sweeping arc across the night sky toward the board
        const u = gp / 0.68;
        const ease = u * u * (3 - 2 * u);
        x = lerp(vw * 0.86, f7x + (isPhone ? 36 : 70), ease) + Math.sin(u * Math.PI) * (isPhone ? -22 : -45);
        y = lerp(vh * 0.15, f7y - (isPhone ? 58 : 80), ease) + Math.sin(u * Math.PI * 1.5) * 14;
        sizeMul = lerp(0.85, 1.28, ease);
      } else if (gp < 0.745) {
        // Final plunge IN FRONT OF the gilded board frame straight into f7!
        const u = smoothstep(0.68, 0.745, gp);
        x = lerp(f7x + (isPhone ? 36 : 70), f7x, u);
        y = lerp(f7y - (isPhone ? 58 : 80), f7y, u);
        sizeMul = lerp(1.28, 1.55, u);
        strikeP = clamp01((gp - 0.725) / 0.095);
      } else if (gp < 0.82) {
        // DIRECT HIT ON f7! Brief dramatic hold + white-hot shockwave + ember burst
        x = f7x + Math.sin(t * 28.0) * 1.5;
        y = f7y + Math.cos(t * 24.0) * 1.5;
        strikeP = clamp01((gp - 0.725) / 0.095);
        sizeMul = 1.65 - strikeP * 0.3;
      } else {
        // Sweep cleanly out of f7 down-left into the margin for the page curl
        const u = smoothstep(0.82, 1.0, gp);
        x = lerp(f7x, gutterX + (isPhone ? 6 : 16), u);
        y = lerp(f7y, vh * 0.44, u) + Math.sin(u * Math.PI) * 34;
        sizeMul = lerp(1.3, 0.95, u);
        strikeP = 0;
      }
    } else if (curl && sy < curl.bottom - vh * 0.05) {
      // TRANSITION I -> II (PAGE CURL): rides the gleaming curled crest into Chapter II's margin
      const cp = clamp01((sy - curl.top) / Math.max(1, curl.span));
      const crestX = lerp(vw * 0.78, gutterX, smoothstep(0.12, 0.88, cp));
      x = lerp(gutterX + 10, crestX, Math.sin(cp * Math.PI)) * 0.35 + gutterX * 0.65;
      // Gently hug left margin as we land in Three Doors so no board square is ever touched
      if (cp > 0.65) {
        x = lerp(x, gutterX, smoothstep(0.65, 1.0, cp));
      }
      y = lerp(vh * 0.44, vh * 0.24, cp) + Math.sin(cp * Math.PI) * 28;
      sizeMul = 0.95;
    } else if (col && sy + vh > col.top + vh * 0.25) {
      // COLOPHON: winds inward toward the bottom-center RM wax seal and cools to an ember
      const cp = clamp01((sy + vh - col.top) / Math.max(1, vh * 0.9));
      const u = smoothstep(0.1, 0.85, cp);
      x = lerp(gutterX, vw * 0.5, u) + Math.sin(u * Math.PI * 2.0) * (1 - u) * 26;
      y = lerp(vh * 0.62, vh * 0.68, u) - Math.sin(u * Math.PI) * 28;
      sizeMul = lerp(0.88, 0.65, u);
    } else {
      // CHAPTERS II, III, IV, V: unbroken living flame gliding along the left gutter
      // NEVER covers any playable board square in Chapter II Three Doors!
      const pAfterCurl = curl
        ? clamp01((sy - curl.bottom) / Math.max(1, (state.maxScroll || 1) - curl.bottom))
        : (state.globalP || 0);
      const wave = state.chapter === "map" ? Math.sin(pAfterCurl * Math.PI * 10) * 4.5 : Math.sin(t * 2.2) * 1.8;
      x = gutterX + wave;
      y = lerp(vh * 0.20, vh * 0.72, pAfterCurl) + Math.sin(t * 1.7) * 3.0;
      sizeMul = state.chapter === "doors" ? 0.78 : 0.84;
    }

    return { x, y, strikeP, sizeMul, f7x, f7y };
  }

  return {
    continuous: true,
    init(gl, helpers) {
      const tBuilt = helpers.createProgram(gl, TAIL_VERT, TAIL_FRAG, [
        "uViewport", "uTime", "uSpeed", "uTurb", "uCoreCol", "uMidCol", "uOuterCol",
      ]);
      tailProg = tBuilt.prog;
      tailU = tBuilt.uniforms;
      tailVao = gl.createVertexArray();
      gl.bindVertexArray(tailVao);
      tailVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, tailVbo);
      gl.bufferData(gl.ARRAY_BUFFER, tailVerts.byteLength, gl.DYNAMIC_DRAW);
      const posLoc = gl.getAttribLocation(tailProg, "aPos");
      const uvLoc = gl.getAttribLocation(tailProg, "aUv");
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(uvLoc);
      gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);
      gl.bindVertexArray(null);

      const cBuilt = helpers.createProgram(gl, CORE_VERT, CORE_FRAG, [
        "uCenter", "uRadius", "uViewport", "uTime", "uBreath", "uStrike", "uCoreCol", "uMidCol", "uOuterCol",
      ]);
      coreProg = cBuilt.prog;
      coreU = cBuilt.uniforms;
      coreVao = gl.createVertexArray();
      gl.bindVertexArray(coreVao);
      coreVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, coreVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const qLoc = gl.getAttribLocation(coreProg, "aQuad");
      gl.enableVertexAttribArray(qLoc);
      gl.vertexAttribPointer(qLoc, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);

      const eBuilt = helpers.createProgram(gl, EMBER_VERT, EMBER_FRAG, [
        "uViewport", "uDpr", "uTime",
      ]);
      emberProg = eBuilt.prog;
      emberU = eBuilt.uniforms;
      emberVao = gl.createVertexArray();
      gl.bindVertexArray(emberVao);
      emberVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, emberVbo);
      gl.bufferData(gl.ARRAY_BUFFER, emberFloats.byteLength, gl.DYNAMIC_DRAW);
      const ePos = gl.getAttribLocation(emberProg, "aPos");
      const eLife = gl.getAttribLocation(emberProg, "aLife");
      const eSize = gl.getAttribLocation(emberProg, "aSize");
      const eSeed = gl.getAttribLocation(emberProg, "aSeed");
      gl.enableVertexAttribArray(ePos);
      gl.vertexAttribPointer(ePos, 2, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(eLife);
      gl.vertexAttribPointer(eLife, 1, gl.FLOAT, false, 20, 8);
      gl.enableVertexAttribArray(eSize);
      gl.vertexAttribPointer(eSize, 1, gl.FLOAT, false, 20, 12);
      gl.enableVertexAttribArray(eSeed);
      gl.vertexAttribPointer(eSeed, 1, gl.FLOAT, false, 20, 16);
      gl.bindVertexArray(null);
    },

    render(gl, state, vp) {
      if (!tailProg || !coreProg || !emberProg) return;

      const dt = vp.dt;
      const t = vp.time;
      const { x: targetX, y: targetY, strikeP, sizeMul } = evaluatePath(state, vp);

      // Smooth material morph between chapters
      const matIdx = CHAPTER_MAT_IDX[state.chapter] ?? 0;
      const dst = MATERIALS[matIdx];
      const matLerp = Math.min(1, dt * 6.0);
      for (let c = 0; c < 3; c++) {
        curMat.core[c] = lerp(curMat.core[c], dst.core[c], matLerp);
        curMat.mid[c] = lerp(curMat.mid[c], dst.mid[c], matLerp);
        curMat.outer[c] = lerp(curMat.outer[c], dst.outer[c], matLerp);
      }
      curMat.turb = lerp(curMat.turb, dst.turb, matLerp);
      curMat.size = lerp(curMat.size, dst.size * sizeMul, matLerp);

      if (!spineInitialized) {
        curX = prevTargetX = targetX;
        curY = prevTargetY = targetY;
        for (let i = 0; i < TRAIL_NODES; i++) {
          spine[i].x = curX + i * 2.2;
          spine[i].y = curY - i * 3.0;
        }
        spineInitialized = true;
        const seedScale = vp.tier ? vp.tier.embersScale : 1.0;
        if (seedScale > 0) {
          const nSeed = Math.round(38 * seedScale);
          for (let k = 0; k < nSeed; k++) {
            const sp = spine[Math.floor((k / nSeed) * 28)];
            spawnEmber(
              sp.x + (Math.random() - 0.5) * 34,
              sp.y + (Math.random() - 0.5) * 34,
              (Math.random() - 0.5) * 36 + 12,
              -18 - Math.random() * 44,
              3.2 + Math.random() * 5.5,
              0.8 + Math.random() * 1.2
            );
            embers[(emberCursor - 1 + MAX_EMBERS) % MAX_EMBERS].age = Math.random() * 0.5;
          }
        }
      }

      // Compute movement & scroll speed
      const dxT = targetX - prevTargetX;
      const dyT = targetY - prevTargetY;
      prevTargetX = targetX;
      prevTargetY = targetY;
      const moveSpeed = Math.hypot(dxT, dyT) / Math.max(0.008, dt);
      const scrollSpeed = Math.abs(state.velocity || 0);
      const speedNorm = clamp01((moveSpeed * 0.4 + scrollSpeed * 0.35) / 1400);
      smoothSpeed = lerp(smoothSpeed, speedNorm, Math.min(1, dt * 10));

      // Follow target crisply (zero lag on fast flicks, smooth on slow scrolls)
      const follow = Math.min(1, dt * 24);
      curX = lerp(curX, targetX, follow);
      curY = lerp(curY, targetY, follow);

      // Update spine trail: head at curX/curY; tail streams behind direction of travel
      // or drifts upward-right like a rising flame plume when hovering idle!
      spine[0].x = curX;
      spine[0].y = curY;

      // Ambient drift direction when idle (flame rises slightly up-right in Cover/Ch1, straight up in margins)
      const inSky = state.chapter === "cover" || state.chapter === "gift";
      const idleDx = inSky ? 2.8 : (state.chapter === "doors" ? -0.3 : 0.3);
      const idleDy = inSky ? -3.4 : -3.8;
      const segLen = lerp(3.4, 8.6, smoothSpeed) * curMat.size;

      for (let i = 1; i < TRAIL_NODES; i++) {
        const prev = spine[i - 1];
        const curr = spine[i];
        // Blend idle flame drift + trail following
        const waveAmp = 0.32 + (i / TRAIL_NODES) * 0.85;
        const driftX = idleDx * (1.0 - smoothSpeed * 0.55) + Math.sin(t * 4.6 - i * 0.24) * waveAmp;
        const driftY = idleDy * (1.0 - smoothSpeed * 0.55) + Math.cos(t * 3.8 - i * 0.21) * waveAmp * 0.7;
        const tx = curr.x + driftX * dt * 28;
        const ty = curr.y + driftY * dt * 28;
        const vx = tx - prev.x;
        const vy = ty - prev.y;
        const dist = Math.hypot(vx, vy) || 0.001;
        const targetDist = segLen * (1.0 + (i / TRAIL_NODES) * 0.45);
        if (dist > targetDist) {
          curr.x = prev.x + (vx / dist) * targetDist;
          curr.y = prev.y + (vy / dist) * targetDist;
        } else {
          curr.x = lerp(prev.x + (vx / dist) * targetDist, tx, 0.35);
          curr.y = lerp(prev.y + (vy / dist) * targetDist, ty, 0.35);
        }
      }

      // In Chapter II (Three Doors), keep spine strictly in the left gutter — never over playable squares!
      if (state.chapter === "doors") {
        const maxX = vp.width < 768 ? 22 : 44;
        for (let i = 0; i < TRAIL_NODES; i++) {
          if (spine[i].x > maxX) spine[i].x = maxX;
        }
      }

      // Build triangle strip mesh for ribbon tail
      const baseHalfW = (24 + smoothSpeed * 16) * curMat.size;
      for (let i = 0; i < TRAIL_NODES; i++) {
        const u = i / (TRAIL_NODES - 1);
        const p = spine[i];
        const pPrev = spine[Math.max(0, i - 1)];
        const pNext = spine[Math.min(TRAIL_NODES - 1, i + 1)];
        let tx = pNext.x - pPrev.x;
        let ty = pNext.y - pPrev.y;
        const len = Math.hypot(tx, ty) || 1;
        tx /= len;
        ty /= len;
        // Normal perpendicular to spine
        const nx = -ty;
        const ny = tx;
        const w = baseHalfW * (1.0 - u * 0.72) * (1.0 + 0.12 * Math.sin(t * 10 - i * 0.5));

        const base = i * 8;
        tailVerts[base + 0] = p.x + nx * w;
        tailVerts[base + 1] = p.y + ny * w;
        tailVerts[base + 2] = u;
        tailVerts[base + 3] = 1.0;

        tailVerts[base + 4] = p.x - nx * w;
        tailVerts[base + 5] = p.y - ny * w;
        tailVerts[base + 6] = u;
        tailVerts[base + 7] = -1.0;
      }

      // Trigger explosive ember burst on f7 strike!
      const emberScale = vp.tier ? vp.tier.embersScale : 1.0;
      if (strikeP > 0.08 && strikeBurstArmed && emberScale > 0) {
        strikeBurstArmed = false;
        triggerStrikeBurst(curX, curY, Math.round(130 * emberScale));
      } else if (strikeP < 0.01) {
        strikeBurstArmed = true;
      }

      // Continuous drifting embers along head & tail
      if (emberScale > 0) {
        const rate = (44 + smoothSpeed * 85) * emberScale;
        spawnAccum += rate * dt;
        while (spawnAccum >= 1.0) {
          spawnAccum -= 1.0;
          const nodeIdx = Math.floor(Math.random() * Math.min(18, TRAIL_NODES));
          const sp = spine[nodeIdx];
          const spread = 5 + nodeIdx * 0.6;
          spawnEmber(
            sp.x + (Math.random() - 0.5) * spread,
            sp.y + (Math.random() - 0.5) * spread,
            (Math.random() - 0.5) * 46 + (inSky ? 18 : 6),
            -22 - Math.random() * 58,
            3.2 + Math.random() * 5.8,
            0.85 + Math.random() * 1.25
          );
        }
      }

      // Step ember physics & pack active particles
      let activeEmbers = 0;
      for (let i = 0; i < MAX_EMBERS; i++) {
        const e = embers[i];
        if (!e.active) continue;
        e.age += dt;
        if (e.age >= e.maxAge) {
          e.active = false;
          continue;
        }
        // Curl-like drift + gentle upward thermal buoyancy + air drag
        const curl = Math.sin(t * 4.5 + e.seed * 40.0 + e.y * 0.03) * 32.0;
        e.vx = e.vx * (1.0 - dt * 1.1) + curl * dt;
        e.vy = e.vy * (1.0 - dt * 0.9) - 18.0 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;

        const off = activeEmbers * 5;
        emberFloats[off + 0] = e.x;
        emberFloats[off + 1] = e.y;
        emberFloats[off + 2] = e.age / e.maxAge;
        emberFloats[off + 3] = e.size;
        emberFloats[off + 4] = e.seed;
        activeEmbers++;
      }

      // Render all 3 comet layers with additive HDR fire blending!
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);

      // 1. Turbulent Plasma Ribbon Tail
      gl.useProgram(tailProg);
      gl.bindVertexArray(tailVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, tailVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, tailVerts);
      gl.uniform2f(tailU.uViewport, vp.width, vp.height);
      gl.uniform1f(tailU.uTime, t);
      gl.uniform1f(tailU.uSpeed, smoothSpeed);
      gl.uniform1f(tailU.uTurb, curMat.turb);
      gl.uniform3fv(tailU.uCoreCol, curMat.core);
      gl.uniform3fv(tailU.uMidCol, curMat.mid);
      gl.uniform3fv(tailU.uOuterCol, curMat.outer);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, TRAIL_NODES * 2);

      // 2. White-Hot Core, Corona & f7 Shockwave
      const breath = 0.5 + 0.5 * Math.sin(t * 4.2);
      const coreRadius = (strikeP > 0.001 ? 128 : 60 + breath * 10 + smoothSpeed * 20) * curMat.size;
      gl.useProgram(coreProg);
      gl.bindVertexArray(coreVao);
      gl.uniform2f(coreU.uCenter, curX, curY);
      gl.uniform1f(coreU.uRadius, coreRadius);
      gl.uniform2f(coreU.uViewport, vp.width, vp.height);
      gl.uniform1f(coreU.uTime, t);
      gl.uniform1f(coreU.uBreath, breath);
      gl.uniform1f(coreU.uStrike, strikeP);
      gl.uniform3fv(coreU.uCoreCol, curMat.core);
      gl.uniform3fv(coreU.uMidCol, curMat.mid);
      gl.uniform3fv(coreU.uOuterCol, curMat.outer);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // 3. Drifting Cooling Embers
      if (activeEmbers > 0) {
        gl.useProgram(emberProg);
        gl.bindVertexArray(emberVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, emberVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, emberFloats.subarray(0, activeEmbers * 5));
        gl.uniform2f(emberU.uViewport, vp.width, vp.height);
        gl.uniform1f(emberU.uDpr, vp.dpr);
        gl.uniform1f(emberU.uTime, t);
        gl.drawArrays(gl.POINTS, 0, activeEmbers);
      }

      gl.bindVertexArray(null);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    },
  };
}
