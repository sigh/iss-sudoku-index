// Title: Palindromic Snake
// Author: Phistomefel
// Video: https://www.youtube.com/watch?v=WmXRnr8PzxQ
// Source: https://cracking-the-cryptic.web.app/sudoku/Tp2JQjQhPN

// Rules (from archived video rules panel):
// - Normal 9x9 sudoku rules apply.
// - The two grey cells (R6C7, R9C8) are the ends of a 1-cell-wide snake path
//   that does not touch itself orthogonally or diagonally.
// - All non-snake cells form a single orthogonally connected area.
// - Outside '0' (R7, R8, C4): the snake cannot turn in that row/column.
// - Outside '+' (C1, C7): the snake must turn at least once in that column.
// - The digits along the snake form a palindrome.
// - Border arrows point to the smaller of the two adjacent cells.
//
// Encoding note:
// Any orthogonally non-self-touching snake of length L on a 9x9 grid has
// 2L + 2 cell-sides facing non-snake cells or the grid boundary. Since the
// 81 - L non-snake cells form a single connected graph (>= 80 - L internal
// edges), at most 2(81 - L) + 2 + 36 sides can meet the snake, giving
// 4L <= 198, so L <= 49. Both endpoints (R6C7, R9C8) have odd row+col parity,
// so L is odd (L <= 49) and distance-from-nearer-end level is in 1..25.
// Level parity matches (row + col) % 2, so one 14-value overlay VL stores
// half-level ceil(level / 2) in 1..13 (odd parity: level = 2h - 1, h in 1..13;
// even parity: level = 2h, h in 1..12) and OFF = 14.

const OFF = 14;
const ON_ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

const shape = new Shape('9x9', OFF);
const graph = cellGraph(shape);
const vl = graph.makeOverlay('VL');

const cellParity = (cell) => {
  const { row, col } = parseCellId(cell);
  return (row + col) % 2;
};

const arePeers = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  if (pa.row === pb.row || pa.col === pb.col) return true;
  return (
    Math.floor((pa.row - 1) / 3) === Math.floor((pb.row - 1) / 3) &&
    Math.floor((pa.col - 1) / 3) === Math.floor((pb.col - 1) / 3)
  );
};

// Drawn givens (12).
const GIVENS = [
  ['R1C1', 5], ['R1C5', 3], ['R1C6', 7],
  ['R2C5', 2],
  ['R3C2', 4], ['R3C3', 8],
  ['R5C4', 5],
  ['R6C1', 4], ['R6C5', 1],
  ['R7C6', 3],
  ['R9C7', 2], ['R9C9', 5],
];

// Drawn border arrows [largerCell, smallerCell] (4).
const ARROWS = [
  ['R2C2', 'R1C2'],
  ['R3C4', 'R2C4'],
  ['R8C3', 'R8C2'],
  ['R7C9', 'R8C9'],
];

// Drawn grey endpoint cells (2).
const ENDPOINTS = ['R6C7', 'R9C8'];
const endpointSet = new Set(ENDPOINTS);

// Drawn outside '0' (no-turn) lines: R7, R8, C4 (in row-major order for Replicate).
const zeroCellSet = new Set([
  ...graph.row(7),
  ...graph.row(8),
  ...graph.column(4),
]);
const ZERO_CELLS = graph.cells().filter((c) => zeroCellSet.has(c));

// Drawn outside '+' (at-least-one-turn) columns: C1, C7.
const PLUS_COLS = [1, 7];

