// Title: Murder by Numbers
// Author: Lil_Sis and Big_Bro
// Video: https://www.youtube.com/watch?v=CSwuLgHwCDI
// Source: https://sudokupad.app/nxzelh1c6v

// Rules:
// - Normal 9x9 sudoku.
// - Grey outline cut into four box segments summing to their printed totals
//   (27 in Box 4, 16 in Box 5, 11 in Box 7, 17 in Box 8). Cells cut in half
//   by the outline contain an even digit and contribute half their value.
// - Red dots join digits in a 1:2 ratio (no negative constraint).
// - Green lines are German Whispers (adjacent digits differ by at least 5).
//   The upper-centre arch includes R3C3 where the green diagonal stroke runs
//   from R2C4 through R3C3 to the grey outline corner.
// - Yellow squares reveal A1Z26 letter numbers (a=1..z=26). Static shadow
//   encoded: each horizontal domino read left-to-right forms a 2-digit number
//   <= 26 (the single yellow cell R1C4 is inherently in 1..9).
//
// Omitted:
// - Semantic killer-identification clause ("Revealing the killer in this way
//   is required!"): the rules supply neither an intended name nor a finite
//   candidate set for the decoded A1Z26 letters.

const shape = new Shape('9x9');

// Four box segments of the grey outline: corner total, full interior cells,
// and diagonally halved interior cells.
const GREY_SEGMENTS = [
  {
    total: 27,
    full: ['R4C3', 'R5C3', 'R6C3'],
    half: ['R4C2', 'R5C1', 'R5C2', 'R6C1'],
  },
  {
    total: 16,
    full: ['R4C4', 'R4C5', 'R5C4', 'R6C4'],
    half: ['R4C6', 'R6C5'],
  },
  {
    total: 11,
    full: ['R7C3', 'R9C2'],
    half: ['R8C2', 'R8C3'],
  },
  {
    total: 17,
    full: ['R7C5'],
    half: ['R7C4', 'R8C4', 'R8C5'],
  },
];

// Multiply sum(full) + 0.5*sum(half) = total by 2 for an exact integer Sum.
const segmentSums = GREY_SEGMENTS.map(
  ({total, full, half}) => new Sum(
    total * 2,
    ...full.map(cell => [cell, 2]),
    ...half,
  ),
);

const halvedCellEvens = GREY_SEGMENTS.flatMap(
  ({half}) => half.map(cell => new Given(cell, 2, 4, 6, 8)),
);

// Three green German Whisper lines from the drawn green strokes.
const GREEN_LINES = [
  ['R3C3', 'R2C4', 'R2C5', 'R3C5', 'R3C6'],
  ['R2C8', 'R3C8', 'R3C7', 'R4C7'],
  ['R9C7', 'R9C8', 'R8C8', 'R8C9', 'R7C9'],
];
const whispers = GREEN_LINES.map(cells => new Whisper(5, ...cells));

// Five red 1:2 ratio edge dots from the drawn red circle overlays.
const RED_DOTS = [
  ['R5C1', 'R6C1'],
  ['R7C3', 'R8C3'],
  ['R8C5', 'R8C6'],
  ['R4C6', 'R5C6'],
  ['R4C4', 'R5C4'],
];
const ratioDots = RED_DOTS.map(pair => new BlackDot(...pair));

// Four horizontal 2-cell yellow dominoes from the drawn yellow cell underlays
// (single yellow cell R1C4 is always in 1..9).
const YELLOW_DOMINOES = [
  ['R2C1', 'R2C2'],
  ['R5C8', 'R5C9'],
  ['R7C7', 'R7C8'],
  ['R9C3', 'R9C4'],
];
// Ordered pair (tens, ones): two-digit A1Z26 value 10*a + b must be <= 26.
const a1z26Key = Pair.fnToKey((a, b) => a * 10 + b <= 26, shape);
const yellowA1Z26 = YELLOW_DOMINOES.map(
  ([a, b]) => new Pair(a1z26Key, 'A1Z26<=26', a, b),
);

return [
  shape,
  ...segmentSums,
  ...halvedCellEvens,
  ...whispers,
  ...ratioDots,
  ...yellowA1Z26,
];
