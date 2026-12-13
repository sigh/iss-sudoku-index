// Title: Visiting The Actress
// Author: ThePedallingPianist
// Video: https://www.youtube.com/watch?v=HeJ1_deVvzs
// Source: https://sudokupad.app/lwoj3vaj4e

// Rules encoded:
// - 8x8 Sudoku (digits 1-8, 2x4 boxes) with Anti-King.
// - White consecutive dot (R7C4-R7C5) and black 1:2 ratio dot (R2C4-R2C5).
// - Legal 5.0-move chess game (10 plies: 5 white, 5 black) from the standard
//   starting position to the diagrammed final piece placement, including normal
//   moves, captures, pawn double-pushes, en passant, promotion, castling, and
//   no leaving the moving side's king in check.
// - Move lines: straight segments for non-knight moves; 4-cell L-paths (two
//   orthogonal steps from the start square followed by one perpendicular step)
//   for knight moves.
// - Odd-numbered moves (plies 1, 2, 5, 6, 9, 10) are Region Sum Lines over 2x4
//   boxes; even-numbered moves (plies 3, 4, 7, 8) are Renban Lines.
//
// Auxiliary Var layout (values 1..13; main grid restricted to 1..8):
// - VA..VI (9 x 64): intermediate chess boards after plies 1..9 (ply 0 and ply
//   10 are fixed constants). Piece codes: 1=empty, 2..7=WP,WN,WB,WR,WQ,WK,
//   8..13=BP,BN,BB,BR,BQ,BK.
// - VM (10 x 6): move descriptors (fr, fc, tr, tc, mp, sp) for plies 1..10,
//   where sp is 1=normal/capture/promotion, 2=en passant, 3=O-O, 4=O-O-O.
// - VS (6 x 2): RSL target sums (sHi in 1..2, sLo in 1..9 -> 9*(sHi-1)+sLo in
//   1..18; pinned to 1,1 for single-box moves) for plies 1, 2, 5, 6, 9, 10.
// - VR (4 x 4): Renban bounds and endpoint digits (lo, hi, vFrom, vTo) for
//   plies 3, 4, 7, 8.

const shape = new Shape('8x8', 13);
const graph = cellGraph(shape);
const allCells = graph.cells();

// Chess piece codes on board overlays (1..13).
const EMPTY = 1;
const WP = 2, WN = 3, WB = 4, WR = 5, WQ = 6, WK = 7;
const BP = 8, BN = 9, BB = 10, BR = 11, BQ = 12, BK = 13;

// Standard chess starting array (ply 0): R1=rank 8 .. R8=rank 1, C1=a .. C8=h.
const INIT_BOARD = [
  [BR, BN, BB, BQ, BK, BB, BN, BR],
  [BP, BP, BP, BP, BP, BP, BP, BP],
  [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY],
  [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY],
  [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY],
  [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY],
  [WP, WP, WP, WP, WP, WP, WP, WP],
  [WR, WN, WB, WQ, WK, WB, WN, WR],
];

// Diagrammed final piece placement after 5.0 moves (ply 10), from the 30 piece underlays.
const FINAL_BOARD = [
  [BR, BN, BB, BQ, BK, BB, BN, BR],
  [BP, BP, BP, BP, EMPTY, BP, BP, BP],
  [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY],
  [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY],
  [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY],
  [EMPTY, WP, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY],
  [WP, EMPTY, WP, WP, WP, WP, WP, WP],
  [WR, WN, EMPTY, WQ, WK, WB, WN, WR],
];

// Drawn Kropki dots (white dot R7C4|R7C5, black dot R2C4|R2C5).
const dots = [
  new WhiteDot('R7C4', 'R7C5'),
  new BlackDot('R2C4', 'R2C5'),
];

// Restrict the 8x8 Sudoku board back to digits 1..8.
const gridDomain = graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8));

// 9 intermediate board overlays for plies 1..9.
const boardPrefixes = ['VA', 'VB', 'VC', 'VD', 'VE', 'VF', 'VG', 'VH', 'VI'];
const boards = boardPrefixes.map((p) => graph.makeOverlay(p));
const boardVars = boards.map((b, i) => b.toVar(`board after ply ${i + 1}`));

// Move descriptor table VM (10 plies x 6 fields: fr, fc, tr, tc, mp, sp).
const moveVar = new Var('M', 'move descriptors (fr,fc,tr,tc,mp,sp) x 10', '10x6');
const fr = (t) => moveVar.cell(t, 1);
const fc = (t) => moveVar.cell(t, 2);
const tr = (t) => moveVar.cell(t, 3);
const tc = (t) => moveVar.cell(t, 4);
const mp = (t) => moveVar.cell(t, 5);
const sp = (t) => moveVar.cell(t, 6);

// RSL target sum table VS (6 odd-move plies x 2 fields: sHi, sLo).
const RSL_PLIES = [1, 2, 5, 6, 9, 10];
const rslVar = new Var('S', 'RSL segment sum (sHi, sLo) x 6', '6x2');
const sHi = (idx) => rslVar.cell(idx + 1, 1);
const sLo = (idx) => rslVar.cell(idx + 1, 2);

// Renban table VR (4 even-move plies x 4 fields: lo, hi, vFrom, vTo).
const RENBAN_PLIES = [3, 4, 7, 8];
const renbanVar = new Var('R', 'Renban (lo, hi, vFrom, vTo) x 4', '4x4');
const rLo = (idx) => renbanVar.cell(idx + 1, 1);
const rHi = (idx) => renbanVar.cell(idx + 1, 2);
const rVFrom = (idx) => renbanVar.cell(idx + 1, 3);
const rVTo = (idx) => renbanVar.cell(idx + 1, 4);

