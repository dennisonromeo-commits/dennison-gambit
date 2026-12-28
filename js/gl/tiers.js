// js/gl/tiers.js — Quality tier selection (?tier=supreme|high|light|still)
// and real frame-cadence automatic stepping (step down after 1s slow, step up at most once).

export const TIER_CONFIG = {
  supreme: { name: "supreme", dprCap: 2.0, webgl: true,  embersScale: 1.0, still: false },
  high:    { name: "high",    dprCap: 1.5, webgl: true,  embersScale: 0.5, still: false },
  light:   { name: "light",   dprCap: 1.0, webgl: false, embersScale: 0.0, still: false },
  still:   { name: "still",   dprCap: 1.0, webgl: false, embersScale: 0.0, still: true  },
};

const VALID_TIERS = new Set(Object.keys(TIER_CONFIG));

export function resolveInitialTier() {
  const params = new URLSearchParams(window.location.search);
  const requested = (params.get("tier") || "").toLowerCase().trim();
  if (VALID_TIERS.has(requested)) {
    return { tier: requested, locked: true };
  }
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    return { tier: "still", locked: false };
  }
  return { tier: "supreme", locked: false };
}

export function createTierMonitor({ initialTier, locked = false, onChange }) {
  let current = VALID_TIERS.has(initialTier) ? initialTier : "supreme";
  let slowAccumMs = 0;
  let fastAccumMs = 0;
  let steppedUpOnce = false;

  function applyTier(next, reason = "auto") {
    if (!VALID_TIERS.has(next) || next === current) return;
    current = next;
    slowAccumMs = 0;
    fastAccumMs = 0;
    document.documentElement.dataset.tier = current;
    if (typeof onChange === "function") onChange(TIER_CONFIG[current], reason);
  }

  document.documentElement.dataset.tier = current;

  function recordFrameInterval(dtMs) {
    if (locked || current === "still" || current === "light") return;
    // Ignore tab-switch pauses (> 250ms)
    if (dtMs <= 0 || dtMs > 250) return;

    if (dtMs > 36) {
      slowAccumMs += dtMs;
      fastAccumMs = 0;
      if (slowAccumMs >= 1000) {
        if (current === "supreme") applyTier("high", "slow-frames");
        else if (current === "high") applyTier("light", "slow-frames");
      }
    } else if (dtMs < 18.5) {
      fastAccumMs += dtMs;
      slowAccumMs = Math.max(0, slowAccumMs - dtMs * 0.5);
      if (!steppedUpOnce && current === "high" && fastAccumMs >= 2000) {
        steppedUpOnce = true;
        applyTier("supreme", "fast-frames");
      }
    }
  }

  return {
    getTier: () => current,
    getConfig: () => TIER_CONFIG[current],
    isLocked: () => locked,
    setTier: (t) => applyTier(t, "manual"),
    recordFrameInterval,
  };
}