// For each non-endpoint cell, reads [vl(cell), ...vl(orthogonal neighbours)].
// If cell is OFF, accepts any neighbours. If cell is ON, enforces exactly 2
// ON neighbours whose levels are {level - 1, level + 1} (normal step) or
// {level - 1, level - 1} (unique midpoint peak). Requiring at least one
// level - 1 neighbour eliminates disconnected cycles and valleys.
const makeLevelSpec = (parity) => NFA.encodeSpec({
  startState: { stage: 'self' },
  transition: (state, value) => {
    if (state.stage === 'self') {
      if (value === OFF) return { stage: 'off' };
      if (parity === 1) {
        if (value < 2 || value > 13) return undefined;
        return { stage: 'nbr', low: value - 1, high: value, nLow: 0, nHigh: 0 };
      }
      if (value < 1 || value > 12) return undefined;
      return { stage: 'nbr', low: value, high: value + 1, nLow: 0, nHigh: 0 };
    }
    if (state.stage === 'off') return state;
    if (value === OFF) return state;
    if (value === state.low) {
      if (state.nLow + state.nHigh >= 2) return undefined;
      return {
        stage: 'nbr',
        low: state.low,
        high: state.high,
        nLow: state.nLow + 1,
        nHigh: state.nHigh,
      };
    }
    if (value === state.high) {
      if (state.nHigh >= 1 || state.nLow + state.nHigh >= 2) return undefined;
      return {
        stage: 'nbr',
        low: state.low,
        high: state.high,
        nLow: state.nLow,
        nHigh: 1,
      };
    }
    return undefined;
  },
  accept: (state) => (
    state.stage === 'off' ||
    (state.stage === 'nbr' && (
      (state.nLow === 1 && state.nHigh === 1) ||
      (state.nLow === 2 && state.nHigh === 0)
    ))
  ),
}, shape);

const oddLevelSpec = makeLevelSpec(1);
const evenLevelSpec = makeLevelSpec(0);

// 2x2 block [NW, NE, SW, SE] on VL: forbids checkerboard diagonal touch
// (0b1001, 0b0110) and all-4 ON (0b1111).
const noDiagTouchSpec = NFA.encodeSpec({
  startState: { len: 0, mask: 0 },
  transition: ({ len, mask }, value) => {
    if (len >= 4) return undefined;
    return { len: len + 1, mask: (mask << 1) | (value === OFF ? 0 : 1) };
  },
  accept: ({ len, mask }) => (
    len === 4 && mask !== 0b1001 && mask !== 0b0110 && mask !== 0b1111
  ),
}, shape);

// 3-cell corner triple [cell, vertNbr, horizNbr] on VL: forbids all 3 ON
// (i.e. forbids a turn at cell).
const notAllThreeOnSpec = NFA.encodeSpec({
  startState: { len: 0, allOn: true },
  transition: ({ len, allOn }, value) => {
    if (len >= 3) return undefined;
    return { len: len + 1, allOn: allOn && value !== OFF };
  },
  accept: ({ len, allOn }) => len === 3 && !allOn,
}, shape);

// Palindrome pair on same-parity non-peer cells [vl(u), vl(v), u, v]:
// if vl(u) === vl(v) !== OFF, then digits u and v must match.
const palindromePairSpec = NFA.encodeSpec({
  startState: { stage: 'u_lvl' },
  transition: (state, value) => {
    if (state.stage === 'any') return state;
    if (state.stage === 'u_lvl') {
      if (value === OFF) return { stage: 'any' };
      return { stage: 'v_lvl', h: value };
    }
    if (state.stage === 'v_lvl') {
      return value === state.h ? { stage: 'u_dig' } : { stage: 'any' };
    }
    if (state.stage === 'u_dig') {
      if (value > 9) return undefined;
      return { stage: 'v_dig', d: value };
    }
    return value === state.d ? { stage: 'any' } : undefined;
  },
  accept: ({ stage }) => stage === 'any',
}, shape);

// Same-parity Sudoku peers hold distinct digits, so they cannot share an ON level.
const diffOnLevelKey = Pair.fnToKey((a, b) => a === OFF || a !== b, shape);

const nonEndpointOdd = graph.cells().filter(
  (c) => !endpointSet.has(c) && cellParity(c) === 1
);
const nonEndpointEven = graph.cells().filter(
  (c) => !endpointSet.has(c) && cellParity(c) === 0
);

// Endpoint constraints: level 1 (h = 1), exactly one neighbour at level 2 (h = 1).
const endpointConstraints = ENDPOINTS.flatMap((c) => {
  const nbrs = vl.at(graph.neighbours(c));
  const pattern = ['1', ...Array(nbrs.length - 1).fill(String(OFF))].join('_');
  return [
    new Given(vl.at(c), 1),
    new ContainExact(pattern, ...nbrs),
  ];
});

// Degree-2 + level-progression NFAs on all 79 non-endpoint cells.
// Also enforces parity-specific VL domains (odd: 2..13/OFF; even: 1..12/OFF).
const levelConstraints = [
  ...nonEndpointOdd.map((c) => new NFA(
    oddLevelSpec, 'snake odd level', vl.at(c), ...vl.at(graph.neighbours(c))
  )),
  ...nonEndpointEven.map((c) => new NFA(
    evenLevelSpec, 'snake even level', vl.at(c), ...vl.at(graph.neighbours(c))
  )),
];