const varDomains = [
  ...Array.from({ length: 10 }, (_, i) => i + 1).flatMap((t) => {
    const isWhite = t % 2 === 1;
    const pieceVals = isWhite ? [2, 3, 4, 5, 6, 7] : [8, 9, 10, 11, 12, 13];
    return [
      new Given(fr(t), 1, 2, 3, 4, 5, 6, 7, 8),
      new Given(fc(t), 1, 2, 3, 4, 5, 6, 7, 8),
      new Given(tr(t), 1, 2, 3, 4, 5, 6, 7, 8),
      new Given(tc(t), 1, 2, 3, 4, 5, 6, 7, 8),
      new Given(mp(t), ...pieceVals),
      // Ply 1 has no prior ply for en passant and starting pieces block castling.
      t === 1 ? new Given(sp(t), 1) : new Given(sp(t), 1, 2, 3, 4),
    ];
  }),
  ...RSL_PLIES.flatMap((_, idx) => [
    new Given(sHi(idx), 1, 2),
    new Given(sLo(idx), 1, 2, 3, 4, 5, 6, 7, 8, 9),
  ]),
  ...RENBAN_PLIES.flatMap((_, idx) => [
    new Given(rLo(idx), 1, 2, 3, 4, 5, 6, 7, 8),
    new Given(rHi(idx), 1, 2, 3, 4, 5, 6, 7, 8),
    new Given(rVFrom(idx), 1, 2, 3, 4, 5, 6, 7, 8),
    new Given(rVTo(idx), 1, 2, 3, 4, 5, 6, 7, 8),
  ]),
];

// Move line cells for (r1, c1) -> (r2, c2): straight for sliders/pawns/kings,
// 2 orthogonal steps from start then 1 perpendicular step for knights.
function moveLineCells(r1, c1, r2, c2) {
  const dr = r2 - r1;
  const dc = c2 - c1;
  const adr = Math.abs(dr);
  const adc = Math.abs(dc);
  if (dr === 0 && dc === 0) return null;
  if (dr === 0 || dc === 0 || adr === adc) {
    const sr = Math.sign(dr);
    const sc = Math.sign(dc);
    const len = Math.max(adr, adc);
    return Array.from({ length: len + 1 }, (_, k) => [r1 + k * sr, c1 + k * sc]);
  }
  if (adr === 2 && adc === 1) {
    const sr = Math.sign(dr);
    return [[r1, c1], [r1 + sr, c1], [r2, c1], [r2, c2]];
  }
  if (adr === 1 && adc === 2) {
    const sc = Math.sign(dc);
    return [[r1, c1], [r1, c1 + sc], [r1, c2], [r2, c2]];
  }
  return null;
}

// Queen direction from (r, c) toward (sr, sc):
// 0=SELF, 1=N, 2=S, 3=E, 4=W, 5=NE, 6=NW, 7=SE, 8=SW, 9=NONE.
function dirFromSq(r, c, sr, sc) {
  const dr = sr - r;
  const dc = sc - c;
  if (dr === 0 && dc === 0) return 0;
  if (dr < 0 && dc === 0) return 1;
  if (dr > 0 && dc === 0) return 2;
  if (dr === 0 && dc > 0) return 3;
  if (dr === 0 && dc < 0) return 4;
  if (dr < 0 && dc > 0 && -dr === dc) return 5;
  if (dr < 0 && dc < 0 && dr === dc) return 6;
  if (dr > 0 && dc > 0 && dr === dc) return 7;
  if (dr > 0 && dc < 0 && dr === -dc) return 8;
  return 9;
}
const OPP_DIR = [-1, 2, 1, 4, 3, 8, 7, 6, 5, -1];

// 1. Legal chess move geometry NFA over [fr, tr, fc, tc, mp, sp].
// Phases FR->TR->FC->TC collapse coordinates into the set of legal (mp, sp) pairs.
function buildMoveGeomSpec(isWhite) {
  const ownP = isWhite ? WP : BP;
  const ownN = isWhite ? WN : BN;
  const ownB = isWhite ? WB : BB;
  const ownR = isWhite ? WR : BR;
  const ownQ = isWhite ? WQ : BQ;
  const ownK = isWhite ? WK : BK;
  const homeRow = isWhite ? 8 : 1;
  const pawnHomeRow = isWhite ? 7 : 2;
  const pawnDir = isWhite ? -1 : 1;
  const epRow = isWhite ? 4 : 5;

  function allowedKey(r1, r2, c1, c2) {
    const dr = r2 - r1;
    const dc = c2 - c1;
    if (dr === 0 && dc === 0) return '';
    const adr = Math.abs(dr);
    const adc = Math.abs(dc);
    const ok = [];
    if (
      (dr === pawnDir && dc === 0)
      || (r1 === pawnHomeRow && dr === 2 * pawnDir && dc === 0)
      || (dr === pawnDir && adc === 1)
    ) ok.push(`${ownP}:1`);
    if ((adr === 2 && adc === 1) || (adr === 1 && adc === 2)) ok.push(`${ownN}:1`);
    if (adr === adc) ok.push(`${ownB}:1`);
    if (dr === 0 || dc === 0) ok.push(`${ownR}:1`);
    if (dr === 0 || dc === 0 || adr === adc) ok.push(`${ownQ}:1`);
    if (Math.max(adr, adc) === 1) ok.push(`${ownK}:1`);
    if (r1 === epRow && dr === pawnDir && adc === 1) ok.push(`${ownP}:2`);
    if (r1 === homeRow && r2 === homeRow && c1 === 5 && c2 === 7) ok.push(`${ownK}:3`);
    if (r1 === homeRow && r2 === homeRow && c1 === 5 && c2 === 3) ok.push(`${ownK}:4`);
    return ok.join(',');
  }

  return NFA.encodeSpec({
    startState: { p: 'FR' },
    transition: (st, v) => {
      if (st.p === 'FR') return v <= 8 ? { p: 'TR', fr: v } : undefined;
      if (st.p === 'TR') {
        if (v > 8) return undefined;
        const rClass = st.fr === homeRow ? 'H'
          : st.fr === pawnHomeRow ? 'P'
          : st.fr === epRow ? 'E' : 'O';
        return { p: 'FC', rc: rClass, dr: v - st.fr };
      }
      if (st.p === 'FC') {
        if (v > 8) return undefined;
        return { p: 'TC', rc: st.rc, dr: st.dr, fc: v };
      }
      if (st.p === 'TC') {
        if (v > 8) return undefined;
        const r1 = st.rc === 'H' ? homeRow
          : st.rc === 'P' ? pawnHomeRow
          : st.rc === 'E' ? epRow : 3;
        const key = allowedKey(r1, r1 + st.dr, st.fc, v);
        return key ? { p: 'MP', key } : undefined;
      }
      if (st.p === 'MP') {
        const sps = st.key.split(',')
          .filter((pair) => Number(pair.split(':')[0]) === v)
          .map((pair) => Number(pair.split(':')[1]));
        return sps.length ? { p: 'SP', sps: sps.join(',') } : undefined;
      }
      if (st.p === 'SP') {
        return st.sps.split(',').includes(String(v)) ? { p: 'ACC' } : undefined;
      }
      return undefined;
    },
    accept: (st) => st.p === 'ACC',
  }, shape);
}

