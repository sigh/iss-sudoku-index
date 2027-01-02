// Title: Fox of Wax
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=oQO_WvtateY
// Source: https://sudokupad.app/th13r028s2

// Rules encoded:
// - Normal 9x9 sudoku (digits 1-9 in every row, column, and 3x3 box).
// - Fog of war is UI-only and omitted from the final-grid constraints.
// - One X cell per row, column, and 3x3 box; no two X cells contain the same digit.
// - If two digits in the same row or column are both orthogonal neighbours to the X
//   in that row or column, they sum to 10.
// - Adjacent digits along each green line differ by at least 5 (7 strokes, 19 edges).
// - Black dot between R5C3 and R6C3: one digit is double the other (no negative constraint).

const shape = new Shape('9x9');

// X column var holds the column index (1..9) of the X in each row.
// X digit var holds the digit placed in each row's X cell.
const xColVar = new Var('X', 'X column per row', 9);
const xDigitVar = new Var('D', 'X digit per row', 9);
const xCols = xColVar.cells();
const xDigits = xDigitVar.cells();

// One X per box: within each 3-row band, the three X columns must occupy
// distinct 3-column chutes {1,2,3}, {4,5,6}, {7,8,9}.
const diffChute = Pair.fnToKey(
  (a, b) => Math.floor((a - 1) / 3) !== Math.floor((b - 1) / 3),
  shape,
);
const boxConstraints = [];
for (const bandStart of [0, 3, 6]) {
  boxConstraints.push(
    new Pair(diffChute, 'different box chute', xCols[bandStart], xCols[bandStart + 1]),
    new Pair(diffChute, 'different box chute', xCols[bandStart], xCols[bandStart + 2]),
    new Pair(diffChute, 'different box chute', xCols[bandStart + 1], xCols[bandStart + 2]),
  );
}

// Link each row's X column to its digit and enforce the orthogonal-neighbour
// sum-to-10 rule whenever both neighbours in the row or column exist.
const xPlacementRules = Array.from({ length: 9 }, (_, ri) => {
  const r = ri + 1;
  return new Or(
    Array.from({ length: 9 }, (_, ci) => {
      const c = ci + 1;
      const parts = [
        new Given(xCols[ri], c),
        new SameValues(2, xDigits[ri], makeCellId(r, c)),
      ];
      if (c > 1 && c < 9) {
        parts.push(new Sum(10, makeCellId(r, c - 1), makeCellId(r, c + 1)));
      }
      if (r > 1 && r < 9) {
        parts.push(new Sum(10, makeCellId(r - 1, c), makeCellId(r + 1, c)));
      }
      return new And(parts);
    }),
  );
});

// Green German Whisper lines (7 strokes, 19 edges) from the drawn #40e351ff layer.
// Matching white outline strokes cover the exact same 19 edges.
const whisperLines = [
  ['R8C4', 'R7C4', 'R6C5', 'R5C4', 'R4C5', 'R5C6', 'R6C7'],
  ['R3C6', 'R4C5', 'R3C4', 'R2C4'],
  ['R6C4', 'R5C3', 'R4C4', 'R3C3'],
  ['R3C7', 'R4C6', 'R5C7'],
  ['R9C6', 'R8C7', 'R7C6'],
  ['R8C7', 'R8C6'],
  ['R6C2', 'R5C1', 'R4C1'],
].map(cells => new Whisper(5, ...cells));

// Drawn black dot centered between R5C3 and R6C3.
const blackDots = [
  new BlackDot('R5C3', 'R6C3'),
];

return [
  shape,
  xColVar,
  xDigitVar,
  new AllDifferent(...xCols),
  new AllDifferent(...xDigits),
  ...boxConstraints,
  ...xPlacementRules,
  ...whisperLines,
  ...blackDots,
];
