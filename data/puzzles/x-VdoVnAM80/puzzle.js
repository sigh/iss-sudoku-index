// Title: Disguised Palindromes Sudoku
// Author: Unknown
// Video: https://www.youtube.com/watch?v=x-VdoVnAM80
// Source: https://cracking-the-cryptic.web.app/sudoku/L4q9gdgRn7

// Rules:
// - Classic 9x9 sudoku (standard 3x3 boxes, digits 1-9).
// - Disguised Palindromes: for each of the four grey diagonal lines, there must
//   be at least one way to remove a single digit so that the remaining digits
//   along the line form a palindrome. (A line that is already a palindrome
//   satisfies this by removing its middle digit.)

// 27 givens from the published 9x9 grid.
const givens = [
  ['R1C1', 5], ['R1C6', 9], ['R1C9', 2],
  ['R2C1', 9], ['R2C2', 1], ['R2C5', 8], ['R2C8', 4], ['R2C9', 7],
  ['R3C4', 6],
  ['R4C3', 1], ['R4C9', 6],
  ['R5C2', 6], ['R5C4', 3], ['R5C5', 2], ['R5C6', 8], ['R5C8', 9],
  ['R6C1', 8], ['R6C7', 4],
  ['R7C6', 4],
  ['R8C1', 7], ['R8C2', 5], ['R8C5', 6], ['R8C8', 1], ['R8C9', 4],
  ['R9C1', 6], ['R9C4', 5], ['R9C9', 8],
];

// 4 grey anti-diagonal lines from the published grid.
const greyLines = [
  ['R1C5', 'R2C4', 'R3C3', 'R4C2', 'R5C1'],
  ['R1C7', 'R2C6', 'R3C5', 'R4C4', 'R5C3', 'R6C2', 'R7C1'],
  ['R3C9', 'R4C8', 'R5C7', 'R6C6', 'R7C5', 'R8C4', 'R9C3'],
  ['R5C9', 'R6C8', 'R7C7', 'R8C6', 'R9C5'],
];

// For each line, disjoin over every single-cell deletion; removing the middle
// cell of an odd-length palindrome leaves an even-length palindrome, so lines
// that are already palindromes are permitted as stated.
const disguisedPalindromes = greyLines.map(
  (cells) => new Or(
    cells.map((_, i) => new Palindrome(...cells.filter((_, j) => j !== i)))
  )
);

return [
  new Shape('9x9'),
  ...givens.map(([cell, value]) => new Given(cell, value)),
  ...disguisedPalindromes,
];