const moveGeomSpecs = [buildMoveGeomSpec(false), buildMoveGeomSpec(true)];
const moveGeomConstraints = Array.from({ length: 10 }, (_, i) => i + 1).map((t) => new NFA(
  moveGeomSpecs[t % 2],
  `move geom ply ${t}`,
  fr(t), tr(t), fc(t), tc(t), mp(t), sp(t),
));

// 2. En passant preceding-ply link over [sp[t], tc[t], sp[t-1], mp[t-1], fr[t-1], tr[t-1], fc[t-1], tc[t-1]].
// When sp[t] === 2, ply t-1 must be an opponent pawn double-push onto (epRow, tc[t]).
function buildEpLinkSpec(isWhite) {
  const oppP = isWhite ? BP : WP;
  const oppPawnHome = isWhite ? 2 : 7;
  const epRow = isWhite ? 4 : 5;
  return NFA.encodeSpec({
    startState: { p: 'SP' },
    transition: (st, v) => {
      if (st.p === 'SP') {
        if (v === 2) return { p: 'TC' };
        if (v >= 1 && v <= 4) return { p: 'SKIP', rem: 7 };
        return undefined;
      }
      if (st.p === 'SKIP') return st.rem <= 1 ? { p: 'ACC' } : { p: 'SKIP', rem: st.rem - 1 };
      if (st.p === 'TC') return v <= 8 ? { p: 'PSP', file: v } : undefined;
      if (st.p === 'PSP') return v === 1 ? { p: 'PMP', file: st.file } : undefined;
      if (st.p === 'PMP') return v === oppP ? { p: 'PFR', file: st.file } : undefined;
      if (st.p === 'PFR') return v === oppPawnHome ? { p: 'PTR', file: st.file } : undefined;
      if (st.p === 'PTR') return v === epRow ? { p: 'PFC', file: st.file } : undefined;
      if (st.p === 'PFC') return v === st.file ? { p: 'PTC', file: st.file } : undefined;
      if (st.p === 'PTC') return v === st.file ? { p: 'ACC' } : undefined;
      return undefined;
    },
    accept: (st) => st.p === 'ACC',
  }, shape);
}

const epLinkSpecs = [buildEpLinkSpec(false), buildEpLinkSpec(true)];
const epLinkConstraints = Array.from({ length: 9 }, (_, i) => i + 2).map((t) => new NFA(
  epLinkSpecs[t % 2],
  `ep link ply ${t}`,
  sp(t), tc(t), sp(t - 1), mp(t - 1), fr(t - 1), tr(t - 1), fc(t - 1), tc(t - 1),
));

// 3. Castling preconditions (plies 2..10):
// - Unmoved king and rook across all prior intermediate boards B[1..t-1].
// - King start and transit squares (e1/f1 or e1/d1; e8/f8 or e8/d8) not attacked on B[t-1].
function buildUnmovedSpec(targetSp, pieceVal) {
  return NFA.encodeSpec({
    startState: { p: 'SP' },
    transition: (st, v) => {
      if (st.p === 'SP') {
        if (v === targetSp) return { p: 'CHK' };
        if (v >= 1 && v <= 4) return { p: 'SKIP' };
        return undefined;
      }
      if (st.p === 'SKIP') return st;
      if (st.p === 'CHK') return v === pieceVal ? st : undefined;
      return undefined;
    },
    accept: (st) => st.p === 'CHK' || st.p === 'SKIP',
  }, shape);
}

// Guarded ray-safety NFA: [sp[t], ...rayOutwardOnPrevBoard]. Rejects if sp[t] === targetSp
// and the first non-empty square on the ray attacks the castling square.
function buildCastleRaySafeSpec(targetSp, isWhite, isDiag, pawnThreatAtStep1) {
  const oppR = isWhite ? BR : WR;
  const oppB = isWhite ? BB : WB;
  const oppQ = isWhite ? BQ : WQ;
  const oppK = isWhite ? BK : WK;
  const oppP = isWhite ? BP : WP;
  const sliders = isDiag ? [oppB, oppQ] : [oppR, oppQ];
  return NFA.encodeSpec({
    startState: { p: 'SP' },
    transition: (st, v) => {
      if (st.p === 'SP') {
        if (v === targetSp) return { p: 'STEP1' };
        if (v >= 1 && v <= 4) return { p: 'DONE' };
        return undefined;
      }
      if (st.p === 'DONE') return st;
      if (st.p === 'STEP1') {
        if (v === EMPTY) return { p: 'RAY' };
        if (v === oppK || sliders.includes(v) || (pawnThreatAtStep1 && v === oppP)) {
          return undefined;
        }
        return { p: 'DONE' };
      }
      if (st.p === 'RAY') {
        if (v === EMPTY) return st;
        return sliders.includes(v) ? undefined : { p: 'DONE' };
      }
      return undefined;
    },
    accept: (st) => st.p === 'DONE' || st.p === 'STEP1' || st.p === 'RAY',
  }, shape);
}

