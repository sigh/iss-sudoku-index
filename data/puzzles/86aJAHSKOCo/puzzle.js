// Title: Modular Fillomino
// Author: Math Pesto
// Video: https://www.youtube.com/watch?v=86aJAHSKOCo
// Source: https://sudokupad.app/polbu9hw3d?setting-conflictchecker=0

// 12x12 Raw grid (no Sudoku row/column/box uniqueness).
// Rules encoded:
// - Fillomino: partition into orthogonally connected polyominoes where each
//   cell holds its polyomino's size (1..144) and equal-sized polyominoes may
//   not share an edge.
// - Modular Loop: single non-empty orthogonally connected loop that does not
//   touch itself orthogonally (diagonal touches allowed); every three
//   consecutive loop cells hold numbers congruent to 0, 1, and 2 mod 3.
// - Arrows: each arrow cell's number equals the total count of loop cells
//   strictly along its indicated ray direction(s).
//
// Encoding across 6 whole-grid layers (864 <= 1000 search cells) on a 0..15
// alphabet:
// - Main board: lo = size % 15 (0..14); since 3 | 15, size % 3 === lo % 3.
// - VH: hi = floor(size / 15) (0..9), so size = 15 * hi + lo in 1..144.
// - VR, VC: 1-indexed (row, col) of the polyomino's first cell in reading order.
// - VL: packs loop membership and BFS depth mod 8: 0..7 = off-loop (d1 = v),
//   8..15 = on-loop (d1 = v - 8).
// - VD: BFS depth mod 15 (0..14).
// Coprime moduli (8, 15) give period 120. Partitioning the 12x12 grid into 36
// disjoint 2x2 blocks bounds every induced path or cycle at <= 36 * 3 = 108
// vertices, so BFS depth <= 107 < 120 and no rootless descent cycle of length
// 120 can exist.

const BASE = 15;
const MAX_AREA = 144;
const shape = new Shape('12x12', '0-15', 'Raw');
const graph = cellGraph(shape);
const gridCells = graph.cells();

const VH = graph.makeOverlay('VH');
const VR = graph.makeOverlay('VR');
const VC = graph.makeOverlay('VC');
const VL = graph.makeOverlay('VL');
const VD = graph.makeOverlay('VD');

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// Domain restrictions on each layer (VL uses all 0..15).
const domains = [
  graph.makeReplicate(new Given(gridCells[0], ...range(0, 14))),
  VH.makeReplicate(new Given(VH.cells()[0], ...range(0, 9))),
  VR.makeReplicate(new Given(VR.cells()[0], ...range(1, 12))),
  VC.makeReplicate(new Given(VC.cells()[0], ...range(1, 12))),
  VD.makeReplicate(new Given(VD.cells()[0], ...range(0, 14))),
];

// Valid Fillomino sizes: 1 <= 15 * hi + lo <= 144.
const validSizeKey = Pair.fnToKey((lo, hi) => {
  const size = BASE * hi + lo;
  return size >= 1 && size <= MAX_AREA;
}, shape);
const validSizes = gridCells.map(c => new Pair(validSizeKey, 'size', c, VH.at(c)));

// Root invariants per cell (r, c): root <= (r, c) in reading order, and
// (d1, d2) === (0, 0) iff the cell is its own root.
const makeRootSpec = (r, c) => NFA.encodeSpec({
  startState: { p: 'rr' },
  transition: (state, v) => {
    switch (state.p) {
      case 'rr':
        if (v < 1 || v > r) return undefined;
        return { p: 'rc', eqR: v === r };
      case 'rc':
        if (v < 1 || v > 12) return undefined;
        if (state.eqR && v > c) return undefined;
        return { p: 'd1', isRoot: state.eqR && v === c };
      case 'd1': {
        const d1Zero = (v & 7) === 0;
        if (state.isRoot) return d1Zero ? { p: 'd2', needZero: true } : undefined;
        return { p: 'd2', needZero: false, d1Zero };
      }
      case 'd2':
        if (state.needZero) return v === 0 ? { p: 'ok' } : undefined;
        return (state.d1Zero && v === 0) ? undefined : { p: 'ok' };
      default:
        return undefined;
    }
  },
  accept: state => state.p === 'ok',
}, shape);

