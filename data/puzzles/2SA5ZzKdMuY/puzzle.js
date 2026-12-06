// Title: Water Water Islands
// Author: yttrio
// Video: https://www.youtube.com/watch?v=2SA5ZzKdMuY
// Source: https://sudokupad.app/g6htvudzi4

// Rules encoded here:
//   * Normal 9x9 sudoku. No givens.
//   * Nurikabe: every cell is water (shaded) or land (unshaded). The water is one
//     orthogonally connected set and no 2x2 block is entirely water.
//   * Orthogonally connected land cells form islands. Every circled cell is land
//     and every island holds exactly one circle; the digit in the circle is the
//     island's size.
//   * Digits do not repeat within an island.
//   * Killer cages: digits in a cage are distinct and their values sum to the
//     corner number (17 for all nine). A water cell is worth twice its digit; a
//     land cell is worth its digit.
// Nothing is omitted.

// The seven drawn circles, in reading order.
const CIRCLES = ['R2C3', 'R2C6', 'R3C2', 'R3C5', 'R6C3', 'R6C6', 'R8C5'];

// The nine drawn cages, all with total 17 (corner numbers).
const CAGES = [
  ['R1C1', 'R1C2'],
  ['R1C3', 'R1C4'],
  ['R1C6', 'R1C7'],
  ['R1C8', 'R1C9'],
  ['R4C3', 'R4C4', 'R4C5', 'R4C6', 'R4C7'],
  ['R4C2', 'R5C2', 'R6C2'],
  ['R7C1', 'R7C2', 'R7C3', 'R8C3'],
  ['R7C7', 'R7C8', 'R7C9', 'R8C7'],
  ['R4C9', 'R5C8', 'R5C9'],
];
const CAGE_TOTAL = 17;

const WATER = 1;       // shading-layer value for a water cell
const LABEL = 2;       // land cells hold LABEL + i, naming the island of CIRCLES[i]
const LABELS = CIRCLES.map((_, i) => LABEL + i);

const shape = new Shape('9x9');
const graph = cellGraph(shape);
const gridCells = graph.cells();

// Shading layer over the grid: water, or the label of the island the cell is in.
// The layer holds 1-8 only; 9 is not a valid value for it.
const layer = graph.makeOverlay('VL');
const shading = layer.toVar('nurikabe-shading');
const layerCells = layer.cells();
const layerDomain = layer.makeReplicate(
  new Given(layerCells[0], WATER, ...LABELS));

// A circled cell is land, and it names its own island: each island holds exactly
// one circle, so the circles give the islands fixed labels.
const circleLabels = CIRCLES.map(
  (cell, i) => new Given(layer.at(cell), LABELS[i]));

// Two touching land cells are in the same island, so they carry one label. One
// template per direction, replicated over every adjacent pair.
const oneLabelPerIsland = (() => {
  const isLabel = (v) => v >= LABEL;
  const key = Pair.fnToKey(
    (a, b) => !(isLabel(a) && isLabel(b) && a !== b), shape);
  const origin = layerCells[0];
  const pairTo = (neighbour, rows, cols) => layer.makeReplicate(
    new Pair(key, 'touching-land-cells-are-one-island', origin, neighbour),
    layer.block(origin, rows, cols));
  return [
    pairTo(layer.step(origin, 0, 1), 9, 8),  // each cell with the one to its right
    pairTo(layer.step(origin, 1, 0), 8, 9),  // each cell with the one below
  ];
})();

// The water is one connected set; each island label names one connected group.
const connectivity = [
  new ConnectedValues('VL', WATER),
  ...LABELS.map(label => new ConnectedValues('VL', label)),
];

// No 2x2 block is entirely water: each holds at least one land cell.
const noWaterBlock = gridCells
  .map(cell => graph.block(cell, 2, 2))
  .filter(block => block !== null)
  .map(block => new Or(layer.at(block).map(
    varCell => new Given(varCell, ...LABELS))));

// One machine per island label. Segment 0 scans (layer, digit) for every
// non-circle cell, building `mask`, the set of digits seen in that island (bit d
// for digit d); a repeated digit rejects. `reading` is true between a cell's
// layer value and its digit, and `inIsland` says whether that layer value was
// this label. Segment 1 is the circle's digit: it must not already be in the
// mask, and together with the other island cells the island must have exactly
// that many cells (the mask's popcount plus the circle itself).
const popcount = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };
const circleSet = new Set(CIRCLES);
const otherCells = gridCells.filter(cell => !circleSet.has(cell));
const scan = otherCells.flatMap(cell => [layer.at(cell), cell]);
const islandSizes = LABELS.map((label, i) => {
  const machine = NFA.encodeSpec({
    startState: { phase: 0, reading: false, inIsland: false, mask: 0 },
    transition: (state, value) => {
      if (value === SEGMENT_BREAK) {
        return state.reading ? undefined : { phase: 1, mask: state.mask, done: false };
      }
      if (state.phase === 1) {
        const bit = 1 << value;
        if (state.mask & bit) return undefined;
        return { phase: 2, mask: 0, done: popcount(state.mask) + 1 === value };
      }
      if (!state.reading) {
        return { phase: 0, reading: true, inIsland: value === label, mask: state.mask };
      }
      if (!state.inIsland) return { phase: 0, reading: false, inIsland: false, mask: state.mask };
      const bit = 1 << value;
      if (state.mask & bit) return undefined;
      return { phase: 0, reading: false, inIsland: false, mask: state.mask | bit };
    },
    accept: (state) => state.phase === 2 && state.done,
    maxDepth: 2 * otherCells.length + 2,
  }, shape, { multiSegment: true });
  return new NFA(machine, `island-${i + 1}-size-and-distinct`,
    scan, [CIRCLES[i]]);
});

// Cage: distinct digits (AllDifferent) and a value total of 17, where each cell
// scanned as (layer, digit) is worth 2 * digit if water, else digit.
const cages = CAGES.flatMap((cells, i) => {
  const machine = NFA.encodeSpec({
    startState: { sum: 0, reading: false, water: false },
    transition: (state, value) => {
      if (!state.reading) {
        return { sum: state.sum, reading: true, water: value === WATER };
      }
      const sum = state.sum + (state.water ? 2 * value : value);
      if (sum > CAGE_TOTAL) return undefined;
      return { sum, reading: false, water: false };
    },
    accept: (state) => !state.reading && state.sum === CAGE_TOTAL,
    maxDepth: 2 * cells.length,
  }, shape);
  return [
    new AllDifferent(...cells),
    new NFA(machine, `cage-${i + 1}-value-total`,
      cells.flatMap(cell => [layer.at(cell), cell])),
  ];
});

return [
  shape,
  shading,
  layerDomain,
  ...circleLabels,
  ...oneLabelPerIsland,
  ...connectivity,
  ...noWaterBlock,
  ...islandSizes,
  ...cages,
];
