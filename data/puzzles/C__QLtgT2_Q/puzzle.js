// Title: Habitat 67
// Author: Shintaro Fushida-Hardy
// Video: https://www.youtube.com/watch?v=C__QLtgT2_Q
// Source: https://sudokupad.app/581lub7qrf

// Rules:
// - 14x14 Fillomino (no Sudoku row/col/box rules): subdivide the grid into
//   orthogonally connected regions such that regions of the same size do not
//   share a border; each cell's value equals its region size. Each '?' is a
//   deduced digit 1-9 (so '?8' is in {18, 28, ..., 98}).
// - Dutch flat mates: every 5 has a 1 directly above it or a 9 directly below
//   it (or both).
// - Mod-3 groups: all cells with values equal mod 3 form a single orthogonally
//   connected group (3 groups total).
// - Answer convention: main grid holds 1-9 for single-digit regions and 0 for
//   2-digit regions (>= 10).
//
// Encoding fits in 999 <= 1000 search cells (5 whole-grid layers + 19 size Vars):
// - Main board (0..9): 1..9 for single-digit regions, 0 for big regions (>= 10).
// - Small regions (size <= 9) use canonical reading-order root (VR=row, VC=col)
//   and exact BFS depth (VD in 0..8), with size scans restricted to Manhattan
//   distance <= 8.
// - Big regions (size >= 10) share the same layers: VD holds label 1..11 (1 =
//   the 13-region at R10C4, 2 = the ?8-region at R11C4, 3..11 = optional extra
//   big regions in reading order of first cell), and (VR mod 15, VC mod 16)
//   holds coprime BFS depth residues (lcm 240 > 196).
// - Why at most 11 big regions (and max optional size 99):
//   Pairwise Manhattan distances among the 13 single-digit givens force 13
//   disjoint single-digit regions totalling 60 cells (two 1s, two 2s, one 4,
//   four 5s, two 6s, two 9s). Under Dutch flat mates, the 20 cells of those
//   four 5-regions require 20 distinct mate cells of value 1 or 9. Either a
//   third 9-region exists (+9 cells), or R2C1=9 (forced below R1C1=5) joins
//   R7C4=9 via a shortest path (dist 8), whose 5 vertical steps prevent at
//   least 5 of its cells from sitting below a 5; then the two given 9-regions
//   supply at most 4+9=13 mates, forcing >= 5 new 1-cells plus R12C1=? (+1,
//   unreachable from all 13 given regions and all 5-mate zones) = >= 6 new
//   single-digit cells. Together with R10C4=13 and R11C4=?8 (>= 18), at least
//   66+31=97 cells are accounted for, leaving <= 99 cells (<= 9 optional big
//   regions of size 10..99, so <= 11 big regions total, none >= 100).
// - VM (0..2) holds value mod 3 for ConnectedValues. VQ (1..9) is the tens
//   digit of region 2 (?8); VT1..VT9 and VO1..VO9 are base-10 sizes (0 or
//   10..99) of optional big regions 3..11.

const SIZE = 14;
const MAX_BIG = 11;
const OPT_BIG = MAX_BIG - 2; // 9 optional big regions (labels 3..11)

const shape = new Shape('14x14', '0-15', 'Raw');
const graph = cellGraph(shape);
const allCells = graph.cells();
const cellCoords = allCells.map(c => parseCellId(c));

const vr = graph.makeOverlay('VR');
const vc = graph.makeOverlay('VC');
const vd = graph.makeOverlay('VD');
const vm = graph.makeOverlay('VM');

const qVarDecl = new Var('Q', 'q8-tens', 1);
const tVarDecl = new Var('T', 'big-tens', OPT_BIG);
const oVarDecl = new Var('O', 'big-ones', OPT_BIG);
const [qVar] = qVarDecl.cells();
const tVars = tVarDecl.cells();
const oVars = oVarDecl.cells();
const allSizeVars = [qVar, ...tVars.flatMap((t, i) => [t, oVars[i]])];

