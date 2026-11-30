// Title: can all of em sum to x
// Author: Hempelson Tamsova
// Video: https://www.youtube.com/watch?v=fB0fiH54QbM
// Source: https://sudokupad.app/r7lkfjabab

// Rules encoded:
// - Normal sudoku.
// - The box borders cut every line (one green, two blue) into segments; all
//   segments of all three lines share one common total (one EqualSum).
// - Along the green line, adjacent digits differ by at least 5.
// - A cell on two lines counts toward each line's segments independently
//   (the segment cell lists below are separate, so it does).
// - A circle at a 2x2 corner holds digits that appear among its four cells.
// Blue lines carry no digit rule beyond the segment totals.

// Line paths as drawn (R#C# ids of consecutive cells).
const green = ['R1C1', 'R1C2', 'R2C3', 'R3C3', 'R4C2', 'R4C3', 'R5C3', 'R5C4', 'R5C5', 'R6C5',
  'R6C6', 'R6C7', 'R6C8', 'R5C8', 'R4C7', 'R3C6', 'R3C5', 'R2C4', 'R1C4'];
const blue1 = ['R9C8', 'R8C8', 'R8C7', 'R7C7', 'R7C8', 'R6C9', 'R5C9', 'R4C8', 'R4C7'];
const blue2 = ['R8C6', 'R7C6', 'R8C5', 'R8C4', 'R9C4', 'R9C3', 'R9C2', 'R8C2', 'R8C1', 'R7C2',
  'R6C1', 'R6C2', 'R5C2', 'R5C3'];

const boxOf = (id) => {
  const { row, col } = parseCellId(id);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};

// Split a line into maximal runs of consecutive cells lying in the same box.
const segmentsOf = (line) => {
  const segs = [];
  line.forEach((id, i) => {
    if (i > 0 && boxOf(id) === boxOf(line[i - 1])) segs[segs.length - 1].push(id);
    else segs.push([id]);
  });
  return segs;
};

const segments = [green, blue1, blue2].flatMap(segmentsOf);

// Circles: [top-left cell of the 2x2, digits in the circle].
const circles = [
  ['R1C1', [1, 5, 6, 8]],
  ['R7C1', [2, 3, 4, 9]],
  ['R4C2', [2, 3, 8, 9]],
  ['R3C6', [1, 6, 8, 9]],
  ['R5C8', [1, 3, 5, 9]],
];

return [
  new Shape('9x9'),
  new EqualSum(...segments),
  new Whisper(5, ...green),
  ...circles.map(([tl, vals]) => new Quad(tl, ...vals)),
];