const castleConstraints = Array.from({ length: 9 }, (_, i) => i + 2).flatMap((t) => {
  const isWhite = t % 2 === 1;
  const homeRow = isWhite ? 8 : 1;
  const ownK = isWhite ? WK : BK;
  const ownR = isWhite ? WR : BR;
  const oppN = isWhite ? BN : WN;
  const prevBoard = boards[t - 2];
  const eFileSq = makeCellId(homeRow, 5);
  const rookKSq = makeCellId(homeRow, 8);
  const rookQSq = makeCellId(homeRow, 1);

  const histK = boards.slice(0, t - 1).map((b) => b.at(eFileSq));
  const histRK = boards.slice(0, t - 1).map((b) => b.at(rookKSq));
  const histRQ = boards.slice(0, t - 1).map((b) => b.at(rookQSq));

  const out = [
    new NFA(buildUnmovedSpec(3, ownK), `OO king unmoved ply ${t}`, sp(t), ...histK),
    new NFA(buildUnmovedSpec(3, ownR), `OO rook unmoved ply ${t}`, sp(t), ...histRK),
    new NFA(buildUnmovedSpec(4, ownK), `OOO king unmoved ply ${t}`, sp(t), ...histK),
    new NFA(buildUnmovedSpec(4, ownR), `OOO rook unmoved ply ${t}`, sp(t), ...histRQ),
  ];

  const checks = [
    { spVal: 3, sqs: [makeCellId(homeRow, 5), makeCellId(homeRow, 6)] },
    { spVal: 4, sqs: [makeCellId(homeRow, 5), makeCellId(homeRow, 4)] },
  ];
  for (const { spVal, sqs } of checks) {
    const knightKey = Pair.fnToKey((a, b) => !(a === spVal && b === oppN), shape);
    for (const sq of sqs) {
      const { row: sr, col: sc } = parseCellId(sq);
      for (const nb of graph.kingNeighbours(sq)) {
        const { row: nr, col: nc } = parseCellId(nb);
        const dr = nr - sr;
        const dc = nc - sc;
        const ray = graph.ray(sq, dr, dc).slice(1).map((c) => prevBoard.at(c));
        const isDiag = dr !== 0 && dc !== 0;
        const pawnThreat = isDiag && (isWhite ? dr === -1 : dr === 1);
        out.push(new NFA(
          buildCastleRaySafeSpec(spVal, isWhite, isDiag, pawnThreat),
          `castle safe ply ${t}`,
          sp(t), ...ray,
        ));
      }
      for (const target of allCells) {
        const { row: tr0, col: tc0 } = parseCellId(target);
        if (Math.abs(tr0 - sr) * Math.abs(tc0 - sc) === 2) {
          out.push(new Pair(
            knightKey, `castle knight safe ply ${t}`, sp(t), prevBoard.at(target),
          ));
        }
      }
    }
  }
  return out;
});

// 4. Per-square board transition NFA:
// Inputs: [sp, fr, fc, tr, tc, mp, (B_prev if not constant), (B_next if not constant)].
// Determines square role (FROM, TO_S/TO_D/TO_K, BETWEEN, EP, CASTLE, OTHER) and enforces
// exact piece placement, captures, empty sliding paths, and pawn promotion.
function buildSquareTransSpec(r, c, isWhite, fixedPrev, fixedNext) {
  const ownP = isWhite ? WP : BP;
  const ownR = isWhite ? WR : BR;
  const ownK = isWhite ? WK : BK;
  const oppP = isWhite ? BP : WP;
  const homeRow = isWhite ? 8 : 1;
  const promoRow = isWhite ? 1 : 8;
  const epRow = isWhite ? 4 : 5;
  const epDestRow = isWhite ? 3 : 6;
  const isOwn = (v) => (isWhite ? (v >= 2 && v <= 7) : (v >= 8 && v <= 13));
  const isOppNonKing = (v) => (isWhite ? (v >= 8 && v <= 12) : (v >= 2 && v <= 6));
  const isPromo = (v) => (isWhite ? (v >= 3 && v <= 6) : (v >= 9 && v <= 12));

  function finishCheck(act, prev, next) {
    if (act === 'EQ') return prev === next;
    if (act === 'EMPTY_STAY') return prev === EMPTY && next === EMPTY;
    if (act === 'K_OUT') return prev === ownK && next === EMPTY;
    if (act === 'K_IN') return prev === EMPTY && next === ownK;
    if (act === 'R_OUT') return prev === ownR && next === EMPTY;
    if (act === 'R_IN') return prev === EMPTY && next === ownR;
    if (act === 'EP_FROM') return prev === ownP && next === EMPTY;
    if (act === 'EP_CAP') return prev === oppP && next === EMPTY;
    if (act === 'EP_TO') return prev === EMPTY && next === ownP;
    if (act.startsWith('F_')) return prev === Number(act.slice(2)) && next === EMPTY;
    if (act.startsWith('TS_')) {
      const piece = Number(act.slice(3));
      if (piece === ownP) {
        if (prev !== EMPTY) return false;
        return r === promoRow ? isPromo(next) : next === ownP;
      }
      return (prev === EMPTY || isOppNonKing(prev)) && next === piece;
    }
    if (act.startsWith('TD_')) {
      const piece = Number(act.slice(3));
      if (piece === ownP) {
        if (!isOppNonKing(prev)) return false;
        return r === promoRow ? isPromo(next) : next === ownP;
      }
      return (prev === EMPTY || isOppNonKing(prev)) && next === piece;
    }
    if (act.startsWith('TK_')) {
      const piece = Number(act.slice(3));
      return (prev === EMPTY || isOppNonKing(prev)) && next === piece;
    }
    return false;
  }

  function enterEnd(act) {
    if (fixedPrev !== null && fixedNext !== null) {
      return finishCheck(act, fixedPrev, fixedNext) ? { p: 'ACC' } : undefined;
    }
    if (fixedPrev !== null) {
      let any = false;
      for (let nxt = 1; nxt <= 13; nxt++) {
        if (finishCheck(act, fixedPrev, nxt)) { any = true; break; }
      }
      return any ? { p: 'READ_NEXT', act, prev: fixedPrev } : undefined;
    }
    return { p: 'READ_PREV', act };
  }

  return NFA.encodeSpec({
    startState: { p: 'SP' },
    transition: (st, v) => {
      if (st.p === 'SP') {
        if (v === 1) return { p: 'N_FR' };
        if (v === 2) {
          if (r !== epRow && r !== epDestRow) return { p: 'SKIP', rem: 5, act: 'EQ' };
          return { p: 'EP_FR' };
        }
        if (v === 3) {
          let act = 'EQ';
          if (r === homeRow) {
            if (c === 5) act = 'K_OUT';
            else if (c === 6) act = 'R_IN';
            else if (c === 7) act = 'K_IN';
            else if (c === 8) act = 'R_OUT';
          }
          return { p: 'SKIP', rem: 5, act };
        }
        if (v === 4) {
          let act = 'EQ';
          if (r === homeRow) {
            if (c === 5) act = 'K_OUT';
            else if (c === 4) act = 'R_IN';
            else if (c === 3) act = 'K_IN';
            else if (c === 2) act = 'EMPTY_STAY';
            else if (c === 1) act = 'R_OUT';
          }
          return { p: 'SKIP', rem: 5, act };
        }
        return undefined;
      }
      if (st.p === 'SKIP') {
        return st.rem <= 1 ? enterEnd(st.act) : { p: 'SKIP', rem: st.rem - 1, act: st.act };
      }
      if (st.p === 'EP_FR') return v === epRow ? { p: 'EP_FC' } : undefined;
      if (st.p === 'EP_FC') return v <= 8 ? { p: 'EP_TR', fc: v } : undefined;
      if (st.p === 'EP_TR') return v === epDestRow ? { p: 'EP_TC', fc: st.fc } : undefined;
      if (st.p === 'EP_TC') {
        if (v > 8) return undefined;
        let act = 'EQ';
        if (r === epRow && c === st.fc) act = 'EP_FROM';
        else if (r === epRow && c === v) act = 'EP_CAP';
        else if (r === epDestRow && c === v) act = 'EP_TO';
        return { p: 'SKIP', rem: 1, act };
      }
      if (st.p === 'N_FR') return v <= 8 ? { p: 'N_FC', fr: v } : undefined;
      if (st.p === 'N_FC') return v <= 8 ? { p: 'N_TR', d1: dirFromSq(r, c, st.fr, v) } : undefined;
      if (st.p === 'N_TR') return v <= 8 ? { p: 'N_TC', d1: st.d1, tr: v } : undefined;
      if (st.p === 'N_TC') {
        if (v > 8) return undefined;
        const d2 = dirFromSq(r, c, st.tr, v);
        let role = 'OTHER';
        if (st.d1 === 0) {
          if (d2 === 0) return undefined;
          role = 'FROM';
        } else if (d2 === 0) {
          if (st.d1 >= 1 && st.d1 <= 4) role = 'TO_S';
          else if (st.d1 >= 5 && st.d1 <= 8) role = 'TO_D';
          else role = 'TO_K';
        } else if (st.d1 >= 1 && st.d1 <= 8 && OPP_DIR[st.d1] === d2) {
          role = 'BETWEEN';
        }
        return { p: 'N_MP', role };
      }
      if (st.p === 'N_MP') {
        if (!isOwn(v)) return undefined;
        if (st.role === 'OTHER') return enterEnd('EQ');
        if (st.role === 'BETWEEN') return enterEnd('EMPTY_STAY');
        if (st.role === 'FROM') return enterEnd(`F_${v}`);
        if (st.role === 'TO_S') return enterEnd(`TS_${v}`);
        if (st.role === 'TO_D') return enterEnd(`TD_${v}`);
        if (st.role === 'TO_K') return enterEnd(`TK_${v}`);
        return undefined;
      }
      if (st.p === 'READ_PREV') {
        if (fixedNext !== null) {
          return finishCheck(st.act, v, fixedNext) ? { p: 'ACC' } : undefined;
        }
        let any = false;
        for (let nxt = 1; nxt <= 13; nxt++) {
          if (finishCheck(st.act, v, nxt)) { any = true; break; }
        }
        return any ? { p: 'READ_NEXT', act: st.act, prev: v } : undefined;
      }
      if (st.p === 'READ_NEXT') {
        return finishCheck(st.act, st.prev, v) ? { p: 'ACC' } : undefined;
      }
      return undefined;
    },
    accept: (st) => st.p === 'ACC',
  }, shape);
}

