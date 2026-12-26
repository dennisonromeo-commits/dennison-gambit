import { Chessground } from "../vendor/chessground/chessground.min.js";
import { Chess } from "../vendor/chessjs/chess.js";

const $ = (id) => document.getElementById(id);
const keyOf = (fen) => fen.split(" ").slice(0, 4).join(" ");

function positions(san) {
  const c = new Chess();
  const out = [{ fen: c.fen(), lastMove: undefined, check: false, san: null }];
  for (const s of san) {
    const m = c.move(s);
    out.push({ fen: c.fen(), lastMove: [m.from, m.to], check: c.inCheck(), san: m.san });
  }
  return out;
}

function moveLabel(ply, san) {
  const n = Math.floor(ply / 2) + 1;
  return ply % 2 === 0 ? n + "." : n + "...";
}

function renderMoves(el, san, cur, onJump) {
  el.innerHTML = "";
  san.forEach((s, i) => {
    if (i % 2 === 0 || i === 0) {
      const num = document.createElement("span");
      num.className = "num";
      num.textContent = moveLabel(i, s);
      el.appendChild(num);
    }
    const b = document.createElement("button");
    b.textContent = s;
    b.dataset.p = String(i + 1);
    if (/^Nxf7/.test(s)) b.classList.add("sac");
    if (s.endsWith("#")) b.classList.add("mate");
    if (i + 1 === cur) b.classList.add("cur");
    b.addEventListener("click", () => onJump(i + 1));
    el.appendChild(b);
  });
}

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
  9: "5.Bxd3. The bishop joins the attack on f7.",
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

let DATA = null;

function destsFor(chess, color) {
  const dests = new Map();
  if (chess.turn() !== color) return dests;
  for (const m of chess.moves({ verbose: true })) {
    if (!dests.has(m.from)) dests.set(m.from, []);
    dests.get(m.from).push(m.to);
  }
  return dests;
}

/* ---------------- main board ---------------- */
const main = {
  cg: null,
  mode: "explore",
  line: "g6",
  pos: [],
  san: [],
  p: 0,
  timer: null,
  // play mode
  playChess: null,
  playSan: [],
  playPos: [],
  playP: 0,
  busy: false,
};

function stopAuto() {
  if (main.timer) { clearInterval(main.timer); main.timer = null; $("btn-play").textContent = "Play"; }
}

function exploreNote() {
  const p = main.p;
  const ln = LINE_NOTES[main.line];
  if (ln[p]) return ln[p];
  return OPENING_NOTES[p] || "";
}

function drawExplore() {
  const ps = main.pos[main.p];
  main.cg.set({
    fen: ps.fen, lastMove: ps.lastMove, check: ps.check, turnColor: "white",
    viewOnly: true, movable: { color: undefined, dests: new Map() },
  });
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
  renderMoves($("movelist"), main.san, main.p, (p) => { stopAuto(); main.p = p; drawExplore(); });
  $("btn-prev").disabled = $("btn-start").disabled = main.p === 0;
  $("btn-next").disabled = $("btn-end").disabled = last;
}

function loadLine(id) {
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
  drawExplore();
}

function playFenKey() { return keyOf(main.playChess.fen()); }

function drawPlay() {
  const ps = main.playPos[main.playP];
  const live = main.playP === main.playPos.length - 1;
  const c = main.playChess;
  const over = c.isGameOver();
  const blackTurn = live && !over && c.turn() === "b" && !main.busy;
  main.cg.set({
    fen: ps.fen, lastMove: ps.lastMove, check: ps.check,
    turnColor: ps.fen.split(" ")[1] === "w" ? "white" : "black",
    viewOnly: !blackTurn,
    movable: {
      free: false, color: blackTurn ? "black" : undefined,
      dests: blackTurn ? destsFor(c, "b") : new Map(),
      showDests: true,
      events: { after: onBlackMove },
    },
    draggable: { enabled: true },
    selectable: { enabled: true },
  });
  const st = $("status");
  if (c.isCheckmate() && live) {
    st.textContent = "Checkmate · White wins";
    st.className = "status mate";
  } else {
    st.className = "status";
    st.textContent = !live ? "Reviewing" : main.busy ? "White replies" : "Black to move";
  }
  renderMoves($("movelist"), main.playSan, main.playP, (p) => { main.playP = p; drawPlay(); });
  $("btn-prev").disabled = $("btn-start").disabled = main.playP === 0;
  $("btn-next").disabled = $("btn-end").disabled = live;
}

