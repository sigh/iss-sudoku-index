// Title: Ein echtes Schachsudoku
// Author: Christian Konig (CJK)
// Video: https://www.youtube.com/watch?v=qIocZZR72Xw
// Source: https://app.crackingthecryptic.com/sudoku/jMQR24JRBN

// Rules encoded:
// - 8x8 Sudoku with 2x4 boxes, digits 1-8, and givens R5C4=2, R5C5=1.
// - All 32 standard chess pieces start in their standard initial squares
//   (Black on R1-R2, White on R7-R8), each carrying a printed digit 1-8.
// - Each piece moves 0 or 1 times by standard non-capturing, non-castling
//   chess moves; no two pieces share a final square; each piece's printed
//   digit appears in its final Sudoku cell.
// - Move-history acyclicity and path clearance: a moved piece can only land
//   on or pass through squares whose original occupant moved earlier, and
//   can only land on a square after every piece passing through it has moved.
//   Encoded via a canonical longest-chain depth code per piece (1 = unmoved,
//   2..16 = 1 + max predecessor depth, supporting chains up to length 15)
//   and per-square max-passer-depth overlays.
// - Turn-count balance and final-position check legality: at least one White
//   move has been made; nW - nB is 0 (White to move, Black King not in check)
//   or 1 (Black to move, White King not in check).
//
// Omitted sequence-level rules (not statically expressible without
// non-canonical move-order witnesses):
// - Strict turn-by-turn White/Black alternation along the move DAG beyond
//   the aggregate move-count balance nW - nB in {0, 1}.
// - Intermediate-turn check legality (neither king left in check after any
//   intermediate move, and forced responses to intermediate checks).
// - Game-not-over condition ("in the middle of a game": final position is
//   neither checkmate nor stalemate).

const shape = new Shape('8x8', 16);
const graph = cellGraph(shape);
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

// Initial 32 chess pieces and their carried digits from the drawn overlays
// (rows R1-R2 = Black ranks 8-7; rows R7-R8 = White ranks 2-1).
const PIECES = [
  { row: 1, col: 1, type: 'r', color: 'B', digit: 5 },
  { row: 1, col: 2, type: 'n', color: 'B', digit: 5 },
  { row: 1, col: 3, type: 'b', color: 'B', digit: 6 },
  { row: 1, col: 4, type: 'q', color: 'B', digit: 3 },
  { row: 1, col: 5, type: 'k', color: 'B', digit: 3 },
  { row: 1, col: 6, type: 'b', color: 'B', digit: 7 },
  { row: 1, col: 7, type: 'n', color: 'B', digit: 1 },
  { row: 1, col: 8, type: 'r', color: 'B', digit: 3 },
  { row: 2, col: 1, type: 'p', color: 'B', digit: 1 },
  { row: 2, col: 2, type: 'p', color: 'B', digit: 4 },
  { row: 2, col: 3, type: 'p', color: 'B', digit: 6 },
  { row: 2, col: 4, type: 'p', color: 'B', digit: 3 },
  { row: 2, col: 5, type: 'p', color: 'B', digit: 7 },
  { row: 2, col: 6, type: 'p', color: 'B', digit: 6 },
  { row: 2, col: 7, type: 'p', color: 'B', digit: 1 },
  { row: 2, col: 8, type: 'p', color: 'B', digit: 5 },
  { row: 7, col: 1, type: 'P', color: 'W', digit: 5 },
  { row: 7, col: 2, type: 'P', color: 'W', digit: 8 },
  { row: 7, col: 3, type: 'P', color: 'W', digit: 7 },
  { row: 7, col: 4, type: 'P', color: 'W', digit: 5 },
  { row: 7, col: 5, type: 'P', color: 'W', digit: 2 },
  { row: 7, col: 6, type: 'P', color: 'W', digit: 5 },
  { row: 7, col: 7, type: 'P', color: 'W', digit: 7 },
  { row: 7, col: 8, type: 'P', color: 'W', digit: 7 },
  { row: 8, col: 1, type: 'R', color: 'W', digit: 6 },
  { row: 8, col: 2, type: 'N', color: 'W', digit: 8 },
  { row: 8, col: 3, type: 'B', color: 'W', digit: 5 },
  { row: 8, col: 4, type: 'Q', color: 'W', digit: 3 },
  { row: 8, col: 5, type: 'K', color: 'W', digit: 3 },
  { row: 8, col: 6, type: 'B', color: 'W', digit: 4 },
  { row: 8, col: 7, type: 'N', color: 'W', digit: 8 },
  { row: 8, col: 8, type: 'R', color: 'W', digit: 6 },
];

