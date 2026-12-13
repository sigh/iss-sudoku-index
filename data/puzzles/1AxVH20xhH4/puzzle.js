// Title: Even Odd Skyscraper Sudoku
// Author: Rishi Puri ("The Wizard")
// Video: https://www.youtube.com/watch?v=1AxVH20xhH4
// Source: https://cracking-the-cryptic.web.app/sudoku/fJbnN63gBJ

// Rules (from the video's rules panel; the four solid-black frame corners are decorative):
// - Normal 9x9 sudoku rules apply.
// - Each digit represents the height of a skyscraper; the 36 border cells outside the 9x9 grid
//   indicate the number of skyscrapers seen from that direction.
// - Shaded cells contain only even digits (2, 4, 6, 8); unshaded cells contain only odd digits
//   (1, 3, 5, 7, 9). This applies both inside the 9x9 grid and on the 36-cell border ring.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// 3 anti-diagonal givens drawn inside the 9x9 active grid (canvas R5C7, R6C6, R7C5).
const givenValues = new Map([
  ['R4C6', 9],
  ['R5C5', 5],
  ['R6C4', 6],
]);

// 36 interior grey (#cfcfcf) 1x1 underlays inside the 9x9 active grid.
const shadedInterior = new Set([
  'R1C1', 'R1C3', 'R1C5', 'R1C6',
  'R2C5', 'R2C7', 'R2C8', 'R2C9',
  'R3C1', 'R3C3', 'R3C5', 'R3C8',
  'R4C4', 'R4C7', 'R4C8', 'R4C9',
  'R5C2', 'R5C4', 'R5C6', 'R5C8',
  'R6C1', 'R6C2', 'R6C3', 'R6C4',
  'R7C2', 'R7C3', 'R7C7', 'R7C9',
  'R8C1', 'R8C4', 'R8C5', 'R8C6',
  'R9C2', 'R9C6', 'R9C7', 'R9C9',
]);

// Border ring shading from the 16 border #cfcfcf underlays:
// rows 2, 4, 6, 8 are shaded on both left and right; cols 2, 4, 6, 8 on both top and bottom.
const shadedBorderRows = new Set([2, 4, 6, 8]);
const shadedBorderCols = new Set([2, 4, 6, 8]);

// Tracks tallest skyscraper seen so far (max, 0..9) and running visibility count mod 2 (parity, 0..1).
// Accepts iff the total visible skyscraper count has targetParity (0 = even, 1 = odd).
const skyscraperParitySpec = (targetParity) => NFA.encodeSpec({
  startState: { max: 0, parity: 0 },
  transition: ({ max, parity }, value) => (
    value > max
      ? { max: value, parity: parity ^ 1 }
      : { max, parity }
  ),
  accept: ({ parity }) => parity === targetParity,
}, shape);

const evenSkyscraper = skyscraperParitySpec(0);
const oddSkyscraper = skyscraperParitySpec(1);

const givens = [...givenValues.entries()].map(([cell, value]) => new Given(cell, value));

const interiorParity = graph.cells()
  .filter((cell) => !givenValues.has(cell))
  .map((cell) => (
    shadedInterior.has(cell)
      ? new Given(cell, 2, 4, 6, 8)
      : new Given(cell, 1, 3, 5, 7, 9)
  ));

const rowSkyscrapers = Array.from({ length: 9 }, (_, i) => i + 1).flatMap((r) => {
  const cells = Array.from({ length: 9 }, (_, j) => makeCellId(r, j + 1));
  const spec = shadedBorderRows.has(r) ? evenSkyscraper : oddSkyscraper;
  const label = shadedBorderRows.has(r) ? 'evenSkyscraper' : 'oddSkyscraper';
  return [
    new NFA(spec, label, cells),
    new NFA(spec, label, [...cells].reverse()),
  ];
});

const colSkyscrapers = Array.from({ length: 9 }, (_, i) => i + 1).flatMap((c) => {
  const cells = Array.from({ length: 9 }, (_, j) => makeCellId(j + 1, c));
  const spec = shadedBorderCols.has(c) ? evenSkyscraper : oddSkyscraper;
  const label = shadedBorderCols.has(c) ? 'evenSkyscraper' : 'oddSkyscraper';
  return [
    new NFA(spec, label, cells),
    new NFA(spec, label, [...cells].reverse()),
  ];
});

return [
  shape,
  ...givens,
  ...interiorParity,
  ...rowSkyscrapers,
  ...colSkyscrapers,
];
