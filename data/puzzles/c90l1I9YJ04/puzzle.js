// Title: Lupin's Loop 7 - Where It All Began
// Author: Rab3aron
// Video: https://www.youtube.com/watch?v=c90l1I9YJ04
// Source: https://sudokupad.app/p676oglsv8

// Normal 9x9 Sudoku.
// Regions: partition the grid into four orthogonally connected non-empty
// regions, each touching all other three orthogonally, with no monochrome 2x2
// and at least two regions of equal size.
// Paths: two orthogonally connected non-branching paths joining disjoint pairs
// of the four hourglasses, intersecting only at the red pin R4C4; one path has
// alternating parity on adjacent cells, the other has consecutive adjacent
// digits. Neither path may cross a blue dot.
// Hourglasses: digit equals the number of times its path crosses the border of
// the hourglass's own region.
// Purple sensors: digit N appears exactly N times in the sensor's region.
// Green dots: adjacent digits differ by >= 5. White dots: consecutive.
// Black dots (marked 3): one digit is triple the other.
// Cages: distinct digits summing to the corner total.
// Arrows: digit equals the count of cells on either path along all indicated
// directions, including the arrow cell itself.
// Diagonal sums: first X cells along the two main-diagonal directions sum to
// 29 and 38 for a single solver-determined X != 6.
// Outside row/col clues: first N cells from that side share a region and the
// (N+1)th cell is in a different region.

const shape = new Shape('9x9');
const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Region labels 1..4 on a 9x9 overlay (VR).
const regOverlay = graph.makeOverlay('VR');
const regions = regOverlay.toVar('regions');
const regCell = (cell) => {
  const { row, col } = parseCellId(cell);
  return regions.cell(row, col);
};

// Two 17x17 expanded layers for the parity path (VP) and consecutive path (VC):
// odd (row, col) = grid cells, mixed-parity = edges, even (row, col) = corners.
const OFF = 1, ON = 2;
const pLayer = cellGraph('17x17~2~Raw').makeOverlay('VP');
const pVar = pLayer.toVar('parity-path');
const cLayer = cellGraph('17x17~2~Raw').makeOverlay('VC');
const cVar = cLayer.toVar('consec-path');

const pathCell = (v, cell) => {
  const { row, col } = parseCellId(cell);
  return v.cell(2 * row - 1, 2 * col - 1);
};
const pathEdge = (v, c1, c2) => {
  const a = parseCellId(c1);
  const b = parseCellId(c2);
  return v.cell(a.row + b.row - 1, a.col + b.col - 1);
};

// Drawn clue coordinates from the board.
const PIN = 'R4C4';
const HOURGLASSES = ['R1C1', 'R1C8', 'R9C2', 'R9C9'];
const hourglassSet = new Set(HOURGLASSES);
const SENSORS = ['R1C3', 'R1C9', 'R4C3', 'R6C7', 'R7C6', 'R9C1'];
const BLUE_DOTS = [['R9C3', 'R9C4'], ['R8C6', 'R8C7']];
const GREEN_DOTS = [['R3C9', 'R4C9'], ['R7C2', 'R7C3']];
const WHITE_DOTS = [['R4C7', 'R4C8'], ['R4C8', 'R4C9'], ['R9C5', 'R9C6']];
const BLACK_DOTS = [['R7C9', 'R8C9'], ['R9C4', 'R9C5']];
const CAGES = [
  [21, ['R1C1', 'R2C1', 'R3C1']],
  [15, ['R4C3', 'R5C3', 'R5C4']],
  [6, ['R4C6', 'R5C5', 'R5C6']],
  [13, ['R8C7', 'R8C8']],
];
const ARROWS = [
  ['R1C7', ['L', 'R']],
  ['R2C6', ['L', 'R', 'D']],
  ['R3C7', ['L', 'R', 'U']],
  ['R4C5', ['L', 'D']],
  ['R4C9', ['L']],
  ['R5C5', ['U', 'D']],
  ['R6C9', ['L', 'D']],
  ['R7C1', ['R']],
  ['R9C5', ['L', 'R']],
];

// --- Regions ---

