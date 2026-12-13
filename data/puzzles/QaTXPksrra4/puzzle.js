// Title: Spacewar Sudoku
// Author: Nell Gwyn
// Video: https://www.youtube.com/watch?v=QaTXPksrra4
// Source: https://cracking-the-cryptic.web.app/sudoku/n774mt48GG

// Rules encoded here (from the video description):
//   * Normal 9x9 sudoku (no givens).
//   * Spiral Galaxies: 20 dots mark the centers of 180-degree rotationally
//     symmetric, orthogonally connected cell groups ("galaxies"). A galaxy's
//     digits sum to the number beside its dot and may not repeat. Galaxies may
//     not overlap.
//   * Star Battle: each row, column, and 3x3 box contains exactly two digits
//     not part of any galaxy ("lone stars"), and lone stars may not touch each
//     other orthogonally or diagonally.
// Nothing is omitted.
//
// Model: 2 of the 20 dots (edges R8C9|R9C9 and R1C9|R2C9) have only their two
// adjacent cells with on-board rotational images, so those two galaxies are
// fixed to their 2 cells and enforced with direct Sum constraints. The other
// 18 galaxies exceed one 16-value overlay, so they split across two full-grid
// Var overlays (VA: labels 1..9, OTHER = 10, STAR = 11; VB: labels 1..9,
// OTHER = 10). A cell is a lone star iff VA === STAR (and VB === OTHER).

const GRID = '9x9';
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// The 20 drawn center dots and their nearest printed sums, transcribed from
// the overlay geometry. Positions are in half-cell units so cell centers
// (2i-1, 2j-1), edge midpoints, and 4-cell corners are all integral.
const GALAXIES = [
  { r: 2, c: 4, sum: 24 },   // #1  corner R1C2/R1C3/R2C2/R2C3
  { r: 5, c: 2, sum: 16 },   // #2  edge R3C1|R3C2
  { r: 7, c: 4, sum: 24 },   // #3  edge R4C2|R4C3
  { r: 9, c: 3, sum: 8 },    // #4  cell R5C2
  { r: 11, c: 3, sum: 6 },   // #5  cell R6C2
  { r: 15, c: 3, sum: 41 },  // #6  cell R8C2
  { r: 13, c: 7, sum: 9 },   // #7  cell R7C4
  { r: 13, c: 10, sum: 10 }, // #8  edge R7C5|R7C6
  { r: 17, c: 10, sum: 16 }, // #9  edge R9C5|R9C6
  { r: 14, c: 13, sum: 17 }, // #10 edge R7C7|R8C7
  { r: 13, c: 15, sum: 14 }, // #11 cell R7C8
  { r: 16, c: 17, sum: 13 }, // #12 edge R8C9|R9C9
  { r: 10, c: 17, sum: 17 }, // #13 edge R5C9|R6C9
  { r: 8, c: 15, sum: 15 },  // #14 edge R4C8|R5C8
  { r: 9, c: 9, sum: 24 },   // #15 cell R5C5
  { r: 5, c: 9, sum: 12 },   // #16 cell R3C5
  { r: 3, c: 9, sum: 7 },    // #17 cell R2C5
  { r: 1, c: 11, sum: 24 },  // #18 cell R1C6
  { r: 4, c: 14, sum: 27 },  // #19 corner R2C7/R2C8/R3C7/R3C8
  { r: 2, c: 17, sum: 8 },   // #20 edge R1C9|R2C9
];

const baseGraph = cellGraph(GRID);
const gridCells = baseGraph.cells();
const cellOrder = new Map(gridCells.map((cell, i) => [cell, i]));

const halfCoords = (cell) => {
  const { row, col } = parseCellId(cell);
  return { r: 2 * row - 1, c: 2 * col - 1 };
};

// Cells directly touching a dot (1 for a cell dot, 2 for an edge dot, 4 for a
// corner dot). Every dot belongs to its own galaxy under Spiral Galaxies rules
// (and avoiding them would require a connected symmetric ring of >= 8/10/12
// cells, impossible under distinct digits 1-9 and 2 lone stars per box).
const anchorsOf = (g) => {
  const rows = g.r % 2 === 1 ? [(g.r + 1) / 2] : [g.r / 2, g.r / 2 + 1];
  const cols = g.c % 2 === 1 ? [(g.c + 1) / 2] : [g.c / 2, g.c / 2 + 1];
  return rows.flatMap(r => cols.map(c => makeCellId(r, c)));
};

