// Title: Nurikabe Islands
// Author: Jonesy
// Video: https://www.youtube.com/watch?v=AGUhGxwpBBs
// Source: https://sudokupad.app/5qd63wdfu9

// Encodes all stated rules with no omissions:
// - Normal 9x9 sudoku (shape widened to 1-13 for Var layers; grid cells restricted to 1-9).
// - Water/island shading: water is a single orthogonally connected region with no 2x2 water.
// - Each of the 22 circles is either water or the unique circle of its island (islands may be
//   size 1 and may cover 2x2; distinct islands cannot touch orthogonally).
// - Water circle: sees contiguous water cells along its 4 orthogonal rays plus itself (blocked
//   by islands); digit equals count seen, with no repeated digits among seen water cells.
// - Island circle: digit equals island size, with no repeated digits within the island.
// - 5 black dots (2:1 ratio, no negative constraint).
//
// Auxiliary encoding: 22 circles exceed the 15-label capacity of one 1-16 Var layer, so circles
// are split across VA (first 11 circles, rows 1-3) and VB (last 11 circles, rows 4-8).
// On both layers: 1 = water, 2 = island assigned to the other layer, 3..13 = local circle label.
// Layer VD stores 1 = water, 2 = island circle (BFS depth 0), 3..10 = BFS depth 1..8 (bounded
// because no-repeat caps island size at 9).

const shape = new Shape('9x9', 13);
const graph = cellGraph(shape);
const cells = graph.cells();

// 22 circle cells from the drawn overlays, in reading order.
const CIRCLES = [
  'R1C1', 'R1C2', 'R1C3', 'R1C5',
  'R2C1', 'R2C2', 'R2C3',
  'R3C1', 'R3C3', 'R3C7', 'R3C9',
  'R4C4',
  'R5C6', 'R5C7', 'R5C9',
  'R7C1', 'R7C4', 'R7C8', 'R7C9',
  'R8C3', 'R8C5', 'R8C7',
];

// 5 black-dot cell pairs from the drawn edge overlays.
const BLACK_DOTS = [
  ['R1C1', 'R1C2'],
  ['R2C1', 'R2C2'],
  ['R3C1', 'R3C2'],
  ['R1C2', 'R2C2'],
  ['R3C4', 'R4C4'],
];

const WATER = 1;
const OTHER = 2;
const FIRST_LABEL = 3;
const LA_SPLIT = 11;
const MAX_ISLAND_SIZE = 9;
const MAX_ISLAND_DIST = MAX_ISLAND_SIZE - 1;
const DEPTH_ZERO = 2;
const MAX_DP = DEPTH_ZERO + MAX_ISLAND_DIST;

const la = graph.makeOverlay('VA');
const lb = graph.makeOverlay('VB');
const dp = graph.makeOverlay('VD');

const circleSet = new Set(CIRCLES);
const circleInfo = CIRCLES.map((cell, i) => ({
  cell,
  idx: i,
  layer: i < LA_SPLIT ? la : lb,
  label: FIRST_LABEL + (i < LA_SPLIT ? i : i - LA_SPLIT),
}));

const manhattan = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return Math.abs(pa.row - pb.row) + Math.abs(pa.col - pb.col);
};

// Only cells within Manhattan distance 8 of a circle can join its island (size <= 9).
const reachableCells = (circleCell) =>
  cells.filter(c => manhattan(c, circleCell) <= MAX_ISLAND_DIST);

// overlay.makeReplicate() is unavailable in the sandbox, so replicate via the overlay's own
// cell order using Replicate's custom-origin form.
const replicateOnOverlay = (overlay, constraintOrArray, targetGridCells) => {
  const constraints = Array.isArray(constraintOrArray) ? constraintOrArray : [constraintOrArray];
  const origin = overlay.at('R1C1');
  const order = overlay.cells();
  const locator = { parseCellId: id => ({ cellIndex: order.indexOf(id) }) };
  const targets = overlay.at(targetGridCells);
  return new Replicate(constraints, Replicate.encodeTargetCells(targets, origin, locator), origin);
};

const horizOrigins = cells.filter(c => graph.step(c, 0, 1));
const vertOrigins = cells.filter(c => graph.step(c, 1, 0));
const twoByTwoOrigins = cells.filter(c => graph.step(c, 1, 1));
const nonCircleCells = cells.filter(c => !circleSet.has(c));

