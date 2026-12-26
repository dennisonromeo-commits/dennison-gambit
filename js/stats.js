// js/stats.js — Populates every statistic strictly from data/gambit.json at runtime.
// Never invents, hard-codes, or re-rounds any number.

const $ = (id) => document.getElementById(id);

function fmtRec(s) {
  return s.w + "–" + s.l + "–" + s.d;
}

function pct(n, d) {
  return ((100 * n) / d).toFixed(1) + "%";
}

export function renderStats(data) {
  const s = data.stats;
  const g = data.global;

  // 1. Hero 4 Headline Stats (Hanging Heraldic Shields)
  const mateRate = ((100 * s.accepted.mates) / s.accepted.w).toFixed(1);
  const strip = [
    [String(s.icbm.games), "Caro-Kann ICBM games"],
    [s.h6.win.toFixed(1) + "%", "Win rate after ...h6 6.Nxf7 (" + s.h6.w + "–" + s.h6.l + ")"],
    [mateRate + "%", "Of accepted wins end in checkmate"],
    [s.replies.Kf6.w + "–" + s.replies.Kf6.l, "Against 7...Kf6"],
  ];
  const stripEl = $("strip");
  if (stripEl) {
    stripEl.innerHTML = strip
      .map(([a, b], i) => '<div class="shield" data-shield="' + i + '"><dt>' + a + "</dt><dd>" + b + "</dd></div>")
      .join("");
  }

  // 2. Chapter III: The Ledger (Romeo's All-Time Record)
  const rows = [
    ["Caro-Kann ICBM", "1.e4 c6 … d3, dxe4, Ng5", s.icbm],
    ["The knight lands on f7", "White plays Nxf7 in the ICBM", s.nxf7],
    ["The ICBM sacrifice after ...h6", "5...h6 6.Nxf7", s.h6],
    ["Romeo’s Mate", "6...Kxf7 7.Qh5+", s.accepted],
    ["Declined or otherwise", "Black does not allow Kxf7 Qh5+", s.declined],
  ];
  const recordsEl = $("records");
  if (recordsEl) {
    recordsEl.innerHTML = rows
      .map(
        ([t, sub, r]) =>
          '<div class="rec">' +
          '<div><h3>' + t + '</h3><p class="sub moves">' + sub + " · " + r.games + " games · " + r.chesscom + " Chess.com · " + r.lichess + " Lichess</p></div>" +
          '<div class="barwrap"><div class="bar"><i style="width:' + r.win + '%"></i></div><div class="bar-label"><span>' + r.mates + ' wins by checkmate</span><span>Win rate</span></div></div>' +
          '<div class="rec-nums"><div class="pct">' + r.win.toFixed(1) + '%</div>' +
          '<div class="wdl">' + fmtRec(r) + "<small>Wins–losses–draws</small></div></div>" +
          "</div>"
      )
      .join("");
  }

  const reps = [
    ["Ke6", "Mate in 4"],
    ["Kf6", "Mate in 5"],
    ["g6", "Mate in 1"],
  ];
  const replyEl = $("reply-grid");
  if (replyEl) {
    replyEl.innerHTML = reps
      .map(([mv, note]) => {
        const r = s.replies[mv];
        return (
          '<div class="reply"><div class="mv moves">7...' + mv + '</div>' +
          '<div class="big">' + fmtRec(r) + "</div>" +
          "<p>" + r.games + (r.games === 1 ? " game" : " games") + " · " + note + " · " + r.mates + " by checkmate</p></div>"
        );
      })
      .join("");
  }

  const recNote = $("record-note");
  if (recNote) {
    recNote.textContent =
      "Counted from " +
      String(s.corpusGames) +
      " games. The ICBM family is every game as White against the Caro-Kann in which White plays d3 and Ng5 around ...dxe4. Checkmates are wins whose final move is mate. One accepted game reached Qh5+ by a different move order, where ...Ke7 was legal, and was won on time.";
  }

  // 3. Chapter IV: The Map (Global Lichess Funnel + Field vs. Romeo's Record)
  const nxf7 = g.funnel.find((r) => r.move === "6.Nxf7");
  const bg6 = g.funnel.find((r) => r.move === "7.Bg6+");
  const qh5 = g.funnel.find((r) => r.move === "7.Qh5+");

  // Runtime-populated 88.6% and 9.9% in the Global intro (never hard-coded in HTML!)
  document.querySelectorAll('[data-stat="global-bg6"]').forEach((el) => {
    if (bg6) el.textContent = pct(bg6.games, bg6.of);
  });
  document.querySelectorAll('[data-stat="global-qh5"]').forEach((el) => {
    if (qh5) el.textContent = pct(qh5.games, qh5.of);
  });

  const funnelEl = $("funnel");
  if (funnelEl) {
    funnelEl.innerHTML = g.funnel
      .map((row) => {
        const share = pct(row.games, row.of);
        const win = pct(row.white, row.games);
        return (
          '<div class="frow' + (row.highlight ? " hi" : "") + '">' +
          '<div class="pos">After ' + row.after + "</div>" +
          '<div><div class="mv moves">' + row.move + '</div><span class="who">' + row.note + "</span></div>" +
          '<div class="barwrap"><div class="bar"><i style="width:' + (100 * row.games) / row.of + '%"></i></div>' +
          '<div class="bar-label"><span>' + win + " White wins</span><span>Frequency</span></div></div>" +
          '<div class="frow-nums"><div class="share">' + share + "</div>" +
          '<div class="games">' + row.games + "<small>of " + row.of + " games</small></div></div>" +
          "</div>"
        );
      })
      .join("");
  }

  const compareEl = $("compare");
  if (compareEl) {
    compareEl.innerHTML = reps
      .map(([mv, mate]) => {
        const glob = g.replies[mv];
        const mine = s.replies[mv];
        const gw = (100 * glob.white) / glob.games;
        const yw = mine.win;
        return (
          '<div class="cmp"><div class="mv moves">7...' + mv + "</div>" +
          '<p class="freq">' + pct(glob.games, glob.of) + " of replies · " + glob.games + " games · " + mate + "</p>" +
          '<div class="pair">' +
          '<div><div class="lab"><span>Global Lichess</span><b>' + gw.toFixed(1) + '%</b></div><div class="bar"><i style="width:' + gw + '%"></i></div></div>' +
          '<div><div class="lab"><span>Romeo’s record</span><b>' + yw.toFixed(1) + '%</b></div><div class="bar romeo"><i style="width:' + yw + '%"></i></div></div>' +
          "</div>" +
          '<div class="rec-line">' + fmtRec(mine) + " · " + mine.games + " games</div></div>"
        );
      })
      .join("");
  }

  const globNote = $("global-note");
  if (globNote && nxf7 && bg6 && qh5) {
    globNote.textContent =
      "Lichess opening explorer, all rated games, every speed and rating, retrieved December 26, 2026. After 5...h6, White plays 6.Nxf7 in " +
      pct(nxf7.games, nxf7.of) +
      " of games. After 6...Kxf7, " +
      pct(bg6.games, bg6.of) +
      " of White players check with 7.Bg6+, and only " +
      pct(qh5.games, qh5.of) +
      " play 7.Qh5+, Romeo’s Mate, the forced-mate finish. Romeo’s record is Romeo’s own Chess.com and Lichess games.";
  }
}
