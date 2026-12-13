// Title: can i pet that dog!?
// Author: aqjhs
// Video: https://www.youtube.com/watch?v=-aGOCdPb5uU
// Source: https://sudokupad.app/7llvcaivec

// Standard 9x9 sudoku (digits 1-9; shape widened to 0-9 so 0 acts as the
// off-loop sentinel and masked loop value).
// Doppel-Dog loop: single orthogonal non-branching closed loop that does not
// cross or touch itself, not even diagonally, oriented starting at R6C7 (dog)
// going west to R6C6 (arrow). A loop cell with digit D has value equal to the
// digit D steps ahead along the loop; an off-loop cell has value equal to its
// own digit.
// Loop German whispers: adjacent digits along the loop differ by at least 5.
// Cages: cell values in each cage sum to the indicated total (repeats allowed).
// Circles: off the loop; digit equals the count of king-neighbouring loop cells.
// Outside clues: sum of values of loop cells in the indicated row or column.

const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);
const gridCells = graph.cells();

// Loop next-direction codes on overlay VD (0 = off loop, 1..4 = outgoing step).
const OFF = 0;
const NORTH = 1;
const EAST = 2;
const SOUTH = 3;
const WEST = 4;
const ON_DIRS = [NORTH, EAST, SOUTH, WEST];
const DIRS = [
  { code: NORTH, dR: -1, dC: 0 },
  { code: EAST, dR: 0, dC: 1 },
  { code: SOUTH, dR: 1, dC: 0 },
  { code: WEST, dR: 0, dC: -1 },
];

const dir = graph.makeOverlay('VD');
// Step overlays VA..VJ (skipping VD): stepOverlays[k] holds the digit k steps
// forward along the loop from each cell, or 0 when that cell is off the loop.
const stepPrefixes = ['VA', 'VB', 'VC', 'VE', 'VF', 'VG', 'VH', 'VI', 'VJ'];
const stepOverlays = [null, ...stepPrefixes.map(p => graph.makeOverlay(p))];
const stepCellAt = (k, cell) => (k === 0 ? cell : stepOverlays[k].at(cell));

// Drawn clues: 4 yellow-bordered circle underlays.
const circles = ['R3C7', 'R7C6', 'R8C8', 'R9C6'];

// Drawn clues: 10 green dashed cages.
const cages = [
  { total: 3, cells: ['R1C3', 'R1C4', 'R1C5'] },
  { total: 18, cells: ['R2C1', 'R3C1'] },
  { total: 3, cells: ['R2C8', 'R2C9', 'R3C9'] },
  { total: 2, cells: ['R4C9', 'R5C9'] },
  { total: 18, cells: ['R6C2', 'R7C2'] },
  { total: 18, cells: ['R7C3', 'R8C3'] },
  { total: 5, cells: ['R7C8', 'R8C7', 'R8C8'] },
  { total: 15, cells: ['R8C4', 'R9C4'] },
  { total: 17, cells: ['R8C5', 'R9C5'] },
  { total: 4, cells: ['R8C6'] },
];

// Drawn clues: 3 green outside value-sum clues (right R9, bottom C8, bottom C9).
const outsideClues = [
  { total: 18, cells: graph.row(9) },
  { total: 3, cells: graph.column(8) },
  { total: 3, cells: graph.column(9) },
];

// 1D Var groups for effective values in cages (VK) and masked loop values in
// outside-clued lines (VL).
const cageCells = cages.flatMap(c => c.cells);
const cageValVar = new Var('K', 'cageVal', cageCells.length);
const cageValueByCell = new Map(cageCells.map((c, i) => [c, cageValVar.cell(i + 1)]));

const outsideCells = [...new Set(outsideClues.flatMap(c => c.cells))];
const loopValVar = new Var('L', 'loopVal', outsideCells.length);
const loopValueByCell = new Map(outsideCells.map((c, i) => [c, loopValVar.cell(i + 1)]));

