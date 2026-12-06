// Title: Grid Racer
// Author: Jonesy
// Video: https://www.youtube.com/watch?v=hWMCls8DDwM
// Source: https://sudokupad.app/lhid2td2zu

// Rules encoded:
// - Standard 9x9 Sudoku (digits 1-9 in every row, column, and 3x3 box).
// - Single closed orthogonal loop through cell centers, driving clockwise.
//   The loop may touch itself orthogonally but may not cross or branch.
// - Cages are obstacles the loop cannot enter.
// - Driving inputs on loop cells: odd digits (1,3,5,7,9) go straight;
//   even digits turn into absolute directions (2=Up, 4=Left, 6=Right, 8=Down).
// - Box balance: in each 3x3 box, the sum of odd digits on the loop equals
//   the sum of digits in the cage(s) of that box (0 if no cage).
// - The loop visits every 3x3 box at least once.

// Value range 0-9 gives 0 as the off-loop / zero-contribution sentinel;
// playable grid cells are restricted back to 1-9.
const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);

// Expanded 17x17 loop layer VL so self-touching strands stay disconnected:
// - (2r-1, 2c-1): cell node (0=off loop, 1=on loop)
// - (2r-1, 2c): horizontal edge (0=unused, 1=Right, 2=Left)
// - (2r, 2c-1): vertical edge (0=unused, 1=Down, 2=Up)
// - (2r, 2c): corner node (always 0)
const loopLayer = cellGraph(17, 17).makeOverlay('VL');
const loop = loopLayer.toVar('loop');
const node = (r, c) => loop.cell(r, c);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};

// Odd-on-loop digit overlay VO: copies grid digit if cell is on the loop and
// odd, else 0. Used directly in each box's linear Sum balance equation.
const oddLayer = graph.makeOverlay('VO');
const oddVar = oddLayer.toVar('odd');
const oddCell = (cell) => {
  const { row, col } = parseCellId(cell);
  return oddVar.cell(row, col);
};

// Obstacle cages from the drawn puzzle (10 unlabelled cages, each within one 3x3 box).
const cages = [
  ['R7C2', 'R7C3', 'R8C3'],
  ['R5C1', 'R5C2', 'R5C3'],
  ['R1C2'],
  ['R2C6', 'R3C4', 'R3C5', 'R3C6'],
  ['R4C5', 'R5C5'],
  ['R1C8', 'R1C9', 'R2C9', 'R3C9'],
  ['R5C7'],
  ['R6C9'],
  ['R8C6', 'R9C6'],
  ['R7C4'],
];
const cageSet = new Set(cages.flat());

// Role of each VL edge value (0, 1, 2) relative to an incident cell in direction U/R/D/L.
const EDGE_ROLE = {
  U: ['NONE', 'IN', 'OUT'],
  R: ['NONE', 'OUT', 'IN'],
  D: ['NONE', 'OUT', 'IN'],
  L: ['NONE', 'IN', 'OUT'],
};
const OPPOSITE = { U: 'D', D: 'U', L: 'R', R: 'L' };
const TURN_OUT = { 2: 'U', 4: 'L', 6: 'R', 8: 'D' };
const isPerpendicular = (a, b) => (a === 'U' || a === 'D') !== (b === 'U' || b === 'D');

// Per-cell driving-input NFA over [cellNode, digit, ...incidentEdges].
// States track { phase: 'node'|'digit'|'edges', mode: ''|'OFF'|'ON'|'S'|'U'|'R'|'D'|'L',
// idx, inDir, outDir }. OFF requires all incident edges 0; ON requires in-degree 1,
// out-degree 1, straight (opposite dirs) on odd digits, and 90-degree turn into
// TURN_OUT[digit] on even digits.
const driveSpecCache = new Map();
const getDriveSpec = (dirs) => {
  const key = dirs.join('');
  if (driveSpecCache.has(key)) return driveSpecCache.get(key);
  const spec = NFA.encodeSpec({
    startState: { phase: 'node', mode: '', idx: 0, inDir: '', outDir: '' },
    transition: (s, value) => {
      if (s.phase === 'node') {
        if (value === 0) return { phase: 'digit', mode: 'OFF', idx: 0, inDir: '', outDir: '' };
        if (value === 1) return { phase: 'digit', mode: 'ON', idx: 0, inDir: '', outDir: '' };
        return undefined;
      }
      if (s.phase === 'digit') {
        if (value < 1 || value > 9) return undefined;
        if (s.mode === 'OFF') return { phase: 'edges', mode: 'OFF', idx: 0, inDir: '', outDir: '' };
        if (value % 2 === 1) return { phase: 'edges', mode: 'S', idx: 0, inDir: '', outDir: '' };
        const targetOut = TURN_OUT[value];
        if (!dirs.includes(targetOut)) return undefined;
        return { phase: 'edges', mode: targetOut, idx: 0, inDir: '', outDir: '' };
      }
      if (s.phase === 'edges') {
        if (s.idx >= dirs.length || value < 0 || value > 2) return undefined;
        const dir = dirs[s.idx];
        const role = EDGE_ROLE[dir][value];
        if (s.mode === 'OFF') {
          return role === 'NONE'
            ? { phase: 'edges', mode: 'OFF', idx: s.idx + 1, inDir: '', outDir: '' }
            : undefined;
        }
        let { inDir, outDir } = s;
        if (role === 'IN') {
          if (inDir !== '') return undefined;
          if (s.mode !== 'S' && !isPerpendicular(dir, s.mode)) return undefined;
          inDir = dir;
        } else if (role === 'OUT') {
          if (outDir !== '') return undefined;
          if (s.mode !== 'S' && dir !== s.mode) return undefined;
          outDir = dir;
        }
        if (s.mode === 'S' && inDir !== '' && outDir !== '' && OPPOSITE[inDir] !== outDir) {
          return undefined;
        }
        return { phase: 'edges', mode: s.mode, idx: s.idx + 1, inDir, outDir };
      }
      return undefined;
    },
    accept: (s) => {
      if (s.phase !== 'edges' || s.idx !== dirs.length) return false;
      if (s.mode === 'OFF') return true;
      if (s.inDir === '' || s.outDir === '') return false;
      if (s.mode === 'S') return OPPOSITE[s.inDir] === s.outDir;
      return s.outDir === s.mode && isPerpendicular(s.inDir, s.mode);
    },
  }, shape);
  driveSpecCache.set(key, spec);
  return spec;
};

