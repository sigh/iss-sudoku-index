// Title: Look Around You
// Author: Alchemist
// Video: https://www.youtube.com/watch?v=UMsgT9XDO2s
// Source: https://sudokupad.app/toz5g0dvtt

// Rules:
// - Divide the 9x9 grid into nine orthogonally connected 9-cell regions;
//   digits 1-9 appear once each in every row, column, and region.
// - Each light green line is an index line starting from its diamond: the
//   digit in the Nth cell gives the position along the line where N appears.
// - Every cell on a line (including the diamond) counts how many of its
//   (up to 8) surrounding cells belong to the same region, excluding itself.
// - Each golden dot separates non-consecutive digits in different regions.
// Omissions: none.

const shape = new Shape('9x9');
const cc = cellGraph('9x9').makeOverlay('CC');

// Light green lines ordered from each line's diamond underlay (#8befb1).
const INDEX_LINES = [
  ['R7C9', 'R7C8', 'R6C7', 'R6C8', 'R5C8', 'R4C8', 'R3C8', 'R2C8'],
  ['R7C7', 'R8C6', 'R9C5', 'R9C4', 'R8C4', 'R8C3'],
  ['R6C4', 'R6C3', 'R7C2', 'R8C2'],
  ['R5C2', 'R4C3', 'R3C2', 'R2C2', 'R1C2', 'R1C3'],
];

// Golden edge dot pairs (#fee100 filled circles with black border).
const GOLDEN_DOTS = [
  ['R1C4', 'R2C4'],
  ['R4C5', 'R5C5'],
  ['R5C3', 'R6C3'],
];

// An index line of length L is an involution on 1..L: position pi holds pj
// iff position pj holds pi.
const indexLines = INDEX_LINES.flatMap(line => {
  const values = Array.from({ length: line.length }, (_, k) => k + 1);
  return [
    ...line.map(cell => new Given(cell, ...values)),
    ...line.flatMap((a, i) => line.slice(i + 1).map((b, offset) => {
      const pi = i + 1;
      const pj = pi + offset + 1;
      const key = Pair.fnToKey((x, y) => (x === pj) === (y === pi), shape);
      return new Pair(key, `Index_${pi}_${pj}`, a, b);
    })),
  ];
});

// offset 1 excludes the control cell itself from its 3x3 region count.
const chaosCounts = INDEX_LINES.flat().map(cell => new ChaosCount(cell, 1));

const nonConsecKey = Pair.fnToKey((x, y) => Math.abs(x - y) !== 1, shape);
const goldenDots = GOLDEN_DOTS.flatMap(([a, b]) => [
  new Pair(nonConsecKey, 'NonConsec', a, b),
  new AllDifferent(...cc.at([a, b])),
]);

return [
  shape,
  new ChaosConstruction(),
  new NoBoxes(),
  ...indexLines,
  ...chaosCounts,
  ...goldenDots,
];
