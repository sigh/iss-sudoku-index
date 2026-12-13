// Title: Caterdokupillar
// Author: Much of the setting community
// Video: https://www.youtube.com/watch?v=KLiz1GM7BuM
// Source: https://sudokupad.app/memeristor/smoldokupillar1?setting-nogrid=1&setting-largepuzzle=1

// Seven overlapping 6x6 sudokus on a 42x26 canvas, packed in canvas reading
// order onto a 12x19 Raw board (228 unique playable cells, zero padding).
// Each consecutive pair shares a 2x2 block of 4 cells, so shared cells map to
// one board cell automatically.
// - Board 1 (Face of Eternity, R7C7-R12C12, 2x3 boxes): normal 6x6 (1-6) plus
//   4-colour Japanese Sums (Green, Red, Black, Yellow; all shaded runs given).
// - Board 2 (Aperitif, R11C11-R16C16, 2x3 boxes): normal 6x6 (1-6) plus 4
//   purple Renban lines.
// - Board 3 (Wheels, R15C15-R20C20, 2x3 boxes): normal 6x6 (1-6) plus 3 grey
//   wheel circles whose digits rotate by 0, 90, 180, or 270 degrees into their
//   4 orthogonally adjacent touched cells.
// - Board 4 (Arrow Sudoku, R19C11-R24C16, 2x3 boxes): normal 6x6 (1-6) plus 5
//   sum arrows.
// - Board 5 (Metamorphosnipe, R23C15-R28C20, 3x2 boxes as drawn by the thick
//   box dividers): select 6 digits from 1-9 for every row, column, and 3x2 box,
//   plus 3 multiplicative arrows (1 single-cell circle, 2 two-digit horizontal
//   pills read left to right).
// - Board 6 (Moon-Sun Caterdokupillar, R27C11-R32C16, 2x3 boxes): normal 6x6
//   (1-6) plus a single non-branching, non-intersecting orthogonal loop visiting
//   each box once, passing through all moons and no suns or all suns and no
//   moons in each box, alternating clue types between consecutive boxes, and
//   acting as a German Whispers line (adjacent difference >= 3).
// - Board 7 (Double or Nothin', R31C15-R36C20, 2x3 boxes): normal 6x6 (1-6)
//   plus 6 blue Garden Path lines split into two segments by box borders, where
//   one segment's sum is double the other's.

const shape = new Shape('12x19', 9, 'Raw');

// Canvas origins [topRow, leftCol] (1-indexed) and box dimensions [boxH, boxW]
// for the seven 6x6 boards.
const BOARDS = [
  { r0: 7, c0: 7, bh: 2, bw: 3, classic: true },
  { r0: 11, c0: 11, bh: 2, bw: 3, classic: true },
  { r0: 15, c0: 15, bh: 2, bw: 3, classic: true },
  { r0: 19, c0: 11, bh: 2, bw: 3, classic: true },
  { r0: 23, c0: 15, bh: 3, bw: 2, classic: false },
  { r0: 27, c0: 11, bh: 2, bw: 3, classic: true },
  { r0: 31, c0: 15, bh: 2, bw: 3, classic: true },
];

// Pack the 228 unique covered canvas cells onto the 12x19 board in canvas
// reading order (row ascending, then column ascending).
const coveredSet = new Set();
for (const { r0, c0 } of BOARDS) {
  for (let dr = 0; dr < 6; dr++) {
    for (let dc = 0; dc < 6; dc++) {
      coveredSet.add((r0 + dr) * 100 + (c0 + dc));
    }
  }
}
const coveredSorted = [...coveredSet].sort((a, b) => a - b);
const canvasToBoard = new Map(
  coveredSorted.map((code, idx) => [
    code,
    makeCellId(Math.floor(idx / 19) + 1, (idx % 19) + 1),
  ]),
);
const at = (r, c) => canvasToBoard.get(r * 100 + c);