const rootInvariants = gridCells.map(cell => {
  const { row, col } = parseCellId(cell);
  return new NFA(makeRootSpec(row, col), 'root',
    VR.at(cell), VC.at(cell), VL.at(cell), VD.at(cell));
});

// Descent per cell: either the cell is its own root, or an orthogonal neighbour
// shares the same root and has BFS depth one less mod 8 and mod 15.
const d1DecKey = Pair.fnToKey((a, b) => (b & 7) === (((a & 7) + 7) % 8), shape);
const d2DecKey = Pair.fnToKey((a, b) => b === ((a + 14) % 15), shape);

const descents = gridCells.map(cell => {
  const { row, col } = parseCellId(cell);
  const rootBranch = new And([
    new Given(VR.at(cell), row),
    new Given(VC.at(cell), col),
  ]);
  const stepBranches = graph.neighbours(cell).map(nb => new And([
    new SameValues(2, VR.at(cell), VR.at(nb)),
    new SameValues(2, VC.at(cell), VC.at(nb)),
    new Pair(d1DecKey, 'd1dec', VL.at(cell), VL.at(nb)),
    new Pair(d2DecKey, 'd2dec', VD.at(cell), VD.at(nb)),
  ]));
  return new Or([rootBranch, ...stepBranches]);
});

// All 264 orthogonal edges (right and down from each cell).
const edges = gridCells.flatMap(u => [[0, 1], [1, 0]]
  .map(([dR, dC]) => graph.step(u, dR, dC))
  .filter(Boolean)
  .map(v => [u, v]));

// Fillomino edge rule: equal sizes iff same root.
// Reads [VH(u), VH(v), lo(u), lo(v), VR(u), VR(v), VC(u), VC(v)].
const fillominoEdgeSpec = NFA.encodeSpec({
  startState: { p: 'hu' },
  transition: (s, v) => {
    switch (s.p) {
      case 'hu': return { p: 'hv', hu: v };
      case 'hv': return { p: 'lu', sameH: v === s.hu };
      case 'lu': return s.sameH ? { p: 'lv', lu: v } : { p: 'lv_diff' };
      case 'lv': return { p: 'ru', sameS: v === s.lu };
      case 'lv_diff': return { p: 'ru', sameS: false };
      case 'ru': return { p: 'rv', sameS: s.sameS, ru: v };
      case 'rv': {
        const sameR = v === s.ru;
        if (s.sameS && !sameR) return undefined;
        return sameR ? { p: 'cu', sameS: s.sameS } : { p: 'skip2' };
      }
      case 'cu': return { p: 'cv', sameS: s.sameS, cu: v };
      case 'cv': return (v === s.cu) === s.sameS ? { p: 'ok' } : undefined;
      case 'skip2': return { p: 'skip1' };
      case 'skip1': return { p: 'ok' };
      default: return undefined;
    }
  },
  accept: s => s.p === 'ok',
}, shape);

// BFS distance bound across orthogonal edges: if same root, depths differ by
// the same delta in {-1, +1} mod 8 and mod 15 (orthogonal edges flip parity on
// a bipartite grid, so delta = 0 is impossible).
// Reads [VR(u), VR(v), VC(u), VC(v), VL(u), VL(v), VD(u), VD(v)].
const distanceEdgeSpec = NFA.encodeSpec({
  startState: { p: 'ru' },
  transition: (s, v) => {
    switch (s.p) {
      case 'ru': return { p: 'rv', ru: v };
      case 'rv': return v === s.ru ? { p: 'cu' } : { p: 'skip', left: 6 };
      case 'cu': return { p: 'cv', cu: v };
      case 'cv': return v === s.cu ? { p: 'd1u' } : { p: 'skip', left: 4 };
      case 'd1u': return { p: 'd1v', d1u: v & 7 };
      case 'd1v': {
        const diff = ((v & 7) - s.d1u + 8) % 8;
        if (diff === 1) return { p: 'd2u', dir: 1 };
        if (diff === 7) return { p: 'd2u', dir: -1 };
        return undefined;
      }
      case 'd2u': return { p: 'd2v', dir: s.dir, d2u: v };
      case 'd2v': {
        const want = s.dir === 1 ? 1 : 14;
        return ((v - s.d2u + 15) % 15) === want ? { p: 'ok' } : undefined;
      }
      case 'skip': return s.left > 1 ? { p: 'skip', left: s.left - 1 } : { p: 'ok' };
      default: return undefined;
    }
  },
  accept: s => s.p === 'ok',
}, shape);

