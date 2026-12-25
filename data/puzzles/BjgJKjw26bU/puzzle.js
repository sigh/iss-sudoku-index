// Title: Numb
// Author: ThePedallingPianist
// Video: https://www.youtube.com/watch?v=BjgJKjw26bU
// Source: https://sudokupad.app/nhg3ob4wwe

// Rules:
// - Chaos Construction: divide the 6x6 grid into four orthogonally connected
//   regions of 9 cells each; fill each cell with a digit from 1-9 with no
//   repeats in any row, column, or region (no standard 2x3 boxes).
// - Number Pad Construction: each digit except 5 corresponds to a direction on
//   a 1-2-3-top number pad, fixed by the rules' worked example ("every 3 must
//   have, and share a region with, a cell immediately North East from itself")
//   and the eight blue compass badges drawn around the grid: 1=NW, 2=N, 3=NE,
//   4=W, 6=E, 7=SW, 8=S, 9=SE. The immediately adjacent cell in that direction
//   must exist and belong to the same region as the digit.
// - Region-border clues (all lie on borders between different regions): X sums
//   to 10, V sums to 5, and white dots are consecutive. No negative constraint
//   ("all clues given") is stated.

const shape = new Shape('6x6', 9);
const graph = cellGraph(shape);
const cc = graph.makeOverlay('CC');

// [digit, dRow, dCol] on the 1-2-3-top number pad; 5 is unconstrained.
const DIRECTIONS = [
  [1, -1, -1],
  [2, -1, 0],
  [3, -1, 1],
  [4, 0, -1],
  [6, 0, 1],
  [7, 1, -1],
  [8, 1, 0],
  [9, 1, 1],
];
const ALL_DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// Edge clues transcribed from the drawn border overlays.
const X_CLUES = [
  ['R2C3', 'R2C4'],
  ['R4C2', 'R5C2'],
  ['R6C2', 'R6C3'],
];
const V_CLUES = [
  ['R2C5', 'R2C6'],
];
const WHITE_DOTS = [
  ['R1C2', 'R1C3'],
  ['R1C2', 'R2C2'],
  ['R3C2', 'R4C2'],
  ['R4C5', 'R5C5'],
];

const domainRestrictions = graph.cells().flatMap(cell => {
  const { row, col } = parseCellId(cell);
  const allowed = [5, ...DIRECTIONS
    .filter(([, dr, dc]) => row + dr >= 1 && row + dr <= 6 && col + dc >= 1 && col + dc <= 6)
    .map(([digit]) => digit)]
    .sort((a, b) => a - b);
  return allowed.length < ALL_DIGITS.length ? [new Given(cell, ...allowed)] : [];
});

const directionLinks = graph.cells().flatMap(cell => {
  const { row, col } = parseCellId(cell);
  return DIRECTIONS.flatMap(([digit, dr, dc]) => {
    const targetRow = row + dr;
    const targetCol = col + dc;
    if (targetRow < 1 || targetRow > 6 || targetCol < 1 || targetCol > 6) return [];
    const target = makeCellId(targetRow, targetCol);
    // If `cell` holds `digit`, its region label must match `target`'s.
    return [new Or([
      new Given(cell, ...ALL_DIGITS.filter(v => v !== digit)),
      new SameValues(2, cc.at(cell), cc.at(target)),
    ])];
  });
});

const xConstraints = X_CLUES.flatMap(([a, b]) => [
  new X(a, b),
  new AllDifferent(...cc.at([a, b])),
]);

const vConstraints = V_CLUES.flatMap(([a, b]) => [
  new V(a, b),
  new AllDifferent(...cc.at([a, b])),
]);

const dotConstraints = WHITE_DOTS.flatMap(([a, b]) => [
  new WhiteDot(a, b),
  new AllDifferent(...cc.at([a, b])),
]);

return [
  shape,
  new NoBoxes(),
  new RegionSize(9),
  new ChaosConstruction(),
  ...domainRestrictions,
  ...directionLinks,
  ...xConstraints,
  ...vConstraints,
  ...dotConstraints,
];
