// Title: Renban Arrow Fillomino
// Author: Oddlyeven
// Video: https://www.youtube.com/watch?v=svDwNW6YuMo
// Source: https://sudokupad.app/n2r0e0040k

// Renban Arrow Fillomino, 10x10. No Sudoku layer, so the grid is Raw: rows,
// columns and boxes carry no rule and values repeat freely.
//
// Rules encoded:
//  * Fillomino: divide the grid into orthogonally connected polyominoes so
//    no two polyominoes of the same size share an edge; every cell holds its
//    polyomino's size (ones digit on the board when greater than 9).
//  * Renban Arrows: each arrow's cell value N >= 2 gives the length of a
//    straight ray of N cells starting in that cell in the arrow's direction;
//    the true polyomino sizes along that ray form N consecutive distinct
//    numbers in some order. Overlapping lines and both arrows in R1C4 are
//    enforced independently.
//
// Nothing is omitted. Region sizes can run to the board's own cap of 100, so
// each cell's number is split into a tens digit on overlay VT (0-10) and its
// units digit on the board (0-9).

const SIDE = 10;
const MAX_AREA = SIDE * SIDE;
const MAX_TENS = Math.floor(MAX_AREA / 10);  // 10: tens digit of 100

const shape = new Shape('10x10', '0-15', 'Raw');
const graph = cellGraph(shape);
const cells = graph.cells();

// Five overlays identify regions and split numbers:
//   tens    - tens digit of the cell's number (board holds units);
//   rootRow
//   rootCol - first cell in reading order of the cell's polyomino;
//   d11, d13 - BFS distance from root mod 11 and mod 13 (lcm 143 > 100).
const tens = graph.makeOverlay('VT');
const rootRow = graph.makeOverlay('VR');
const rootCol = graph.makeOverlay('VC');
const d11 = graph.makeOverlay('VA');
const d13 = graph.makeOverlay('VB');
const MOD_A = 11;
const MOD_B = 13;

const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const restrict = (overlay, values) =>
  overlay.makeReplicate(new Given(overlay.cells()[0], ...values));
const domains = [
  graph.makeReplicate(new Given(cells[0], ...range(0, 9))),
  restrict(tens, range(0, MAX_TENS)),
  restrict(rootRow, range(1, SIDE)),
  restrict(rootCol, range(1, SIDE)),
  restrict(d11, range(0, MOD_A - 1)),
  restrict(d13, range(0, MOD_B - 1)),
];

const positive = Pair.fnToKey((t, u) => t > 0 || u > 0, shape);
const positives = cells.map(
  cell => new Pair(positive, 'number is positive', tens.at(cell), cell));

// Reads [rootRow, rootCol, d11, d13] of one cell: named root is at or before
// the cell in reading order, and both distance residues are 0 iff self-rooted.
const rootSpecs = new Map();
const rootSpec = (row, col) => {
  const key = row + '_' + col;
  if (!rootSpecs.has(key)) {
    rootSpecs.set(key, NFA.encodeSpec({
      startState: { phase: 0 },
      transition: (state, value) => {
        if (state.phase === 0) {
          return value <= row ? { phase: 1, rowEq: value === row } : undefined;
        }
        if (state.phase === 1) {
          if (state.rowEq && value > col) return undefined;
          return { phase: 2, self: state.rowEq && value === col };
        }
        if (state.phase === 2) {
          return { phase: 3, self: state.self, zero: value === 0 };
        }
        if (state.phase === 3) {
          const zero = state.zero && value === 0;
          return zero === state.self ? { phase: 4 } : undefined;
        }
        return undefined;
      },
      accept: state => state.phase === 4,
    }, shape));
  }
  return rootSpecs.get(key);
};

const roots = cells.map(cell => {
  const { row, col } = parseCellId(cell);
  return new NFA(rootSpec(row, col), 'root is first in reading order',
    rootRow.at(cell), rootCol.at(cell), d11.at(cell), d13.at(cell));
});

// Non-root cells have an orthogonal same-root neighbour one step nearer in
// both residues. Because lcm(11, 13) = 143 > 100, a descending walk cannot
// revisit a cell and ends at the named root, establishing connectivity.
const stepA = Pair.fnToKey((mine, other) => other === (mine + MOD_A - 1) % MOD_A, shape);
const stepB = Pair.fnToKey((mine, other) => other === (mine + MOD_B - 1) % MOD_B, shape);
const descents = cells.map(cell => new Or([
  new And([new Given(d11.at(cell), 0), new Given(d13.at(cell), 0)]),
  ...graph.neighbours(cell).map(other => new And([
    new SameValues(2, rootRow.at(cell), rootRow.at(other)),
    new SameValues(2, rootCol.at(cell), rootCol.at(other)),
    new Pair(stepA, 'one step nearer the root', d11.at(cell), d11.at(other)),
    new Pair(stepB, 'one step nearer the root', d13.at(cell), d13.at(other)),
  ])),
]));

