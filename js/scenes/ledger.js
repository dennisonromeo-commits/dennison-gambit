// js/scenes/ledger.js — Chapter III Scriptorium Owl, Pennants, and Transition III -> IV Crease Unfold

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createLedgerScene() {
  const el = document.getElementById("record");
  const owlScribe = document.getElementById("owl-scribe");
  let pennantItems = []; // { el, top, done }

  return {
    id: "ledger",
    el,
    measure({ sy }) {
      if (!el) return;
      const flags = Array.from(el.querySelectorAll(".pennant-flag"));
      pennantItems = flags.map((flag) => ({
        el: flag,
        top: flag.getBoundingClientRect().top + sy,
        done: flag.classList.contains("unfurled"),
      }));
    },
    enter() {},
    update(_p, ctx) {
      const m = ctx.sceneRect;
      const rp = clamp01((ctx.scrollY + ctx.vh - m.top) / (ctx.vh * 0.85));
      if (owlScribe) {
        const tilt = Math.sin(rp * Math.PI * 3) * 2.2;
        owlScribe.style.transform = `translate3d(0, ${((1 - rp) * 10).toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
      }
      const triggerY = ctx.scrollY + ctx.vh * 0.98;
      for (let i = 0; i < pennantItems.length; i++) {
        const item = pennantItems[i];
        if (!item.done && item.top < triggerY) {
          item.done = true;
          item.el.classList.add("unfurled");
        }
      }
    },
    exit() {},
    still() {
      if (owlScribe) owlScribe.style.transform = "none";
      if (el) {
        el.querySelectorAll(".pennant-flag").forEach((f) => f.classList.add("unfurled"));
      }
    },
  };
}

export function createCreaseScene() {
  const el = document.getElementById("crease-stage");
  const creasePanels = el ? Array.from(el.querySelectorAll(".crease-panel")) : [];
  const creaseRoads = document.getElementById("crease-roads");
  const creaseUnder = el ? el.querySelector(".crease-under") : null;

  return {
    id: "crease",
    el,
    enter() {},
    update(cp) {
      for (let idx = 0; idx < creasePanels.length; idx++) {
        const panel = creasePanels[idx];
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const delay = row * 0.14 + col * 0.08;
        const lp = clamp01((cp - delay) / 0.52);
        const foldX = (1 - lp) * (row === 0 ? -78 : row === 2 ? 78 : -32);
        const foldY = (1 - lp) * (col === 0 ? -62 : 62);
        panel.style.transform = `perspective(900px) rotateX(${foldX.toFixed(1)}deg) rotateY(${foldY.toFixed(1)}deg)`;
        panel.style.opacity = (1 - clamp01((cp - 0.62) / 0.32)).toFixed(3);
      }
      if (creaseRoads) {
        const roadP = clamp01((cp - 0.18) / 0.72);
        creaseRoads.style.strokeDashoffset = ((1 - roadP) * 900).toFixed(1);
        creaseRoads.style.opacity = roadP > 0.02 ? "0.92" : "0";
      }
      if (creaseUnder) {
        const rev = clamp01((cp - 0.48) / 0.42);
        creaseUnder.style.opacity = (0.12 + rev * 0.88).toFixed(3);
        creaseUnder.style.transform = `scale(${(0.92 + rev * 0.08).toFixed(3)})`;
      }
    },
    exit() {},
    still() {
      if (creaseUnder) { creaseUnder.style.opacity = "1"; creaseUnder.style.transform = "none"; }
    },
  };
}
