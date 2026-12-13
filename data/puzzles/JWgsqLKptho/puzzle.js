// Title: Samurain
// Author: Unknown
// Video: https://www.youtube.com/watch?v=JWgsqLKptho
// Source: https://cracking-the-cryptic.web.app/sudoku/drm8J7hr62

// Rules (from the video's on-screen rules panel):
// - Only digits 1-9 may be placed in the 59 white squares; the 22 black
//   squares are blocked. No digit may repeat in any row or column. No 3x3
//   box uniqueness applies.
// - Within each row (left to right) and column (top to bottom), each maximal
//   contiguous run of white squares forms a base-10 integer entry. Each
//   outside clue gives the sum of all entries in its row or column.
//
// Model: a 9x9 Raw grid over 0-9 with black squares pinned to 0, white squares
// restricted to 1-9, AllDifferent on each row's and column's white squares,
// and weighted Sum constraints for the 18 outside clues.

const shape = new Shape('9x9', '0-9', 'Raw');
const graph = cellGraph(shape);

// 22 black squares from the drawn 1x1 black underlays.
const BLACK_CELLS = new Set([
  'R1C3', 'R1C5', 'R1C7',
  'R2C2', 'R2C9',
  'R3C4', 'R3C6', 'R3C8',
  'R4C1', 'R4C5',
  'R5C3', 'R5C7',
  'R6C5', 'R6C9',
  'R7C2', 'R7C4', 'R7C6',
  'R8C1', 'R8C8',
  'R9C3', 'R9C5', 'R9C7',
]);

// Outside row clues (left of R1..R9) from the drawn text overlays; R2 and R8
// match the video board (325856, 978128), without the source's '#' prefix.
const ROW_CLUES = [111, 325856, 146, 10168, 707, 6992, 277, 978128, 174];

// Outside column clues (above C1..C9) from the drawn text overlays.
const COL_CLUES = [844, 2467, 561, 857, 144, 1033, 1221, 2891, 1376];

const blackList = graph.cells().filter(cell => BLACK_CELLS.has(cell));
const whiteList = graph.cells().filter(cell => !BLACK_CELLS.has(cell));

const splitRuns = line => line.reduce((runs, cell) => {
  if (BLACK_CELLS.has(cell)) {
    if (runs.length && runs[runs.length - 1].length) runs.push([]);
  } else {
    if (!runs.length) runs.push([]);
    runs[runs.length - 1].push(cell);
  }
  return runs;
}, []).filter(run => run.length > 0);

const lineSpecs = [
  ...graph.rows().map((line, i) => ({
    total: ROW_CLUES[i],
    white: line.filter(cell => !BLACK_CELLS.has(cell)),
    runs: splitRuns(line),
  })),
  ...graph.columns().map((line, i) => ({
    total: COL_CLUES[i],
    white: line.filter(cell => !BLACK_CELLS.has(cell)),
    runs: splitRuns(line),
  })),
];

// Sum caps coefficients at [-100, 100]. Lines whose longest entry has at most
// 3 digits encode as one Sum with place weights 1, 10, 100; lines with 4- or
// 6-digit entries split into base-100 chunks linked by carry Vars (0..9,
// where at most 4 entries can carry at most 3).
const carryCounts = lineSpecs.map(({ runs }) => {
  const maxLen = Math.max(...runs.map(r => r.length));
  return maxLen <= 3 ? 0 : Math.ceil(maxLen / 2) - 1;
});
const carryOffsets = carryCounts.reduce((acc, n) => {
  acc.push((acc.length ? acc[acc.length - 1] : 0) + n);
  return acc;
}, []);
const totalCarries = carryOffsets[carryOffsets.length - 1];
const carryVar = new Var('C', 'base-100 sum carries', totalCarries);

const entrySums = lineSpecs.flatMap(({ total, runs }, idx) => {
  const maxLen = Math.max(...runs.map(r => r.length));
  if (maxLen <= 3) {
    const terms = runs.flatMap(run => run.map((cell, i) => {
      const weight = 10 ** (run.length - 1 - i);
      return weight === 1 ? cell : [cell, weight];
    }));
    return [new Sum(total, ...terms)];
  }

  const numChunks = Math.ceil(maxLen / 2);
  const startCarry = idx === 0 ? 0 : carryOffsets[idx - 1];
  const carries = Array.from(
    { length: numChunks - 1 },
    (_, j) => carryVar.cell(startCarry + j + 1),
  );

  return Array.from({ length: numChunks }, (_, j) => {
    const isTop = j === numChunks - 1;
    const chunkTotal = isTop
      ? Math.floor(total / 100 ** j)
      : Math.floor(total / 100 ** j) % 100;
    const terms = [
      ...(j > 0 ? [carries[j - 1]] : []),
      ...runs.flatMap(run => {
        const loIdx = run.length - 1 - 2 * j;
        const hiIdx = loIdx - 1;
        return [
          ...(hiIdx >= 0 ? [[run[hiIdx], 10]] : []),
          ...(loIdx >= 0 ? [run[loIdx]] : []),
        ];
      }),
      ...(!isTop ? [[carries[j], -100]] : []),
    ];
    return new Sum(chunkTotal, ...terms);
  });
});

return [
  shape,
  carryVar,
  // Pin black squares to 0 and restrict white squares to 1-9.
  new Replicate(
    [new Given(blackList[0], 0)],
    Replicate.encodeTargetCells(blackList, blackList[0], graph),
    blackList[0],
  ),
  new Replicate(
    [new Given(whiteList[0], 1, 2, 3, 4, 5, 6, 7, 8, 9)],
    Replicate.encodeTargetCells(whiteList, whiteList[0], graph),
    whiteList[0],
  ),
  // No digit repeats in any row or column.
  ...lineSpecs.map(({ white }) => new AllDifferent(...white)),
  // Outside entry sums.
  ...entrySums,
];
