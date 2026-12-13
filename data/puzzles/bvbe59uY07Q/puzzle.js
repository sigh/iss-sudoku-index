// Title: Nine Zs Sudoku
// Author: Aad Van De Wetering
// Video: https://www.youtube.com/watch?v=bvbe59uY07Q
// Source: https://cracking-the-cryptic.web.app/sudoku/DRHTDLnq7f

// Rules (from the video's on-screen rules panel):
// - Normal 9x9 sudoku rules apply.
// - Both marked diagonals (main and anti-diagonal) contain the digits 1-9.
// - Each of the nine shaded Z-shaped pentominoes contains five consecutive
//   digits in any order (Renban).

// Nine 5-cell Z-shaped pentominoes from the drawn dashed cages and matching
// light-grey (#CFCFCF) cell underlays.
const pentominoes = [
  ['R1C1', 'R1C2', 'R2C2', 'R3C2', 'R3C3'],
  ['R1C7', 'R1C8', 'R2C8', 'R3C8', 'R3C9'],
  ['R2C6', 'R2C7', 'R3C7', 'R4C7', 'R4C8'],
  ['R3C5', 'R3C6', 'R4C6', 'R5C6', 'R5C7'],
  ['R4C4', 'R4C5', 'R5C5', 'R6C5', 'R6C6'],
  ['R5C3', 'R5C4', 'R6C4', 'R7C4', 'R7C5'],
  ['R6C2', 'R6C3', 'R7C3', 'R8C3', 'R8C4'],
  ['R7C1', 'R7C2', 'R8C2', 'R9C2', 'R9C3'],
  ['R7C9', 'R7C8', 'R8C8', 'R9C8', 'R9C7'],
];

return [
  new Shape('9x9'),

  // Five givens from the grid.
  new Given('R2C1', 8),
  new Given('R6C6', 1),
  new Given('R6C7', 8),
  new Given('R9C1', 6),
  new Given('R9C7', 2),

  // Both marked diagonals contain 1-9 (1 = anti-diagonal, -1 = main diagonal).
  new Diagonal(1),
  new Diagonal(-1),

  ...pentominoes.map((cells) => new Renban(...cells)),
];
