// Title: Intarsia #2 (Secret)
// Author: Phistomefel
// Video: https://www.youtube.com/watch?v=2QUYfBUaXtQ
// Source: https://sudokupad.app/mw6fjg68i9

// Rules encoded (non-Sudoku region-division puzzle on an irregular 235-cell
// subset of an 11x23 canvas, with 18 masked-out corner cells):
// 1. Divide the 235 playable cells into 18 orthogonally connected regions,
//    each containing exactly one of the 18 clued cells.
// 2. The regions must be 2-colourable so no two orthogonally adjacent regions
//    share a colour. (VC1 is pinned to 0 to break the global colour-swap
//    symmetry; the 235 playable cells form one connected component.)
// 3. Each region's clue equals the number of distinct orthogonally adjacent
//    regions (diagonal touches do not count).
// Solution grid rule: fill every playable cell with the clue number of its
// region; the 18 masked-out corner cells are pinned to 0.
//
// Omissions: none.

const shape = new Shape('11x23', '0-15', 'Raw');
const graph = cellGraph(shape);

// Drawn outer black border polygon from the source line #0 (0-indexed lattice
// corners [row, col]), enclosing the 235 playable cells and excluding the 18
// white-masked corner cells.
const OUTER_POLY = [
  [10, 1], [10, 2], [11, 2], [11, 15], [10, 15], [10, 20],
  [9, 20], [9, 22], [8, 22], [8, 23], [1, 23], [1, 19],
  [0, 19], [0, 0], [10, 0], [10, 1],
];

// Drawn clued cells (1-indexed [row, col, clue]). Regions 1..15 (including the
// sole 1 and both 4s) sit on overlay VA; regions 16..18 (all 3s) sit on VB.
const CLUES = [
  [1, 1, 3],
  [2, 2, 4],
  [2, 4, 4],
  [2, 17, 3],
  [3, 3, 1],
  [3, 6, 3],
  [3, 9, 3],
  [3, 13, 3],
  [4, 7, 3],
  [4, 11, 3],
  [4, 21, 3],
  [5, 10, 3],
  [6, 5, 3],
  [6, 20, 3],
  [7, 16, 3],
  [7, 21, 3],
  [8, 17, 3],
  [9, 19, 3],
];

const LAYER_A_COUNT = 15;
const NUM_REGIONS = CLUES.length;
const NUM_PAIRS = (NUM_REGIONS * (NUM_REGIONS - 1)) / 2;

const va = graph.makeOverlay('VA');
const vb = graph.makeOverlay('VB');
const veVar = new Var('E', 'adj', NUM_PAIRS);
const vcVar = new Var('C', 'col', NUM_REGIONS);

const veId = (idx) => veVar.cell(idx + 1);
const vcId = (idx) => vcVar.cell(idx + 1);

// Ray-cast test for whether 1-indexed cell (r, c) lies inside OUTER_POLY.
const isInside = (r, c) => {
  const y = r - 0.5;
  const x = c - 0.5;
  let inside = false;
  for (let i = 0, j = OUTER_POLY.length - 1; i < OUTER_POLY.length; j = i++) {
    const [y1, x1] = OUTER_POLY[i];
    const [y2, x2] = OUTER_POLY[j];
    if (((y1 > y) !== (y2 > y)) && (x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1)) {
      inside = !inside;
    }
  }
  return inside;
};

const playable = [];
const excluded = [];
const playableSet = new Set();
for (let r = 1; r <= 11; r++) {
  for (let c = 1; c <= 23; c++) {
    const id = makeCellId(r, c);
    if (isInside(r, c)) {
      playable.push({ r, c, id });
      playableSet.add(id);
    } else {
      excluded.push(id);
    }
  }
}

// All internal orthogonal edges between playable cells.
const edges = [];
for (const { r, c, id } of playable) {
  if (r < 11) {
    const down = makeCellId(r + 1, c);
    if (playableSet.has(down)) edges.push([id, down]);
  }
  if (c < 23) {
    const right = makeCellId(r, c + 1);
    if (playableSet.has(right)) edges.push([id, right]);
  }
}

// Pair index table for unordered region pairs 0 <= i < j < 18 -> VE1..VE153.
const pairs = [];
const adjLists = Array.from({ length: NUM_REGIONS }, () => []);
for (let i = 0; i < NUM_REGIONS; i++) {
  for (let j = i + 1; j < NUM_REGIONS; j++) {
    const v = veId(pairs.length);
    pairs.push([i, j, v]);
    adjLists[i].push(v);
    adjLists[j].push(v);
  }
}

