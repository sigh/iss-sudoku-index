// Title: Dual Summits
// Author: Vythic
// Video: https://www.youtube.com/watch?v=mhWRCRRwxgQ
// Source: https://sudokupad.app/0o34f0060w

// Rules encoded:
// - Normal 9x9 sudoku rules (widened to 1-16 for 4-bit edge masks; grid digits restricted to 1-9).
// - Killer Cages: cage digits are distinct, sum to the clue, and are NOT on any blue line.
// - Secret Summits: every non-cage cell belongs to one of exactly two connected orthogonal blue
//   lines (which may branch; acyclicity is not required by the rules).
// - Visible blue line pieces & tips: each visible 2-cell piece is a selected edge of a blue line
//   and contains at least one tip (degree-1 cell); all tips lie in the visible pieces.
// - 2x2 prohibition: per the video clarification (8:23-8:38), no 2x2 block of non-cage cells
//   may have all four cells on the same blue line.
// - Summit Lines: along every non-backtracking sequence on a blue line, digits ascend or descend
//   with 1 and 9 reversing direction (locally: every cell of degree >= 3 must be 1 or 9, and
//   every degree-2 cell with digit 2-8 must lie strictly between its two selected neighbours).
// - White Dots: orthogonally adjacent cells separated by a dot are consecutive and belong to
//   different blue lines.
// - Thermometers: digits strictly increase from bulb to tip, and all cells of a thermometer
//   belong to the same blue line.

const shape = new Shape('9x9', 16);
const graph = cellGraph(shape);

// Killer cages (drawn cages in payload, both unique=true).
const CAGES = [
  { total: 35, cells: ['R4C4', 'R4C5', 'R4C6', 'R5C6', 'R6C4', 'R6C5', 'R6C6'] },
  { total: 8, cells: ['R4C2'] },
];

// Visible blue line pieces (drawn #d6daff 2-cell segments).
const VISIBLE_PIECES = [
  ['R5C7', 'R6C7'],
  ['R1C1', 'R1C2'],
  ['R7C6', 'R7C7'],
  ['R5C4', 'R5C5'],
  ['R2C1', 'R2C2'],
  ['R5C2', 'R6C2'],
];

// Thermometers bulb-to-tip (drawn #cccf lines with #cccf bulb underlays).
const THERMOS = [
  ['R2C8', 'R3C8', 'R2C7'],
  ['R8C5', 'R8C6'],
  ['R4C1', 'R5C1'],
  ['R2C4', 'R2C5'],
  ['R9C1', 'R9C2', 'R8C1'],
  ['R3C2', 'R4C3', 'R3C4', 'R3C3'],
];

// White dots on orthogonal edges (drawn white rounded edge overlays).
const WHITE_DOTS = [
  ['R5C8', 'R5C9'],
  ['R7C1', 'R7C2'],
  ['R8C4', 'R9C4'],
  ['R6C7', 'R6C8'],
  ['R7C6', 'R8C6'],
  ['R7C3', 'R8C3'],
  ['R7C2', 'R7C3'],
  ['R6C2', 'R6C3'],
  ['R2C6', 'R3C6'],
  ['R2C4', 'R3C4'],
  ['R2C1', 'R3C1'],
  ['R2C7', 'R3C7'],
];

const cageCells = CAGES.flatMap(c => c.cells);
const cageSet = new Set(cageCells);
const nonCageCells = graph.cells().filter(c => !cageSet.has(c));
const nonCageSet = new Set(nonCageCells);

// Four orthogonal directions encoded as bits in VM (1..15): N=1, E=2, S=4, W=8.
const DIRS = [
  { dR: -1, dC: 0, bit: 1, opp: 4 },
  { dR: 0, dC: 1, bit: 2, opp: 8 },
  { dR: 1, dC: 0, bit: 4, opp: 1 },
  { dR: 0, dC: -1, bit: 8, opp: 2 },
];
const BIT_N = 1;
const BIT_E = 2;
const BIT_S = 4;
const BIT_W = 8;
const CAGE_SENTINEL = 16;

const popcount = m => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);

