// Title: Find that Shape! Hidden Clone Sudoku
// Author: Unknown
// Video: https://www.youtube.com/watch?v=eeLmpQ3J_NA
// Source: https://cracking-the-cryptic.web.app/sudoku/Lj6T6nTt32

// Normal sudoku rules apply. Hidden Clone Sudoku (grounded by the video title
// and the drawn 10-cell grey polyomino with given-matching translations): the
// 10-cell grey shape in R1..R4, C1..C4 has an exact cell-wise clone elsewhere
// in the grid (overlap permitted). Because no rules prose settles whether the
// clone may be rotated or reflected, the disjunction covers all 286 on-board
// rigid motions (translations, rotations, and reflections) whose footprint
// differs from the drawn grey shape.

// 10 light-grey (#CFCFCF) underlay cells, as 0-based (dr, dc) offsets within
// their 4x4 bounding box anchored at R1C1.
const SHAPE_OFFSETS = [
  [0, 0], [0, 1], [0, 2],
  [1, 0], [1, 1], [1, 2], [1, 3],
  [2, 0], [2, 1],
  [3, 1],
];

const sourceCells = SHAPE_OFFSETS.map(([dr, dc]) => makeCellId(1 + dr, 1 + dc));
const sourceSet = new Set(sourceCells);

// All 8 symmetries of the 4x4 bounding box (D4: 4 rotations and 4 reflections).
const D4_TRANSFORMS = [
  ([r, c]) => [r, c],
  ([r, c]) => [c, 3 - r],
  ([r, c]) => [3 - r, 3 - c],
  ([r, c]) => [3 - c, r],
  ([r, c]) => [c, r],
  ([r, c]) => [3 - c, 3 - r],
  ([r, c]) => [r, 3 - c],
  ([r, c]) => [3 - r, c],
];

// Each branch asserts cell-wise equality between the drawn 10-cell shape and
// one non-same-footprint on-board rigid placement.
const cloneBranches = D4_TRANSFORMS.flatMap(transform => {
  const mapped = SHAPE_OFFSETS.map(transform);
  const minR = Math.min(...mapped.map(([r]) => r));
  const minC = Math.min(...mapped.map(([, c]) => c));
  const norm = mapped.map(([r, c]) => [r - minR, c - minC]);
  const maxR = Math.max(...norm.map(([r]) => r));
  const maxC = Math.max(...norm.map(([, c]) => c));

  const branches = [];
  for (let r0 = 1; r0 <= 9 - maxR; r0++) {
    for (let c0 = 1; c0 <= 9 - maxC; c0++) {
      const targetCells = norm.map(([dr, dc]) => makeCellId(r0 + dr, c0 + dc));
      // Exclude placements occupying the exact same 10-cell footprint as the
      // drawn grey shape (identity and main-diagonal reflection at R1C1).
      if (targetCells.every(cell => sourceSet.has(cell))) continue;
      // Omit fixed-point self-pairs (src === dst) when a reflected copy shares
      // a cell on its own axis with the source shape.
      const pairs = sourceCells
        .map((src, i) => [src, targetCells[i]])
        .filter(([src, dst]) => src !== dst)
        .map(([src, dst]) => new SameValues(2, src, dst));
      branches.push(new And(pairs));
    }
  }
  return branches;
});

return [
  new Shape('9x9'),

  // 23 givens from the drawn grid.
  new Given('R1C1', 1), new Given('R1C3', 2),
  new Given('R2C2', 3), new Given('R2C6', 2), new Given('R2C9', 9),
  new Given('R3C1', 4), new Given('R3C5', 3), new Given('R3C8', 7), new Given('R3C9', 2),
  new Given('R5C3', 3), new Given('R5C9', 4),
  new Given('R6C2', 4), new Given('R6C8', 2), new Given('R6C9', 6),
  new Given('R8C3', 5), new Given('R8C6', 4), new Given('R8C8', 9), new Given('R8C9', 7),
  new Given('R9C2', 9), new Given('R9C3', 6), new Given('R9C5', 5), new Given('R9C6', 7), new Given('R9C8', 8),

  new Or(cloneBranches),
];