// Pin excluded corner cells to 0 on the main grid and both region layers.
const excludedGivens = excluded.flatMap((id) => [
  new Given(id, 0),
  new Given(va.at(id), 0),
  new Given(vb.at(id), 0),
]);

// Pin each clued cell to its clue value and its unique region label.
const clueGivens = CLUES.flatMap(([r, c, val], i) => {
  const id = makeCellId(r, c);
  if (i < LAYER_A_COUNT) {
    return [new Given(id, val), new Given(va.at(id), i + 1)];
  }
  return [new Given(id, val), new Given(vb.at(id), i - LAYER_A_COUNT + 1)];
});

// Tie [VA(c), VB(c), grid(c)] for each playable cell: exactly one layer is
// non-zero (VA in 1..15 or VB in 1..3), and grid(c) equals that region's clue.
// Because all VB regions carry clue 3, phase 'b' needs only the required clue
// value (0 signaling a VB region in 1..3, else VA's clue requiring VB === 0).
const cellTieSpec = NFA.encodeSpec({
  startState: { p: 'a', n: 0 },
  transition: (s, v) => {
    if (s.p === 'a') {
      if (v === 0) return { p: 'b', n: 0 };
      if (v >= 1 && v <= LAYER_A_COUNT) return { p: 'b', n: CLUES[v - 1][2] };
      return undefined;
    }
    if (s.p === 'b') {
      if (s.n === 0) {
        if (v >= 1 && v <= NUM_REGIONS - LAYER_A_COUNT) return { p: 'g', n: 3 };
        return undefined;
      }
      if (v === 0) return { p: 'g', n: s.n };
      return undefined;
    }
    if (s.p === 'g') {
      if (v === s.n) return { p: 'd', n: 0 };
      return undefined;
    }
    return undefined;
  },
  accept: (s) => s.p === 'd',
}, shape);

const cellTies = playable.map(({ id }) =>
  new NFA(cellTieSpec, 'cell-tie', [va.at(id), vb.at(id), id]),
);

// Single connected component for every region on its label layer.
const regionConnectivity = [
  ...Array.from({ length: LAYER_A_COUNT }, (_, i) => new ConnectedValues('VA', i + 1)),
  ...Array.from({ length: NUM_REGIONS - LAYER_A_COUNT }, (_, i) => new ConnectedValues('VB', i + 1)),
];

// Same-layer adjacency NFA over [ve, L(u1), L(v1), L(u2), L(v2), ...]:
// accepts iff ve in {0, 1} equals whether at least one edge joins {l1, l2}.
// State fields: p in {'i','u','v'}, need in {0,1}, seen in {0,1}, prev in {0,1,2}.
const makeSameLayerAdjSpec = (l1, l2) => NFA.encodeSpec({
  startState: { p: 'i', need: 0, seen: 0, prev: 0 },
  transition: (s, v) => {
    if (s.p === 'i') {
      if (v !== 0 && v !== 1) return undefined;
      return { p: 'u', need: v, seen: 0, prev: 0 };
    }
    if (s.p === 'u') {
      if (s.seen === 1) return { p: 'v', need: s.need, seen: 1, prev: 0 };
      const prev = v === l1 ? 1 : v === l2 ? 2 : 0;
      return { p: 'v', need: s.need, seen: 0, prev };
    }
    if (s.seen === 1) return { p: 'u', need: s.need, seen: 1, prev: 0 };
    const hit = (s.prev === 1 && v === l2) || (s.prev === 2 && v === l1) ? 1 : 0;
    if (s.need === 0 && hit === 1) return undefined;
    return { p: 'u', need: s.need, seen: hit, prev: 0 };
  },
  accept: (s) => s.p === 'u' && s.seen === s.need,
}, shape);

