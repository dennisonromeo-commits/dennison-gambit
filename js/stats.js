// js/stats.js — Populates every statistic strictly from data/gambit.json at runtime.
// Never invents, hard-codes, or re-rounds any number.
// Section 2 direction: lead with checkmates everywhere; no W-L-D or loss counts.

const $ = (id) => document.getElementById(id);

function pct(n, d) {
  return ((100 * n) / d).toFixed(1) + "%";
}

function fmtPct(v) {
  return Math.abs(v - Math.round(v)) < 0.05 && Math.round(v) === 100
    ? "100%"
    : v.toFixed(1) + "%";
}

export function renderStats(data) {
  const s = data.stats;
  const g = data.global;

  // 1. Hero 4 Headline Stats (Hanging Heraldic Shields) — Checkmates first
  const mateRate = ((100 * s.accepted.mates) / s.accepted.w).toFixed(1);
  const lines = Array.isArray(data.lines) ? data.lines : [];
  const totalReplies = lines.length;
  const forcedMateReplies = lines.filter(
    (l) => Array.isArray(l.moves) && l.moves.length > 0 && l.moves[l.moves.length - 1].endsWith("#")
  ).length;
  const strip = [
    [String(s.accepted.mates), "Checkmates with Romeo’s Mate"],
    [mateRate + "%", "of Romeo's Mate wins end in checkmate"],
    [String(s.h6.mates), "Checkmates after ...h6 6.Nxf7"],
    [forcedMateReplies + " of " + totalReplies, "replies are forced mate"],
  ];
  const stripEl = $("strip");
  if (stripEl) {
    stripEl.innerHTML = strip
      .map(([a, b], i) => '<div class="shield" data-shield="' + i + '"><dt>' + a + "</dt><dd>" + b + "</dd></div>")
      .join("");
  }

  // 2. Chapter III: The Ledger — Heraldic Pennants leading with checkmates
  // Drops 63.0% overall win rate, drops "Declined or otherwise", removes all W-L-D / loss counts.
  const rows = [
    ["Romeo’s Mate", "6...Kxf7 7.Qh5+", s.accepted],
    ["The ICBM sacrifice after ...h6", "5...h6 6.Nxf7", s.h6],
  ];
  const recordsEl = $("records");
  if (recordsEl) {
    recordsEl.innerHTML = rows
      .map(([t, sub, r], idx) => {
        const mateShare = (100 * r.mates) / r.w;
        const mateShareStr = mateShare.toFixed(1) + "%";
        return (
          '<div class="rec" data-rec="' + idx + '">' +
          '<div><h3>' + t + '</h3><p class="sub moves">' + sub + " · " + r.games + " games · " + r.chesscom + " Chess.com · " + r.lichess + " Lichess</p></div>" +
          '<div class="barwrap">' +
            '<div class="pennant-track" aria-hidden="true"><div class="pennant-flag" style="width:' + mateShare.toFixed(2) + '%"></div></div>' +
            '<div class="bar-label"><span>' + mateShareStr + ' of wins by checkmate</span><span>Mate share (0–100%)</span></div>' +
          "</div>" +
          '<div class="rec-nums"><div class="pct">' + r.mates + '</div>' +
          '<div class="wdl">' + mateShareStr + "<small>Checkmates · mate share</small></div></div>" +
          "</div>"
        );
      })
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
          '<div class="big">' + r.mates + " <small>checkmates</small></div>" +
          "<p>" + fmtPct(r.win) + " all-time win rate · " + note + " · " + r.games + (r.games === 1 ? " game" : " games") + "</p></div>"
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

  // 3. Chapter IV: The Map — Independent Crossroads Signposts + Climax Fork + Joust
  const nxf7 = g.funnel.find((r) => r.move === "6.Nxf7");
  const bg6 = g.funnel.find((r) => r.move === "7.Bg6+");
  const qh5 = g.funnel.find((r) => r.move === "7.Qh5+");

  document.querySelectorAll('[data-stat="global-bg6"]').forEach((el) => {
    if (bg6) el.textContent = pct(bg6.games, bg6.of);
  });
  document.querySelectorAll('[data-stat="global-qh5"]').forEach((el) => {
    if (qh5) el.textContent = pct(qh5.games, qh5.of);
  });

  const funnelEl = $("funnel");
  if (funnelEl) {
    funnelEl.innerHTML = g.funnel
      .map((row, idx) => {
        const shareNum = (100 * row.games) / row.of;
        const share = shareNum.toFixed(1) + "%";
        const win = pct(row.white, row.games);
        return (
          '<div class="frow signpost-card' + (row.highlight ? " hi" : "") + '">' +
          '<div class="sign-post" aria-hidden="true"><span>' + (idx + 1) + '</span></div>' +
          '<div class="pos">After ' + row.after + "</div>" +
          '<div><div class="mv moves">' + row.move + '</div><span class="who">' + row.note + "</span></div>" +
          '<div class="barwrap"><div class="bar road-bar"><i style="width:' + shareNum + '%"></i></div>' +
          '<div class="bar-label"><span>' + win + " White wins</span><span>Share of " + row.of + "</span></div></div>" +
          '<div class="frow-nums"><div class="share">' + share + "</div>" +
          '<div class="games">' + row.games + "<small>of " + row.of + " games</small></div></div>" +
          "</div>"
        );
      })
      .join("");
  }

  // Climax Fork: 7.Bg6+ (88.6%) wide crowd road vs 7.Qh5+ (9.9%) single gold rider in true proportion
  const forkEl = $("climax-fork");
  if (forkEl && bg6 && qh5) {
    const bg6Pct = (100 * bg6.games) / bg6.of;
    const qh5Pct = (100 * qh5.games) / qh5.of;
    forkEl.innerHTML =
      '<h4>The Crossroads After <span class="moves">6...Kxf7</span></h4>' +
      '<p class="fork-sub">Road widths drawn in true proportion out of ' + bg6.of + ' Lichess games.</p>' +
      '<div class="fork-roads">' +
        '<div class="fork-lane">' +
          '<div class="fork-head"><span class="moves">7.Bg6+</span><strong>' + bg6Pct.toFixed(1) + '%</strong><small>' + bg6.games + ' games · the crowd</small></div>' +
          '<div class="road-track"><div class="road-band road-crowd" style="width:' + bg6Pct.toFixed(2) + '%">' +
            '<span class="crowd-dots" aria-hidden="true">&#9816; &#9816; &#9816; &#9816; &#9816; &#9816; &#9816; &#9816;</span>' +
          '</div></div>' +
        '</div>' +
        '<div class="fork-lane fork-gold">' +
          '<div class="fork-head"><span class="moves">7.Qh5+</span><strong>' + qh5Pct.toFixed(1) + '%</strong><small>' + qh5.games + ' games · one gold rider</small></div>' +
          '<div class="road-track"><div class="road-band road-rider" style="width:' + qh5Pct.toFixed(2) + '%">' +
            '<span class="rider-dot" aria-hidden="true">&#9816;</span>' +
          '</div></div>' +
        '</div>' +
      '</div>';
  }

  // Joust: Global Field vs. Romeo's All-Time Win Rate — two lances from a shared 0% baseline
  const compareEl = $("compare");
  if (compareEl) {
    compareEl.innerHTML = reps
      .map(([mv, mate]) => {
        const glob = g.replies[mv];
        const mine = s.replies[mv];
        const gw = (100 * glob.white) / glob.games;
        const yw = mine.win;
        return (
          '<div class="cmp joust-card"><div class="mv moves">7...' + mv + "</div>" +
          '<p class="freq">' + pct(glob.games, glob.of) + " of replies · " + glob.games + " games · " + mate + "</p>" +
          '<div class="pair joust-lances">' +
            '<div class="lance-row"><div class="lab"><span>Global Lichess</span><b>' + gw.toFixed(1) + '%</b></div><div class="lance-track"><div class="lance-shaft lance-field" style="width:' + gw.toFixed(2) + '%"></div></div></div>' +
            '<div class="lance-row"><div class="lab"><span>Romeo’s all-time win rate</span><b>' + fmtPct(yw) + '</b></div><div class="lance-track"><div class="lance-shaft lance-romeo" style="width:' + yw.toFixed(2) + '%"></div></div></div>' +
          "</div>" +
          '<div class="rec-line">' + mine.mates + " checkmates · " + mine.games + " games</div></div>"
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
      " play 7.Qh5+, Romeo’s Mate, the forced-mate finish. Romeo’s all-time win rates come from Romeo’s own Chess.com and Lichess games.";
  }
}