// Canonical reading-order NFA: state is max label seen so far (0..4). Label k
// may not appear before k-1, and accepting at 4 guarantees all 4 regions exist
// while breaking the 4! label permutation symmetry.
const regOrderSpec = NFA.encodeSpec({
  startState: 0,
  transition: (maxSeen, value) => {
    if (value < 1 || value > 4) return undefined;
    if (value <= maxSeen) return maxSeen;
    if (value === maxSeen + 1) return value;
    return undefined;
  },
  accept: (maxSeen) => maxSeen === 4,
}, geometry);
const regOrder = new NFA(regOrderSpec, 'region-order', ...graph.cells().map(regCell));

const regConnected = [1, 2, 3, 4].map(r => new ConnectedValues('VR', r));

// 4-cell NFA over a 2x2 block of VR: rejects iff all 4 labels match.
const no2x2Spec = NFA.encodeSpec({
  startState: { first: 0, diff: false },
  transition: ({ first, diff }, value) => {
    if (value < 1 || value > 4) return undefined;
    if (diff) return { first: 0, diff: true };
    if (first === 0) return { first: value, diff: false };
    return value !== first ? { first: 0, diff: true } : { first, diff: false };
  },
  accept: ({ diff }) => diff,
}, geometry);
const twoByTwoTopLefts = [1, 2, 3, 4, 5, 6, 7, 8].flatMap(r =>
  [1, 2, 3, 4, 5, 6, 7, 8].map(c => regions.cell(r, c)));
const no2x2 = regOverlay.makeReplicate(
  new NFA(no2x2Spec, 'no-2x2-region',
    regions.cell(1, 1), regions.cell(1, 2),
    regions.cell(2, 1), regions.cell(2, 2)),
  twoByTwoTopLefts);

const regionPairs = [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];
const regLines = [
  ...graph.rows().map(row => row.map(regCell)),
  ...graph.columns().map(col => col.map(regCell)),
];
// Multi-segment NFA over all 9 rows and 9 columns of VR: tracks whether the
// previous cell in the current line was label a (1), label b (2), or other (0),
// and accepts once a and b appear orthogonally adjacent.
const regTouches = regionPairs.map(([a, b]) => {
  const spec = NFA.encodeSpec({
    startState: { prev: 0, hit: false },
    transition: ({ prev, hit }, value) => {
      if (value === SEGMENT_BREAK) return { prev: 0, hit };
      if (value < 1 || value > 4) return undefined;
      if (hit) return { prev: 0, hit: true };
      if ((prev === 1 && value === b) || (prev === 2 && value === a)) {
        return { prev: 0, hit: true };
      }
      return { prev: value === a ? 1 : (value === b ? 2 : 0), hit: false };
    },
    accept: ({ hit }) => hit,
  }, geometry, { multiSegment: true });
  return new NFA(spec, `touch-${a}-${b}`, ...regLines);
});

// Non-deterministically picks one of the 6 region pairs and tracks
// diff = count(a) - count(b) across all 81 cells. Any prefix with |diff| > 40
// has fewer than |diff| cells remaining, so diff cannot return to 0.
const sameSizeSpec = NFA.encodeSpec({
  startState: regionPairs.map((_, pair) => ({ pair, diff: 0 })),
  transition: ({ pair, diff }, value) => {
    if (value < 1 || value > 4) return undefined;
    const [a, b] = regionPairs[pair];
    const next = diff + (value === a ? 1 : 0) - (value === b ? 1 : 0);
    return Math.abs(next) <= 40 ? { pair, diff: next } : undefined;
  },
  accept: ({ diff }) => diff === 0,
}, geometry);
const sameSizeRegions = new NFA(
  sameSizeSpec, 'two-regions-same-size', ...graph.cells().map(regCell));

// Outside row/col region run clues: first N cells share a region, (N+1)th differs.
const outsideRegionClues = [
  // Left R3 = 6
  new SameValues(6, ...graph.row(3).slice(0, 6).map(regCell)),
  new AllDifferent(regCell('R3C6'), regCell('R3C7')),
  // Left R7 = 3
  new SameValues(3, ...graph.row(7).slice(0, 3).map(regCell)),
  new AllDifferent(regCell('R7C3'), regCell('R7C4')),
  // Bottom C6 = 4
  new SameValues(4, ...graph.column(6).slice(5, 9).map(regCell)),
  new AllDifferent(regCell('R6C6'), regCell('R5C6')),
  // Right R2 = 1, Right R4 = 1, Right R8 = 1
  new AllDifferent(regCell('R2C9'), regCell('R2C8')),
  new AllDifferent(regCell('R4C9'), regCell('R4C8')),
  new AllDifferent(regCell('R8C9'), regCell('R8C8')),
];