// Single-digit givens from the grid cells.
const singleGivens = [
  [1, 1, 5], [1, 7, 4], [2, 13, 5], [4, 3, 1], [5, 7, 5], [5, 11, 1],
  [7, 3, 2], [7, 4, 9], [7, 12, 6], [8, 9, 2], [10, 9, 6], [13, 13, 9],
  [13, 14, 5],
];

// Text underlays: 13 at R10C4, ?8 at R11C4, ? (1..9) at R4C14 and R12C1.
const c13 = makeCellId(10, 4);
const cq8 = makeCellId(11, 4);
const cQ1 = makeCellId(4, 14);
const cQ2 = makeCellId(12, 1);

const givens = [
  ...singleGivens.map(([r, c, v]) => new Given(makeCellId(r, c), v)),
  new Given(c13, 0),
  new Given(vd.at(c13), 1),
  new Given(vm.at(c13), 1),
  new Given(cq8, 0),
  new Given(vd.at(cq8), 2),
  new Given(cQ1, 1, 2, 3, 4, 5, 6, 7, 8, 9),
  new Given(cQ2, 1, 2, 3, 4, 5, 6, 7, 8, 9),
  new Given(qVar, 1, 2, 3, 4, 5, 6, 7, 8, 9),
  ...tVars.map(v => new Given(v, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  ...oVars.map(v => new Given(v, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9)),
];

// Optional big-region size validity (0 or 10..99) and contiguous active labels.
const optSizeValidKey = Pair.fnToKey((t, o) => t === 0 ? o === 0 : t <= 9 && o <= 9, shape);
const optOrderKey = Pair.fnToKey((a, b) => a > 0 || b === 0, shape);
const optSizeConstraints = [
  ...tVars.map((t, i) => new Pair(optSizeValidKey, 'opt-size', t, oVars[i])),
  ...tVars.slice(0, -1).map((t, i) => new Pair(optOrderKey, 'opt-order', t, tVars[i + 1])),
];

// Per-cell domain, small-region root/depth consistency, and small-cell mod-3.
// Reads [G, VR, VC, VD, VM]:
// - Small (G in 1..9): (VR,VC) <= (r,c) in reading order; VD=0 iff (VR,VC)=(r,c)
//   else 1 <= VD <= G-1; VM = G % 3.
// - Big (G = 0): VR in 0..14, VC in 0..15, VD in 1..11, VM in 0..2.
const makeCellSpec = (r, c) => NFA.encodeSpec({
  startState: { phase: 'g' },
  transition: (s, val) => {
    switch (s.phase) {
      case 'g':
        if (val === 0) return { phase: 'br' };
        if (val >= 1 && val <= 9) return { phase: 'sr', g: val };
        return undefined;
      case 'sr':
        if (val < 1 || val > r) return undefined;
        return { phase: 'sc', g: s.g, sameRow: val === r };
      case 'sc':
        if (val < 1 || val > SIZE) return undefined;
        if (s.sameRow && val > c) return undefined;
        return { phase: 'sd', g: s.g, isRoot: s.sameRow && val === c };
      case 'sd':
        if (s.isRoot) return val === 0 ? { phase: 'sm', want: s.g % 3 } : undefined;
        return (val >= 1 && val <= s.g - 1) ? { phase: 'sm', want: s.g % 3 } : undefined;
      case 'sm':
        return val === s.want ? { phase: 'done' } : undefined;
      case 'br':
        return val <= 14 ? { phase: 'bc' } : undefined;
      case 'bc':
        return { phase: 'bd' };
      case 'bd':
        return (val >= 1 && val <= MAX_BIG) ? { phase: 'bm' } : undefined;
      case 'bm':
        return val <= 2 ? { phase: 'done' } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'done',
}, shape);

const cellConsistency = allCells.map((cell, i) => {
  const { row, col } = cellCoords[i];
  return new NFA(
    makeCellSpec(row, col),
    'cell-state',
    cell, vr.at(cell), vc.at(cell), vd.at(cell), vm.at(cell),
  );
});

// Unified BFS descent per cell: either a small root (G in 1..9, VD=0), a big
// root (G=0, VR=0, VC=0), or an orthogonal neighbour in the same region with
// depth one smaller (exact for small; -1 mod 15 and -1 mod 16 for big).
const smallPrevKey = Pair.fnToKey((a, b) => a >= 1 && a <= 8 && b === a - 1, shape);
const mod15PrevKey = Pair.fnToKey((a, b) => a <= 14 && b === (a + 14) % 15, shape);
const mod16PrevKey = Pair.fnToKey((a, b) => b === (a + 15) % 16, shape);

const descent = allCells.map(cell => {
  const nbs = graph.neighbours(cell);
  return new Or([
    new And([new Given(cell, 1, 2, 3, 4, 5, 6, 7, 8, 9), new Given(vd.at(cell), 0)]),
    new And([new Given(cell, 0), new Given(vr.at(cell), 0), new Given(vc.at(cell), 0)]),
    ...nbs.flatMap(nb => [
      new And([
        new Given(cell, 1, 2, 3, 4, 5, 6, 7, 8, 9),
        new SameValues(2, cell, nb),
        new SameValues(2, vr.at(cell), vr.at(nb)),
        new SameValues(2, vc.at(cell), vc.at(nb)),
        new Pair(smallPrevKey, 'd-prev', vd.at(cell), vd.at(nb)),
      ]),
      new And([
        new Given(cell, 0),
        new Given(nb, 0),
        new SameValues(2, vd.at(cell), vd.at(nb)),
        new Pair(mod15PrevKey, 'd1-prev', vr.at(cell), vr.at(nb)),
        new Pair(mod16PrevKey, 'd2-prev', vc.at(cell), vc.at(nb)),
      ]),
    ]),
  ]);
});

// Orthogonal edge consistency over [Gu, Gv, VRu, VRv, VCu, VCv, VDu, VDv]:
// - Small-Small: same value iff same root; same root implies |VDu - VDv| <= 1.
// - Big-Big: same label implies (VRu-VRv) mod 15 and (VCu-VCv) mod 16 agree in {-1, 0, +1}.
// - Small-Big: always different sizes, always allowed.
const edgeSpec = NFA.encodeSpec({
  startState: { phase: 'gu' },
  transition: (s, val) => {
    switch (s.phase) {
      case 'gu':
        return val <= 9 ? { phase: 'gv', gu: val } : undefined;
      case 'gv':
        if (val > 9) return undefined;
        if (s.gu === 0 && val === 0) return { phase: 'b_ru' };
        if (s.gu === 0 || val === 0) return { phase: 'sink', left: 6 };
        return { phase: 's_ru', sameG: s.gu === val };
      case 'sink':
        return s.left > 1 ? { phase: 'sink', left: s.left - 1 } : { phase: 'done' };
      case 's_ru':
        return (val >= 1 && val <= SIZE) ? { phase: 's_rv', sameG: s.sameG, ru: val } : undefined;
      case 's_rv': {
        if (val < 1 || val > SIZE) return undefined;
        const sameR = val === s.ru;
        if (s.sameG && !sameR) return undefined;
        return { phase: 's_cu', sameG: s.sameG, sameR };
      }
      case 's_cu':
        if (val < 1 || val > SIZE) return undefined;
        if (!s.sameR) return { phase: 'sink', left: 3 };
        return { phase: 's_cv', sameG: s.sameG, cu: val };
      case 's_cv': {
        if (val < 1 || val > SIZE) return undefined;
        const sameRoot = val === s.cu;
        if (s.sameG !== sameRoot) return undefined;
        return sameRoot ? { phase: 's_du' } : { phase: 'sink', left: 2 };
      }
      case 's_du':
        return val <= 8 ? { phase: 's_dv', du: val } : undefined;
      case 's_dv':
        return (val <= 8 && Math.abs(val - s.du) <= 1) ? { phase: 'done' } : undefined;
      case 'b_ru':
        return val <= 14 ? { phase: 'b_rv', ru: val } : undefined;
      case 'b_rv': {
        if (val > 14) return undefined;
        const d1 = (s.ru - val + 15) % 15;
        const delta1 = d1 === 0 ? 0 : d1 === 1 ? 1 : d1 === 14 ? -1 : 2;
        if (delta1 === 2) return { phase: 'b_skip_c', left: 2 };
        return { phase: 'b_cu', delta1 };
      }
      case 'b_skip_c':
        return s.left > 1 ? { phase: 'b_skip_c', left: s.left - 1 } : { phase: 'b_du', close: false };
      case 'b_cu':
        return { phase: 'b_cv', delta1: s.delta1, cu: val };
      case 'b_cv': {
        const d2 = (s.cu - val + 16) % 16;
        const delta2 = d2 === 0 ? 0 : d2 === 1 ? 1 : d2 === 15 ? -1 : 2;
        return { phase: 'b_du', close: delta2 === s.delta1 };
      }
      case 'b_du':
        if (val < 1 || val > MAX_BIG) return undefined;
        if (s.close) return { phase: 'sink', left: 1 };
        return { phase: 'b_dv', du: val };
      case 'b_dv':
        return (val >= 1 && val <= MAX_BIG && val !== s.du) ? { phase: 'done' } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'done',
}, shape);

const edges = allCells.flatMap(u => {
  const right = graph.step(u, 0, 1);
  const down = graph.step(u, 1, 0);
  return [right, down].filter(Boolean).map(v => new NFA(
    edgeSpec,
    'edge-state',
    u, v, vr.at(u), vr.at(v), vc.at(u), vc.at(v), vd.at(u), vd.at(v),
  ));
});

// Small-region size scans: when cell c=(r,col) is a small root (G in 1..9, VD=0),
// count matching later cells within Manhattan distance <= 8 (max BFS depth is 8).
const makeSmallSizeSpec = (r, c) => NFA.encodeSpec({
  startState: { phase: 'g' },
  transition: (s, val) => {
    switch (s.phase) {
      case 'g':
        if (val === 0) return { phase: 'sink' };
        if (val >= 1 && val <= 9) return { phase: 'd', rem: val - 1 };
        return undefined;
      case 'd':
        return val === 0 ? { phase: 'xg', rem: s.rem } : { phase: 'sink' };
      case 'sink':
        return s;
      case 'xg':
        return val === 0 ? { phase: 'skip2', rem: s.rem } : { phase: 'xr', rem: s.rem };
      case 'skip2':
        return { phase: 'skip1', rem: s.rem };
      case 'skip1':
        return { phase: 'xg', rem: s.rem };
      case 'xr':
        return val === r ? { phase: 'xc', rem: s.rem } : { phase: 'skip1', rem: s.rem };
      case 'xc':
        if (val !== c) return { phase: 'xg', rem: s.rem };
        return s.rem > 0 ? { phase: 'xg', rem: s.rem - 1 } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'sink' || (s.phase === 'xg' && s.rem === 0),
}, shape);

const lastCellSmallSizeKey = Pair.fnToKey((g, d) => g === 0 || d !== 0 || g === 1, shape);

const smallSizeScans = allCells.map((cell, i) => {
  const { row, col } = cellCoords[i];
  const reachable = [];
  for (let j = i + 1; j < allCells.length; j++) {
    const { row: r2, col: c2 } = cellCoords[j];
    if (Math.abs(r2 - row) + Math.abs(c2 - col) <= 8) {
      const x = allCells[j];
      reachable.push(x, vr.at(x), vc.at(x));
    }
  }
  if (reachable.length === 0) {
    return new Pair(lastCellSmallSizeKey, 'small-size', cell, vd.at(cell));
  }
  return new NFA(makeSmallSizeSpec(row, col), 'small-size', cell, vd.at(cell), ...reachable);
});

// Big-region canonical roots: for each label k in 1..11, its first reading-order
// cell must have (VR,VC)=(0,0) and no later cell of label k may have (0,0).
// Labels 1 and 2 must appear; labels 3..11 may be empty.
const bigRootCells = allCells.flatMap(x => [x, vd.at(x), vr.at(x), vc.at(x)]);
const makeBigRootSpec = k => NFA.encodeSpec({
  startState: { phase: 'g', seen: 0 },
  transition: (s, val) => {
    switch (s.phase) {
      case 'g':
        return val === 0 ? { phase: 'd', seen: s.seen } : { phase: 'skip3', seen: s.seen };
      case 'skip3':
        return { phase: 'skip2', seen: s.seen };
      case 'skip2':
        return { phase: 'skip1', seen: s.seen };
      case 'skip1':
        return { phase: 'g', seen: s.seen };
      case 'd':
        if (val !== k) return { phase: 'skip2', seen: s.seen };
        return s.seen === 0 ? { phase: 'needR0' } : { phase: 'notRootR' };
      case 'needR0':
        return val === 0 ? { phase: 'needC0' } : undefined;
      case 'needC0':
        return val === 0 ? { phase: 'g', seen: 1 } : undefined;
      case 'notRootR':
        return val === 0 ? { phase: 'notRootC' } : { phase: 'skip1', seen: 1 };
      case 'notRootC':
        return val !== 0 ? { phase: 'g', seen: 1 } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'g' && (k <= 2 ? s.seen === 1 : true),
}, shape);

const bigRoots = Array.from(
  { length: MAX_BIG },
  (_, idx) => new NFA(makeBigRootSpec(idx + 1), 'big-root', ...bigRootCells),
);

// Canonical first-appearance order for optional big labels 3..11 (kills label symmetry).
const rowMajorGD = allCells.flatMap(x => [x, vd.at(x)]);
const colMajorGD = graph.columns().flatMap(col => col.flatMap(x => [x, vd.at(x)]));

const bigOrderSpec = NFA.encodeSpec({
  startState: { phase: 'g', maxL: 2 },
  transition: (s, val) => {
    switch (s.phase) {
      case 'g':
        return val === 0 ? { phase: 'd', maxL: s.maxL } : { phase: 'skip', maxL: s.maxL };
      case 'skip':
        return { phase: 'g', maxL: s.maxL };
      case 'd':
        if (val < 1 || val > MAX_BIG) return undefined;
        if (val <= s.maxL) return { phase: 'g', maxL: s.maxL };
        if (val === s.maxL + 1) return { phase: 'g', maxL: val };
        return undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'g',
}, shape);

const bigLabelOrder = new NFA(bigOrderSpec, 'big-order', ...rowMajorGD);

// Big-region size scans: count cells with (G=0, VD=k) and match exact target size.
const bigSize1Spec = NFA.encodeSpec({
  startState: { phase: 'g', rem: 13 },
  transition: (s, val) => {
    switch (s.phase) {
      case 'g':
        return val === 0 ? { phase: 'd', rem: s.rem } : { phase: 'skip', rem: s.rem };
      case 'skip':
        return { phase: 'g', rem: s.rem };
      case 'd':
        if (val !== 1) return { phase: 'g', rem: s.rem };
        return s.rem > 0 ? { phase: 'g', rem: s.rem - 1 } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'g' && s.rem === 0,
}, shape);

const bigSize2Spec = NFA.encodeSpec({
  startState: { phase: 'q' },
  transition: (s, val) => {
    switch (s.phase) {
      case 'q':
        return (val >= 1 && val <= 9) ? { phase: 'g', rem: 10 * val + 8 } : undefined;
      case 'g':
        return val === 0 ? { phase: 'd', rem: s.rem } : { phase: 'skip', rem: s.rem };
      case 'skip':
        return { phase: 'g', rem: s.rem };
      case 'd':
        if (val !== 2) return { phase: 'g', rem: s.rem };
        return s.rem > 0 ? { phase: 'g', rem: s.rem - 1 } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'g' && s.rem === 0,
}, shape);

const makeBigSizeOptSpec = k => NFA.encodeSpec({
  startState: { phase: 't' },
  transition: (s, val) => {
    switch (s.phase) {
      case 't':
        return val <= 9 ? { phase: 'o', t: val } : undefined;
      case 'o': {
        if (val > 9) return undefined;
        const size = 10 * s.t + val;
        if (size >= 1 && size <= 9) return undefined;
        return { phase: 'g', rem: size };
      }
      case 'g':
        return val === 0 ? { phase: 'd', rem: s.rem } : { phase: 'skip', rem: s.rem };
      case 'skip':
        return { phase: 'g', rem: s.rem };
      case 'd':
        if (val !== k) return { phase: 'g', rem: s.rem };
        return s.rem > 0 ? { phase: 'g', rem: s.rem - 1 } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'g' && s.rem === 0,
}, shape);

const bigSizeScans = [
  new NFA(bigSize1Spec, 'big-size', ...rowMajorGD),
  new NFA(bigSize2Spec, 'big-size', qVar, ...rowMajorGD),
  ...Array.from({ length: OPT_BIG }, (_, i) => new NFA(
    makeBigSizeOptSpec(i + 3),
    'big-size',
    tVars[i], oVars[i], ...rowMajorGD,
  )),
];

// Tie VM(c) to big region k's size mod 3 when G(c)=0.
// Reads [G(c), VD(c), VM(c), VQ, VT1, VO1, ..., VT9, VO9].
const bigModSpec = NFA.encodeSpec({
  startState: { phase: 'g' },
  transition: (s, val) => {
    switch (s.phase) {
      case 'g':
        return val === 0 ? { phase: 'd' } : { phase: 'sink' };
      case 'sink':
        return s;
      case 'd':
        return (val >= 1 && val <= MAX_BIG) ? { phase: 'm', k: val } : undefined;
      case 'm':
        if (val > 2) return undefined;
        if (s.k === 1) return val === 1 ? { phase: 'sink' } : undefined;
        if (s.k === 2) return { phase: 'needQ', want: val };
        return { phase: 'skip', n: 1 + 2 * (s.k - 3), want: val };
      case 'needQ':
        return (val >= 1 && val <= 9 && (val + 2) % 3 === s.want)
          ? { phase: 'sink' } : undefined;
      case 'skip':
        return s.n > 1
          ? { phase: 'skip', n: s.n - 1, want: s.want }
          : { phase: 'readT', want: s.want };
      case 'readT':
        return val <= 9
          ? { phase: 'readO', need: (s.want - (val % 3) + 3) % 3 }
          : undefined;
      case 'readO':
        return (val <= 9 && val % 3 === s.need) ? { phase: 'sink' } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'sink',
}, shape);

const bigModTies = allCells.map(cell => new NFA(
  bigModSpec,
  'big-mod3',
  cell, vd.at(cell), vm.at(cell), ...allSizeVars,
));

// No two orthogonally adjacent big regions may have the same size.
// Pair (1,2) is always distinct (13 vs ?8). For each remaining pair (j,k),
// check whether S_j == S_k (and non-zero), and if so scan all 14 rows (and
// all 14 columns with the same spec) forbidding adjacent j and k.
const stepLineNoTouch = (s, val, j, k) => {
  switch (s.phase) {
    case 'sink':
      return s;
    case 'g': {
      const effPrev = s.col === 0 ? 0 : s.prev;
      return val === 0
        ? { phase: 'd', col: s.col, prev: effPrev }
        : { phase: 'skip', col: s.col };
    }
    case 'skip':
      return { phase: 'g', col: (s.col + 1) % SIZE, prev: 0 };
    case 'd': {
      const nextCol = (s.col + 1) % SIZE;
      if (val === j) {
        return s.prev === 2 ? undefined : { phase: 'g', col: nextCol, prev: 1 };
      }
      if (val === k) {
        return s.prev === 1 ? undefined : { phase: 'g', col: nextCol, prev: 2 };
      }
      return { phase: 'g', col: nextCol, prev: 0 };
    }
    default:
      return undefined;
  }
};

const makeNoTouch1OptSpec = k => NFA.encodeSpec({
  startState: { phase: 't' },
  transition: (s, val) => {
    if (s.phase === 't') return val === 1 ? { phase: 'o' } : { phase: 'sink' };
    if (s.phase === 'o') return val === 3 ? { phase: 'g', col: 0, prev: 0 } : { phase: 'sink' };
    return stepLineNoTouch(s, val, 1, k);
  },
  accept: s => s.phase === 'sink' || s.phase === 'g',
}, shape);

const makeNoTouch2OptSpec = k => NFA.encodeSpec({
  startState: { phase: 'q' },
  transition: (s, val) => {
    if (s.phase === 'q') return (val >= 1 && val <= 9) ? { phase: 't', q: val } : undefined;
    if (s.phase === 't') return val === s.q ? { phase: 'o' } : { phase: 'sink' };
    if (s.phase === 'o') return val === 8 ? { phase: 'g', col: 0, prev: 0 } : { phase: 'sink' };
    return stepLineNoTouch(s, val, 2, k);
  },
  accept: s => s.phase === 'sink' || s.phase === 'g',
}, shape);

const makeNoTouchOptOptSpec = (j, k) => NFA.encodeSpec({
  startState: { phase: 'tj' },
  transition: (s, val) => {
    if (s.phase === 'tj') return val === 0 ? { phase: 'sink' } : { phase: 'tk', t: val };
    if (s.phase === 'tk') return val === s.t ? { phase: 'oj' } : { phase: 'sink' };
    if (s.phase === 'oj') return { phase: 'ok', o: val };
    if (s.phase === 'ok') return val === s.o ? { phase: 'g', col: 0, prev: 0 } : { phase: 'sink' };
    return stepLineNoTouch(s, val, j, k);
  },
  accept: s => s.phase === 'sink' || s.phase === 'g',
}, shape);

const bigNoTouch = [
  ...Array.from({ length: OPT_BIG }, (_, i) => {
    const spec = makeNoTouch1OptSpec(i + 3);
    return [
      new NFA(spec, 'big-notouch', tVars[i], oVars[i], ...rowMajorGD),
      new NFA(spec, 'big-notouch', tVars[i], oVars[i], ...colMajorGD),
    ];
  }).flat(),
  ...Array.from({ length: OPT_BIG }, (_, i) => {
    const spec = makeNoTouch2OptSpec(i + 3);
    return [
      new NFA(spec, 'big-notouch', qVar, tVars[i], oVars[i], ...rowMajorGD),
      new NFA(spec, 'big-notouch', qVar, tVars[i], oVars[i], ...colMajorGD),
    ];
  }).flat(),
  ...Array.from({ length: OPT_BIG }, (_, i) =>
    Array.from({ length: OPT_BIG - i - 1 }, (_, d) => {
      const i2 = i + 1 + d;
      const spec = makeNoTouchOptOptSpec(i + 3, i2 + 3);
      return [
        new NFA(spec, 'big-notouch', tVars[i], tVars[i2], oVars[i], oVars[i2], ...rowMajorGD),
        new NFA(spec, 'big-notouch', tVars[i], tVars[i2], oVars[i], oVars[i2], ...colMajorGD),
      ];
    }),
  ).flat(2),
];

// Dutch flat mates: every 5 has 1 directly above or 9 directly below (per column).
// State tracks whether previous cell was 1 and whether current cell must be 9.
const dutchSpec = NFA.encodeSpec({
  startState: { prev1: false, need9: false },
  transition: (s, val) => {
    if (s.need9 && val !== 9) return undefined;
    if (val === 5) return { prev1: false, need9: !s.prev1 };
    return { prev1: val === 1, need9: false };
  },
  accept: s => !s.need9,
}, shape);

const dutchFlatmates = graph.columns().map(col => new NFA(dutchSpec, 'dutch-flat', ...col));

// Mod-3 groups: each residue class 0, 1, 2 forms one orthogonally connected group.
const mod3Groups = [
  new ConnectedValues('VM', 0),
  new ConnectedValues('VM', 1),
  new ConnectedValues('VM', 2),
];

return [
  shape,
  vr.toVar('vr'),
  vc.toVar('vc'),
  vd.toVar('vd'),
  vm.toVar('vm'),
  qVarDecl,
  tVarDecl,
  oVarDecl,
  ...givens,
  ...optSizeConstraints,
  ...cellConsistency,
  ...descent,
  ...edges,
  ...smallSizeScans,
  ...bigRoots,
  bigLabelOrder,
  ...bigSizeScans,
  ...bigModTies,
  ...bigNoTouch,
  ...dutchFlatmates,
  ...mod3Groups,
];