// Restrict main grid back to 1-9 (shape is widened to 13 for VA/VB labels).
const gridDomains = [graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9))];

// Pairwise ties between VA, VB, and VD:
// - water agrees on all three layers (value 1);
// - every island cell carries its label (3..13) on exactly one of LA/LB and OTHER (2) on the other.
const laLbTieKey = Pair.fnToKey(
  (a, b) => (a === WATER && b === WATER) || (a >= FIRST_LABEL && b === OTHER) || (a === OTHER && b >= FIRST_LABEL),
  shape,
);
const dpLaTieKey = Pair.fnToKey((d, a) => (d === WATER) === (a === WATER), shape);

const layerTies = cells.flatMap(c => [
  new Pair(laLbTieKey, 'laLbTie', la.at(c), lb.at(c)),
  new Pair(dpLaTieKey, 'dpLaTie', dp.at(c), la.at(c)),
]);

// Layer domains:
// - circle cells hold only WATER or their own assigned label (so each island has <= 1 circle);
// - non-circle cells exclude labels of circles farther than Manhattan distance 8;
// - VD is 1..2 on circles (water or depth 0), and 1 or 3..10 on non-circles (depth 1..8).
const allValues = Array.from({ length: 13 }, (_, i) => i + 1);
const circleInfoByCell = new Map(circleInfo.map(info => [info.cell, info]));

const labelAndDpDomains = [
  ...cells.flatMap(c => {
    const out = [];
    const ci = circleInfoByCell.get(c);
    if (ci) {
      out.push(new Given(ci.layer.at(c), WATER, ci.label));
      out.push(new Given(dp.at(c), WATER, DEPTH_ZERO));
      return out;
    }
    const laAllowed = allValues.filter(v => {
      if (v < FIRST_LABEL) return true;
      const owner = circleInfo[v - FIRST_LABEL];
      return manhattan(c, owner.cell) <= MAX_ISLAND_DIST;
    });
    const lbAllowed = allValues.filter(v => {
      if (v < FIRST_LABEL) return true;
      const owner = circleInfo[LA_SPLIT + (v - FIRST_LABEL)];
      return manhattan(c, owner.cell) <= MAX_ISLAND_DIST;
    });
    if (laAllowed.length < allValues.length) out.push(new Given(la.at(c), ...laAllowed));
    if (lbAllowed.length < allValues.length) out.push(new Given(lb.at(c), ...lbAllowed));
    return out;
  }),
  replicateOnOverlay(
    dp,
    new Given(dp.at('R1C1'), WATER, 3, 4, 5, 6, 7, 8, 9, MAX_DP),
    nonCircleCells,
  ),
];

// Adjacent island cells must share the same label on both VA and VB, preventing distinct
// islands (including across layers, where one is >=3 and the other is OTHER=2) from touching.
const sameIslandOrWaterKey = Pair.fnToKey((a, b) => a === WATER || b === WATER || a === b, shape);
const islandSeparation = [
  replicateOnOverlay(la, new Pair(sameIslandOrWaterKey, 'sepA', la.at('R1C1'), la.at('R1C2')), horizOrigins),
  replicateOnOverlay(la, new Pair(sameIslandOrWaterKey, 'sepA', la.at('R1C1'), la.at('R2C1')), vertOrigins),
  replicateOnOverlay(lb, new Pair(sameIslandOrWaterKey, 'sepB', lb.at('R1C1'), lb.at('R1C2')), horizOrigins),
  replicateOnOverlay(lb, new Pair(sameIslandOrWaterKey, 'sepB', lb.at('R1C1'), lb.at('R2C1')), vertOrigins),
];

// BFS optimality on VD: adjacent island cells differ in depth by at most 1;
// every non-circle island cell has an adjacent neighbour at depth - 1 (which forces connectivity
// to its circle and guarantees VD - 2 equals the exact shortest-path distance).
const dpEdgeKey = Pair.fnToKey(
  (a, b) => a === WATER || b === WATER || Math.abs(a - b) <= 1,
  shape,
);
const dpStepDownKey = Pair.fnToKey(
  (du, dv) => du >= DEPTH_ZERO + 1 && dv === du - 1,
  shape,
);
const islandConnectivity = [
  replicateOnOverlay(dp, new Pair(dpEdgeKey, 'dpEdge', dp.at('R1C1'), dp.at('R1C2')), horizOrigins),
  replicateOnOverlay(dp, new Pair(dpEdgeKey, 'dpEdge', dp.at('R1C1'), dp.at('R2C1')), vertOrigins),
  ...nonCircleCells.map(c => new Or([
    new Given(dp.at(c), WATER),
    ...graph.neighbours(c).map(n => new Pair(dpStepDownKey, 'dpDown', dp.at(c), dp.at(n))),
  ])),
];