// --- Paths ---

const cornerCoords = [2, 4, 6, 8, 10, 12, 14, 16].flatMap(r =>
  [2, 4, 6, 8, 10, 12, 14, 16].map(c => [r, c]));
const pathCorners = [[pLayer, pVar], [cLayer, cVar]].map(([layer, v]) =>
  layer.makeReplicate(
    new Given(v.cell(1, 1), OFF),
    cornerCoords.map(([r, c]) => v.cell(r, c))));

const pinClues = [
  new Given(pathCell(pVar, PIN), ON),
  new Given(pathCell(cVar, PIN), ON),
];

// Paths share only R4C4.
const notBothOnKey = Pair.fnToKey((a, b) => !(a === ON && b === ON), geometry);
const noOverlap = graph.cells()
  .filter(cell => cell !== PIN)
  .map(cell => new Pair(notBothOnKey, 'no-overlap', pathCell(pVar, cell), pathCell(cVar, cell)));

// Each hourglass terminates exactly one path; two terminate VP and two terminate VC.
const hourglassPathChoice = [
  ...HOURGLASSES.map(h => new AllDifferent(pathCell(pVar, h), pathCell(cVar, h))),
  new ContainExact(`${OFF}_${OFF}_${ON}_${ON}`, ...HOURGLASSES.map(h => pathCell(pVar, h))),
];

// Degree NFA over [cellNode, ...incidentEdgeNodes]: OFF => 0 edges, ON => targetDeg edges.
const makeDegreeSpec = (targetDeg) => NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (value !== OFF && value !== ON) return undefined;
    if (on === null) return { on: value === ON, used: 0 };
    const next = used + (value === ON ? 1 : 0);
    return next <= (on ? targetDeg : 0) ? { on, used: next } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? targetDeg : 0),
}, geometry);
const bodyDegreeSpec = makeDegreeSpec(2);
const endDegreeSpec = makeDegreeSpec(1);

const pathDegrees = [[pLayer, pVar], [cLayer, cVar]].flatMap(([layer, v]) =>
  graph.cells().map(cell => {
    const vertex = pathCell(v, cell);
    const isEnd = hourglassSet.has(cell);
    return new NFA(isEnd ? endDegreeSpec : bodyDegreeSpec,
      isEnd ? 'end-degree' : 'body-degree',
      vertex, ...layer.neighbours(vertex));
  }));

const pathConnected = [
  new ConnectedValues('VP', ON),
  new ConnectedValues('VC', ON),
];

const blueDotClues = BLUE_DOTS.flatMap(([a, b]) => [
  new Given(pathEdge(pVar, a, b), OFF),
  new Given(pathEdge(cVar, a, b), OFF),
]);

// Edge NFAs over [edgeVar, u, v]: when edgeVar is ON, enforce parity or consecutiveness.
const gridEdges = [
  ...graph.rows().flatMap(row => row.slice(0, -1).map((c, i) => [c, row[i + 1]])),
  ...graph.columns().flatMap(col => col.slice(0, -1).map((c, i) => [c, col[i + 1]])),
];
const makeStepSpec = (pred) => NFA.encodeSpec({
  startState: { phase: 'edge', val: 0 },
  transition: ({ phase, val }, value) => {
    if (phase === 'edge') {
      if (value === OFF) return { phase: 'skip1', val: 0 };
      if (value === ON) return { phase: 'u', val: 0 };
      return undefined;
    }
    if (phase === 'skip1') return { phase: 'skip2', val: 0 };
    if (phase === 'skip2') return { phase: 'ok', val: 0 };
    if (phase === 'u') return { phase: 'v', val: value };
    if (phase === 'v') return pred(val, value) ? { phase: 'ok', val: 0 } : undefined;
    return undefined;
  },
  accept: ({ phase }) => phase === 'ok',
}, geometry);
const parityStepSpec = makeStepSpec((a, b) => (a + b) % 2 === 1);
const consecStepSpec = makeStepSpec((a, b) => Math.abs(a - b) === 1);

