// js/scenes.js — Cover 3D book opening, Chapter I cut-paper diorama,
// WebGL/CSS page curl into Chapter II, and the Unbroken Gold Comet Line.

const $ = (id) => document.getElementById(id);

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function sectionProgress(el) {
  if (!el) return 0;
  const r = el.getBoundingClientRect();
  const span = Math.max(1, el.offsetHeight - window.innerHeight);
  return clamp01(-r.top / span);
}

export function initScenes({ chess, nav, gl, audio }) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coverSec = $("cover");
  const giftSec = $("gift");
  const curlSec = $("curl-stage");

  // Skip Cover automatically if loading a section hash (#board, #record, etc.) or repeat visit in same session
  const hash = window.location.hash;
  let seenCover = false;
  try {
    seenCover = sessionStorage.getItem("romeo_cover_seen") === "1";
  } catch (e) {}

  const skipHashes = new Set(["#board", "#record", "#global", "#victories", "#gift"]);
  if (coverSec && (skipHashes.has(hash) || seenCover)) {
    coverSec.classList.add("cover-skipped");
  }

  // Pointer/touch gold-leaf shimmer on Cover
  const bookLeaf = $("book-leaf");
  if (bookLeaf && !reducedMotion) {
    const updateShimmer = (clientX, clientY) => {
      const r = bookLeaf.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x = clamp01((clientX - r.left) / r.width) * 100;
      const y = clamp01((clientY - r.top) / r.height) * 100;
      document.documentElement.style.setProperty("--shimmer-x", x.toFixed(1) + "%");
      document.documentElement.style.setProperty("--shimmer-y", y.toFixed(1) + "%");
    };
    bookLeaf.addEventListener("pointermove", (e) => updateShimmer(e.clientX, e.clientY), { passive: true });
    bookLeaf.addEventListener("touchmove", (e) => {
      if (e.touches[0]) updateShimmer(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
  }

  // Build 14 gold-leaf spark flakes for 6.Nxf7!! impact
  const sparksWrap = $("dio-sparks");
  const sparkData = [];
  if (sparksWrap) {
    sparksWrap.innerHTML = "";
    for (let i = 0; i < 14; i++) {
      const el = document.createElement("span");
      el.className = "spark";
      sparksWrap.appendChild(el);
      const angle = (i / 14) * Math.PI * 2 + (i % 2) * 0.18;
      const dist = 54 + (i % 4) * 28;
      sparkData.push({ el, dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist, rot: (i * 47) % 360 });
    }
  }

  // Grab diorama elements
  const coverInside = $("cover-inside");
  const claspTop = $("clasp-top");
  const claspBot = $("clasp-bot");
  const dioSky = $("dio-sky");
  const dioCastleFar = $("dio-castle-far");
  const dioCastleNear = $("dio-castle-near");
  const bannerL = document.querySelector(".banner-l");
  const bannerR = document.querySelector(".banner-r");
  const dioComet = $("dio-comet");
  const dioHorse = $("dio-horse");
  const dioKing = $("dio-king");
  const heroImpact = $("hero-impact");
  const curlUnder = document.querySelector(".curl-under");
  const curlCssSheet = $("curl-css-sheet");
  const inkSec = $("ink-stage");
  const inkCssBlob = $("ink-css-blob");
  const inkUnder = inkSec ? inkSec.querySelector(".ink-under") : null;
  const recordSec = $("record");
  const owlScribe = $("owl-scribe");
  const creaseSec = $("crease-stage");
  const creasePanels = creaseSec ? Array.from(creaseSec.querySelectorAll(".crease-panel")) : [];
  const creaseRoads = $("crease-roads");
  const creaseUnder = creaseSec ? creaseSec.querySelector(".crease-under") : null;
  const mapSec = $("global");
  const mapBackdrop = $("map-backdrop");
  const loomSec = $("loom-stage");
  const loomCssCurtain = $("loom-css-curtain");
  const loomShuttle = $("loom-shuttle");
  const loomUnder = loomSec ? loomSec.querySelector(".loom-under") : null;
  const colophonSec = $("colophon");
  const colophonCord = $("colophon-cord");
  const colophonSeal = $("colophon-seal");
  const chapters = Array.from(document.querySelectorAll("[data-chapter]"));

  // Measure actual render work time during cover; drop WebGL only on genuinely slow devices
  let slowFrames = 0;

  // Margin creatures react to tap/click with a sly hop + optional sound cue
  const creatures = Array.from(document.querySelectorAll(".margin-creature"));
  creatures.forEach((el) => {
    el.addEventListener("click", () => {
      el.classList.remove("creature-hop");
      void el.offsetWidth;
      el.classList.add("creature-hop");
      if (audio && audio.playPageRustle) audio.playPageRustle();
    });
  });

  let rafPending = false;

  function update() {
    rafPending = false;
    const frameStart = performance.now();

    // 1. Unbroken Gold Comet Line global scroll progress
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const globalP = clamp01(window.scrollY / maxScroll);
    document.documentElement.style.setProperty("--comet-p", globalP.toFixed(4));

    // 2. Active chapter detection (updates comet material + bottom ribbon nav)
    let activeCh = "cover";
    const midY = window.innerHeight * 0.42;
    for (const sec of chapters) {
      if (sec.classList.contains("cover-skipped")) continue;
      const r = sec.getBoundingClientRect();
      if (r.top <= midY && r.bottom >= midY * 0.4) {
        activeCh = sec.dataset.chapter || activeCh;
      }
    }
    if (nav) nav.setActiveChapter(activeCh);

    if (reducedMotion) {
      if (chess) chess.setHeroPly(11);
      return;
    }

    // 3. Cover -> Chapter I (3D unlatch, open leather cover, camera push-in)
    if (coverSec && !coverSec.classList.contains("cover-skipped")) {
      const cp = sectionProgress(coverSec);
      if (cp > 0.85) {
        try { sessionStorage.setItem("romeo_cover_seen", "1"); } catch (e) {}
      }
      const claspP = clamp01(cp / 0.25);
      if (claspTop) claspTop.style.transform = `translate3d(${(claspP * 44).toFixed(1)}px, 0, 0) rotateY(${(-claspP * 68).toFixed(1)}deg)`;
      if (claspBot) claspBot.style.transform = `translate3d(${(claspP * 44).toFixed(1)}px, 0, 0) rotateY(${(-claspP * 68).toFixed(1)}deg)`;

      const openP = clamp01((cp - 0.1) / 0.68);
      const deg = -openP * 118;
      if (bookLeaf) {
        bookLeaf.style.transform = `rotateY(${deg.toFixed(2)}deg)`;
        bookLeaf.style.opacity = String(1 - clamp01((cp - 0.72) / 0.22));
      }
      const zoomP = clamp01((cp - 0.35) / 0.65);
      if (coverInside) {
        const sc = 1 + zoomP * 0.18;
        coverInside.style.transform = `scale(${sc.toFixed(4)})`;
      }
    }

    // 4. Chapter I: The Gift (pinned cut-paper diorama + live 1.e4 -> 6.Nxf7!! board)
    if (giftSec) {
      const gp = sectionProgress(giftSec);

      // Map scroll 0..0.76 to real moves ply 1 (1.e4) .. ply 11 (6.Nxf7!!)
      const moveP = clamp01(gp / 0.76);
      const ply = Math.min(11, Math.max(1, Math.round(1 + moveP * 10)));
      if (chess) chess.setHeroPly(ply);

      // Strike progress after 6.Nxf7!! lands (gp 0.72 -> 1.0)
      const strike = clamp01((gp - 0.70) / 0.22);

      // Layered cut-paper parallax + castle buckling outward on 6.Nxf7!!
      if (dioSky) {
        dioSky.style.transform = `translate3d(0, ${(-gp * 5).toFixed(2)}%, 0) scale(${(1.04 + gp * 0.05).toFixed(3)})`;
      }
      if (dioCastleFar) {
        const farScale = 1.12 - gp * 0.06 + strike * 0.08;
        const farY = 14 - gp * 10 - strike * 4;
        dioCastleFar.style.transform = `translate3d(${(-strike * 14).toFixed(1)}px, ${farY.toFixed(2)}%, 0) scale(${farScale.toFixed(3)}) rotate(${(-strike * 2.4).toFixed(2)}deg)`;
      }
      if (dioCastleNear) {
        const nearScale = 0.92 + gp * 0.08 + strike * 0.09;
        const nearY = 22 - gp * 14 + strike * 5;
        dioCastleNear.style.transform = `translate3d(${(strike * 14).toFixed(1)}px, ${nearY.toFixed(2)}%, 0) scale(${nearScale.toFixed(3)}) rotate(${(strike * 2.8).toFixed(2)}deg)`;
      }

      // Banners rise with the opening moves
      const banY = (1 - clamp01(gp / 0.55)) * 100;
      if (bannerL) bannerL.style.transform = `translate3d(0, ${banY.toFixed(1)}%, 0)`;
      if (bannerR) bannerR.style.transform = `translate3d(0, ${banY.toFixed(1)}%, 0)`;

      // Comet grows from a speck and arcs down toward f7
      if (dioComet) {
        const cP = clamp01(gp / 0.76);
        const cx = -cP * (window.innerWidth * 0.28);
        const cy = cP * (window.innerHeight * 0.28);
        const cScale = 0.22 + cP * 1.1;
        const cAlpha = cP > 0.02 ? (1 - strike * 0.75) : 0;
        dioComet.style.opacity = cAlpha.toFixed(3);
        dioComet.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) rotate(-32deg) scale(${cScale.toFixed(3)})`;
      }

      // Impact ring & scattered gold flakes on 6.Nxf7!!
      if (heroImpact) {
        const ringAlpha = strike > 0.01 ? Math.sin(strike * Math.PI) : 0;
        const ringScale = 0.35 + strike * 1.75;
        heroImpact.style.opacity = ringAlpha.toFixed(3);
        heroImpact.style.transform = `translate(-50%, -50%) scale(${ringScale.toFixed(3)})`;
      }
      for (const sp of sparkData) {
        const sAlpha = strike > 0.02 ? Math.sin(strike * Math.PI) : 0;
        const tx = sp.dx * strike;
        const ty = sp.dy * strike;
        sp.el.style.opacity = sAlpha.toFixed(3);
        sp.el.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(${(sp.rot + strike * 180).toFixed(0)}deg) scale(${(0.5 + strike * 0.8).toFixed(2)})`;
      }

      // Riderless White Warhorse leaps onto f7 & Black King leans in greedily
      if (dioHorse) {
        const hX = -110 + strike * 112;
        const hY = 16 - strike * 16;
        dioHorse.style.opacity = clamp01(strike * 1.4).toFixed(3);
        dioHorse.style.transform = `translate3d(${hX.toFixed(1)}%, ${hY.toFixed(1)}px, 0) rotate(${(-8 + strike * 8).toFixed(1)}deg)`;
      }
      if (dioKing) {
        const kX = 110 - strike * 108;
        dioKing.style.opacity = clamp01(strike * 1.3).toFixed(3);
        dioKing.style.transform = `translate3d(${kX.toFixed(1)}%, 0, 0) rotate(${(6 - strike * 6).toFixed(1)}deg)`;
      }

      // 4 Headline Stats settle in as hanging heraldic shields
      const shields = document.querySelectorAll("#strip .shield");
      shields.forEach((sh, i) => {
        const shP = clamp01((gp - (0.62 + i * 0.05)) / 0.16);
        const yOff = (1 - shP) * 18;
        const swing = (1 - shP) * (i % 2 === 0 ? -6 : 6);
        sh.style.opacity = (0.28 + shP * 0.72).toFixed(3);
        sh.style.transform = `translate3d(0, ${yOff.toFixed(1)}px, 0) rotate(${swing.toFixed(1)}deg)`;
      });
    }

    // 5. Transition I -> II: Real WebGL2 Page Curl (or CSS 3D fallback) + Hall Unfold
    if (curlSec) {
      const r = curlSec.getBoundingClientRect();
      const inView = r.top <= 4 && r.bottom >= window.innerHeight - 4;
      const cp = sectionProgress(curlSec);
      const glUsed = gl && inView ? gl.renderPageCurl(cp) : (gl && gl.renderPageCurl(0), false);

      // Unfold Chapter II's vermilion hall upward from the gutter as the page lands
      if (curlUnder) {
        const unfold = clamp01((cp - 0.25) / 0.75);
        const tiltX = (1 - unfold) * 18;
        const sc = 0.94 + unfold * 0.06;
        curlUnder.style.transform = `perspective(1100px) rotateX(${tiltX.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      }

      // CSS fallback when WebGL2 is off; hide fallback sheet whenever WebGL2 renders
      if (curlCssSheet) {
        if (glUsed) {
          curlCssSheet.style.opacity = "0";
        } else {
          curlCssSheet.style.transform = `rotateY(${(-cp * 115).toFixed(2)}deg)`;
          curlCssSheet.style.opacity = String(1 - clamp01((cp - 0.8) / 0.2));
        }
      }
    }


    // 6. Transition II -> III: Ink Flood from mated king's real square
    if (inkSec) {
      const ir = inkSec.getBoundingClientRect();
      const inkInView = ir.top <= 4 && ir.bottom >= window.innerHeight - 4;
      const ip = sectionProgress(inkSec);
      const origin = chess && chess.getMatedKingNorm ? chess.getMatedKingNorm() : { x: 0.68, y: 0.25 };
      const inkGlUsed = gl && inkInView ? gl.renderInkFlood(ip, origin.x, origin.y) : (gl && !inkInView && ip <= 0 ? false : false);
      if (gl && !inkInView) {
        // Ensure ink shader doesn't linger off-screen
        if (ir.bottom < 0 || ir.top > window.innerHeight) gl.renderInkFlood(0, origin.x, origin.y);
      }

      if (inkUnder) {
        const rev = clamp01((ip - 0.52) / 0.42);
        inkUnder.style.opacity = String(0.15 + rev * 0.85);
        inkUnder.style.transform = `translate3d(0, ${((1 - rev) * 20).toFixed(1)}px, 0)`;
      }

      if (inkCssBlob) {
        if (inkGlUsed) {
          inkCssBlob.style.opacity = "0";
        } else {
          const flood = clamp01(ip / 0.55);
          const drain = clamp01((ip - 0.58) / 0.42);
          const sc = 0.08 + flood * 2.6;
          inkCssBlob.style.left = (origin.x * 100).toFixed(1) + "%";
          inkCssBlob.style.top = (origin.y * 100).toFixed(1) + "%";
          inkCssBlob.style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
          inkCssBlob.style.opacity = String(Math.max(0, (flood > 0.01 ? 0.94 : 0) * (1 - drain)));
        }
      }
    }


    // 7. Chapter III: Owl quill tilt & heraldic pennant unfurl on scroll
    if (recordSec) {
      const rr = recordSec.getBoundingClientRect();
      const vh = window.innerHeight;
      const inView = rr.top < vh && rr.bottom > 0;
      if (inView) {
        const rp = clamp01((vh - rr.top) / (vh * 0.85));
        if (owlScribe) {
          const tilt = Math.sin(rp * Math.PI * 3) * 2.2;
          owlScribe.style.transform = `translate3d(0, ${((1 - rp) * 10).toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
        }
        recordSec.querySelectorAll(".pennant-flag").forEach((flag, idx) => {
          const fr = flag.getBoundingClientRect();
          const fp = clamp01((vh - fr.top) / (vh * 0.45));
          const scale = Math.max(0.18, fp);
          flag.style.transform = `scaleX(${scale.toFixed(3)})`;
        });
      }
    }

    // 8. Transition III -> IV: Crease Unfold (3 panels down x 2 across) + wet ink roads
    if (creaseSec) {
      const cp = sectionProgress(creaseSec);
      creasePanels.forEach((panel, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const delay = row * 0.14 + col * 0.08;
        const lp = clamp01((cp - delay) / 0.52);
        const foldX = (1 - lp) * (row === 0 ? -78 : row === 2 ? 78 : -32);
        const foldY = (1 - lp) * (col === 0 ? -62 : 62);
        panel.style.transform = `perspective(900px) rotateX(${foldX.toFixed(1)}deg) rotateY(${foldY.toFixed(1)}deg)`;
        panel.style.opacity = String(1 - clamp01((cp - 0.62) / 0.32));
      });
      if (creaseRoads) {
        const roadP = clamp01((cp - 0.18) / 0.72);
        creaseRoads.style.strokeDashoffset = String(((1 - roadP) * 900).toFixed(1));
        creaseRoads.style.opacity = String(roadP > 0.02 ? 0.92 : 0);
      }
      if (creaseUnder) {
        const rev = clamp01((cp - 0.48) / 0.42);
        creaseUnder.style.opacity = String(0.12 + rev * 0.88);
        creaseUnder.style.transform = `scale(${(0.92 + rev * 0.08).toFixed(3)})`;
      }
    }

    // 9. Chapter IV: Illustrated Map terrain parallax along the road
    if (mapSec && mapBackdrop) {
      const mr = mapSec.getBoundingClientRect();
      const vh = window.innerHeight;
      if (mr.top < vh && mr.bottom > 0) {
        const mp = clamp01((vh - mr.top) / (mr.height + vh));
        const shiftY = (mp - 0.5) * -90;
        mapBackdrop.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(1.08)`;
      }
    }

    // 10. Transition IV -> V: Loom Weave (WebGL2 + CSS woven curtain fallback)
    if (loomSec) {
      const lr = loomSec.getBoundingClientRect();
      const loomInView = lr.top <= 4 && lr.bottom >= window.innerHeight - 4;
      const lp = sectionProgress(loomSec);
      const loomGlUsed = gl && loomInView ? gl.renderLoomWeave(lp) : false;
      if (gl && !loomInView && (lr.bottom < 0 || lr.top > window.innerHeight)) {
        gl.renderLoomWeave(0);
      }
      if (loomUnder) {
        const rev = clamp01((lp - 0.42) / 0.45);
        loomUnder.style.opacity = String(0.15 + rev * 0.85);
        loomUnder.style.transform = `translate3d(0, ${((1 - rev) * 18).toFixed(1)}px, 0)`;
      }
      if (loomCssCurtain) {
        if (loomGlUsed) {
          loomCssCurtain.style.opacity = "0";
        } else {
          const weave = clamp01(lp / 0.82);
          const fade = 1 - clamp01((lp - 0.82) / 0.18);
          loomCssCurtain.style.opacity = String(fade);
          loomCssCurtain.style.clipPath = `inset(0 0 ${((1 - weave) * 100).toFixed(1)}% 0)`;
          if (loomShuttle) {
            const row = Math.floor(weave * 12);
            const sx = row % 2 === 0 ? (weave * 12 - row) * 100 : (1 - (weave * 12 - row)) * 100;
            loomShuttle.style.left = sx.toFixed(1) + "%";
            loomShuttle.style.top = (weave * 100).toFixed(1) + "%";
          }
        }
      }
    }

    // 11. Colophon: gold cord winds around & hot vermilion wax takes the RM seal
    if (colophonSec) {
      const cr = colophonSec.getBoundingClientRect();
      const vh = window.innerHeight;
      if (cr.top < vh) {
        const cp = clamp01((vh - cr.top) / (vh * 0.65));
        if (colophonCord) {
          colophonCord.style.transform = `scaleX(${cp.toFixed(3)})`;
        }
        if (colophonSeal) {
          const stamped = cp > 0.45;
          colophonSeal.classList.toggle("seal-stamped", stamped);
        }
      }
    }


    // 12. Margin creatures subtle scroll bob
    creatures.forEach((el, idx) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) {
        const p = clamp01((window.innerHeight - r.top) / (window.innerHeight + r.height));
        const bob = Math.sin(p * Math.PI * 2 + idx) * 6;
        const rot = Math.cos(p * Math.PI * 2 + idx) * 4;
        el.style.setProperty("--c-bob", bob.toFixed(1) + "px");
        el.style.setProperty("--c-rot", rot.toFixed(1) + "deg");
      }
    });

    const workMs = performance.now() - frameStart;
    if (workMs > 38) {
      slowFrames++;
      if (slowFrames >= 12 && gl && gl.isReady()) {
        gl.disable();
      }
    }
  }

  function requestUpdate() {
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(update);
    }
  }

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate, { passive: true });
  requestUpdate();

  return { requestUpdate };
}
