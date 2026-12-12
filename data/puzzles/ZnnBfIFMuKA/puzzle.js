// Title: Misslines
// Author: blackjackfitz
// Video: https://www.youtube.com/watch?v=ZnnBfIFMuKA
// Source: https://sudokupad.app/ivpoqhhw4y

// Rules encoded:
// - Normal 9x9 sudoku rules (rows, columns, 3x3 boxes).
// - Digits separated by a white dot are consecutive (no negative constraint).
// - Each mint green line starts at its mint green square (position 1); that
//   digit equals the 'miss total' of the line, i.e. the sum of 1-indexed
//   positions whose digit does not equal the position number. Digits may
//   repeat on a missline if allowed by other rules.

const shape = new Shape('9x9');

// State { pos, rem }: `pos` is the number of cells read so far (0 before
// reading position 1); `rem` is the remaining miss total still needed from
// subsequent positions. Reading position 1 sets the target to its digit and
// subtracts position 1's own miss contribution (1 if digit !== 1, else 0),
// matching the rules' worked example 927496 (missed positions 1+3+5 = 9).
// Branches where rem < 0 return undefined (reject).
const misslineNFA = NFA.encodeSpec({
  startState: { pos: 0, rem: 0 },
  transition: ({ pos, rem }, value) => {
    const nextPos = pos + 1;
    if (nextPos > 9) return undefined;
    const miss = value === nextPos ? 0 : nextPos;
    const nextRem = (pos === 0 ? value : rem) - miss;
    if (nextRem < 0) return undefined;
    return { pos: nextPos, rem: nextRem };
  },
  accept: ({ pos, rem }) => pos > 0 && rem === 0,
  maxDepth: 9,
}, shape);

// Nine mint green lines ordered from each line's mint green starting square.
const misslines = [
  ['R4C5', 'R3C5', 'R2C5', 'R1C5'],
  ['R6C5', 'R7C5', 'R8C5', 'R9C5'],
  ['R5C6', 'R5C7', 'R5C8', 'R5C9'],
  ['R5C4', 'R5C3', 'R5C2', 'R5C1'],
  ['R6C6', 'R7C7', 'R8C8', 'R8C9'],
  ['R4C4', 'R3C3', 'R3C2', 'R3C1'],
  ['R5C5', 'R6C4', 'R7C3', 'R7C2', 'R8C2', 'R9C2', 'R9C1', 'R8C1', 'R7C1'],
  ['R2C6', 'R1C6', 'R1C7', 'R1C8', 'R1C9', 'R2C8', 'R3C8', 'R2C9'],
  ['R7C9', 'R7C8', 'R6C9'],
];

return [
  shape,
  // White dot on the R8C7/R9C7 border.
  new WhiteDot('R8C7', 'R9C7'),
  ...misslines.map(cells => new NFA(misslineNFA, 'Missline', cells)),
];