function startPlay() {
  stopAuto();
  main.busy = false;
  const c = new Chess();
  const opening = ["e4","c6","Nf3","d5","d3","dxe4","Ng5","exd3","Bxd3","h6","Nxf7","Kxf7","Qh5+"];
  const pos = [{ fen: c.fen(), lastMove: undefined, check: false }];
  for (const s of opening) { const m = c.move(s); pos.push({ fen: c.fen(), lastMove: [m.from, m.to], check: c.inCheck() }); }
  main.playChess = c;
  main.playSan = opening.slice();
  main.playPos = pos;
  main.playP = pos.length - 1;
  $("comment").textContent = "Your move. Every legal reply is answered by force.";
  drawPlay();
}

function onBlackMove(orig, dest) {
  const c = main.playChess;
  if (main.busy || c.turn() !== "b") { drawPlay(); return; }
  let mv;
  try { mv = c.move({ from: orig, to: dest, promotion: "q" }); } catch (e) { drawPlay(); return; }
  main.playSan.push(mv.san);
  main.playPos.push({ fen: c.fen(), lastMove: [mv.from, mv.to], check: c.inCheck() });
  main.playP = main.playPos.length - 1;
  if (c.isGameOver()) { drawPlay(); return; }
  const node = DATA.tree.tree[playFenKey()];
  if (!node || node.turn !== "w" || !node.san) {
    $("comment").textContent = "White has no reply recorded for this position.";
    drawPlay();
    return;
  }
  main.busy = true;
  $("comment").textContent = "Black plays " + mv.san + ".";
  drawPlay();
  setTimeout(() => {
    const w = c.move(node.san);
    main.playSan.push(w.san);
    main.playPos.push({ fen: c.fen(), lastMove: [w.from, w.to], check: c.inCheck() });
    main.playP = main.playPos.length - 1;
    main.busy = false;
    if (c.isCheckmate()) {
      $("comment").textContent = w.san + " Checkmate. There is no escape.";
    } else {
      const left = node.mate_after;
      $("comment").textContent = w.san + " Forced mate in " + left + ".";
    }
    drawPlay();
  }, 480);
}

function setMode(mode) {
  main.mode = mode;
  document.querySelectorAll(".mode").forEach((b) => {
    const on = b.dataset.mode === mode;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
  });
  $("explore-ui").hidden = mode !== "explore";
  $("play-ui").hidden = mode !== "play";
  $("btn-play").hidden = mode !== "explore";
  if (mode === "explore") loadLine(main.line);
  else startPlay();
}

function step(delta) {
  if (main.mode === "explore") {
    stopAuto();
    main.p = Math.max(0, Math.min(main.san.length, main.p + delta));
    drawExplore();
  } else {
    main.playP = Math.max(0, Math.min(main.playPos.length - 1, main.playP + delta));
    drawPlay();
  }
}
function jump(where) {
  if (main.mode === "explore") {
    stopAuto();
    main.p = where === "start" ? 0 : main.san.length;
    drawExplore();
  } else {
    main.playP = where === "start" ? 0 : main.playPos.length - 1;
    drawPlay();
  }
}

/* ---------------- replay ---------------- */
const rp = { cg: null, game: null, pos: [], p: 0, timer: null };

function rpStop() { if (rp.timer) { clearInterval(rp.timer); rp.timer = null; $("rp-play").textContent = "Play"; } }
function rpDraw() {
  const ps = rp.pos[rp.p];
  rp.cg.set({ fen: ps.fen, lastMove: ps.lastMove, check: ps.check, viewOnly: true });
  renderMoves($("rp-movelist"), rp.game.san, rp.p, (p) => { rpStop(); rp.p = p; rpDraw(); });
  $("rp-prev").disabled = $("rp-start").disabled = rp.p === 0;
  $("rp-next").disabled = $("rp-end").disabled = rp.p === rp.pos.length - 1;
}
function rpGo(p) { rp.p = Math.max(0, Math.min(rp.pos.length - 1, p)); rpDraw(); }

