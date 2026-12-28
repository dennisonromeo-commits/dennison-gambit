// js/scenes/doors.js — Chapter II Three Doors & Transition II -> III Ink Flood

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createDoorsScene() {
  const el = document.getElementById("board");
  return {
    id: "doors",
    el,
    enter() {},
    update() {},
    exit() {},
    still() {},
  };
}

export function createInkScene({ chess, gl } = {}) {
  const el = document.getElementById("ink-stage");
  const inkCssBlob = document.getElementById("ink-css-blob");
  const inkUnder = el ? el.querySelector(".ink-under") : null;

  return {
    id: "ink",
    el,
    enter() {},
    update(ip, ctx) {
      const origin = chess && chess.getMatedKingNorm ? chess.getMatedKingNorm() : { x: 0.68, y: 0.25 };
      const inkGlUsed = gl && ctx.pinInView ? gl.renderInkFlood(ip, origin.x, origin.y) : false;
      if (gl && !ctx.pinInView) gl.renderInkFlood(0, origin.x, origin.y);

      if (inkUnder) {
        const rev = clamp01((ip - 0.52) / 0.42);
        inkUnder.style.opacity = (0.15 + rev * 0.85).toFixed(3);
        inkUnder.style.transform = `translate3d(0, ${((1 - rev) * 20).toFixed(1)}px, 0)`;
      }

      if (inkCssBlob) {
        if (inkGlUsed) {
          inkCssBlob.style.opacity = "0";
        } else {
          const flood = clamp01(ip / 0.55);
          const drain = clamp01((ip - 0.58) / 0.42);
          const sc = 0.08 + flood * 2.6;
          inkCssBlob.style.transform = `translate3d(${((origin.x - 0.5) * ctx.vw).toFixed(1)}px, ${((origin.y - 0.5) * ctx.vh).toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
          inkCssBlob.style.opacity = Math.max(0, (flood > 0.01 ? 0.94 : 0) * (1 - drain)).toFixed(3);
        }
      }
    },
    exit() {
      if (gl) gl.renderInkFlood(0, 0.5, 0.5);
    },
    still() {
      if (gl) gl.renderInkFlood(0, 0.5, 0.5);
      if (inkCssBlob) inkCssBlob.style.opacity = "0";
      if (inkUnder) { inkUnder.style.opacity = "1"; inkUnder.style.transform = "none"; }
    },
  };
}
