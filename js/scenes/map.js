// js/scenes/map.js — Chapter IV Map parallax & Transition IV -> V Loom Weave

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createMapScene() {
  const el = document.getElementById("global");
  const mapBackdrop = document.getElementById("map-backdrop");

  return {
    id: "map",
    el,
    enter() {},
    update(mp) {
      if (mapBackdrop) {
        const shiftY = (mp - 0.5) * -90;
        mapBackdrop.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(1.08)`;
      }
    },
    exit() {},
    still() {
      if (mapBackdrop) mapBackdrop.style.transform = "scale(1.04)";
    },
  };
}

export function createLoomScene({ gl } = {}) {
  const el = document.getElementById("loom-stage");
  const loomCssCurtain = document.getElementById("loom-css-curtain");
  const loomShuttle = document.getElementById("loom-shuttle");
  const loomUnder = el ? el.querySelector(".loom-under") : null;

  return {
    id: "loom",
    el,
    enter() {},
    update(lp, ctx) {
      const active = !!(gl && ctx.pinInView && lp > 0.001 && lp < 0.999);
      const loomGlUsed = gl ? gl.setPassState("weave", { active, progress: lp }) : false;

      if (loomUnder) {
        const rev = clamp01((lp - 0.42) / 0.45);
        loomUnder.style.opacity = (0.15 + rev * 0.85).toFixed(3);
        loomUnder.style.transform = `translate3d(0, ${((1 - rev) * 18).toFixed(1)}px, 0)`;
      }
      if (loomCssCurtain) {
        if (loomGlUsed) {
          loomCssCurtain.style.opacity = "0";
        } else {
          const weave = clamp01(lp / 0.82);
          const fade = 1 - clamp01((lp - 0.82) / 0.18);
          loomCssCurtain.style.opacity = fade.toFixed(3);
          loomCssCurtain.style.clipPath = `inset(0 0 ${((1 - weave) * 100).toFixed(1)}% 0)`;
          if (loomShuttle) {
            const row = Math.floor(weave * 12);
            const sx = row % 2 === 0 ? (weave * 12 - row) * 100 : (1 - (weave * 12 - row)) * 100;
            loomShuttle.style.transform = `translate3d(${sx.toFixed(1)}%, ${(weave * 100).toFixed(1)}%, 0)`;
          }
        }
      }
    },
    exit() {
      if (gl) gl.setPassState("weave", { active: false, progress: 0 });
    },
    still() {
      if (gl) gl.setPassState("weave", { active: false, progress: 0 });
      if (loomCssCurtain) loomCssCurtain.style.opacity = "0";
      if (loomUnder) { loomUnder.style.opacity = "1"; loomUnder.style.transform = "none"; }
    },
  };
}
