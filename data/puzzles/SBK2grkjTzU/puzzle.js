// Title: Fillomenon
// Author: Darth Paradox
// Video: https://www.youtube.com/watch?v=SBK2grkjTzU
// Source: https://sudokupad.app/darth-paradox/fillomenon

// Rules encoded (all final-grid rules, zero omissions):
// - 13x13 grid filled with digits 1-9.
// - Nine disjoint 3x3 Sudoku boxes at unknown positions; each contains 1-9 once.
// - Sudoku digits (inside the nine boxes) do not repeat in any row or column.
// - Remaining 88 cells partition into orthogonally contiguous Fillomino regions
//   (size 1-9, each cell holds its region size, no two orthogonally adjacent
//   Fillomino regions have the same size).
// - No Fillomino digit is orthogonally adjacent to an identical Sudoku digit
//   ("orthogonally adjacent" confirmed by companion video description).
// - Outside clues give the sum (or strict bound) of Fillomino digits in that
//   row/column, excluding Sudoku digits.
// - Arrows: arm digits sum to the circled bulb digit (repeats allowed).
// - Purple Renban lines: consecutive, non-repeating digits in any order.
// - White dots: consecutive digits; black dots: 1:2 ratio (not all dots given).
// Fog of war is solving UI only and is not a final-grid constraint.

// Three shared 13x13 overlays encode both the nine 3x3 boxes and the Fillomino
// partition within ISS's 1000-cell budget (4 * 169 = 676 search cells):
// - VD (0..9): 0 = Sudoku box cell; 1..9 = Fillomino cell with BFS distance
//   (VD - 1) from its region's reading-order first cell (root has VD = 1).
// - VR, VC (1..13): for Sudoku cells (VD = 0), the top-left (row, col) of the
//   cell's 3x3 box; for Fillomino cells (VD >= 1), the root (row, col) of the
//   cell's Fillomino region.

const GRID_SIZE = 13;
const MAX_BOX_START = 11; // 3x3 box top-left row/col lies in 1..11
const BOX_COUNT = 9;
const SUDOKU_CELLS = BOX_COUNT * 9; // 81 cells across 9 disjoint 3x3 boxes
const MAX_FILLOMINO_SIZE = 9;

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const COORDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const DEPTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const shape = new Shape('13x13', '0-13', 'Raw');
const graph = cellGraph(shape);
const vr = graph.makeOverlay('VR');
const vc = graph.makeOverlay('VC');
const vd = graph.makeOverlay('VD');

const cellAt = (r, c) => makeCellId(r, c);
const allCoords = [];
for (let r = 1; r <= GRID_SIZE; r++) {
  for (let c = 1; c <= GRID_SIZE; c++) {
    allCoords.push([r, c]);
  }
}

