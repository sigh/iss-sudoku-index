// Title: Chequered Fillomino
// Author: Robert Vollmert
// Video: https://www.youtube.com/watch?v=JxjVkOiwjP4
// Source: https://app.crackingthecryptic.com/sudoku/8q4m4JMNnJ

// Rules (Chequered Fillomino, 12x12 Raw grid):
// 1. Partition the grid into orthogonally connected areas; each cell holds its
//    area's size (no Sudoku row/column/box rules; areas may have no given or
//    multiple givens; area sizes are not capped at 9).
// 2. Orthogonally adjacent areas cannot have the same size.
// 3. Areas can be 2-coloured (orange / unshaded) so no two orthogonally
//    bordering areas share a colour.
//
// Encoding (6 layers x 144 = 864 search cells):
// Every given cell has value in 1..6, so no area of size >= 7 can contain any
// of the 32 given cells; thus every area has size <= 144 - 32 = 112 < 128.
// Split each cell's size as 16 * hi + lo (hi in 0..7, lo in 0..15):
// - Board (R#C#): lo = size % 16 (0..15).
// - VC: packed (colour * 8 + hi) in 0..15, colour in {0, 1}, hi in 0..7.
//   Pinning R1C1 to colour 0 breaks the global colour-swap symmetry.
// - VR, VK: 0-indexed (row, col) of the area's reading-order root (0..11).
// - VH, VL: base-16 BFS distance from the area's root (0..127).

const N = 12;
const MAX_AREA = 112; // 144 cells minus 32 given cells (all <= 6)
const shape = new Shape('12x12', '0-15', 'Raw');
const graph = cellGraph(shape);

const vc = graph.makeOverlay('VC');
const vr = graph.makeOverlay('VR');
const vk = graph.makeOverlay('VK');
const vh = graph.makeOverlay('VH');
const vl = graph.makeOverlay('VL');

const allCells = graph.cells();
const cellCoords = new Map(allCells.map(cell => {
  const { row, col } = parseCellId(cell);
  return [cell, { r: row - 1, c: col - 1 }];
}));
const edges = allCells.flatMap(u =>
  [[0, 1], [1, 0]]
    .map(([dr, dc]) => graph.step(u, dr, dc))
    .filter(Boolean)
    .map(v => [u, v])
);

// 32 given numbers from the 12x12 source grid, as [1-based row, col, value].
const GIVENS = [
  [1, 6, 1], [1, 9, 2], [1, 12, 1],
  [2, 3, 2], [2, 5, 5],
  [3, 9, 1], [3, 11, 1],
  [4, 1, 3], [4, 3, 1], [4, 5, 5], [4, 10, 1],
  [5, 4, 5], [5, 6, 6],
  [6, 2, 2], [6, 10, 3], [6, 12, 1],
  [7, 3, 5],
  [8, 2, 1], [8, 4, 5], [8, 8, 3], [8, 11, 3],
  [9, 1, 4], [9, 7, 4],
  [10, 6, 2], [10, 8, 4], [10, 11, 3],
  [11, 2, 1], [11, 4, 2], [11, 7, 2], [11, 10, 1],
  [12, 5, 1], [12, 12, 1],
];

const givenSet = new Set(GIVENS.map(([row, col]) => makeCellId(row, col)));
const givenConstraints = GIVENS.flatMap(([row, col, val]) => {
  const cell = makeCellId(row, col);
  // Given values are all in 1..6, so hi = 0 and VC is 0 (unshaded) or 8 (orange).
  return [
    new Given(cell, val),
    new Given(vc.at(cell), 0, 8),
  ];
});

// Size >= 1: forbid hi = 0 and lo = 0 simultaneously on non-given cells.
const nonZeroSizeKey = Pair.fnToKey((c, lo) => !((c & 7) === 0 && lo === 0), shape);
const nonZeroConstraints = allCells
  .filter(cell => !givenSet.has(cell))
  .map(cell => new Pair(nonZeroSizeKey, 'nonZeroSize', vc.at(cell), cell));

// Across every orthogonal edge (u, v): same colour iff same size (Fillomino
// forbids adjacent equal-sized areas; Chequered forbids adjacent equal-coloured
// areas, while cells in the same area share both size and colour).
// Reads [VC(u), VC(v), R(u), R(v)].
const edgeSizeSpec = NFA.encodeSpec({
  startState: { p: 'vc1' },
  transition: (s, v) => {
    if (s === 'ok') return undefined;
    if (s.p === 'vc1') return { p: 'vc2', c: v >> 3, hi: v & 7 };
    if (s.p === 'vc2') {
      const c2 = v >> 3;
      const hi2 = v & 7;
      if (s.c === c2) return s.hi === hi2 ? { p: 'eq1' } : undefined;
      return s.hi !== hi2 ? { p: 'any1' } : { p: 'ne1' };
    }
    if (s.p === 'eq1') return { p: 'eq2', lo: v };
    if (s.p === 'ne1') return { p: 'ne2', lo: v };
    if (s.p === 'any1') return { p: 'any2' };
    if (s.p === 'eq2') return v === s.lo ? 'ok' : undefined;
    if (s.p === 'ne2') return v !== s.lo ? 'ok' : undefined;
    if (s.p === 'any2') return 'ok';
    return undefined;
  },
  accept: s => s === 'ok',
}, shape);

