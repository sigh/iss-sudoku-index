// Title: Rhomboid Chaos
// Author: Sotehr
// Video: https://www.youtube.com/watch?v=xXjRqJmWoYg
// Source: https://sudokupad.app/b9pe11p65n

// Rules encoded (no omissions):
// - 9x17 Raw grid with values 1-10: the 81 rhomboid cells (10 <= row + col <= 18)
//   hold digits 1-9; the 72 outer cells are pinned to sentinel 10.
// - Chaos Construction: 9 orthogonally connected regions of 9 cells partition the
//   rhomboid, represented by region labels 1-9 on the parallel VR overlay (outer
//   cells pinned to 10). ConnectedValues enforces connectivity and size 9 for each
//   label; a reading-order canonical-label NFA breaks the 9! label symmetry.
// - Sudoku-ish: rows (9 active cells) and columns with at least 2 active cells
//   (C2-C16) are AllDifferent; non-peer active cell pairs get (vr_u != vr_v) OR
//   (u != v) so each 9-cell region holds each digit 1-9 exactly once.
// - Arrow (36): each arrow cell counts distinct regions seen along its ray
//   including itself; multiple arrows on one cell apply independently.
// - Square (8): each square cell counts distinct regions in its surrounding 3x3
//   area intersected with the rhomboid, including itself.
// - Outside Clues (7): printed numbers outside vertical columns give the sum of
//   digits missing from 1-9, so present active cells in that column sum to 45 - clue.
// Decoration not encoded: white outer masking lines and the black border polyline.

const ROWS = 9;
const COLS = 17;
const SENTINEL = 10;
const IN_RHOMBOID = (r, c) => r + c >= 10 && r + c <= 18;

const shape = new Shape(`${ROWS}x${COLS}`, SENTINEL, 'Raw');
const graph = cellGraph(shape);
const vr = graph.makeOverlay('VR');
const vrVar = vr.toVar('region labels');

const activeCoords = [];
const outsideCoords = [];
for (let r = 1; r <= ROWS; r++) {
  for (let c = 1; c <= COLS; c++) {
    if (IN_RHOMBOID(r, c)) activeCoords.push([r, c]);
    else outsideCoords.push([r, c]);
  }
}

const activeCells = activeCoords.map(([r, c]) => makeCellId(r, c));
const outsideCells = outsideCoords.map(([r, c]) => makeCellId(r, c));
const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// Drawn clue tables: [row, col] for the 8 square border underlays.
const SQUARES = [[1, 17], [3, 7], [3, 12], [4, 10], [5, 10], [7, 10], [8, 5], [9, 1]];

// Drawn clue tables: [col, missingSum] from the 7 outside text underlays
// (displayed at R5C4, R4C5, R1C8, R9C10, R6C13, R4C15, R3C16).
const OUTSIDE_CLUES = [[4, 24], [5, 15], [8, 9], [10, 8], [13, 19], [15, 34], [16, 35]];

// Drawn clue tables: [row, col, dr, dc] from the 36 short directional arrow strokes.
const ARROWS = [
  [1, 10, 1, -1], [1, 13, 0, 1], [1, 13, 1, 1], [1, 14, 1, -1], [1, 15, 0, 1], [2, 8, 1, -1],
  [2, 10, -1, 1], [2, 14, 1, -1], [4, 6, -1, 1], [4, 7, 0, 1], [4, 7, 1, 0], [4, 8, -1, 0],
  [4, 13, -1, 0], [5, 6, 1, 0], [5, 8, 0, 1], [5, 9, -1, 1], [5, 9, 0, -1], [5, 9, 1, 0],
  [5, 9, 1, 1], [5, 13, -1, 1], [5, 13, 1, -1], [6, 5, 1, 1], [6, 7, 1, -1], [6, 9, 0, 1],
  [6, 12, -1, -1], [7, 9, -1, -1], [7, 9, -1, 0], [7, 11, -1, 1], [8, 2, -1, 1], [8, 2, 1, -1],
  [8, 7, -1, 0], [8, 9, 1, -1], [9, 2, 0, -1], [9, 4, -1, 0], [9, 6, -1, 1], [9, 8, -1, -1],
];