// Reads [d11(cell), d13(cell), tens(cell), units(cell), then rootRow/rootCol
// of this cell and every later cell in reading order]. A root is named by
// exactly its number's worth of cells (bounded by remaining cells maxArea);
// a non-root is named by none.
const sizeSpecs = new Map();
const sizeSpec = (row, col, maxArea) => {
  const key = row + '_' + col;
  if (!sizeSpecs.has(key)) {
    sizeSpecs.set(key, NFA.encodeSpec({
      startState: { phase: 'd11' },
      transition: (state, value) => {
        if (state.phase === 'd11') return { phase: 'd13', zero: value === 0 };
        if (state.phase === 'd13') {
          return state.zero && value === 0
            ? { phase: 'tens' } : { phase: 'skip', left: 2 };
        }
        if (state.phase === 'skip') {
          return state.left > 1 ? { phase: 'skip', left: 1 } : { phase: 'row', rem: 0 };
        }
        if (state.phase === 'tens') {
          return 10 * value <= maxArea ? { phase: 'units', rem: 10 * value } : undefined;
        }
        if (state.phase === 'units') {
          const rem = state.rem + value;
          return rem <= maxArea ? { phase: 'row', rem } : undefined;
        }
        if (state.phase === 'row') {
          return { phase: 'col', rem: state.rem, rowEq: value === row };
        }
        if (state.rowEq && value === col) {
          return state.rem > 0 ? { phase: 'row', rem: state.rem - 1 } : undefined;
        }
        return { phase: 'row', rem: state.rem };
      },
      accept: state => state.phase === 'row' && state.rem === 0,
    }, shape));
  }
  return sizeSpecs.get(key);
};

const sizes = cells.map((cell, i) => {
  const { row, col } = parseCellId(cell);
  const later = cells.slice(i);
  return new NFA(sizeSpec(row, col, later.length), 'region size equals its number',
    d11.at(cell), d13.at(cell), tens.at(cell), cell,
    ...later.flatMap(other => [rootRow.at(other), rootCol.at(other)]));
});

const readSameRegion = (state, value) => {
  if (state.phase === 0) return { phase: 1, mine: value };
  if (state.phase === 1) return { phase: 2, same: value === state.mine };
  if (state.phase === 2) return { phase: 3, same: state.same, mine: value };
  return { phase: 4, same: state.same && value === state.mine };
};