const ORTHO_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const KNIGHT_JUMPS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const generateMoves = (piece) => {
  const startCell = makeCellId(piece.row, piece.col);
  const moves = [{ dest: startCell, mid: [] }];
  const t = piece.type.toUpperCase();
  if (piece.type === 'P' || piece.type === 'p') {
    const dir = piece.type === 'P' ? -1 : 1;
    const step1 = graph.step(startCell, dir, 0);
    const step2 = graph.step(step1, dir, 0);
    moves.push({ dest: step1, mid: [] });
    moves.push({ dest: step2, mid: [step1] });
  } else if (t === 'N') {
    for (const [dr, dc] of KNIGHT_JUMPS) {
      const dest = graph.step(startCell, dr, dc);
      if (dest) moves.push({ dest, mid: [] });
    }
  } else if (t === 'K') {
    for (const dest of graph.kingNeighbours(startCell)) {
      moves.push({ dest, mid: [] });
    }
  } else {
    const dirs = [
      ...(t === 'R' || t === 'Q' ? ORTHO_DIRS : []),
      ...(t === 'B' || t === 'Q' ? DIAG_DIRS : []),
    ];
    for (const [dr, dc] of dirs) {
      const ray = graph.ray(startCell, dr, dc).slice(1);
      ray.forEach((dest, i) => {
        moves.push({ dest, mid: ray.slice(0, i) });
      });
    }
  }
  return moves;
};

// Enrich pieces with start cell, candidate moves, and Var slot indices.
let nonQueenCount = 0;
let queenCount = 0;
const pieces = PIECES.map((p, idx) => {
  const isQueen = p.type.toUpperCase() === 'Q';
  const slot = isQueen ? queenCount++ : nonQueenCount++;
  return {
    ...p,
    id: idx,
    startCell: makeCellId(p.row, p.col),
    isQueen,
    slot,
    moves: generateMoves(p),
  };
});

// Auxiliary Vars:
// - VP (30): non-queen piece destination index (1 = unmoved, 2..k = moves).
// - VQ (2x2): two queens' destination indices split base-11 into (hi in 1..2,
//   lo in 1..11) to stay within the 16-value limit for their 22 destinations
//   (moveIdx = (hi - 1) * 11 + lo; (1, 1) = unmoved).
// - VL (8x8): per-square final lander code (1 = empty, 2..k+1 = piece index
//   in landersByCell[cell]).
// - VD (32): canonical precedence-DAG depth per piece (1 = unmoved, 2..16 =
//   1 + max predecessor depth).
// - VX (8x8): per-square max VD among pieces passing strictly through the
//   square (1 if none pass).
// - VM (32): per-piece moved flag (1 = unmoved, 2 = moved) for move-count sum.
// - VT (1): side-to-move / balance indicator (1: nW = nB, White to move;
//   2: nW = nB + 1, Black to move).
const vpVar = new Var('P', 'non-queen piece move index', nonQueenCount);
const vqVar = new Var('Q', 'queen split move index', '2x2');
const vl = graph.makeOverlay('VL');
const vdVar = new Var('D', 'canonical precedence depth', pieces.length);
const vx = graph.makeOverlay('VX');
const vmVar = new Var('M', 'piece moved flag', pieces.length);
const vtVar = new Var('T', 'turn indicator', 1);

