// Title: Diagonally Consecutive Sudoku
// Author: Unknown
// Video: https://www.youtube.com/watch?v=LzWuevhbjmM
// Source: https://cracking-the-cryptic.web.app/sudoku/7F7q3fH3nR

// Rules: Normal 9x9 sudoku (standard 3x3 boxes). Every pair of diagonally
// adjacent cells (sharing a corner) whose digits are consecutive (differ by 1)
// is marked with a short grey line across their shared corner; all such pairs
// are marked, so every unmarked diagonally adjacent pair may not hold
// consecutive digits. Grounded in the video description ("Diagonally
// Consecutive"), the companion video title ("Diagonal Consecutive Sudoku"),
// standard Diagonally Consecutive Sudoku rules, and the 19 drawn grey
// corner-crossing line segments.

const shape = new Shape('9x9');
const graph = cellGraph('9x9');

// Custom pairwise predicates on digits 1-9 (WhiteDot/StrictKropki only apply to
// orthogonal pairs, and StrictKropki also negates 2:1 ratios):
// - consecutiveKey: holds iff |a - b| === 1
// - notConsecutiveKey: holds iff |a - b| !== 1
const consecutiveKey = Pair.fnToKey((a, b) => Math.abs(a - b) === 1, shape);
const notConsecutiveKey = Pair.fnToKey((a, b) => Math.abs(a - b) !== 1, shape);

// Twelve given digits, transcribed from the board's printed cells.
const givens = [
  new Given('R1C3', 5),
  new Given('R1C9', 7),
  new Given('R3C3', 6),
  new Given('R3C9', 9),
  new Given('R4C1', 3),
  new Given('R4C7', 5),
  new Given('R6C3', 2),
  new Given('R6C9', 8),
  new Given('R7C1', 7),
  new Given('R7C7', 9),
  new Given('R9C1', 6),
  new Given('R9C7', 1),
];

// Nineteen diagonal consecutive marks, transcribed from the drawn grey
// corner-crossing line segments (each pair ordered top cell first).
const markedPairs = [
  ['R1C1', 'R2C2'],
  ['R1C4', 'R2C5'],
  ['R1C8', 'R2C9'],
  ['R2C4', 'R3C5'],
  ['R2C8', 'R3C7'],
  ['R3C2', 'R4C3'],
  ['R4C2', 'R5C3'],
  ['R4C3', 'R5C2'],
  ['R4C6', 'R5C5'],
  ['R4C8', 'R5C9'],
  ['R4C9', 'R5C8'],
  ['R5C4', 'R6C5'],
  ['R5C8', 'R6C7'],
  ['R7C2', 'R8C1'],
  ['R7C3', 'R8C2'],
  ['R7C8', 'R8C7'],
  ['R8C4', 'R9C5'],
  ['R8C5', 'R9C4'],
  ['R8C9', 'R9C8'],
];

const markedSet = new Set(markedPairs.map(([a, b]) => `${a}_${b}`));

// Partition all 128 diagonal pairs across the 64 interior 2x2 corners by
// orientation (\ vs /) and mark status, anchored at each 2x2's top-left cell
// so graph.makeReplicate shifts both templates cleanly from origin R1C1.
const markedDownRight = [];
const markedDownLeft = [];
const unmarkedDownRight = [];
const unmarkedDownLeft = [];
for (const tl of graph.cells()) {
  const br = graph.step(tl, 1, 1);
  if (!br) continue;
  const tr = graph.step(tl, 0, 1);
  const bl = graph.step(tl, 1, 0);
  (markedSet.has(`${tl}_${br}`) ? markedDownRight : unmarkedDownRight).push(tl);
  (markedSet.has(`${tr}_${bl}`) ? markedDownLeft : unmarkedDownLeft).push(tl);
}

return [
  shape,
  ...givens,
  graph.makeReplicate(
    new Pair(consecutiveKey, 'diagonal consecutive', 'R1C1', 'R2C2'),
    markedDownRight),
  graph.makeReplicate(
    new Pair(consecutiveKey, 'diagonal consecutive', 'R1C2', 'R2C1'),
    markedDownLeft),
  graph.makeReplicate(
    new Pair(notConsecutiveKey, 'diagonal non-consecutive', 'R1C1', 'R2C2'),
    unmarkedDownRight),
  graph.makeReplicate(
    new Pair(notConsecutiveKey, 'diagonal non-consecutive', 'R1C2', 'R2C1'),
    unmarkedDownLeft),
];