const driveConstraints = graph.cells().map((cell) => {
  const { row, col } = parseCellId(cell);
  const dirs = [];
  const edges = [];
  if (row > 1) { dirs.push('U'); edges.push(node(2 * row - 2, 2 * col - 1)); }
  if (col < 9) { dirs.push('R'); edges.push(node(2 * row - 1, 2 * col)); }
  if (row < 9) { dirs.push('D'); edges.push(node(2 * row, 2 * col - 1)); }
  if (col > 1) { dirs.push('L'); edges.push(node(2 * row - 1, 2 * col - 2)); }
  return new NFA(getDriveSpec(dirs), `drive-${dirs.join('')}`, cellNode(cell), cell, ...edges);
});

// Odd-on-loop projection over [cellNode, digit, oddCell].
// States track { phase: 'node'|'digit'|'odd'|'done', expected } where expected=-1
// defers to the odd digit read in phase 'digit'.
const oddOnLoopSpec = NFA.encodeSpec({
  startState: { phase: 'node', expected: 0 },
  transition: (s, value) => {
    if (s.phase === 'node') {
      if (value === 0) return { phase: 'digit', expected: 0 };
      if (value === 1) return { phase: 'digit', expected: -1 };
      return undefined;
    }
    if (s.phase === 'digit') {
      if (value < 1 || value > 9) return undefined;
      if (s.expected === 0) return { phase: 'odd', expected: 0 };
      return { phase: 'odd', expected: value % 2 === 1 ? value : 0 };
    }
    if (s.phase === 'odd') {
      return value === s.expected ? { phase: 'done', expected: 0 } : undefined;
    }
    return undefined;
  },
  accept: (s) => s.phase === 'done',
}, shape);

const openCells = graph.cells().filter(cell => !cageSet.has(cell));
const oddConstraints = openCells.map(
  cell => new NFA(oddOnLoopSpec, 'odd-on-loop', cellNode(cell), cell, oddCell(cell)));

// Clockwise orientation NFA over [cellNode, digit] in reading order.
// States: 'before_node' -> 'before_digit' while off loop; at the first on-loop
// cell (topmost row, leftmost col), only Down and Right edges can be used, so a
// clockwise loop must enter from Down and turn Right (digit 6) -> 'after'.
const clockwiseSpec = NFA.encodeSpec({
  startState: 'before_node',
  transition: (s, value) => {
    if (s === 'before_node') {
      if (value === 0) return 'before_digit';
      if (value === 1) return 'first_digit';
      return undefined;
    }
    if (s === 'before_digit') return value >= 1 && value <= 9 ? 'before_node' : undefined;
    if (s === 'first_digit') return value === 6 ? 'after' : undefined;
    return 'after';
  },
  accept: (s) => s === 'after',
}, shape);

const clockwise = new NFA(
  clockwiseSpec, 'clockwise',
  ...graph.cells().flatMap(cell => [cellNode(cell), cell]));

// Corner nodes (even, even) on the 17x17 layer are never part of the loop.
const cornerNodes = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (_, c) => node(2 * r + 2, 2 * c + 2))).flat();
const cageCells = [...cageSet];

// Box balance and region-visit constraints over all 9 standard 3x3 boxes.
const boxConstraints = graph.boxes().flatMap((box) => {
  const boxCages = box.filter(cell => cageSet.has(cell));
  const boxOpen = box.filter(cell => !cageSet.has(cell));
  const balance = boxCages.length > 0
    ? new EqualSum(boxOpen.map(oddCell), boxCages)
    : new Sum(0, ...boxOpen.map(oddCell));
  return [
    balance,
    new ContainAtLeast(1, ...boxOpen.map(cellNode)),
  ];
});

return [
  shape,
  loop,
  oddVar,
  // Restrict main grid back to 1-9, loop layer to 0-2, odd overlay to {0,1,3,5,7,9}.
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  loopLayer.makeReplicate(new Given(node(1, 1), 0, 1, 2)),
  oddLayer.makeReplicate(new Given(oddVar.cell(1, 1), 0, 1, 3, 5, 7, 9)),
  // Pin corner nodes and obstacle cage cells to 0 (off loop / zero odd contribution).
  loopLayer.makeReplicate(new Given(node(1, 1), 0), [...cornerNodes, ...cageCells.map(cellNode)]),
  oddLayer.makeReplicate(new Given(oddVar.cell(1, 1), 0), cageCells.map(oddCell)),
  ...driveConstraints,
  ...oddConstraints,
  clockwise,
  new ConnectedValues('VL', [1, 2]),
  ...boxConstraints,
];
