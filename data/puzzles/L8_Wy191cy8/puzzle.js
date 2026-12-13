// Title: Cosmic Cages
// Author: yangang
// Video: https://www.youtube.com/watch?v=L8_Wy191cy8
// Source: https://sudokupad.app/gyouoafcwb

// Rules encoded:
// - Normal 9x9 sudoku (digits 1-9; Shape widened to 0-9 for masked-sum and
//   zero-based BFS depth Vars, with board cells restricted back to 1-9).
// - Partition of all 81 cells into orthogonally connected, 180-degree
//   rotationally symmetric galaxies, each containing its own center cell,
//   center edge pair, or center 2x2 corner. Unclued galaxies are allowed.
// - All 13 given circles are galaxy centers, and each galaxy's digits sum
//   to its circle's number (repeats allowed).
// - Orthogonally adjacent clued galaxies cannot be congruent up to rotation
//   or reflection (dihedral group D4 modulo 180-degree galaxy symmetry).
//
// Rules omitted:
// - Non-congruence up to rotation or reflection between orthogonally adjacent
//   galaxies when at least one of the two galaxies is unclued (unanchored).

const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);
const allCells = graph.cells();
const cellIndex = new Map(allCells.map((id, i) => [id, i]));

// Drawn circles and their sum labels (white circles with black borders plus
// paired text labels; cell-centered labels sit top-left in the cell).
// Center encoding: sr = r + r' (2..18), sc = c + c' (2..18),
// stored as vr = floor(sr/2) in 1..9, vc = floor(sc/2) in 1..9,
// vt = 1 + (sc % 2) + 2*(sr % 2) in 1..4:
//   1 = cell center (vr, vc)
//   2 = horizontal-pair edge (vr, vc)-(vr, vc+1)
//   3 = vertical-pair edge (vr, vc)-(vr+1, vc)
//   4 = 2x2 corner (vr, vc)..(vr+1, vc+1)
const CLUED_CIRCLES = [
  { prefix: 'MA', vr: 1, vc: 3, vt: 1, sum: 14 }, // R1C3
  { prefix: 'MB', vr: 2, vc: 7, vt: 1, sum: 21 }, // R2C7
  { prefix: 'MC', vr: 2, vc: 5, vt: 3, sum: 21 }, // edge R2C5-R3C5
  { prefix: 'MD', vr: 3, vc: 2, vt: 2, sum: 23 }, // edge R3C2-R3C3
  { prefix: 'ME', vr: 4, vc: 7, vt: 1, sum: 20 }, // R4C7
  { prefix: 'MF', vr: 4, vc: 9, vt: 1, sum: 30 }, // R4C9
  { prefix: 'MG', vr: 5, vc: 2, vt: 1, sum: 21 }, // R5C2
  { prefix: 'MH', vr: 5, vc: 5, vt: 1, sum: 9 },  // R5C5
  { prefix: 'MI', vr: 6, vc: 4, vt: 1, sum: 96 }, // R6C4
  { prefix: 'MJ', vr: 7, vc: 2, vt: 4, sum: 21 }, // corner R7C2..R8C3
  { prefix: 'MK', vr: 7, vc: 8, vt: 4, sum: 19 }, // corner R7C8..R8C9
  { prefix: 'ML', vr: 8, vc: 6, vt: 2, sum: 27 }, // edge R8C6-R8C7
  { prefix: 'MM', vr: 9, vc: 5, vt: 1, sum: 15 }, // R9C5
];

const coreCellsOf = (vr, vc, vt) => {
  const drs = vt >= 3 ? [0, 1] : [0];
  const dcs = (vt === 2 || vt === 4) ? [0, 1] : [0];
  return drs.flatMap(dr => dcs.map(dc => makeCellId(vr + dr, vc + dc)));
};

const reflectCell = (id, vr, vc, vt) => {
  const { row, col } = parseCellId(id);
  const sr = 2 * vr + (vt >= 3 ? 1 : 0);
  const sc = 2 * vc + ((vt === 2 || vt === 4) ? 1 : 0);
  const r2 = sr - row;
  const c2 = sc - col;
  if (r2 < 1 || r2 > 9 || c2 < 1 || c2 > 9) return null;
  return makeCellId(r2, c2);
};

