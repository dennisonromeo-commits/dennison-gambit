// js/scenes/cover.js — Cover 3D book opening, clasps, and gold-leaf shimmer

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createCoverScene({ reducedMotion = false } = {}) {
  const el = document.getElementById("cover");
  const bookLeaf = document.getElementById("book-leaf");
  const coverInside = document.getElementById("cover-inside");
  const claspTop = document.getElementById("clasp-top");
  const claspBot = document.getElementById("clasp-bot");

  // Pointer/touch gold-leaf shimmer on Cover (written onto bookLeaf, not :root)
  if (bookLeaf && !reducedMotion) {
    let cachedRect = null;
    const refreshRect = () => { cachedRect = bookLeaf.getBoundingClientRect(); };
    const updateShimmer = (clientX, clientY) => {
      if (!cachedRect || !cachedRect.width) refreshRect();
      if (!cachedRect || !cachedRect.width || !cachedRect.height) return;
      const x = clamp01((clientX - cachedRect.left) / cachedRect.width) * 100;
      const y = clamp01((clientY - cachedRect.top) / cachedRect.height) * 100;
      bookLeaf.style.setProperty("--shimmer-x", x.toFixed(1) + "%");
      bookLeaf.style.setProperty("--shimmer-y", y.toFixed(1) + "%");
    };
    bookLeaf.addEventListener("pointerenter", refreshRect, { passive: true });
    bookLeaf.addEventListener("pointermove", (e) => updateShimmer(e.clientX, e.clientY), { passive: true });
    bookLeaf.addEventListener("touchstart", refreshRect, { passive: true });
    bookLeaf.addEventListener("touchmove", (e) => {
      if (e.touches[0]) updateShimmer(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
  }

  let seenSaved = false;

  return {
    id: "cover",
    el,
    enter() {},
    update(cp) {
      if (cp > 0.85 && !seenSaved) {
        seenSaved = true;
        try { sessionStorage.setItem("romeo_cover_seen", "1"); } catch (e) {}
      }
      const claspP = clamp01(cp / 0.25);
      const claspT = `translate3d(${(claspP * 44).toFixed(1)}px, 0, 0) rotateY(${(-claspP * 68).toFixed(1)}deg)`;
      if (claspTop) claspTop.style.transform = claspT;
      if (claspBot) claspBot.style.transform = claspT;

      const openP = clamp01((cp - 0.1) / 0.68);
      const deg = -openP * 118;
      if (bookLeaf) {
        bookLeaf.style.transform = `rotateY(${deg.toFixed(2)}deg)`;
        bookLeaf.style.opacity = (1 - clamp01((cp - 0.72) / 0.22)).toFixed(3);
      }
      const zoomP = clamp01((cp - 0.35) / 0.65);
      if (coverInside) {
        coverInside.style.transform = `scale(${(1 + zoomP * 0.18).toFixed(4)})`;
      }
    },
    exit() {},
    still() {
      if (claspTop) claspTop.style.transform = "";
      if (claspBot) claspBot.style.transform = "";
      if (bookLeaf) {
        bookLeaf.style.transform = "rotateY(0deg)";
        bookLeaf.style.opacity = "1";
      }
      if (coverInside) coverInside.style.transform = "scale(1)";
    },
  };
}