const boardHouses = ({ r0, c0, bh, bw }) => {
  const rows = [];
  const cols = [];
  const boxes = [];
  for (let i = 0; i < 6; i++) {
    const row = [];
    const col = [];
    for (let j = 0; j < 6; j++) {
      row.push(at(r0 + i, c0 + j));
      col.push(at(r0 + j, c0 + i));
    }
    rows.push(row);
    cols.push(col);
  }
  const boxesPerCol = 6 / bh;
  const boxesPerRow = 6 / bw;
  for (let br = 0; br < boxesPerCol; br++) {
    for (let bc = 0; bc < boxesPerRow; bc++) {
      const box = [];
      for (let dr = 0; dr < bh; dr++) {
        for (let dc = 0; dc < bw; dc++) {
          box.push(at(r0 + br * bh + dr, c0 + bc * bw + dc));
        }
      }
      boxes.push(box);
    }
  }
  return { rows, cols, boxes, all: [...rows, ...cols, ...boxes] };
};

// Classic 6x6 Sudoku houses (Boards 1, 2, 3, 4, 6, 7): ContainExact enforces
// both all-different and the 1-6 digit range on each 6-cell house.
const classicHouses = BOARDS
  .filter(b => b.classic)
  .flatMap(b => boardHouses(b).all)
  .map(h => new ContainExact('1_2_3_4_5_6', ...h));

// Board 5 (Metamorphosnipe): all 18 houses are AllDifferent and share the same
// 6-digit subset of 1-9.
const b5Houses = boardHouses(BOARDS[4]).all;
const b5Sudoku = [
  ...b5Houses.map(h => new AllDifferent(...h)),
  new SameValues(18, ...b5Houses.flat()),
];

// --- Board 1: Japanese Sums (R7C7-R12C12) ---
// 6x6 shading overlay VS: 1=unshaded, 2=Green, 3=Red, 4=Black, 5=Yellow.
const [UNSHADED, G, R, B, Y] = [1, 2, 3, 4, 5];
const b1Shade = cellGraph(6, 6).makeOverlay('VS');

// Outside Japanese Sums clues from the 52 coloured underlays on rows R7-R12
// (left-to-right) and columns C7-C12 (top-to-bottom).
const B1_ROW_CLUES = [
  [[4, G], [8, Y], [6, G]],
  [[3, G], [6, B], [7, R], [1, B], [4, G]],
  [[5, G], [2, R], [10, G], [3, R], [1, G]],
  [[6, R], [3, Y], [3, R], [4, Y], [5, R]],
  [[2, G], [13, B], [6, G]],
  [[5, G], [7, B], [5, G]],
];
const B1_COL_CLUES = [
  [[8, G], [6, R], [2, G]],
  [[4, G], [6, B], [2, R], [3, Y], [1, B], [5, G]],
  [[5, Y], [2, R], [4, G], [1, R], [9, B]],
  [[3, Y], [5, R], [6, G], [2, R], [5, B]],
  [[6, G], [1, B], [3, R], [4, Y], [5, B], [2, G]],
  [[5, G], [5, R], [9, G]],
];

// NFA over interleaved [shade_1, digit_1, ..., shade_6, digit_6]:
// tracks {expect: 'c'|'d', idx: next/active run index, inRun, rem: remaining sum}.
// Runs of different colours may touch directly; runs of the same colour require
// a separating unshaded or other-colour cell.
const japaneseSumNFA = (clues, shadeCells, digitCells, name) => {
  const cells = [];
  for (let i = 0; i < 6; i++) cells.push(shadeCells[i], digitCells[i]);
  const spec = NFA.encodeSpec({
    startState: { expect: 'c', idx: 0, inRun: false, rem: 0 },
    transition: ({ expect, idx, inRun, rem }, v) => {
      if (expect === 'c') {
        if (v < UNSHADED || v > Y) return undefined;
        if (v === UNSHADED) {
          if (inRun && rem !== 0) return undefined;
          return { expect: 'd', idx: inRun ? idx + 1 : idx, inRun: false, rem: 0 };
        }
        if (inRun) {
          if (v === clues[idx][1]) {
            return rem > 0 ? { expect: 'd', idx, inRun: true, rem } : undefined;
          }
          if (rem !== 0 || idx + 1 >= clues.length || clues[idx + 1][1] !== v) {
            return undefined;
          }
          return { expect: 'd', idx: idx + 1, inRun: true, rem: clues[idx + 1][0] };
        }
        if (idx >= clues.length || clues[idx][1] !== v) return undefined;
        return { expect: 'd', idx, inRun: true, rem: clues[idx][0] };
      }
      if (v < 1 || v > 6) return undefined;
      if (!inRun) return { expect: 'c', idx, inRun: false, rem: 0 };
      return v <= rem ? { expect: 'c', idx, inRun: true, rem: rem - v } : undefined;
    },
    accept: ({ expect, idx, inRun, rem }) => expect === 'c' && (
      (!inRun && idx === clues.length) ||
      (inRun && idx === clues.length - 1 && rem === 0)
    ),
  }, shape);
  return new NFA(spec, name, ...cells);
};

