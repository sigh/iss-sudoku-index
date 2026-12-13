// Title: Chequered Arromino #2
// Author: Phistomefel
// Video: https://www.youtube.com/watch?v=-CgmQDoPWfI
// Source: https://app.crackingthecryptic.com/sudoku/mhrHGrTnrM

// Rules:
// - Divide the 12x12 grid into orthogonally connected ominoes such that no two
//   ominoes of the same size share an edge. Each cell contains its omino's size.
// - It must be possible to two-colour the ominoes such that any two ominoes
//   sharing an edge have different colours (global colour swap is unnamed, so
//   R1C1 is pinned to colour 0).
// - One or more arrows in a cell indicate that the number in the cell equals the
//   number of cells of the same shading in all indicated directions combined
//   (strictly along each ray, excluding the arrow cell itself).
//
// Encoding (6 whole-grid layers = 864 cells <= 1000 MAX_SEARCH_CELLS):
// - Every arrow cell has combined ray length <= 11, so none of the 27 arrow cells
//   can lie in an omino of size >= 12; hence every omino has size <= 144 - 27 = 117.
// - Main board (0-15 Raw): lo = size % 16.
// - VH (0-15): packed shade * 8 + hi, where shade = VH >> 3 (0 or 1) and
//   hi = VH & 7 (0..7), giving size = hi * 16 + lo in 1..127.
// - VR, VC (0..11): 0-indexed (row, col) of the omino's reading-order-first root.
// - VD (0..14), VE (0..15): BFS distance from root modulo coprime 15 and 16
//   (lcm = 240 > 144 cells, preventing descent cycles and pinning exact distance).

const shape = new Shape('12x12', '0-15', 'Raw');
const graph = cellGraph(shape);
const cells = graph.cells();

const vh = graph.makeOverlay('VH');
const vr = graph.makeOverlay('VR');
const vc = graph.makeOverlay('VC');
const vd = graph.makeOverlay('VD');
const ve = graph.makeOverlay('VE');

// 30 drawn arrows across 27 cells (from the puzzle's arrow clues), grouped by
// [row, col, [[dR, dC], ...]] in 1-based grid coordinates.
const ARROW_CLUES = [
  [1, 10, [[0, -1]]],
  [2, 4, [[1, 0]]],
  [3, 1, [[-1, 1]]],
  [3, 3, [[-1, 1]]],
  [3, 5, [[-1, 0], [-1, 1]]],
  [3, 7, [[0, -1]]],
  [3, 8, [[0, -1]]],
  [3, 11, [[-1, -1]]],
  [4, 12, [[-1, -1]]],
  [5, 6, [[-1, 1]]],
  [5, 7, [[-1, 1]]],
  [6, 12, [[-1, 0]]],
  [7, 3, [[-1, 0], [-1, -1]]],
  [7, 5, [[-1, 1]]],
  [7, 7, [[0, -1]]],
  [7, 8, [[0, -1]]],
  [7, 11, [[0, -1]]],
  [8, 10, [[-1, 0]]],
  [9, 3, [[0, 1]]],
  [9, 4, [[0, 1]]],
  [10, 1, [[0, 1]]],
  [10, 6, [[0, 1]]],
  [11, 2, [[-1, 0]]],
  [11, 4, [[-1, 0]]],
  [11, 6, [[-1, 0], [1, 0]]],
  [12, 10, [[0, -1]]],
  [12, 11, [[-1, -1]]],
];

// Size = (VH & 7) * 16 + lo must be at least 1.
const nonZeroSizeKey = Pair.fnToKey((lo, hs) => lo !== 0 || (hs & 7) !== 0, shape);

// Modular distance decrements for descent (mod 15 and mod 16).
const stepDown15Key = Pair.fnToKey(
  (a, b) => a < 15 && b < 15 && b === (a + 14) % 15,
  shape,
);
const stepDown16Key = Pair.fnToKey(
  (a, b) => b === (a + 15) % 16,
  shape,
);

// Per-cell root check over [VR(u), VC(u), VD(u), VE(u)]:
// enforces VR,VC in 0..11, VD in 0..14, root <= u in reading order, and
// root == u iff (VD, VE) == (0, 0).
const makeRootSpec = (r, c) => NFA.encodeSpec({
  startState: { p: 'rr' },
  transition: (s, v) => {
    switch (s.p) {
      case 'rr':
        if (v > r) return undefined;
        return { p: v === r ? 'rc_eq' : 'rc_lt' };
      case 'rc_lt':
        return v <= 11 ? { p: 'd1_non' } : undefined;
      case 'rc_eq':
        if (v > c) return undefined;
        return { p: v === c ? 'd1_root' : 'd1_non' };
      case 'd1_root':
        return v === 0 ? { p: 'd2_root' } : undefined;
      case 'd1_non':
        if (v > 14) return undefined;
        return { p: v === 0 ? 'd2_non_z' : 'd2_non_nz' };
      case 'd2_root':
        return v === 0 ? { p: 'ok' } : undefined;
      case 'd2_non_z':
        return v !== 0 ? { p: 'ok' } : undefined;
      case 'd2_non_nz':
        return { p: 'ok' };
      default:
        return undefined;
    }
  },
  accept: (s) => s.p === 'ok',
}, shape);