const vpCell = (p) => vpVar.cell(p.slot + 1);
const vqHi = (p) => vqVar.cell(p.slot + 1, 1);
const vqLo = (p) => vqVar.cell(p.slot + 1, 2);
const vdCell = (p) => vdVar.cell(p.id + 1);
const vmCell = (p) => vmVar.cell(p.id + 1);
const queenSplit = (moveIdx) => [
  Math.floor((moveIdx - 1) / 11) + 1,
  ((moveIdx - 1) % 11) + 1,
];

// Index original occupants, possible landers, and possible passers per square.
const origByCell = new Map(pieces.map((p) => [p.startCell, p]));
const landersByCell = new Map(graph.cells().map((c) => [c, []]));
const passerMovesByCell = new Map(graph.cells().map((c) => [c, new Map()]));

for (const p of pieces) {
  p.moves.forEach((mv, mIdx) => {
    landersByCell.get(mv.dest).push(p);
    for (const midCell of mv.mid) {
      const pMap = passerMovesByCell.get(midCell);
      if (!pMap.has(p.id)) pMap.set(p.id, new Set());
      pMap.get(p.id).add(mIdx + 1);
    }
  });
}

const landerCode = (cell, pieceId) =>
  landersByCell.get(cell).findIndex((p) => p.id === pieceId) + 2;

// 1. Board domains and givens (from the two given digits in the grid).
const boardDigits = graph.makeReplicate(new Given('R1C1', ...range(8)));
const givens = [
  new Given('R5C4', 2),
  new Given('R5C5', 1),
];

// 2. Auxiliary Var domains.
const pieceDomains = [
  ...pieces
    .filter((p) => !p.isQueen)
    .map((p) => new Given(vpCell(p), ...range(p.moves.length))),
  ...pieces
    .filter((p) => p.isQueen)
    .flatMap((p) => [
      new Given(vqHi(p), 1, 2),
      new Given(vqLo(p), ...range(11)),
    ]),
];
const vlDomains = graph.cells().map(
  (cell) => new Given(vl.at(cell), ...range(landersByCell.get(cell).length + 1)),
);
const vxNoPasserDomains = graph
  .cells()
  .filter((cell) => passerMovesByCell.get(cell).size === 0)
  .map((cell) => new Given(vx.at(cell), 1));
const vmLocator = cellGraph('4x8').makeOverlay('VM');
const vmDomains = vmLocator.makeReplicate(new Given(vmVar.cell(1), 1, 2));
const vtDomain = new Given('VT', 1, 2);

// 3. Piece destination <-> per-square lander code bijection.
// Non-queen: Pair enforcing (vp === moveIdx) iff (VL[dest] === code).
// Queen: 3-cell NFA over [qHi, qLo, VL[dest]] enforcing
// (qHi === hi && qLo === lo) iff (VL[dest] === code).
const linkPairCache = new Map();
const getLinkKey = (moveIdx, code) => {
  const tag = `${moveIdx}:${code}`;
  if (!linkPairCache.has(tag)) {
    linkPairCache.set(
      tag,
      Pair.fnToKey((pVal, vlVal) => (pVal === moveIdx) === (vlVal === code), shape),
    );
  }
  return linkPairCache.get(tag);
};