function loadGame(i, scroll) {
  rpStop();
  const g = DATA.signatures[i];
  rp.game = g;
  rp.pos = positions(g.san);
  rp.p = rp.pos.length - 1;
  $("replay-stage").hidden = false;
  $("rp-branch").textContent = g.branch;
  $("rp-title").textContent = g.title;
  $("rp-meta").textContent = g.date + " · " + g.platform + " · " + g.tc + " · White vs Opponent (" + g.opp + ")";
  $("rp-comment").textContent = g.note;
  document.querySelectorAll(".card").forEach((c, k) => c.classList.toggle("on", k === i));
  rpDraw();
  if (scroll) $("replay-stage").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------------- static sections ---------------- */
function rec(label) {
  const s = DATA.stats;
  return s;
}
function fmtRec(s) { return s.w + "–" + s.l + "–" + s.d; }

function fillStats() {
  const s = DATA.stats;
  const mateRate = (100 * s.accepted.mates / s.accepted.w).toFixed(1);
  const strip = [
    [String(s.icbm.games), "Caro-Kann ICBM games"],
    [s.h6.win.toFixed(1) + "%", "Win rate after ...h6 6.Nxf7 (" + s.h6.w + "–" + s.h6.l + ")"],
    [mateRate + "%", "Of accepted wins end in checkmate"],
    [s.replies.Kf6.w + "–" + s.replies.Kf6.l, "Against 7...Kf6"],
  ];
  $("strip").innerHTML = strip.map(([a, b]) => "<div><dt>" + a + "</dt><dd>" + b + "</dd></div>").join("");

  const rows = [
    ["Caro-Kann ICBM", "1.e4 c6 … d3, dxe4, Ng5", s.icbm],
    ["The knight lands on f7", "White plays Nxf7 in the ICBM", s.nxf7],
    ["The ICBM sacrifice after ...h6", "5...h6 6.Nxf7", s.h6],
    ["Romeo’s Mate", "6...Kxf7 7.Qh5+", s.accepted],
    ["Declined or otherwise", "Black does not allow Kxf7 Qh5+", s.declined],
  ];
  $("records").innerHTML = rows.map(([t, sub, r]) =>
    '<div class="rec"><div><h3>' + t + '</h3><p class="sub mono">' + sub + " · " + r.games + " games · " + r.chesscom + " Chess.com · " + r.lichess + " Lichess</p></div>" +
    '<div class="barwrap"><div class="bar"><i style="width:' + r.win + '%"></i></div><div class="bar-label"><span>' + r.mates + " wins by checkmate</span><span>Win rate</span></div></div>" +
    '<div class="pct">' + r.win.toFixed(1) + '%</div>' +
    '<div class="wdl">' + fmtRec(r) + "<small>Wins–losses–draws</small></div></div>"
  ).join("");

  const reps = [["Ke6", "Mate in 4"], ["Kf6", "Mate in 5"], ["g6", "Mate in 1"]];
  $("reply-grid").innerHTML = reps.map(([mv, note]) => {
    const r = s.replies[mv];
    return '<div class="reply"><div class="mv">7...' + mv + '</div><div class="big">' + fmtRec(r) + "</div><p>" + r.games + (r.games === 1 ? " game" : " games") + " · " + note + " · " + r.mates + " by checkmate</p></div>";
  }).join("");

  $("record-note").textContent = "Counted from " + s.corpusGames.toLocaleString("en-US").replace(/,/g, "") + " games. The ICBM family is every game as White against the Caro-Kann in which White plays d3 and Ng5 around ...dxe4. Checkmates are wins whose final move is mate. One accepted game reached Qh5+ by a different move order, where ...Ke7 was legal, and was won on time.";
}


function pct(n, d) { return (100 * n / d).toFixed(1) + "%"; }

function fillGlobal() {
  const g = DATA.global;
  const s = DATA.stats;
  $("funnel").innerHTML = g.funnel.map((row) => {
    const share = pct(row.games, row.of);
    const win = pct(row.white, row.games);
    return '<div class="frow' + (row.highlight ? " hi" : "") + '">' +
      '<div class="pos">After ' + row.after + '</div>' +
      '<div><div class="mv">' + row.move + '</div><span class="who">' + row.note + "</span></div>" +
      '<div class="barwrap"><div class="bar"><i style="width:' + (100 * row.games / row.of) + '%"></i></div><div class="bar-label"><span>' + win + " White wins</span><span>Frequency</span></div></div>" +
      '<div class="share">' + share + "</div>" +
      '<div class="games">' + row.games + "<small>of " + row.of + " games</small></div>" +
      "</div>";
  }).join("");

  const order = [["Ke6", "Mate in 4"], ["Kf6", "Mate in 5"], ["g6", "Mate in 1"]];
  $("compare").innerHTML = order.map(([mv, mate]) => {
    const glob = g.replies[mv];
    const mine = s.replies[mv];
    const gw = 100 * glob.white / glob.games;
    const yw = mine.win;
    return '<div class="cmp"><div class="mv">7...' + mv + '</div>' +
      '<p class="freq">' + pct(glob.games, glob.of) + " of replies · " + glob.games + " games · " + mate + "</p>" +
      '<div class="pair">' +
        '<div><div class="lab"><span>Global Lichess</span><b>' + gw.toFixed(1) + '%</b></div><div class="bar"><i style="width:' + gw + '%"></i></div></div>' +
        '<div><div class="lab"><span>Your record</span><b>' + yw.toFixed(1) + '%</b></div><div class="bar you"><i style="width:' + yw + '%"></i></div></div>' +
      "</div>" +
      '<div class="rec">' + fmtRec(mine) + " · " + mine.games + " games</div></div>";
  }).join("");

  const nxf7 = g.funnel.find((r) => r.move === "6.Nxf7");
  const bg6 = g.funnel.find((r) => r.move === "7.Bg6+");
  const qh5 = g.funnel.find((r) => r.move === "7.Qh5+");
  $("global-note").textContent = "Lichess opening explorer, all rated games, every speed and rating, retrieved December 26, 2026. After 5...h6, White plays 6.Nxf7 in " + pct(nxf7.games, nxf7.of) + " of games. After 6...Kxf7, " + pct(bg6.games, bg6.of) + " of White players check with 7.Bg6+, and only " + pct(qh5.games, qh5.of) + " play 7.Qh5+, Romeo’s Mate, the forced-mate finish. Your record is your own Chess.com and Lichess games.";
}

function fillCards() {
  const box = $("cards");
  DATA.signatures.forEach((g, i) => {
    const b = document.createElement("button");
    b.className = "card";
    b.type = "button";
    b.innerHTML = '<div class="mini"></div><p class="branch">' + g.branch + "</p><h3>" + g.title + '</h3><p class="meta">' + g.date + "<br>" + g.platform + " · " + g.tc + "<br>vs Opponent (" + g.opp + ')</p><p class="fin">' + g.mate + "</p>";
    b.addEventListener("click", () => loadGame(i, true));
    box.appendChild(b);
    const pos = positions(g.san);
    const last = pos[pos.length - 1];
    Chessground(b.querySelector(".mini"), {
      fen: last.fen, orientation: "white", lastMove: last.lastMove, check: last.check,
      viewOnly: true, coordinates: false, animation: { enabled: false },
      drawable: { enabled: false, visible: false },
    });
  });
}

function heroBoard() {
  const pos = positions(["e4","c6","Nf3","d5","d3","dxe4","Ng5","exd3","Bxd3","h6","Nxf7"]);
  const last = pos[pos.length - 1];
  Chessground($("hero-board"), {
    fen: last.fen, orientation: "white", lastMove: last.lastMove, check: last.check,
    viewOnly: true, coordinates: true, animation: { enabled: false },
    drawable: { enabled: false, visible: false },
  });
}

async function boot() {
  const res = await fetch("data/gambit.json");
  DATA = await res.json();
  // Start interactive: chessground only binds pointer handlers at creation, so a board
  // created viewOnly can never accept moves later. Explore mode sets viewOnly per draw.
  main.cg = Chessground($("main-board"), {
    orientation: "white", coordinates: true, viewOnly: false,
    animation: { enabled: true, duration: 200 },
    highlight: { lastMove: true, check: true },
    drawable: { enabled: false, visible: false },
  });
  rp.cg = Chessground($("replay-board"), {
    orientation: "white", coordinates: true, viewOnly: true,
    animation: { enabled: true, duration: 200 },
    highlight: { lastMove: true, check: true },
    drawable: { enabled: false, visible: false },
  });
  heroBoard();
  fillStats();
  fillGlobal();
  fillCards();
  loadLine("g6");

  document.querySelectorAll(".mode").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => { if (main.mode !== "explore") setMode("explore"); loadLine(b.dataset.line); }));
  $("btn-prev").addEventListener("click", () => step(-1));
  $("btn-next").addEventListener("click", () => step(1));
  $("btn-start").addEventListener("click", () => jump("start"));
  $("btn-end").addEventListener("click", () => jump("end"));
  $("btn-reset").addEventListener("click", () => { if (main.mode === "explore") { stopAuto(); main.p = 0; drawExplore(); } else startPlay(); });
  $("btn-again").addEventListener("click", startPlay);
  $("btn-play").addEventListener("click", () => {
    if (main.timer) { stopAuto(); return; }
    if (main.p >= main.san.length) main.p = 0;
    $("btn-play").textContent = "Pause";
    drawExplore();
    main.timer = setInterval(() => {
      if (main.p >= main.san.length) { stopAuto(); return; }
      main.p++;
      drawExplore();
      if (main.p >= main.san.length) stopAuto();
    }, 900);
  });
  $("rp-prev").addEventListener("click", () => { rpStop(); rpGo(rp.p - 1); });
  $("rp-next").addEventListener("click", () => { rpStop(); rpGo(rp.p + 1); });
  $("rp-start").addEventListener("click", () => { rpStop(); rpGo(0); });
  $("rp-end").addEventListener("click", () => { rpStop(); rpGo(rp.pos.length - 1); });
  $("rp-play").addEventListener("click", () => {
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
  document.addEventListener("keydown", (e) => {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  loadGame(0, false);
}

boot().catch((e) => { console.error(e); });