// Orthogonal edge check 1 over [VH(u), VH(v), VR(u), VR(v), VC(u), VC(v)]:
// same shade iff same root (chequered two-colouring of touching ominoes).
const edgeShadeRootSpec = NFA.encodeSpec({
  startState: { p: 'su' },
  transition: (s, v) => {
    switch (s.p) {
      case 'su':
        return { p: 'sv', su: v >> 3 };
      case 'sv':
        return { p: 'rru', same: (v >> 3) === s.su };
      case 'rru':
        return v <= 11 ? { p: 'rrv', same: s.same, rru: v } : undefined;
      case 'rrv':
        if (v > 11) return undefined;
        if (s.same) return v === s.rru ? { p: 'rcu_eq' } : undefined;
        return { p: v !== s.rru ? 'rcu_any' : 'rcu_ne' };
      case 'rcu_eq':
        return v <= 11 ? { p: 'rcv_eq', rcu: v } : undefined;
      case 'rcu_ne':
        return v <= 11 ? { p: 'rcv_ne', rcu: v } : undefined;
      case 'rcu_any':
        return v <= 11 ? { p: 'rcv_any' } : undefined;
      case 'rcv_eq':
        return v === s.rcu ? { p: 'ok' } : undefined;
      case 'rcv_ne':
        return v <= 11 && v !== s.rcu ? { p: 'ok' } : undefined;
      case 'rcv_any':
        return v <= 11 ? { p: 'ok' } : undefined;
      default:
        return undefined;
    }
  },
  accept: (s) => s.p === 'ok',
}, shape);

// Orthogonal edge check 2 over [VH(u), VH(v), lo(u), lo(v)]:
// same shade implies equal (hi, lo); different shade implies unequal (hi, lo)
// (no two ominoes of the same size share an edge).
const edgeShadeSizeSpec = NFA.encodeSpec({
  startState: { p: 'hsu' },
  transition: (s, v) => {
    switch (s.p) {
      case 'hsu':
        return { p: 'hsv', su: v >> 3, hu: v & 7 };
      case 'hsv': {
        const sv = v >> 3;
        const hv = v & 7;
        if (s.su === sv) return hv === s.hu ? { p: 'lou_eq' } : undefined;
        return { p: hv !== s.hu ? 'lou_any' : 'lou_ne' };
      }
      case 'lou_eq':
        return { p: 'lov_eq', lou: v };
      case 'lou_ne':
        return { p: 'lov_ne', lou: v };
      case 'lou_any':
        return { p: 'lov_any' };
      case 'lov_eq':
        return v === s.lou ? { p: 'ok' } : undefined;
      case 'lov_ne':
        return v !== s.lou ? { p: 'ok' } : undefined;
      case 'lov_any':
        return { p: 'ok' };
      default:
        return undefined;
    }
  },
  accept: (s) => s.p === 'ok',
}, shape);

// Orthogonal edge check 3 over [VH(u), VH(v), VD(u), VD(v), VE(u), VE(v)]:
// same shade implies BFS distance residues shift by the same delta in {-1, 0, +1}.
const edgeShadeDistSpec = NFA.encodeSpec({
  startState: { p: 'su' },
  transition: (s, v) => {
    switch (s.p) {
      case 'su':
        return { p: 'sv', su: v >> 3 };
      case 'sv':
        return (v >> 3) === s.su ? { p: 'd1u' } : { p: 'skip1' };
      case 'skip1':
        return v <= 14 ? { p: 'skip2' } : undefined;
      case 'skip2':
        return v <= 14 ? { p: 'skip3' } : undefined;
      case 'skip3':
        return { p: 'skip4' };
      case 'skip4':
        return { p: 'ok' };
      case 'd1u':
        return v <= 14 ? { p: 'd1v', d1u: v } : undefined;
      case 'd1v':
        if (v > 14) return undefined;
        if (v === (s.d1u + 14) % 15) return { p: 'd2u', delta: -1 };
        if (v === s.d1u) return { p: 'd2u', delta: 0 };
        if (v === (s.d1u + 1) % 15) return { p: 'd2u', delta: 1 };
        return undefined;
      case 'd2u':
        return { p: 'd2v', target: (v + s.delta + 16) % 16 };
      case 'd2v':
        return v === s.target ? { p: 'ok' } : undefined;
      default:
        return undefined;
    }
  },
  accept: (s) => s.p === 'ok',
}, shape);

