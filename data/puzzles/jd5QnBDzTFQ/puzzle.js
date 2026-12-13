// Title: Twilight Cave Fillomino
// Author: Agent
// Video: https://www.youtube.com/watch?v=jd5QnBDzTFQ
// Source: https://sudokupad.app/p636wzk7e0

// Rules encoded (all clauses):
// - 10x10 grid with no Sudoku uniqueness rules (Raw grid).
// - Fillomino: partition into orthogonally connected regions so no two regions
//   of the same size share an edge, and each cell holds its region's size
//   (represented in full generality 1..100 as 10 * VH + board).
// - Cave: shade some cells so all unshaded cells are orthogonally connected
//   and all shaded cells are orthogonally connected by shaded cells to an edge.
// - Each Fillomino region is either entirely shaded or entirely unshaded.
// - Unshaded clued cell: clue equals the sum of numbers seen orthogonally from
//   that cell (including itself; region borders block vision).
// - Shaded clued cell: clue equals the total sum of numbers in its orthogonally
//   connected group of shaded cells (which may span multiple regions).

const N = 10;
const shape = new Shape('10x10', '0-15', 'Raw');
const graph = cellGraph(shape);
const cells = graph.cells();
const cellCoords = cells.map(id => ({ id, ...parseCellId(id) }));

// Fillomino overlays: tens digit (VH), 1-indexed reading-order region root
// (VR, VC in 1..10), and coprime BFS distance residues mod 11 and mod 13
// (VA, VB; lcm 143 > 100).
const vh = graph.makeOverlay('VH');
const vr = graph.makeOverlay('VR');
const vc = graph.makeOverlay('VC');
const va = graph.makeOverlay('VA');
const vb = graph.makeOverlay('VB');

// Cave overlays:
// - VG is a 12x12 ring-padded shaded-group label layer (outer border pinned to
//   15 so ConnectedValues on 1..15 enforces border-reachability of all shaded
//   components, and ConnectedValues on 0 enforces unshaded connectivity):
//     0     = unshaded
//     1..14 = shaded component whose smallest-index clued cell is clue k
//     15    = shaded component containing no clued cells
// - VE (high, 0..2) and VF (low, 0..15) store exact BFS distance 16 * VE + VF
//   from anchor clue c_k within component k (pinned to 0 on labels 0 and 15).
//   Every clued shaded group has total sum <= 37 and cell values >= 1, so its
//   size is <= 37 and BFS distance from c_k is <= 36.
const gRing = cellGraph('12x12');
const vg = gRing.makeOverlay('VG');
const vgVar = vg.toVar('cave');
const vgAt = id => {
  const { row, col } = parseCellId(id);
  return vgVar.cell(row + 1, col + 1);
};
const ve = graph.makeOverlay('VE');
const vf = graph.makeOverlay('VF');

// Top-left corner sum clues from the 14 corner text overlays, in reading order
// (1-indexed row and col).
const CLUES = [
  { row: 1, col: 3, target: 35 },
  { row: 1, col: 7, target: 32 },
  { row: 2, col: 2, target: 35 },
  { row: 3, col: 4, target: 5 },
  { row: 3, col: 6, target: 4 },
  { row: 4, col: 1, target: 24 },
  { row: 4, col: 3, target: 15 },
  { row: 5, col: 10, target: 9 },
  { row: 6, col: 2, target: 21 },
  { row: 6, col: 7, target: 37 },
  { row: 7, col: 4, target: 15 },
  { row: 9, col: 9, target: 24 },
  { row: 10, col: 4, target: 25 },
  { row: 10, col: 6, target: 8 },
].map(cl => ({ ...cl, id: makeCellId(cl.row, cl.col) }));
const MAX_CLUE = Math.max(...CLUES.map(cl => cl.target));
const UNCLUED_SHADED = 15;

const clueIndexByCell = new Map(CLUES.map((cl, i) => [cl.id, i + 1]));

const hEdges = cells.flatMap(u => {
  const v = graph.step(u, 0, 1);
  return v ? [[u, v]] : [];
});
const vEdges = cells.flatMap(u => {
  const v = graph.step(u, 1, 0);
  return v ? [[u, v]] : [];
});
const edges = [...hEdges, ...vEdges];

