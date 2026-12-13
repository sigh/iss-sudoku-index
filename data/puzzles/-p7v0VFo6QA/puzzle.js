// Title: German Hisses
// Author: Dying Flutchman
// Video: https://www.youtube.com/watch?v=-p7v0VFo6QA
// Source: https://app.crackingthecryptic.com/sudoku/fdBbF4dTDF

// Rules:
// - Normal 9x9 sudoku (digits 1-9 in every row, column, and 3x3 box).
// - Two snakes in the grid whose four endpoints are marked with circles;
//   snakes cannot touch themselves or each other orthogonally, but may touch
//   diagonally.
// - Adjacent digits along a snake differ by at least 5.
// - Non-snake cells form orthogonally connected regions in which digits cannot
//   repeat.
// - Small corner clues mark non-snake cells and give properties of their
//   region's digit sum (>26 at R5C2, <22 at R7C5, >5 at R6C7, Even at R3C8,
//   and ? at R8C8 marking a non-snake cell with unspecified total).
// - Each given digit equals the number of snake cells in the 3x3 square
//   centered on that cell.
//
// Encoding:
// - Widened 0-9 alphabet (board cells restricted to 1-9) so 0 serves as the
//   non-snake code on VS and the snake sentinel on all region overlays.
// - VS holds 0 (non-snake), 1 (snake 1), 2 (snake 2), with R1C2 pinned to 1
//   to break the snake-label swap symmetry.
// - Non-snake regions have size <= 9 (from no-repeat over 1-9), so BFS depth
//   from each component's reading-order root (VR, VC) fits in VD = 1..9.
//   VP stores the canonical parent direction (first in N, W, E, S with depth
//   one lower), and VA/VB/VM accumulate disjoint 3-bit subtree digit masks for
//   {1,2,3}, {4,5,6}, {7,8,9}, enforcing no-repeat and exposing each region's
//   exact digit set (and sum) at its root.

const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);
const gridCells = graph.cells();

// Auxiliary overlays (8 x 81 = 648 Var cells; 729 total search cells).
const snake = graph.makeOverlay('VS');
const rootRow = graph.makeOverlay('VR');
const rootCol = graph.makeOverlay('VC');
const depth = graph.makeOverlay('VD');
const parent = graph.makeOverlay('VP');
const mask1 = graph.makeOverlay('VA');
const mask2 = graph.makeOverlay('VB');
const mask3 = graph.makeOverlay('VM');

// Drawn givens (value in cell).
const givenEntries = [
  ['R2C5', 3],
  ['R3C4', 6],
  ['R7C1', 3],
  ['R7C4', 5],
  ['R8C2', 4],
];

// Drawn white endpoint circles (underlays).
const endpoints = ['R1C2', 'R1C9', 'R8C4', 'R9C5'];
const endpointSet = new Set(endpoints);

// Drawn small corner clues (overlays) in non-snake regions.
const cornerClueCells = ['R5C2', 'R7C5', 'R6C7', 'R3C8', 'R8C8'];
const regionTotalClues = [
  ['R5C2', 'sum-gt-26', total => total > 26],
  ['R7C5', 'sum-lt-22', total => total < 22],
  ['R6C7', 'sum-gt-5', total => total > 5],
  ['R3C8', 'sum-even', total => total % 2 === 0],
];

// Orthogonal directions in canonical parent-priority order (N, W, E, S).
const DIRS = [
  { dR: -1, dC: 0, code: 2, opp: 5 },
  { dR: 0, dC: -1, code: 3, opp: 4 },
  { dR: 0, dC: 1, code: 4, opp: 3 },
  { dR: 1, dC: 0, code: 5, opp: 2 },
];

const cellDirs = cell => DIRS
  .map(dir => ({ ...dir, cell: graph.step(cell, dir.dR, dir.dC) }))
  .filter(entry => entry.cell !== null);

const horizStarts = gridCells.filter(c => graph.step(c, 0, 1) !== null);
const vertStarts = gridCells.filter(c => graph.step(c, 1, 0) !== null);
const replicateOrthoPair = (overlay, key, label) => [
  overlay.makeReplicate(
    new Pair(key, label, overlay.at('R1C1'), overlay.at('R1C2')),
    overlay.at(horizStarts),
  ),
  overlay.makeReplicate(
    new Pair(key, label, overlay.at('R1C1'), overlay.at('R2C1')),
    overlay.at(vertStarts),
  ),
];

const orthoEdges = gridCells.flatMap(cell => [[0, 1], [1, 0]]
  .map(([dR, dC]) => graph.step(cell, dR, dC))
  .filter(Boolean)
  .map(other => [cell, other]));

// --- Board domains and givens ---
const boardDomain = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
);
const givens = givenEntries.map(([cell, digit]) => new Given(cell, digit));

