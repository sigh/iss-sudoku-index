// Title: Architect Killer Sudoku
// Author: Preston Phillips
// Video: https://www.youtube.com/watch?v=F02KDePz5jE
// Source: https://cracking-the-cryptic.web.app/sudoku/rJnJ2F6T7G

// Rules:
// - Normal 9x9 sudoku rules apply (digits 1-9 in every row, column, and 3x3 box).
// - All 76 white cells (excluding the 5 grey cells R3C5..R7C5) are completely
//   partitioned into rotated/reflected copies of the 9 digit-shaped polyominoes
//   (1-9) shown in the video rules catalogue; shapes may repeat or be omitted.
// - Every circled cell's digit equals the shape number (1-9) of its enclosing
//   region. A region may contain 0, 1, or more circled cells (the video
//   description states not all regions need a circle, and counting the 3 circled
//   givens of sizes 8+9+8=25 leaves 51 cells for the other 12 circles, so at
//   least two circles must share a region).
// - Each placed region's digit sum is a multiple of its shape number; digits
//   may repeat within a region where normal sudoku allows.

// Widen value range to 0-9 so auxiliary overlays can use 0 for grey/non-anchor
// cells; restrict all 81 board cells back to 1-9 below.
const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);

// 21 printed givens from the puzzle grid.
const GIVENS = [
  ['R1C1', 6], ['R1C9', 5],
  ['R2C3', 5], ['R2C7', 4],
  ['R3C4', 3], ['R3C5', 5], ['R3C6', 6],
  ['R4C3', 9], ['R4C7', 3],
  ['R5C3', 6], ['R5C5', 4], ['R5C7', 2],
  ['R6C3', 7], ['R6C7', 9],
  ['R7C4', 8], ['R7C5', 9], ['R7C6', 2],
  ['R8C3', 2], ['R8C7', 1],
  ['R9C1', 3], ['R9C9', 9],
];
const givenMap = new Map(GIVENS);

// 5 grey cells excluded from all polyomino regions.
const GREY_CELLS = ['R3C5', 'R4C5', 'R5C5', 'R6C5', 'R7C5'];
const greySet = new Set(GREY_CELLS);

// 15 circled cells whose digits name their enclosing region's shape (1-9).
const CIRCLE_CELLS = [
  'R1C7', 'R2C3', 'R2C4', 'R2C5', 'R2C8',
  'R4C1', 'R4C2', 'R5C7', 'R6C4', 'R7C9',
  'R8C2', 'R8C5', 'R9C1', 'R9C6', 'R9C8',
];
const circleSet = new Set(CIRCLE_CELLS);

// 9 digit-shaped polyominoes (0-indexed [dr, dc]) from the video rules panel.
const POLYOMINOES = {
  1: [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1], [4, 1]],
  2: [[0, 0], [0, 1], [1, 1], [2, 0], [2, 1], [3, 0], [4, 0], [4, 1], [4, 2]],
  3: [[0, 0], [0, 1], [1, 1], [2, 0], [2, 1], [3, 1], [4, 0], [4, 1]],
  4: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2], [2, 2], [3, 2]],
  5: [[0, 0], [0, 1], [1, 0], [2, 0], [2, 1], [3, 1], [4, 0], [4, 1]],
  6: [[0, 0], [1, 0], [1, 1], [2, 0], [2, 1]],
  7: [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1]],
  8: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]],
  9: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 1], [3, 0], [3, 1]],
};

// Normalize every rotation/reflection so its reading-order-first cell is (0, 0).
const orientations = Object.entries(POLYOMINOES).flatMap(([sStr, base]) => {
  const s = Number(sStr);
  const seen = new Map();
  for (const flip of [false, true]) {
    for (let rot = 0; rot < 4; rot++) {
      let pts = base.map(([r, c]) => [r, flip ? -c : c]);
      for (let i = 0; i < rot; i++) pts = pts.map(([r, c]) => [c, -r]);
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const [r0, c0] = pts[0];
      const norm = pts.map(([r, c]) => [r - r0, c - c0]);
      const key = norm.map(([r, c]) => `${r},${c}`).join(';');
      if (!seen.has(key)) seen.set(key, { shape: s, offsets: norm });
    }
  }
  return [...seen.values()];
});

const peerSets = new Map(graph.cells().map((cell) => [cell, new Set()]));
for (const house of graph.rowsColumnsBoxes()) {
  for (const a of house) {
    for (const b of house) {
      if (a !== b) peerSets.get(a).add(b);
    }
  }
}

const whiteCells = graph.cells().filter((cell) => !greySet.has(cell));