// Reads [tens(a), tens(b), units(a), units(b), rootRow(a), rootRow(b),
// rootCol(a), rootCol(b)]: equal numbers iff same region.
const numberEdgeSpec = NFA.encodeSpec({
  startState: { phase: 0 },
  transition: (state, value) => {
    if (state.phase === 0) return { phase: 1, mine: value };
    if (state.phase === 1) return { phase: 2, same: value === state.mine };
    if (state.phase === 2) return { phase: 3, same: state.same, mine: value };
    if (state.phase === 3) {
      return { phase: 4, sameNumber: state.same && value === state.mine };
    }
    if (state.phase === 4) return { phase: 5, sameNumber: state.sameNumber, mine: value };
    if (state.phase === 5) {
      return { phase: 6, sameNumber: state.sameNumber, same: value === state.mine };
    }
    if (state.phase === 6) {
      return { phase: 7, sameNumber: state.sameNumber, same: state.same, mine: value };
    }
    if (state.phase === 7) {
      const sameRegion = state.same && value === state.mine;
      return sameRegion === state.sameNumber ? { phase: 8 } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 8,
}, shape);

// Reads [rootRow(a), rootRow(b), rootCol(a), rootCol(b), d11(a), d11(b),
// d13(a), d13(b)]: same-region neighbours differ by -1, 0 or +1 in both
// residues, fixing the pair to the unique BFS distance.
const distanceEdgeSpec = NFA.encodeSpec({
  startState: { phase: 0 },
  transition: (state, value) => {
    if (state.phase < 4) return readSameRegion(state, value);
    if (!state.same) {
      return state.phase < 8 ? { phase: state.phase + 1, same: false } : undefined;
    }
    if (state.phase === 4) return { phase: 5, same: true, mine: value };
    if (state.phase === 5) {
      const delta = (value - state.mine + MOD_A) % MOD_A;
      if (delta !== 0 && delta !== 1 && delta !== MOD_A - 1) return undefined;
      return { phase: 6, same: true, delta: delta === MOD_A - 1 ? -1 : delta };
    }
    if (state.phase === 6) return { phase: 7, same: true, delta: state.delta, mine: value };
    if (state.phase === 7) {
      const delta = (value - state.mine + MOD_B) % MOD_B;
      const expected = (state.delta + MOD_B) % MOD_B;
      return delta === expected ? { phase: 8 } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 8,
}, shape);

const edges = cells.flatMap(cell => [[1, 0], [0, 1]].flatMap(([dRow, dCol]) => {
  const other = graph.step(cell, dRow, dCol);
  return other ? [[cell, other]] : [];
}));

const edgeRules = edges.flatMap(([a, b]) => [
  new NFA(numberEdgeSpec, 'equal numbers exactly within a region',
    tens.at(a), tens.at(b), a, b,
    rootRow.at(a), rootRow.at(b), rootCol.at(a), rootCol.at(b)),
  new NFA(distanceEdgeSpec, 'distance changes by at most one',
    rootRow.at(a), rootRow.at(b), rootCol.at(a), rootCol.at(b),
    d11.at(a), d11.at(b), d13.at(a), d13.at(b)),
]);

// For a ray of fixed length len (2 <= len <= 10) whose start cell holds len,
// any len consecutive positive integers containing len lie in [1, 2*len-1] and
// have span len-1 <= 9. Because the span is under 10, distinctness of the true
// numbers reduces to AllDifferent on their units digits; this NFA reads
// [tens, units] of the remaining len-1 cells and tracks (min, max) to enforce
// span == len-1.
const renbanSpecs = new Map();
const renbanSpec = len => {
  if (!renbanSpecs.has(len)) {
    const span = len - 1;
    const maxVal = 2 * len - 1;
    renbanSpecs.set(len, NFA.encodeSpec({
      startState: { phase: 't', min: len, max: len },
      transition: (state, value) => {
        if (state.phase === 't') {
          const lo = Math.max(1, state.max - span);
          const hi = Math.min(maxVal, state.min + span);
          if (value * 10 + 9 < lo || value * 10 > hi) return undefined;
          return { phase: 'u', min: state.min, max: state.max, tens: value };
        }
        if (state.phase === 'u') {
          if (value > 9) return undefined;
          const num = 10 * state.tens + value;
          if (num < 1 || num > maxVal) return undefined;
          const min = Math.min(state.min, num);
          const max = Math.max(state.max, num);
          if (max - min > span) return undefined;
          return { phase: 't', min, max };
        }
        return undefined;
      },
      accept: state => state.phase === 't' && state.max - state.min === span,
    }, shape));
  }
  return renbanSpecs.get(len);
};

// Transcribed from the 23 pink arrow strokes: [row, col, dRow, dCol] (1-indexed).
const ARROWS = [
  [1, 1, 0, 1],
  [3, 2, 0, 1],
  [3, 5, 0, 1],
  [3, 4, 1, 1],
  [5, 3, 1, 1],
  [1, 5, 1, 1],
  [7, 6, 1, 1],
  [2, 8, 1, 0],
  [1, 4, 1, -1],
  [3, 3, 1, -1],
  [2, 10, 1, -1],
  [5, 9, 1, -1],
  [7, 9, 1, -1],
  [1, 4, 0, -1],
  [4, 5, 0, -1],
  [4, 9, 0, -1],
  [7, 5, -1, -1],
  [3, 1, -1, 0],
  [10, 2, -1, 0],
  [6, 1, -1, 1],
  [8, 1, -1, 1],
  [7, 3, -1, 1],
  [9, 2, -1, 1],
];

const arrowRay = (row, col, dRow, dCol) => {
  const ray = [];
  for (let r = row, c = col; r >= 1 && r <= SIDE && c >= 1 && c <= SIDE; r += dRow, c += dCol) {
    ray.push(makeCellId(r, c));
  }
  return ray;
};

const renbanArrows = ARROWS.map(([row, col, dRow, dCol]) => {
  const ray = arrowRay(row, col, dRow, dCol);
  const start = ray[0];
  return new Or(range(2, ray.length).map(len => {
    const seg = ray.slice(0, len);
    const tail = seg.slice(1);
    if (len === 2) {
      return new And([
        new Given(tens.at(start), 0),
        new Given(start, 2),
        new Given(tens.at(tail[0]), 0),
        new Given(tail[0], 1, 3),
      ]);
    }
    return new And([
      new Given(tens.at(start), Math.floor(len / 10)),
      new Given(start, len % 10),
      new AllDifferent(...seg),
      new NFA(renbanSpec(len), 'consecutive numbers along arrow',
        ...tail.flatMap(cell => [tens.at(cell), cell])),
    ]);
  }));
});

return [
  shape,
  tens.toVar('tens digit of the number'),
  rootRow.toVar('root row'),
  rootCol.toVar('root column'),
  d11.toVar('distance to root mod 11'),
  d13.toVar('distance to root mod 13'),
  ...domains,
  ...positives,
  ...roots,
  ...descents,
  ...sizes,
  ...edgeRules,
  ...renbanArrows,
];