// Overlays for galaxy identity (center coordinates) and BFS depth from the
// galaxy's center core. Depth d = 9*VH + VL covers 0..44, exceeding the max
// possible BFS distance (40) in any 180-degree symmetric 9x9 galaxy.
const centerRow = graph.makeOverlay('VR');
const centerCol = graph.makeOverlay('VC');
const centerType = graph.makeOverlay('VT');
const depthHi = graph.makeOverlay('VH');
const depthLo = graph.makeOverlay('VL');

const overlayVars = [
  centerRow.toVar('centerRow'),
  centerCol.toVar('centerCol'),
  centerType.toVar('centerType'),
  depthHi.toVar('depthHi'),
  depthLo.toVar('depthLo'),
];

// Restrict playable board cells to 1..9 (overlay domains are enforced by the
// per-cell validity NFAs below).
const boardDomain = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9), allCells, 'R1C1',
);

// Per-cell NFA over [VR, VC, VT, VH, VL]:
// Checks that the cell's 180-degree reflection across (VR, VC, VT) stays
// inside 1..9 x 1..9, and that depth == 0 iff the cell is in that center's core.
// States:
//   p=0: start
//   p=1: read VR -> remembers row-reflection validity & core-row flags for pr=0,1
//   p=2: read VC -> bitmasks okMask (valid vt bits) and coreMask (core vt bits)
//   p=3: read VT -> boolean isCore
//   p=4: read VH -> mustBeZero (for core) and vhZero (for non-core)
//   p=5: accept
const makeCellValiditySpec = (row, col) => NFA.encodeSpec({
  startState: { p: 0 },
  transition: (s, v) => {
    if (s.p === 0) {
      if (v < 1 || v > 9) return undefined;
      const rOk0 = (2 * v - row >= 1 && 2 * v - row <= 9) ? 1 : 0;
      const rOk1 = (v <= 8 && 2 * v + 1 - row >= 1 && 2 * v + 1 - row <= 9) ? 1 : 0;
      if (!rOk0 && !rOk1) return undefined;
      const rCore0 = row === v ? 1 : 0;
      const rCore1 = (row === v || row === v + 1) ? 1 : 0;
      return { p: 1, rOk0, rOk1, rCore0, rCore1 };
    }
    if (s.p === 1) {
      if (v < 1 || v > 9) return undefined;
      const cOk0 = (2 * v - col >= 1 && 2 * v - col <= 9) ? 1 : 0;
      const cOk1 = (v <= 8 && 2 * v + 1 - col >= 1 && 2 * v + 1 - col <= 9) ? 1 : 0;
      const cCore0 = col === v ? 1 : 0;
      const cCore1 = (col === v || col === v + 1) ? 1 : 0;
      const okMask =
        ((s.rOk0 && cOk0) ? 1 : 0) |
        ((s.rOk0 && cOk1) ? 2 : 0) |
        ((s.rOk1 && cOk0) ? 4 : 0) |
        ((s.rOk1 && cOk1) ? 8 : 0);
      if (okMask === 0) return undefined;
      const coreMask =
        ((s.rCore0 && cCore0) ? 1 : 0) |
        ((s.rCore0 && cCore1) ? 2 : 0) |
        ((s.rCore1 && cCore0) ? 4 : 0) |
        ((s.rCore1 && cCore1) ? 8 : 0);
      return { p: 2, okMask, coreMask };
    }
    if (s.p === 2) {
      if (v < 1 || v > 4) return undefined;
      const bit = 1 << (v - 1);
      if (!(s.okMask & bit)) return undefined;
      return { p: 3, isCore: (s.coreMask & bit) ? 1 : 0 };
    }
    if (s.p === 3) {
      if (v < 0 || v > 4) return undefined;
      if (s.isCore) return v === 0 ? { p: 4, isCore: 1, vhZero: 1 } : undefined;
      return { p: 4, isCore: 0, vhZero: v === 0 ? 1 : 0 };
    }
    if (s.p === 4) {
      if (v < 0 || v > 8) return undefined;
      if (s.isCore) return v === 0 ? { p: 5 } : undefined;
      if (s.vhZero && v === 0) return undefined;
      return { p: 5 };
    }
    return undefined;
  },
  accept: s => s.p === 5,
}, shape);

const cellValidityConstraints = allCells.map(c => {
  const { row, col } = parseCellId(c);
  return new NFA(
    makeCellValiditySpec(row, col),
    'cell-center-depth',
    centerRow.at(c), centerCol.at(c), centerType.at(c), depthHi.at(c), depthLo.at(c),
  );
});

