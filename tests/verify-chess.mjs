#!/usr/bin/env node
// tests/verify-chess.mjs — Zero-dependency Node verification for Romeo's Mate.
// Checks:
//   1. Every move named in commentary (HERO_CAPTIONS, OPENING_NOTES, LINE_NOTES)
//      matches the exact SAN move played on the board at that ply.
//   2. Every forced-mate line and signature victory in data/gambit.json replays
//      legally from the starting position and ends in checkmate on the expected square.
//   3. Every reachable branch of the Play Black tree (exploring every legal Black
//      move at every Black turn) has a legal White response and ends in checkmate.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { Chess } from "../vendor/chessjs/chess.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const dataPath = path.join(rootDir, "data", "gambit.json");
const chessJsPath = path.join(rootDir, "js", "chess.js");

const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
const chessSource = fs.readFileSync(chessJsPath, "utf8");

const failures = [];
function fail(msg) {
  failures.push(msg);
}

const keyOf = (fen) => fen.split(" ").slice(0, 4).join(" ");

function blackKingSquare(chess) {
  for (const row of chess.board()) {
    for (const p of row) {
      if (p && p.type === "k" && p.color === "b") return p.square;
    }
  }
  return null;
}

// Extract HERO_MOVES, HERO_CAPTIONS, OPENING_NOTES, LINE_NOTES directly from js/chess.js
function extractCommentaryConstants(src) {
  const startIdx = src.indexOf("const HERO_MOVES =");
  const endIdx = src.indexOf("function destsFor(");
  if (startIdx < 0 || endIdx < 0 || endIdx <= startIdx) {
    throw new Error("Could not locate commentary constants block in js/chess.js");
  }
  const block = src.slice(startIdx, endIdx);
  const sandbox = {};
  vm.runInNewContext(
    block + "\nthis.__out = { HERO_MOVES, HERO_CAPTIONS, OPENING_NOTES, LINE_NOTES };",
    sandbox
  );
  return sandbox.__out;
}