// --- Snakes: two induced paths between the four circles ---
// Pairwise no-touch between Snake 1 and Snake 2: adjacent cells cannot hold
// 1 and 2 in either order.
const sameSnakeOrOffKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a === b, shape);

// Degree NFA over [VS(cell), ...VS(ortho neighbours)]:
// - Endpoints must be on a snake (1 or 2) with exactly 1 snake neighbour.
// - Non-endpoints on a snake (1 or 2) must have exactly 2 snake neighbours;
//   non-snake cells (0) are unconstrained.
// Together with ConnectedValues(1), ConnectedValues(2), and no 1-2 adjacency,
// this forces two vertex-disjoint induced paths (no branching or self-touch).
const makeDegreeSpec = isEndpoint => NFA.encodeSpec({
  startState: { phase: 'start' },
  transition: (state, value) => {
    if (state.phase === 'start') {
      if (value === 0) return isEndpoint ? undefined : { phase: 'off' };
      return value === 1 || value === 2 ? { phase: 'on', deg: 0 } : undefined;
    }
    if (state.phase === 'off') return { phase: 'off' };
    const nextDeg = state.deg + (value !== 0 ? 1 : 0);
    const maxDeg = isEndpoint ? 1 : 2;
    return nextDeg > maxDeg ? undefined : { phase: 'on', deg: nextDeg };
  },
  accept: state => state.phase === 'off' || state.deg === (isEndpoint ? 1 : 2),
}, shape);

const endpointDegreeSpec = makeDegreeSpec(true);
const interiorDegreeSpec = makeDegreeSpec(false);

const snakeStructure = [
  snake.makeReplicate(new Given(snake.cells()[0], 0, 1, 2)),
  // Symmetry breaking: pin R1C2 to Snake 1 so the two snakes are not swappable.
  new Given(snake.at('R1C2'), 1),
  new ContainExact('1_1_2_2', ...snake.at(endpoints)),
  ...cornerClueCells.map(cell => new Given(snake.at(cell), 0)),
  new ConnectedValues('VS', 1),
  new ConnectedValues('VS', 2),
  ...replicateOrthoPair(snake, sameSnakeOrOffKey, 'no-snake-touch'),
  ...gridCells.map(cell => new NFA(
    endpointSet.has(cell) ? endpointDegreeSpec : interiorDegreeSpec,
    endpointSet.has(cell) ? 'end-deg' : 'body-deg',
    ...snake.at([cell, ...graph.neighbours(cell)]),
  )),
];

// --- Adjacent digits along a snake differ by at least 5 ---
// Reads [VS(a), a, VS(b), b]. Because snakes cannot touch orthogonally,
// two orthogonal neighbours are consecutive along a snake iff both are nonzero.
const whisperEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'aS' },
  transition: (state, value) => {
    switch (state.phase) {
      case 'aS':
        return value === 0 ? { phase: 'skip', left: 3 } : { phase: 'aD' };
      case 'aD':
        return { phase: 'bS', a: value };
      case 'bS':
        return value === 0 ? { phase: 'skip', left: 1 } : { phase: 'bD', a: state.a };
      case 'bD':
        return Math.abs(state.a - value) >= 5 ? { phase: 'done' } : undefined;
      case 'skip':
        return state.left > 1 ? { phase: 'skip', left: state.left - 1 } : { phase: 'done' };
    }
  },
  accept: state => state.phase === 'done',
}, shape);

const snakeWhispers = orthoEdges.map(([a, b]) => new NFA(
  whisperEdgeSpec, 'snake-whisper', snake.at(a), a, snake.at(b), b,
));

// --- Given digits count snake cells in their centered 3x3 square ---
// Equivalently, count non-snake cells (VS === 0) as (squareSize - givenDigit).
const givenCounts = givenEntries.map(([cell, count]) => {
  const square = [cell, ...graph.kingNeighbours(cell)];
  const nonSnakeCount = square.length - count;
  return new ContainExact(Array(nonSnakeCount).fill('0').join('_'), ...snake.at(square));
});

// --- Non-snake region identity: reading-order root, BFS depth, canonical parent ---
// Tie VS === 0 iff VD !== 0.
const snakeDepthKey = Pair.fnToKey((s, d) => (s === 0) === (d !== 0), shape);
// Same component across every non-snake edge: VR and VC agree, VD differs by <= 1.
const sameIfActiveKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a === b, shape);
const depthStepKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || Math.abs(a - b) <= 1, shape);