// 6-cell NFA over [VR(a), VC(a), VT(a), VR(b), VC(b), VT(b)]:
// Enforces (center(a) == (vr, vc, vt)) IFF (center(b) == (vr, vc, vt)).
// States track step 0..6 and boolean match flags m1 (for a) and m2 (for b).
const centerIffSpecCache = new Map();
const getCenterIffSpec = (vr, vc, vt) => {
  const key = `${vr},${vc},${vt}`;
  if (!centerIffSpecCache.has(key)) {
    centerIffSpecCache.set(key, NFA.encodeSpec({
      startState: { p: 0 },
      transition: (s, v) => {
        if (s.p === 0) return { p: 1, m1: v === vr ? 1 : 0 };
        if (s.p === 1) return { p: 2, m1: (s.m1 && v === vc) ? 1 : 0 };
        if (s.p === 2) return { p: 3, m1: (s.m1 && v === vt) ? 1 : 0 };
        if (s.p === 3) return { p: 4, m1: s.m1, m2: v === vr ? 1 : 0 };
        if (s.p === 4) return { p: 5, m1: s.m1, m2: (s.m2 && v === vc) ? 1 : 0 };
        if (s.p === 5) {
          const m2 = (s.m2 && v === vt) ? 1 : 0;
          return m2 === s.m1 ? { p: 6 } : undefined;
        }
        return undefined;
      },
      accept: s => s.p === 6,
    }, shape));
  }
  return centerIffSpecCache.get(key);
};

const centerIff = (a, b, vr, vc, vt, label) => new NFA(
  getCenterIffSpec(vr, vc, vt),
  label,
  centerRow.at(a), centerCol.at(a), centerType.at(a),
  centerRow.at(b), centerCol.at(b), centerType.at(b),
);

// Every unordered pair {u, v} of distinct cells has a unique midpoint center
// (vr, vc, vt); 180-degree symmetry holds iff u and v agree on belonging to it.
const symmetryConstraints = allCells.flatMap((u, i) => {
  const pu = parseCellId(u);
  return allCells.slice(i + 1).map(v => {
    const pv = parseCellId(v);
    const sr = pu.row + pv.row;
    const sc = pu.col + pv.col;
    const vr = Math.floor(sr / 2);
    const vc = Math.floor(sc / 2);
    const vt = 1 + (sc % 2) + 2 * (sr % 2);
    return centerIff(u, v, vr, vc, vt, 'sym');
  });
});

// Corner-core cohesion: for each 2x2 corner (vr, vc, 4), tie top-left to
// top-right; combined with 180-degree symmetry, all 4 core cells move together
// so every depth-0 core is a single connected 1-, 2-, or 4-cell block.
const cornerCoreConstraints = Array.from({ length: 8 }, (_, ri) =>
  Array.from({ length: 8 }, (_, ci) => {
    const vr = ri + 1;
    const vc = ci + 1;
    return centerIff(makeCellId(vr, vc), makeCellId(vr, vc + 1), vr, vc, 4, 'corner-core');
  }),
).flat();

// Edge-distance NFA over [VR(u), VR(v), VC(u), VC(v), VT(u), VT(v),
// VH(u), VH(v), VL(u), VL(v)]:
// If u and v have different centers, jump to accept sink p=99;
// if they share a center, enforce |depth(u) - depth(v)| <= 1.
const edgeDistanceSpec = NFA.encodeSpec({
  startState: { p: 0 },
  transition: (s, v) => {
    if (s.p === 99) return { p: 99 }; // sink: centers already differ
    if (s.p === 0) return { p: 1, prev: v };
    if (s.p === 1) return v === s.prev ? { p: 2 } : { p: 99 };
    if (s.p === 2) return { p: 3, prev: v };
    if (s.p === 3) return v === s.prev ? { p: 4 } : { p: 99 };
    if (s.p === 4) return { p: 5, prev: v };
    if (s.p === 5) return v === s.prev ? { p: 6 } : { p: 99 };
    if (s.p === 6) return { p: 7, prev: v };
    if (s.p === 7) {
      const dh = v - s.prev;
      return (dh >= -1 && dh <= 1) ? { p: 8, dh } : undefined;
    }
    if (s.p === 8) return { p: 9, dh: s.dh, prev: v };
    if (s.p === 9) {
      if (s.dh === 0) return Math.abs(v - s.prev) <= 1 ? { p: 10 } : undefined;
      if (s.dh === 1) return (s.prev === 8 && v === 0) ? { p: 10 } : undefined;
      return (s.prev === 0 && v === 8) ? { p: 10 } : undefined;
    }
    return undefined;
  },
  accept: s => s.p === 10 || s.p === 99,
}, shape);