const edgeConstraints = edges.flatMap(([u, v]) => [
  new NFA(fillominoEdgeSpec, 'fedge',
    VH.at(u), VH.at(v), u, v, VR.at(u), VR.at(v), VC.at(u), VC.at(v)),
  new NFA(distanceEdgeSpec, 'dedge',
    VR.at(u), VR.at(v), VC.at(u), VC.at(v), VL.at(u), VL.at(v), VD.at(u), VD.at(v)),
]);

// Fillomino size scan per candidate root u = (r, c): if u is its own root,
// exactly size(u) - 1 strictly later cells in reading order share root (r, c).
// Reads [VR(u), VC(u), VH(u), lo(u), VR(w1), VC(w1), ..., VR(wM), VC(wM)].
const makeSizeScanSpec = (r, c, maxLater) => NFA.encodeSpec({
  startState: { p: 'selfR' },
  transition: (s, v) => {
    switch (s.p) {
      case 'selfR': return v === r ? { p: 'selfC' } : { p: 'skip' };
      case 'selfC': return v === c ? { p: 'hi' } : { p: 'skip' };
      case 'hi': return BASE * v <= maxLater + 1 ? { p: 'lo', hi: v } : undefined;
      case 'lo': {
        const rem = BASE * s.hi + v - 1;
        return (rem >= 0 && rem <= maxLater) ? { p: 'r', rem } : undefined;
      }
      case 'r': return { p: v === r ? 'cm' : 'cn', rem: s.rem };
      case 'cm':
        if (v === c) return s.rem > 0 ? { p: 'r', rem: s.rem - 1 } : undefined;
        return { p: 'r', rem: s.rem };
      case 'cn': return { p: 'r', rem: s.rem };
      case 'skip': return { p: 'skip' };
      default: return undefined;
    }
  },
  accept: s => s.p === 'skip' || (s.p === 'r' && s.rem === 0),
}, shape);

const sizeScans = gridCells.map((cell, idx) => {
  const { row, col } = parseCellId(cell);
  const later = gridCells.slice(idx + 1);
  const spec = makeSizeScanSpec(row, col, later.length);
  const tail = later.flatMap(w => [VR.at(w), VC.at(w)]);
  return new NFA(spec, 'fsize', VR.at(cell), VC.at(cell), VH.at(cell), cell, ...tail);
});

// Modular loop: single orthogonally connected component of on-loop cells (VL in
// 8..15), every on-loop cell has exactly 2 orthogonal on-loop neighbours (which
// forbids orthogonal self-touching and branching), and every on-loop cell plus
// its two on-loop neighbours carry residues {0, 1, 2} mod 3.
const loopModSpec = NFA.encodeSpec({
  startState: { p: 'uOn' },
  transition: (s, v) => {
    switch (s.p) {
      case 'uOn': return v >= 8 ? { p: 'uLo' } : { p: 'skip' };
      case 'uLo': return { p: 'nbOn', deg: 0, mask: 1 << (v % 3) };
      case 'nbOn': return v >= 8
        ? { p: 'nbLoOn', deg: s.deg, mask: s.mask }
        : { p: 'nbLoOff', deg: s.deg, mask: s.mask };
      case 'nbLoOff': return { p: 'nbOn', deg: s.deg, mask: s.mask };
      case 'nbLoOn': {
        if (s.deg >= 2) return undefined;
        const bit = 1 << (v % 3);
        if (s.mask & bit) return undefined;
        return { p: 'nbOn', deg: s.deg + 1, mask: s.mask | bit };
      }
      case 'skip': return { p: 'skip' };
      default: return undefined;
    }
  },
  accept: s => s.p === 'skip' || (s.p === 'nbOn' && s.deg === 2 && s.mask === 7),
}, shape);