// No 2x2 area may be entirely water: at least one cell in each 2x2 block is not WATER (1).
const notAllWaterSpec = NFA.encodeSpec({
  startState: { hasIsland: false },
  transition: ({ hasIsland }, v) => ({ hasIsland: hasIsland || v !== WATER }),
  accept: ({ hasIsland }) => hasIsland,
}, shape);
const no2x2Water = [
  replicateOnOverlay(
    la,
    new NFA(notAllWaterSpec, 'no2x2W', ...la.at(['R1C1', 'R1C2', 'R2C1', 'R2C2'])),
    twoByTwoOrigins,
  ),
];

// Island size NFA: reads [layer(circle), digit(circle), ...layer(other reachable cells)].
// Skips when the circle is water; otherwise counts cells holding lbl and matches digit(circle).
const makeIslandSizeSpec = (lbl) => NFA.encodeSpec({
  startState: { phase: 'circleLbl', target: 0, count: 0 },
  transition: ({ phase, target, count }, v) => {
    if (phase === 'skip') return { phase: 'skip', target: 0, count: 0 };
    if (phase === 'circleLbl') {
      if (v === WATER) return { phase: 'skip', target: 0, count: 0 };
      if (v === lbl) return { phase: 'target', target: 0, count: 1 };
      return undefined;
    }
    if (phase === 'target') {
      if (v < 1 || v > MAX_ISLAND_SIZE) return undefined;
      return { phase: 'count', target: v, count: 1 };
    }
    if (v !== lbl) return { phase: 'count', target, count };
    if (count >= target) return undefined;
    return { phase: 'count', target, count: count + 1 };
  },
  accept: ({ phase, target, count }) =>
    phase === 'skip' || (phase === 'count' && count === target),
}, shape);

const islandSizeSpecs = new Map();
for (let lbl = FIRST_LABEL; lbl < FIRST_LABEL + LA_SPLIT; lbl++) {
  islandSizeSpecs.set(lbl, makeIslandSizeSpec(lbl));
}

const islandSizes = circleInfo.map(({ cell, layer, label }) => {
  const others = reachableCells(cell).filter(c => c !== cell).map(c => layer.at(c));
  return new NFA(islandSizeSpecs.get(label), 'islSize', layer.at(cell), cell, ...others);
});

// Island distinctness NFA: for each (label, digit), reads pairs [layer(u), digit(u)] over
// reachable cells and ensures digit d occurs at most once among cells carrying lbl.
const makeIslandDistinctSpec = (lbl, d) => NFA.encodeSpec({
  startState: { phase: 'lbl', seen: false },
  transition: ({ phase, seen }, v) => {
    if (phase === 'lbl') return { phase: v === lbl ? 'check' : 'skip', seen };
    if (phase === 'check' && v === d) {
      return seen ? undefined : { phase: 'lbl', seen: true };
    }
    return { phase: 'lbl', seen };
  },
  accept: ({ phase }) => phase === 'lbl',
}, shape);

const islandDistinct = circleInfo.flatMap(({ cell, layer, label }) => {
  const pairCells = reachableCells(cell).flatMap(c => [layer.at(c), c]);
  return Array.from({ length: 9 }, (_, i) => i + 1).map(d =>
    new NFA(makeIslandDistinctSpec(label, d), `islD${d}`, ...pairCells),
  );
});