const whiteMidSqSpecs = {};
const blackMidSqSpecs = {};
for (const id of allCells) {
  const { row, col } = parseCellId(id);
  whiteMidSqSpecs[id] = buildSquareTransSpec(row, col, true, null, null);
  blackMidSqSpecs[id] = buildSquareTransSpec(row, col, false, null, null);
}

const boardTransConstraints = Array.from({ length: 10 }, (_, i) => i + 1).flatMap((t) => {
  const isWhite = t % 2 === 1;
  return allCells.map((id) => {
    const { row, col } = parseCellId(id);
    if (t === 1) {
      const spec = buildSquareTransSpec(row, col, true, INIT_BOARD[row - 1][col - 1], null);
      return new NFA(spec, `trans p1 ${id}`, sp(t), fr(t), fc(t), tr(t), tc(t), mp(t), boards[0].at(id));
    }
    if (t === 10) {
      const spec = buildSquareTransSpec(row, col, false, null, FINAL_BOARD[row - 1][col - 1]);
      return new NFA(spec, `trans p10 ${id}`, sp(t), fr(t), fc(t), tr(t), tc(t), mp(t), boards[8].at(id));
    }
    const spec = isWhite ? whiteMidSqSpecs[id] : blackMidSqSpecs[id];
    return new NFA(
      spec, `trans p${t} ${id}`,
      sp(t), fr(t), fc(t), tr(t), tc(t), mp(t),
      boards[t - 2].at(id), boards[t - 1].at(id),
    );
  });
});

// 5. No leaving own king in check after ply t (intermediate boards B[1..9]).
// Ortho NFA: forbids ownK seeing oppR/oppQ across empties or adjacent oppK.
function buildNoOrthoCheckSpec(isWhite) {
  const ownK = isWhite ? WK : BK;
  const oppR = isWhite ? BR : WR;
  const oppQ = isWhite ? BQ : WQ;
  const oppK = isWhite ? BK : WK;
  return NFA.encodeSpec({
    startState: { p: 'IDLE' },
    transition: (st, v) => {
      if (v === EMPTY) {
        if (st.p === 'K_ADJ') return { p: 'K_FAR' };
        if (st.p === 'OK_ADJ') return { p: 'IDLE' };
        return st;
      }
      if (v === ownK) return (st.p === 'ATK' || st.p === 'OK_ADJ') ? undefined : { p: 'K_ADJ' };
      if (v === oppR || v === oppQ) {
        return (st.p === 'K_ADJ' || st.p === 'K_FAR') ? undefined : { p: 'ATK' };
      }
      if (v === oppK) return st.p === 'K_ADJ' ? undefined : { p: 'OK_ADJ' };
      return { p: 'IDLE' };
    },
    accept: () => true,
  }, shape);
}

