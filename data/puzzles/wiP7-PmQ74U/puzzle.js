// Title: Group Theory
// Author: Gabriel Kammer
// Video: https://www.youtube.com/watch?v=wiP7-PmQ74U
// Source: https://sudokupad.app/q66okox4du

// Standard 9x9 Sudoku. Each of the 8 grey lines was originally a purple Renban,
// a green German Whisper (difference >= 5), or a blue Equal-sum line (box borders
// divide the line into multiple segments with equal sum; different lines may have
// different sums). Not all three line types need appear.
//
// Omitted rule: Uniqueness-as-a-clue ("You assume the original had a unique
// solution, but is it still reconstructible?"), which selects the line-type
// assignment whose fixed-type puzzle has a unique solution.

// The 8 grey lines drawn on the board, in drawn order (closed: true marks a loop).
const lines = [
  { cells: ['R9C3', 'R8C3', 'R7C2', 'R7C1', 'R8C2', 'R8C1', 'R9C2', 'R9C1'], closed: false },
  { cells: ['R6C9', 'R6C8', 'R5C7', 'R5C6', 'R4C6', 'R4C5', 'R3C5', 'R2C4', 'R1C4'], closed: false },
  { cells: ['R2C8', 'R2C9', 'R1C9', 'R1C8'], closed: true },
  { cells: ['R8C6', 'R8C5', 'R7C5', 'R6C4', 'R5C3', 'R5C2', 'R4C2'], closed: false },
  { cells: ['R9C4', 'R8C4', 'R7C4', 'R7C3', 'R6C3', 'R6C2', 'R6C1'], closed: false },
  { cells: ['R7C7', 'R7C6', 'R6C5', 'R5C4', 'R4C3', 'R3C3'], closed: false },
  { cells: ['R6C6', 'R5C5', 'R4C4'], closed: false },
  { cells: ['R3C6', 'R4C7', 'R3C7'], closed: true },
];

const boxIndex = (cell) => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};

// Rule 4 states "Box borders divide a blue line into multiple segments", so only
// lines crossing at least one box border are eligible for RegionSumLine (a
// single-box RegionSumLine would also emit no handlers and make Or vacuous).
// Closed loops repeat their first cell for Whisper to cover the closing edge,
// while Renban and RegionSumLine take the distinct cell list.
const lineConstraints = lines.map(({ cells, closed }) => {
  const walk = closed ? [...cells, cells[0]] : cells;
  const crossesBoxBorder = new Set(cells.map(boxIndex)).size >= 2;
  const options = [
    new Renban(...cells),
    new Whisper(5, ...walk),
    ...(crossesBoxBorder ? [new RegionSumLine(...cells)] : []),
  ];
  return new Or(options);
});

return [
  new Shape('9x9'),
  ...lineConstraints,
];