// States: 'hi' reads qHi, 'loMatch'/'loSkip' read qLo, 'needCode'/'forbidCode'
// check VL[dest] against code, 'done' accepts.
const queenLinkSpec = (hi, lo, code) => NFA.encodeSpec({
  startState: { phase: 'hi' },
  transition: ({ phase }, v) => {
    if (phase === 'hi') return { phase: v === hi ? 'loMatch' : 'loSkip' };
    if (phase === 'loMatch') return { phase: v === lo ? 'needCode' : 'forbidCode' };
    if (phase === 'loSkip') return { phase: 'forbidCode' };
    if (phase === 'needCode') return v === code ? { phase: 'done' } : undefined;
    if (phase === 'forbidCode') return v !== code ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const landerLinks = pieces.flatMap((p) =>
  p.moves.map((mv, mIdx) => {
    const moveIdx = mIdx + 1;
    const code = landerCode(mv.dest, p.id);
    if (!p.isQueen) {
      return new Pair(
        getLinkKey(moveIdx, code),
        'piece-lander',
        vpCell(p),
        vl.at(mv.dest),
      );
    }
    const [hi, lo] = queenSplit(moveIdx);
    return new NFA(
      queenLinkSpec(hi, lo, code),
      'queen-lander',
      [vqHi(p), vqLo(p), vl.at(mv.dest)],
    );
  }),
);

// 4. Sudoku digit link: if VL[cell] = code >= 2, board cell holds that piece's digit.
const digitLinks = graph.cells().map((cell) => {
  const landers = landersByCell.get(cell);
  const key = Pair.fnToKey(
    (vlVal, d) => vlVal === 1 || (vlVal - 2 < landers.length && d === landers[vlVal - 2].digit),
    shape,
  );
  return new Pair(key, 'piece-digit', vl.at(cell), cell);
});

// 5. Per-square max passer depth VX[cell] = max(1, max_{R passes cell} VD[R]).
// NFA scans each possible passer's destination Var(s) and VD, maintaining the
// running max depth mx among pieces whose move actually passes through cell,
// then checks final symbol VX[cell] === mx.
const passerMaxSpec = (passerInfos) => NFA.encodeSpec({
  startState: { phase: 'step', idx: 0, mx: 1, arg: 0 },
  transition: ({ phase, idx, mx, arg }, v) => {
    if (phase === 'step') {
      if (idx === passerInfos.length) {
        return v === mx ? { phase: 'done', idx, mx, arg: 0 } : undefined;
      }
      const info = passerInfos[idx];
      if (!info.isQueen) {
        return { phase: 'vd', idx, mx, arg: info.passSet.has(v) ? 1 : 0 };
      }
      if (v !== 1 && v !== 2) return undefined;
      return { phase: 'qlo', idx, mx, arg: v };
    }
    if (phase === 'qlo') {
      if (v > 11) return undefined;
      const moveIdx = (arg - 1) * 11 + v;
      return {
        phase: 'vd',
        idx,
        mx,
        arg: passerInfos[idx].passSet.has(moveIdx) ? 1 : 0,
      };
    }
    if (phase === 'vd') {
      if (arg === 1) {
        if (v < 2) return undefined;
        return { phase: 'step', idx: idx + 1, mx: Math.max(mx, v), arg: 0 };
      }
      return { phase: 'step', idx: idx + 1, mx, arg: 0 };
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const passerDepthConstraints = graph
  .cells()
  .filter((cell) => passerMovesByCell.get(cell).size > 0)
  .map((cell) => {
    const pMap = passerMovesByCell.get(cell);
    const entries = [...pMap.entries()].map(([pid, passSet]) => ({
      piece: pieces[pid],
      isQueen: pieces[pid].isQueen,
      passSet,
    }));
    const scanCells = [
      ...entries.flatMap(({ piece }) =>
        piece.isQueen
          ? [vqHi(piece), vqLo(piece), vdCell(piece)]
          : [vpCell(piece), vdCell(piece)],
      ),
      vx.at(cell),
    ];
    return new NFA(passerMaxSpec(entries), 'max-passer-depth', scanCells);
  });

// 6. Per-piece canonical precedence depth VD[p]:
// - Unmoved: VD[p] = 1.
// - Moved to dest through mid: every original occupant O on {dest} U mid must
//   have moved (VD[O] >= 2), and VD[p] = 1 + max(1, VX[dest], max VD[O]).
const vxPlusOneKey = Pair.fnToKey((vxVal, vdVal) => vdVal === vxVal + 1, shape);
const origPlusOneKey = Pair.fnToKey((vo, vdVal) => vo >= 2 && vdVal === vo + 1, shape);

// States: 'orig' reads numOrig original-occupant depths (each >= 2), optional
// 'pass' reads VX[dest] (>= 1), 'self' requires VD[p] === mx + 1, 'done' accepts.
const depthSpecCache = new Map();
const getDepthSpec = (numOrig, hasDestPass) => {
  const tag = `${numOrig}:${hasDestPass ? 1 : 0}`;
  if (!depthSpecCache.has(tag)) {
    depthSpecCache.set(
      tag,
      NFA.encodeSpec({
        startState: { phase: 'orig', idx: 0, mx: 1 },
        transition: ({ phase, idx, mx }, v) => {
          if (phase === 'orig') {
            if (v < 2) return undefined;
            const nmx = Math.max(mx, v);
            if (idx + 1 < numOrig) return { phase: 'orig', idx: idx + 1, mx: nmx };
            return { phase: hasDestPass ? 'pass' : 'self', idx: 0, mx: nmx };
          }
          if (phase === 'pass') {
            return { phase: 'self', idx: 0, mx: Math.max(mx, v) };
          }
          if (phase === 'self') {
            return v === mx + 1 ? { phase: 'done', idx: 0, mx: 0 } : undefined;
          }
          return undefined;
        },
        accept: ({ phase }) => phase === 'done',
      }, shape),
    );
  }
  return depthSpecCache.get(tag);
};

const pieceDepthConstraints = pieces.map((p) => {
  const branches = p.moves.map((mv, mIdx) => {
    const moveIdx = mIdx + 1;
    const guard = p.isQueen
      ? queenSplit(moveIdx).map((val, i) => new Given(i === 0 ? vqHi(p) : vqLo(p), val))
      : [new Given(vpCell(p), moveIdx)];

    if (moveIdx === 1) {
      return new And([...guard, new Given(vdCell(p), 1)]);
    }

    const origVdCells = [mv.dest, ...mv.mid]
      .map((sq) => origByCell.get(sq))
      .filter((o) => o !== undefined)
      .map((o) => vdCell(o));
    const hasDestPass = passerMovesByCell.get(mv.dest).size > 0;

    let depthConstraint;
    if (origVdCells.length === 0 && !hasDestPass) {
      depthConstraint = new Given(vdCell(p), 2);
    } else if (origVdCells.length === 0 && hasDestPass) {
      depthConstraint = new Pair(vxPlusOneKey, 'depth-from-pass', vx.at(mv.dest), vdCell(p));
    } else if (origVdCells.length === 1 && !hasDestPass) {
      depthConstraint = new Pair(origPlusOneKey, 'depth-from-orig', origVdCells[0], vdCell(p));
    } else {
      const cells = [
        ...origVdCells,
        ...(hasDestPass ? [vx.at(mv.dest)] : []),
        vdCell(p),
      ];
      depthConstraint = new NFA(
        getDepthSpec(origVdCells.length, hasDestPass),
        'piece-depth',
        cells,
      );
    }
    return new And([...guard, depthConstraint]);
  });
  return new Or(branches);
});

// 7. Moved flags VM, alternation move-count balance (nW - nB = VT - 1 in {0, 1}),
// and at least one White move made.
const movedFlagKey = Pair.fnToKey((vd, vm) => (vd === 1) === (vm === 1), shape);
const movedFlagLinks = pieces.map(
  (p) => new Pair(movedFlagKey, 'moved-flag', vdCell(p), vmCell(p)),
);
const whiteVmCells = pieces.filter((p) => p.color === 'W').map(vmCell);
const blackVmCells = pieces.filter((p) => p.color === 'B').map(vmCell);
const turnBalance = [
  // sum(B_VM) - sum(W_VM) + VT = (16 + nB) - (16 + nW) + VT = 1  <=>  nW - nB = VT - 1.
  new Sum(1, ...blackVmCells, ...whiteVmCells.map((c) => [c, -1]), 'VT'),
  new ContainAtLeast('2', ...whiteVmCells),
];

// 8. Final-position check legality:
// - VT = 1 (nW = nB, White to move): Black King cannot be in check.
// - VT = 2 (nW = nB + 1, Black to move): White King cannot be in check.
// Ray NFA over ['VT', VL[kingSq], ...VL[raySq]]: if VT === forbiddenTurn and
// VL[kingSq] === kingCode, the first non-empty square along the ray cannot
// hold an opponent piece that attacks along that ray.
const checkRaySpec = (forbiddenTurn, kingCode, dangerByStep) => NFA.encodeSpec({
  startState: { phase: 'turn', step: 0 },
  transition: ({ phase, step }, v) => {
    if (phase === 'turn') {
      return { phase: v === forbiddenTurn ? 'king' : 'safe', step: 0 };
    }
    if (phase === 'king') {
      return { phase: v === kingCode ? 'scan' : 'safe', step: 0 };
    }
    if (phase === 'scan') {
      if (v === 1) {
        return step + 1 < dangerByStep.length
          ? { phase: 'scan', step: step + 1 }
          : { phase: 'safe', step: 0 };
      }
      if (dangerByStep[step].has(v)) return undefined;
      return { phase: 'safe', step: 0 };
    }
    return { phase: 'safe', step: 0 };
  },
  accept: ({ phase }) => phase === 'safe',
}, shape);

const ALL_RAY_DIRS = [...ORTHO_DIRS, ...DIAG_DIRS];

const canAttackAlongRay = (piece, dr, dc, dist) => {
  const t = piece.type.toUpperCase();
  const isOrtho = dr === 0 || dc === 0;
  if (t === 'Q') return true;
  if (t === 'R') return isOrtho;
  if (t === 'B') return !isOrtho;
  if (t === 'K') return dist === 1;
  if (t === 'P') {
    // White pawn at s attacks king at k = s + (-1, +/-1), so ray k->s has dr = +1.
    const expectedDr = piece.color === 'W' ? 1 : -1;
    return dist === 1 && dr === expectedDr && Math.abs(dc) === 1;
  }
  return false;
};

const kingCheckConstraints = [
  { king: pieces.find((p) => p.type === 'K'), forbiddenTurn: 2 },
  { king: pieces.find((p) => p.type === 'k'), forbiddenTurn: 1 },
].flatMap(({ king, forbiddenTurn }) => {
  const oppColor = king.color === 'W' ? 'B' : 'W';
  return king.moves.flatMap((km) => {
    const kCell = km.dest;
    const kCode = landerCode(kCell, king.id);

    return ALL_RAY_DIRS.flatMap(([dr, dc]) => {
      const rayCells = graph.ray(kCell, dr, dc).slice(1);
      const dangerSets = rayCells.map((sq, i) => {
        const danger = new Set();
        landersByCell.get(sq).forEach((p, idx) => {
          if (p.color === oppColor && canAttackAlongRay(p, dr, dc, i + 1)) {
            danger.add(idx + 2);
          }
        });
        return danger;
      });

      let lastDanger = -1;
      for (let i = 0; i < dangerSets.length; i++) {
        if (dangerSets[i].size > 0) lastDanger = i;
      }
      if (lastDanger < 0) return [];

      const trimmedCells = rayCells.slice(0, lastDanger + 1);
      const trimmedDanger = dangerSets.slice(0, lastDanger + 1);
      return [
        new NFA(
          checkRaySpec(forbiddenTurn, kCode, trimmedDanger),
          'king-not-in-check',
          ['VT', vl.at(kCell), ...vl.at(trimmedCells)],
        ),
      ];
    });
  });
});

return [
  shape,
  vpVar,
  vqVar,
  vl.toVar('square lander code'),
  vdVar,
  vx.toVar('square max passer depth'),
  vmVar,
  vtVar,
  boardDigits,
  ...givens,
  ...pieceDomains,
  ...vlDomains,
  ...vxNoPasserDomains,
  vmDomains,
  vtDomain,
  ...landerLinks,
  ...digitLinks,
  ...passerDepthConstraints,
  ...pieceDepthConstraints,
  ...movedFlagLinks,
  ...turnBalance,
  ...kingCheckConstraints,
];