const pathDigitRules = [
  ...gridEdges.map(([u, v]) => new NFA(parityStepSpec, 'parity-step', pathEdge(pVar, u, v), u, v)),
  ...gridEdges.map(([u, v]) => new NFA(consecStepSpec, 'consec-step', pathEdge(cVar, u, v), u, v)),
];

// --- Hourglass Border-Crossing Clues ---

// Builds 18 interleaved [VR(c1), edge(c1,c2), VR(c2), ...] segments for all rows and columns.
const interleavedLines = (v) => [...graph.rows(), ...graph.columns()].map(line =>
  line.flatMap((cell, i) =>
    i === 0 ? [regCell(cell)] : [pathEdge(v, line[i - 1], cell), regCell(cell)]));
const pInterleaved = interleavedLines(pVar);
const cInterleaved = interleavedLines(cVar);

// Multi-segment NFA: segment 0 is [hourglassDigit, VR(hourglass)], segments 1..18
// are interleaved [VR, edge, VR, ...] rows and columns. Counts ON edges whose two
// endpoints disagree on membership in the hourglass's region (inR in {0, 1}).
const hourglassSpec = NFA.encodeSpec({
  startState: { phase: 'digit', target: 0, reg: 0, count: 0, inR: 0 },
  transition: ({ phase, target, reg, count, inR }, value) => {
    if (value === SEGMENT_BREAK) {
      if (phase === 'ready' || phase === 'edge') {
        return { phase: 'firstCell', target, reg, count, inR: 0 };
      }
      return undefined;
    }
    if (phase === 'digit') {
      return { phase: 'reg', target: value, reg: 0, count: 0, inR: 0 };
    }
    if (phase === 'reg') {
      if (value < 1 || value > 4) return undefined;
      return { phase: 'ready', target, reg: value, count: 0, inR: 0 };
    }
    if (phase === 'firstCell' || phase === 'cellOff') {
      if (value < 1 || value > 4) return undefined;
      return { phase: 'edge', target, reg, count, inR: value === reg ? 1 : 0 };
    }
    if (phase === 'edge') {
      if (value === OFF) return { phase: 'cellOff', target, reg, count, inR: 0 };
      if (value === ON) return { phase: 'cellOn', target, reg, count, inR };
      return undefined;
    }
    if (phase === 'cellOn') {
      if (value < 1 || value > 4) return undefined;
      const nextInR = value === reg ? 1 : 0;
      const nextCount = count + (nextInR !== inR ? 1 : 0);
      return nextCount <= target
        ? { phase: 'edge', target, reg, count: nextCount, inR: nextInR }
        : undefined;
    }
    return undefined;
  },
  accept: ({ phase, target, count }) => phase === 'edge' && count === target,
}, geometry, { multiSegment: true });

const hourglassClues = HOURGLASSES.map(h => new Or([
  new And([
    new Given(pathCell(pVar, h), ON),
    new NFA(hourglassSpec, 'hourglass-p', [h, regCell(h)], ...pInterleaved),
  ]),
  new And([
    new Given(pathCell(cVar, h), ON),
    new NFA(hourglassSpec, 'hourglass-c', [h, regCell(h)], ...cInterleaved),
  ]),
]));

// --- Purple Sensors ---

// Scans [sensorDigit, VR(sensor), VR(c1), c1, ...] over all other 80 cells.
// Count starts at 1 for the sensor cell itself and increments whenever VR(c) === reg
// and digit(c) === target.
const sensorSpec = NFA.encodeSpec({
  startState: { phase: 'digit', target: 0, reg: 0, count: 1 },
  transition: ({ phase, target, reg, count }, value) => {
    if (phase === 'digit') return { phase: 'reg', target: value, reg: 0, count: 1 };
    if (phase === 'reg') {
      if (value < 1 || value > 4) return undefined;
      return { phase: 'cellReg', target, reg: value, count: 1 };
    }
    if (phase === 'cellReg') {
      if (value < 1 || value > 4) return undefined;
      return { phase: value === reg ? 'checkDigit' : 'skipDigit', target, reg, count };
    }
    if (phase === 'skipDigit') return { phase: 'cellReg', target, reg, count };
    if (phase === 'checkDigit') {
      const next = count + (value === target ? 1 : 0);
      return next <= target ? { phase: 'cellReg', target, reg, count: next } : undefined;
    }
    return undefined;
  },
  accept: ({ phase, target, count }) => phase === 'cellReg' && count === target,
}, geometry);