// Water circle sightline count NFA (multi-segment):
// segment 0 = [LA(circle), digit(circle)]; remaining segments = orthogonal rays outward [LA(u)...].
// Skips if circle is island; otherwise counts contiguous WATER cells (including self) before
// hitting an island or border on each ray, matching digit(circle).
const waterVisionCountSpec = NFA.encodeSpec({
  startState: { phase: 'circleLbl', target: 0, count: 0 },
  transition: ({ phase, target, count }, v) => {
    if (v === SEGMENT_BREAK) {
      if (phase === 'skip') return { phase: 'skip', target: 0, count: 0 };
      if (phase === 'ray' || phase === 'blocked') return { phase: 'ray', target, count };
      return undefined;
    }
    if (phase === 'skip') return { phase: 'skip', target: 0, count: 0 };
    if (phase === 'circleLbl') {
      if (v === WATER) return { phase: 'target', target: 0, count: 1 };
      return { phase: 'skip', target: 0, count: 0 };
    }
    if (phase === 'target') {
      if (v < 1 || v > MAX_ISLAND_SIZE) return undefined;
      return { phase: 'ray', target: v, count: 1 };
    }
    if (phase === 'blocked') return { phase: 'blocked', target, count };
    if (v === WATER) {
      if (count >= target) return undefined;
      return { phase: 'ray', target, count: count + 1 };
    }
    return { phase: 'blocked', target, count };
  },
  accept: ({ phase, target, count }) =>
    phase === 'skip' || ((phase === 'ray' || phase === 'blocked') && count === target),
}, shape, { multiSegment: true });

// Water circle sightline distinctness NFA (multi-segment, per digit d):
// segment 0 = [LA(circle), digit(circle)]; remaining segments = [LA(u), digit(u), ...] per ray.
// Tracks whether d has already appeared among seen water cells (blocked cells and beyond ignored).
const makeWaterVisionDistinctSpec = (d) => NFA.encodeSpec({
  startState: { phase: 'circleLbl', seen: false },
  transition: ({ phase, seen }, v) => {
    if (v === SEGMENT_BREAK) {
      if (phase === 'skip') return { phase: 'skip', seen: false };
      if (phase === 'waitLA' || phase === 'blockedWaitLA') {
        return { phase: 'waitLA', seen };
      }
      return undefined;
    }
    if (phase === 'skip') return { phase: 'skip', seen: false };
    if (phase === 'circleLbl') {
      return v === WATER
        ? { phase: 'circleDigit', seen: false }
        : { phase: 'skip', seen: false };
    }
    if (phase === 'circleDigit') {
      if (v < 1 || v > MAX_ISLAND_SIZE) return undefined;
      return { phase: 'waitLA', seen: v === d };
    }
    if (phase === 'waitLA') {
      return v === WATER
        ? { phase: 'checkDigit', seen }
        : { phase: 'blockedSkipDigit', seen };
    }
    if (phase === 'checkDigit') {
      if (v === d) return seen ? undefined : { phase: 'waitLA', seen: true };
      return { phase: 'waitLA', seen };
    }
    if (phase === 'blockedWaitLA') return { phase: 'blockedSkipDigit', seen };
    return { phase: 'blockedWaitLA', seen };
  },
  accept: ({ phase }) =>
    phase === 'skip' || phase === 'waitLA' || phase === 'blockedWaitLA',
}, shape, { multiSegment: true });

const waterDistinctSpecs = Array.from({ length: 9 }, (_, i) => i + 1).map(d => [
  d,
  makeWaterVisionDistinctSpec(d),
]);

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const raysFrom = (c) => DIRS
  .map(([dr, dc]) => graph.ray(c, dr, dc).slice(1))
  .filter(ray => ray.length > 0);

const waterVision = CIRCLES.flatMap(c => {
  const rays = raysFrom(c);
  const countNfa = new NFA(
    waterVisionCountSpec,
    'wVisCnt',
    [la.at(c), c],
    ...rays.map(la.at.bind(la)),
  );
  const distinctNfas = waterDistinctSpecs.map(([d, spec]) => new NFA(
    spec,
    `wVisD${d}`,
    [la.at(c), c],
    ...rays.map(ray => ray.flatMap(r => [la.at(r), r])),
  ));
  return [countNfa, ...distinctNfas];
});

const blackDots = BLACK_DOTS.map(([a, b]) => new BlackDot(a, b));

return [
  shape,
  la.toVar('islandsA'),
  lb.toVar('islandsB'),
  dp.toVar('islandDepth'),
  ...gridDomains,
  ...layerTies,
  ...labelAndDpDomains,
  new ConnectedValues('VA', WATER),
  ...no2x2Water,
  ...islandSeparation,
  ...islandConnectivity,
  ...islandSizes,
  ...islandDistinct,
  ...waterVision,
  ...blackDots,
];
