// Title: Pole Position Sudoku
// Author: Mr.Menace
// Video: https://www.youtube.com/watch?v=Hy_8BBZCFc4
// Source: https://sudokupad.app/mlzs37l3pq

// Rules encoded:
// - Normal sudoku rules (default Shape('9x9')).
// - The first number in each row or column (leftmost / topmost cell) gives the
//   position of the 1 within that row or column. R1C1 serves as both the row 1
//   and column 1 indicator. The blue/red underlays only mark the first row
//   and first column (UI only).

const graph = cellGraph('9x9');

// Helper cell fixed to 1: ValueIndexing(valueCell, controlCell, ...cells)
// forces controlCell to the 1-based index i with cells[i-1] equal to valueCell.
const one = new Var('O', 'one', 1);

const rowPoles = [];
const colPoles = [];
for (let i = 1; i <= 9; i++) {
  const row = graph.row(i);
  const col = graph.column(i);
  rowPoles.push(new ValueIndexing(one.cell(1), row[0], ...row));
  colPoles.push(new ValueIndexing(one.cell(1), col[0], ...col));
}

// Givens: the 15 given digits of the puzzle.
const givens = [
  ['R2C4', 8], ['R2C6', 5], ['R3C8', 3], ['R4C2', 3], ['R4C4', 4],
  ['R4C6', 9], ['R5C8', 7], ['R6C2', 8], ['R6C4', 7], ['R6C6', 6],
  ['R7C7', 8], ['R7C8', 4], ['R8C3', 2], ['R8C5', 3], ['R8C7', 6],
].map(([cell, v]) => new Given(cell, v));

return [
  new Shape('9x9'),
  ...givens,
  one,
  new Given(one.cell(1), 1),
  ...rowPoles,
  ...colPoles,
];