// Restrict rhomboid cells to 1-9 and pin outer cells to sentinel 10 on both layers.
const vrActive = vr.at(activeCells);
const vrOutside = vr.at(outsideCells);
const gridDomains = [
  new Replicate(
    [new Given(activeCells[0], ...digits)],
    Replicate.encodeTargetCells(activeCells, activeCells[0], graph),
    activeCells[0],
  ),
  new Replicate(
    [new Given(outsideCells[0], SENTINEL)],
    Replicate.encodeTargetCells(outsideCells, outsideCells[0], graph),
    outsideCells[0],
  ),
];
const vrDomains = [
  new Replicate(
    [new Given(vrActive[0], ...digits)],
    Replicate.encodeTargetCells(vrActive, vrActive[0], vr),
    vrActive[0],
  ),
  new Replicate(
    [new Given(vrOutside[0], SENTINEL)],
    Replicate.encodeTargetCells(vrOutside, vrOutside[0], vr),
    vrOutside[0],
  ),
];

// Each label 1-9 forms one orthogonally connected 9-cell region in VR;
// outer cells hold 10, outside every ConnectedValues target.
const regionConnectivity = digits.map(k => new ConnectedValues('VR', k, 9));

// State = highest region label seen so far (0..9) in reading order of active cells.
// Forces first-appearance labeling (1, then <=2, ..., up to 9) to remove 9! label permutations.
const canonicalLabelSpec = NFA.encodeSpec({
  startState: 0,
  transition: (maxSeen, value) => {
    if (value < 1 || value > 9) return undefined;
    if (value <= maxSeen) return maxSeen;
    if (value === maxSeen + 1) return value;
    return undefined;
  },
  accept: maxSeen => maxSeen === 9,
}, shape);
const canonicalLabels = new NFA(canonicalLabelSpec, 'canonical region labels', vrActive);

const rowCells = r => {
  const out = [];
  for (let c = 1; c <= COLS; c++) if (IN_RHOMBOID(r, c)) out.push(makeCellId(r, c));
  return out;
};
const colCells = c => {
  const out = [];
  for (let r = 1; r <= ROWS; r++) if (IN_RHOMBOID(r, c)) out.push(makeCellId(r, c));
  return out;
};

const rowUnique = Array.from({ length: ROWS }, (_, i) => new AllDifferent(...rowCells(i + 1)));
const colUnique = Array.from({ length: COLS }, (_, i) => colCells(i + 1))
  .filter(cells => cells.length >= 2)
  .map(cells => new AllDifferent(...cells));

// In-region uniqueness for pairs not already sharing a row or column:
// (vr_u != vr_v) OR (u != v). Together with region size 9, each region holds 1-9.
const regionUnique = activeCoords.flatMap(([r1, c1], i) => {
  const u = makeCellId(r1, c1);
  return activeCoords.slice(i + 1).flatMap(([r2, c2]) => {
    if (r1 === r2 || c1 === c2) return [];
    const v = makeCellId(r2, c2);
    return [new Or([new AllDifferent(vrVar.cell(r1, c1), vrVar.cell(r2, c2)), new AllDifferent(u, v)])];
  });
});

const arrows = ARROWS.map(([r, c, dr, dc]) => {
  const ray = [];
  for (let rr = r, cc = c; rr >= 1 && rr <= ROWS && cc >= 1 && cc <= COLS && IN_RHOMBOID(rr, cc); rr += dr, cc += dc) {
    ray.push(vrVar.cell(rr, cc));
  }
  return new CountDistinct(makeCellId(r, c), ...ray);
});

const squares = SQUARES.map(([r, c]) => {
  const area = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 1 && rr <= ROWS && cc >= 1 && cc <= COLS && IN_RHOMBOID(rr, cc)) {
        area.push(vrVar.cell(rr, cc));
      }
    }
  }
  return new CountDistinct(makeCellId(r, c), ...area);
});

const outsideClues = OUTSIDE_CLUES.map(([c, missingSum]) =>
  new Sum(45 - missingSum, ...colCells(c))
);

return [
  shape,
  vrVar,
  ...gridDomains,
  ...vrDomains,
  ...regionConnectivity,
  canonicalLabels,
  ...rowUnique,
  ...colUnique,
  ...regionUnique,
  ...arrows,
  ...squares,
  ...outsideClues,
];
