// Title: Event Horizon
// Author: Michael Lefkowitz
// Video: https://www.youtube.com/watch?v=gBXJpnHyZfE
// Source: https://sudokupad.app/giuk6t4rfg

// Encoded rules:
// - Normal 9x9 Sudoku rules apply.
// - Box 5 (R4C4-R6C6, the black dot) doubles each digit's value for value sums.
// - All 3 Little Killer diagonals (each summing to 30 in values).
// - The 3 unobstructed Killer cages outside Box 5 (totals 20, 20, 10).
//
// Omitted rules (occluded behind the opaque black disc over Box 5; hidden
// geometry and connectivity are absent from the source):
// - Killer cage R2C5,R3C5 (total 70): continues under the black disc into Box 5.
// - Killer cage R4C2,R4C3,R4C4 (total 20): R4C4's Box-5 edges are hidden under
//   the black disc, leaving open whether it ends at R4C4 or adds R4C5/R5C4.
// - Unlabelled Killer cages R6C6,R6C7,R6C8 and R7C5,R8C5: their Box-5 edges
//   and upper-left corners are hidden under the black disc.
// - Pink Renban line(s): strokes R6C2-R7C3-R7C4 and R2C5-R3C6-R4C6 both end
//   under the black disc, leaving their Box-5 cells and connectivity unknown.

const shape = new Shape('9x9');
const geometry = cellGeometry(shape);

// Box 5 cells have doubled values per the black-dot rule.
const isBox5 = (cell) => {
  const { row, col } = parseCellId(cell);
  return row >= 4 && row <= 6 && col >= 4 && col <= 6;
};
const weightedCell = (cell) => (isBox5(cell) ? [cell, 2] : cell);

// Unobstructed Killer cages from the drawn cage borders outside Box 5.
const visibleCages = [
  new Cage(20, 'R8C1', 'R8C2', 'R9C1'),
  new Cage(20, 'R1C2', 'R2C1', 'R2C2'),
  new Cage(10, 'R1C8', 'R2C8', 'R2C9'),
];

// Little Killer diagonals from the three top-edge 30 arrows.
// Diagonals crossing Box 5 use weighted Sum to double Box 5 digits.
const diagFromR1C9 = [
  'R1C9', 'R2C8', 'R3C7', 'R4C6', 'R5C5', 'R6C4', 'R7C3', 'R8C2', 'R9C1',
];
const diagFromR1C6 = ['R1C6', 'R2C5', 'R3C4', 'R4C3', 'R5C2', 'R6C1'];
const diagFromR1C2 = [
  'R1C2', 'R2C3', 'R3C4', 'R4C5', 'R5C6', 'R6C7', 'R7C8', 'R8C9',
];

const littleKillers = [
  new Sum(30, ...diagFromR1C9.map(weightedCell)),
  LittleKiller.fromCells(30, diagFromR1C6, geometry),
  new Sum(30, ...diagFromR1C2.map(weightedCell)),
];

return [
  shape,
  ...visibleCages,
  ...littleKillers,
];
