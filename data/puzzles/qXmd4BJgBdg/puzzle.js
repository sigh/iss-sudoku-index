// Title: LC Sudoku
// Author: Sed Holaysan
// Video: https://www.youtube.com/watch?v=qXmd4BJgBdg
// Source: https://cracking-the-cryptic.web.app/sudoku/hMQ6gdBggN

// Rules (from the video rules panel):
// - Classic 9x9 sudoku (digits 1-9 in every row, column, and 3x3 box).
// - If two adjacent 1-digit or 2-digit numbers read left-to-right (in a row) or
//   top-to-bottom (in a column) have a sum of 50, L is placed on the border
//   between them; if they have a sum of 100, C is placed between them.
// - Negative constraint: "If no L or C is present, the two numbers cannot have
//   a sum of 50 or 100" -- applies to every unmarked internal orthogonal border
//   (borders marked L or C are not subject to the unmarked-border prohibition).

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Givens transcribed from the puzzle grid.
const givens = [
  ['R1C7', 1], ['R1C9', 2],
  ['R3C1', 5],
  ['R4C7', 3], ['R4C9', 4],
  ['R5C4', 1],
  ['R6C1', 7],
  ['R7C7', 5], ['R7C9', 6],
];

// Drawn L (sum 50) and C (sum 100) border overlays: [row, col, dir].
// dir 'H' is the vertical border (row, col)|(row, col+1) read left-to-right;
// dir 'V' is the horizontal border (row, col)|(row+1, col) read top-to-bottom.
const lClues = [
  [1, 2, 'H'],
  [5, 6, 'H'],
  [6, 2, 'H'],
];
const cClues = [
  [3, 2, 'H'],
  [4, 2, 'H'],
  [6, 6, 'H'],
  [7, 2, 'H'],
  [7, 5, 'V'],
];

const markedBorders = new Set(
  [...lClues, ...cClues].map(([r, c, d]) => `${r},${c},${d}`),
);

// For digits 1-9 across an interior border a, b | c, d:
// - 1+1 sum (b + c) is at most 18 (never 50 or 100).
// - 2+1 sum is 10a + b + c.
// - 1+2 sum (b + 10c + d) equals 50 iff c === 4 && b + d === 10,
//   and equals 100 iff c === 9 && b + d === 10.
// - 2+2 sum (10a + b + 10c + d) equals 50 iff a + c === 4 && b + d === 10,
//   and equals 100 iff a + c === 9 && b + d === 10.
// States: phase 'a' (start), 'b' (holds a), 'c' (holds a, b),
// 'd' (holds required or forbidden d value, 0 = none), 'done' (accept).
const makeInteriorSpec = (mode) => NFA.encodeSpec({
  startState: { phase: 'a' },
  transition: (state, v) => {
    if (state.phase === 'a') return { phase: 'b', a: v };
    if (state.phase === 'b') return { phase: 'c', a: state.a, b: v };
    if (state.phase === 'c') {
      const { a, b } = state;
      const sum21 = 10 * a + b + v;
      const can50 = v === 4 || a + v === 4;
      const can100 = v === 9 || a + v === 9;
      if (mode === 'L') {
        if (sum21 === 50) return { phase: 'd', need: 0 };
        return can50 ? { phase: 'd', need: 10 - b } : undefined;
      }
      if (mode === 'C') {
        if (sum21 === 100) return { phase: 'd', need: 0 };
        return can100 ? { phase: 'd', need: 10 - b } : undefined;
      }
      if (sum21 === 50 || sum21 === 100) return undefined;
      return { phase: 'd', forbid: (can50 || can100) ? 10 - b : 0 };
    }
    if (state.phase === 'd') {
      if (mode === 'none') {
        return (state.forbid !== 0 && v === state.forbid) ? undefined : { phase: 'done' };
      }
      return (state.need !== 0 && v !== state.need) ? undefined : { phase: 'done' };
    }
    return undefined;
  },
  accept: (state) => state.phase === 'done',
}, shape);