// 180-degree rotational image of `cell` through dot `g`, or null if off-board.
const rotate = (cell, g) => {
  const { r, c } = halfCoords(cell);
  const ir = 2 * g.r - r;
  const ic = 2 * g.c - c;
  if (ir < 1 || ir > 17 || ic < 1 || ic > 17) return null;
  const image = makeCellId((ir + 1) / 2, (ic + 1) / 2);
  return cellOrder.has(image) ? image : null;
};

// Admissible cell counts for galaxy `g`: distinct digits 1-9 fix the sum range,
// and a cell dot has a rotational fixed point (odd size) while edge/corner dots
// pair every cell (even size).
const possibleSizes = (g) => {
  const isOdd = g.r % 2 === 1 && g.c % 2 === 1;
  return DIGITS.filter(n => {
    const lo = (n * (n + 1)) / 2;
    const hi = (n * (19 - n)) / 2;
    return g.sum >= lo && g.sum <= hi && (n % 2 === 1) === isOdd;
  });
};

// Candidate zone for galaxy `g`: any cell in a connected symmetric galaxy of
// size <= maxSize has Manhattan cell distance |r - g.r| + |c - g.c| to its
// rotational image, so an orthogonal path connecting them needs at least
// |r - g.r| + |c - g.c| + 1 cells; cells whose image is off-board are excluded.
const zoneOf = (g) => {
  const limit = Math.max(...possibleSizes(g)) - 1;
  return gridCells.filter(cell => {
    const { r, c } = halfCoords(cell);
    return Math.abs(r - g.r) + Math.abs(c - g.c) <= limit && rotate(cell, g) !== null;
  });
};

const anchors = GALAXIES.map(anchorsOf);
const zones = GALAXIES.map(zoneOf);
const isPinned = (i) => zones[i].length === anchors[i].length;

const varIndices = GALAXIES.map((_, i) => i).filter(i => !isPinned(i));
const LAYERS = ['VA', 'VB'];
const layerOf = new Map();
const labelOf = new Map();
varIndices.forEach((gi, k) => {
  layerOf.set(gi, k % LAYERS.length);
  labelOf.set(gi, Math.floor(k / LAYERS.length) + 1);
});

const OTHER = Math.max(...labelOf.values()) + 1; // 10: not a galaxy on this layer
const STAR = OTHER + 1;                          // 11: lone star (on VA only)

const shape = new Shape(GRID, STAR);
const graph = cellGraph(shape);
const geometry = graph.gridGeometry();
const overlays = LAYERS.map(prefix => graph.makeOverlay(prefix));

// Board cells hold digits 1-9; values 10-11 are only for the label overlays.
const digitDomain = graph.makeReplicate(new Given(gridCells[0], ...DIGITS));

const anchorOwner = new Map();
GALAXIES.forEach((_, i) => anchors[i].forEach(cell => anchorOwner.set(cell, i)));
const zoneSets = zones.map(zone => new Set(zone));

// Label domains: each dot's anchor cells are pinned to that galaxy (or to
// OTHER on both layers for the two fixed 2-cell galaxies); other cells allow
// STAR plus whichever variable galaxies' zones reach them.
const labelDomain = gridCells.flatMap(cell => {
  if (anchorOwner.has(cell)) {
    const owner = anchorOwner.get(cell);
    if (isPinned(owner)) {
      return [
        new Given(overlays[0].at(cell), OTHER),
        new Given(overlays[1].at(cell), OTHER),
      ];
    }
    const ownerLayer = layerOf.get(owner);
    const label = labelOf.get(owner);
    return [
      new Given(overlays[0].at(cell), ownerLayer === 0 ? label : OTHER),
      new Given(overlays[1].at(cell), ownerLayer === 1 ? label : OTHER),
    ];
  }
  const vaLabels = varIndices
    .filter(i => layerOf.get(i) === 0 && zoneSets[i].has(cell))
    .map(i => labelOf.get(i));
  const vbLabels = varIndices
    .filter(i => layerOf.get(i) === 1 && zoneSets[i].has(cell))
    .map(i => labelOf.get(i));
  return [
    new Given(overlays[0].at(cell), STAR, ...(vbLabels.length ? [OTHER] : []), ...vaLabels),
    new Given(overlays[1].at(cell), OTHER, ...vbLabels),
  ];
});