// 2x2 no-diagonal-touch across all 64 2x2 blocks.
const blockTopLefts = graph.cells().filter((c) => {
  const { row, col } = parseCellId(c);
  return row < 9 && col < 9;
});
const noDiagTouch = new Replicate(
  [new NFA(noDiagTouchSpec, 'no diagonal touch', ...vl.at(graph.block('R1C1', 2, 2)))],
  Replicate.encodeTargetCells(vl.at(blockTopLefts), vl.at('R1C1'), vl),
  vl.at('R1C1'),
);

// Outside '0' (no turn) on R7, R8, C4, grouped by corner orientation for Replicate.
const TURN_DIRS = [[-1, 1], [-1, -1], [1, 1], [1, -1]];
const noTurnConstraints = TURN_DIRS.flatMap(([dr, dc]) => {
  const targets = ZERO_CELLS.filter(
    (c) => graph.step(c, dr, 0) !== null && graph.step(c, 0, dc) !== null
  );
  if (targets.length === 0) return [];
  const origin = targets[0];
  const vNbr = graph.step(origin, dr, 0);
  const hNbr = graph.step(origin, 0, dc);
  return [new Replicate(
    [new NFA(notAllThreeOnSpec, 'no turn', vl.at(origin), vl.at(vNbr), vl.at(hNbr))],
    Replicate.encodeTargetCells(vl.at(targets), vl.at(origin), vl),
    vl.at(origin),
  )];
});

// Outside '+' (at least one turn) on C1 and C7.
const plusTurnConstraints = PLUS_COLS.map((col) => {
  const branches = graph.column(col)
    .filter((c) => !endpointSet.has(c))
    .flatMap((c) => TURN_DIRS.flatMap(([dr, dc]) => {
      const vNbr = graph.step(c, dr, 0);
      const hNbr = graph.step(c, 0, dc);
      if (vNbr === null || hNbr === null) return [];
      return [new And([
        new Given(vl.at(c), ...ON_ALL),
        new Given(vl.at(vNbr), ...ON_ALL),
        new Given(vl.at(hNbr), ...ON_ALL),
      ])];
    }));
  return new Or(branches);
});

// Palindrome constraints across every unordered same-parity cell pair.
// Iterated in row-major order so each offset group's first cell is its Replicate origin.
const nonEndpoints = graph.cells().filter((c) => !endpointSet.has(c));
const sameParityPairs = nonEndpoints.flatMap((u, i) => nonEndpoints
  .slice(i + 1)
  .filter((v) => cellParity(u) === cellParity(v))
  .map((v) => [u, v])
);

const peerPairGroups = new Map();
for (const [u, v] of sameParityPairs) {
  if (!arePeers(u, v)) continue;
  const pu = parseCellId(u);
  const pv = parseCellId(v);
  const key = `${pv.row - pu.row},${pv.col - pu.col}`;
  if (!peerPairGroups.has(key)) peerPairGroups.set(key, []);
  peerPairGroups.get(key).push([u, v]);
}

const palindromePeerConstraints = [...peerPairGroups.values()].flatMap((pairs) => {
  const [u0, v0] = pairs[0];
  const tpl = new Pair(diffOnLevelKey, 'palindrome peer', vl.at(u0), vl.at(v0));
  if (pairs.length < 2) return [tpl];
  return [new Replicate(
    [tpl],
    Replicate.encodeTargetCells(pairs.map(([u]) => vl.at(u)), vl.at(u0), vl),
    vl.at(u0),
  )];
});

const palindromeNonPeerConstraints = sameParityPairs
  .filter(([u, v]) => !arePeers(u, v))
  .map(([u, v]) => new NFA(palindromePairSpec, 'palindrome pair', vl.at(u), vl.at(v), u, v));

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  ...GIVENS.map(([cell, val]) => new Given(cell, val)),
  ...ARROWS.map(([big, small]) => new GreaterThan(big, small)),
  vl.toVar('snake half-level'),
  new ConnectedValues('VL', OFF),
  ...endpointConstraints,
  ...levelConstraints,
  noDiagTouch,
  ...noTurnConstraints,
  ...plusTurnConstraints,
  new SameValues(2, ...ENDPOINTS),
  ...palindromePeerConstraints,
  ...palindromeNonPeerConstraints,
];
