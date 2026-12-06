// Title: Castle Woku
// Author: Wessel Strijkstra
// Video: https://www.youtube.com/watch?v=JfvXbG4wSxg
// Source: https://app.crackingthecryptic.com/sudoku/b6tTH63QF9

// Normal 9x9 sudoku plus a single non-intersecting orthogonal loop through cell
// centres. Coloured squares (green, black, grey) may not lie on the loop; green
// squares lie inside the loop, black outside, grey either side. Each coloured
// square's digit counts how many cell borders the loop cuts along one cardinal
// ray from that square (direction fixed where an arrow is drawn, otherwise any
// of N/S/E/W). Outside clues sum the digits on the closest horizontal (for row
// clues) or vertical (for column clues) loop segment in that lane, including
// both turning endpoints.

const OFF = 1;
const ON = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Expanded 17x17 binary layer: odd-odd nodes are board cells, odd-even and
// even-odd nodes are horizontal/vertical cell borders, even-even nodes are
// corners (pinned OFF). Connected ON nodes with cell degree 0 or 2 form one
// simple closed orthogonal loop that may touch itself along unused borders.
const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};

// Coloured square underlays: green (inside), black (outside), grey (either).
const greenCells = ['R3C3', 'R8C2'];
const blackCells = ['R4C6', 'R5C2', 'R6C4'];
const greyCells = ['R2C5', 'R2C8', 'R5C8', 'R7C7', 'R8C5'];
const colouredCells = [...greenCells, ...blackCells, ...greyCells];

// Drawn clue arrows inside coloured squares.
const givenArrows = {
  R8C2: 'E',
  R5C2: 'N',
};

// Outside text clues: [side, index (1-9), target sum].
const outsideClues = [
  ['top', 1, 11],
  ['top', 3, 6],
  ['top', 6, 18],
  ['top', 7, 8],
  ['bottom', 3, 6],
  ['bottom', 4, 18],
  ['bottom', 7, 9],
  ['left', 5, 12],
  ['left', 6, 12],
  ['right', 3, 17],
  ['right', 5, 11],
  ['right', 6, 20],
  ['right', 8, 10],
  ['right', 9, 13],
];

// Degree NFA over [cellNode, ...incidentEdgeNodes]:
// state { on: null|boolean, used: 0..2 } checks ON uses 2 edges, OFF uses 0.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (value !== OFF && value !== ON) return undefined;
    if (on === null) return { on: value === ON, used };
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { on, used: nextUsed } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, geometry);

const degrees = graph.cells().map(cell => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));
});

const evenCoords = [2, 4, 6, 8, 10, 12, 14, 16];
const cornerNodes = evenCoords.flatMap(r => evenCoords.map(c => node(r, c)));
const blockedNodes = [...cornerNodes, ...colouredCells.map(cellNode)];

// Inside/outside ray-casting: for an OFF cell (r, c), a ray west just above row
// r's centre line meets the loop exactly at the vertical edges between row r-1
// and row r in columns 1..c-1. State is crossing parity (0 = outside, 1 = inside).
const paritySpec = (wantOdd) => NFA.encodeSpec({
  startState: 0,
  transition: (parity, value) => {
    if (value === OFF) return parity;
    if (value === ON) return 1 - parity;
    return undefined;
  },
  accept: (parity) => parity === (wantOdd ? 1 : 0),
}, geometry);

const insideSpec = paritySpec(true);
const outsideSpec = paritySpec(false);

const westCrossings = (cell) => {
  const { row, col } = parseCellId(cell);
  return Array.from({ length: col - 1 }, (_, i) => node(2 * (row - 1), 2 * (i + 1) - 1));
};

const enclosureConstraints = [
  ...greenCells.map(cell => new NFA(insideSpec, 'inside-loop', ...westCrossings(cell))),
  ...blackCells.map(cell => new NFA(outsideSpec, 'outside-loop', ...westCrossings(cell))),
];

