// Title: Partial Coded Killer
// Author: Scott Strosahl
// Video: https://www.youtube.com/watch?v=jayJVjqAS3k
// Source: https://cracking-the-cryptic.web.app/sudoku/j2gtNR4Mg4

// Rules: Normal killer sudoku rules apply (9x9 grid with digits 1-9 once per
// row, column, and 3x3 box; digits in each cage do not repeat and sum to the
// top-left total). Cage totals are coded in base 10 with letters A-F, each
// representing a unique digit 0-9 (no leading zero on two-digit totals).
// Even numbers within the cages are shaded (so within cages, shaded cells are
// even and unshaded cells are odd; cells outside cages have no parity rule).

// Value range widened to 0-9 so letter Vars can represent decimal digit 0
// (e.g. in two-digit totals); all 81 grid cells are restricted back to 1-9.
const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const letterVar = new Var('L', 'coded digits A-F', LETTERS.length);
const letterCell = Object.fromEntries(
  LETTERS.map((ch, i) => [ch, letterVar.cell(i + 1)]),
);

// 21 coded killer cages from the drawn cage definitions.
const CAGES = [
  { code: 'A', cells: ['R1C1', 'R1C2'] },
  { code: 'A', cells: ['R3C1', 'R3C2'] },
  { code: 'A', cells: ['R7C1', 'R8C1'] },
  { code: 'C', cells: ['R2C2', 'R2C3'] },
  { code: 'EC', cells: ['R1C5', 'R2C5', 'R2C6'] },
  { code: 'ED', cells: ['R1C7', 'R2C7', 'R3C7'] },
  { code: 'EA', cells: ['R1C8', 'R1C9'] },
  { code: 'C', cells: ['R2C8', 'R3C8'] },
  { code: 'EA', cells: ['R4C1', 'R5C1'] },
  { code: 'EE', cells: ['R4C3', 'R5C3'] },
  { code: 'B', cells: ['R4C5', 'R5C5'] },
  { code: 'ED', cells: ['R6C4', 'R6C5'] },
  { code: 'EB', cells: ['R4C6', 'R5C6', 'R5C7'] },
  { code: 'B', cells: ['R4C7', 'R4C8'] },
  { code: 'FE', cells: ['R6C7', 'R6C8', 'R5C8', 'R5C9', 'R6C9'] },
  { code: 'C', cells: ['R7C2', 'R7C3'] },
  { code: 'C', cells: ['R8C3', 'R8C4'] },
  { code: 'C', cells: ['R7C5', 'R8C5'] },
  { code: 'EC', cells: ['R7C6', 'R8C6', 'R9C6'] },
  { code: 'C', cells: ['R7C7', 'R7C8'] },
  { code: 'C', cells: ['R8C8', 'R8C9'] },
];

// 22 light-grey (#CFCFCF) shaded cells from the drawn underlays; all lie in cages.
const SHADED_CELLS = [
  'R1C1', 'R1C7', 'R1C8',
  'R2C2', 'R2C8',
  'R3C1',
  'R4C1', 'R4C8',
  'R5C3', 'R5C5', 'R5C9',
  'R6C4', 'R6C5', 'R6C9',
  'R7C1', 'R7C3', 'R7C5', 'R7C7',
  'R8C4', 'R8C6', 'R8C8',
  'R9C6',
];

const shadedSet = new Set(SHADED_CELLS);
const cageCellSet = new Set(CAGES.flatMap(({ cells }) => cells));
const unshadedCageCells = graph.cells().filter(
  cell => cageCellSet.has(cell) && !shadedSet.has(cell),
);

const gridDigits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const evenDigits = [2, 4, 6, 8];
const oddDigits = [1, 3, 5, 7, 9];

// Restrict playable grid cells back to 1-9 and apply in-cage even/odd parity.
const cellDomains = [
  graph.makeReplicate(new Given('R1C1', ...gridDigits)),
  graph.makeReplicate(new Given('R1C1', ...evenDigits), SHADED_CELLS),
  graph.makeReplicate(new Given('R1C1', ...oddDigits), unshadedCageCells),
];

// Multi-digit coded totals cannot start with 0.
const leadingLetters = [...new Set(
  CAGES.filter(({ code }) => code.length > 1).map(({ code }) => code[0]),
)];
const leadingNonZero = leadingLetters.map(
  ch => new Given(letterCell[ch], ...gridDigits),
);

// Encode each coded cage total: single-letter totals as EqualSum, two-letter
// base-10 totals as a linear Sum equation sum(cells) - value(code) = 0.
const codeTerms = code => {
  const coeffs = new Map();
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const place = 10 ** (code.length - 1 - i);
    coeffs.set(ch, (coeffs.get(ch) || 0) - place);
  }
  return [...coeffs.entries()].map(([ch, coeff]) => [letterCell[ch], coeff]);
};

const cageSums = CAGES.map(({ code, cells }) => (
  code.length === 1
    ? new EqualSum(cells, [letterCell[code]])
    : new Sum(0, ...cells, ...codeTerms(code))
));

const cageAllDiffs = CAGES.map(({ cells }) => new Cage(0, ...cells));

return [
  shape,
  letterVar,
  new AllDifferent(...letterVar.cells()),
  ...leadingNonZero,
  ...cellDomains,
  ...cageSums,
  ...cageAllDiffs,
];