const sensorClues = SENSORS.map(s => new NFA(
  sensorSpec, 'purple-sensor', s, regCell(s),
  ...graph.cells().filter(c => c !== s).flatMap(c => [regCell(c), c])));

// --- Path-Counting Arrows ---

const DIRS = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
const seenByArrow = (cell, dirs) => {
  const { row, col } = parseCellId(cell);
  const rays = dirs.flatMap(d => {
    const [dr, dc] = DIRS[d];
    const cells = [];
    for (let r = row + dr, c = col + dc; r >= 1 && r <= 9 && c >= 1 && c <= 9; r += dr, c += dc) {
      cells.push(makeCellId(r, c));
    }
    return cells;
  });
  return [cell, ...rays];
};

// Scans [arrowDigit, VP(u1), VC(u1), ...] and counts cells u where VP(u) or VC(u) is ON.
// Shared cell R4C4 is counted once because VP === ON skips VC.
const arrowSpec = NFA.encodeSpec({
  startState: { phase: 'digit', target: 0, count: 0 },
  transition: ({ phase, target, count }, value) => {
    if (phase === 'digit') return { phase: 'vp', target: value, count: 0 };
    if (phase === 'vp') {
      if (value === ON) {
        const next = count + 1;
        return next <= target ? { phase: 'skipVc', target, count: next } : undefined;
      }
      if (value === OFF) return { phase: 'vc', target, count };
      return undefined;
    }
    if (phase === 'skipVc') {
      return (value === OFF || value === ON) ? { phase: 'vp', target, count } : undefined;
    }
    if (phase === 'vc') {
      if (value === ON) {
        const next = count + 1;
        return next <= target ? { phase: 'vp', target, count: next } : undefined;
      }
      if (value === OFF) return { phase: 'vp', target, count };
      return undefined;
    }
    return undefined;
  },
  accept: ({ phase, target, count }) => phase === 'vp' && count === target,
}, geometry);

const arrowClues = ARROWS.map(([cell, dirs]) => new NFA(
  arrowSpec, 'path-arrow', cell,
  ...seenByArrow(cell, dirs).flatMap(u => [pathCell(pVar, u), pathCell(cVar, u)])));

// --- Diagonal Sums ---

// X != 6 by rule; X <= 4 cannot sum to 38 (max 4*9 = 36), and X = 9 forces
// 29 === 38, so the arithmetically admissible values of X are 5, 7, and 8.
const diagDR = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => makeCellId(i, i));
const diagUL = [...diagDR].reverse();
const diagonalSums = new Or(
  [5, 7, 8].map(x => new And([
    new Sum(29, ...diagDR.slice(0, x)),
    new Sum(38, ...diagUL.slice(0, x)),
  ])));

// --- Standard Digit Clues ---

const greenDotClues = GREEN_DOTS.map(([a, b]) => new Whisper(5, a, b));
const whiteDotClues = WHITE_DOTS.map(([a, b]) => new WhiteDot(a, b));
const tripleKey = Pair.fnToKey((a, b) => a === 3 * b || b === 3 * a, geometry);
const blackDotClues = BLACK_DOTS.map(([a, b]) => new Pair(tripleKey, 'triple', a, b));
const cageClues = CAGES.map(([total, cells]) => new Cage(total, ...cells));

return [
  shape,
  regions,
  regOverlay.makeReplicate(new Given(regions.cell(1, 1), 1, 2, 3, 4)),
  regOrder,
  ...regConnected,
  no2x2,
  ...regTouches,
  sameSizeRegions,
  ...outsideRegionClues,
  pVar,
  pLayer.makeReplicate(new Given(pVar.cell(1, 1), OFF, ON)),
  cVar,
  cLayer.makeReplicate(new Given(cVar.cell(1, 1), OFF, ON)),
  ...pathCorners,
  ...pinClues,
  ...noOverlap,
  ...hourglassPathChoice,
  ...pathDegrees,
  ...pathConnected,
  ...blueDotClues,
  ...pathDigitRules,
  ...hourglassClues,
  ...sensorClues,
  ...arrowClues,
  diagonalSums,
  ...greenDotClues,
  ...whiteDotClues,
  ...blackDotClues,
  ...cageClues,
];
