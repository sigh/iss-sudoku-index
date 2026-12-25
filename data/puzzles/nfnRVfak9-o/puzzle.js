// Title: Archer's Attack!
// Author: Scott Strosahl
// Video: https://www.youtube.com/watch?v=nfnRVfak9-o
// Source: https://sudokupad.app/juq2qfi6ns

// Rules: standard 9x9 Sudoku, killer cages (sum to top-left total, digits
// distinct), arrows (circle equals sum of attached arrow digits, repeats
// allowed), minimum cells (blue-gray, inward chevrons: smaller than all
// orthogonally adjacent cells), maximum cells (red-gray, outward chevrons:
// larger than all orthogonally adjacent cells). Omissions: none.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Killer cages from the drawn cage layer (10 three-cell cages).
const cages = [
  [8, 'R1C1', 'R1C2', 'R2C1'],
  [15, 'R2C3', 'R3C2', 'R3C3'],
  [10, 'R1C8', 'R1C9', 'R2C9'],
  [18, 'R2C7', 'R3C7', 'R3C8'],
  [17, 'R3C4', 'R3C5', 'R3C6'],
  [16, 'R7C2', 'R7C3', 'R8C3'],
  [9, 'R8C1', 'R9C1', 'R9C2'],
  [17, 'R7C7', 'R7C8', 'R8C7'],
  [20, 'R8C9', 'R9C8', 'R9C9'],
  [10, 'R7C4', 'R7C5', 'R7C6'],
].map(([sum, ...cells]) => new Cage(sum, ...cells));

// Arrows from the drawn circle overlays and arrow shafts (bulb first).
// R3C5->R5C3 shares R5C3 with R3C3->R6C3; R7C5->R6C6 shares R6C6 with R7C7->R5C5.
const arrows = [
  ['R3C7', 'R4C7', 'R5C7', 'R6C7'],
  ['R7C7', 'R6C6', 'R5C5'],
  ['R3C5', 'R4C4', 'R5C3'],
  ['R3C3', 'R4C3', 'R5C3', 'R6C3'],
  ['R7C3', 'R6C2', 'R5C1'],
  ['R7C5', 'R6C6'],
].map(cells => new Arrow(...cells));

// Maximum (red-gray, outward chevrons) and minimum (blue-gray, inward chevrons)
// cells from the cell underlays and chevron strokes.
const maximums = [
  'R1C1', 'R1C9', 'R3C3', 'R3C7',
  'R7C3', 'R7C7', 'R9C1', 'R9C9',
];
const minimums = ['R3C5', 'R7C5'];

const maxConstraints = maximums.flatMap(cell =>
  graph.neighbours(cell).map(n => new GreaterThan(cell, n))
);
const minConstraints = minimums.flatMap(cell =>
  graph.neighbours(cell).map(n => new GreaterThan(n, cell))
);

return [
  shape,
  ...cages,
  ...arrows,
  ...maxConstraints,
  ...minConstraints,
];