const visibleCellSet = new Set(VISIBLE_PIECES.flat());
const forcedBitByCell = new Map();
for (const [u, v] of VISIBLE_PIECES) {
  const pu = parseCellId(u);
  const pv = parseCellId(v);
  const dir = DIRS.find(d => pu.row + d.dR === pv.row && pu.col + d.dC === pv.col);
  forcedBitByCell.set(u, (forcedBitByCell.get(u) || 0) | dir.bit);
  forcedBitByCell.set(v, (forcedBitByCell.get(v) || 0) | dir.opp);
}

// 9x9 auxiliary overlays (cage cells pinned to CAGE_SENTINEL = 16):
// VL: blue-line label in {1, 2} (canonical symmetry break: VL(R1C1) = 1).
// VM: selected orthogonal edge bitmask in 1..15 (adjacent same-line cells need not share an edge).
// VH, VD: base-10 BFS distance from each line's reading-order root: dist = (VH-1)*10 + (VD-1),
//         with VH in 1..8, VD in 1..10 (covers 0..79; max possible distance on 71 cells is 70).
const lineOverlay = graph.makeOverlay('VL');
const maskOverlay = graph.makeOverlay('VM');
const distHiOverlay = graph.makeOverlay('VH');
const distLoOverlay = graph.makeOverlay('VD');

const firstCell = nonCageCells[0]; // R1C1
const restCells = nonCageCells.slice(1);

// Allowed edge masks per non-cage cell: subsets of in-grid non-cage neighbours,
// forcing visible-piece edges on, and requiring degree >= 2 outside visible pieces.
const allowedMasksByCell = new Map();
for (const c of nonCageCells) {
  let avail = 0;
  for (const d of DIRS) {
    const nb = graph.step(c, d.dR, d.dC);
    if (nb && nonCageSet.has(nb)) avail |= d.bit;
  }
  const forced = forcedBitByCell.get(c) || 0;
  const minDeg = visibleCellSet.has(c) ? 1 : 2;
  const masks = [];
  for (let m = 1; m <= 15; m++) {
    if ((m & ~avail) !== 0) continue;
    if ((m & forced) !== forced) continue;
    if (popcount(m) < minDeg) continue;
    masks.push(m);
  }
  allowedMasksByCell.set(c, masks);
}

// Pair predicates for edge-mask agreement and visible-piece tip requirement.
const agreeHorizKey = Pair.fnToKey((mu, mv) => Boolean(mu & BIT_E) === Boolean(mv & BIT_W), shape);
const agreeVertKey = Pair.fnToKey((mu, mv) => Boolean(mu & BIT_S) === Boolean(mv & BIT_N), shape);
const hasTipKey = Pair.fnToKey((m1, m2) => popcount(m1) === 1 || popcount(m2) === 1, shape);

