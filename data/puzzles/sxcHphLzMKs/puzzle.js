// Title: Whispers of the Heavens
// Author: starchacer
// Video: https://www.youtube.com/watch?v=sxcHphLzMKs
// Source: https://sudokupad.app/wxvv8gu4co

// Rules encoded: normal sudoku; anti-king; green German whisper lines (difference >= 5);
// blue region sum lines (equal sum in each box segment; two readings allowed, below);
// white dots (consecutive); little killers (outside clue sums the diagonal it points to);
// gray circle (odd); gray box with inward indicators (center strictly less than its
// four orthogonal neighbours). No omissions.

const graph = cellGraph('9x9');
const geometry = cellGeometry('9x9');

// Green lines: R2C2-R2C8 and R4C2-R4C8.
const whispers = [
  new Whisper(5, 'R2C2', 'R2C3', 'R2C4', 'R2C5', 'R2C6', 'R2C7', 'R2C8'),
  new Whisper(5, 'R4C2', 'R4C3', 'R4C4', 'R4C5', 'R4C6', 'R4C7', 'R4C8'),
];

// Blue lines: a V through the center (R8C8..R5C5..R8C2) and a spur R5C5..R2C5, drawn as two
// strokes of one colour meeting at R5C5. Two readings of how they combine, so both are allowed:
//  (a) each stroke is its own region sum line (box 5 has segments R6C6+R5C5+R6C4 and R5C5+R4C5);
//  (b) the strokes form one branching network, so the box 5 segment is every network cell in the
//      box (R6C6, R5C5, R6C4, R4C5) and all segments share one value.
const sumLines = [
  new Or([
    new And([
      new RegionSumLine('R8C8', 'R7C7', 'R6C6', 'R5C5', 'R6C4', 'R7C3', 'R8C2'),
      new RegionSumLine('R5C5', 'R4C5', 'R3C5', 'R2C5')]),
    new EqualSum(
      ['R8C8', 'R7C7'], ['R6C6', 'R5C5', 'R6C4', 'R4C5'], ['R7C3', 'R8C2'], ['R3C5', 'R2C5'])]),
];

// White dots drawn on cell borders.
const dots = [
  new WhiteDot('R1C9', 'R2C9'),
  new WhiteDot('R1C1', 'R2C1'),
  new WhiteDot('R9C1', 'R9C2'),
  new WhiteDot('R9C8', 'R9C9'),
  new WhiteDot('R8C9', 'R9C9'),
  new WhiteDot('R8C1', 'R8C2'),
];

// Little killers: badge 19 below C6 points up-right; badge 20 below C4 points up-left.
const littleKillers = [
  LittleKiller.fromCells(19, graph.ray('R9C7', -1, 1), geometry),
  LittleKiller.fromCells(20, graph.ray('R9C3', -1, -1), geometry),
];

return [
  new Shape('9x9'),
  new AntiKing(),
  ...whispers,
  ...sumLines,
  ...dots,
  ...littleKillers,
  new Given('R9C9', 1, 3, 5, 7, 9),
  // Gray box R5C5: each orthogonal neighbour is greater than the center.
  new GreaterThan('R4C5', 'R5C5'),
  new GreaterThan('R6C5', 'R5C5'),
  new GreaterThan('R5C4', 'R5C5'),
  new GreaterThan('R5C6', 'R5C5'),
];
