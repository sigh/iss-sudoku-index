// Title: The Mirror Miracle
// Author: Arvo Hartikainen
// Video: https://www.youtube.com/watch?v=Pwz1Gb3KuFY
// Source: https://sudokupad.app/gzsndqig1r

// Rules encoded:
// - Normal 9x9 sudoku (standard 3x3 boxes, digits 1-9).
// - Digits in orthogonally adjacent cells differ by at least 3.
// - Each cell pairs with its 180-degree rotationally symmetric cell
//   (r, c) <-> (10 - r, 10 - c) to sum to 10; "can pair ... and so on" is
//   read universally from the worked examples R1C1<->R9C9 and R2C3<->R8C7.
// Omissions: none.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Givens transcribed from the puzzle's initial digit grid.
const givens = [
  new Given('R5C8', 7),
  new Given('R7C5', 3),
];

// Each row and column as a Whisper(3) covers every shared grid edge exactly once.
const edgeDiff = [
  ...graph.rows().map((cells) => new Whisper(3, ...cells)),
  ...graph.columns().map((cells) => new Whisper(3, ...cells)),
];

// Sum (not Cage) because the rule does not forbid repeated digits across a pair.
// Keep r < r2, or r === r2 && c <= c2, to emit the 40 distinct pairs plus R5C5 self-paired.
const rotationalPairs = graph.cells()
  .map((a) => {
    const { row, col } = parseCellId(a);
    const row2 = 10 - row;
    const col2 = 10 - col;
    return row < row2 || (row === row2 && col <= col2)
      ? [a, makeCellId(row2, col2)]
      : null;
  })
  .filter(Boolean)
  .map(([a, b]) => (a === b ? new Sum(10, [a, 2]) : new Sum(10, a, b)));

return [
  shape,
  ...givens,
  ...edgeDiff,
  ...rotationalPairs,
];