// Across every orthogonal edge (u, v): same colour iff same root (VR, VK).
// Reads [VC(u), VC(v), VR(u), VR(v), VK(u), VK(v)].
const edgeRootSpec = NFA.encodeSpec({
  startState: { p: 'c1' },
  transition: (s, v) => {
    if (s === 'ok') return undefined;
    if (s.p === 'c1') return { p: 'c2', c: v >> 3 };
    if (s.p === 'c2') return { p: 'r1', same: s.c === (v >> 3) ? 1 : 0 };
    if (s.p === 'r1') return v < N ? { p: 'r2', same: s.same, r: v } : undefined;
    if (s.p === 'r2') {
      if (v >= N) return undefined;
      if (s.same === 1) return v === s.r ? { p: 'k1', m: 'eq' } : undefined;
      return v !== s.r ? { p: 'k1', m: 'any' } : { p: 'k1', m: 'ne' };
    }
    if (s.p === 'k1') {
      if (v >= N) return undefined;
      return s.m === 'any' ? { p: 'k2', m: 'any' } : { p: 'k2', m: s.m, k: v };
    }
    if (s.p === 'k2') {
      if (v >= N) return undefined;
      if (s.m === 'any') return 'ok';
      if (s.m === 'eq') return v === s.k ? 'ok' : undefined;
      return v !== s.k ? 'ok' : undefined;
    }
    return undefined;
  },
  accept: s => s === 'ok',
}, shape);

// Across every orthogonal edge (u, v): if same colour (same area), BFS depths
// differ by exactly 1 (orthogonal grids are bipartite, so delta = 0 never occurs).
// Reads [VC(u), VC(v), VH(u), VH(v), VL(u), VL(v)].
const edgeDepthSpec = NFA.encodeSpec({
  startState: { p: 'c1' },
  transition: (s, v) => {
    if (s === 'skip') return 'skip';
    if (s === 'ok') return undefined;
    if (s.p === 'c1') return { p: 'c2', c: v >> 3 };
    if (s.p === 'c2') return s.c === (v >> 3) ? { p: 'h1' } : 'skip';
    if (s.p === 'h1') return v <= 7 ? { p: 'h2', h: v } : undefined;
    if (s.p === 'h2') {
      if (v > 7) return undefined;
      if (v === s.h) return { p: 'l1_same' };
      if (v === s.h + 1) return { p: 'l1_up' };
      if (v === s.h - 1) return { p: 'l1_dn' };
      return undefined;
    }
    if (s.p === 'l1_same') return { p: 'l2_same', l: v };
    if (s.p === 'l1_up') return v === 15 ? { p: 'l2_want', want: 0 } : undefined;
    if (s.p === 'l1_dn') return v === 0 ? { p: 'l2_want', want: 15 } : undefined;
    if (s.p === 'l2_same') return (v === s.l + 1 || v === s.l - 1) ? 'ok' : undefined;
    if (s.p === 'l2_want') return v === s.want ? 'ok' : undefined;
    return undefined;
  },
  accept: s => s === 'ok' || s === 'skip',
}, shape);

// Base-16 increment: depth(u) = depth(v) + 1.
// Reads [VH(v), VH(u), VL(v), VL(u)].
const stepPlus1Spec = NFA.encodeSpec({
  startState: { p: 'h1' },
  transition: (s, v) => {
    if (s === 'ok') return undefined;
    if (s.p === 'h1') return v <= 7 ? { p: 'h2', h: v } : undefined;
    if (s.p === 'h2') {
      if (v > 7) return undefined;
      if (v === s.h) return { p: 'l1_same' };
      if (v === s.h + 1) return { p: 'l1_carry' };
      return undefined;
    }
    if (s.p === 'l1_same') return v < 15 ? { p: 'l2', want: v + 1 } : undefined;
    if (s.p === 'l1_carry') return v === 15 ? { p: 'l2', want: 0 } : undefined;
    if (s.p === 'l2') return v === s.want ? 'ok' : undefined;
    return undefined;
  },
  accept: s => s === 'ok',
}, shape);

