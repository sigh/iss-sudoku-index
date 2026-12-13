// Title: The Magic Puzzle That Grades YOU!
// Author: Unknown
// Video: https://www.youtube.com/watch?v=X3NqwZ8QBxI
// Source: https://cracking-the-cryptic.web.app/sudoku/nn468RjnbB

// Rules (from the video description for this source URL):
// - Classic 9x9 Sudoku rules apply.
// - Grey cell (R5C5): place 1 (capable), 2 (advanced), or 3 (expert).
//   This gives a stated choice of 3 candidate digits in R5C5.

// 27 given digits from the puzzle grid.
const givens = [
  ['R1C1', 2], ['R1C3', 1], ['R1C5', 7], ['R1C7', 8],
  ['R2C2', 4], ['R2C8', 3],
  ['R3C1', 8], ['R3C4', 2], ['R3C9', 5],
  ['R4C1', 4], ['R4C2', 7], ['R4C5', 6], ['R4C6', 5], ['R4C8', 9], ['R4C9', 3],
  ['R5C1', 6], ['R5C3', 5],
  ['R7C4', 3], ['R7C5', 4], ['R7C7', 6],
  ['R8C3', 4], ['R8C4', 7], ['R8C8', 1],
  ['R9C1', 7], ['R9C2', 9], ['R9C5', 5], ['R9C9', 8],
].map(([cell, digit]) => new Given(cell, digit));

// Grey shaded cell at R5C5 restricted to {1, 2, 3} per the stated choice rule.
const greyCellChoice = new Given('R5C5', 1, 2, 3);

return [
  new Shape('9x9'),
  ...givens,
  greyCellChoice,
];