// Per-cell invariant over [VR(r,c), VC(r,c), VD(r,c)]:
// - VD = 0 (Sudoku): (VR, VC) is a valid 3x3 box top-left covering (r, c).
// - VD = 1 (Fillomino root): (VR, VC) = (r, c).
// - VD in 2..9 (Fillomino non-root): (VR, VC) strictly precedes (r, c) in
//   reading order and Manhattan distance is at most BFS distance (VD - 1).
const makeCellSpec = (r, c) => NFA.encodeSpec({
  startState: { phase: 'vr' },
  transition: (state, val) => {
    if (state.phase === 'vr') {
      if (val < 1 || val > r) return undefined;
      return { phase: 'vc', vr: val };
    }
    if (state.phase === 'vc') {
      if (val < 1 || val > GRID_SIZE) return undefined;
      return { phase: 'vd', vr: state.vr, vc: val };
    }
    if (state.phase === 'vd') {
      const { vr: rr, vc: rc } = state;
      if (val === 0) {
        const okR = rr >= Math.max(1, r - 2) && rr <= Math.min(MAX_BOX_START, r);
        const okC = rc >= Math.max(1, c - 2) && rc <= Math.min(MAX_BOX_START, c);
        return (okR && okC) ? { phase: 'done' } : undefined;
      }
      if (val === 1) {
        return (rr === r && rc === c) ? { phase: 'done' } : undefined;
      }
      if (val >= 2 && val <= MAX_FILLOMINO_SIZE) {
        const before = rr < r || (rr === r && rc < c);
        const manhattan = (r - rr) + Math.abs(c - rc);
        return (before && manhattan <= val - 1) ? { phase: 'done' } : undefined;
      }
      return undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const cellInvariants = allCoords.map(([r, c]) => {
  const cell = cellAt(r, c);
  return new NFA(makeCellSpec(r, c), `cell ${cell}`, vr.at(cell), vc.at(cell), vd.at(cell));
});

// Per-edge invariant over [same-axis1, same-axis2, step-axis1, step-axis2,
// vd1, vd2, digit1, digit2] for two orthogonally adjacent cells at step-axis
// coordinates pos and pos+1:
// 1. 3x3 box contiguity: if cell 1 is Sudoku and not on the far border of its
//    box (step-axis1 !== pos - 2), cell 2 must share VD = 0 and (VR, VC);
//    symmetrically, if cell 2 is Sudoku and not on the near border (step-axis2
//    !== pos + 1), cell 1 must share VD = 0 and (VR, VC).
// 2. Fillomino BFS distance: adjacent same-region Fillomino cells satisfy
//    |VD1 - VD2| <= 1.
// 3. Adjacent equal-digit equivalence: digit1 === digit2 iff both cells are
//    Fillomino cells in the same region (enforcing Fillomino same-region iff
//    same-digit, no Fillomino cell adjacent to an identical Sudoku digit, and
//    consistent with Sudoku row/col uniqueness).
const edgeSpecs = Array.from({ length: GRID_SIZE - 1 }, (_, i) => {
  const pos = i + 1;
  return NFA.encodeSpec({
    startState: { phase: 'p1' },
    transition: (state, val) => {
      if (state.phase === 'p1') {
        if (val < 1 || val > GRID_SIZE) return undefined;
        return { phase: 'p2', p1: val };
      }
      if (state.phase === 'p2') {
        if (val < 1 || val > GRID_SIZE) return undefined;
        return { phase: 'c1', sameP: val === state.p1 };
      }
      if (state.phase === 'c1') {
        if (val < 1 || val > GRID_SIZE) return undefined;
        return { phase: 'c2', sameP: state.sameP, c1: val };
      }
      if (state.phase === 'c2') {
        if (val < 1 || val > GRID_SIZE) return undefined;
        return {
          phase: 'vd1',
          samePC: state.sameP && val === state.c1,
          needNext: state.c1 !== pos - 2,
          needPrev: val !== pos + 1,
        };
      }
      if (state.phase === 'vd1') {
        if (val > MAX_FILLOMINO_SIZE) return undefined;
        return {
          phase: 'vd2',
          samePC: state.samePC,
          needNext: state.needNext,
          needPrev: state.needPrev,
          vd1: val,
        };
      }
      if (state.phase === 'vd2') {
        if (val > MAX_FILLOMINO_SIZE) return undefined;
        const { samePC, needNext, needPrev, vd1 } = state;
        if (vd1 === 0 && needNext && !(val === 0 && samePC)) return undefined;
        if (val === 0 && needPrev && !(vd1 === 0 && samePC)) return undefined;
        if (vd1 >= 1 && val >= 1 && samePC && Math.abs(vd1 - val) > 1) return undefined;
        return { phase: 'd1', mustEq: vd1 >= 1 && val >= 1 && samePC };
      }
      if (state.phase === 'd1') {
        if (val < 1 || val > 9) return undefined;
        return { phase: 'd2', mustEq: state.mustEq, d1: val };
      }
      if (state.phase === 'd2') {
        if (val < 1 || val > 9) return undefined;
        return ((val === state.d1) === state.mustEq) ? { phase: 'done' } : undefined;
      }
      return undefined;
    },
    accept: ({ phase }) => phase === 'done',
  }, shape);
});

const edgeConstraints = [
  // Horizontal edges (r, c) - (r, c+1): primary axis is VR, step axis is VC.
  ...Array.from({ length: GRID_SIZE }, (_, ri) =>
    Array.from({ length: GRID_SIZE - 1 }, (_, ci) => {
      const r = ri + 1;
      const c = ci + 1;
      const u = cellAt(r, c);
      const v = cellAt(r, c + 1);
      return new NFA(
        edgeSpecs[ci], `hEdge ${u}-${v}`,
        vr.at(u), vr.at(v), vc.at(u), vc.at(v), vd.at(u), vd.at(v), u, v,
      );
    }),
  ).flat(),
  // Vertical edges (r, c) - (r+1, c): primary axis is VC, step axis is VR.
  ...Array.from({ length: GRID_SIZE - 1 }, (_, ri) =>
    Array.from({ length: GRID_SIZE }, (_, ci) => {
      const r = ri + 1;
      const c = ci + 1;
      const u = cellAt(r, c);
      const v = cellAt(r + 1, c);
      return new NFA(
        edgeSpecs[ri], `vEdge ${u}-${v}`,
        vc.at(u), vc.at(v), vr.at(u), vr.at(v), vd.at(u), vd.at(v), u, v,
      );
    }),
  ).flat(),
];

// Each intact 3x3 box contains 9 Sudoku cells (VD = 0), so exactly 9 disjoint
// boxes exist iff exactly 81 cells have VD = 0.
const nineBoxesCount = new ContainExact(
  Array(SUDOKU_CELLS).fill(0).join('_'),
  ...vd.cells(),
);

// Digits 1-9 once in each 3x3 box: for every candidate top-left (br, bc),
// either (br, bc) is not a box top-left or its 3x3 block is AllDifferent.
const boxAllDiffs = Array.from({ length: MAX_BOX_START }, (_, bri) =>
  Array.from({ length: MAX_BOX_START }, (_, bci) => {
    const br = bri + 1;
    const bc = bci + 1;
    const tl = cellAt(br, bc);
    const boxCells = [];
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        boxCells.push(cellAt(br + dr, bc + dc));
      }
    }
    return new Or([
      new Given(vd.at(tl), ...DIGITS),
      new Given(vr.at(tl), ...COORDS.filter(x => x !== br)),
      new Given(vc.at(tl), ...COORDS.filter(x => x !== bc)),
      new AllDifferent(...boxCells),
    ]);
  }),
).flat();

// Sudoku digits (VD = 0) do not repeat in any row or column: one 6-state NFA
// per (line, digit) scanning interleaved [digit, VD, ...] pairs.
const sudokuUniqueSpecs = DIGITS.map(target => NFA.encodeSpec({
  startState: { phase: 'd', seen: false },
  transition: (state, val) => {
    if (state.phase === 'd') {
      if (val < 1 || val > 9) return undefined;
      return { phase: 'v', hit: val === target, seen: state.seen };
    }
    if (val > MAX_FILLOMINO_SIZE) return undefined;
    if (state.hit && val === 0) {
      if (state.seen) return undefined;
      return { phase: 'd', seen: true };
    }
    return { phase: 'd', seen: state.seen };
  },
  accept: ({ phase }) => phase === 'd',
}, shape));

const sudokuLineUniqueness = [
  ...graph.rows().map((row, ri) => {
    const interleaved = row.flatMap(cell => [cell, vd.at(cell)]);
    return sudokuUniqueSpecs.map((spec, di) =>
      new NFA(spec, `row${ri + 1} uniq ${di + 1}`, ...interleaved),
    );
  }).flat(),
  ...graph.columns().map((col, ci) => {
    const interleaved = col.flatMap(cell => [cell, vd.at(cell)]);
    return sudokuUniqueSpecs.map((spec, di) =>
      new NFA(spec, `col${ci + 1} uniq ${di + 1}`, ...interleaved),
    );
  }).flat(),
];

// Fillomino BFS descent: every non-root Fillomino cell (VD >= 2) must have an
// orthogonal neighbor with the same (VR, VC) and VD decreased by 1 (and >= 1).
const bfsStepDownKey = Pair.fnToKey((a, b) => b >= 1 && a === b + 1, shape);

const fillominoDescent = graph.cells().map(cell => new Or([
  new Given(vd.at(cell), 0, 1),
  ...graph.neighbours(cell).map(nb => new And([
    new SameValues(2, vr.at(cell), vr.at(nb)),
    new SameValues(2, vc.at(cell), vc.at(nb)),
    new Pair(bfsStepDownKey, 'bfs step', vd.at(cell), vd.at(nb)),
  ])),
]));

// Fillomino component size: when cell (r0, c0) is a Fillomino root (VD = 1),
// count how many cells in its reachable half-diamond ((r, c) > (r0, c0) and
// Manhattan distance <= 8) share root (r0, c0); that count must equal
// digit(r0, c0) - 1. No Sudoku cell can carry (VR, VC) = (r0, c0) when
// VD(r0, c0) = 1, because box contiguity would force VD(r0, c0) = 0.
const makeSizeSpec = (r0, c0) => NFA.encodeSpec({
  startState: { phase: 'vd' },
  transition: (state, val) => {
    if (state.phase === 'vd') {
      if (val === 1) return { phase: 'digit' };
      if (val === 0 || (val >= 2 && val <= MAX_FILLOMINO_SIZE)) {
        return { phase: 'pass_sink' };
      }
      return undefined;
    }
    if (state.phase === 'pass_sink') return { phase: 'pass_sink' };
    if (state.phase === 'digit') {
      if (val < 1 || val > 9) return undefined;
      return { phase: 'vr', rem: val - 1 };
    }
    if (state.phase === 'vr') {
      if (val < 1 || val > GRID_SIZE) return undefined;
      return { phase: val === r0 ? 'vc_hit' : 'vc_miss', rem: state.rem };
    }
    if (state.phase === 'vc_miss') {
      if (val < 1 || val > GRID_SIZE) return undefined;
      return { phase: 'vr', rem: state.rem };
    }
    if (state.phase === 'vc_hit') {
      if (val < 1 || val > GRID_SIZE) return undefined;
      if (val === c0) {
        return state.rem > 0 ? { phase: 'vr', rem: state.rem - 1 } : undefined;
      }
      return { phase: 'vr', rem: state.rem };
    }
    return undefined;
  },
  accept: ({ phase, rem }) => phase === 'pass_sink' || (phase === 'vr' && rem === 0),
}, shape);

const lastCellSizeKey = Pair.fnToKey((v, d) => v !== 1 || d === 1, shape);

const fillominoSizes = allCoords.map(([r0, c0]) => {
  const root = cellAt(r0, c0);
  const windowCells = [];
  for (let r = r0; r <= Math.min(GRID_SIZE, r0 + MAX_FILLOMINO_SIZE - 1); r++) {
    const maxDc = (MAX_FILLOMINO_SIZE - 1) - (r - r0);
    const cStart = r === r0 ? c0 + 1 : Math.max(1, c0 - maxDc);
    const cEnd = Math.min(GRID_SIZE, c0 + maxDc);
    for (let c = cStart; c <= cEnd; c++) {
      const p = cellAt(r, c);
      windowCells.push(vr.at(p), vc.at(p));
    }
  }
  if (windowCells.length === 0) {
    return new Pair(lastCellSizeKey, `size ${root}`, vd.at(root), root);
  }
  return new NFA(makeSizeSpec(r0, c0), `size ${root}`, vd.at(root), root, ...windowCells);
});

// Outside Fillomino sum clues (from outside text overlays above C1, C5-C8 and
// left of R1, R4, R13). Each NFA scans interleaved [digit, VD, ...] pairs and
// sums digits where VD >= 1 (excluding Sudoku cells where VD = 0).
const makeOutsideSumSpec = (op, bound) => NFA.encodeSpec({
  startState: { phase: 'd', sum: 0 },
  transition: (state, val) => {
    if (state.phase === 'done_sink') return { phase: 'done_sink' };
    if (state.phase === 'd') {
      if (val < 1 || val > 9) return undefined;
      return { phase: 'v', sum: state.sum, d: val };
    }
    if (val > MAX_FILLOMINO_SIZE) return undefined;
    if (val === 0) return { phase: 'd', sum: state.sum };
    const next = state.sum + state.d;
    if (op === '>=') {
      return next >= bound ? { phase: 'done_sink' } : { phase: 'd', sum: next };
    }
    return next <= bound ? { phase: 'd', sum: next } : undefined;
  },
  accept: ({ phase, sum }) => {
    if (op === '=') return phase === 'd' && sum === bound;
    if (op === '>=') return phase === 'done_sink';
    return phase === 'd';
  },
}, shape);

const OUTSIDE_CLUES = [
  ['col', 1, '>=', 91, 'C1 >90'],
  ['col', 5, '=', 24, 'C5 =24'],
  ['col', 6, '=', 6, 'C6 =6'],
  ['col', 7, '=', 4, 'C7 =4'],
  ['col', 8, '<=', 14, 'C8 <15'],
  ['row', 1, '>=', 84, 'R1 >83'],
  ['row', 4, '=', 36, 'R4 =36'],
  ['row', 13, '>=', 83, 'R13 >82'],
];

const outsideSums = OUTSIDE_CLUES.map(([kind, idx, op, bound, label]) => {
  const line = kind === 'row' ? graph.row(idx) : graph.column(idx);
  const interleaved = line.flatMap(cell => [cell, vd.at(cell)]);
  return new NFA(makeOutsideSumSpec(op, bound), label, ...interleaved);
});

// Arrows (9 drawn arrows + white-filled grey-bordered circle bulbs).
const ARROWS = [
  [[3, 8], [2, 7], [3, 7], [4, 7]],
  [[9, 3], [10, 3], [11, 4], [12, 4]],
  [[5, 11], [5, 10], [5, 9], [4, 8]],
  [[6, 12], [7, 13]],
  [[8, 9], [8, 10], [8, 11]],
  [[10, 13], [9, 12], [9, 11]],
  [[4, 3], [5, 4], [5, 5]],
  [[3, 4], [4, 4], [4, 5]],
  [[9, 5], [10, 5], [9, 4]],
];

const arrows = ARROWS.map(pts => new Arrow(...pts.map(([r, c]) => cellAt(r, c))));

// Purple Renban lines (2 drawn #DD00DD lines).
const RENBANS = [
  [[9, 12], [10, 12], [11, 11]],
  [[10, 2], [11, 2], [12, 2]],
];

const renbans = RENBANS.map(pts => new Renban(...pts.map(([r, c]) => cellAt(r, c))));

// White Kropki dots (10 drawn white-filled black-bordered edge circles).
const WHITE_DOTS = [
  [[1, 8], [2, 8]],
  [[2, 8], [3, 8]],
  [[5, 1], [6, 1]],
  [[9, 2], [10, 2]],
  [[10, 4], [11, 4]],
  [[11, 3], [12, 3]],
  [[11, 5], [12, 5]],
  [[4, 3], [4, 4]],
  [[6, 11], [6, 12]],
  [[8, 5], [8, 6]],
];

const whiteDots = WHITE_DOTS.map(([a, b]) => new WhiteDot(cellAt(...a), cellAt(...b)));

// Black Kropki dots (3 drawn black-filled edge circles).
const BLACK_DOTS = [
  [[5, 5], [6, 5]],
  [[7, 6], [7, 7]],
  [[7, 7], [7, 8]],
];

const blackDots = BLACK_DOTS.map(([a, b]) => new BlackDot(cellAt(...a), cellAt(...b)));

return [
  shape,
  vr.toVar('box/root row'),
  vc.toVar('box/root col'),
  vd.toVar('depth (0=sudoku)'),
  graph.makeReplicate(new Given(cellAt(1, 1), ...DIGITS)),
  vr.makeReplicate(new Given(vr.at(cellAt(1, 1)), ...COORDS)),
  vc.makeReplicate(new Given(vc.at(cellAt(1, 1)), ...COORDS)),
  vd.makeReplicate(new Given(vd.at(cellAt(1, 1)), ...DEPTHS)),
  ...cellInvariants,
  ...edgeConstraints,
  nineBoxesCount,
  ...boxAllDiffs,
  ...sudokuLineUniqueness,
  ...fillominoDescent,
  ...fillominoSizes,
  ...outsideSums,
  ...arrows,
  ...renbans,
  ...whiteDots,
  ...blackDots,
];