// Cross-layer adjacency NFA over [ve, VA(u1), VB(v1), VB(u1), VA(v1), ...]:
// accepts iff ve in {0, 1} equals whether some directed edge joins VA=lA, VB=lB.
// State fields: p in {'i','a1','b1','b2','a2'}, need/seen/m in {0,1}.
const makeCrossLayerAdjSpec = (lA, lB) => NFA.encodeSpec({
  startState: { p: 'i', need: 0, seen: 0, m: 0 },
  transition: (s, v) => {
    if (s.p === 'i') {
      if (v !== 0 && v !== 1) return undefined;
      return { p: 'a1', need: v, seen: 0, m: 0 };
    }
    if (s.p === 'a1') {
      if (s.seen === 1) return { p: 'b1', need: s.need, seen: 1, m: 0 };
      return { p: 'b1', need: s.need, seen: 0, m: v === lA ? 1 : 0 };
    }
    if (s.p === 'b1') {
      if (s.seen === 1) return { p: 'b2', need: s.need, seen: 1, m: 0 };
      const hit = s.m === 1 && v === lB ? 1 : 0;
      if (s.need === 0 && hit === 1) return undefined;
      return { p: 'b2', need: s.need, seen: hit, m: 0 };
    }
    if (s.p === 'b2') {
      if (s.seen === 1) return { p: 'a2', need: s.need, seen: 1, m: 0 };
      return { p: 'a2', need: s.need, seen: 0, m: v === lB ? 1 : 0 };
    }
    if (s.seen === 1) return { p: 'a1', need: s.need, seen: 1, m: 0 };
    const hit = s.m === 1 && v === lA ? 1 : 0;
    if (s.need === 0 && hit === 1) return undefined;
    return { p: 'a1', need: s.need, seen: hit, m: 0 };
  },
  accept: (s) => s.p === 'a1' && s.seen === s.need,
}, shape);

const adjConstraints = pairs.map(([i, j, v]) => {
  if (i < LAYER_A_COUNT && j < LAYER_A_COUNT) {
    const spec = makeSameLayerAdjSpec(i + 1, j + 1);
    const cells = [v, ...edges.flatMap(([a, b]) => [va.at(a), va.at(b)])];
    return new NFA(spec, `adj-${i + 1}-${j + 1}`, cells);
  }
  if (i >= LAYER_A_COUNT && j >= LAYER_A_COUNT) {
    const spec = makeSameLayerAdjSpec(i - LAYER_A_COUNT + 1, j - LAYER_A_COUNT + 1);
    const cells = [v, ...edges.flatMap(([a, b]) => [vb.at(a), vb.at(b)])];
    return new NFA(spec, `adj-${i + 1}-${j + 1}`, cells);
  }
  const spec = makeCrossLayerAdjSpec(i + 1, j - LAYER_A_COUNT + 1);
  const cells = [v, ...edges.flatMap(([a, b]) => [va.at(a), vb.at(b), vb.at(a), va.at(b)])];
  return new NFA(spec, `adj-${i + 1}-${j + 1}`, cells);
});

// Two-colouring: VC1..VC18 in {0, 1}, VC1 pinned to 0 to break global colour
// swap symmetry, and adjacent regions must hold different colours.
const colourGivens = Array.from({ length: NUM_REGIONS }, (_, i) =>
  i === 0 ? new Given(vcId(i), 0) : new Given(vcId(i), 0, 1),
);

const bipartiteSpec = NFA.encodeSpec({
  startState: { p: 'e', adj: 0, c: 0 },
  transition: (s, v) => {
    if (s.p === 'e') {
      if (v !== 0 && v !== 1) return undefined;
      return { p: 'c1', adj: v, c: 0 };
    }
    if (s.p === 'c1') {
      if (v !== 0 && v !== 1) return undefined;
      return { p: 'c2', adj: s.adj, c: v };
    }
    if (s.p === 'c2') {
      if (v !== 0 && v !== 1) return undefined;
      if (s.adj === 1 && s.c === v) return undefined;
      return { p: 'd', adj: 0, c: 0 };
    }
    return undefined;
  },
  accept: (s) => s.p === 'd',
}, shape);

const bipartite = pairs.map(([i, j, v]) =>
  new NFA(bipartiteSpec, 'bipartite', [v, vcId(i), vcId(j)]),
);

// Region degree clues: sum of adjacency indicators touching each region equals
// its clue value.
const degreeClues = CLUES.map(([, , val], i) => new Sum(val, ...adjLists[i]));

return [
  shape,
  va.toVar('regionA'),
  vb.toVar('regionB'),
  veVar,
  vcVar,
  ...excludedGivens,
  ...clueGivens,
  ...cellTies,
  ...regionConnectivity,
  ...adjConstraints,
  ...colourGivens,
  ...bipartite,
  ...degreeClues,
];