const orthoEdges = allCells.flatMap(u =>
  graph.neighbours(u)
    .filter(v => cellIndex.get(u) < cellIndex.get(v))
    .map(v => [u, v]),
);

const edgeDistanceConstraints = orthoEdges.map(([u, v]) => new NFA(
  edgeDistanceSpec,
  'bfs-edge',
  centerRow.at(u), centerRow.at(v),
  centerCol.at(u), centerCol.at(v),
  centerType.at(u), centerType.at(v),
  depthHi.at(u), depthHi.at(v),
  depthLo.at(u), depthLo.at(v),
));

// 4-cell NFA over [VH(u), VH(v), VL(u), VL(v)]: accepts iff depth(v) == depth(u) - 1.
const depthStepDownSpec = NFA.encodeSpec({
  startState: { p: 0 },
  transition: (s, v) => {
    if (s.p === 0) return { p: 1, prev: v };
    if (s.p === 1) {
      const dh = s.prev - v;
      return (dh === 0 || dh === 1) ? { p: 2, dh } : undefined;
    }
    if (s.p === 2) {
      if (s.dh === 0) return v >= 1 ? { p: 3, want: v - 1 } : undefined;
      return v === 0 ? { p: 3, want: 8 } : undefined;
    }
    if (s.p === 3) return v === s.want ? { p: 4 } : undefined;
    return undefined;
  },
  accept: s => s.p === 4,
}, shape);

// BFS descent: every cell is either depth 0 (in its galaxy's center core) or
// adjacent to a same-center neighbor at depth - 1.
const descentConstraints = allCells.map(u => new Or([
  new And([new Given(depthHi.at(u), 0), new Given(depthLo.at(u), 0)]),
  ...graph.neighbours(u).map(v => new And([
    new SameValues(2, centerRow.at(u), centerRow.at(v)),
    new SameValues(2, centerCol.at(u), centerCol.at(v)),
    new SameValues(2, centerType.at(u), centerType.at(v)),
    new NFA(
      depthStepDownSpec,
      'bfs-step',
      depthHi.at(u), depthHi.at(v), depthLo.at(u), depthLo.at(v),
    ),
  ])),
]));

// 5-cell NFA over [VR(u), VC(u), VT(u), board(u), mask(u)]:
// Sets mask(u) = board(u) when center(u) == (vr, vc, vt), else 0.
const makeMaskSpec = (vr, vc, vt) => NFA.encodeSpec({
  startState: { p: 0 },
  transition: (s, v) => {
    if (s.p === 0) return { p: 1, m: v === vr ? 1 : 0 };
    if (s.p === 1) return { p: 2, m: (s.m && v === vc) ? 1 : 0 };
    if (s.p === 2) return { p: 3, m: (s.m && v === vt) ? 1 : 0 };
    if (s.p === 3) return { p: 4, want: s.m ? v : 0 };
    if (s.p === 4) return v === s.want ? { p: 5 } : undefined;
    return undefined;
  },
  accept: s => s.p === 5,
}, shape);

const allCluedCoreSet = new Set(
  CLUED_CIRCLES.flatMap(g => coreCellsOf(g.vr, g.vc, g.vt)),
);

const cluedData = CLUED_CIRCLES.map(g => {
  const core = coreCellsOf(g.vr, g.vc, g.vt);
  const coreSet = new Set(core);
  // Candidate non-core cells: reflection lies in-grid, and neither the cell
  // nor its reflection is pinned to another clued circle's core.
  const cand = allCells.filter(u => {
    if (coreSet.has(u) || allCluedCoreSet.has(u)) return false;
    const u2 = reflectCell(u, g.vr, g.vc, g.vt);
    return u2 !== null && !allCluedCoreSet.has(u2);
  });
  const maskVar = new Var(g.prefix, `sum${g.sum}`, cand.length);
  const maskOf = new Map(cand.map((u, i) => [u, maskVar.cell(i + 1)]));
  const maskSpec = makeMaskSpec(g.vr, g.vc, g.vt);
  return { ...g, core, coreSet, cand, maskVar, maskOf, maskSpec };
});

const cluedPinConstraints = cluedData.flatMap(g =>
  g.core.flatMap(u => [
    new Given(centerRow.at(u), g.vr),
    new Given(centerCol.at(u), g.vc),
    new Given(centerType.at(u), g.vt),
  ]),
);

const cluedSumVars = cluedData.map(g => g.maskVar);

