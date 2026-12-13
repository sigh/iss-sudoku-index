// Title: ...What?
// Author: Michael Lefkowitz
// Video: https://www.youtube.com/watch?v=_tm99RRNwh0
// Source: https://sudokupad.app/yiaonocy5d

// Rules:
// - Normal 6x6 sudoku rules apply.
// - Each digit in a circle indicates how many times that digit appears in a
//   circle in the puzzle (covering all 7 drawn circles: 5 cell circles plus
//   the printed 4 in the edge circle and 3, 4, 4, 3 in the corner circle).
// - Digits strictly never appear more than once in a cage (the cage holds
//   R5C1-R5C4 plus the printed digits 1 and 6 of "16" inside R5C1).
// - Cells separated by an X sum to 10 (R4C3-R4C4). Not all possible Xs are
//   given (at least one unmarked orthogonal pair also sums to 10).
// - Grey lines are palindromes (both the 7-cell line and the 4-cell line).
// - Those are all the rules.

const shape = new Shape('6x6');
const graph = cellGraph(shape);

// Cell circles: white grey-bordered circles at R1C2 and R6C5, white
// black-bordered circles at R3C1 and R6C4, and grey filled circle at R4C5.
const cellCircles = ['R1C2', 'R3C1', 'R4C5', 'R6C4', 'R6C5'];

// Printed digits inside the corner circle at (R2C3,R2C4,R3C3,R3C4) and the
// black edge circle at (R5C6,R6C6).
const printedCircleValues = [3, 4, 4, 3, 4];
const printedCircles = new Var('C', 'printed circle digits', printedCircleValues.length);

// Dashed cage in Row 5 with printed "16" in the top-left of R5C1.
const cageCells = ['R5C1', 'R5C2', 'R5C3', 'R5C4'];
const printedCageValues = [1, 6];
const printedCage = new Var('K', 'printed cage digits', printedCageValues.length);

// Grey X formed by crossed 45/315-degree bars on the R4C3/R4C4 border.
const xEdge = ['R4C3', 'R4C4'];
const unmarkedAdjPairs = graph.cells().flatMap((a) =>
  graph.neighbours(a)
    .filter((b) => a < b && !(a === xEdge[0] && b === xEdge[1]))
    .map((b) => [a, b]),
);

// Grey lines: thin #aaaf 7-cell line and overlaid #aaaf/#cccf 4-cell line.
const greyLines = [
  ['R6C5', 'R5C5', 'R4C4', 'R4C3', 'R3C2', 'R2C2', 'R1C2'],
  ['R4C5', 'R3C5', 'R2C6', 'R1C6'],
];

return [
  shape,
  printedCircles,
  printedCage,

  // Pin auxiliary Vars to the printed circle and cage digits.
  ...printedCircles.cells().map((c, i) => new Given(c, printedCircleValues[i])),
  ...printedCage.cells().map((c, i) => new Given(c, printedCageValues[i])),

  // Counting circles across all 10 digits inside drawn circles.
  new CountingCircles(...cellCircles, ...printedCircles.cells()),

  // Cage strict no-repeat including printed "1" and "6".
  new AllDifferent(...cageCells, ...printedCage.cells()),

  // Given X and literal "Not all possible Xs are given" existential clause.
  new X(...xEdge),
  new Or(unmarkedAdjPairs.map(([a, b]) => new X(a, b))),

  // Grey palindrome lines.
  ...greyLines.map((line) => new Palindrome(...line)),
];
