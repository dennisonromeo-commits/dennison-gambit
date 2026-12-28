// js/gl/pass-weave.js — WebGL2 Loom Weave transition pass with cached uniforms

const QUAD_VERT_SRC = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
}
`;

const LOOM_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uProgress;
out vec4 outColor;

void main() {
  float p = clamp(uProgress, 0.0, 1.0);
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

export function createWeavePass() {
  let prog = null;
  let uniforms = null;
  let quad = null;

  return {
    continuous: false,
    init(gl, helpers) {
      const built = helpers.createProgram(gl, QUAD_VERT_SRC, LOOM_FRAG_SRC, ["uProgress"]);
      prog = built.prog;
      uniforms = built.uniforms;
      quad = helpers.createFullscreenQuad(gl, gl.getAttribLocation(prog, "aPos"));
    },
    render(gl, state) {
      const p = state.progress || 0;
      if (!prog || !quad || p <= 0.001 || p >= 0.999) return;
      gl.disable(gl.DEPTH_TEST);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);
      gl.bindVertexArray(quad.vao);
      gl.uniform1f(uniforms.uProgress, p);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    },
  };
}
