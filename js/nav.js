// js/nav.js — Thumb-reachable bottom ribbon bookmark + illustrated Table of Contents

const CHAPTER_LABELS = {
  cover: "Cover",
  gift: "I. The Gift",
  doors: "II. Three Doors",
  ledger: "III. The Ledger",
  map: "IV. The Map",
  tapestries: "V. The Tapestries",
  colophon: "Colophon",
};

const HASH_MAP = {
  gift: "#gift",
  doors: "#board",
  ledger: "#record",
  map: "#global",
  tapestries: "#victories",
};

export function initNav() {
  const toggle = document.getElementById("ribbon-toggle");
  const drawer = document.getElementById("toc-drawer");
  const closeBtn = document.getElementById("toc-close");
  const currentEl = document.getElementById("ribbon-current");
  const tocLinks = Array.from(document.querySelectorAll("[data-toc]"));
  const deskLinks = Array.from(document.querySelectorAll(".desk-nav a"));

  let currentChapter = document.body.dataset.chapter || "";

  function setOpen(open) {
    if (!drawer || !toggle) return;
    drawer.hidden = !open;
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  if (toggle && drawer) {
    toggle.addEventListener("click", () => setOpen(drawer.hidden));
  }
  if (closeBtn) {
    closeBtn.addEventListener("click", () => setOpen(false));
  }
  if (drawer) {
    drawer.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => setOpen(false));
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer && !drawer.hidden) {
      setOpen(false);
      toggle?.focus();
    }
  });

  function setActiveChapter(ch) {
    if (!ch || !CHAPTER_LABELS[ch] || ch === currentChapter) return;
    currentChapter = ch;
    document.body.dataset.chapter = ch;
    if (currentEl) currentEl.textContent = CHAPTER_LABELS[ch];
    for (let i = 0; i < tocLinks.length; i++) {
      const a = tocLinks[i];
      a.classList.toggle("on", a.dataset.toc === ch);
    }
    const targetHash = HASH_MAP[ch];
    for (let i = 0; i < deskLinks.length; i++) {
      const a = deskLinks[i];
      a.classList.toggle("on", a.getAttribute("href") === targetHash);
    }
  }

  return { setActiveChapter, setOpen };
}
