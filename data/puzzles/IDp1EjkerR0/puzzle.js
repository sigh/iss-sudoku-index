// Title: A Great Puzzle/Sudoku Mix
// Author: Greg Rodgers Powers
// Video: https://www.youtube.com/watch?v=IDp1EjkerR0
// Source: https://cracking-the-cryptic.web.app/sudoku/8LdPpmbNg6

// Standard 9x9 Sudoku. Two 1-cell-wide orthogonally connected snakes occupy
// the grid: an odd-digit snake between the two orange cells (R1C1, R6C6) and
// an even-digit snake between the two blue cells (R4C4, R9C9). Neither snake
// may touch itself or the other snake, even diagonally. The four uncoloured
// outside numbers (C5=5, C6=4, R5=2, R8=4) follow the classic Snake genre
// convention (also the only outside-clue reading surviving the drawn art and
// clue arithmetic): each counts total snake cells (odd + even) in that line.

const OFF = 1;   // VS overlay value: cell is not on either snake
const ODD = 2;   // VS overlay value: cell is on the odd-digit snake
const EVEN = 3;  // VS overlay value: cell is on the even-digit snake

const shape = new Shape('9x9');
const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();
const snake = graph.makeOverlay('VS');
const gridCells = graph.cells();

// Drawn given digits from the 9x9 board.
const givenDigits = [
  ['R1C1', 9], ['R1C6', 8], ['R1C8', 7],
  ['R2C7', 4],
  ['R3C6', 1], ['R3C8', 5],
  ['R4C4', 6],
  ['R5C5', 9],
  ['R6C1', 1], ['R6C3', 2], ['R6C6', 3],
  ['R7C2', 3],
  ['R8C1', 4], ['R8C3', 5],
  ['R9C9', 8],
];

// Drawn solid-shaded 1x1 endpoint cells: orange (#EB7532) for odd, blue (#34BBE6) for even.
const oddEnds = ['R1C1', 'R6C6'];
const evenEnds = ['R4C4', 'R9C9'];
const endSet = new Set([...oddEnds, ...evenEnds]);

// Drawn plain outside numbers beside columns and rows: [cells, total snake count].
const outsideCounts = [
  [graph.column(5), 5],
  [graph.column(6), 4],
  [graph.row(5), 2],
  [graph.row(8), 4],
];

const givens = givenDigits.map(([cell, digit]) => new Given(cell, digit));

const membership = [
  snake.makeReplicate(new Given(snake.cells()[0], OFF, ODD, EVEN)),
  ...snake.at(oddEnds).map(cell => new Given(cell, ODD)),
  ...snake.at(evenEnds).map(cell => new Given(cell, EVEN)),
];

// Pair predicate: OFF accepts any digit; ODD requires an odd digit; EVEN requires an even digit.
const parityKey = Pair.fnToKey(
  (digit, state) => state === OFF || (state === ODD ? digit % 2 === 1 : digit % 2 === 0),
  geometry,
);
const parityBindings = gridCells.map(
  cell => new Pair(parityKey, 'parity', cell, snake.at(cell)),
);

// Degree NFA: reads [self, ...orthogonal neighbours].
// States track { phase: 'start' | 'off' | 'on', kind, count }.
// OFF cells pass unconditionally; ON cells must match `target` same-snake
// orthogonal neighbours (1 at endpoints, 2 at interior cells), which together
// with ConnectedValues closes each snake into an induced simple path.
const makeDegreeMachine = (target) => NFA.encodeSpec({
  startState: { phase: 'start', kind: 0, count: 0 },
  transition: ({ phase, kind, count }, v) => {
    if (v !== OFF && v !== ODD && v !== EVEN) return undefined;
    if (phase === 'start') {
      return v === OFF
        ? { phase: 'off', kind: 0, count: 0 }
        : { phase: 'on', kind: v, count: 0 };
    }
    if (phase === 'off') return { phase: 'off', kind: 0, count: 0 };
    const next = count + (v === kind ? 1 : 0);
    return next > target ? undefined : { phase: 'on', kind, count: next };
  },
  accept: ({ phase, count }) => phase === 'off' || count === target,
}, geometry.numValues);

const endDegreeMachine = makeDegreeMachine(1);
const bodyDegreeMachine = makeDegreeMachine(2);

const degrees = gridCells.map(cell => new NFA(
  endSet.has(cell) ? endDegreeMachine : bodyDegreeMachine,
  endSet.has(cell) ? 'end-deg' : 'body-deg',
  ...snake.at([cell, ...graph.neighbours(cell)]),
));

// 2x2 no-touch NFA: reads [nw, ne, sw, se] of a 2x2 block in VS.
// States accumulate the first 3 values (`phase: 'read'`), then transition to
// `phase: 'done'` on the 4th iff:
//   (1) ODD and EVEN do not both appear (covers all orthogonal and diagonal
//       inter-snake adjacencies across the 9x9 grid), and
//   (2) neither snake occupies a diagonal pair without one of the other two
//       cells of the 2x2 (forbids diagonal self-touch while allowing L-turns).
const noTouch2x2Machine = NFA.encodeSpec({
  startState: { phase: 'read', vals: [] },
  transition: ({ phase, vals }, v) => {
    if (phase === 'done') return { phase: 'done', vals: [] };
    if (v !== OFF && v !== ODD && v !== EVEN) return undefined;
    const next = [...vals, v];
    if (next.length < 4) return { phase: 'read', vals: next };
    const [nw, ne, sw, se] = next;
    if (next.includes(ODD) && next.includes(EVEN)) return undefined;
    for (const s of [ODD, EVEN]) {
      const diag1 = nw === s && se === s && ne !== s && sw !== s;
      const diag2 = ne === s && sw === s && nw !== s && se !== s;
      if (diag1 || diag2) return undefined;
    }
    return { phase: 'done', vals: [] };
  },
  accept: ({ phase }) => phase === 'done',
}, geometry.numValues);

const blockOrigins = gridCells.filter(cell => graph.block(cell, 2, 2));
const noTouches = [
  snake.makeReplicate(
    new NFA(noTouch2x2Machine, 'no-touch', ...snake.at(graph.block('R1C1', 2, 2))),
    snake.at(blockOrigins),
  ),
];

// Outside snake-cell counts: K cells in {ODD, EVEN} <=> (9 - K) cells equal OFF.
const lineCounts = outsideCounts.map(([cells, count]) => new ContainExact(
  Array(cells.length - count).fill(OFF).join('_'),
  ...snake.at(cells),
));

return [
  shape,
  ...givens,
  snake.toVar('snake'),
  ...membership,
  new ConnectedValues('VS', ODD),
  new ConnectedValues('VS', EVEN),
  ...parityBindings,
  ...degrees,
  ...noTouches,
  ...lineCounts,
];
