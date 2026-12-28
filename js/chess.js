// js/chess.js — Pure chess logic & chessground boards + board theatrics hooks.
// Independent of scenes/WebGL so chess always works even if theatrics fail.

import { Chessground } from "../vendor/chessground/chessground.min.js";
import { Chess } from "../vendor/chessjs/chess.js";

const $ = (id) => document.getElementById(id);
const keyOf = (fen) => fen.split(" ").slice(0, 4).join(" ");
const SEALS_KEY = "romeos-mate-seals-v1";
const SVG_NS = "http://www.w3.org/2000/svg";

// Bug 1 fix: ALWAYS read side to move from the FEN so the checked/mated king glows!
export function turnFromFen(fen) {
  return fen.split(" ")[1] === "w" ? "white" : "black";
}

function sqToCoords(sq) {
  const f = sq.charCodeAt(0) - 97; // 0..7 (a..h)
  const r = parseInt(sq[1], 10) - 1; // 0..7 (1..8)
  return { f, r, x: f * 100 + 50, y: (7 - r) * 100 + 50 };
}

// Compute exact attacking ray(s) from checking piece(s) to the checked king from live FEN
export function computeCheckBeams(fen) {
  const c = new Chess(fen);
  const turn = c.turn();
  const board = c.board();
  let kf = -1, kr = -1, kingSq = "f7";
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const p = board[row][col];
      if (p && p.type === "k" && p.color === turn) {
        kf = col;
        kr = 7 - row;
        kingSq = p.square;
      }
    }
  }
  const inCheck = c.inCheck();
  const isMate = c.isCheckmate();
  if (!inCheck || kf < 0) return { inCheck: false, isMate: false, kingSq, beams: [] };

  function pathClear(f0, r0, f1, r1) {
    const sf = Math.sign(f1 - f0);
    const sr = Math.sign(r1 - r0);
    let f = f0 + sf, r = r0 + sr;
    while (f !== f1 || r !== r1) {
      if (board[7 - r][f]) return false;
      f += sf;
      r += sr;
    }
    return true;
  }

  const beams = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const p = board[row][col];
      if (!p || p.color === turn) continue;
      const f = col, r = 7 - row;
      const df = kf - f, dr = kr - r;
      const adf = Math.abs(df), adr = Math.abs(dr);
      let attacks = false;
      if (p.type === "p") {
        const dir = p.color === "w" ? 1 : -1;
        attacks = adf === 1 && dr === dir;
      } else if (p.type === "n") {
        attacks = (adf === 1 && adr === 2) || (adf === 2 && adr === 1);
      } else if (p.type === "b") {
        attacks = adf === adr && adf > 0 && pathClear(f, r, kf, kr);
      } else if (p.type === "r") {
        attacks = (df === 0 || dr === 0) && (adf + adr > 0) && pathClear(f, r, kf, kr);
      } else if (p.type === "q") {
        attacks = ((adf === adr) || df === 0 || dr === 0) && (adf + adr > 0) && pathClear(f, r, kf, kr);
      }
      if (attacks) {
        beams.push({ from: p.square, to: kingSq, piece: p.type });
      }
    }
  }
  return { inCheck, isMate, kingSq, beams };
}

// Compute every square visited by Black's King across a game's SAN moves (for "The Long Walk")
export function kingWalkSquares(san) {
  const c = new Chess();
  const visited = ["e8"];
  for (const s of san) {
    const m = c.move(s);
    if (m.color === "b" && m.piece === "k") {
      visited.push(m.to);
    }
  }
  return visited;
}

export function positions(san) {
  const c = new Chess();
  const out = [{ fen: c.fen(), lastMove: undefined, check: false, san: null, captured: false }];
  for (const s of san) {
    const m = c.move(s);
    out.push({
      fen: c.fen(),
      lastMove: [m.from, m.to],
      check: c.inCheck(),
      san: m.san,
      captured: Boolean(m.captured),
    });
  }
  return out;
}

function moveLabel(ply) {
  const n = Math.floor(ply / 2) + 1;
  return ply % 2 === 0 ? n + "." : n + "...";
}

function renderMoves(el, san, cur, onJump) {
  el.innerHTML = "";
  san.forEach((s, i) => {
    if (i % 2 === 0 || i === 0) {
      const num = document.createElement("span");
      num.className = "num";
      num.textContent = moveLabel(i);
      el.appendChild(num);
    }
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = s;
    b.dataset.p = String(i + 1);
    if (/^Nxf7/.test(s)) b.classList.add("sac");
    if (s.endsWith("#")) b.classList.add("mate");
    if (i + 1 === cur) b.classList.add("cur");
    b.addEventListener("click", () => onJump(i + 1));
    el.appendChild(b);
  });
}

function withViewTransition(fn) {
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof document.startViewTransition === "function" && !reduced) {
    try {
      const vt = document.startViewTransition(fn);
      if (vt) {
        if (vt.ready && typeof vt.ready.catch === "function") vt.ready.catch(() => {});
        if (vt.finished && typeof vt.finished.catch === "function") vt.finished.catch(() => {});
        if (vt.updateCallbackDone && typeof vt.updateCallbackDone.catch === "function") vt.updateCallbackDone.catch(() => {});
      }
      return;
    } catch (_) {}
  }
  fn();
}