// Root/reading-order NFA over [VR(cell), VC(cell), VD(cell)]:
// - Snake: (0, 0, 0).
// - Root: (row, col, 1).
// - Non-root: (rr, rc) strictly before (row, col) in reading order, VD in 2..9.
const makeRootSpec = (row, col) => NFA.encodeSpec({
  startState: { phase: 'rr' },
  transition: (state, value) => {
    switch (state.phase) {
      case 'rr':
        if (value === 0) return { phase: 'rc0' };
        if (value < row) return { phase: 'rcBefore' };
        if (value === row) return { phase: 'rcSame' };
        return undefined;
      case 'rc0':
        return value === 0 ? { phase: 'vd0' } : undefined;
      case 'vd0':
        return value === 0 ? { phase: 'done' } : undefined;
      case 'rcBefore':
        return value >= 1 ? { phase: 'vdNonRoot' } : undefined;
      case 'rcSame':
        if (value === col) return { phase: 'vdRoot' };
        return value >= 1 && value < col ? { phase: 'vdNonRoot' } : undefined;
      case 'vdRoot':
        return value === 1 ? { phase: 'done' } : undefined;
      case 'vdNonRoot':
        return value >= 2 ? { phase: 'done' } : undefined;
    }
  },
  accept: state => state.phase === 'done',
}, shape);

// Canonical parent NFA over [VD(cell), VP(cell), ...VD(neighbours in N,W,E,S)]:
// - VD=0 => VP=0; VD=1 => VP=1;
// - VD>=2 => VP is the first existing direction whose neighbour has VD === myVD - 1.
const parentSpecCache = new Map();
const getParentSpec = dirCodes => {
  const key = dirCodes.join(',');
  if (!parentSpecCache.has(key)) {
    parentSpecCache.set(key, NFA.encodeSpec({
      startState: { phase: 'vd' },
      transition: (state, value) => {
        switch (state.phase) {
          case 'vd':
            if (value === 0) return { phase: 'vp0' };
            if (value === 1) return { phase: 'vp1' };
            return { phase: 'vp', targetD: value - 1 };
          case 'vp0':
            return value === 0 ? { phase: 'absorb' } : undefined;
          case 'vp1':
            return value === 1 ? { phase: 'absorb' } : undefined;
          case 'vp': {
            const matchIdx = dirCodes.indexOf(value);
            return matchIdx === -1
              ? undefined
              : { phase: 'scan', targetD: state.targetD, idx: 0, matchIdx };
          }
          case 'scan':
            if (state.idx < state.matchIdx) {
              return value === state.targetD
                ? undefined
                : { phase: 'scan', targetD: state.targetD, idx: state.idx + 1, matchIdx: state.matchIdx };
            }
            return value === state.targetD ? { phase: 'absorb' } : undefined;
          case 'absorb':
            return { phase: 'absorb' };
        }
      },
      accept: state => state.phase === 'absorb',
    }, shape));
  }
  return parentSpecCache.get(key);
};

const regionIdentity = [
  parent.makeReplicate(new Given(parent.cells()[0], 0, 1, 2, 3, 4, 5)),
  ...gridCells.map(cell => new Pair(snakeDepthKey, 'snake-depth', snake.at(cell), depth.at(cell))),
  ...replicateOrthoPair(rootRow, sameIfActiveKey, 'same-rr'),
  ...replicateOrthoPair(rootCol, sameIfActiveKey, 'same-rc'),
  ...replicateOrthoPair(depth, depthStepKey, 'depth-step'),
  ...gridCells.map(cell => {
    const { row, col } = parseCellId(cell);
    return new NFA(makeRootSpec(row, col), 'root', rootRow.at(cell), rootCol.at(cell), depth.at(cell));
  }),
  ...gridCells.map(cell => {
    const dirs = cellDirs(cell);
    return new NFA(
      getParentSpec(dirs.map(d => d.code)),
      'parent',
      depth.at(cell),
      parent.at(cell),
      ...dirs.map(d => depth.at(d.cell)),
    );
  }),
];