// --- Grid digits restricted back to 1..9 (0 is reserved for Var sentinels). ---
const gridDomains = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
);

// --- Loop direction domains, dog start (R6C7 -> R6C6), and off-loop circles. ---
const circleSet = new Set(circles);
const dirDomains = gridCells.map(cell => {
  if (cell === 'R6C7') return new Given(dir.at(cell), WEST);
  if (circleSet.has(cell)) return new Given(dir.at(cell), OFF);
  const allowed = [
    OFF,
    ...DIRS.filter(({ dR, dC }) => graph.step(cell, dR, dC)).map(d => d.code),
  ];
  return new Given(dir.at(cell), ...allowed);
});

// --- Orthogonal edge consistency (no branching, no 2-cycles, no orthogonal
// self-touch): an off-loop cell cannot be pointed into, and two adjacent on-loop
// cells must have strictly one pointing to the other. ---
const horizEdgeKey = Pair.fnToKey((a, b) => {
  if (a === OFF && b === OFF) return true;
  if (a === OFF) return b !== WEST;
  if (b === OFF) return a !== EAST;
  return (a === EAST) !== (b === WEST);
}, shape);
const vertEdgeKey = Pair.fnToKey((a, b) => {
  if (a === OFF && b === OFF) return true;
  if (a === OFF) return b !== NORTH;
  if (b === OFF) return a !== SOUTH;
  return (a === SOUTH) !== (b === NORTH);
}, shape);

const horizEdges = dir.makeReplicate(
  new Pair(horizEdgeKey, 'h-edge', dir.at('R1C1'), dir.at('R1C2')),
  dir.at(gridCells.filter(c => graph.step(c, 0, 1))),
);
const vertEdges = dir.makeReplicate(
  new Pair(vertEdgeKey, 'v-edge', dir.at('R1C1'), dir.at('R2C1')),
  dir.at(gridCells.filter(c => graph.step(c, 1, 0))),
);

// --- Degree 2: each on-loop cell has exactly 2 on-loop orthogonal neighbours.
// Combined with edge consistency and ConnectedValues, this yields one simple
// directed closed loop with no orthogonal self-touch. ---
// States: phase 'start' -> 'off' (absorb) or 'on' with onNeighbours in 0..2.
const degreeMachine = NFA.encodeSpec({
  startState: { phase: 'start' },
  transition: ({ phase, onNeighbours }, value) => {
    if (phase === 'start') {
      return value === OFF ? { phase: 'off' } : { phase: 'on', onNeighbours: 0 };
    }
    if (phase === 'off') return { phase: 'off' };
    const count = onNeighbours + (value !== OFF ? 1 : 0);
    return count > 2 ? undefined : { phase: 'on', onNeighbours: count };
  },
  accept: ({ phase, onNeighbours }) => phase === 'off' || onNeighbours === 2,
}, shape);

const degrees = gridCells.map(cell => new NFA(
  degreeMachine,
  'degree',
  ...dir.at([cell, ...graph.neighbours(cell)]),
));

// --- No diagonal self-touch: reject any 2x2 whose only on-loop cells form a
// diagonal pair (3-cell L-turns are allowed). ---
// States: accumulates up to 4 on/off booleans, then 'ok' once verified.
const noDiagonalTouchMachine = NFA.encodeSpec({
  startState: { block: [] },
  transition: ({ block }, value) => {
    if (block === null) return { block: null };
    const next = [...block, value !== OFF];
    if (next.length < 4) return { block: next };
    const [nw, ne, sw, se] = next;
    const diagonalOnly = (nw && se && !ne && !sw) || (ne && sw && !nw && !se);
    return diagonalOnly ? undefined : { block: null };
  },
  accept: ({ block }) => block === null,
}, shape);

const noDiagonalTouches = dir.makeReplicate(
  new NFA(noDiagonalTouchMachine, 'no-touch', ...dir.at(graph.block('R1C1', 2, 2))),
  dir.at(gridCells.filter(c => graph.block(c, 2, 2))),
);

