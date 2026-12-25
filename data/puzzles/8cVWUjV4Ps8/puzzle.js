// Title: Numbered Regions
// Author: Jesper
// Video: https://www.youtube.com/watch?v=8cVWUjV4Ps8
// Source: https://app.crackingthecryptic.com/sudoku/Hf9QqQMD7J

// Chaos construction: the nine 9-cell sudoku regions (orthogonally
// connected) are not drawn and must be discovered by the solver.
// Region numbers: the digit at a region's top-left cell (the leftmost cell
// in its highest row) is that region's number; the nine region numbers are
// all different.
// Pointing arrows: a cell holding digit X and marked with an arrow sits in
// some region numbered N; the cell X steps away in the arrow's direction
// belongs to the region numbered N+1. Not all possible arrows are given, so
// an absent arrow implies nothing.

const graph = cellGraph('9x9');

// CC#: Chaos Construction's own region-label overlay (one label 1-9 per
// grid cell, shared by every cell of a region).
const cc = graph.makeOverlay('CC');
// RN#: this puzzle's "region number" overlay -- the digit at a cell's
// region's top-left cell, forced equal for every cell of that region below.
const rn = graph.makeOverlay('VN');

// --- Deriving RN from CC and the grid digits --------------------------
//
// regionNumberByLabel (nine NFAs, one per CC label 1-9): scans
// [CC(c), digit(c), RN(c)] in row-major order with no assumption on CC label
// order (ChaosConstruction seeds priority anchors, so labels 1-3 need not
// first appear before higher labels). For a given label, the first cell
// carrying it in row-major order is that region's top-left cell: it pins
// rn = digit and requires RN === rn. Every later cell with that label must
// also carry RN === rn. Because every label names one region, this both pins
// each region's number and propagates it across all nine cells of the region.
//
// R1C1 is always the top-left cell of its region, so digit(R1C1) === RN(R1C1)
// directly via SameValues.

const regionNumberByLabelSpec = (label) => NFA.encodeSpec({
  startState: { phase: 'cc', rn: 0 },
  transition(state, value) {
    if (state.phase === 'cc') {
      if (value === label) {
        return state.rn === 0
          ? { phase: 'first_dig', rn: 0 }
          : { phase: 'hit_dig', rn: state.rn };
      }
      return { phase: 'skip_dig', rn: state.rn };
    }
    if (state.phase === 'first_dig') {
      return { phase: 'first_rn', rn: value };
    }
    if (state.phase === 'first_rn') {
      if (value !== state.rn) return undefined;
      return { phase: 'cc', rn: state.rn };
    }
    if (state.phase === 'hit_dig') {
      return { phase: 'hit_rn', rn: state.rn };
    }
    if (state.phase === 'hit_rn') {
      if (value !== state.rn) return undefined;
      return { phase: 'cc', rn: state.rn };
    }
    if (state.phase === 'skip_dig') {
      return { phase: 'skip_rn', rn: state.rn };
    }
    // phase === 'skip_rn'
    return { phase: 'cc', rn: state.rn };
  },
  accept: (state) => state.phase === 'cc' && state.rn !== 0,
}, 9);

const rowMajorTriples = graph.cells().flatMap(cell => [cc.at(cell), cell, rn.at(cell)]);
const regionNumbers = Array.from({ length: 9 }, (_, i) =>
  new NFA(regionNumberByLabelSpec(i + 1), `RegionNumberL${i + 1}`, ...rowMajorTriples));

const r1c1Pin = new SameValues(2, 'R1C1', rn.at('R1C1'));

// All nine region numbers differ: equivalently (RN is constant across each
// 9-cell region, and there are nine regions) every digit 1-9 appears in the
// RN layer exactly nine times -- one run of nine per region.
const distinctRegionNumbers = new ContainExact(
  Array.from({ length: 9 }, (_, d) => Array(9).fill(d + 1)).flat().join('_'),
  ...rn.cells());

// --- Pointing arrows ------------------------------------------------------
//
// Each entry is [control cell, row step, col step], decoded from a small
// triangular arrowhead mark drawn near one edge/corner of its host cell; the
// mark's apex (the point farthest from the shaft) gives the direction. Two
// cells (R3C3, R3C4) each carry two arrows pointing in opposite directions.
const ARROWS = [
  ['R1C1', 1, 1],
  ['R1C6', 0, -1],
  ['R2C9', 0, -1],
  ['R2C3', 1, 0],
  ['R3C3', 0, -1],
  ['R3C4', 0, -1],
  ['R3C3', 0, 1],
  ['R3C4', 0, 1],
  ['R3C2', 1, 1],
  ['R4C1', 1, 1],
  ['R5C1', -1, 1],
  ['R4C4', 1, -1],
  ['R7C4', 0, 1],
  ['R7C7', 0, -1],
  ['R7C9', 0, -1],
  ['R8C2', 1, 1],
  ['R8C3', 0, 1],
  ['R8C8', -1, 0],
  ['R9C9', -1, 0],
];

// Reads [digit(control), RN(control), RN(target_1), RN(target_2), ...],
// where target_v is the cell v steps away along the arrow. The target at
// position matching the control digit must exist on the grid and carry
// RN(control) + 1 (so RN(control) <= 8 and digit(control) <= targets.length).
const arrowStepSpec = NFA.encodeSpec({
  startState: { phase: 0 },
  transition(state, value) {
    if (state.phase === 0) return { phase: 1, distance: value };
    if (state.phase === 1) {
      if (value >= 9) return undefined;
      return { phase: 2, distance: state.distance, base: value, pos: 0 };
    }
    const pos = state.pos + 1;
    if (pos === state.distance && value !== state.base + 1) return undefined;
    return { phase: 2, distance: state.distance, base: state.base, pos };
  },
  accept: (state) => state.phase === 2 && state.pos >= state.distance,
  // Longest sequence is [digit, RN, RN_1, ..., RN_8] = 10 tokens (max
  // in-grid step count from a corner is 8).
  maxDepth: 10,
}, 9);

const arrowConstraints = ARROWS.map(([cellId, dr, dc]) => {
  const { row, col } = parseCellId(cellId);
  const targets = [];
  for (let v = 1; ; v++) {
    const r = row + v * dr, c = col + v * dc;
    if (r < 1 || r > 9 || c < 1 || c > 9) break;
    targets.push(makeCellId(r, c));
  }
  return new NFA(arrowStepSpec, 'PointingArrow',
    cellId, rn.at(cellId), ...rn.at(targets));
});

return [
  new Shape('9x9'),
  new NoBoxes(),
  new ChaosConstruction(),
  rn.toVar('regionNumber'),
  r1c1Pin,
  ...regionNumbers,
  distinctRegionNumbers,
  ...arrowConstraints,
];