const cluedSumConstraints = cluedData.flatMap(g => [
  ...g.cand.map(u => new NFA(
    g.maskSpec,
    `mask-${g.prefix}`,
    centerRow.at(u), centerCol.at(u), centerType.at(u), u, g.maskOf.get(u),
  )),
  new Sum(g.sum, ...g.core, ...g.cand.map(u => g.maskOf.get(u))),
]);

// Non-congruence between orthogonally adjacent clued galaxies.
// Because every galaxy is 180-degree rotationally symmetric around its unique
// centroid, any dihedral congruence between A and B must map center(A) to
// center(B), leaving at most 4 linear transforms modulo 180-degree rotation:
//   I: (dr, dc) -> (dr, dc)       Fh: (dr, dc) -> (dr, -dc)
//   R90: (dr, dc) -> (-dc, dr)    Fd: (dr, dc) -> (dc, dr)
// Because board digits are 1..9, mask_k(u) > 0 iff u belongs to clued galaxy k.
const compatibleTransforms = (vtA, vtB) => {
  if ((vtA === 1 && vtB === 1) || (vtA === 4 && vtB === 4)) {
    return ['I', 'R90', 'Fh', 'Fd'];
  }
  if ((vtA === 2 && vtB === 2) || (vtA === 3 && vtB === 3)) {
    return ['I', 'Fh'];
  }
  if ((vtA === 2 && vtB === 3) || (vtA === 3 && vtB === 2)) {
    return ['R90', 'Fd'];
  }
  return [];
};

const applyTransform = (u, gA, gB, kind) => {
  const { row, col } = parseCellId(u);
  const srA = 2 * gA.vr + (gA.vt >= 3 ? 1 : 0);
  const scA = 2 * gA.vc + ((gA.vt === 2 || gA.vt === 4) ? 1 : 0);
  const srB = 2 * gB.vr + (gB.vt >= 3 ? 1 : 0);
  const scB = 2 * gB.vc + ((gB.vt === 2 || gB.vt === 4) ? 1 : 0);
  const dr = 2 * row - srA;
  const dc = 2 * col - scA;
  const [dr2, dc2] =
    kind === 'I' ? [dr, dc] :
    kind === 'R90' ? [-dc, dr] :
    kind === 'Fh' ? [dr, -dc] :
    [dc, dr];
  const r2 = (srB + dr2) / 2;
  const c2 = (scB + dc2) / 2;
  if (r2 < 1 || r2 > 9 || c2 < 1 || c2 > 9) return null;
  return makeCellId(r2, c2);
};

// Multi-segment NFA asserting: (!adjacent) || (differs at some cell).
// Active segments are drawn in order from ['singleAdj', 'pairAdj',
// 'singleDiff', 'pairDiff']. State tracks segment index, adj (0/1),
// diff (0/1; collapsed to 1 upon entering diff segments when adj==0),
// and pair alignment odd (0=even, 1=saw 0, 2=saw >0).
const nonCongruentSpecCache = new Map();
const getNonCongruentSpec = (segTypes, alwaysAdj) => {
  const key = `${alwaysAdj ? 1 : 0}:${segTypes.join(',')}`;
  if (!nonCongruentSpecCache.has(key)) {
    const multi = segTypes.length > 1;
    nonCongruentSpecCache.set(key, NFA.encodeSpec({
      startState: { seg: 0, adj: alwaysAdj ? 1 : 0, diff: 0, odd: 0 },
      transition: (s, v) => {
        if (multi && v === SEGMENT_BREAK) {
          if (s.odd !== 0) return undefined;
          const nextSeg = s.seg + 1;
          if (nextSeg >= segTypes.length) return undefined;
          const diff = (segTypes[nextSeg].endsWith('Diff') && s.adj === 0) ? 1 : s.diff;
          return { seg: nextSeg, adj: s.adj, diff, odd: 0 };
        }
        const kind = segTypes[s.seg];
        const on = v > 0 ? 1 : 0;
        if (kind === 'singleAdj') {
          return { seg: s.seg, adj: s.adj || on, diff: 0, odd: 0 };
        }
        if (kind === 'pairAdj') {
          if (s.adj === 1) return { seg: s.seg, adj: 1, diff: 0, odd: s.odd === 0 ? 1 : 0 };
          if (s.odd === 0) return { seg: s.seg, adj: 0, diff: 0, odd: on ? 2 : 1 };
          return { seg: s.seg, adj: (s.odd === 2 && on === 1) ? 1 : 0, diff: 0, odd: 0 };
        }
        if (kind === 'singleDiff') {
          return { seg: s.seg, adj: s.adj, diff: s.diff || on, odd: 0 };
        }
        if (kind === 'pairDiff') {
          if (s.diff === 1) return { seg: s.seg, adj: s.adj, diff: 1, odd: s.odd === 0 ? 1 : 0 };
          if (s.odd === 0) return { seg: s.seg, adj: s.adj, diff: 0, odd: on ? 2 : 1 };
          const hit = ((s.odd === 2) !== (on === 1)) ? 1 : 0;
          return { seg: s.seg, adj: s.adj, diff: hit, odd: 0 };
        }
        return undefined;
      },
      accept: s => s.seg === segTypes.length - 1 && s.odd === 0 && (s.adj === 0 || s.diff === 1),
    }, shape, multi ? { multiSegment: true } : {}));
  }
  return nonCongruentSpecCache.get(key);
};

