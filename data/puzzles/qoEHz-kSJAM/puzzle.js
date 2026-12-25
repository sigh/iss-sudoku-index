// Title: My 1.000th puzzle!
// Author: Richard
// Video: https://www.youtube.com/watch?v=qoEHz-kSJAM
// Source: https://sudokupad.app/w1c4y9xbnk

// Normal 9x9 sudoku.
// Outside clues read from the clued side (left-to-right for rows, top-to-bottom
// for columns): let A and B be the first two digits in that line. The closest
// clue equals A + B; the further-out grey clue equals the sum of the digits
// at 1-indexed positions A and B from that side.
// Green lines (drawn as "1000" in R3-R4, C2-C8) are German Whispers (>= 5).
// Orange lines (drawn as "1000" in R6-R8, C3-C9) are Dutch Whispers (>= 4).
// Each "0" is a hollow rounded-rectangle border stroke, encoded as a closed
// loop repeating its starting cell so the wrap-around edge is constrained.
// The grey lane strips and "A+B" / "Ath+Bth" corner legend are UI labels.
// No rules omitted.

const rowFromLeft = (r) => Array.from({ length: 9 }, (_, i) => makeCellId(r, i + 1));
const colFromTop = (c) => Array.from({ length: 9 }, (_, i) => makeCellId(i + 1, c));

// Disjoin over unordered pairs {a, b} (1 <= a < b <= 9). Normal sudoku keeps
// A != B, so restricting both line[0] and line[1] to {a, b} matches exactly
// (A=a, B=b) and (A=b, B=a); Sum(total, line[a - 1], line[b - 1]) also covers
// {1, 2} directly.
const indexPairSum = (line, total) => new Or(
  Array.from({ length: 9 }, (_, i) => i + 1).flatMap((a) =>
    Array.from({ length: 9 - a }, (_, j) => a + j + 1).map((b) => new And([
      new Given(line[0], a, b),
      new Given(line[1], a, b),
      new Sum(total, line[a - 1], line[b - 1]),
    ]))),
);

// Inner white margin clues (A+B) from overlay/underlay positions.
const abClues = [
  [rowFromLeft(4), 6],
  [rowFromLeft(5), 11],
  [rowFromLeft(7), 10],
  [colFromTop(4), 7],
  [colFromTop(5), 12],
  [colFromTop(7), 6],
].map(([line, total]) => new Sum(total, line[0], line[1]));

// Outer grey margin clues (Ath+Bth) from overlay positions on the grey strips.
const athBthClues = [
  [rowFromLeft(4), 12],
  [rowFromLeft(6), 7],
  [rowFromLeft(7), 10],
  [colFromTop(4), 8],
  [colFromTop(6), 9],
  [colFromTop(7), 10],
].map(([line, total]) => indexPairSum(line, total));

// Green stroke and rounded-rectangle underlays (1.15x1.65 at [3,3], [3,5], [3,7]).
const germanWhispers = [
  ['R3C2', 'R4C2'],
  ['R3C3', 'R3C4', 'R4C4', 'R4C3', 'R3C3'],
  ['R3C5', 'R3C6', 'R4C6', 'R4C5', 'R3C5'],
  ['R3C7', 'R3C8', 'R4C8', 'R4C7', 'R3C7'],
].map((cells) => new Whisper(5, ...cells));

// Orange stroke and rounded-rectangle underlays (1.15x2.65 at [6.5,4], [6.5,6], [6.5,8]).
const dutchWhispers = [
  ['R6C3', 'R7C3', 'R8C3'],
  ['R6C4', 'R6C5', 'R7C5', 'R8C5', 'R8C4', 'R7C4', 'R6C4'],
  ['R6C6', 'R6C7', 'R7C7', 'R8C7', 'R8C6', 'R7C6', 'R6C6'],
  ['R6C8', 'R6C9', 'R7C9', 'R8C9', 'R8C8', 'R7C8', 'R6C8'],
].map((cells) => new Whisper(4, ...cells));

return [
  new Shape('9x9'),
  ...abClues,
  ...athBthClues,
  ...germanWhispers,
  ...dutchWhispers,
];