// Per-root size scan over [VD(u), VE(u), VH(u), lo(u), VR(x1), VC(x1), ...] for
// all cells x strictly after u in reading order:
// if u is a root ((VD, VE) == (0, 0)), exactly size(u) - 1 later cells name u.
const makeSizeSpec = (r, c, maxRem) => NFA.encodeSpec({
  startState: { p: 'd1' },
  transition: (s, v) => {
    switch (s.p) {
      case 'd1':
        return v === 0 ? { p: 'd2' } : { p: 'skip' };
      case 'd2':
        return v === 0 ? { p: 'hs' } : { p: 'skip' };
      case 'skip':
        return { p: 'skip' };
      case 'hs':
        return { p: 'lo', hi: v & 7 };
      case 'lo': {
        const size = s.hi * 16 + v;
        if (size < 1 || size - 1 > maxRem) return undefined;
        return { p: 'vr', rem: size - 1 };
      }
      case 'vr':
        return { p: v === r ? 'vc_hit' : 'vc_miss', rem: s.rem };
      case 'vc_miss':
        return { p: 'vr', rem: s.rem };
      case 'vc_hit':
        if (v === c) return s.rem > 0 ? { p: 'vr', rem: s.rem - 1 } : undefined;
        return { p: 'vr', rem: s.rem };
      default:
        return undefined;
    }
  },
  accept: (s) => s.p === 'skip' || (s.p === 'vr' && s.rem === 0),
}, shape);

// Arrow count over [lo(u), VH(u), VH(w1), ..., VH(wm)]:
// hi(u) must be 0 and lo(u) (1..11) must equal the count of ray cells with the
// same shade bit as u.
const arrowSpec = NFA.encodeSpec({
  startState: { p: 'lo' },
  transition: (s, v) => {
    switch (s.p) {
      case 'lo':
        return v >= 1 && v <= 11 ? { p: 'hs', rem: v } : undefined;
      case 'hs':
        return (v & 7) === 0 ? { p: 'scan', shade: v >> 3, rem: s.rem } : undefined;
      case 'scan':
        if ((v >> 3) === s.shade) {
          return s.rem > 0 ? { p: 'scan', shade: s.shade, rem: s.rem - 1 } : undefined;
        }
        return { p: 'scan', shade: s.shade, rem: s.rem };
      default:
        return undefined;
    }
  },
  accept: (s) => s.p === 'scan' && s.rem === 0,
}, shape);

const edges = cells.flatMap(u =>
  [graph.step(u, 0, 1), graph.step(u, 1, 0)]
    .filter(Boolean)
    .map(v => [u, v]),
);

const nonZeroSize = cells.map(u =>
  new Pair(nonZeroSizeKey, 'size>=1', u, vh.at(u)),
);

const rootConstraints = cells.map(u => {
  const { row, col } = parseCellId(u);
  return new NFA(
    makeRootSpec(row - 1, col - 1),
    'root',
    vr.at(u),
    vc.at(u),
    vd.at(u),
    ve.at(u),
  );
});

const descentConstraints = cells.slice(1).map(u => new Or([
  new And([new Given(vd.at(u), 0), new Given(ve.at(u), 0)]),
  ...graph.neighbours(u).map(v => new And([
    new SameValues(2, vr.at(u), vr.at(v)),
    new SameValues(2, vc.at(u), vc.at(v)),
    new Pair(stepDown15Key, 'd1-1', vd.at(u), vd.at(v)),
    new Pair(stepDown16Key, 'd2-1', ve.at(u), ve.at(v)),
  ])),
]));

const edgeConstraints = edges.flatMap(([u, v]) => [
  new NFA(
    edgeShadeRootSpec,
    'edgeShadeRoot',
    vh.at(u),
    vh.at(v),
    vr.at(u),
    vr.at(v),
    vc.at(u),
    vc.at(v),
  ),
  new NFA(
    edgeShadeSizeSpec,
    'edgeShadeSize',
    vh.at(u),
    vh.at(v),
    u,
    v,
  ),
  new NFA(
    edgeShadeDistSpec,
    'edgeShadeDist',
    vh.at(u),
    vh.at(v),
    vd.at(u),
    vd.at(v),
    ve.at(u),
    ve.at(v),
  ),
]);

const sizeConstraints = cells.map((u, idx) => {
  const { row, col } = parseCellId(u);
  const later = cells.slice(idx + 1);
  const maxRem = Math.min(later.length, 126);
  return new NFA(
    makeSizeSpec(row - 1, col - 1, maxRem),
    'size',
    vd.at(u),
    ve.at(u),
    vh.at(u),
    u,
    ...later.flatMap(x => [vr.at(x), vc.at(x)]),
  );
});

const arrowConstraints = ARROW_CLUES.map(([row, col, dirs]) => {
  const origin = makeCellId(row, col);
  const rayCells = dirs.flatMap(([dr, dc]) => graph.ray(origin, dr, dc).slice(1));
  return new NFA(
    arrowSpec,
    'arrow',
    origin,
    vh.at(origin),
    ...vh.at(rayCells),
  );
});

const vhVar = vh.toVar('hi_shade');

return [
  shape,
  vhVar,
  vr.toVar('root_row'),
  vc.toVar('root_col'),
  vd.toVar('dist_mod15'),
  ve.toVar('dist_mod16'),
  // Pin R1C1 to shade 0 (VH in 0..7) to break the global two-colour symmetry.
  new Given(vhVar.cell(1, 1), 0, 1, 2, 3, 4, 5, 6, 7),
  ...nonZeroSize,
  ...rootConstraints,
  ...descentConstraints,
  ...edgeConstraints,
  ...sizeConstraints,
  ...arrowConstraints,
];
