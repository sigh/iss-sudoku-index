// Title: Gray Lines, Gray Fog
// Author: HazelTheColor
// Video: https://www.youtube.com/watch?v=2kptDBA1uYQ
// Source: https://sudokupad.app/imdfbcclni

// Standard 9x9 sudoku rules apply (Shape('9x9') enforces rows, columns, and
// 3x3 boxes). Drawn gray lines with one circle and a plain other end are
// thermometers (strictly increasing from the circle); with one circle and a
// chevron arrowhead on the other end are arrows (arm sums to the circle); with
// circles at both ends are between-lines (interior digits strictly between the
// endpoint circles). All 17 circles (15 overlays and 2 identically styled
// standalone underlays at R1C3 and R1C9) form one CountingCircles set. The
// inequality sign between R8C2 and R9C2 points up at the smaller digit.
// Fog/reveal mechanics are solving UI and not encoded. The rules' remarks that
// lines move orthogonally, have at least one circle endpoint, and do not share
// cells already hold of the drawn clues.

// Gray lines with one circle and no arrowhead (from drawn lines #0, #6, #9, #10).
// Lines #0 and #9 are drawn tip-first and reversed here to start at the circle.
const thermos = [
  new Thermo('R6C3', 'R6C4', 'R5C4', 'R4C4', 'R4C5', 'R4C6', 'R5C6', 'R6C6', 'R7C6'),
  new Thermo('R1C6', 'R1C7', 'R2C7'),
  new Thermo('R9C3', 'R8C3', 'R7C3', 'R7C4'),
  new Thermo('R5C2', 'R4C2', 'R4C1', 'R3C1'),
];

// Gray lines with one circle and a chevron arrowhead (from drawn lines #1+#2,
// #4+#5, #7+#8). Line #1 is drawn tip-first and reversed to start at R3C9.
const arrows = [
  new Arrow('R3C9', 'R4C9', 'R4C8', 'R4C7', 'R3C7'),
  new Arrow('R2C4', 'R2C5', 'R1C5'),
  new Arrow('R9C5', 'R9C6', 'R9C7', 'R9C8'),
];

// Gray line with circles at both ends (from drawn line #3).
const betweenLines = [
  new Between('R8C8', 'R7C8', 'R6C8', 'R5C8'),
];

// All 17 white #aaaf-bordered 0.82x0.82 circles: 15 overlays (9 on line ends,
// 6 standalone) plus 2 identically styled standalone underlays (R1C3, R1C9).
const countingCircles = [
  new CountingCircles(
    'R1C3', 'R1C6', 'R1C9', 'R2C1', 'R2C4', 'R3C2', 'R3C9',
    'R5C2', 'R5C8', 'R6C3', 'R6C7', 'R7C1', 'R7C7', 'R7C9',
    'R8C8', 'R9C3', 'R9C5',
  ),
];

// Lambda glyph at [8, 1.5] pointing up at R8C2, so R9C2 > R8C2.
const inequalities = [
  new GreaterThan('R9C2', 'R8C2'),
];

return [
  new Shape('9x9'),
  ...thermos,
  ...arrows,
  ...betweenLines,
  ...countingCircles,
  ...inequalities,
];