const b1Houses = boardHouses(BOARDS[0]);
const b1Constraints = [
  b1Shade.toVar('b1 shade'),
  ...B1_ROW_CLUES.map((clues, i) =>
    japaneseSumNFA(clues, b1Shade.rows()[i], b1Houses.rows[i], `js_r${i + 1}`)),
  ...B1_COL_CLUES.map((clues, i) =>
    japaneseSumNFA(clues, b1Shade.columns()[i], b1Houses.cols[i], `js_c${i + 1}`)),
];

// --- Board 2: Renban Lines (R11C11-R16C16) ---
// Four purple lines drawn on Board 2.
const b2Constraints = [
  [[13, 12], [12, 13], [11, 14]],
  [[13, 11], [14, 11], [15, 12]],
  [[14, 13], [13, 14], [13, 15]],
  [[16, 12], [16, 13], [15, 14]],
].map(line => new Renban(...line.map(([r, c]) => at(r, c))));

// --- Board 3: Wheels (R15C15-R20C20) ---
// Three grey circles centered on [cr, cc] with rim digits in clockwise
// (N, E, S, W) order; each circle rotates by 0, 90, 180, or 270 degrees into
// its four orthogonally adjacent cells.
const B3_WHEELS = [
  { center: [16, 18], clues: [3, 2, null, 5] },
  { center: [18, 16], clues: [2, 6, null, 4] },
  { center: [19, 19], clues: [6, null, null, 4] },
];
const b3Constraints = B3_WHEELS.map(({ center: [cr, cc], clues }) => {
  const touched = [
    at(cr - 1, cc), at(cr, cc + 1), at(cr + 1, cc), at(cr, cc - 1),
  ];
  const rotations = [0, 1, 2, 3].map(rot => new And(
    clues
      .map((d, k) => (d === null ? null : new Given(touched[(k + rot) % 4], d)))
      .filter(Boolean),
  ));
  return new Or(rotations);
});

// --- Board 4: Arrow Sudoku (R19C11-R24C16) ---
// Five grey arrow bulbs and their drawn arms.
const b4Constraints = [
  [[20, 12], [21, 13], [21, 14]],
  [[22, 16], [23, 15], [24, 14]],
  [[20, 11], [21, 11], [22, 11]],
  [[22, 13], [23, 12]],
  [[23, 14], [24, 13]],
].map(cells => new Arrow(...cells.map(([r, c]) => at(r, c))));