// --- Subtree digit-set bitmasks: enforce no repeats in every non-snake region ---
// Each band covers 3 digits (1-3 in VA, 4-6 in VB, 7-9 in VM) as a 0..7 bitmask.
// NFA reads [VD(c), digit(c), mask(c), VP(n0), mask(n0), ...]:
// - Snake cells (VD=0) pin mask=0.
// - Non-snake cells start acc with own digit bit (if in band), OR in every child
//   neighbour (VP(n) === opp) while rejecting any overlapping bit, and match mask(c).
const maskSpecCache = new Map();
const getMaskSpec = (bandMin, oppCodes) => {
  const key = `${bandMin}:${oppCodes.join(',')}`;
  if (!maskSpecCache.has(key)) {
    maskSpecCache.set(key, NFA.encodeSpec({
      startState: { phase: 'vd' },
      transition: (state, value) => {
        switch (state.phase) {
          case 'vd':
            return value === 0 ? { phase: 'sDigit' } : { phase: 'digit' };
          case 'sDigit':
            return { phase: 'sMask' };
          case 'sMask':
            return value === 0 ? { phase: 'absorb' } : undefined;
          case 'absorb':
            return { phase: 'absorb' };
          case 'digit': {
            const myBit = value >= bandMin && value < bandMin + 3
              ? (1 << (value - bandMin))
              : 0;
            return { phase: 'target', myBit };
          }
          case 'target':
            if (value > 7 || (state.myBit & value) !== state.myBit) return undefined;
            return { phase: 'vp', idx: 0, target: value, acc: state.myBit };
          case 'vp':
            return {
              phase: 'cmask',
              idx: state.idx,
              target: state.target,
              acc: state.acc,
              isChild: value === oppCodes[state.idx],
            };
          case 'cmask': {
            if (value > 7) return undefined;
            if (state.isChild && ((state.acc & value) !== 0 || ((state.acc | value) & ~state.target) !== 0)) {
              return undefined;
            }
            const nextAcc = state.isChild ? (state.acc | value) : state.acc;
            if (state.idx + 1 < oppCodes.length) {
              return { phase: 'vp', idx: state.idx + 1, target: state.target, acc: nextAcc };
            }
            return nextAcc === state.target ? { phase: 'done' } : undefined;
          }
        }
      },
      accept: state => state.phase === 'done' || state.phase === 'absorb',
    }, shape));
  }
  return maskSpecCache.get(key);
};

const maskBands = [
  [mask1, 1, 'mask1'],
  [mask2, 4, 'mask2'],
  [mask3, 7, 'mask3'],
];

const regionNoRepeats = [
  ...maskBands.map(([mask]) => mask.makeReplicate(new Given(mask.cells()[0], 0, 1, 2, 3, 4, 5, 6, 7))),
  ...maskBands.flatMap(([mask, bandMin, label]) => gridCells.map(cell => {
    const dirs = cellDirs(cell);
    return new NFA(
      getMaskSpec(bandMin, dirs.map(d => d.opp)),
      label,
      depth.at(cell),
      cell,
      mask.at(cell),
      ...dirs.flatMap(d => [parent.at(d.cell), mask.at(d.cell)]),
    );
  })),
];

// --- Region total corner clues ---
// Because digits do not repeat in a region, the root's (VA, VB, VM) bitmasks
// determine the region's exact sum. Each corner clue disjoins over every cell
// that could be its region's reading-order root (within Manhattan distance 8
// because regions have size <= 9, and excluding snake endpoints).
const bandSum = (mask, base) =>
  ((mask & 1) ? base : 0) + ((mask & 2) ? base + 1 : 0) + ((mask & 4) ? base + 2 : 0);

const makeSumSpec = predicate => NFA.encodeSpec({
  startState: { phase: 'b1' },
  transition: (state, value) => {
    if (value > 7) return undefined;
    switch (state.phase) {
      case 'b1':
        return { phase: 'b2', sum: bandSum(value, 1) };
      case 'b2':
        return { phase: 'b3', sum: state.sum + bandSum(value, 4) };
      case 'b3':
        return predicate(state.sum + bandSum(value, 7)) ? { phase: 'done' } : undefined;
    }
  },
  accept: state => state.phase === 'done',
}, shape);

const regionTotals = regionTotalClues.map(([clueCell, label, predicate]) => {
  const { row: cr, col: cc } = parseCellId(clueCell);
  const sumSpec = makeSumSpec(predicate);
  const candidateRoots = gridCells.filter(rootCell => {
    if (endpointSet.has(rootCell)) return false;
    const { row: rr, col: rc } = parseCellId(rootCell);
    const beforeOrEqual = rr < cr || (rr === cr && rc <= cc);
    return beforeOrEqual && Math.abs(cr - rr) + Math.abs(cc - rc) <= 8;
  });
  return new Or(
    candidateRoots.map(rootCell => {
      const { row: rr, col: rc } = parseCellId(rootCell);
      return new And([
        new Given(rootRow.at(clueCell), rr),
        new Given(rootCol.at(clueCell), rc),
        new NFA(sumSpec, label, mask1.at(rootCell), mask2.at(rootCell), mask3.at(rootCell)),
      ]);
    }),
  );
});

return [
  shape,
  snake.toVar('snake'),
  rootRow.toVar('region root row'),
  rootCol.toVar('region root col'),
  depth.toVar('region BFS depth'),
  parent.toVar('region BFS parent'),
  mask1.toVar('subtree mask 1-3'),
  mask2.toVar('subtree mask 4-6'),
  mask3.toVar('subtree mask 7-9'),
  boardDomain,
  ...givens,
  ...snakeStructure,
  ...snakeWhispers,
  ...givenCounts,
  ...regionIdentity,
  ...regionNoRepeats,
  ...regionTotals,
];