// Diagonal NFA (scanned top-to-bottom, row increasing): forbids ownK seeing oppB/oppQ
// across empties, adjacent oppK, or adjacent oppP in its attacking direction.
function buildNoDiagCheckSpec(isWhite) {
  const ownK = isWhite ? WK : BK;
  const oppB = isWhite ? BB : WB;
  const oppQ = isWhite ? BQ : WQ;
  const oppK = isWhite ? BK : WK;
  const oppP = isWhite ? BP : WP;
  return NFA.encodeSpec({
    startState: { p: 'IDLE' },
    transition: (st, v) => {
      if (v === EMPTY) {
        if (st.p === 'K_ADJ') return { p: 'K_FAR' };
        if (st.p === 'OK_ADJ' || st.p === 'BP_ADJ') return { p: 'IDLE' };
        return st;
      }
      if (v === ownK) {
        if (st.p === 'ATK' || st.p === 'OK_ADJ' || (isWhite && st.p === 'BP_ADJ')) return undefined;
        return { p: 'K_ADJ' };
      }
      if (v === oppB || v === oppQ) {
        return (st.p === 'K_ADJ' || st.p === 'K_FAR') ? undefined : { p: 'ATK' };
      }
      if (v === oppK) return st.p === 'K_ADJ' ? undefined : { p: 'OK_ADJ' };
      if (v === oppP) {
        if (!isWhite && st.p === 'K_ADJ') return undefined;
        return isWhite ? { p: 'BP_ADJ' } : { p: 'IDLE' };
      }
      return { p: 'IDLE' };
    },
    accept: () => true,
  }, shape);
}

const noOrthoCheckSpecs = [buildNoOrthoCheckSpec(false), buildNoOrthoCheckSpec(true)];
const noDiagCheckSpecs = [buildNoDiagCheckSpec(false), buildNoDiagCheckSpec(true)];
const noKnightCheckKeys = [
  Pair.fnToKey((a, b) => !((a === BK && b === WN) || (a === WN && b === BK)), shape),
  Pair.fnToKey((a, b) => !((a === WK && b === BN) || (a === BN && b === WK)), shape),
];

// All 26 diagonals of length >= 2, ordered top-to-bottom (row strictly increasing).
const ALL_DIAGS = [
  ...Array.from({ length: 13 }, (_, i) => i + 3).map((s) => (
    Array.from({ length: 8 }, (_, r0) => [r0 + 1, s - (r0 + 1)])
      .filter(([, c]) => c >= 1 && c <= 8)
  )),
  ...Array.from({ length: 13 }, (_, i) => i - 6).map((d) => (
    Array.from({ length: 8 }, (_, r0) => [r0 + 1, (r0 + 1) - d])
      .filter(([, c]) => c >= 1 && c <= 8)
  )),
].filter((diag) => diag.length >= 2);

const KNIGHT_POS_OFFSETS = [[1, 2], [1, -2], [2, 1], [2, -1]];
const noCheckConstraints = boards.flatMap((board, idx) => {
  const ply = idx + 1;
  const sideIdx = ply % 2;
  const rows = graph.rows().map((row) => new NFA(
    noOrthoCheckSpecs[sideIdx], `no ortho check p${ply}`, ...board.at(row),
  ));
  const cols = graph.columns().map((col) => new NFA(
    noOrthoCheckSpecs[sideIdx], `no ortho check p${ply}`, ...board.at(col),
  ));
  const diags = ALL_DIAGS.map((d) => new NFA(
    noDiagCheckSpecs[sideIdx],
    `no diag check p${ply}`,
    ...d.map(([r, c]) => board.at(makeCellId(r, c))),
  ));
  const knightPairs = KNIGHT_POS_OFFSETS.map(([dr, dc]) => {
    const targets = allCells
      .filter((id) => graph.step(id, dr, dc) !== null)
      .map((id) => board.at(id));
    const baseGrid = makeCellId(1, dc > 0 ? 1 : 1 - dc);
    const baseCell = board.at(baseGrid);
    const mateCell = board.at(graph.step(baseGrid, dr, dc));
    return new Replicate(
      [new Pair(noKnightCheckKeys[sideIdx], `no knight check p${ply}`, baseCell, mateCell)],
      Replicate.encodeTargetCells(targets, baseCell, board),
      baseCell,
    );
  });
  return [...rows, ...cols, ...diags, ...knightPairs];
});

// 6. Region Sum Line constraints for odd-numbered moves (plies 1, 2, 5, 6, 9, 10).
// Every 2x4 box visited by a multi-box move line has its visited digits sum to
// S = 9*(sHi - 1) + sLo in 1..18; single-box moves pin (sHi, sLo) = (1, 1).
function buildBoxRslSpec(boxR0, boxC0) {
  return NFA.encodeSpec({
    startState: { p: 0 },
    transition: (st, v) => {
      if (st.p === 0) return v <= 8 ? { p: 1, fr: v } : undefined;
      if (st.p === 1) return v <= 8 ? { p: 2, fr: st.fr, fc: v } : undefined;
      if (st.p === 2) return v <= 8 ? { p: 3, fr: st.fr, fc: st.fc, tr: v } : undefined;
      if (st.p === 3) {
        if (v > 8) return undefined;
        const line = moveLineCells(st.fr, st.fc, st.tr, v);
        if (!line) return undefined;
        let mask = 0;
        let outside = false;
        for (const [r, c] of line) {
          if (r >= boxR0 && r <= boxR0 + 1 && c >= boxC0 && c <= boxC0 + 3) {
            mask |= (1 << ((r - boxR0) * 4 + (c - boxC0)));
          } else {
            outside = true;
          }
        }
        if (mask === 0 || !outside) return { p: 99, rem: 10 };
        return { p: 4, idx: 0, mask, sum: 0 };
      }
      if (st.p === 99) return st.rem <= 1 ? { p: 100 } : { p: 99, rem: st.rem - 1 };
      if (st.p === 4) {
        if (v > 8) return undefined;
        const nextSum = (st.mask & 1) ? st.sum + v : st.sum;
        if (nextSum > 18) return undefined;
        const nextMask = st.mask >> 1;
        const nextIdx = st.idx + 1;
        if (nextIdx === 8) return { p: 5, sum: nextSum };
        if (nextMask === 0) return { p: 40, rem: 8 - nextIdx, sum: nextSum };
        return { p: 4, idx: nextIdx, mask: nextMask, sum: nextSum };
      }
      if (st.p === 40) {
        if (v > 8) return undefined;
        return st.rem <= 1 ? { p: 5, sum: st.sum } : { p: 40, rem: st.rem - 1, sum: st.sum };
      }
      if (st.p === 5) {
        if (v !== 1 && v !== 2) return undefined;
        const needLo = st.sum - (v - 1) * 9;
        return (needLo >= 1 && needLo <= 9) ? { p: 6, needLo } : undefined;
      }
      if (st.p === 6) return v === st.needLo ? { p: 100 } : undefined;
      return undefined;
    },
    accept: (st) => st.p === 100,
  }, shape);
}