// --- Board 5: Multiplicative Arrows (R23C15-R28C20) ---
// NFA checking product(arm) === bulb (for a 1-cell circle) or 10*tens+ones
// (for a 2-cell horizontal pill read left-to-right). State tracks step index
// and running product (clamped at 9 or 99; transitions reject on overflow).
const multCircleNFA = (armLen) => NFA.encodeSpec({
  startState: { step: 0, prod: 1 },
  transition: ({ step, prod }, v) => {
    if (step < armLen) {
      const next = prod * v;
      return next <= 9 ? { step: step + 1, prod: next } : undefined;
    }
    if (step === armLen) {
      return v === prod ? { step: step + 1, prod: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ step }) => step === armLen + 1,
}, shape);

const multPillNFA = (armLen) => NFA.encodeSpec({
  startState: { step: 0, prod: 1 },
  transition: ({ step, prod }, v) => {
    if (step < armLen) {
      const next = prod * v;
      return next <= 99 ? { step: step + 1, prod: next } : undefined;
    }
    if (step === armLen) {
      return (prod >= 10 && Math.floor(prod / 10) === v)
        ? { step: step + 1, prod: prod % 10 }
        : undefined;
    }
    if (step === armLen + 1) {
      return v === prod ? { step: step + 1, prod: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ step }) => step === armLen + 2,
}, shape);

// Drawn circle and two horizontal pills with their arrow arms on Board 5.
const b5Constraints = [
  new NFA(
    multCircleNFA(3), 'mult_circle',
    at(27, 20), at(26, 20), at(25, 19), at(28, 20),
  ),
  new NFA(
    multPillNFA(2), 'mult_pill_2',
    at(28, 18), at(28, 19), at(27, 16), at(27, 17),
  ),
  new NFA(
    multPillNFA(3), 'mult_pill_3',
    at(24, 18), at(25, 17), at(25, 16), at(23, 18), at(23, 19),
  ),
];

// --- Board 6: Moon-Sun Caterdokupillar (R27C11-R32C16) ---
// 11x11 expanded loop layer VL: (2r-1,2c-1) = cells, (2r-1,2c) / (2r,2c-1) =
// edges, (2r,2c) = corners pinned OFF. Values: 1=OFF, 2=ON.
// 6-cell box-type group VB: 1=MOON, 2=SUN for boxes 0..5.
const [OFF, ON] = [1, 2];
const [MOON, SUN] = [1, 2];
const b6Loop = cellGraph(11, 11).makeOverlay('VL');
const b6LoopRows = b6Loop.rows();
const b6BoxType = new Var('B', 'b6 box type', 6);
const b6BoxCells = b6BoxType.cells();
const b6BoxId = (r, c) => Math.floor((r - 1) / 2) * 2 + Math.floor((c - 1) / 3);
const b6CellNode = (r, c) => b6LoopRows[2 * r - 2][2 * c - 2];
const b6BoxVar = (b) => b6BoxCells[b];

// Per-cell degree NFA over [cellNode, ...incidentEdgeNodes]: OFF forces all
// incident edges OFF; ON forces exactly 2 incident edges ON.
const loopDegreeSpec = NFA.encodeSpec({
  startState: { mode: 'cell', count: 0 },
  transition: ({ mode, count }, v) => {
    if (mode === 'cell') {
      if (v === OFF) return { mode: 'off', count: 0 };
      if (v === ON) return { mode: 'on', count: 0 };
      return undefined;
    }
    if (mode === 'off') return v === OFF ? { mode: 'off', count: 0 } : undefined;
    if (v === OFF) return { mode: 'on', count };
    if (v === ON && count < 2) return { mode: 'on', count: count + 1 };
    return undefined;
  },
  accept: ({ mode, count }) => mode === 'off' || (mode === 'on' && count === 2),
}, shape);

const b6Corners = [];
for (let r = 1; r <= 5; r++) {
  for (let c = 1; c <= 5; c++) {
    b6Corners.push(new Given(b6LoopRows[2 * r - 1][2 * c - 1], OFF));
  }
}

const b6Degree = [];
for (let r = 1; r <= 6; r++) {
  for (let c = 1; c <= 6; c++) {
    const edges = [];
    if (r > 1) edges.push(b6LoopRows[2 * r - 3][2 * c - 2]);
    if (r < 6) edges.push(b6LoopRows[2 * r - 1][2 * c - 2]);
    if (c > 1) edges.push(b6LoopRows[2 * r - 2][2 * c - 3]);
    if (c < 6) edges.push(b6LoopRows[2 * r - 2][2 * c - 1]);
    b6Degree.push(new NFA(loopDegreeSpec, 'loop_deg', b6CellNode(r, c), ...edges));
  }
}

// Collect all 60 orthogonal edges of Board 6; border edges also link boxes.
const b6BorderEdgesByBox = Array.from({ length: 6 }, () => []);
const b6EdgeWhispers = [];
const b6BorderAlternation = [];
const addB6Edge = (r1, c1, r2, c2, edgeNode) => {
  b6EdgeWhispers.push(new Or([
    new Given(edgeNode, OFF),
    new Whisper(3, at(26 + r1, 10 + c1), at(26 + r2, 10 + c2)),
  ]));
  const b1 = b6BoxId(r1, c1);
  const b2 = b6BoxId(r2, c2);
  if (b1 !== b2) {
    b6BorderEdgesByBox[b1].push(edgeNode);
    b6BorderEdgesByBox[b2].push(edgeNode);
    b6BorderAlternation.push(new Or([
      new Given(edgeNode, OFF),
      new AllDifferent(b6BoxVar(b1), b6BoxVar(b2)),
    ]));
  }
};
for (let r = 1; r <= 6; r++) {
  for (let c = 1; c <= 5; c++) {
    addB6Edge(r, c, r, c + 1, b6LoopRows[2 * r - 2][2 * c - 1]);
  }
}
for (let r = 1; r <= 5; r++) {
  for (let c = 1; c <= 6; c++) {
    addB6Edge(r, c, r + 1, c, b6LoopRows[2 * r - 1][2 * c - 2]);
  }
}

// Single loop visiting each box once: ConnectedValues on ON plus exactly 2 ON
// border crossings per box guarantees one entry/exit segment per box.
const b6BoxCrossings = b6BorderEdgesByBox.map(
  edges => new ContainExact(`${ON}_${ON}`, ...edges),
);

// Drawn yellow circles (suns) and yellow crescents (moons) in Board 6 local
// coordinates (1-6, 1-6).
const B6_SUNS = [[1, 3], [2, 4], [3, 4], [4, 1], [4, 3], [5, 4], [6, 1]];
const B6_MOONS = [[1, 4], [2, 2], [3, 3], [3, 6], [4, 5], [5, 3], [6, 4]];

// Pair keys tying a box's clue-type Var (MOON=1 / SUN=2) to a symbol cell's
// loop membership (OFF=1 / ON=2).
const moonKey = Pair.fnToKey(
  (vb, vl) => (vb === MOON && vl === ON) || (vb === SUN && vl === OFF),
  shape,
);
const sunKey = Pair.fnToKey(
  (vb, vl) => (vb === SUN && vl === ON) || (vb === MOON && vl === OFF),
  shape,
);
const b6Symbols = [
  ...B6_MOONS.map(([r, c]) =>
    new Pair(moonKey, 'moon', b6BoxVar(b6BoxId(r, c)), b6CellNode(r, c))),
  ...B6_SUNS.map(([r, c]) =>
    new Pair(sunKey, 'sun', b6BoxVar(b6BoxId(r, c)), b6CellNode(r, c))),
];

const b6Constraints = [
  b6Loop.toVar('b6 loop'),
  b6BoxType,
  new ConnectedValues('VL', ON),
  ...b6Corners,
  ...b6Degree,
  ...b6BoxCrossings,
  ...b6Symbols,
  ...b6BorderAlternation,
  ...b6EdgeWhispers,
];

// --- Board 7: Garden Path Lines (R31C15-R36C20) ---
// Six blue lines split into two segments by box borders. Lines 3 and 4 both
// terminate in R34C19 with a 0.354-cell diagonal gap separating their NE and
// SW strokes, giving two 2-segment lines per the rules ("the sum of one
// segment will be double the sum of the other segment").
const B7_LINES = [
  [[[32, 15], [32, 16]], [[33, 16], [33, 17]]],
  [[[34, 16], [34, 17]], [[34, 18]]],
  [[[32, 19]], [[33, 20], [34, 20], [34, 19]]],
  [[[34, 19]], [[35, 19]]],
  [[[36, 19], [35, 18]], [[36, 17], [35, 16]]],
  [[[31, 17], [32, 17]], [[31, 18], [32, 18]]],
];
const b7Constraints = B7_LINES.map(([segA, segB]) => {
  const a = segA.map(([r, c]) => at(r, c));
  const b = segB.map(([r, c]) => at(r, c));
  return new Or([
    new Sum(0, ...a, ...b.map(c => [c, -2])),
    new Sum(0, ...b, ...a.map(c => [c, -2])),
  ]);
});

return [
  shape,
  ...classicHouses,
  ...b5Sudoku,
  ...b1Constraints,
  ...b2Constraints,
  ...b3Constraints,
  ...b4Constraints,
  ...b5Constraints,
  ...b6Constraints,
  ...b7Constraints,
];
