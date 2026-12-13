// Title: Multiples of 7
// Author: Unknown
// Video: https://www.youtube.com/watch?v=-ss5o7lilfQ
// Source: https://cracking-the-cryptic.web.app/sudoku/NbNQjn8mfh

// Rules (from the video's on-screen panel and spoken introduction):
// - Normal 9x9 sudoku rules apply.
// - Every white edge dot marks an orthogonally adjacent pair forming a
//   two-digit multiple of 7 in normal reading order (left-to-right across,
//   top-to-bottom down: 14, 21, 28, 35, 42, 49, 56, 63, 84, 91, 98).
// - All possible dots are given: no unmarked orthogonally adjacent pair forms
//   a two-digit multiple of 7 in reading order.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Givens transcribed from the puzzle's initial digit grid.
const givens = [
  new Given('R2C8', 6),
  new Given('R3C7', 5),
  new Given('R5C5', 3),
  new Given('R7C3', 2),
  new Given('R8C2', 1),
];

// Drawn white edge dots (28 total), recorded by the first cell in reading order
// (left cell for horizontal pairs, top cell for vertical pairs), transcribed
// from the puzzle's edge-marker overlays and cross-checked against the video.
const horizDotStarts = [
  'R1C8',
  'R2C4', 'R2C6',
  'R3C3',
  'R4C4', 'R4C5',
  'R5C6',
  'R6C5', 'R6C6',
  'R7C2', 'R7C5',
  'R8C3', 'R8C4', 'R8C6',
  'R9C7', 'R9C8',
];
const vertDotStarts = [
  'R1C7', 'R1C9',
  'R2C4', 'R2C8',
  'R3C6',
  'R4C6',
  'R5C3', 'R5C5', 'R5C9',
  'R6C3',
  'R7C3',
  'R8C5',
];

const horizDotSet = new Set(horizDotStarts);
const vertDotSet = new Set(vertDotStarts);
const horizNoDotStarts = graph.cells().filter(
  c => graph.step(c, 0, 1) && !horizDotSet.has(c));
const vertNoDotStarts = graph.cells().filter(
  c => graph.step(c, 1, 0) && !vertDotSet.has(c));

// Ordered two-digit divisibility by 7: (a, b) -> 10*a + b.
// Adjacent cells in a row or column cannot repeat digits, so 77 is excluded
// by standard Sudoku rules; the remaining multiples in 1..9 are the 11 pairs
// listed on the video's panel.
const isMult7 = Pair.fnToKey((a, b) => (10 * a + b) % 7 === 0, shape);
const notMult7 = Pair.fnToKey((a, b) => (10 * a + b) % 7 !== 0, shape);

return [
  shape,
  ...givens,
  graph.makeReplicate(
    new Pair(isMult7, 'mult7', 'R1C1', 'R1C2'), horizDotStarts),
  graph.makeReplicate(
    new Pair(isMult7, 'mult7', 'R1C1', 'R2C1'), vertDotStarts),
  graph.makeReplicate(
    new Pair(notMult7, 'not mult7', 'R1C1', 'R1C2'), horizNoDotStarts),
  graph.makeReplicate(
    new Pair(notMult7, 'not mult7', 'R1C1', 'R2C1'), vertNoDotStarts),
];