// Coloured-square border-cut count along a cardinal ray. Edges encode OFF=1,
// ON=2, so sum(edges) - digit = edges.length iff count(ON) === digit.
// Rays with 0 borders cannot match any sudoku digit 1-9 and are omitted.
const rayEdges = (cell, dir) => {
  const { row, col } = parseCellId(cell);
  if (dir === 'N') {
    return Array.from({ length: Math.max(0, row - 2) }, (_, i) => node(2 * (i + 1), 2 * col - 1));
  }
  if (dir === 'S') {
    return Array.from({ length: Math.max(0, 8 - row) }, (_, i) => node(2 * (row + 1 + i), 2 * col - 1));
  }
  if (dir === 'W') {
    return Array.from({ length: Math.max(0, col - 2) }, (_, i) => node(2 * row - 1, 2 * (i + 1)));
  }
  return Array.from({ length: Math.max(0, 8 - col) }, (_, i) => node(2 * row - 1, 2 * (col + 1 + i)));
};

const rayCountConstraint = (cell, dir) => {
  const edges = rayEdges(cell, dir);
  return edges.length > 0 ? new Sum(edges.length, [cell, -1], ...edges) : null;
};

const castleClues = colouredCells.map(cell => {
  if (givenArrows[cell]) {
    return rayCountConstraint(cell, givenArrows[cell]);
  }
  const branches = ['N', 'S', 'E', 'W']
    .map(dir => rayCountConstraint(cell, dir))
    .filter(Boolean);
  return new Or(branches);
});

// Closest loop-segment sum NFA over alternating [cell_1, edge_1, ..., edge_8, cell_9]:
// - seek: before the first ON edge; next symbol is a cell digit
// - seek_e(prev): holding cell digit prev while checking the following edge
// - in_c(sum): inside the closest segment; next symbol is a cell digit to add
// - in_e(sum): inside the closest segment after adding a cell; next symbol is
//   the following edge (ON continues, OFF closes and verifies sum === target)
// - done: closest segment matched target; ignore the rest of the lane
const segmentSumSpec = (target) => NFA.encodeSpec({
  startState: { phase: 'seek' },
  transition: (state, value) => {
    switch (state.phase) {
      case 'seek':
        return { phase: 'seek_e', prev: value };
      case 'seek_e':
        if (value === OFF) return { phase: 'seek' };
        if (value === ON) {
          return state.prev < target ? { phase: 'in_c', sum: state.prev } : undefined;
        }
        return undefined;
      case 'in_c': {
        const sum = state.sum + value;
        return sum <= target ? { phase: 'in_e', sum } : undefined;
      }
      case 'in_e':
        if (value === ON) return state.sum < target ? { phase: 'in_c', sum: state.sum } : undefined;
        if (value === OFF) return state.sum === target ? { phase: 'done' } : undefined;
        return undefined;
      case 'done':
        return state;
    }
  },
  accept: (state) => state.phase === 'done' || (state.phase === 'in_e' && state.sum === target),
}, geometry);

const laneSequence = (side, index) => {
  const cells = [];
  const edges = [];
  for (let i = 1; i <= 9; i++) {
    if (side === 'top') {
      cells.push(makeCellId(i, index));
      if (i < 9) edges.push(node(2 * i, 2 * index - 1));
    } else if (side === 'bottom') {
      cells.push(makeCellId(10 - i, index));
      if (i < 9) edges.push(node(2 * (9 - i), 2 * index - 1));
    } else if (side === 'left') {
      cells.push(makeCellId(index, i));
      if (i < 9) edges.push(node(2 * index - 1, 2 * i));
    } else {
      cells.push(makeCellId(index, 10 - i));
      if (i < 9) edges.push(node(2 * index - 1, 2 * (9 - i)));
    }
  }
  return cells.flatMap((c, i) => (i < edges.length ? [c, edges[i]] : [c]));
};

const specByTarget = new Map();
const outsideConstraints = outsideClues.map(([side, index, target]) => {
  if (!specByTarget.has(target)) specByTarget.set(target, segmentSumSpec(target));
  return new NFA(specByTarget.get(target), `seg-${target}`, ...laneSequence(side, index));
});

return [
  new Shape('9x9'),
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  layer.makeReplicate(new Given(node(1, 1), OFF), blockedNodes),
  ...degrees,
  new ConnectedValues('VL', ON),
  ...enclosureConstraints,
  ...castleClues,
  ...outsideConstraints,
];
