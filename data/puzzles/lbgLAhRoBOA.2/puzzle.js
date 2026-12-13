// Title: Point to Next Sudoku
// Author: Clover
// Video: https://www.youtube.com/watch?v=lbgLAhRoBOA
// Source: https://app.crackingthecryptic.com/sudoku/t8PmGmHHnq

// Standard 9x9 sudoku (rows, columns, 3x3 boxes), plus 15 arrow cells:
// if an arrow cell holds digit d, then d + 1 must appear somewhere strictly
// along the orthogonal ray in the arrow's direction to the edge of the grid.
// Because 10 is not a grid digit, an arrow cell cannot hold 9.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Givens transcribed from the drawn 9x9 grid.
const givens = [
  ['R1C1', 1], ['R1C2', 2], ['R1C3', 3], ['R1C7', 7], ['R1C8', 8], ['R1C9', 9],
  ['R4C2', 6], ['R4C8', 2],
  ['R5C2', 7], ['R5C8', 3],
  ['R6C2', 8], ['R6C8', 4],
  ['R8C4', 9], ['R8C5', 5], ['R8C6', 1],
].map(([cell, digit]) => new Given(cell, digit));

// In-cell arrow origins and unit [dRow, dCol] directions transcribed from the
// 15 drawn arrow strokes.
const arrows = [
  ['R1C6', 0, 1],
  ['R2C4', 0, 1],
  ['R2C5', 0, 1],
  ['R2C6', 0, 1],
  ['R3C3', 0, 1],
  ['R3C7', 0, -1],
  ['R4C9', 1, 0],
  ['R5C1', -1, 0],
  ['R5C7', 1, 0],
  ['R7C2', 1, 0],
  ['R7C3', 0, 1],
  ['R7C8', 1, 0],
  ['R7C9', 1, 0],
  ['R8C7', 0, 1],
  ['R9C4', 0, -1],
];

// NFA over [origin, ...rayCells]:
// - {phase: 'start'} reads the arrow cell digit d; rejects d = 9 and otherwise
//   transitions to {phase: 'seek', need: d + 1}.
// - {phase: 'seek', need} scans the remaining ray cells until it sees `need`,
//   then enters the accepting absorbing state FOUND ({phase: 'found'}).
const FOUND = { phase: 'found' };
const pointToNextSpec = NFA.encodeSpec({
  startState: { phase: 'start' },
  transition: (state, value) => {
    if (state.phase === 'start') {
      return value < 9 ? { phase: 'seek', need: value + 1 } : undefined;
    }
    if (state.phase === 'found') return FOUND;
    return value === state.need ? FOUND : state;
  },
  accept: (state) => state.phase === 'found',
}, shape);

const arrowConstraints = arrows.map(([cell, dr, dc]) =>
  new NFA(pointToNextSpec, 'PointToNext', ...graph.ray(cell, dr, dc)));

return [
  shape,
  ...givens,
  ...arrowConstraints,
];