const cluedNonCongruenceConstraints = cluedData.flatMap((gA, i) =>
  cluedData.slice(i + 1).flatMap(gB => {
    const transforms = compatibleTransforms(gA.vt, gB.vt);
    if (transforms.length === 0) return [];

    // Adjacency between A and B over all orthogonal grid edges.
    let alwaysAdj = false;
    const singleAdjSet = new Set();
    const pairAdj = [];
    for (const [u, v] of orthoEdges) {
      for (const [aCell, bCell] of [[u, v], [v, u]]) {
        const aCore = gA.coreSet.has(aCell);
        const aCand = gA.maskOf.has(aCell);
        const bCore = gB.coreSet.has(bCell);
        const bCand = gB.maskOf.has(bCell);
        if (aCore && bCore) alwaysAdj = true;
        else if (aCore && bCand) singleAdjSet.add(gB.maskOf.get(bCell));
        else if (aCand && bCore) singleAdjSet.add(gA.maskOf.get(aCell));
        else if (aCand && bCand) pairAdj.push(gA.maskOf.get(aCell), gB.maskOf.get(bCell));
      }
    }
    const singleAdj = [...singleAdjSet];
    if (!alwaysAdj && singleAdj.length === 0 && pairAdj.length === 0) return [];

    return transforms.map(kind => {
      const singleDiff = [];
      const pairDiff = [];
      const seenB = new Set();
      for (const p of gA.cand) {
        const pRef = reflectCell(p, gA.vr, gA.vc, gA.vt);
        if (cellIndex.get(p) > cellIndex.get(pRef)) continue;
        const q = applyTransform(p, gA, gB, kind);
        if (q !== null && gB.maskOf.has(q)) {
          pairDiff.push(gA.maskOf.get(p), gB.maskOf.get(q));
          seenB.add(q);
          seenB.add(reflectCell(q, gB.vr, gB.vc, gB.vt));
        } else {
          singleDiff.push(gA.maskOf.get(p));
        }
      }
      for (const q of gB.cand) {
        if (seenB.has(q)) continue;
        const qRef = reflectCell(q, gB.vr, gB.vc, gB.vt);
        if (cellIndex.get(q) > cellIndex.get(qRef)) continue;
        singleDiff.push(gB.maskOf.get(q));
      }

      const rawSegs = [
        ...(!alwaysAdj && singleAdj.length ? [['singleAdj', singleAdj]] : []),
        ...(!alwaysAdj && pairAdj.length ? [['pairAdj', pairAdj]] : []),
        ...(singleDiff.length ? [['singleDiff', singleDiff]] : []),
        ...(pairDiff.length ? [['pairDiff', pairDiff]] : []),
      ];
      const segTypes = rawSegs.map(([t]) => t);
      const segCells = rawSegs.map(([, cells]) => cells);
      const spec = getNonCongruentSpec(segTypes, alwaysAdj);
      const name = `noncong-${gA.prefix}-${gB.prefix}-${kind}`;
      return segCells.length === 1
        ? new NFA(spec, name, ...segCells[0])
        : new NFA(spec, name, ...segCells);
    });
  }),
);

return [
  shape,
  ...overlayVars,
  ...cluedSumVars,
  boardDomain,
  ...cellValidityConstraints,
  ...symmetryConstraints,
  ...cornerCoreConstraints,
  ...edgeDistanceConstraints,
  ...descentConstraints,
  ...cluedPinConstraints,
  ...cluedSumConstraints,
  ...cluedNonCongruenceConstraints,
];
