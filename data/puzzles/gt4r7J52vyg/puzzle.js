// Title: King of the Fill
// Author: Dorlir and ChinStrap
// Video: https://www.youtube.com/watch?v=gt4r7J52vyg
// Source: https://sudokupad.app/0m9eb8qrgf?setting-nogrid=true

// 10x10 grid of digits 0-9 with no row, column, or box uniqueness (Raw).
// Rules:
// - ISOFILL: Partition the grid into 10 orthogonally connected regions of 10
//   cells each, one uniform digit per region, with all digits 0-9 present.
//   Since 10 regions match 10 digits, each digit 0-9 forms exactly one
//   orthogonally connected region of size 10.
// - GREATEST LINES: On each of the 12 lines, exactly one cell is strictly
//   greater than the sum of any other two cells on that line.
// Omissions: none.

const shape = new Shape('10x10', '0-9', 'Raw');

const isofill = Array.from(
  { length: 10 },
  (_, d) => new ConnectedValues('', d, 10),
);

// Drawn data: the 12 sage-green (#9ab973ff) overlay polylines (each duplicated
// underneath by an identical white outline stroke), in 1-based [row, col].
// Diagonal segment [2,7]->[4,9] expands through [3,8].
const LINE_PATHS = [
  [[7, 1], [8, 1], [8, 2], [9, 2], [9, 3], [10, 3], [10, 4]],
  [[9, 1], [10, 1], [10, 2]],
  [[1, 9], [1, 10], [2, 10]],
  [[1, 7], [1, 8], [2, 8], [2, 9], [3, 9], [3, 10], [4, 10]],
  [[9, 10], [10, 10], [10, 9]],
  [[7, 10], [8, 10], [8, 9], [9, 9], [9, 8], [10, 8], [10, 7]],
  [[5, 10], [6, 10], [6, 9], [7, 9], [7, 8], [8, 8], [8, 7], [9, 7], [9, 6], [10, 6], [10, 5]],
  [[3, 1], [3, 2], [2, 2], [2, 3], [1, 3], [1, 4]],
  [[3, 3], [4, 3], [4, 2]],
  [[1, 6], [1, 5], [2, 4]],
  [[2, 7], [3, 8], [4, 9]],
  [[5, 9], [5, 8], [4, 7]],
];

// Tracks the top three values seen so far (m1 >= m2 >= m3, -1 when unset).
// Over digits 0..9, exactly one cell exceeds the sum of any other two iff
// m1 > m2 + m3: no smaller cell can beat m1 plus a non-negative digit, and a
// tied maximum fails m1 > m2 + m3. Rejecting m2 + m3 >= 9 early is exact
// because later cells never lower m2 + m3 and no digit exceeds 9.
const greatestLineSpec = NFA.encodeSpec({
  startState: { m1: -1, m2: -1, m3: -1 },
  transition: (state, value) => {
    let { m1, m2, m3 } = state;
    if (value >= m1) {
      m3 = m2;
      m2 = m1;
      m1 = value;
    } else if (value >= m2) {
      m3 = m2;
      m2 = value;
    } else if (value >= m3) {
      m3 = value;
    }
    if (m3 >= 0 && m2 + m3 >= 9) return undefined;
    return { m1, m2, m3 };
  },
  accept: ({ m1, m2, m3 }) => m3 >= 0 && m1 > m2 + m3,
}, shape);

const greatestLines = LINE_PATHS.map(
  (path) => new NFA(
    greatestLineSpec,
    'GL',
    ...path.map(([r, c]) => makeCellId(r, c)),
  ),
);

return [
  shape,
  ...isofill,
  ...greatestLines,
];