// --- Step-shifted digit layers: F[k](c) = F[k-1](next(c)) on loop, else 0. ---
const stepTransitions = [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(k =>
  gridCells.map(cell => new Or([
    new And([new Given(dir.at(cell), OFF), new Given(stepCellAt(k, cell), 0)]),
    ...DIRS
      .map(({ code, dR, dC }) => ({ code, next: graph.step(cell, dR, dC) }))
      .filter(({ next }) => next)
      .map(({ code, next }) => new And([
        new Given(dir.at(cell), code),
        new SameValues(2, stepCellAt(k, cell), stepCellAt(k - 1, next)),
      ])),
  ])),
);

// --- Loop German whispers: for every on-loop cell (F[1] != 0), its digit and
// the next loop cell's digit F[1] differ by at least 5. ---
const whisperKey = Pair.fnToKey(
  (digit, nextDigit) => nextDigit === 0 || Math.abs(digit - nextDigit) >= 5,
  shape,
);
const whispers = gridCells.map(cell => new Pair(
  whisperKey,
  'whisper',
  cell,
  stepOverlays[1].at(cell),
));

// --- Doppel-Dog values for cage cells (own digit off-loop, F[D] on-loop). ---
const cageValueLinks = cageCells.map(cell => {
  const vk = cageValueByCell.get(cell);
  return new Or([
    new And([new Given(dir.at(cell), OFF), new SameValues(2, vk, cell)]),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => new And([
      new Given(dir.at(cell), ...ON_DIRS),
      new Given(cell, d),
      new SameValues(2, vk, stepOverlays[d].at(cell)),
    ])),
  ]);
});

const cageSums = cages.map(({ total, cells }) => (
  cells.length === 1
    ? new Given(cageValueByCell.get(cells[0]), total)
    : new Sum(total, ...cells.map(c => cageValueByCell.get(c)))
));

// --- Masked loop values for outside clues (0 off-loop, F[D] on-loop). ---
const outsideValueLinks = outsideCells.map(cell => {
  const vl = loopValueByCell.get(cell);
  return new Or([
    new And([new Given(dir.at(cell), OFF), new Given(vl, 0)]),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => new And([
      new Given(dir.at(cell), ...ON_DIRS),
      new Given(cell, d),
      new SameValues(2, vl, stepOverlays[d].at(cell)),
    ])),
  ]);
});

const outsideSums = outsideClues.map(({ total, cells }) => new Sum(
  total,
  ...cells.map(c => loopValueByCell.get(c)),
));

// --- Circle counts: circle digit equals count of on-loop king neighbours. ---
// States: target (circle digit, null before first symbol), count of on-loop
// king neighbours seen so far (pruned when exceeding target).
const circleCountMachine = NFA.encodeSpec({
  startState: { target: null, count: 0 },
  transition: ({ target, count }, value) => {
    if (target === null) return { target: value, count: 0 };
    const next = count + (value !== OFF ? 1 : 0);
    return next > target ? undefined : { target, count: next };
  },
  accept: ({ target, count }) => target !== null && count === target,
}, shape);

const circleCounts = circles.map(cell => new NFA(
  circleCountMachine,
  'circle-count',
  cell,
  ...dir.at(graph.kingNeighbours(cell)),
));

return [
  shape,
  dir.toVar('dir'),
  ...stepOverlays.slice(1).map((ov, i) => ov.toVar(`step${i + 1}`)),
  cageValVar,
  loopValVar,
  gridDomains,
  ...dirDomains,
  new ConnectedValues('VD', ON_DIRS),
  horizEdges,
  vertEdges,
  ...degrees,
  noDiagonalTouches,
  ...stepTransitions,
  ...whispers,
  ...cageValueLinks,
  ...cageSums,
  ...outsideValueLinks,
  ...outsideSums,
  ...circleCounts,
];
