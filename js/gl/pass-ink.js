// js/gl/pass-ink.js — WebGL2 Ink Flood transition pass with cached uniforms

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

  float floodP = clamp(p / 0.55, 0.0, 1.0);
  float radius = floodP * 1.85;
  float spreadMask = 1.0 - smoothstep(radius - 0.14, radius + 0.04, dist + n);

  float drainP = clamp((p - 0.58) / 0.42, 0.0, 1.0);
  float lineBand = abs(fract(vUv.y * 14.0) - 0.5);
  float drainMask = 1.0 - smoothstep(drainP * 1.15 - 0.12, drainP * 1.15 + 0.06, lineBand * 1.8 + n * 0.7);
  float alpha = spreadMask * (1.0 - drainMask * drainP);

  float edge = smoothstep(radius - 0.16, radius - 0.04, dist + n) * spreadMask * (1.0 - drainP);
  vec3 inkCol = mix(vec3(0.09, 0.07, 0.12), vec3(0.85, 0.65, 0.18), edge * 0.55);
  outColor = vec4(inkCol, clamp(alpha, 0.0, 0.98));
}
`;

export function createInkPass() {
  let prog = null;
  let uniforms = null;
  let quad = null;

  return {
    continuous: false,
    init(gl, helpers) {
      const built = helpers.createProgram(gl, QUAD_VERT_SRC, INK_FRAG_SRC, [
        "uProgress", "uOrigin", "uAspect",
      ]);
      prog = built.prog;
      uniforms = built.uniforms;
      quad = helpers.createFullscreenQuad(gl, gl.getAttribLocation(prog, "aPos"));
    },
    render(gl, state, vp) {
      const p = state.progress || 0;
      if (!prog || !quad || p <= 0.001 || p >= 0.999) return;
      gl.disable(gl.DEPTH_TEST);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);
      gl.bindVertexArray(quad.vao);
      gl.uniform1f(uniforms.uProgress, p);
      gl.uniform2f(uniforms.uOrigin, state.originX ?? 0.5, state.originY ?? 0.5);
      gl.uniform1f(uniforms.uAspect, vp.aspect);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    },
  };
}