// Each placed polyomino is identified by its reading-order-first cell (anchor).
// VR/VC hold each white cell's anchor (row, col); VS holds the region size at
// its anchor (5-9) and 0 elsewhere. Because VR/VC make active placements
// pairwise disjoint, Sum(VS) = 76 forces an exact partition of all white cells.
const anchorRow = graph.makeOverlay('VR');
const anchorCol = graph.makeOverlay('VC');
const anchorSize = graph.makeOverlay('VS');

// NFA specs checking sum(digits) % m === 0 over board digits 1-9 (rejecting 0).
const modSpecs = {};
for (let m = 2; m <= 9; m++) {
  modSpecs[m] = NFA.encodeSpec({
    startState: 0,
    transition: (rem, v) => (v === 0 ? undefined : (rem + v) % m),
    accept: (rem) => rem === 0,
  }, shape);
}

// Enumerate placements anchored at each white cell, keeping only those that
// stay on white cells and do not directly contradict drawn givens or sudoku
// peers on circled cells.
const placementsByAnchor = new Map();
const candAnchorsByCell = new Map(whiteCells.map((c) => [c, new Set()]));

for (const anchor of whiteCells) {
  const { row: ar, col: ac } = parseCellId(anchor);
  const valid = [];
  for (const { shape: s, offsets } of orientations) {
    const coords = offsets.map(([dr, dc]) => [ar + dr, ac + dc]);
    if (coords.some(([r, c]) => r < 1 || r > 9 || c < 1 || c > 9)) continue;
    const cells = coords.map(([r, c]) => makeCellId(r, c));
    if (cells.some((cell) => greySet.has(cell))) continue;

    const circles = cells.filter((cell) => circleSet.has(cell));
    let ok = true;
    for (const c of circles) {
      if (givenMap.has(c) && givenMap.get(c) !== s) {
        ok = false;
        break;
      }
      for (const peer of peerSets.get(c)) {
        if (givenMap.get(peer) === s) {
          ok = false;
          break;
        }
      }
      if (!ok) break;
    }
    if (ok && circles.length >= 2) {
      for (let i = 0; i < circles.length && ok; i++) {
        for (let j = i + 1; j < circles.length && ok; j++) {
          if (peerSets.get(circles[i]).has(circles[j])) ok = false;
        }
      }
    }
    if (!ok) continue;

    valid.push({
      shape: s,
      cells,
      openCircles: circles.filter((c) => !givenMap.has(c)),
    });
    for (const cell of cells) candAnchorsByCell.get(cell).add(ar * 10 + ac);
  }
  placementsByAnchor.set(anchor, valid);
}

const gridRange = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
);

const givens = GIVENS.map(([cell, val]) => new Given(cell, val));

const greyPins = GREY_CELLS.flatMap((cell) => [
  new Given(anchorRow.at(cell), 0),
  new Given(anchorCol.at(cell), 0),
  new Given(anchorSize.at(cell), 0),
]);

// Each white cell's (VR, VC) must name an anchor that can cover it.
const cellAnchorPairs = whiteCells.map((cell) => {
  const allowed = candAnchorsByCell.get(cell);
  return new Pair(
    Pair.fnToKey((r, c) => allowed.has(r * 10 + c), shape),
    'valid anchor',
    anchorRow.at(cell),
    anchorCol.at(cell),
  );
});

// At each white anchor cell: either not an anchor (VS=0 and not pointing to
// itself) or one valid polyomino placement fixing VR/VC, circles, and mod sum.
const anchorChoices = whiteCells.map((anchor) => {
  const { row: ar, col: ac } = parseCellId(anchor);
  const placements = placementsByAnchor.get(anchor);
  if (placements.length === 0) return new Given(anchorSize.at(anchor), 0);

  const notAnchor = new And([
    new Given(anchorSize.at(anchor), 0),
    new Pair(
      Pair.fnToKey((r, c) => r !== ar || c !== ac, shape),
      'not self-anchor',
      anchorRow.at(anchor),
      anchorCol.at(anchor),
    ),
  ]);

  const branches = placements.map(({ shape: s, cells, openCircles }) => new And([
    new Given(anchorSize.at(anchor), cells.length),
    ...cells.flatMap((cell) => [
      new Given(anchorRow.at(cell), ar),
      new Given(anchorCol.at(cell), ac),
    ]),
    ...openCircles.map((c) => new Given(c, s)),
    ...(s > 1 ? [new NFA(modSpecs[s], `mod${s}`, ...cells)] : []),
  ]));

  return new Or([notAnchor, ...branches]);
});

const totalCoverage = new Sum(
  whiteCells.length,
  ...anchorSize.at(whiteCells),
);

return [
  shape,
  gridRange,
  ...givens,
  anchorRow.toVar('anchor row'),
  anchorCol.toVar('anchor col'),
  anchorSize.toVar('anchor size'),
  ...greyPins,
  ...cellAnchorPairs,
  ...anchorChoices,
  totalCoverage,
];
