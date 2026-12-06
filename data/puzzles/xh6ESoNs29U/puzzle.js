// Title: Round The Houses
// Author: Tallcat
// Video: https://www.youtube.com/watch?v=xh6ESoNs29U
// Source: https://app.crackingthecryptic.com/sudoku/4qJrNJh6tP

// Rules: Normal 9x9 sudoku. Connect some cells in the grid to form a single
// orthogonally connected loop passing through every cage in the grid exactly
// once. Each cage total is the sum of the digits on the loop in that cage, at
// least one cell in each cage is not visited by the loop, and digits may not
// repeat in cages.

const OFF = 1, ON = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Expanded 17x17 loop overlay: (2r-1, 2c-1) is grid cell (r, c), nodes between
// orthogonal cells are the grid edges they share, and (2r, 2c) nodes are corners
// pinned OFF. The loop may touch itself at non-consecutive cells, so cell
// connectivity alone is insufficient; connectivity on this subdivision graph
// enforces a single simple loop over used edges.
const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNode = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return node(pa.row + pb.row - 1, pa.col + pb.col - 1);
};

// Reads [cellNode, ...incidentEdges]: an ON cell uses exactly 2 edges and an
// OFF cell uses 0 edges.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (value !== OFF && value !== ON) return undefined;
    if (on === null) return { on: value === ON, used };
    const next = used + (value === ON ? 1 : 0);
    return next <= (on ? 2 : 0) ? { on, used: next } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, geometry);
const degrees = graph.cells().map(cell => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));
});

const cornerNodes = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (_, c) => node(2 * r + 2, 2 * c + 2))
).flat();
const corners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerNodes);

// Sixteen killer cages from the drawn puzzle grid: [loopSumTotal, cells].
const cages = [
  [4,  ['R1C2', 'R2C1', 'R2C2']],
  [15, ['R1C3', 'R1C4', 'R1C5']],
  [19, ['R1C6', 'R2C5', 'R2C6', 'R3C5']],
  [10, ['R2C3', 'R2C4', 'R3C2', 'R3C3', 'R4C2']],
  [18, ['R4C1', 'R5C1', 'R5C2', 'R5C3']],
  [23, ['R6C3', 'R6C4', 'R7C4', 'R7C5', 'R8C5']],
  [4,  ['R7C1', 'R7C2', 'R7C3', 'R8C2']],
  [13, ['R9C1', 'R9C2', 'R9C3']],
  [22, ['R7C6', 'R8C6', 'R8C7', 'R9C7']],
  [12, ['R8C8', 'R8C9', 'R9C8']],
  [14, ['R6C7', 'R6C8', 'R7C7', 'R7C8']],
  [11, ['R5C6', 'R6C5', 'R6C6']],
  [13, ['R3C6', 'R4C5', 'R4C6', 'R5C5']],
  [11, ['R1C8', 'R1C9', 'R2C8']],
  [8,  ['R2C9', 'R3C8', 'R3C9']],
  [12, ['R4C8', 'R5C8', 'R5C9']],
];

const cageDistinct = cages.map(([, cells]) => new AllDifferent(...cells));

const cageUnvisited = cages.map(([, cells]) =>
  new ContainAtLeast(`${OFF}`, ...cells.map(cellNode))
);

// For a single connected simple loop visiting disjoint cages, passing through
// a cage exactly once is equivalent to using exactly 2 edges crossing that
// cage's boundary.
const cutEdges = (cells) => {
  const inCage = new Set(cells);
  return cells.flatMap(cell =>
    graph.neighbours(cell)
      .filter(nbr => !inCage.has(nbr))
      .map(nbr => edgeNode(cell, nbr))
  );
};
const cageSingleVisit = cages.map(([, cells]) =>
  new ContainExact(`${ON}_${ON}`, ...cutEdges(cells))
);

// Reads interleaved [cellNode, gridCell, ...]: adds the grid digit when
// cellNode is ON, ignores it when OFF, and accepts when the sum equals total.
const cageSumSpecs = new Map();
const cageSumSpec = (total) => {
  if (!cageSumSpecs.has(total)) {
    cageSumSpecs.set(total, NFA.encodeSpec({
      startState: { phase: 'flag', sum: 0 },
      transition: ({ phase, sum }, value) => {
        if (phase === 'flag') {
          if (value === OFF) return { phase: 'off', sum };
          if (value === ON) return { phase: 'on', sum };
          return undefined;
        }
        if (phase === 'off') return { phase: 'flag', sum };
        const next = sum + value;
        return next <= total ? { phase: 'flag', sum: next } : undefined;
      },
      accept: ({ phase, sum }) => phase === 'flag' && sum === total,
    }, geometry));
  }
  return cageSumSpecs.get(total);
};
const cageSums = cages.map(([total, cells]) =>
  new NFA(cageSumSpec(total), 'cage-sum', ...cells.flatMap(c => [cellNode(c), c]))
);

return [
  new Shape('9x9'),
  // Drawn given digit.
  new Given('R4C7', 3),
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  ...degrees,
  corners,
  new ConnectedValues('VL', ON),
  ...cageDistinct,
  ...cageUnvisited,
  ...cageSingleVisit,
  ...cageSums,
];
