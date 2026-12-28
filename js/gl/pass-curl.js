// js/gl/pass-curl.js — Real 3D WebGL2 page-curl pass with cached uniforms

const VERT_SRC = `#version 300 es
precision highp float;

in vec2 aPos;
uniform float uProgress;
uniform float uAspect;

out vec2 vUv;
out vec3 vNormal;
out float vShade;

void main() {
  vUv = aPos;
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

  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + viewDir);
  float spec = pow(max(dot(n, halfVec), 0.0), 28.0) * 0.32;

  vec4 tex;
  if (gl_FrontFacing) {
    tex = texture(uFront, vUv);
  } else {
    vec2 mirrored = vec2(1.0 - vUv.x, vUv.y);
    tex = texture(uBack, mirrored);
  }

  vec3 col = tex.rgb * (0.48 + 0.56 * diff) * vShade;
  col += vec3(0.97, 0.87, 0.54) * spec;

  float spine = smoothstep(0.0, 0.07, vUv.x);
  col *= (0.76 + 0.24 * spine);

  float alpha = 1.0 - smoothstep(0.94, 1.0, uProgress);
  outColor = vec4(col, alpha);
}
`;

function bakePageCanvases(img) {
  const w = 512;
  const h = 896;

  const front = document.createElement("canvas");
  front.width = w;
  front.height = h;
  const fc = front.getContext("2d");
  fc.fillStyle = "#1B2F7A";
  fc.fillRect(0, 0, w, h);
  if (img && img.complete && img.naturalWidth > 0) {
    const ir = img.naturalWidth / img.naturalHeight;
    const cr = w / h;
    let dw = w, dh = h, dx = 0, dy = 0;
    if (ir > cr) { dw = h * ir; dx = (w - dw) / 2; }
    else { dh = w / ir; dy = (h - dh) / 2; }
    fc.drawImage(img, dx, dy, dw, dh);
  }
  const grad = fc.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(16,29,82,0.58)");
  grad.addColorStop(0.5, "rgba(16,29,82,0.18)");
  grad.addColorStop(1, "rgba(16,29,82,0.72)");
  fc.fillStyle = grad;
  fc.fillRect(0, 0, w, h);

  fc.strokeStyle = "#D9A62E";
  fc.lineWidth = 6;
  fc.strokeRect(18, 18, w - 36, h - 36);
  fc.strokeStyle = "#F8DF8A";
  fc.lineWidth = 2;
  fc.strokeRect(26, 26, w - 52, h - 52);

  fc.fillStyle = "#F8DF8A";
  fc.font = "bold 20px Georgia, serif";
  fc.textAlign = "center";
  fc.fillText("CHAPTER I · THE GIFT", w / 2, 76);
  fc.font = "bold 44px Georgia, serif";
  fc.fillText("6.Nxf7!!", w / 2, h * 0.48);
  fc.font = "italic 22px Georgia, serif";
  fc.fillStyle = "#FFF6E0";
  fc.fillText("The knight lands on f7.", w / 2, h * 0.54);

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

  bc.globalAlpha = 0.14;
  bc.fillStyle = "#2A1F14";
  bc.font = "bold 42px Georgia, serif";
  bc.textAlign = "center";
  bc.fillText("6.Nxf7!!", w / 2, h * 0.48);
  bc.font = "italic 20px Georgia, serif";
  bc.fillText("Romeo's Mate", w / 2, h * 0.54);
  bc.globalAlpha = 0.35;
  bc.strokeStyle = "#B88920";
  bc.lineWidth = 4;
  bc.strokeRect(20, 20, w - 40, h - 40);
  bc.globalAlpha = 1;

  return { front, back };
}

function uploadTex(gl, src) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  return tex;
}

export function createCurlPass() {
  let prog = null;
  let uniforms = null;
  let mesh = null;
  let texFront = null;
  let texBack = null;
  let skyImg = null;
  let cachedGl = null;

  function refreshTextures() {
    if (!cachedGl || cachedGl.isContextLost()) return;
    const { front, back } = bakePageCanvases(skyImg);
    if (texFront && cachedGl.isTexture(texFront)) cachedGl.deleteTexture(texFront);
    if (texBack && cachedGl.isTexture(texBack)) cachedGl.deleteTexture(texBack);
    texFront = uploadTex(cachedGl, front);
    texBack = uploadTex(cachedGl, back);
  }

  return {
    continuous: false,
    init(gl, helpers) {
      cachedGl = gl;
      texFront = null;
      texBack = null;
      const built = helpers.createProgram(gl, VERT_SRC, FRAG_SRC, [
        "uProgress", "uAspect", "uFront", "uBack",
      ]);
      prog = built.prog;
      uniforms = built.uniforms;
      const posLoc = gl.getAttribLocation(prog, "aPos");
      mesh = helpers.createGridMesh(gl, 40, 28, posLoc);

      if (!skyImg) {
        skyImg = new Image();
        skyImg.onload = refreshTextures;
        skyImg.src = window.innerWidth >= 768
          ? "img/art/lapis-night-desk.webp"
          : "img/art/lapis-night-phone.webp";
      }
      refreshTextures();
    },
    render(gl, state, vp) {
      const p = state.progress || 0;
      if (!prog || !mesh || p <= 0.001 || p >= 0.999) return;
      gl.enable(gl.DEPTH_TEST);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);
      gl.bindVertexArray(mesh.vao);
      gl.uniform1f(uniforms.uProgress, p);
      gl.uniform1f(uniforms.uAspect, vp.aspect);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texFront);
      gl.uniform1i(uniforms.uFront, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texBack);
      gl.uniform1i(uniforms.uBack, 1);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
    },
  };
}
