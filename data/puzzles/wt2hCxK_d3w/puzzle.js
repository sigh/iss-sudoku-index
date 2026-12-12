// Title: Where Have All the Good Men Gone?
// Author: Bonnie Tyler (Not That One)
// Video: https://www.youtube.com/watch?v=wt2hCxK_d3w
// Source: https://sudokupad.app/5p2dihx794

// Rules:
// - Normal 9x9 Sudoku rules apply.
// - Killer cages: digits in a cage do not repeat and sum to the given total,
//   if any; all cages are 3 cells and sum to at least 20 (so 20..24).
// - White Kropki dots: separated digits are consecutive.
// - Black Kropki dots: separated digits are in a 1:2 ratio.
// - Partial Anti-Knight: low digits (1, 2, 3, 4) cannot repeat a chess
//   knight's move away; higher digits are unrestricted.
// (Dynamic fog is UI-only reveal behaviour and does not constrain the grid.)

const shape = new Shape('9x9');
const graph = cellGraph('9x9');

// Killer cages from the drawn cage definitions (2 totalled, 4 untotalled 3-cell cages).
const totalledCages = [
  [24, ['R3C5', 'R3C6', 'R4C5']],
  [24, ['R6C4', 'R6C5', 'R7C4']],
];
const minSumCages = [
  ['R4C7', 'R5C6', 'R5C7'],
  ['R2C6', 'R2C7', 'R2C8'],
  ['R7C3', 'R8C2', 'R8C3'],
  ['R7C7', 'R7C8', 'R8C8'],
];

// One slack Var per untotalled cage: sum(cells) + slack = 25 with slack in 1..5
// encodes 20 <= sum(cells) <= 24 (the feasible sums for 3 distinct digits >= 20).
const cageSlacks = new Var('S', 'untotalled cage sum slack', minSumCages.length);

// White Kropki dots from the white rounded edge overlays.
const whiteDots = [
  ['R2C1', 'R2C2'],
  ['R2C6', 'R3C6'],
  ['R2C8', 'R3C8'],
  ['R4C7', 'R5C7'],
  ['R5C5', 'R5C6'],
  ['R6C3', 'R7C3'],
  ['R7C4', 'R8C4'],
  ['R7C5', 'R8C5'],
  ['R8C5', 'R9C5'],
  ['R8C8', 'R9C8'],
];

// Black Kropki dots from the black rounded edge overlays.
const blackDots = [
  ['R1C5', 'R1C6'],
  ['R2C7', 'R3C7'],
  ['R4C5', 'R4C6'],
  ['R7C4', 'R7C5'],
  ['R6C1', 'R7C1'],
];

// Partial Anti-Knight: reject equal digits when both are in 1..4; higher digits may repeat.
const lowAntiKnightKey = Pair.fnToKey((a, b) => a !== b || a > 4, shape);
const knightOffsets = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
];
const partialAntiKnight = knightOffsets.map(([dr, dc]) => {
  const targets = graph.cells().filter(cell => graph.step(cell, dr, dc) !== null);
  const origin = targets[0];
  const partner = graph.step(origin, dr, dc);
  return new Replicate(
    [new Pair(lowAntiKnightKey, 'low anti-knight', origin, partner)],
    Replicate.encodeTargetCells(targets, origin, graph),
    origin,
  );
});

return [
  shape,
  // Given digit from the puzzle grid.
  new Given('R5C5', 5),
  ...totalledCages.map(([total, cells]) => new Cage(total, ...cells)),
  cageSlacks,
  ...minSumCages.flatMap((cells, i) => [
    new Cage(0, ...cells),
    new Given(cageSlacks.cell(i + 1), 1, 2, 3, 4, 5),
    new Sum(25, ...cells, cageSlacks.cell(i + 1)),
  ]),
  ...whiteDots.map(cells => new WhiteDot(...cells)),
  ...blackDots.map(cells => new BlackDot(...cells)),
  ...partialAntiKnight,
];