const rslSingleBoxPinSpec = NFA.encodeSpec({
  startState: { p: 'FR' },
  transition: (st, v) => {
    if (st.p === 'FR') return v <= 8 ? { p: 'FC', br: Math.floor((v - 1) / 2) } : undefined;
    if (st.p === 'FC') return v <= 8 ? { p: 'TR', b1: st.br * 2 + Math.floor((v - 1) / 4) } : undefined;
    if (st.p === 'TR') return v <= 8 ? { p: 'TC', b1: st.b1, br: Math.floor((v - 1) / 2) } : undefined;
    if (st.p === 'TC') {
      if (v > 8) return undefined;
      const b2 = st.br * 2 + Math.floor((v - 1) / 4);
      return { p: 'SHI', same: st.b1 === b2 };
    }
    if (st.p === 'SHI') {
      if (v !== 1 && v !== 2) return undefined;
      if (st.same && v !== 1) return undefined;
      return { p: 'SLO', same: st.same };
    }
    if (st.p === 'SLO') {
      if (v < 1 || v > 9) return undefined;
      return (st.same && v !== 1) ? undefined : { p: 'ACC' };
    }
    return undefined;
  },
  accept: (st) => st.p === 'ACC',
}, shape);

const boxRslSpecs = graph.boxes().map((cells) => {
  const { row, col } = parseCellId(cells[0]);
  return { spec: buildBoxRslSpec(row, col), cells };
});

const rslConstraints = RSL_PLIES.flatMap((t, idx) => [
  new NFA(rslSingleBoxPinSpec, `rsl pin p${t}`, fr(t), fc(t), tr(t), tc(t), sHi(idx), sLo(idx)),
  ...boxRslSpecs.map(({ spec, cells }, bIdx) => new NFA(
    spec, `rsl p${t} b${bIdx + 1}`,
    fr(t), fc(t), tr(t), tc(t), ...cells, sHi(idx), sLo(idx),
  )),
]);

// 7. Renban Line constraints for even-numbered moves (plies 3, 4, 7, 8):
// - Span matches move line length: hi - lo + 1 === |L|.
// - Every cell on L satisfies lo <= digit <= hi.
// - No repeats on L: rows/cols are Sudoku houses; knight L-path's only non-house/
//   non-king pair is (from, to), forced distinct via vFrom != vTo; diagonals of
//   length >= 3 are checked by two 4-bit seen-digit NFAs ({1..4} and {5..8}).
const renbanLenSpec = NFA.encodeSpec({
  startState: { p: 'FR' },
  transition: (st, v) => {
    if (st.p === 'FR') return v <= 8 ? { p: 'TR', fr: v } : undefined;
    if (st.p === 'TR') return v <= 8 ? { p: 'FC', adr: Math.abs(v - st.fr) } : undefined;
    if (st.p === 'FC') return v <= 8 ? { p: 'TC', adr: st.adr, fc: v } : undefined;
    if (st.p === 'TC') {
      if (v > 8) return undefined;
      const adc = Math.abs(v - st.fc);
      const adr = st.adr;
      let span = 0;
      if ((adr === 0 && adc > 0) || (adc === 0 && adr > 0) || (adr === adc && adr > 0)) {
        span = Math.max(adr, adc);
      } else if ((adr === 2 && adc === 1) || (adr === 1 && adc === 2)) {
        span = 3;
      } else {
        return undefined;
      }
      return { p: 'LO', span };
    }
    if (st.p === 'LO') return (v <= 8 && v + st.span <= 8) ? { p: 'HI', need: v + st.span } : undefined;
    if (st.p === 'HI') return v === st.need ? { p: 'ACC' } : undefined;
    return undefined;
  },
  accept: (st) => st.p === 'ACC',
}, shape);

function buildCellRenbanSpec(r, c) {
  function fromTag(r1, c1) {
    const dr = r1 - r;
    const dc = c1 - c;
    if (dr === 0 && dc === 0) return 'S';
    if ((dr === 0 && Math.abs(dc) <= 2) || (dc === 0 && Math.abs(dr) <= 2)) {
      return `O:${dr},${dc}`;
    }
    return `D:${dirFromSq(r, c, r1, c1)}`;
  }

  function isOnMoveLine(tag, r2, c2) {
    if (tag === 'S') return true;
    if (r2 === r && c2 === c) return true;
    if (tag.startsWith('O:')) {
      const [dr1, dc1] = tag.slice(2).split(',').map(Number);
      const d1 = dirFromSq(r, c, r + dr1, c + dc1);
      const d2 = dirFromSq(r, c, r2, c2);
      if (d1 >= 1 && d1 <= 8 && OPP_DIR[d1] === d2) return true;
      const kdr = r2 - (r + dr1);
      const kdc = c2 - (c + dc1);
      if (Math.abs(kdr) === 2 && Math.abs(kdc) === 1) {
        const sr = Math.sign(kdr);
        if (dc1 === 0 && (dr1 === -sr || dr1 === -2 * sr)) return true;
      } else if (Math.abs(kdr) === 1 && Math.abs(kdc) === 2) {
        const sc = Math.sign(kdc);
        if (dr1 === 0 && (dc1 === -sc || dc1 === -2 * sc)) return true;
      }
      return false;
    }
    const d1 = Number(tag.slice(2));
    const d2 = dirFromSq(r, c, r2, c2);
    return d1 >= 1 && d1 <= 8 && OPP_DIR[d1] === d2;
  }

  return NFA.encodeSpec({
    startState: { p: 'FR' },
    transition: (st, v) => {
      if (st.p === 'FR') return v <= 8 ? { p: 'FC', fr: v } : undefined;
      if (st.p === 'FC') return v <= 8 ? { p: 'TR', tag: fromTag(st.fr, v) } : undefined;
      if (st.p === 'TR') return v <= 8 ? { p: 'TC', tag: st.tag, tr: v } : undefined;
      if (st.p === 'TC') {
        if (v > 8) return undefined;
        return isOnMoveLine(st.tag, st.tr, v) ? { p: 'LO' } : { p: 'SKIP', rem: 3 };
      }
      if (st.p === 'SKIP') return st.rem <= 1 ? { p: 'ACC' } : { p: 'SKIP', rem: st.rem - 1 };
      if (st.p === 'LO') return v <= 8 ? { p: 'HI', lo: v } : undefined;
      if (st.p === 'HI') return (v >= st.lo && v <= 8) ? { p: 'VAL', lo: st.lo, hi: v } : undefined;
      if (st.p === 'VAL') return (v >= st.lo && v <= st.hi) ? { p: 'ACC' } : undefined;
      return undefined;
    },
    accept: (st) => st.p === 'ACC',
  }, shape);
}