// NFA: on [VM(u), VL(u), VL(v)], if edge (u->v) bit is set then VL(u) === VL(v).
// States: 'mask' -> 'any' (edge off) or 'l1' -> 'l2' (remembering label) -> 'any'.
const makeSameLineEdgeSpec = dirBit => NFA.encodeSpec({
  startState: { phase: 'mask' },
  transition: (state, val) => {
    if (state.phase === 'any') return state;
    if (state.phase === 'mask') {
      return (val & dirBit) === 0 ? { phase: 'any' } : { phase: 'l1' };
    }
    if (state.phase === 'l1') {
      return (val === 1 || val === 2) ? { phase: 'l2', label: val } : undefined;
    }
    if (state.phase === 'l2') {
      return val === state.label ? { phase: 'any' } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'any',
}, shape);

const sameLineHorizSpec = makeSameLineEdgeSpec(BIT_E);
const sameLineVertSpec = makeSameLineEdgeSpec(BIT_S);

// NFA: on [VM(u), VH(u), VD(u), VH(v), VD(v)], if edge (u->v) bit is set then |dist(u)-dist(v)| <= 1.
// Together with descent below, this fixes dist to the exact BFS distance from each line's root.
const makeDistBoundEdgeSpec = dirBit => NFA.encodeSpec({
  startState: { phase: 'mask' },
  transition: (state, val) => {
    if (state.phase === 'any') return state;
    if (state.phase === 'mask') {
      return (val & dirBit) === 0 ? { phase: 'any' } : { phase: 'hiU' };
    }
    if (state.phase === 'hiU') {
      return (val >= 1 && val <= 8) ? { phase: 'loU', hiU: val } : undefined;
    }
    if (state.phase === 'loU') {
      if (val < 1 || val > 10) return undefined;
      return { phase: 'hiV', d: (state.hiU - 1) * 10 + (val - 1) };
    }
    if (state.phase === 'hiV') {
      if (val < 1 || val > 8) return undefined;
      const base = (val - 1) * 10;
      if (base > state.d + 1 || base + 9 < state.d - 1) return undefined;
      return { phase: 'loV', d: state.d, hiV: val };
    }
    if (state.phase === 'loV') {
      if (val < 1 || val > 10) return undefined;
      const dv = (state.hiV - 1) * 10 + (val - 1);
      return Math.abs(dv - state.d) <= 1 ? { phase: 'any' } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'any',
}, shape);

const distBoundHorizSpec = makeDistBoundEdgeSpec(BIT_E);
const distBoundVertSpec = makeDistBoundEdgeSpec(BIT_S);

// NFA: on [VH(v), VD(v), VH(u), VD(u)], checks dist(v) >= 1 and dist(u) === dist(v) - 1.
const distMinusOneSpec = NFA.encodeSpec({
  startState: { phase: 'hiV' },
  transition: (state, val) => {
    if (state.phase === 'hiV') {
      return (val >= 1 && val <= 8) ? { phase: 'loV', hiV: val } : undefined;
    }
    if (state.phase === 'loV') {
      if (val < 1 || val > 10) return undefined;
      const d = (state.hiV - 1) * 10 + (val - 1);
      if (d < 1) return undefined;
      const t = d - 1;
      return { phase: 'hiU', tHi: Math.floor(t / 10) + 1, tLo: (t % 10) + 1 };
    }
    if (state.phase === 'hiU') {
      return val === state.tHi ? { phase: 'loU', tLo: state.tLo } : undefined;
    }
    if (state.phase === 'loU') {
      return val === state.tLo ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape);

// NFA: scans [VL, VH, VD] over all non-cage cells after R1C1 in reading order.
// R1C1 is pinned as line 1's sole root (dist 0). The first cell with VL=2 is line 2's sole
// root (dist 0); every other cell has dist > 0, and VL=2 must occur at least once.
const canonicalRootsSpec = NFA.encodeSpec({
  startState: { phase: 'label', seen2: false },
  transition: (state, val) => {
    if (state.phase === 'label') {
      if (val === 1) return { phase: 'hi', seen2: state.seen2, isRoot: false };
      if (val === 2) return { phase: 'hi', seen2: true, isRoot: !state.seen2 };
      return undefined;
    }
    if (state.phase === 'hi') {
      if (val < 1 || val > 8) return undefined;
      if (state.isRoot) {
        return val === 1 ? { phase: 'lo', seen2: state.seen2, isRoot: true, hiOne: true } : undefined;
      }
      return { phase: 'lo', seen2: state.seen2, isRoot: false, hiOne: val === 1 };
    }
    if (state.phase === 'lo') {
      if (val < 1 || val > 10) return undefined;
      if (state.isRoot) {
        return val === 1 ? { phase: 'label', seen2: state.seen2 } : undefined;
      }
      return (state.hiOne && val === 1) ? undefined : { phase: 'label', seen2: state.seen2 };
    }
    return undefined;
  },
  accept: state => state.phase === 'label' && state.seen2,
}, shape);

// NFA: on [VM(c), c, ...nbCells] for a cell's available non-cage neighbour bits dirBits.
// Enforces Summit Lines locally at c: degree 1 is unrestricted; degree >= 3 requires digit 1 or 9;
// degree 2 requires digit 1 or 9, or digit strictly between its two selected neighbours.
const summitSpecCache = new Map();
const getSummitSpec = dirBits => {
  const key = dirBits.join(',');
  if (summitSpecCache.has(key)) return summitSpecCache.get(key);
  const availMask = dirBits.reduce((acc, b) => acc | b, 0);
  const spec = NFA.encodeSpec({
    startState: { phase: 'mask' },
    transition: (state, val) => {
      if (state.phase === 'any') return state;
      if (state.phase === 'mask') {
        if (val < 1 || (val & ~availMask) !== 0) return undefined;
        const active = [];
        for (let p = 0; p < dirBits.length; p++) {
          if ((val & dirBits[p]) !== 0) active.push(p);
        }
        if (active.length <= 1) return { phase: 'any' };
        if (active.length >= 3) return { phase: 'branch' };
        return { phase: 'mid', i: active[0], j: active[1] };
      }
      if (state.phase === 'branch') {
        return (val === 1 || val === 9) ? { phase: 'any' } : undefined;
      }
      if (state.phase === 'mid') {
        if (val === 1 || val === 9) return { phase: 'any' };
        if (val >= 2 && val <= 8) {
          return { phase: 'scan', p: 0, i: state.i, j: state.j, mid: val, dir: 0 };
        }
        return undefined;
      }
      if (state.phase === 'scan') {
        if (val < 1 || val > 9) return undefined;
        if (state.p === state.i) {
          if (val === state.mid) return undefined;
          return {
            phase: 'scan',
            p: state.p + 1,
            i: state.i,
            j: state.j,
            mid: state.mid,
            dir: val < state.mid ? 1 : -1,
          };
        }
        if (state.p === state.j) {
          if (state.dir === 1 && !(val > state.mid)) return undefined;
          if (state.dir === -1 && !(val < state.mid)) return undefined;
          return { phase: 'any' };
        }
        return {
          phase: 'scan',
          p: state.p + 1,
          i: state.i,
          j: state.j,
          mid: state.mid,
          dir: state.dir,
        };
      }
      return undefined;
    },
    accept: state => state.phase === 'any',
  }, shape);
  summitSpecCache.set(key, spec);
  return spec;
};

// Orthogonal edges between non-cage cells (each unordered edge listed once: E or S from u).
const nonCageEdges = [];
for (const u of nonCageCells) {
  const east = graph.step(u, 0, 1);
  if (east && nonCageSet.has(east)) nonCageEdges.push({ u, v: east, horiz: true });
  const south = graph.step(u, 1, 0);
  if (south && nonCageSet.has(south)) nonCageEdges.push({ u, v: south, horiz: false });
}
const horizEdges = nonCageEdges.filter(e => e.horiz);
const vertEdges = nonCageEdges.filter(e => !e.horiz);

// Top-left cells of 2x2 blocks consisting entirely of non-cage cells.
const nonCageBlockTopLefts = graph.cells().filter(c => {
  const blk = graph.block(c, 2, 2);
  return blk && blk.every(cell => nonCageSet.has(cell));
});

// Constraint groups.
const gridDomain = graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9));

const overlayDomains = [
  lineOverlay.makeReplicate(new Given(lineOverlay.at('R1C1'), 1, 2), lineOverlay.at(nonCageCells)),
  distHiOverlay.makeReplicate(
    new Given(distHiOverlay.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8),
    distHiOverlay.at(nonCageCells),
  ),
  distLoOverlay.makeReplicate(
    new Given(distLoOverlay.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10),
    distLoOverlay.at(nonCageCells),
  ),
  ...[lineOverlay, maskOverlay, distHiOverlay, distLoOverlay].map(
    ov => ov.makeReplicate(new Given(ov.at('R1C1'), CAGE_SENTINEL), ov.at(cageCells)),
  ),
  new Given(lineOverlay.at(firstCell), 1),
  new Given(distHiOverlay.at(firstCell), 1),
  new Given(distLoOverlay.at(firstCell), 1),
  ...nonCageCells.map(c => new Given(maskOverlay.at(c), ...allowedMasksByCell.get(c))),
];

const cageConstraints = CAGES.map(({ total, cells }) => new Cage(total, ...cells));

const visibleTipConstraints = VISIBLE_PIECES.map(
  ([u, v]) => new Pair(hasTipKey, 'tip', maskOverlay.at(u), maskOverlay.at(v)),
);

const edgeConstraints = [
  maskOverlay.makeReplicate(
    new Pair(agreeHorizKey, 'edge', maskOverlay.at('R1C1'), maskOverlay.at('R1C2')),
    maskOverlay.at(horizEdges.map(e => e.u)),
  ),
  maskOverlay.makeReplicate(
    new Pair(agreeVertKey, 'edge', maskOverlay.at('R1C1'), maskOverlay.at('R2C1')),
    maskOverlay.at(vertEdges.map(e => e.u)),
  ),
  ...nonCageEdges.flatMap(({ u, v, horiz }) => [
    new NFA(
      horiz ? sameLineHorizSpec : sameLineVertSpec,
      'sameLine',
      maskOverlay.at(u),
      lineOverlay.at(u),
      lineOverlay.at(v),
    ),
    new NFA(
      horiz ? distBoundHorizSpec : distBoundVertSpec,
      'distBound',
      maskOverlay.at(u),
      distHiOverlay.at(u),
      distLoOverlay.at(u),
      distHiOverlay.at(v),
      distLoOverlay.at(v),
    ),
  ]),
];

const rootScanConstraint = new NFA(
  canonicalRootsSpec,
  'roots',
  ...restCells.flatMap(c => [lineOverlay.at(c), distHiOverlay.at(c), distLoOverlay.at(c)]),
);

const descentConstraints = restCells.map(v => {
  const masks = allowedMasksByCell.get(v);
  const branches = [
    new And([new Given(distHiOverlay.at(v), 1), new Given(distLoOverlay.at(v), 1)]),
  ];
  for (const d of DIRS) {
    const u = graph.step(v, d.dR, d.dC);
    if (!u || !nonCageSet.has(u)) continue;
    const withBit = masks.filter(m => (m & d.bit) !== 0);
    if (withBit.length === 0) continue;
    branches.push(new And([
      new Given(maskOverlay.at(v), ...withBit),
      new NFA(
        distMinusOneSpec,
        'step',
        distHiOverlay.at(v),
        distLoOverlay.at(v),
        distHiOverlay.at(u),
        distLoOverlay.at(u),
      ),
    ]));
  }
  return new Or(branches);
});

const summitConstraints = nonCageCells.flatMap(c => {
  const dirBits = [];
  const nbCells = [];
  for (const d of DIRS) {
    const nb = graph.step(c, d.dR, d.dC);
    if (nb && nonCageSet.has(nb)) {
      dirBits.push(d.bit);
      nbCells.push(nb);
    }
  }
  if (dirBits.length < 2) return [];
  return [new NFA(getSummitSpec(dirBits), 'summit', maskOverlay.at(c), c, ...nbCells)];
});

// 2x2 prohibition (video clarification, 8:23-8:38): every all-non-cage 2x2 contains both lines.
const no2x2Constraint = lineOverlay.makeReplicate(
  new ContainAtLeast('1_2', ...lineOverlay.at(graph.block('R1C1', 2, 2))),
  lineOverlay.at(nonCageBlockTopLefts),
);

const whiteDotConstraints = WHITE_DOTS.flatMap(([a, b]) => [
  new WhiteDot(a, b),
  new AllDifferent(lineOverlay.at(a), lineOverlay.at(b)),
]);

const thermoConstraints = THERMOS.flatMap(cells => [
  new Thermo(...cells),
  new SameValues(cells.length, ...lineOverlay.at(cells)),
]);

return [
  shape,
  lineOverlay.toVar('line'),
  maskOverlay.toVar('mask'),
  distHiOverlay.toVar('distHi'),
  distLoOverlay.toVar('distLo'),
  gridDomain,
  ...overlayDomains,
  ...cageConstraints,
  ...visibleTipConstraints,
  ...edgeConstraints,
  rootScanConstraint,
  ...descentConstraints,
  ...summitConstraints,
  no2x2Constraint,
  ...whiteDotConstraints,
  ...thermoConstraints,
];