const lSpec = makeInteriorSpec('L');
const cSpec = makeInteriorSpec('C');
const noLCSpec = makeInteriorSpec('none');

// Outermost unmarked borders (col 1|2, col 8|9, row 1|2, row 8|9) have only one
// 3-cell window: 10*tens + ones1 + ones2 must not equal 50 or 100, i.e. reject
// iff tens in {4, 9} and ones1 + ones2 === 10.
// Cells are passed in [tens, ones1, ones2] order.
// States: 't' (start), 'o1' (badTens flag), 'o2' (forbid value or 0), 'done'.
const noEdgeLCSpec = NFA.encodeSpec({
  startState: { phase: 't' },
  transition: (state, v) => {
    if (state.phase === 't') return { phase: 'o1', badTens: v === 4 || v === 9 };
    if (state.phase === 'o1') return { phase: 'o2', forbid: state.badTens ? 10 - v : 0 };
    if (state.phase === 'o2') {
      return (state.forbid !== 0 && v === state.forbid) ? undefined : { phase: 'done' };
    }
    return undefined;
  },
  accept: (state) => state.phase === 'done',
}, shape);

const window4 = ([r, c, d]) => (d === 'H'
  ? [makeCellId(r, c - 1), makeCellId(r, c), makeCellId(r, c + 1), makeCellId(r, c + 2)]
  : [makeCellId(r - 1, c), makeCellId(r, c), makeCellId(r + 1, c), makeCellId(r + 2, c)]);

const unmarkedInteriorH = [];
const unmarkedInteriorV = [];
for (let r = 1; r <= 9; r++) {
  for (let c = 2; c <= 7; c++) {
    if (!markedBorders.has(`${r},${c},H`)) unmarkedInteriorH.push(makeCellId(r, c - 1));
  }
}
for (let r = 2; r <= 7; r++) {
  for (let c = 1; c <= 9; c++) {
    if (!markedBorders.has(`${r},${c},V`)) unmarkedInteriorV.push(makeCellId(r - 1, c));
  }
}

const rows1to9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const cols1to9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];

return [
  shape,
  ...givens.map(([cell, val]) => new Given(cell, val)),

  // Marked L (sum 50) and C (sum 100) borders.
  ...lClues.map((clue) => new NFA(lSpec, 'L sum 50', ...window4(clue))),
  ...cClues.map((clue) => new NFA(cSpec, 'C sum 100', ...window4(clue))),

  // Unmarked interior borders (47 vertical borders along rows, 53 horizontal borders along cols).
  graph.makeReplicate(
    new NFA(noLCSpec, 'no LC', 'R1C1', 'R1C2', 'R1C3', 'R1C4'),
    unmarkedInteriorH,
  ),
  graph.makeReplicate(
    new NFA(noLCSpec, 'no LC', 'R1C1', 'R2C1', 'R3C1', 'R4C1'),
    unmarkedInteriorV,
  ),

  // Unmarked outermost borders (col 1|2, col 8|9, row 1|2, row 8|9): 36 borders total.
  graph.makeReplicate(
    new NFA(noEdgeLCSpec, 'no LC edge', 'R1C2', 'R1C1', 'R1C3'),
    rows1to9.map((r) => makeCellId(r, 1)),
  ),
  graph.makeReplicate(
    new NFA(noEdgeLCSpec, 'no LC edge', 'R1C1', 'R1C2', 'R1C3'),
    rows1to9.map((r) => makeCellId(r, 7)),
  ),
  graph.makeReplicate(
    new NFA(noEdgeLCSpec, 'no LC edge', 'R2C1', 'R1C1', 'R3C1'),
    cols1to9.map((c) => makeCellId(1, c)),
  ),
  graph.makeReplicate(
    new NFA(noEdgeLCSpec, 'no LC edge', 'R1C1', 'R2C1', 'R3C1'),
    cols1to9.map((c) => makeCellId(7, c)),
  ),
];
