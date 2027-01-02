// Title: Walking in Circles
// Author: PrissyP
// Video: https://www.youtube.com/watch?v=7Ldca9mSN5s
// Source: https://sudokupad.app/94nuhsoqly

// Rules encoded:
// - 6x6 Chaos Construction with digits 1-9: four orthogonally connected
//   regions of 9 cells each, no repeats in any row, column, or region (no boxes).
// - Double Arrows: interior cells sum to the two circled endpoints; both
//   circles share a region, and no interior cell shares that region.
// - Arrow: shaft cells sum to the bulb circle; no shaft cell shares the
//   bulb's region.
// - Cave clues: every circle gives the count of cells (including itself) in
//   its own region seen orthogonally in all four directions combined.
// Omissions: none.

const shape = new Shape('6x6', 9);
const cc = cellGraph(shape).makeOverlay('CC');

// 11 white circle overlays from the puzzle geometry.
const CIRCLE_CELLS = [
  'R1C1', 'R2C2',
  'R5C1', 'R5C2',
  'R4C4', 'R6C3',
  'R4C5', 'R6C6',
  'R3C6',
  'R1C6', 'R4C3',
];

// 4 gray line paths between paired circle overlays (endpoints are the circles).
const DOUBLE_ARROWS = [
  ['R1C1', 'R1C2', 'R1C3', 'R1C4', 'R2C4', 'R2C3', 'R2C2'],
  ['R5C1', 'R4C2', 'R5C2'],
  ['R4C4', 'R5C4', 'R6C3'],
  ['R4C5', 'R5C6', 'R6C6'],
];

// 1 arrow rooted at the R3C6 circle overlay.
const ARROWS = [
  { bulb: 'R3C6', arm: ['R3C5', 'R2C5'] },
];

// Double Arrow sum rules and associated region rules.
// Line cells may share regions with each other, so each is constrained only
// against the shared circle region.
const doubleArrowConstraints = DOUBLE_ARROWS.flatMap(path => {
  const start = path[0];
  const end = path[path.length - 1];
  const line = path.slice(1, -1);
  return [
    new DoubleArrow(...path),
    new SameValues(2, cc.at(start), cc.at(end)),
    ...line.map(cell => new AllDifferent(cc.at(start), cc.at(cell))),
  ];
});

// Arrow sum rule and associated region rule.
const arrowConstraints = ARROWS.flatMap(({ bulb, arm }) => [
  new Arrow(bulb, ...arm),
  ...arm.map(cell => new AllDifferent(cc.at(bulb), cc.at(cell))),
]);

// Omitting arms generates all four orthogonal rays; default offset 0 counts
// the circle cell itself once.
const caveConstraints = CIRCLE_CELLS.map(cell => new ChaosArrow(cell));

return [
  shape,
  new NoBoxes(),
  new RegionSize(9),
  new ChaosConstruction(),
  ...doubleArrowConstraints,
  ...arrowConstraints,
  ...caveConstraints,
];