// Uniform 10x10 domain restrictions via per-group Replicate.
const uniformDomains = [
  graph.makeReplicate(new Given('R1C1', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  vh.makeReplicate(new Given(vh.at('R1C1'), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10)),
  vr.makeReplicate(new Given(vr.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10)),
  vc.makeReplicate(new Given(vc.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10)),
  va.makeReplicate(new Given(va.at('R1C1'), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10)),
  vb.makeReplicate(new Given(vb.at('R1C1'), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12)),
  ve.makeReplicate(new Given(ve.at('R1C1'), 0, 1, 2)),
];

// Per-cell VG domains:
// - A clued cell c_k cannot take label 15 (unclued) or a label > k, and can
//   only share an earlier clue's label j < k when both clues have the same sum.
// - An unclued cell can only take label j if within Manhattan distance target-1.
const vgDomains = cellCoords.map(({ id, row, col }) => {
  const k = clueIndexByCell.get(id) || 0;
  const vgAllowed = k > 0
    ? [
      0,
      ...CLUES.slice(0, k - 1)
        .map((cl, j) => (cl.target === CLUES[k - 1].target ? j + 1 : null))
        .filter(v => v !== null),
      k,
    ]
    : [
      0,
      ...CLUES
        .map((cl, j) => (Math.abs(row - cl.row) + Math.abs(col - cl.col) <= cl.target - 1 ? j + 1 : null))
        .filter(v => v !== null),
      UNCLUED_SHADED,
    ];
  return new Given(vgAt(id), ...vgAllowed);
});

const ringBorderPins = gRing.cells()
  .map(id => parseCellId(id))
  .filter(({ row, col }) => row === 1 || row === N + 2 || col === 1 || col === N + 2)
  .map(({ row, col }) => new Given(vgVar.cell(row, col), UNCLUED_SHADED));

// Fillomino value range: 1 <= 10 * hi + lo <= 100.
const validNumKey = Pair.fnToKey((hi, lo) => {
  const v = 10 * hi + lo;
  return v >= 1 && v <= N * N;
}, shape);
const fillominoRanges = cells.map(id => new Pair(validNumKey, 'numRange', vh.at(id), id));

// Fillomino root validity: reads [VR, VC, VA, VB]; requires root <= (row, col)
// in reading order, and (VA === 0 && VB === 0) iff root === (row, col).
const fillominoRoots = cellCoords.map(({ id, row, col }) => {
  const spec = NFA.encodeSpec({
    startState: { phase: 'vr' },
    transition: (st, v) => {
      if (st.phase === 'vr') {
        if (v < 1 || v > row) return undefined;
        return { phase: 'vc', eqR: v === row };
      }
      if (st.phase === 'vc') {
        if (v < 1 || v > N) return undefined;
        if (st.eqR && v > col) return undefined;
        return { phase: 'va', isRoot: st.eqR && v === col };
      }
      if (st.phase === 'va') {
        if (st.isRoot) return v === 0 ? { phase: 'vb', isRoot: true } : undefined;
        return { phase: 'vb', isRoot: false, a0: v === 0 };
      }
      if (st.phase === 'vb') {
        if (st.isRoot) return v === 0 ? { phase: 'done' } : undefined;
        return (st.a0 && v === 0) ? undefined : { phase: 'done' };
      }
      return undefined;
    },
    accept: st => st.phase === 'done',
  }, shape);
  return new NFA(spec, 'fRoot', vr.at(id), vc.at(id), va.at(id), vb.at(id));
});

// Fillomino parent descent: each cell either has distance (0, 0) (root) or an
// orthogonal neighbor with the same root and distance decremented by 1 mod (11, 13).
const dec11Key = Pair.fnToKey((u, v) => v === (u + 10) % 11, shape);
const dec13Key = Pair.fnToKey((u, v) => v === (u + 12) % 13, shape);
const fillominoDescent = cells.map(id => new Or([
  new And([new Given(va.at(id), 0), new Given(vb.at(id), 0)]),
  ...graph.neighbours(id).map(nid => new And([
    new SameValues(2, vr.at(id), vr.at(nid)),
    new SameValues(2, vc.at(id), vc.at(nid)),
    new Pair(dec11Key, 'd11', va.at(id), va.at(nid)),
    new Pair(dec13Key, 'd13', vb.at(id), vb.at(nid)),
  ])),
]));

// Fillomino BFS edge bound: reads [VRu, VRv, VCu, VCv, VAu, VAv, VBu, VBv];
// when endpoints share a root, their distances differ by the same delta in
// {-1, 0, +1} mod 11 and mod 13, pinning (VA, VB) uniquely to true BFS distance.
const fDistSpec = NFA.encodeSpec({
  startState: { phase: 'vr1' },
  transition: (st, v) => {
    if (st.phase === 'skip') return st;
    if (st.phase === 'vr1') return { phase: 'vr2', x: v };
    if (st.phase === 'vr2') return v === st.x ? { phase: 'vc1' } : { phase: 'skip' };
    if (st.phase === 'vc1') return { phase: 'vc2', x: v };
    if (st.phase === 'vc2') return v === st.x ? { phase: 'va1' } : { phase: 'skip' };
    if (st.phase === 'va1') return { phase: 'va2', x: v };
    if (st.phase === 'va2') {
      for (const delta of [-1, 0, 1]) {
        if ((st.x + delta + 11) % 11 === v) return { phase: 'vb1', delta };
      }
      return undefined;
    }
    if (st.phase === 'vb1') return { phase: 'vb2', delta: st.delta, x: v };
    if (st.phase === 'vb2') {
      return (st.x + st.delta + 13) % 13 === v ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: st => st.phase === 'skip' || st.phase === 'done',
}, shape);
const fillominoEdgeDist = edges.map(([u, v]) => new NFA(
  fDistSpec, 'fDist',
  vr.at(u), vr.at(v), vc.at(u), vc.at(v), va.at(u), va.at(v), vb.at(u), vb.at(v),
));

// Fillomino region-adjacency rule: reads [VHu, VHv, u, v, VRu, VRv, VCu, VCv];
// adjacent cells share a root iff they carry the same number (no two equal-size
// regions share an edge).
const fNumEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'h1' },
  transition: (st, v) => {
    if (st.phase === 'h1') return { phase: 'h2', x: v };
    if (st.phase === 'h2') return { phase: 'l1', eqH: v === st.x };
    if (st.phase === 'l1') return { phase: 'l2', eqH: st.eqH, x: v };
    if (st.phase === 'l2') return { phase: 'r1', eqN: st.eqH && v === st.x };
    if (st.phase === 'r1') return { phase: 'r2', eqN: st.eqN, x: v };
    if (st.phase === 'r2') {
      const eqR = v === st.x;
      if (st.eqN && !eqR) return undefined;
      return { phase: 'c1', eqN: st.eqN, eqR };
    }
    if (st.phase === 'c1') return { phase: 'c2', eqN: st.eqN, eqR: st.eqR, x: v };
    if (st.phase === 'c2') {
      const eqC = v === st.x;
      if (st.eqN) return eqC ? { phase: 'done' } : undefined;
      return (st.eqR && eqC) ? undefined : { phase: 'done' };
    }
    return undefined;
  },
  accept: st => st.phase === 'done',
}, shape);
const fillominoNumEdges = edges.map(([u, v]) => new NFA(
  fNumEdgeSpec, 'fEq',
  vh.at(u), vh.at(v), u, v, vr.at(u), vr.at(v), vc.at(u), vc.at(v),
));

// Fillomino sizing: for each cell (row, col), reads [VA, VB, VH, board]
// followed by (VR, VC) of every later cell in reading order. Non-roots enter
// sink 'skip'; a root verifies exactly (10 * VH + board - 1) later cells name it.
const fillominoSizes = cellCoords.map(({ id, row, col }, idx) => {
  const later = cells.slice(idx + 1).flatMap(lid => [vr.at(lid), vc.at(lid)]);
  const maxExtra = later.length / 2;
  const spec = NFA.encodeSpec({
    startState: { phase: 'va' },
    transition: (st, v) => {
      if (st.phase === 'skip') return st;
      if (st.phase === 'va') return v === 0 ? { phase: 'vb' } : { phase: 'skip' };
      if (st.phase === 'vb') return v === 0 ? { phase: 'hi' } : { phase: 'skip' };
      if (st.phase === 'hi') return { phase: 'lo', hi: v };
      if (st.phase === 'lo') {
        const need = 10 * st.hi + v - 1;
        if (need < 0 || need > maxExtra) return undefined;
        return { phase: 'scanR', need };
      }
      if (st.phase === 'scanR') {
        return v === row ? { phase: 'matchC', need: st.need } : { phase: 'skipC', need: st.need };
      }
      if (st.phase === 'matchC') {
        if (v === col) return st.need > 0 ? { phase: 'scanR', need: st.need - 1 } : undefined;
        return { phase: 'scanR', need: st.need };
      }
      if (st.phase === 'skipC') return { phase: 'scanR', need: st.need };
      return undefined;
    },
    accept: st => st.phase === 'skip' || (st.phase === 'scanR' && st.need === 0),
  }, shape);
  return new NFA(spec, 'fSize', va.at(id), vb.at(id), vh.at(id), id, ...later);
});

// Whole-region shading: reads [VRu, VRv, VCu, VCv, VGu, VGv]; cells in the same
// Fillomino region carry the same VG value (both 0 or both the same shaded group).
const sameRegionShadeSpec = NFA.encodeSpec({
  startState: { phase: 'vr1' },
  transition: (st, v) => {
    if (st.phase === 'skip') return st;
    if (st.phase === 'vr1') return { phase: 'vr2', x: v };
    if (st.phase === 'vr2') return v === st.x ? { phase: 'vc1' } : { phase: 'skip' };
    if (st.phase === 'vc1') return { phase: 'vc2', x: v };
    if (st.phase === 'vc2') return v === st.x ? { phase: 'vg1' } : { phase: 'skip' };
    if (st.phase === 'vg1') return { phase: 'vg2', x: v };
    if (st.phase === 'vg2') return v === st.x ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: st => st.phase === 'skip' || st.phase === 'done',
}, shape);
const regionShading = edges.map(([u, v]) => new NFA(
  sameRegionShadeSpec, 'regShade',
  vr.at(u), vr.at(v), vc.at(u), vc.at(v), vgAt(u), vgAt(v),
));

// Shaded component label constancy: adjacent shaded cells share one VG label.
const shadeAgreeKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a === b, shape);
const caveGroupEdges = [
  vg.makeReplicate(
    new Pair(shadeAgreeKey, 'gEq', vgVar.cell(1, 1), vgVar.cell(1, 2)),
    hEdges.map(([u]) => vgAt(u)),
  ),
  vg.makeReplicate(
    new Pair(shadeAgreeKey, 'gEq', vgVar.cell(1, 1), vgVar.cell(2, 1)),
    vEdges.map(([u]) => vgAt(u)),
  ),
];

// Cave anchor/placeholder distance rule: reads [VG, VE, VF];
// - labels 0 and 15 pin distance to 0;
// - label k in 1..14 pins distance to 0 iff this cell is anchor clue c_k,
//   otherwise requires 1 <= 16 * VE + VF <= target_k - 1.
const caveRoots = cells.map(id => {
  const k = clueIndexByCell.get(id) || 0;
  const spec = NFA.encodeSpec({
    startState: { phase: 'vg' },
    transition: (st, v) => {
      if (st.phase === 'vg') {
        if (v === 0 || v === UNCLUED_SHADED) return { phase: 've', zero: true };
        if (v > CLUES.length) return undefined;
        return { phase: 've', zero: v === k, maxD: CLUES[v - 1].target - 1 };
      }
      if (st.phase === 've') {
        if (st.zero) return v === 0 ? { phase: 'vf', zero: true } : undefined;
        return v <= 2 ? { phase: 'vf', zero: false, maxD: st.maxD, hi: v } : undefined;
      }
      if (st.phase === 'vf') {
        if (st.zero) return v === 0 ? { phase: 'done' } : undefined;
        const d = 16 * st.hi + v;
        return (d >= 1 && d <= st.maxD) ? { phase: 'done' } : undefined;
      }
      return undefined;
    },
    accept: st => st.phase === 'done',
  }, shape);
  return new NFA(spec, 'gRoot', vgAt(id), ve.at(id), vf.at(id));
});

// Cave distance descent: reads [VEu, VFu, VEv, VFv] and checks dist(v) === dist(u) - 1.
const caveDecSpec = NFA.encodeSpec({
  startState: { phase: 'hi1' },
  transition: (st, v) => {
    if (st.phase === 'hi1') return v <= 2 ? { phase: 'lo1', hi: v } : undefined;
    if (st.phase === 'lo1') {
      const d = 16 * st.hi + v;
      return (d >= 1 && d <= MAX_CLUE - 1) ? { phase: 'hi2', target: d - 1 } : undefined;
    }
    if (st.phase === 'hi2') {
      return v === Math.floor(st.target / 16) ? { phase: 'lo2', rem: st.target % 16 } : undefined;
    }
    if (st.phase === 'lo2') return v === st.rem ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: st => st.phase === 'done',
}, shape);
const caveDescent = cells.map(id => new Or([
  new And([new Given(ve.at(id), 0), new Given(vf.at(id), 0)]),
  ...graph.neighbours(id).map(nid => new And([
    new SameValues(2, vgAt(id), vgAt(nid)),
    new NFA(caveDecSpec, 'gDec', ve.at(id), vf.at(id), ve.at(nid), vf.at(nid)),
  ])),
]));

// Cave BFS edge bound: reads [VGu, VGv, VEu, VFu, VEv, VFv]; when both cells
// carry the same clued shaded label 1..14, their distances differ by at most 1.
const caveEdgeDistSpec = NFA.encodeSpec({
  startState: { phase: 'g1' },
  transition: (st, v) => {
    if (st.phase === 'skip') return st;
    if (st.phase === 'g1') {
      return (v === 0 || v === UNCLUED_SHADED) ? { phase: 'skip' } : { phase: 'g2', g: v };
    }
    if (st.phase === 'g2') return v === st.g ? { phase: 'hi1' } : { phase: 'skip' };
    if (st.phase === 'hi1') return v <= 2 ? { phase: 'lo1', hi: v } : undefined;
    if (st.phase === 'lo1') {
      const d = 16 * st.hi + v;
      return d <= MAX_CLUE - 1 ? { phase: 'hi2', d } : undefined;
    }
    if (st.phase === 'hi2') return v <= 2 ? { phase: 'lo2', d: st.d, hi: v } : undefined;
    if (st.phase === 'lo2') {
      return Math.abs(st.d - (16 * st.hi + v)) <= 1 ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: st => st.phase === 'skip' || st.phase === 'done',
}, shape);
const caveEdgeDist = edges.map(([u, v]) => new NFA(
  caveEdgeDistSpec, 'gDist',
  vgAt(u), vgAt(v), ve.at(u), vf.at(u), ve.at(v), vf.at(v),
));

// Cave global connectivity: unshaded (0) is one connected region, and shaded
// (1..15, including the pinned outer border ring) is one connected region.
const caveConnectivity = [
  new ConnectedValues('VG', 0),
  new ConnectedValues('VG', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]),
];

// Shaded clue sums: for each clue k, reads VG[c_k] followed by (VG, VH, board)
// for every cell within Manhattan distance target-1 of c_k. If VG[c_k] !== k,
// skips (unshaded clues are checked below; shared shaded groups are checked by
// their smallest-index clue). If VG[c_k] === k, sums (10 * VH + board) over
// all cells with VG === k and accepts iff the total equals target.
const shadedClueSums = CLUES.map((cl, idx) => {
  const k = idx + 1;
  const target = cl.target;
  const scanCells = cellCoords
    .filter(({ row, col }) => Math.abs(row - cl.row) + Math.abs(col - cl.col) <= target - 1)
    .flatMap(({ id }) => [vgAt(id), vh.at(id), id]);
  const spec = NFA.encodeSpec({
    startState: { phase: 'init' },
    transition: (st, v) => {
      if (st.phase === 'skip') return st;
      if (st.phase === 'init') return v === k ? { phase: 'g', s: 0 } : { phase: 'skip' };
      if (st.phase === 'g') {
        return v === k ? { phase: 'hi', s: st.s } : { phase: 'skipHi', s: st.s };
      }
      if (st.phase === 'hi') {
        const ns = st.s + 10 * v;
        return ns <= target ? { phase: 'lo', s: ns } : undefined;
      }
      if (st.phase === 'lo') {
        const ns = st.s + v;
        return ns <= target ? { phase: 'g', s: ns } : undefined;
      }
      if (st.phase === 'skipHi') return { phase: 'skipLo', s: st.s };
      if (st.phase === 'skipLo') return { phase: 'g', s: st.s };
      return undefined;
    },
    accept: st => st.phase === 'skip' || (st.phase === 'g' && st.s === target),
  }, shape);
  return new NFA(spec, 'gSum' + k, vgAt(cl.id), ...scanCells);
});

// Unshaded clue sightlines: when VG[c_k] === 0, region borders block vision, so
// every cell seen orthogonally from c_k belongs to c_k's region and holds the
// same number s; m seen cells (including c_k) sum to m * s = target with m <= s.
// Disjoin over either VG[c_k] > 0 or each valid (s, rU, rD, rL, rR) split.
const notValKeys = new Map();
const getNotValKey = (val) => {
  if (!notValKeys.has(val)) {
    notValKeys.set(val, Pair.fnToKey((hi, lo) => 10 * hi + lo !== val, shape));
  }
  return notValKeys.get(val);
};

const unshadedSightlines = CLUES.map((cl, idx) => {
  const k = idx + 1;
  const target = cl.target;
  const nonzeroAllowed = [
    ...CLUES.slice(0, k - 1)
      .map((c2, j) => (c2.target === target ? j + 1 : null))
      .filter(v => v !== null),
    k,
  ];
  const rays = [
    graph.ray(cl.id, -1, 0).slice(1),
    graph.ray(cl.id, 1, 0).slice(1),
    graph.ray(cl.id, 0, -1).slice(1),
    graph.ray(cl.id, 0, 1).slice(1),
  ];
  const maxSeen = 1 + rays.reduce((acc, ray) => acc + ray.length, 0);

  const branches = [new Given(vgAt(cl.id), ...nonzeroAllowed)];
  for (let s = 1; s <= target && s <= N * N; s++) {
    if (target % s !== 0) continue;
    const m = target / s;
    if (m < 1 || m > s || m > maxSeen) continue;
    const extra = m - 1;
    const hiS = Math.floor(s / 10);
    const loS = s % 10;
    const stopKey = getNotValKey(s);
    for (let u = 0; u <= Math.min(extra, rays[0].length); u++) {
      for (let d = 0; d <= Math.min(extra - u, rays[1].length); d++) {
        for (let l = 0; l <= Math.min(extra - u - d, rays[2].length); l++) {
          const r = extra - u - d - l;
          if (r < 0 || r > rays[3].length) continue;
          const lens = [u, d, l, r];
          const conj = [
            new Given(vh.at(cl.id), hiS),
            new Given(cl.id, loS),
            ...lens.flatMap((len, di) => [
              ...rays[di].slice(0, len).flatMap(rid => [
                new Given(vh.at(rid), hiS),
                new Given(rid, loS),
              ]),
              ...(len < rays[di].length
                ? [new Pair(stopKey, 'stop', vh.at(rays[di][len]), rays[di][len])]
                : []),
            ]),
          ];
          branches.push(new And(conj));
        }
      }
    }
  }
  return new Or(branches);
});

return [
  shape,
  vh.toVar('tens'),
  vr.toVar('rootRow'),
  vc.toVar('rootCol'),
  va.toVar('d11'),
  vb.toVar('d13'),
  vgVar,
  ve.toVar('cDistHi'),
  vf.toVar('cDistLo'),
  ...uniformDomains,
  ...vgDomains,
  ...ringBorderPins,
  ...fillominoRanges,
  ...fillominoRoots,
  ...fillominoDescent,
  ...fillominoEdgeDist,
  ...fillominoNumEdges,
  ...fillominoSizes,
  ...regionShading,
  ...caveGroupEdges,
  ...caveRoots,
  ...caveDescent,
  ...caveEdgeDist,
  ...caveConnectivity,
  ...shadedClueSums,
  ...unshadedSightlines,
];
