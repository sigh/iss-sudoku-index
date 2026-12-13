// Title: Year of the Dragon
// Author: Marushia Dark
// Video: https://www.youtube.com/watch?v=FshZDLZm-zU
// Source: https://sudokupad.app/bDLDDJTNLG

// Rules encoded:
// - Normal 9x9 Sudoku.
// - Colored lines: adjacent digits on each colored line differ by at least the
//   digit in the matching colored cell (green R9C6=5, orange R9C1=4, purple
//   R1C1=3, blue R9C3=2, grey R1C8 deduced).
// - Renban lines: the grey line and the single branching purple line each form
//   a set of non-repeating consecutive digits in any order.
// - Two dancing dragons: two cell-disjoint, non-branching, non-crossing
//   (including no 2x2 diagonal crossings) orthogonal/diagonal paths starting
//   and ending at the four red dots, avoiding X cells (R2C9, R5C4), each
//   forming a non-repeating set of consecutive digits in order.
//
// Dragon representation:
// Each dragon edge is oriented from digit d to d+1 (canonical, since digits
// strictly increase along a dragon, which also makes cycles impossible). Two
// 9x9 overlays hold each cell's outgoing (VO) and incoming (VI) king direction
// in 1..8 (9 = none). Because a single dragon cannot revisit a cell (its digits
// are non-repeating), "may not cross themselves or each other" bars both cell
// sharing and two diagonal steps crossing at a 2x2 corner. With two
// cell-disjoint dragons and four red dots, all four red dots are endpoints
// (two starts and two ends).

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Drawn givens in the four fixed-color reference cells.
const givens = [
  new Given('R1C1', 3), // purple cell
  new Given('R9C1', 4), // orange cell
  new Given('R9C3', 2), // blue cell
  new Given('R9C6', 5), // green cell
];

// Drawn colored lines across the 5 colors.
const greyLine = ['R7C8', 'R7C7', 'R7C6'];
const purpleStrokes = [
  ['R1C2', 'R2C3', 'R2C4', 'R3C3'],
  ['R2C3', 'R2C2', 'R2C1', 'R3C2'],
];
const purpleCells = [...new Set(purpleStrokes.flat())];
const greenLine = [
  'R1C6', 'R2C6', 'R3C6', 'R3C7', 'R3C8', 'R4C7', 'R4C6',
  'R5C6', 'R6C6', 'R7C6', 'R8C7', 'R8C8', 'R8C9', 'R7C9',
];
const orangeLines = [
  ['R4C3', 'R4C2', 'R4C1', 'R5C1', 'R6C1', 'R7C1', 'R8C1'],
  ['R5C2', 'R5C1', 'R6C1', 'R6C2'],
  ['R5C6', 'R5C7', 'R5C8'],
  ['R2C6', 'R2C7', 'R2C8'],
];
const blueLines = [
  ['R4C3', 'R5C3', 'R6C3', 'R7C3', 'R8C3', 'R7C2'],
  ['R6C6', 'R6C7', 'R6C8'],
  ['R3C3', 'R3C2', 'R3C1'],
];

// Drawn red dots (dragon endpoints) and X cells (forbidden to dragons).
const redDots = new Set(['R1C8', 'R2C6', 'R3C7', 'R5C1']);
const xCells = new Set(['R2C9', 'R5C4']);

// Grey line adjacent difference >= deduced grey cell R1C8.
// Reads [R1C8, ...greyLine]; tracks the reference digit and previous line cell.
const greyDiffSpec = NFA.encodeSpec({
  startState: { phase: 'ref', diff: 0, prev: 0 },
  transition: ({ phase, diff, prev }, v) => {
    if (phase === 'ref') return { phase: 'first', diff: v, prev: 0 };
    if (phase === 'first') return { phase: 'step', diff, prev: v };
    if (Math.abs(v - prev) < diff) return undefined;
    return { phase: 'step', diff, prev: v };
  },
  accept: ({ phase }) => phase === 'step',
}, shape);

const coloredLines = [
  new Renban(...greyLine),
  new NFA(greyDiffSpec, 'greyDiff', 'R1C8', ...greyLine),
  new Renban(...purpleCells),
  ...purpleStrokes.map(cells => new Whisper(3, ...cells)),
  new Whisper(5, ...greenLine),
  ...orangeLines.map(cells => new Whisper(4, ...cells)),
  ...blueLines.map(cells => new Whisper(2, ...cells)),
];

// King-move direction codes (1..8) and NONE (9) for dragon overlays VO/VI.
const DIRS = [
  { code: 1, opp: 5, dr: -1, dc: 0 },  // N
  { code: 2, opp: 6, dr: -1, dc: 1 },  // NE
  { code: 3, opp: 7, dr: 0, dc: 1 },   // E
  { code: 4, opp: 8, dr: 1, dc: 1 },   // SE
  { code: 5, opp: 1, dr: 1, dc: 0 },   // S
  { code: 6, opp: 2, dr: 1, dc: -1 },  // SW
  { code: 7, opp: 3, dr: 0, dc: -1 },  // W
  { code: 8, opp: 4, dr: -1, dc: -1 }, // NW
];
const NONE = 9;
const NE = 2;
const SE = 4;
const SW = 6;
const NW = 8;

