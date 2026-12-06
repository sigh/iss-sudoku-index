// Title: sudoquartet
// Author: Wypman
// Video: https://www.youtube.com/watch?v=1ZR6GmLE9IQ
// Source: https://sudokupad.app/nhgbbb9rdn

// Four 9x9 Sudoku grids arranged 2x2 on an 18x18 Raw board (TL, TR, BL, BR),
// each with standard 3x3 boxes and digits 1-9.
// Rules encoded:
// - Normal 9x9 Sudoku rules within each of the four marked 9x9 quadrants.
// - Gray lines (8): palindromes reading the same forwards and backwards.
// - Blue lines (11): region sum lines split by 3x3 box borders into equal-sum
//   segments (independent sum per line). On a Raw grid, RegionSumLine has no
//   built-in boxes, so each blue line is split by 3x3 box into EqualSum.
// - Cages (12): sum to the given total; digits cannot repeat within a single
//   9x9 grid, and may repeat across different 9x9 grids.
// - Black dots with X in {2, 3, 4} (42): adjacent cells in a 1:X ratio
//   (no negative constraint).

const shape = new Shape('18x18', 9, 'Raw');
const cell = ([r, c]) => makeCellId(r, c);
const boxKey = ([r, c]) => `${Math.floor((r - 1) / 3)},${Math.floor((c - 1) / 3)}`;
const quadrantKey = ([r, c]) => `${r <= 9 ? 0 : 1},${c <= 9 ? 0 : 1}`;

// Normal 9x9 Sudoku houses (rows, columns, 3x3 boxes) for each quadrant.
const QUADRANT_ORIGINS = [[1, 1], [1, 10], [10, 1], [10, 10]];
const sudokuHouses = QUADRANT_ORIGINS.flatMap(([r0, c0]) =>
  Array.from({length: 9}, (_, i) => {
    const row = Array.from({length: 9}, (_, j) => makeCellId(r0 + i, c0 + j));
    const col = Array.from({length: 9}, (_, j) => makeCellId(r0 + j, c0 + i));
    const box = Array.from({length: 9}, (_, j) => makeCellId(
      r0 + 3 * Math.floor(i / 3) + Math.floor(j / 3),
      c0 + 3 * (i % 3) + (j % 3),
    ));
    return [row, col, box].map(h => new AllDifferent(...h));
  }).flat(),
);

// Cages (12), drawn as [total, [[row, col], ...]].
const CAGE_SPECS = [
  [25, [[5, 2], [5, 3], [5, 4], [6, 4], [7, 4]]],
  [10, [[16, 17], [17, 17]]],
  [16, [[3, 4], [3, 5], [4, 5]]],
  [10, [[11, 16], [11, 17], [12, 17], [13, 17]]],
  [12, [[4, 12], [5, 12], [6, 12]]],
  [10, [[12, 6], [13, 6]]],
  [10, [[2, 12], [2, 13]]],
  [12, [[12, 3], [12, 4], [13, 3], [13, 4]]],
  [52, [
    [8, 8], [8, 9], [8, 10], [8, 11],
    [9, 8], [9, 11], [10, 8], [10, 11],
    [11, 8], [11, 9], [11, 10], [11, 11],
  ]],
  [18, [[3, 9], [3, 10], [4, 9], [4, 10]]],
  [24, [[8, 15], [9, 15], [10, 15], [10, 16]]],
  [25, [[14, 9], [14, 10], [15, 9], [15, 10]]],
];

// Single-grid cages use Cage (sum + distinct). Cross-grid cages use Sum (repeats
// allowed across grids); within each quadrant, every cross-grid cage's subset
// already lies inside a single box or line of that quadrant.
const cages = CAGE_SPECS.map(([total, coords]) => {
  const quads = new Set(coords.map(quadrantKey));
  const ids = coords.map(cell);
  return quads.size === 1 ? new Cage(total, ...ids) : new Sum(total, ...ids);
});

// Expand straight or 45-degree diagonal polyline waypoints into cell coords.
const expandWaypoints = (waypoints) => waypoints.flatMap((pt, idx) => {
  if (idx === waypoints.length - 1) return idx === 0 ? [pt] : [];
  const [r0, c0] = pt;
  const [r1, c1] = waypoints[idx + 1];
  const dr = Math.sign(r1 - r0);
  const dc = Math.sign(c1 - c0);
  const steps = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
  const start = idx === 0 ? 0 : 1;
  return Array.from({length: steps - start + 1}, (_, k) => [
    r0 + dr * (start + k),
    c0 + dc * (start + k),
  ]);
});

// Gray palindrome lines (8), drawn as polyline waypoints in 1-based [row, col].
const PALINDROME_WAYPOINTS = [
  [[1, 1], [18, 18]],
  [[8, 1], [8, 3], [7, 4], [7, 6]],
  [[4, 12], [6, 12], [7, 11], [9, 11], [12, 14], [11, 15], [11, 17]],
  [[18, 13], [16, 13], [15, 12], [15, 10], [16, 9], [16, 7], [15, 6], [13, 6]],
  [[2, 10], [3, 11], [4, 10], [5, 11]],
  [[7, 15], [8, 16]],
  [[8, 5], [12, 1]],
  [[17, 1], [16, 1], [15, 2], [13, 2]],
];