// Exclusivity between VA and VB on unpinned cells reachable by VB: VA === OTHER
// iff VB holds a VB galaxy label (so VA === STAR or a VA label forces VB = OTHER).
const partitionKey = Pair.fnToKey((a, b) => (a === OTHER) === (b !== OTHER), geometry);
const partition = gridCells.flatMap(cell => {
  if (anchorOwner.has(cell)) return [];
  const hasVb = varIndices.some(i => layerOf.get(i) === 1 && zoneSets[i].has(cell));
  if (!hasVb) return [];
  return [new Pair(partitionKey, 'one-galaxy-or-star',
    overlays[0].at(cell), overlays[1].at(cell))];
});

// 180-degree rotational symmetry for each variable galaxy.
const symmetry = varIndices.flatMap(i => {
  const label = labelOf.get(i);
  const overlay = overlays[layerOf.get(i)];
  const key = Pair.fnToKey((a, b) => (a === label) === (b === label), geometry);
  return zones[i].flatMap(cell => {
    const image = rotate(cell, GALAXIES[i]);
    if (image === cell || cellOrder.get(image) <= cellOrder.get(cell)) return [];
    if (anchorOwner.get(cell) === i) return [];
    return [new Pair(key, `galaxy-${i + 1}-symmetry`,
      ...overlay.at([cell, image]))];
  });
});

// Orthogonal connectivity for each variable galaxy.
const connectivity = varIndices.map(
  i => new ConnectedValues(LAYERS[layerOf.get(i)], labelOf.get(i)));

// Sum and no-repeat for each variable galaxy: scan its zone as interleaved
// (label, digit) pairs, accumulating a 9-bit digit mask and pruning once the
// running sum exceeds the target.
const maskSum = (mask) => DIGITS.reduce((acc, d) => acc + ((mask & (1 << (d - 1))) ? d : 0), 0);
const galaxyContents = varIndices.map(i => {
  const label = labelOf.get(i);
  const target = GALAXIES[i].sum;
  const overlay = overlays[layerOf.get(i)];
  const spec = NFA.encodeSpec({
    startState: { mask: 0, reading: false, inGalaxy: false },
    transition: (state, value) => {
      if (!state.reading) {
        return { mask: state.mask, reading: true, inGalaxy: value === label };
      }
      if (!state.inGalaxy) {
        return { mask: state.mask, reading: false, inGalaxy: false };
      }
      if (value > DIGITS.length) return undefined;
      const bit = 1 << (value - 1);
      if (state.mask & bit) return undefined;
      const nextMask = state.mask | bit;
      if (maskSum(nextMask) > target) return undefined;
      return { mask: nextMask, reading: false, inGalaxy: false };
    },
    accept: (state) => !state.reading && maskSum(state.mask) === target,
  }, geometry);
  return new NFA(spec, `galaxy-${i + 1}-contents`,
    ...zones[i].flatMap(cell => [overlay.at(cell), cell]));
});

// The two pinned 2-cell galaxies (both share column 9, so sudoku's column
// all-different already prevents repeated digits).
const pinnedSums = GALAXIES
  .map((g, i) => ({ g, i }))
  .filter(({ i }) => isPinned(i))
  .map(({ g, i }) => new Sum(g.sum, ...zones[i]));

// Star Battle: exactly two lone stars (VA === STAR) in every row, column, and
// 3x3 box.
const starCounts = graph.rowsColumnsBoxes().map(
  house => new ContainExact(`${STAR}_${STAR}`, ...overlays[0].at(house)));

// Star Battle: no two lone stars touch orthogonally or diagonally, equivalent
// to at most one STAR in every 2x2 block. State is the count of STARs seen (0/1).
const starBlockSpec = NFA.encodeSpec({
  startState: 0,
  transition: (count, value) => (value !== STAR ? count : (count === 0 ? 1 : undefined)),
  accept: () => true,
}, geometry);
const starNoTouch = overlays[0].makeReplicate(
  new NFA(starBlockSpec, 'star-no-touch',
    ...overlays[0].at(graph.block('R1C1', 2, 2))),
  overlays[0].at(gridCells.filter(cell => {
    const { row, col } = parseCellId(cell);
    return row < 9 && col < 9;
  })),
);

return [
  shape,
  ...overlays.map((overlay, layer) => overlay.toVar(`galaxy-${LAYERS[layer]}`)),
  digitDomain,
  ...labelDomain,
  ...partition,
  ...symmetry,
  ...connectivity,
  ...galaxyContents,
  ...pinnedSums,
  ...starCounts,
  starNoTouch,
];
