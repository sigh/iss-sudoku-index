// Title: Xmas Baubles
// Author: James Kopp
// Video: https://www.youtube.com/watch?v=h5GfH8Cq3m4
// Source: https://sudokupad.app/zrsxkm4xvt

// Normal 9x9 sudoku with two givens, 4 blue Region Sum bauble loops, and
// 6 green German Whisper (diff >= 5) bauble loops. The 10 thin red lines are
// cosmetic per the rules.
//
// Each bauble is drawn as a circle of diameter 1.57 centered on a cell.
// It sweeps through the 4 orthogonal neighbors (79 deg each) and only grazes
// the corners of the 4 diagonal neighbors (11 deg each; the green bauble at
// R2C8 would otherwise touch the given 5 at R1C9, which cannot lie on a
// difference >= 5 line). Blue loops are rotated so no box segment wraps
// across the ends of the cell list; green loops repeat their starting cell
// to close the wrap-around edge.

const shape = new Shape('9x9');

// Blue Region Sum bauble centers (drawn circle underlays, border #2ecbff).
const blueLoops = [
  ['R3C2', 'R4C3', 'R5C2', 'R4C1'], // center R4C2: B1 | B4
  ['R5C7', 'R6C6', 'R5C5', 'R4C6'], // center R5C6: B6 | B5
  ['R2C7', 'R3C8', 'R4C7', 'R3C6'], // center R3C7: B3 | B6 | B2
  ['R6C5', 'R7C6', 'R8C5', 'R7C4'], // center R7C5: B5 | B8
];

// Green German Whisper bauble centers (drawn circle underlays, border #67f067).
const greenCenters = ['R8C3', 'R5C4', 'R2C4', 'R2C8', 'R7C8', 'R5C8'];
const greenLoops = greenCenters.map((c) => {
  const { row, col } = parseCellId(c);
  const n = makeCellId(row - 1, col);
  const e = makeCellId(row, col + 1);
  const s = makeCellId(row + 1, col);
  const w = makeCellId(row, col - 1);
  return [n, e, s, w, n];
});

// Givens from the drawn cells array.
const givens = [
  new Given('R1C9', 5),
  new Given('R9C1', 5),
];

return [
  shape,
  ...givens,
  ...blueLoops.map((cells) => new RegionSumLine(...cells)),
  ...greenLoops.map((cells) => new Whisper(5, ...cells)),
];