const palindromes = PALINDROME_WAYPOINTS.map(
  wp => new Palindrome(...expandWaypoints(wp).map(cell)),
);

// Blue region sum lines (11), drawn as polyline waypoints in 1-based [row, col].
// The last line is a closed octagonal loop around the center; its repeated end
// waypoint is dropped and the cycle is rotated to a 3x3 box boundary before
// splitting into contiguous box segments.
const REGION_SUM_WAYPOINTS = [
  [[5, 2], [2, 5]],
  [[5, 7], [1, 11]],
  [[11, 18], [11, 15], [10, 14], [8, 14], [7, 15], [7, 18]],
  [[18, 18], [14, 18]],
  [[14, 13], [17, 13]],
  [[2, 13], [2, 14], [3, 15], [5, 15]],
  [[5, 18], [3, 16]],
  [[16, 9], [16, 4]],
  [[12, 1], [12, 3], [13, 4], [13, 5]],
  [[8, 8], [9, 7], [10, 8], [11, 7]],
  [[8, 6], [12, 6], [13, 7], [13, 12], [12, 13], [7, 13], [6, 12], [6, 7], [7, 6], [8, 6]],
];

const splitBoxSegments = (coords) => {
  const isClosed = coords.length > 1
    && coords[0][0] === coords[coords.length - 1][0]
    && coords[0][1] === coords[coords.length - 1][1];
  const base = isClosed ? coords.slice(0, -1) : coords;
  const rot = isClosed
    ? base.findIndex((pt, i) => boxKey(pt) !== boxKey(base[(i - 1 + base.length) % base.length]))
    : 0;
  const ordered = rot > 0 ? [...base.slice(rot), ...base.slice(0, rot)] : base;
  return ordered.reduce((segs, pt) => {
    const bk = boxKey(pt);
    const last = segs[segs.length - 1];
    if (!last || last.bk !== bk) return [...segs, {bk, cells: [cell(pt)]}];
    return [...segs.slice(0, -1), {bk, cells: [...last.cells, cell(pt)]}];
  }, []).map(s => s.cells);
};

const regionSumLines = REGION_SUM_WAYPOINTS.map(
  wp => new EqualSum(...splitBoxSegments(expandWaypoints(wp))),
);

// Black ratio dots (42), drawn as [ratio, [r1, c1], [r2, c2]].
const RATIO_DOTS = [
  [2, [7, 1], [7, 2]],
  [2, [7, 2], [7, 3]],
  [2, [7, 3], [7, 4]],
  [3, [6, 4], [7, 4]],
  [3, [5, 4], [6, 4]],
  [2, [5, 2], [5, 3]],
  [4, [4, 2], [5, 2]],
  [2, [3, 2], [4, 2]],
  [4, [3, 1], [3, 2]],
  [2, [2, 1], [3, 1]],
  [3, [2, 1], [2, 2]],
  [2, [16, 16], [16, 17]],
  [2, [2, 2], [2, 3]],
  [3, [1, 3], [2, 3]],
  [4, [15, 16], [16, 16]],
  [3, [15, 15], [15, 16]],
  [4, [8, 8], [8, 9]],
  [2, [8, 9], [9, 9]],
  [3, [2, 7], [3, 7]],
  [2, [1, 5], [1, 6]],
  [2, [1, 8], [1, 9]],
  [2, [1, 9], [1, 10]],
  [2, [8, 1], [8, 2]],
  [2, [15, 18], [16, 18]],
  [3, [12, 18], [13, 18]],
  [2, [6, 9], [6, 10]],
  [3, [11, 9], [11, 10]],
  [2, [11, 10], [12, 10]],
  [3, [14, 11], [14, 12]],
  [3, [14, 12], [15, 12]],
  [2, [9, 14], [10, 14]],
  [2, [8, 14], [9, 14]],
  [3, [5, 15], [6, 15]],
  [2, [4, 14], [4, 15]],
  [2, [4, 14], [5, 14]],
  [2, [4, 15], [4, 16]],
  [2, [11, 9], [12, 9]],
  [2, [10, 3], [10, 4]],
  [2, [16, 5], [17, 5]],
  [2, [17, 6], [17, 7]],
  [3, [13, 5], [14, 5]],
  [2, [16, 2], [16, 3]],
];

// Predicate for 1:X ratio between adjacent cells (used for X = 3 and X = 4;
// X = 2 uses built-in BlackDot).
const ratioKeys = {
  3: Pair.fnToKey((a, b) => a === 3 * b || b === 3 * a, shape),
  4: Pair.fnToKey((a, b) => a === 4 * b || b === 4 * a, shape),
};

const ratioDots = RATIO_DOTS.map(([x, p1, p2]) => (
  x === 2
    ? new BlackDot(cell(p1), cell(p2))
    : new Pair(ratioKeys[x], `Ratio ${x}`, cell(p1), cell(p2))
));

return [
  shape,
  ...sudokuHouses,
  ...cages,
  ...palindromes,
  ...regionSumLines,
  ...ratioDots,
];
