// js/scenes/colophon.js — Colophon gold cord & hot vermilion wax RM seal

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createColophonScene() {
  const el = document.getElementById("colophon");
  const colophonCord = document.getElementById("colophon-cord");
  const colophonSeal = document.getElementById("colophon-seal");
  let wasStamped = false;

  return {
    id: "colophon",
    el,
    enter() {},
    update(_p, ctx) {
      const m = ctx.sceneRect;
      const cp = clamp01((ctx.scrollY + ctx.vh - m.top) / (ctx.vh * 0.65));
      if (colophonCord) {
        colophonCord.style.transform = `scaleX(${cp.toFixed(3)})`;
      }
      if (colophonSeal) {
        const stamped = cp > 0.45;
        if (stamped !== wasStamped) {
          wasStamped = stamped;
          colophonSeal.classList.toggle("seal-stamped", stamped);
        }
      }
    },
    exit() {},
    still() {
      if (colophonCord) colophonCord.style.transform = "scaleX(1)";
      if (colophonSeal) colophonSeal.classList.add("seal-stamped");
    },
  };
}