const modularLoop = [
  new ConnectedValues('VL', range(8, 15)),
  ...gridCells.map(cell => new NFA(loopModSpec, 'loopmod',
    VL.at(cell), cell, ...graph.neighbours(cell).flatMap(nb => [VL.at(nb), nb]))),
];

// Arrows: 45 drawn black arrows across 20 cells (1-indexed [row, col, dirs]).
const DIRS = {
  N: [-1, 0], NE: [-1, 1], E: [0, 1], SE: [1, 1],
  S: [1, 0], SW: [1, -1], W: [0, -1], NW: [-1, -1],
};
const arrowSpecs = [
  [1, 3, ['S', 'SW']],
  [1, 8, ['E', 'SE']],
  [2, 8, ['SE']],
  [3, 7, ['E']],
  [3, 12, ['N']],
  [4, 7, ['NW', 'NE', 'SE']],
  [4, 9, ['E']],
  [4, 11, ['N']],
  [5, 5, ['NW', 'N']],
  [5, 6, ['N', 'E']],
  [5, 10, ['NW', 'N', 'NE', 'SE']],
  [7, 5, ['W', 'NW', 'N', 'NE', 'S']],
  [7, 8, ['W']],
  [8, 10, ['NW', 'N']],
  [9, 6, ['N', 'NE', 'E', 'SE', 'S']],
  [9, 8, ['W', 'E', 'S']],
  [9, 9, ['N', 'NE', 'S']],
  [9, 10, ['N', 'NE', 'S']],
  [11, 9, ['NE']],
  [12, 3, ['NW', 'N']],
];

// Counts on-loop cells (VL >= 8) across all rays of an arrow cell and equates
// the total to 15 * hi + lo (capped at max ray count 26).
const MAX_ARROW_RAY = 26;
const arrowCountSpec = NFA.encodeSpec({
  startState: { p: 'hi' },
  transition: (s, v) => {
    switch (s.p) {
      case 'hi': return BASE * v <= MAX_ARROW_RAY ? { p: 'lo', hi: v } : undefined;
      case 'lo': {
        const rem = BASE * s.hi + v;
        return (rem >= 1 && rem <= MAX_ARROW_RAY) ? { p: 'scan', rem } : undefined;
      }
      case 'scan':
        if (v >= 8) return s.rem > 0 ? { p: 'scan', rem: s.rem - 1 } : undefined;
        return { p: 'scan', rem: s.rem };
      default: return undefined;
    }
  },
  accept: s => s.p === 'scan' && s.rem === 0,
}, shape);

const rayCells = (r, c, dirs) => dirs.flatMap(d => {
  const [dr, dc] = DIRS[d];
  const out = [];
  for (let nr = r + dr, nc = c + dc; nr >= 1 && nr <= 12 && nc >= 1 && nc <= 12; nr += dr, nc += dc) {
    out.push(makeCellId(nr, nc));
  }
  return out;
});

const arrows = arrowSpecs.map(([r, c, dirs]) => {
  const cell = makeCellId(r, c);
  return new NFA(arrowCountSpec, 'arrow',
    VH.at(cell), cell, ...VL.at(rayCells(r, c, dirs)));
});

return [
  shape,
  VH.toVar('hi'),
  VR.toVar('rootRow'),
  VC.toVar('rootCol'),
  VL.toVar('loopDepth1'),
  VD.toVar('depth2'),
  ...domains,
  ...validSizes,
  ...rootInvariants,
  ...descents,
  ...edgeConstraints,
  ...sizeScans,
  ...modularLoop,
  ...arrows,
];
