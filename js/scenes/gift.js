// js/scenes/gift.js — Chapter I cut-paper diorama, 1.e4 -> 6.Nxf7!! board,
// and Transition I -> II page curl into Chapter II.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createGiftScene({ chess, gl } = {}) {
  const el = document.getElementById("gift");
  const dioSky = document.getElementById("dio-sky");
  const dioCastleFar = document.getElementById("dio-castle-far");
  const dioCastleNear = document.getElementById("dio-castle-near");
  const bannerL = document.querySelector(".banner-l");
  const bannerR = document.querySelector(".banner-r");
  const dioComet = document.getElementById("dio-comet");
  const dioHorse = document.getElementById("dio-horse");
  const dioKing = document.getElementById("dio-king");
  const heroImpact = document.getElementById("hero-impact");
  const shields = Array.from(document.querySelectorAll("#strip .shield"));

  // Build 14 gold-leaf spark flakes for 6.Nxf7!! impact
  const sparksWrap = document.getElementById("dio-sparks");
  const sparkData = [];
  if (sparksWrap) {
    sparksWrap.innerHTML = "";
    for (let i = 0; i < 14; i++) {
      const sp = document.createElement("span");
      sp.className = "spark";
      sparksWrap.appendChild(sp);
      const angle = (i / 14) * Math.PI * 2 + (i % 2) * 0.18;
      const dist = 54 + (i % 4) * 28;
      sparkData.push({ el: sp, dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist, rot: (i * 47) % 360 });
    }
  }

  let latestProgress = 0;

  return {
    id: "gift",
    el,
    getProgress: () => latestProgress,
    enter() {},
    update(gp, ctx) {
      latestProgress = gp;

      const moveP = clamp01(gp / 0.76);
      const ply = Math.min(11, Math.max(1, Math.round(1 + moveP * 10)));
      if (chess) chess.setHeroPly(ply);

      const strike = clamp01((gp - 0.70) / 0.22);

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

      const banY = (1 - clamp01(gp / 0.55)) * 100;
      const banT = `translate3d(0, ${banY.toFixed(1)}%, 0)`;
      if (bannerL) bannerL.style.transform = banT;
      if (bannerR) bannerR.style.transform = banT;

      if (dioComet) {
        const cP = clamp01(gp / 0.76);
        const cx = -cP * (ctx.vw * 0.28);
        const cy = cP * (ctx.vh * 0.28);
        const cScale = 0.22 + cP * 1.1;
        const cAlpha = cP > 0.02 ? (1 - strike * 0.75) : 0;
        dioComet.style.opacity = cAlpha.toFixed(3);
        dioComet.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) rotate(-32deg) scale(${cScale.toFixed(3)})`;
      }

      if (heroImpact) {
        const ringAlpha = strike > 0.01 ? Math.sin(strike * Math.PI) : 0;
        const ringScale = 0.35 + strike * 1.75;
        heroImpact.style.opacity = ringAlpha.toFixed(3);
        heroImpact.style.transform = `translate(-50%, -50%) scale(${ringScale.toFixed(3)})`;
      }
      for (let i = 0; i < sparkData.length; i++) {
        const sp = sparkData[i];
        const sAlpha = strike > 0.02 ? Math.sin(strike * Math.PI) : 0;
        const tx = sp.dx * strike;
        const ty = sp.dy * strike;
        sp.el.style.opacity = sAlpha.toFixed(3);
        sp.el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${(sp.rot + strike * 180).toFixed(0)}deg) scale(${(0.5 + strike * 0.8).toFixed(2)})`;
      }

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

      for (let i = 0; i < shields.length; i++) {
        const sh = shields[i];
        const shP = clamp01((gp - (0.62 + i * 0.05)) / 0.16);
        const yOff = (1 - shP) * 18;
        const swing = (1 - shP) * (i % 2 === 0 ? -6 : 6);
        sh.style.opacity = (0.28 + shP * 0.72).toFixed(3);
        sh.style.transform = `translate3d(0, ${yOff.toFixed(1)}px, 0) rotate(${swing.toFixed(1)}deg)`;
      }
    },
    exit() {},
    still() {
      if (chess) chess.setHeroPly(11);
      if (dioHorse) { dioHorse.style.opacity = "1"; dioHorse.style.transform = "translate3d(2%, 0, 0)"; }
      if (dioKing) { dioKing.style.opacity = "1"; dioKing.style.transform = "translate3d(2%, 0, 0)"; }
      for (const sh of shields) { sh.style.opacity = "1"; sh.style.transform = "none"; }
    },
  };
}

export function createCurlScene({ gl } = {}) {
  const el = document.getElementById("curl-stage");
  const curlUnder = document.querySelector(".curl-under");
  const curlCssSheet = document.getElementById("curl-css-sheet");

  return {
    id: "curl",
    el,
    enter() {},
    update(cp, ctx) {
      const active = !!(gl && ctx.pinInView && cp > 0.001 && cp < 0.999);
      const glUsed = gl ? gl.setPassState("curl", { active, progress: cp }) : false;

      if (curlUnder) {
        const unfold = clamp01((cp - 0.25) / 0.75);
        const tiltX = (1 - unfold) * 18;
        const sc = 0.94 + unfold * 0.06;
        curlUnder.style.transform = `perspective(1100px) rotateX(${tiltX.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      }

      if (curlCssSheet) {
        if (glUsed) {
          curlCssSheet.style.opacity = "0";
        } else {
          curlCssSheet.style.transform = `rotateY(${(-cp * 115).toFixed(2)}deg)`;
          curlCssSheet.style.opacity = (1 - clamp01((cp - 0.8) / 0.2)).toFixed(3);
        }
      }
    },
    exit() {
      if (gl) gl.setPassState("curl", { active: false, progress: 0 });
    },
    still() {
      if (gl) gl.setPassState("curl", { active: false, progress: 0 });
      if (curlCssSheet) curlCssSheet.style.opacity = "0";
      if (curlUnder) curlUnder.style.transform = "none";
    },
  };
}