const outDir = graph.makeOverlay('VO');
const inDir = graph.makeOverlay('VI');

// Endpoint cells (red dots) have degree 1; interior cells have degree 0 or 2
// with distinct incoming and outgoing directions.
const redDotPairKey = Pair.fnToKey(
  (out, inc) => (out === NONE) !== (inc === NONE),
  shape
);
const interiorPairKey = Pair.fnToKey(
  (out, inc) => (out === NONE && inc === NONE) ||
    (out !== NONE && inc !== NONE && out !== inc),
  shape
);

// Per-direction edge agreement: VO(u) === code iff VI(v) === opp.
const edgeAgreeKeys = Object.fromEntries(DIRS.map(({ code, opp }) => [
  code,
  Pair.fnToKey((out, inc) => (out === code) === (inc === opp), shape),
]));

// Per-direction consecutive-digit step: reads [VO(u), u, v]; if VO(u) === code
// then digit(v) === digit(u) + 1.
const stepSpecs = Object.fromEntries(DIRS.map(({ code }) => [
  code,
  NFA.encodeSpec({
    startState: { phase: 'dir', prev: 0 },
    transition: ({ phase, prev }, v) => {
      if (phase === 'dir') {
        return v === code
          ? { phase: 'active', prev: 0 }
          : { phase: 'pass', prev: 0 };
      }
      if (phase === 'pass') return { phase: 'pass', prev: 0 };
      if (phase === 'active') {
        return v < 9 ? { phase: 'next', prev: v } : undefined;
      }
      if (phase === 'next') {
        return v === prev + 1 ? { phase: 'done', prev: 0 } : undefined;
      }
      return undefined;
    },
    accept: ({ phase }) => phase === 'pass' || phase === 'done',
  }, shape),
]));

// 2x2 no-diagonal-crossing NFA over [VO(TL), VO(BR), VO(TR), VO(BL)]:
// diag1 tracks whether TL<->BR is used; rejects if TR<->BL is also used.
const noDiagCrossSpec = NFA.encodeSpec({
  startState: { phase: 'tl', diag1: false },
  transition: ({ phase, diag1 }, v) => {
    if (phase === 'tl') return { phase: 'br', diag1: v === SE };
    if (phase === 'br') return { phase: 'tr', diag1: diag1 || v === NW };
    if (phase === 'tr') {
      if (diag1 && v === SW) return undefined;
      return { phase: 'bl', diag1 };
    }
    if (phase === 'bl') {
      if (diag1 && v === NE) return undefined;
      return { phase: 'done', diag1: false };
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const dragonDomains = graph.cells().flatMap(cell => {
  if (xCells.has(cell)) {
    return [
      new Given(outDir.at(cell), NONE),
      new Given(inDir.at(cell), NONE),
    ];
  }
  const valid = DIRS
    .filter(({ dr, dc }) => graph.step(cell, dr, dc) !== null)
    .map(({ code }) => code);
  if (valid.length === DIRS.length) return [];
  return [
    new Given(outDir.at(cell), ...valid, NONE),
    new Given(inDir.at(cell), ...valid, NONE),
  ];
});

const dragonDegrees = graph.cells().flatMap(cell => {
  if (xCells.has(cell)) return [];
  const key = redDots.has(cell) ? redDotPairKey : interiorPairKey;
  const label = redDots.has(cell) ? 'dragonEnd' : 'dragonCell';
  return [new Pair(key, label, outDir.at(cell), inDir.at(cell))];
});

const dragonEdges = graph.cells().flatMap(cell =>
  DIRS.flatMap(({ code, dr, dc }) => {
    const nb = graph.step(cell, dr, dc);
    if (!nb) return [];
    return [
      new Pair(
        edgeAgreeKeys[code],
        `edge${code}`,
        outDir.at(cell),
        inDir.at(nb)
      ),
      new NFA(stepSpecs[code], `step${code}`, outDir.at(cell), cell, nb),
    ];
  })
);

const diagBlockTargets = outDir.at(
  graph.cells().filter(cell => graph.block(cell, 2, 2))
);

const dragonNoCross = outDir.makeReplicate(
  new NFA(
    noDiagCrossSpec,
    'noDiagCross',
    outDir.at('R1C1'),
    outDir.at('R2C2'),
    outDir.at('R1C2'),
    outDir.at('R2C1')
  ),
  diagBlockTargets
);

return [
  shape,
  outDir.toVar('dragon out'),
  inDir.toVar('dragon in'),
  ...givens,
  ...coloredLines,
  ...dragonDomains,
  ...dragonDegrees,
  ...dragonEdges,
  dragonNoCross,
];