function tryVibrate(pattern) {
  try {
    if (navigator && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch (_) {}
}

function loadSeals() {
  try {
    const raw = localStorage.getItem(SEALS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((k) => k === "g6" || k === "ke6" || k === "kf6") : []);
  } catch (_) {
    return new Set();
  }
}

function saveSeals(set) {
  try {
    localStorage.setItem(SEALS_KEY, JSON.stringify(Array.from(set)));
  } catch (_) {}
}

const HERO_MOVES = ["e4", "c6", "Nf3", "d5", "d3", "dxe4", "Ng5", "exd3", "Bxd3", "h6", "Nxf7"];

const HERO_CAPTIONS = {
  0: "The starting position. White opens the tale.",
  1: "1.e4 — The king’s pawn steps forward.",
  2: "1...c6 — Black answers with the Caro-Kann.",
  3: "2.Nf3 — The white warhorse prepares.",
  4: "2...d5 — Black strikes the center.",
  5: "3.d3 — The Intercontinental Ballistic Missile Variation.",
  6: "3...dxe4 — Black takes the bait.",
  7: "4.Ng5 — The warhorse leaps toward the kingside.",
  8: "4...exd3 — Black takes again.",
  9: "5.Bxd3 — The bishop takes aim at g6.",
  10: "5...h6 — Black challenges the knight.",
  11: "6.Nxf7!! — The knight lands on f7. Black to move.",
};

const OPENING_NOTES = {
  0: "The starting position. White opens with the king pawn.",
  1: "1.e4.",
  2: "1...c6. The Caro-Kann.",
  3: "2.Nf3. Preparing the ICBM setup.",
  4: "2...d5. Black strikes in the center.",
  5: "3.d3. The Intercontinental Ballistic Missile Variation.",
  6: "3...dxe4.",
  7: "4.Ng5. The knight heads for the kingside.",
  8: "4...exd3.",
  9: "5.Bxd3. The bishop takes aim at g6.",
  10: "5...h6. Black hits the knight on g5.",
  11: "6.Nxf7!! The Caro-Kann ICBM sacrifice. The knight offers itself on f7.",
  12: "6...Kxf7. Black accepts with the king.",
  13: "7.Qh5+. Romeo’s Mate. Black has three legal moves: g6, Ke6, and Kf6. Every one is forced mate.",
};

const LINE_NOTES = {
  g6: {
    14: "7...g6. The pawn tries to block the check.",
    15: "8.Qxg6#. The queen takes on g6, defended by the bishop on d3. Checkmate.",
  },
  ke6: {
    14: "7...Ke6. The king steps forward.",
    15: "8.Qf5+. The queen drives the king toward d6.",
    16: "8...Kd6.",
    17: "9.Bf4+. The dark-squared bishop joins in.",
    18: "9...e5. Black blocks the bishop's diagonal.",
    19: "10.Qxe5+. The queen removes the block with check.",
    20: "10...Kd7.",
    21: "11.Bf5#. The light-squared bishop mates. The queen covers d6 and e6, the bishop covers e6 and d7.",
  },
  kf6: {
    14: "7...Kf6. The king walks up the board.",
    15: "8.Qg6+. The queen drives the king to e5.",
    16: "8...Ke5.",
    17: "9.Bf4+. The bishop checks again.",
    18: "9...Kd5. The main defense. Kd4 and Kxf4 are also forced mates.",
    19: "10.Qe4+. The king is pushed to c5.",
    20: "10...Kc5.",
    21: "11.Qc4+. The queen closes in.",
    22: "11...Kb6.",
    23: "12.Qb4#. Checkmate on the queenside.",
  },
};

function destsFor(chess, color) {
  const dests = new Map();
  if (chess.turn() !== color) return dests;
  for (const m of chess.moves({ verbose: true })) {
    if (!dests.has(m.from)) dests.set(m.from, []);
    dests.get(m.from).push(m.to);
  }
  return dests;
}

export function initChess(DATA, hooks = {}) {
  let activeBoard = "main";
  let lastMatedSquare = "f7";
  const earnedSeals = loadSeals();

  /* ---------------- Board FX Renderer (Dust, Gold Beams, Cracks, Wax Stamp) ---------------- */
  const mainFrame = $("main-frame");
  const mainFx = $("main-fx");
  const mateStamp = $("mate-stamp");
  let lastDrawnFen = "";

  function renderMainFx(ps, triggerEffects) {
    if (!mainFx || !mainFrame) return;
    const info = computeCheckBeams(ps.fen);
    mainFx.innerHTML = "";

    // 1. Piece landing dust puff on move change
    if (triggerEffects && ps.lastMove && ps.fen !== lastDrawnFen) {
      const dest = sqToCoords(ps.lastMove[1]);
      const g = document.createElementNS(SVG_NS, "g");
      g.setAttribute("class", "fx-dust");
      const ring = document.createElementNS(SVG_NS, "circle");
      ring.setAttribute("cx", String(dest.x));
      ring.setAttribute("cy", String(dest.y));
      ring.setAttribute("r", "34");
      ring.setAttribute("class", "dust-ring");
      g.appendChild(ring);
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        const dot = document.createElementNS(SVG_NS, "circle");
        dot.setAttribute("cx", String(dest.x + Math.cos(ang) * 28));
        dot.setAttribute("cy", String(dest.y + Math.sin(ang) * 28));
        dot.setAttribute("r", "7");
        dot.setAttribute("class", "dust-mote");
        g.appendChild(dot);
      }
      mainFx.appendChild(g);
    }

    // 2. Computed gold attack beam(s) along the actual attacking ray
    if (info.inCheck && info.beams.length > 0) {
      const defs = document.createElementNS(SVG_NS, "defs");
      defs.innerHTML =
        '<linearGradient id="goldBeamGrad" x1="0%" y1="0%" x2="100%" y2="0%">' +
        '<stop offset="0%" stop-color="#FFF5C4" stop-opacity="0.95"/>' +
        '<stop offset="50%" stop-color="#F0B02E" stop-opacity="0.95"/>' +
        '<stop offset="100%" stop-color="#E2401F" stop-opacity="0.95"/>' +
        "</linearGradient>";
      mainFx.appendChild(defs);

      for (const b of info.beams) {
        const p1 = sqToCoords(b.from);
        const p2 = sqToCoords(b.to);
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const dist = Math.hypot(dx, dy) || 1;
        // Stop beam at the outer halo around the king so the king piece stays 100% visible
        const trimStart = Math.min(26, dist * 0.25);
        const trimEnd = Math.min(42, dist * 0.45);
        const x1 = p1.x + (dx / dist) * trimStart;
        const y1 = p1.y + (dy / dist) * trimStart;
        const x2 = p2.x - (dx / dist) * trimEnd;
        const y2 = p2.y - (dy / dist) * trimEnd;

        // Outer glow ray
        const glow = document.createElementNS(SVG_NS, "line");
        glow.setAttribute("x1", x1.toFixed(1));
        glow.setAttribute("y1", y1.toFixed(1));
        glow.setAttribute("x2", x2.toFixed(1));
        glow.setAttribute("y2", y2.toFixed(1));
        glow.setAttribute("class", info.isMate ? "gold-beam-glow beam-locked" : "gold-beam-glow");
        mainFx.appendChild(glow);

        // Inner bright gold shaft
        const shaft = document.createElementNS(SVG_NS, "line");
        shaft.setAttribute("x1", x1.toFixed(1));
        shaft.setAttribute("y1", y1.toFixed(1));
        shaft.setAttribute("x2", x2.toFixed(1));
        shaft.setAttribute("y2", y2.toFixed(1));
        shaft.setAttribute("class", info.isMate ? "gold-beam-core beam-locked" : "gold-beam-core");
        mainFx.appendChild(shaft);

        // Hollow halo ring around the king so the piece is never obscured
        const flare = document.createElementNS(SVG_NS, "circle");
        flare.setAttribute("cx", String(p2.x));
        flare.setAttribute("cy", String(p2.y));
        flare.setAttribute("r", info.isMate ? "43" : "38");
        flare.setAttribute("class", info.isMate ? "beam-flare beam-locked" : "beam-flare");
        mainFx.appendChild(flare);
      }
    }

    // 3. Checkmate event: fracture the square perimeter around the king & stamp vermilion wax outside the board
    if (info.isMate) {
      lastMatedSquare = info.kingSq;
      const k = sqToCoords(info.kingSq);
      const crack = document.createElementNS(SVG_NS, "path");
      crack.setAttribute(
        "d",
        `M ${k.x - 34} ${k.y - 26} L ${k.x - 48} ${k.y - 44} M ${k.x + 34} ${k.y - 26} L ${k.x + 48} ${k.y - 42} M ${k.x + 32} ${k.y + 30} L ${k.x + 47} ${k.y + 46} M ${k.x - 32} ${k.y + 30} L ${k.x - 47} ${k.y + 45} M ${k.x - 42} ${k.y - 6} L ${k.x - 50} ${k.y + 8} M ${k.x + 42} ${k.y + 6} L ${k.x + 50} ${k.y - 10}`
      );
      crack.setAttribute("class", "mate-crack");
      mainFx.appendChild(crack);

      mainFrame.classList.add("mate-active");
      if (mateStamp) mateStamp.classList.add("stamped");

      if (triggerEffects && ps.fen !== lastDrawnFen) {
        tryVibrate([30, 40, 60]);
        if (hooks.onMate) hooks.onMate();
      }
    } else {
      mainFrame.classList.remove("mate-active");
      if (mateStamp) mateStamp.classList.remove("stamped");
      if (triggerEffects && ps.fen !== lastDrawnFen) {
        if (ps.captured) {
          tryVibrate([18]);
          if (hooks.onCapture) hooks.onCapture();
        } else if (ps.lastMove && hooks.onMove) {
          hooks.onMove(info.inCheck);
        }
      }
    }

    lastDrawnFen = ps.fen;
  }

  function renderSeals() {
    const tray = $("seals-tray");
    if (tray) {
      tray.querySelectorAll(".seal-slot").forEach((slot) => {
        const key = slot.dataset.seal;
        const on = earnedSeals.has(key);
        slot.classList.toggle("earned", on);
      });
    }
    const stocks = $("stocks-illumination");
    if (stocks) {
      const allThree = earnedSeals.has("g6") && earnedSeals.has("ke6") && earnedSeals.has("kf6");
      stocks.hidden = !allThree;
    }
  }

  function awardSeal(doorId) {
    if (!doorId || (doorId !== "g6" && doorId !== "ke6" && doorId !== "kf6")) return;
    earnedSeals.add(doorId);
    saveSeals(earnedSeals);
    renderSeals();
  }

  function triggerSaffronSpill() {
    if (!mainFrame) return;
    mainFrame.classList.remove("saffron-spill");
    void mainFrame.offsetWidth;
    mainFrame.classList.add("saffron-spill");
  }

  /* ---------------- Hero board (Chapter I live scrubbing) ---------------- */
  const heroPos = positions(HERO_MOVES);
  let heroPly = heroPos.length - 1;
  const heroCg = Chessground($("hero-board"), {
    orientation: "white",
    coordinates: true,
    viewOnly: true,
    animation: { enabled: true, duration: 220 },
    highlight: { lastMove: true, check: true },
    drawable: { enabled: false, visible: false },
  });

  function setHeroPly(ply) {
    const clamped = Math.max(0, Math.min(heroPos.length - 1, ply));
    if (clamped === heroPly && heroCg.state.fen) return clamped;
    heroPly = clamped;
    const ps = heroPos[heroPly];
    heroCg.set({
      fen: ps.fen,
      lastMove: ps.lastMove,
      check: ps.check,
      turnColor: turnFromFen(ps.fen),
      viewOnly: true,
    });
    const cap = $("hero-caption");
    if (cap) {
      if (heroPly === 11) {
        cap.innerHTML = '<span class="moves sac">6.Nxf7!!</span> The knight lands on f7. Black to move.';
      } else {
        cap.textContent = HERO_CAPTIONS[heroPly] || "";
      }
    }
    return heroPly;
  }
  heroPly = -1;
  setHeroPly(heroPos.length - 1);

  /* ---------------- Main interactive board (Chapter II) ---------------- */
  const main = {
    cg: Chessground($("main-board"), {
      orientation: "white",
      coordinates: true,
      viewOnly: false,
      animation: { enabled: true, duration: 200 },
      highlight: { lastMove: true, check: true },
      drawable: { enabled: false, visible: false },
    }),
    mode: "explore",
    line: "g6",
    pos: [],
    san: [],
    p: 0,
    timer: null,
    playChess: null,
    playSan: [],
    playPos: [],
    playP: 0,
    busy: false,
  };

  function stopAuto() {
    if (main.timer) {
      clearInterval(main.timer);
      main.timer = null;
      $("btn-play").textContent = "Play";
    }
  }

  function exploreNote() {
    const p = main.p;
    const ln = LINE_NOTES[main.line];
    if (ln && ln[p]) return ln[p];
    return OPENING_NOTES[p] || "";
  }

  function drawExplore(triggerFx = true) {
    const ps = main.pos[main.p];
    main.cg.set({
      fen: ps.fen,
      lastMove: ps.lastMove,
      check: ps.check,
      turnColor: turnFromFen(ps.fen),
      viewOnly: true,
      movable: { color: undefined, dests: new Map() },
    });
    renderMainFx(ps, triggerFx);

    const last = main.p === main.san.length;
    const sanNow = ps.san || "";
    if (last && sanNow.endsWith("#")) {
      $("status").textContent = "Checkmate";
      $("status").className = "status mate";
    } else {
      $("status").className = "status";
      $("status").textContent = main.p === 0 ? "Start" : "Move " + main.p + " of " + main.san.length;
    }
    $("comment").textContent = exploreNote();
    renderMoves($("movelist"), main.san, main.p, (p) => {
      activeBoard = "main";
      stopAuto();
      main.p = p;
      drawExplore(true);
    });
    $("btn-prev").disabled = $("btn-start").disabled = main.p === 0;
    $("btn-next").disabled = $("btn-end").disabled = last;
  }

  function loadLine(id, animateDoor = false) {
    const apply = () => {
      stopAuto();
      main.line = id;
      const ln = DATA.lines.find((l) => l.id === id);
      main.san = ln.moves;
      main.pos = positions(ln.moves);
      main.p = 0;
      document.querySelectorAll(".tab").forEach((t) => {
        const on = t.dataset.line === id;
        t.classList.toggle("on", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
      drawExplore(false);
      if (animateDoor) triggerSaffronSpill();
    };
    if (animateDoor) withViewTransition(apply);
    else apply();
  }

  function playFenKey() {
    return keyOf(main.playChess.fen());
  }

  function doorFromBlackReply(sanMove) {
    if (!sanMove) return null;
    if (sanMove === "g6") return "g6";
    if (sanMove === "Ke6") return "ke6";
    if (sanMove === "Kf6") return "kf6";
    return null;
  }

  function drawPlay(triggerFx = true) {
    const ps = main.playPos[main.playP];
    const live = main.playP === main.playPos.length - 1;
    const c = main.playChess;
    const over = c.isGameOver();
    const blackTurn = live && !over && c.turn() === "b" && !main.busy;
    main.cg.set({
      fen: ps.fen,
      lastMove: ps.lastMove,
      check: ps.check,
      turnColor: turnFromFen(ps.fen),
      viewOnly: !blackTurn,
      movable: {
        free: false,
        color: blackTurn ? "black" : undefined,
        dests: blackTurn ? destsFor(c, "b") : new Map(),
        showDests: true,
        events: { after: onBlackMove },
      },
      draggable: { enabled: true },
      selectable: { enabled: true },
    });
    renderMainFx(ps, triggerFx);

    const st = $("status");
    if (c.isCheckmate() && live) {
      const blackMoves = Math.floor((main.playSan.length - 13) / 2);
      st.textContent = "Checkmate · Lasted " + blackMoves + (blackMoves === 1 ? " move" : " moves");
      st.className = "status mate";
      const door = doorFromBlackReply(main.playSan[13]);
      if (door) awardSeal(door);
    } else {
      st.className = "status";
      st.textContent = !live ? "Reviewing" : main.busy ? "White replies" : "Black to move";
    }
    renderMoves($("movelist"), main.playSan, main.playP, (p) => {
      activeBoard = "main";
      main.playP = p;
      drawPlay(true);
    });
    $("btn-prev").disabled = $("btn-start").disabled = main.playP === 0;
    $("btn-next").disabled = $("btn-end").disabled = live;
  }

  function startPlay() {
    stopAuto();
    main.busy = false;
    const c = new Chess();
    const opening = ["e4", "c6", "Nf3", "d5", "d3", "dxe4", "Ng5", "exd3", "Bxd3", "h6", "Nxf7", "Kxf7", "Qh5+"];
    const pos = [{ fen: c.fen(), lastMove: undefined, check: false, san: null, captured: false }];
    for (const s of opening) {
      const m = c.move(s);
      pos.push({ fen: c.fen(), lastMove: [m.from, m.to], check: c.inCheck(), san: m.san, captured: Boolean(m.captured) });
    }
    main.playChess = c;
    main.playSan = opening.slice();
    main.playPos = pos;
    main.playP = pos.length - 1;
    $("comment").textContent = "Your move. Every legal reply is answered by force.";
    renderSeals();
    drawPlay(false);
  }

  function onBlackMove(orig, dest) {
    activeBoard = "main";
    const c = main.playChess;
    if (main.busy || c.turn() !== "b") {
      drawPlay(false);
      return;
    }
    let mv;
    try {
      mv = c.move({ from: orig, to: dest, promotion: "q" });
    } catch (e) {
      drawPlay(false);
      return;
    }
    main.playSan.push(mv.san);
    main.playPos.push({ fen: c.fen(), lastMove: [mv.from, mv.to], check: c.inCheck(), san: mv.san, captured: Boolean(mv.captured) });
    main.playP = main.playPos.length - 1;
    if (c.isGameOver()) {
      drawPlay(true);
      return;
    }
    const node = DATA.tree.tree[playFenKey()];
    if (!node || node.turn !== "w" || !node.san) {
      $("comment").textContent = "White has no reply recorded for this position.";
      drawPlay(true);
      return;
    }
    main.busy = true;
    $("comment").textContent = "Black plays " + mv.san + ".";
    drawPlay(true);
    setTimeout(() => {
      const w = c.move(node.san);
      main.playSan.push(w.san);
      main.playPos.push({ fen: c.fen(), lastMove: [w.from, w.to], check: c.inCheck(), san: w.san, captured: Boolean(w.captured) });
      main.playP = main.playPos.length - 1;
      main.busy = false;
      if (c.isCheckmate()) {
        const blackMoves = Math.floor((main.playSan.length - 13) / 2);
        $("comment").textContent = w.san + " — Checkmate. You lasted " + blackMoves + (blackMoves === 1 ? " move" : " moves") + " after 7.Qh5+.";
      } else {
        $("comment").textContent = "White plays " + w.san + ". Your move.";
      }
      drawPlay(true);
    }, 320);
  }

  function setMode(mode) {
    withViewTransition(() => {
      activeBoard = "main";
      main.mode = mode;
      document.querySelectorAll(".mode").forEach((b) => {
        const on = b.dataset.mode === mode;
        b.classList.toggle("on", on);
        b.setAttribute("aria-selected", on ? "true" : "false");
      });
      $("explore-ui").hidden = mode !== "explore";
      $("play-ui").hidden = mode !== "play";
      $("btn-play").hidden = mode !== "explore";
      if (mainFrame) mainFrame.dataset.mode = mode;
      const boardSec = $("board");
      if (boardSec) boardSec.classList.toggle("play-dark", mode === "play");
      document.body.classList.toggle("play-black-active", mode === "play");
      if (mode === "explore") loadLine(main.line, false);
      else startPlay();
    });
  }

  function stepMain(delta) {
    if (main.mode === "explore") {
      stopAuto();
      main.p = Math.max(0, Math.min(main.san.length, main.p + delta));
      drawExplore(true);
    } else {
      main.playP = Math.max(0, Math.min(main.playPos.length - 1, main.playP + delta));
      drawPlay(true);
    }
  }

  function jumpMain(where) {
    if (main.mode === "explore") {
      stopAuto();
      main.p = where === "start" ? 0 : main.san.length;
      drawExplore(true);
    } else {
      main.playP = where === "start" ? 0 : main.playPos.length - 1;
      drawPlay(true);
    }
  }

  /* ---------------- Replay board & Victory cards (Chapter V) ---------------- */
  const rp = {
    cg: Chessground($("replay-board"), {
      orientation: "white",
      coordinates: true,
      viewOnly: true,
      animation: { enabled: true, duration: 200 },
      highlight: { lastMove: true, check: true },
      drawable: { enabled: false, visible: false },
    }),
    game: null,
    pos: [],
    p: 0,
    timer: null,
  };

  function rpStop() {
    if (rp.timer) {
      clearInterval(rp.timer);
      rp.timer = null;
      $("rp-play").textContent = "Play";
    }
  }

  function drawKingWalkSvg(svgEl, san, maxPly) {
    if (!svgEl) return;
    svgEl.innerHTML = "";
    const squares = kingWalkSquares(san.slice(0, maxPly));
    if (squares.length < 2) return;
    const pts = squares.map((sq) => sqToCoords(sq));
    const poly = document.createElementNS(SVG_NS, "polyline");
    poly.setAttribute("points", pts.map((p) => p.x + "," + p.y).join(" "));
    poly.setAttribute("class", "king-walk-thread");
    svgEl.appendChild(poly);
    pts.forEach((p, idx) => {
      // Two tiny medieval boot-print ovals per visited square
      const g = document.createElementNS(SVG_NS, "g");
      g.setAttribute("class", idx === pts.length - 1 ? "king-step step-end" : "king-step");
      const s1 = document.createElementNS(SVG_NS, "ellipse");
      s1.setAttribute("cx", String(p.x - 10));
      s1.setAttribute("cy", String(p.y + 6));
      s1.setAttribute("rx", "7");
      s1.setAttribute("ry", "10");
      const s2 = document.createElementNS(SVG_NS, "ellipse");
      s2.setAttribute("cx", String(p.x + 10));
      s2.setAttribute("cy", String(p.y - 6));
      s2.setAttribute("rx", "7");
      s2.setAttribute("ry", "10");
      g.appendChild(s1);
      g.appendChild(s2);
      svgEl.appendChild(g);
    });
  }

  let replayModalOpen = false;
  let replayHistoryPushed = false;

  function closeReplay(fromPopstate = false) {
    rpStop();
    const stage = $("replay-stage");
    if (!stage || !replayModalOpen) return;
    withViewTransition(() => {
      replayModalOpen = false;
      stage.classList.remove("modal-open");
      stage.setAttribute("aria-modal", "false");
      document.body.classList.remove("replay-modal-active");
      activeBoard = "main";
    });
    if (!fromPopstate && replayHistoryPushed) {
      replayHistoryPushed = false;
      try { history.back(); } catch (_) {}
    } else {
      replayHistoryPushed = false;
    }
  }

  function rpDraw() {
    const ps = rp.pos[rp.p];
    rp.cg.set({
      fen: ps.fen,
      lastMove: ps.lastMove,
      check: ps.check,
      turnColor: turnFromFen(ps.fen),
      viewOnly: true,
    });
    const rpFx = $("replay-fx");
    if (rp.game && /Long Walk/i.test(rp.game.title)) {
      drawKingWalkSvg(rpFx, rp.game.san, rp.p);
    } else if (rpFx) {
      rpFx.innerHTML = "";
    }
    renderMoves($("rp-movelist"), rp.game.san, rp.p, (p) => {
      activeBoard = "replay";
      rpStop();
      rp.p = p;
      rpDraw();
    });
    $("rp-prev").disabled = $("rp-start").disabled = rp.p === 0;
    $("rp-next").disabled = $("rp-end").disabled = rp.p === rp.pos.length - 1;
  }

  function rpGo(p) {
    rp.p = Math.max(0, Math.min(rp.pos.length - 1, p));
    rpDraw();
  }

  function loadGame(i, openModal) {
    const apply = () => {
      rpStop();
      const g = DATA.signatures[i];
      rp.game = g;
      rp.pos = positions(g.san);
      rp.p = rp.pos.length - 1;
      const stage = $("replay-stage");
      stage.hidden = false;
      $("rp-branch").textContent = g.branch;
      $("rp-title").textContent = g.title;
      $("rp-meta").textContent = g.date + " · " + g.platform + " · " + g.tc + " · White vs Opponent (" + g.opp + ")";
      $("rp-comment").textContent = g.note;
      document.querySelectorAll(".card").forEach((c, k) => c.classList.toggle("on", k === i));
      rpDraw();
      if (openModal) {
        activeBoard = "replay";
        replayModalOpen = true;
        stage.classList.add("modal-open");
        stage.setAttribute("aria-modal", "true");
        document.body.classList.add("replay-modal-active");
        try {
          if (!replayHistoryPushed) {
            history.pushState({ replayGame: i }, "", "#victories");
            replayHistoryPushed = true;
          }
        } catch (_) {}
      }
    };
    if (openModal) withViewTransition(apply);
    else apply();
  }

  window.addEventListener("popstate", () => {
    if (replayModalOpen) closeReplay(true);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && replayModalOpen) closeReplay(false);
  });

  const rpCloseBtn = $("rp-close");
  if (rpCloseBtn) rpCloseBtn.addEventListener("click", () => closeReplay(false));

  function fillCards() {
    const box = $("cards");
    box.innerHTML = "";
    DATA.signatures.forEach((g, i) => {
      const b = document.createElement("button");
      b.className = "card tapestry-card";
      b.type = "button";
      b.dataset.idx = String(i);
      const isLongWalk = /Long Walk/i.test(g.title);
      b.innerHTML =
        '<div class="tapestry-art" aria-hidden="true"><img src="img/art/tapestry-border.webp" alt="" width="720" height="960" loading="lazy" decoding="async"></div>' +
        '<div class="tapestry-body">' +
          '<div class="mini-wrap"><div class="mini"></div>' +
          (isLongWalk ? '<svg class="mini-walk-svg" viewBox="0 0 800 800" aria-hidden="true"></svg>' : '') +
          '</div>' +
          '<p class="branch moves">' + g.branch + "</p>" +
          "<h3>" + g.title + "</h3>" +
          '<p class="meta">' + g.date + "<br>" + g.platform + " · " + g.tc + "<br>vs Opponent (" + g.opp + ")</p>" +
          '<p class="fin moves">' + g.mate + "</p>" +
        '</div>';
      b.addEventListener("click", () => {
        activeBoard = "replay";
        loadGame(i, true);
      });
      box.appendChild(b);
      const pos = positions(g.san);
      const last = pos[pos.length - 1];
      Chessground(b.querySelector(".mini"), {
        fen: last.fen,
        orientation: "white",
        lastMove: last.lastMove,
        check: last.check,
        turnColor: turnFromFen(last.fen),
        viewOnly: true,
        coordinates: false,
        animation: { enabled: false },
        drawable: { enabled: false, visible: false },
      });
      if (isLongWalk) {
        drawKingWalkSvg(b.querySelector(".mini-walk-svg"), g.san, g.san.length);
      }
    });

    // Wire Prev / Next tapestry buttons + cloth ripple on swipe
    const tapPrev = $("tap-prev");
    const tapNext = $("tap-next");
    const tapCounter = $("tap-counter");
    let currentCard = 0;
    let rippleTimer = null;

    function updateCounter() {
      const cards = box.querySelectorAll(".card");
      if (!cards.length) return;
      const boxRect = box.getBoundingClientRect();
      const mid = boxRect.left + boxRect.width / 2;
      let best = 0, bestDist = Infinity;
      cards.forEach((c, idx) => {
        const r = c.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - mid);
        if (d < bestDist) { bestDist = d; best = idx; }
      });
      currentCard = best;
      if (tapCounter) tapCounter.textContent = (best + 1) + " / " + cards.length;
    }

    function scrollToCard(idx) {
      const cards = box.querySelectorAll(".card");
      if (!cards.length) return;
      const target = Math.max(0, Math.min(cards.length - 1, idx));
      cards[target].scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }

    if (tapPrev) tapPrev.addEventListener("click", () => scrollToCard(currentCard - 1));
    if (tapNext) tapNext.addEventListener("click", () => scrollToCard(currentCard + 1));

    let lastScrollLeft = 0;
    box.addEventListener("scroll", () => {
      updateCounter();
      const dx = box.scrollLeft - lastScrollLeft;
      lastScrollLeft = box.scrollLeft;
      const skew = Math.max(-4, Math.min(4, dx * 0.14));
      box.style.setProperty("--cloth-skew", skew.toFixed(2) + "deg");
      box.classList.add("rippling");
      clearTimeout(rippleTimer);
      rippleTimer = setTimeout(() => {
        box.style.setProperty("--cloth-skew", "0deg");
        box.classList.remove("rippling");
      }, 140);
    }, { passive: true });
    updateCounter();
  }

  // Wire controls + activeBoard tracking
  document.querySelectorAll(".tab").forEach((t) =>
    t.addEventListener("click", () => {
      activeBoard = "main";
      loadLine(t.dataset.line, true);
    })
  );
  document.querySelectorAll(".mode").forEach((b) =>
    b.addEventListener("click", () => setMode(b.dataset.mode))
  );
  $("btn-prev").addEventListener("click", () => { activeBoard = "main"; stepMain(-1); });
  $("btn-next").addEventListener("click", () => { activeBoard = "main"; stepMain(1); });
  $("btn-start").addEventListener("click", () => { activeBoard = "main"; jumpMain("start"); });
  $("btn-end").addEventListener("click", () => { activeBoard = "main"; jumpMain("end"); });
  $("btn-reset").addEventListener("click", () => {
    activeBoard = "main";
    if (main.mode === "explore") loadLine(main.line, false);
    else startPlay();
  });
  $("btn-again").addEventListener("click", () => { activeBoard = "main"; startPlay(); });
  $("btn-play").addEventListener("click", () => {
    activeBoard = "main";
    if (main.timer) { stopAuto(); return; }
    if (main.p >= main.san.length) main.p = 0;
    $("btn-play").textContent = "Pause";
    drawExplore(true);
    main.timer = setInterval(() => {
      if (main.p >= main.san.length) { stopAuto(); return; }
      main.p++;
      drawExplore(true);
      if (main.p >= main.san.length) stopAuto();
    }, 900);
  });

  $("rp-prev").addEventListener("click", () => { activeBoard = "replay"; rpStop(); rpGo(rp.p - 1); });
  $("rp-next").addEventListener("click", () => { activeBoard = "replay"; rpStop(); rpGo(rp.p + 1); });
  $("rp-start").addEventListener("click", () => { activeBoard = "replay"; rpStop(); rpGo(0); });
  $("rp-end").addEventListener("click", () => { activeBoard = "replay"; rpStop(); rpGo(rp.pos.length - 1); });
  $("rp-play").addEventListener("click", () => {
    activeBoard = "replay";
    if (rp.timer) { rpStop(); return; }
    if (rp.p >= rp.pos.length - 1) rp.p = 0;
    $("rp-play").textContent = "Pause";
    rpDraw();
    rp.timer = setInterval(() => {
      if (rp.p >= rp.pos.length - 1) { rpStop(); return; }
      rpGo(rp.p + 1);
      if (rp.p >= rp.pos.length - 1) rpStop();
    }, 800);
  });

  // Bug 5 fix: Arrow keys drive whichever board is currently active!
  document.addEventListener("keydown", (e) => {
    if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const delta = e.key === "ArrowLeft" ? -1 : 1;
    if (activeBoard === "replay" && !$("replay-stage").hidden) {
      rpStop();
      rpGo(rp.p + delta);
    } else {
      stepMain(delta);
    }
  });
  $("btn-start").addEventListener("click", () => { activeBoard = "main"; jumpMain("start"); });
  $("btn-end").addEventListener("click", () => { activeBoard = "main"; jumpMain("end"); });
  $("btn-reset").addEventListener("click", () => {
    activeBoard = "main";
    if (main.mode === "explore") loadLine(main.line, false);
    else startPlay();
  });
  $("btn-again").addEventListener("click", () => { activeBoard = "main"; startPlay(); });
  $("btn-play").addEventListener("click", () => {
    activeBoard = "main";
    if (main.timer) { stopAuto(); return; }
    if (main.p >= main.san.length) main.p = 0;
    $("btn-play").textContent = "Pause";
    drawExplore(true);
    main.timer = setInterval(() => {
      if (main.p >= main.san.length) { stopAuto(); return; }
      main.p++;
      drawExplore(true);
      if (main.p >= main.san.length) stopAuto();
    }, 900);
  });

  $("rp-prev").addEventListener("click", () => { activeBoard = "replay"; rpStop(); rpGo(rp.p - 1); });
  $("rp-next").addEventListener("click", () => { activeBoard = "replay"; rpStop(); rpGo(rp.p + 1); });
  $("rp-start").addEventListener("click", () => { activeBoard = "replay"; rpStop(); rpGo(0); });
  $("rp-end").addEventListener("click", () => { activeBoard = "replay"; rpStop(); rpGo(rp.pos.length - 1); });
  $("rp-play").addEventListener("click", () => {
    activeBoard = "replay";
    if (rp.timer) { rpStop(); return; }
    if (rp.p >= rp.pos.length - 1) rp.p = 0;
    $("rp-play").textContent = "Pause";
    rpDraw();
    rp.timer = setInterval(() => {
      if (rp.p >= rp.pos.length - 1) { rpStop(); return; }
      rpGo(rp.p + 1);
      if (rp.p >= rp.pos.length - 1) rpStop();
    }, 800);
  });

  // Bug 5 fix: Arrow keys drive whichever board is currently active!
  document.addEventListener("keydown", (e) => {
    if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const delta = e.key === "ArrowLeft" ? -1 : 1;
    if (activeBoard === "replay" && !$("replay-stage").hidden) {
      rpStop();
      rpGo(rp.p + delta);
    } else {
      stepMain(delta);
    }
  });

  renderSeals();
  fillCards();
  loadLine("g6", false);
  loadGame(0, false);

  return {
    setHeroPly,
    getHeroMaxPly: () => heroPos.length - 1,
    getActiveBoard: () => activeBoard,
    getMatedKingSquare: () => lastMatedSquare,
    getMatedKingNorm: () => {
      const c = sqToCoords(lastMatedSquare);
      return { x: c.x / 800, y: c.y / 800 };
    },
    getSeals: () => Array.from(earnedSeals),
  };
}