const cellRenbanSpecs = allCells.map((id) => {
  const { row, col } = parseCellId(id);
  return { id, spec: buildCellRenbanSpec(row, col) };
});

function buildRowLookupSpec(rowIdx) {
  return NFA.encodeSpec({
    startState: { p: 'R' },
    transition: (st, v) => {
      if (st.p === 'R') {
        if (v > 8) return undefined;
        return v === rowIdx ? { p: 'C' } : { p: 'SKIP', rem: 10 };
      }
      if (st.p === 'SKIP') return st.rem <= 1 ? { p: 'ACC' } : { p: 'SKIP', rem: st.rem - 1 };
      if (st.p === 'C') return v <= 8 ? { p: 'V', col: v } : undefined;
      if (st.p === 'V') return v <= 8 ? { p: 'SCAN', col: st.col, val: v, idx: 1 } : undefined;
      if (st.p === 'SCAN') {
        if (v > 8) return undefined;
        if (st.idx === st.col && v !== st.val) return undefined;
        if (st.idx === 8) return { p: 'ACC' };
        return { p: 'SCAN', col: st.col, val: st.val, idx: st.idx + 1 };
      }
      return undefined;
    },
    accept: (st) => st.p === 'ACC',
  }, shape);
}

const rowLookupSpecs = graph.rows().map((rowCells, i) => ({
  spec: buildRowLookupSpec(i + 1),
  rowCells,
}));

function buildDiagNoRepeatSpec(diag, digitOffset) {
  const posMap = new Map(diag.map(([r, c], i) => [`${r},${c}`, i]));
  const L = diag.length;
  return NFA.encodeSpec({
    startState: { p: 'FR' },
    transition: (st, v) => {
      if (st.p === 'FR') return v <= 8 ? { p: 'FC', fr: v } : undefined;
      if (st.p === 'FC') {
        if (v > 8) return undefined;
        const i1 = posMap.get(`${st.fr},${v}`);
        return i1 === undefined ? { p: 'SKIP', rem: L + 2 } : { p: 'TR', i1 };
      }
      if (st.p === 'TR') return v <= 8 ? { p: 'TC', i1: st.i1, tr: v } : undefined;
      if (st.p === 'TC') {
        if (v > 8) return undefined;
        const i2 = posMap.get(`${st.tr},${v}`);
        if (i2 === undefined || Math.abs(i2 - st.i1) < 2) return { p: 'SKIP', rem: L };
        return { p: 'SCAN', idx: 0, a: Math.min(st.i1, i2), b: Math.max(st.i1, i2), mask: 0 };
      }
      if (st.p === 'SKIP') return st.rem <= 1 ? { p: 'ACC' } : { p: 'SKIP', rem: st.rem - 1 };
      if (st.p === 'SCAN') {
        if (v > 8) return undefined;
        let nextMask = st.mask;
        if (st.idx >= st.a && st.idx <= st.b) {
          const bitIdx = v - digitOffset;
          if (bitIdx >= 0 && bitIdx < 4) {
            const bit = 1 << bitIdx;
            if ((nextMask & bit) !== 0) return undefined;
            nextMask |= bit;
          }
        }
        const nextIdx = st.idx + 1;
        if (nextIdx === L) return { p: 'ACC' };
        if (nextIdx > st.b) return { p: 'SKIP', rem: L - nextIdx };
        return { p: 'SCAN', idx: nextIdx, a: st.a, b: st.b, mask: nextMask };
      }
      return undefined;
    },
    accept: (st) => st.p === 'ACC',
  }, shape);
}

const longDiags = ALL_DIAGS.filter((d) => d.length >= 3).map((d) => ({
  cells: d.map(([r, c]) => makeCellId(r, c)),
  specLo: buildDiagNoRepeatSpec(d, 1),
  specHi: buildDiagNoRepeatSpec(d, 5),
}));

const renbanConstraints = RENBAN_PLIES.flatMap((t, idx) => [
  new NFA(renbanLenSpec, `renban len p${t}`, fr(t), tr(t), fc(t), tc(t), rLo(idx), rHi(idx)),
  new AllDifferent(rVFrom(idx), rVTo(idx)),
  ...rowLookupSpecs.flatMap(({ spec, rowCells }, rIdx) => [
    new NFA(spec, `vFrom p${t} r${rIdx + 1}`, fr(t), fc(t), rVFrom(idx), ...rowCells),
    new NFA(spec, `vTo p${t} r${rIdx + 1}`, tr(t), tc(t), rVTo(idx), ...rowCells),
  ]),
  ...cellRenbanSpecs.map(({ id, spec }) => new NFA(
    spec, `renban rng p${t} ${id}`,
    fr(t), fc(t), tr(t), tc(t), rLo(idx), rHi(idx), id,
  )),
  ...longDiags.flatMap(({ cells, specLo, specHi }, dIdx) => [
    new NFA(specLo, `renban dLo p${t} d${dIdx}`, fr(t), fc(t), tr(t), tc(t), ...cells),
    new NFA(specHi, `renban dHi p${t} d${dIdx}`, fr(t), fc(t), tr(t), tc(t), ...cells),
  ]),
]);

return [
  shape,
  new AntiKing(),
  ...dots,
  gridDomain,
  ...boardVars,
  moveVar,
  rslVar,
  renbanVar,
  ...varDomains,
  ...moveGeomConstraints,
  ...epLinkConstraints,
  ...castleConstraints,
  ...boardTransConstraints,
  ...noCheckConstraints,
  ...rslConstraints,
  ...renbanConstraints,
];
