// Title: Gemini
// Author: Christounet
// Video: https://www.youtube.com/watch?v=uQqqOmndIVI
// Source: https://sudokupad.app/6xlki7zd3x

// Two 9x9 Sudoku grids placed side by side on a 9x19 Raw canvas (left grid in
// columns 1-9, right grid in columns 11-19, unused gap column 10 pinned to 0).
// Rules:
// - Normal sudoku rules apply in both 9x9 grids (digits 1-9 per row, col, box).
// - In each grid, the 9 circles hold a complete set of digits 1-9.
// - Each pair of circles in matching positions holds the same digit.
// - For each circle pair, one grid's circle has value 2 * digit and the other
//   has value digit; which grid doubles each circle is deduced by the solver,
//   except R9C1 is fixed as the doubler in the left grid to break mirror
//   symmetry.
// - Digits cannot repeat in any cage.
// - Cell values in a labelled cage sum to its printed clue; matching unlabelled
//   cages in the two grids have equal value sums.

const shape = new Shape('9x19', '0-9', 'Raw');
const leftBonus = new Var('L', 'left circle doubler bonus', 9);
const rightBonus = new Var('R', 'right circle doubler bonus', 9);

const GRID_COL_OFFSETS = [0, 10];
const DIGITS = '1_2_3_4_5_6_7_8_9';

// Normal sudoku houses for both 9x9 grids; ContainExact also excludes 0 from
// all playable cells.
const houseConstraints = GRID_COL_OFFSETS.flatMap(colOffset => {
  const rows = Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => makeCellId(r + 1, colOffset + c + 1)));
  const cols = Array.from({ length: 9 }, (_, c) =>
    Array.from({ length: 9 }, (_, r) => makeCellId(r + 1, colOffset + c + 1)));
  const boxes = Array.from({ length: 9 }, (_, b) => {
    const br = 3 * Math.floor(b / 3);
    const bc = 3 * (b % 3);
    return Array.from({ length: 9 }, (_, k) =>
      makeCellId(br + Math.floor(k / 3) + 1, colOffset + bc + (k % 3) + 1));
  });
  return [...rows, ...cols, ...boxes].map(
    house => new ContainExact(DIGITS, ...house));
});

const gapConstraints = Array.from({ length: 9 }, (_, r) =>
  new Given(makeCellId(r + 1, 10), 0));

// Circle positions [row, col] in the left grid, from the 9 matching pairs of
// white circle underlays (right grid at col + 10).
const CIRCLES = [
  [1, 6], [2, 9], [3, 2], [4, 8], [5, 5], [6, 3], [7, 4], [8, 7], [9, 1],
];
const circleIndex = new Map(CIRCLES.map(([r, c], i) => [`${r},${c}`, i + 1]));

// Exactly one bonus in each (left, right) pair is 0. Combined with
// leftBonus + rightBonus = circleDigit (where digit >= 1), this restricts
// (leftBonus, rightBonus) to {(digit, 0), (0, digit)}.
const oneZeroKey = Pair.fnToKey((a, b) => (a === 0) !== (b === 0), shape);

const circleConstraints = [
  new ContainExact(DIGITS, ...CIRCLES.map(([r, c]) => makeCellId(r, c))),
  ...CIRCLES.flatMap(([r, c], i) => {
    const leftCell = makeCellId(r, c);
    const rightCell = makeCellId(r, c + 10);
    const vl = leftBonus.cell(i + 1);
    const vr = rightBonus.cell(i + 1);
    return [
      new SameValues(2, leftCell, rightCell),
      new EqualSum([vl, vr], [leftCell]),
      new Pair(oneZeroKey, 'one circle doubled', vl, vr),
    ];
  }),
  // Rules: R9C1's circle (index 9) is the doubler in the left grid, so its
  // right-grid counterpart R9C11 gets zero bonus.
  new Given(rightBonus.cell(9), 0),
];

// Cage definitions [totalOrNull, [[row, col], ...]] in the left grid, from the
// 13 matching pairs of dashed cage outlines and 7 pairs of sum text overlays
// (right grid at col + 10).
const CAGES = [
  [null, [[1, 2], [1, 3], [2, 2]]],
  [28, [[1, 6], [1, 7], [1, 8], [1, 9], [2, 9]]],
  [11, [[2, 7], [3, 7]]],
  [null, [[3, 1], [3, 2], [3, 3], [3, 4], [4, 1], [4, 2], [4, 4], [5, 4]]],
  [23, [[4, 5], [4, 6], [5, 5], [5, 6]]],
  [null, [[4, 7], [4, 8]]],
  [null, [[5, 8], [6, 8]]],
  [null, [[5, 9], [6, 9], [7, 9]]],
  [10, [[6, 2], [6, 3]]],
  [16, [[6, 4], [6, 5], [6, 6], [7, 4]]],
  [null, [[7, 5], [8, 3], [8, 4], [8, 5]]],
  [7, [[7, 7], [7, 8], [8, 7]]],
  [22, [[8, 1], [8, 2], [9, 1], [9, 2]]],
];

const cageConstraints = CAGES.flatMap(([total, coords]) => {
  const leftCells = coords.map(([r, c]) => makeCellId(r, c));
  const rightCells = coords.map(([r, c]) => makeCellId(r, c + 10));
  const bonusIndices = coords
    .map(([r, c]) => circleIndex.get(`${r},${c}`))
    .filter(idx => idx !== undefined);
  const leftBonuses = bonusIndices.map(idx => leftBonus.cell(idx));
  const rightBonuses = bonusIndices.map(idx => rightBonus.cell(idx));

  if (total !== null && bonusIndices.length === 0) {
    return [
      new Cage(total, ...leftCells),
      new Cage(total, ...rightCells),
    ];
  }

  const distinct = [
    new AllDifferent(...leftCells),
    new AllDifferent(...rightCells),
  ];
  if (total !== null) {
    return [
      ...distinct,
      new Sum(total, ...leftCells, ...leftBonuses),
      new Sum(total, ...rightCells, ...rightBonuses),
    ];
  }
  return [
    ...distinct,
    new EqualSum([...leftCells, ...leftBonuses], [...rightCells, ...rightBonuses]),
  ];
});

return [
  shape,
  leftBonus,
  rightBonus,
  ...houseConstraints,
  ...gapConstraints,
  ...circleConstraints,
  ...cageConstraints,
];