// Per-cell root rule: (VR, VK) <= (r, c) in reading order, and
// (VR, VK) === (r, c) iff depth === 0. Reads [VR(u), VK(u), VH(u), VL(u)].
const rootNfas = allCells.map(cell => {
  const { r, c } = cellCoords.get(cell);
  const spec = NFA.encodeSpec({
    startState: 'r',
    transition: (s, v) => {
      if (s === 'r') {
        if (v > r) return undefined;
        return v < r ? 'nr_k' : 'eq_k';
      }
      if (s === 'nr_k') return v < N ? 'nr_h' : undefined;
      if (s === 'eq_k') {
        if (v > c) return undefined;
        return v < c ? 'nr_h' : 'rt_h';
      }
      if (s === 'rt_h') return v === 0 ? 'rt_l' : undefined;
      if (s === 'rt_l') return v === 0 ? 'ok' : undefined;
      if (s === 'nr_h') return v > 7 ? undefined : (v === 0 ? 'nr_l_nz' : 'nr_l_any');
      if (s === 'nr_l_nz') return v !== 0 ? 'ok' : undefined;
      if (s === 'nr_l_any') return 'ok';
      return undefined;
    },
    accept: s => s === 'ok',
  }, shape);
  return new NFA(spec, 'root', vr.at(cell), vk.at(cell), vh.at(cell), vl.at(cell));
});

// Descent: every cell after R1C1 is either its own root or has an orthogonal
// neighbour sharing (VR, VK) at depth - 1, ensuring each root's cells form one
// connected component with exact BFS distances.
const descents = allCells.slice(1).map(u => {
  const { r, c } = cellCoords.get(u);
  return new Or([
    new And([new Given(vr.at(u), r), new Given(vk.at(u), c)]),
    ...graph.neighbours(u).map(v => new And([
      new SameValues(2, vr.at(u), vr.at(v)),
      new SameValues(2, vk.at(u), vk.at(v)),
      new NFA(stepPlus1Spec, 'step1', vh.at(v), vh.at(u), vl.at(v), vl.at(u)),
    ])),
  ]);
});

// Area size: if u = (r, c) is a root, count all later cells w naming (r, c) as
// their root and require 1 + count === 16 * hi(u) + lo(u).
// Reads [VR(u), VK(u), VC(u), R(u), VR(w1), VK(w1), ...].
const sizeNfas = allCells.map((u, idx) => {
  const { r, c } = cellCoords.get(u);
  const later = allCells.slice(idx + 1);
  const maxSize = Math.min(MAX_AREA, 1 + later.length);
  const spec = NFA.encodeSpec({
    startState: { p: 'ur' },
    transition: (s, v) => {
      if (s === 'skip') return 'skip';
      if (s.p === 'ur') return v === r ? { p: 'uk' } : 'skip';
      if (s.p === 'uk') return v === c ? { p: 'hi' } : 'skip';
      if (s.p === 'hi') {
        const hi = v & 7;
        return 16 * hi <= maxSize ? { p: 'lo', hi } : undefined;
      }
      if (s.p === 'lo') {
        const size = 16 * s.hi + v;
        if (size < 1 || size > maxSize) return undefined;
        return { p: 'r', n: size - 1 };
      }
      if (s.p === 'r') return v === r ? { p: 'm', n: s.n } : { p: 'x', n: s.n };
      if (s.p === 'm') {
        if (v === c) return s.n > 0 ? { p: 'r', n: s.n - 1 } : undefined;
        return { p: 'r', n: s.n };
      }
      if (s.p === 'x') return { p: 'r', n: s.n };
      return undefined;
    },
    accept: s => s === 'skip' || (s.p === 'r' && s.n === 0),
  }, shape);
  return new NFA(
    spec,
    'size',
    vr.at(u),
    vk.at(u),
    vc.at(u),
    u,
    ...later.flatMap(w => [vr.at(w), vk.at(w)]),
  );
});

return [
  shape,
  vc.toVar('colourHi'),
  vr.toVar('rootRow'),
  vk.toVar('rootCol'),
  vh.toVar('depthHi'),
  vl.toVar('depthLo'),
  // Symmetry break: fix R1C1 to colour 0 (unshaded), hi in 0..7.
  new Given(vc.at(allCells[0]), 0, 1, 2, 3, 4, 5, 6, 7),
  ...givenConstraints,
  ...nonZeroConstraints,
  ...edges.map(([u, v]) => new NFA(edgeSizeSpec, 'edgeSize', vc.at(u), vc.at(v), u, v)),
  ...edges.map(([u, v]) => new NFA(edgeRootSpec, 'edgeRoot', vc.at(u), vc.at(v), vr.at(u), vr.at(v), vk.at(u), vk.at(v))),
  ...edges.map(([u, v]) => new NFA(edgeDepthSpec, 'edgeDepth', vc.at(u), vc.at(v), vh.at(u), vh.at(v), vl.at(u), vl.at(v))),
  ...rootNfas,
  ...descents,
  ...sizeNfas,
];