// Match numbered chess moves like 1.e4, 1...c6, 5.Bxd3, 6.Nxf7!!, 12.Qb4#
const NUMBERED_MOVE_RE =
  /\b(\d+)(\.{1,3})([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|O-O-O|O-O)(?:[!?]{1,2})?/g;

function expectedPrefix(ply) {
  const moveNum = Math.floor((ply - 1) / 2) + 1;
  const dots = ply % 2 === 1 ? "." : "...";
  return { moveNum, dots };
}

function checkCommentAtPly(label, ply, text, boardSan) {
  if (typeof text !== "string" || text.trim().length === 0) {
    fail(`${label} ply ${ply}: missing or empty comment`);
    return;
  }
  const matches = Array.from(text.matchAll(NUMBERED_MOVE_RE));
  if (ply === 0) {
    if (matches.length > 0) {
      fail(`${label} ply 0: unexpected move reference "${matches[0][0]}" in starting-position note`);
    }
    return;
  }
  if (matches.length === 0) {
    fail(`${label} ply ${ply} (${boardSan}): comment does not name the move ("...${text}")`);
    return;
  }
  const { moveNum, dots } = expectedPrefix(ply);
  for (const m of matches) {
    const foundNum = Number(m[1]);
    const foundDots = m[2];
    const foundSan = m[3];
    if (foundNum !== moveNum || foundDots !== dots || foundSan !== boardSan) {
      fail(
        `${label} ply ${ply}: comment names "${foundNum}${foundDots}${foundSan}" but board move is "${moveNum}${dots}${boardSan}"`
      );
    }
  }
}

/* ============================================================================
 * 1. Commentary vs. board ply
 * ========================================================================== */
const { HERO_MOVES, HERO_CAPTIONS, OPENING_NOTES, LINE_NOTES } =
  extractCommentaryConstants(chessSource);

let pliesChecked = 0;

// Verify HERO_MOVES and HERO_CAPTIONS
{
  const c = new Chess();
  const played = [];
  for (let i = 0; i < HERO_MOVES.length; i++) {
    const res = c.move(HERO_MOVES[i]);
    if (!res) {
      fail(`HERO_MOVES ply ${i + 1}: illegal move "${HERO_MOVES[i]}"`);
      break;
    }
    played.push(res.san);
  }
  for (let ply = 0; ply <= played.length; ply++) {
    checkCommentAtPly("HERO_CAPTIONS", ply, HERO_CAPTIONS[ply], ply > 0 ? played[ply - 1] : null);
    pliesChecked++;
  }
}

// Verify OPENING_NOTES and LINE_NOTES against every line in data/gambit.json
for (const line of data.lines) {
  const c = new Chess();
  const played = [];
  for (let i = 0; i < line.moves.length; i++) {
    const res = c.move(line.moves[i]);
    if (!res) {
      fail(`Line "${line.id}" ply ${i + 1}: illegal move "${line.moves[i]}"`);
      break;
    }
    played.push(res.san);
  }
  // HERO_MOVES must match the first 11 plies of every line
  for (let i = 0; i < HERO_MOVES.length; i++) {
    if (played[i] !== HERO_MOVES[i]) {
      fail(`Line "${line.id}" ply ${i + 1}: differs from HERO_MOVES ("${played[i]}" vs "${HERO_MOVES[i]}")`);
    }
  }
  const notes = LINE_NOTES[line.id];
  if (!notes) {
    fail(`LINE_NOTES missing entry for line "${line.id}"`);
    continue;
  }
  for (let ply = 0; ply <= played.length; ply++) {
    const text = ply <= 13 ? OPENING_NOTES[ply] : notes[ply];
    const scope = ply <= 13 ? `OPENING_NOTES(${line.id})` : `LINE_NOTES.${line.id}`;
    checkCommentAtPly(scope, ply, text, ply > 0 ? played[ply - 1] : null);
    pliesChecked++;
  }
}

/* ============================================================================
 * 2. All lines & signature victories replay legally and end in checkmate
 * ========================================================================== */
const EXPECTED_LINE_KING_SQ = {
  g6: "f7",
  ke6: "d7",
  kf6: "b6",
};

const EXPECTED_SIG_KING_SQ = {
  "Mate in 8": "f7",
  "The 2239 in 11": "d7",
  "The Long Walk": "b6",
  "Declined, Still Mated": "e8",
};

const lineSummary = [];
for (const line of data.lines) {
  const c = new Chess();
  let legal = true;
  for (let i = 0; i < line.moves.length; i++) {
    const m = c.move(line.moves[i]);
    if (!m) {
      fail(`Line "${line.id}" ply ${i + 1}: illegal move "${line.moves[i]}"`);
      legal = false;
      break;
    }
  }
  if (!legal) continue;
  if (!c.isCheckmate()) {
    fail(`Line "${line.id}" does not end in checkmate (final FEN: ${c.fen()})`);
  }
  const ksq = blackKingSquare(c);
  const expectedSq = EXPECTED_LINE_KING_SQ[line.id];
  if (expectedSq && ksq !== expectedSq) {
    fail(`Line "${line.id}": mated Black king on ${ksq}, expected ${expectedSq}`);
  }
  lineSummary.push(`${line.tab} (${line.moves.length} plies, mate on ${ksq})`);
}

const sigSummary = [];
for (const sig of data.signatures) {
  const c = new Chess();
  let legal = true;
  for (let i = 0; i < sig.san.length; i++) {
    const m = c.move(sig.san[i]);
    if (!m) {
      fail(`Signature "${sig.title}" ply ${i + 1}: illegal move "${sig.san[i]}"`);
      legal = false;
      break;
    }
  }
  if (!legal) continue;
  if (!c.isCheckmate()) {
    fail(`Signature "${sig.title}" does not end in checkmate (final FEN: ${c.fen()})`);
  }
  const ksq = blackKingSquare(c);
  const expectedSq = EXPECTED_SIG_KING_SQ[sig.title];
  if (expectedSq && ksq !== expectedSq) {
    fail(`Signature "${sig.title}": mated Black king on ${ksq}, expected ${expectedSq}`);
  }
  sigSummary.push(`${sig.title} (${sig.san.length} plies, mate on ${ksq})`);
}

/* ============================================================================
 * 3. Play Black tree completeness (every legal Black reply reaches checkmate)
 * ========================================================================== */
const rootKey = data.tree.root;
const treeMap = data.tree.tree;

// Verify rootKey matches the position after 7.Qh5+
{
  const c = new Chess();
  const setup = data.lines[0].moves.slice(0, 13);
  for (const m of setup) c.move(m);
  if (keyOf(c.fen()) !== rootKey) {
    fail(`Play Black tree root "${rootKey}" does not match position after 7.Qh5+ ("${keyOf(c.fen())}")`);
  }
}

let treeLeaves = 0;
let treeNodesVisited = 0;
const terminalLines = [];

function exploreTree(fen, pathMoves, seenFens) {
  const k = keyOf(fen);
  const node = treeMap[k];
  treeNodesVisited++;

  if (!node) {
    fail(`Play Black tree missing node for FEN "${k}" after [${pathMoves.join(" ")}]`);
    return;
  }

  const c = new Chess(fen);
  if (node.end === "mate") {
    if (!c.isCheckmate()) {
      fail(`Play Black tree leaf "${k}" marked end="mate" but isCheckmate() is false`);
      return;
    }
    treeLeaves++;
    terminalLines.push(pathMoves.join(" "));
    return;
  }

  if (seenFens.has(k)) {
    fail(`Play Black tree cycle detected at "${k}" along [${pathMoves.join(" ")}]`);
    return;
  }
  const nextSeen = new Set(seenFens);
  nextSeen.add(k);

  if (c.turn() === "b") {
    if (node.turn !== "b" || !node.moves || typeof node.moves !== "object") {
      fail(`Play Black tree at "${k}": expected Black turn with moves map`);
      return;
    }
    const legalBlackMoves = c.moves();
    if (legalBlackMoves.length === 0) {
      fail(`Play Black tree at "${k}": Black has 0 legal moves but node is not end="mate"`);
      return;
    }
    for (const san of legalBlackMoves) {
      if (!(san in node.moves)) {
        fail(`Play Black tree at "${k}" (after [${pathMoves.join(" ")}]): missing legal Black reply "${san}"`);
        continue;
      }
      const next = new Chess(fen);
      const played = next.move(san);
      if (!played) {
        fail(`Play Black tree at "${k}": failed to play Black move "${san}"`);
        continue;
      }
      const expectedNextKey = keyOf(next.fen());
      if (node.moves[san] !== expectedNextKey) {
        fail(
          `Play Black tree at "${k}" after "${san}": tree points to "${node.moves[san]}" but board FEN is "${expectedNextKey}"`
        );
        continue;
      }
      exploreTree(next.fen(), [...pathMoves, san], nextSeen);
    }
  } else {
    if (node.turn !== "w" || typeof node.san !== "string") {
      fail(`Play Black tree at "${k}": expected White turn with winning san`);
      return;
    }
    const next = new Chess(fen);
    const played = next.move(node.san);
    if (!played) {
      fail(`Play Black tree at "${k}": illegal White reply "${node.san}"`);
      return;
    }
    if (Array.isArray(node.alts)) {
      for (const alt of node.alts) {
        const altChess = new Chess(fen);
        if (!altChess.move(alt)) {
          fail(`Play Black tree at "${k}": illegal alt White move "${alt}"`);
        }
      }
    }
    const expectedNextKey = keyOf(next.fen());
    if (node.next !== expectedNextKey) {
      fail(
        `Play Black tree at "${k}" after White "${node.san}": tree points to "${node.next}" but board FEN is "${expectedNextKey}"`
      );
      return;
    }
    exploreTree(next.fen(), [...pathMoves, played.san], nextSeen);
  }
}

exploreTree(rootKey + " 0 1", [], new Set());

if (failures.length > 0) {
  console.error(`FAIL (${failures.length} error${failures.length === 1 ? "" : "s"}):`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}

console.log("PASS: Romeo's Mate chess verification");
console.log(`  1. Commentary vs. board ply: ${pliesChecked}/${pliesChecked} plies verified across HERO_CAPTIONS, OPENING_NOTES, and LINE_NOTES (0 mismatches)`);
console.log(`  2. Forced-mate lines (${data.lines.length}/${data.lines.length}): ${lineSummary.join("; ")}`);
console.log(`     Signature victories (${data.signatures.length}/${data.signatures.length}): ${sigSummary.join("; ")}`);
console.log(`  3. Play Black forced-mate tree: ${treeLeaves}/${treeLeaves} complete legal branches end in checkmate (${treeNodesVisited} tree nodes traversed):`);
for (const line of terminalLines) {
  console.log("     - " + line);
}
