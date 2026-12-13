// Title: Assembly Required
// Author: Staxis
// Video: https://www.youtube.com/watch?v=PZkQtQow_MY
// Source: https://sudokupad.app/vanmy8509l

// Rules:
// - Normal 9x9 Sudoku rules apply.
// - Five unplaced line families (arrows, region sum lines, Renban lines, Dutch
//   whisper lines, parity lines) must be placed on the grid. Each family
//   occupies exactly 9 cells containing digits 1-9 once each. Families are
//   pairwise disjoint (no cell belongs to more than one), and lines may step
//   and cross diagonally (8-neighbor adjacency).
// - Given circles fix family membership: white = arrow (bulb or line),
//   blue = region sum line, pink = Renban line, orange = Dutch whisper line,
//   red = parity line.
// - Arrows: a single bulb cell connected to one or more arm lines; digits on
//   each arm sum to the bulb digit.
// - Region sum lines: 3x3 box borders divide each line into segments of equal
//   sum; different lines may have different sums; every line visits >= 2 boxes.
// - Renban lines: consecutive digits in any order, length >= 2.
// - Dutch whisper lines: adjacent digits differ by >= 4, length >= 2.
// - Parity lines: adjacent digits have opposite parity, length >= 2.
//
// Encoding overview (8 layers = 648 cells, values 1-11; grid cells restricted
// to 1-9):
// - VC (1-6): family category (1=arrow, 2=region sum, 3=Renban, 4=whisper,
//   5=parity, 6=none).
// - VP (1-9): parent pointer along 8 king's-move directions (1=N, 2=NE, 3=E,
//   4=SE, 5=S, 6=SW, 7=W, 8=NW; 9=root of line/arrow bulb, or none when VC=6).
// - VD (1-9): 1-indexed depth from root (1 at root or VC=6; parent + 1 along
//   edges). Strictly increasing depth prevents cycles.
// - VA (1-11): shared accumulator 1: arrow arm partial sum from tip toward bulb
//   (1-9; equals grid at bulb), region sum current segment sum low digit in
//   base 11 (1-11), Renban running min from root (1-9), 1 otherwise.
// - VB (1-11): shared accumulator 2: region sum line target low digit in
//   base 11 (1-11), Renban running max from root (1-9), 1 otherwise.
// - VH (1-8): region sum bitflags 1 + segHi + 2*tHi + 4*crossed (segSum =
//   11*segHi + VA in 1..22; T = 11*tHi + VB in 3..22, since 2*T <= 45 and
//   distinct digits force T >= 3; crossed=1 once a box border is crossed);
//   1 when VC != 2.
// - VR (1-9): root cell's digit broadcast along non-arrow paths (VC in 2..5)
//   so the tail enforces VR < grid, breaking the 2-way path reversal symmetry;
//   1 when VC in {1, 6}.

const shape = new Shape('9x9', '1-11');
const graph = cellGraph(shape);
const allCells = graph.cells();

const CAT_ARROW = 1;
const CAT_REGSUM = 2;
const CAT_RENBAN = 3;
const CAT_WHISPER = 4;
const CAT_PARITY = 5;
const CAT_NONE = 6;
const ROOT = 9;

// 8 king's-move directions, 1-indexed in VP (opposite of d is ((d+3)%8)+1).
const DIRS = [
  [-1, 0], [-1, 1], [0, 1], [1, 1],
  [1, 0], [1, -1], [0, -1], [-1, -1],
];
const oppDir = d => ((d + 3) % 8) + 1;

// Drawn colored circle underlays from the puzzle diagram.
const CIRCLES = [
  // White circles -> arrows
  ['R2C5', CAT_ARROW], ['R6C4', CAT_ARROW], ['R6C6', CAT_ARROW],
  // Blue circles -> region sum lines
  ['R4C4', CAT_REGSUM], ['R5C7', CAT_REGSUM], ['R9C2', CAT_REGSUM],
  // Pink circles -> Renban lines
  ['R1C4', CAT_RENBAN], ['R2C8', CAT_RENBAN], ['R8C5', CAT_RENBAN], ['R9C1', CAT_RENBAN],
  // Orange circles -> Dutch whisper lines
  ['R4C3', CAT_WHISPER], ['R5C1', CAT_WHISPER], ['R5C5', CAT_WHISPER],
  ['R8C1', CAT_WHISPER], ['R9C4', CAT_WHISPER],
  // Red circles -> parity lines
  ['R2C2', CAT_PARITY], ['R3C9', CAT_PARITY], ['R6C9', CAT_PARITY],
  ['R8C3', CAT_PARITY], ['R8C9', CAT_PARITY],
];

const VC = graph.makeOverlay('VC');
const VP = graph.makeOverlay('VP');
const VD = graph.makeOverlay('VD');
const VA = graph.makeOverlay('VA');
const VB = graph.makeOverlay('VB');
const VH = graph.makeOverlay('VH');
const VR = graph.makeOverlay('VR');

const boxOf = cell => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};

const dirIndex = (fromCell, toCell) => {
  const a = parseCellId(fromCell);
  const b = parseCellId(toCell);
  return DIRS.findIndex(([dr, dc]) => b.row - a.row === dr && b.col - a.col === dc) + 1;
};

const adjacentLinks = cell => graph.kingNeighbours(cell).map(nb => {
  const dir = dirIndex(cell, nb);
  return { dir, opp: oppDir(dir), cell: nb };
});

// Restrict main grid back to digits 1-9 and auxiliary layers to their domains.
const gridDomain = graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9));
const vcDomain = VC.makeReplicate(new Given(VC.at('R1C1'), 1, 2, 3, 4, 5, 6));
const vdDomain = VD.makeReplicate(new Given(VD.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9));
const vrDomain = VR.makeReplicate(new Given(VR.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9));
const vhDomain = VH.makeReplicate(new Given(VH.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8));

const vpDomains = allCells.map(cell => {
  const allowed = [...adjacentLinks(cell).map(n => n.dir), ROOT];
  return new Given(VP.at(cell), ...allowed);
});

const circleGivens = CIRCLES.map(([cell, cat]) => new Given(VC.at(cell), cat));

// Category coverage: for each family (1-5) and each digit (1-9), exactly one
// cell in the grid has VC == cat and grid == dig. This forces 9 cells per
// family containing 1-9 once each.
const interleavedCatGrid = allCells.flatMap(cell => [VC.at(cell), cell]);
const coverageConstraints = [];
for (let cat = 1; cat <= 5; cat++) {
  for (let dig = 1; dig <= 9; dig++) {
    const spec = NFA.encodeSpec({
      startState: { p: 'c', n: 0 },
      transition: (st, v) => {
        if (st.p === 'c') return { p: 'd', m: v === cat ? 1 : 0, n: st.n };
        if (st.m && v === dig) {
          return st.n === 0 ? { p: 'c', n: 1 } : undefined;
        }
        return { p: 'c', n: st.n };
      },
      accept: st => st.p === 'c' && st.n === 1,
    }, shape);
    coverageConstraints.push(new NFA(spec, `cat${cat}dig${dig}`, interleavedCatGrid));
  }
}

// Per-cell self-consistency over [VC, VP, VD, grid, VR, VA, VB, VH].
// Enforces inert values for unused layers, root initialization, depth bounds,
// and region-sum bounds (3 <= T <= 22, segSum <= T).
const cellSelfSpec = NFA.encodeSpec({
  startState: { s: 0 },
  transition: (st, v) => {
    switch (st.s) {
      case 0: // VC
        return v >= 1 && v <= 6 ? { s: 1, cat: v } : undefined;
      case 1: { // VP
        const r = v === ROOT ? 1 : 0;
        if (st.cat === CAT_NONE && !r) return undefined;
        return { s: 2, cat: st.cat, r };
      }
      case 2: // VD
        if (st.cat === CAT_NONE || st.r) {
          return v === 1 ? { s: 3, cat: st.cat, r: st.r } : undefined;
        }
        return v >= 2 && v <= 9 ? { s: 3, cat: st.cat, r: 0 } : undefined;
      case 3: // grid
        return v >= 1 && v <= 9 ? { s: 4, cat: st.cat, r: st.r, g: v } : undefined;
      case 4: { // VR
        if (st.cat === CAT_ARROW || st.cat === CAT_NONE) {
          if (v !== 1) return undefined;
        } else if (st.r) {
          if (v !== st.g) return undefined;
        } else if (v < 1 || v > 9) {
          return undefined;
        }
        if (st.cat === CAT_NONE || st.cat === CAT_WHISPER || st.cat === CAT_PARITY) {
          return { s: 5, mode: 0 };
        }
        if (st.cat === CAT_ARROW) return { s: 5, mode: 1, r: st.r, g: st.g };
        if (st.cat === CAT_REGSUM) return { s: 5, mode: 2, r: st.r, g: st.r ? st.g : 0 };
        return { s: 5, mode: 3, r: st.r, g: st.g };
      }
      case 5: // VA
        if (st.mode === 0) return v === 1 ? { s: 6, mode: 0 } : undefined;
        if (st.mode === 1) {
          if (st.r ? v !== st.g : (v < st.g || v > 9)) return undefined;
          return { s: 6, mode: 0 };
        }
        if (st.mode === 2) {
          if (st.r && v !== st.g) return undefined;
          return { s: 6, mode: 2, r: st.r, lo: v };
        }
        if (st.r ? v !== st.g : (v > st.g || v > 9)) return undefined;
        return { s: 6, mode: 3, r: st.r, g: st.g };
      case 6: // VB
        if (st.mode === 0) return v === 1 ? { s: 7, mode: 0 } : undefined;
        if (st.mode === 3) {
          if (st.r ? v !== st.g : (v < st.g || v > 9)) return undefined;
          return { s: 7, mode: 0 };
        }
        return { s: 7, mode: 2, r: st.r, lo: st.lo, tlo: v };
      case 7: { // VH
        if (st.mode === 0) return v === 1 ? { s: 8 } : undefined;
        if (v < 1 || v > 8) return undefined;
        const segHi = (v - 1) & 1;
        const tHi = ((v - 1) >> 1) & 1;
        const crossed = ((v - 1) >> 2) & 1;
        const segSum = 11 * segHi + st.lo;
        const target = 11 * tHi + st.tlo;
        if (target < 3 || target > 22 || segSum > target) return undefined;
        if (st.r && (segHi !== 0 || crossed !== 0)) return undefined;
        return { s: 8 };
      }
      default:
        return undefined;
    }
  },
  accept: st => st.s === 8,
}, shape);

const cellSelfConstraints = allCells.map(cell => new NFA(
  cellSelfSpec,
  'cellSelf',
  [VC.at(cell), VP.at(cell), VD.at(cell), cell, VR.at(cell), VA.at(cell), VB.at(cell), VH.at(cell)],
));

// Per-cell in-degree and tail checks over:
// [VP(nbr_1..m), VC(u), VP(u), u, VR(u), VD(u), VA(u), VB(u), VH(u)].
// Counts incoming parent pointers (clamped at 2), enforces branching/length
// rules, and on path/arm tails (inDeg == 0, non-root) enforces:
// - arrow tip: VA == grid
// - non-arrow tail: VR < grid (orientation canonicalization)
// - region sum tail: segSum == T and crossed == 1
// - Renban tail: VB - VA == VD - 1 (consecutive set of distinct digits)
const inDegSpecCache = new Map();
const getInDegSpec = expectedDirs => {
  const key = expectedDirs.join(',');
  if (inDegSpecCache.has(key)) return inDegSpecCache.get(key);
  const m = expectedDirs.length;
  const spec = NFA.encodeSpec({
    startState: { p: 'in', i: 0, deg: 0 },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'in') {
        const deg = Math.min(st.deg + (v === expectedDirs[st.i] ? 1 : 0), 2);
        return st.i + 1 < m ? { p: 'in', i: st.i + 1, deg } : { p: 'vc', deg };
      }
      if (st.p === 'vc') {
        if (v === CAT_NONE) return st.deg === 0 ? { p: 'ok' } : undefined;
        return v >= 1 && v <= 5 ? { p: 'vp', cat: v, deg: st.deg } : undefined;
      }
      if (st.p === 'vp') {
        const isRoot = v === ROOT;
        if (st.cat === CAT_ARROW) {
          if (isRoot) return st.deg >= 1 ? { p: 'ok' } : undefined;
          if (st.deg > 1) return undefined;
          return st.deg === 1 ? { p: 'ok' } : { p: 'ag' };
        }
        if (isRoot) return st.deg === 1 ? { p: 'ok' } : undefined;
        if (st.deg > 1) return undefined;
        return st.deg === 1 ? { p: 'ok' } : { p: 'tg', cat: st.cat };
      }
      if (st.p === 'ag') return { p: 'as1', g: v };
      if (st.p === 'as1') return { p: 'as2', g: st.g };
      if (st.p === 'as2') return { p: 'ava', g: st.g };
      if (st.p === 'ava') return v === st.g ? { p: 'ok' } : undefined;
      if (st.p === 'tg') return { p: 'tvr', cat: st.cat, g: v };
      if (st.p === 'tvr') {
        if (v >= st.g) return undefined;
        if (st.cat === CAT_WHISPER || st.cat === CAT_PARITY) return { p: 'ok' };
        return st.cat === CAT_REGSUM ? { p: 'rs0' } : { p: 'rbd' };
      }
      if (st.p === 'rs0') return { p: 'rsva' };
      if (st.p === 'rsva') return { p: 'rsvb', lo: v };
      if (st.p === 'rsvb') return v === st.lo ? { p: 'rsvh' } : undefined;
      if (st.p === 'rsvh') {
        const segHi = (v - 1) & 1;
        const tHi = ((v - 1) >> 1) & 1;
        const crossed = ((v - 1) >> 2) & 1;
        return segHi === tHi && crossed === 1 ? { p: 'ok' } : undefined;
      }
      if (st.p === 'rbd') return { p: 'rbva', len: v };
      if (st.p === 'rbva') {
        const needMax = v + st.len - 1;
        return needMax <= 9 ? { p: 'rbvb', needMax } : undefined;
      }
      if (st.p === 'rbvb') return v === st.needMax ? { p: 'ok' } : undefined;
      return undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);
  inDegSpecCache.set(key, spec);
  return spec;
};

const cellInDegConstraints = allCells.map(cell => {
  const nbrs = adjacentLinks(cell);
  const spec = getInDegSpec(nbrs.map(n => n.opp));
  return new NFA(
    spec,
    'inDegTail',
    [
      ...nbrs.map(n => VP.at(n.cell)),
      VC.at(cell), VP.at(cell), cell, VR.at(cell), VD.at(cell),
      VA.at(cell), VB.at(cell), VH.at(cell),
    ],
  );
});

// Per-directed-edge propagation specs, indexed by parent direction d (1..8).
// Each spec is inert unless VP(u) == d (and VC(u) matches its family).
const edgeCatSpecs = [];
const edgeDepthSpecs = [];
const edgeRootSpecs = [];
const edgeArrowSpecs = [];
const edgeRenbanMinSpecs = [];
const edgeRenbanMaxSpecs = [];
const edgeWpSpecs = [];
const edgeRsTargetSameSpecs = [];
const edgeRsTargetDiffSpecs = [];
const edgeRsSameSegSpecs = [];
const edgeRsCrossEndSpecs = [];
const edgeRsCrossStartSpecs = [];

for (let d = 1; d <= 8; d++) {
  edgeCatSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'c1' } : { p: 'ok' };
      if (st.p === 'c1') return { p: 'c2', c: v };
      return v === st.c ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);

  edgeDepthSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'dv' } : { p: 'ok' };
      if (st.p === 'dv') return v < 9 ? { p: 'du', need: v + 1 } : undefined;
      return v === st.need ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);

  edgeRootSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'cat' } : { p: 'ok' };
      if (st.p === 'cat') return v >= 2 && v <= 5 ? { p: 'r1' } : { p: 'ok' };
      if (st.p === 'r1') return { p: 'r2', r: v };
      return v === st.r ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);

  // [VP(u), VC(u), VP(v), grid(v), VA(u), VA(v)]
  edgeArrowSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'cat' } : { p: 'ok' };
      if (st.p === 'cat') return v === CAT_ARROW ? { p: 'vpv' } : { p: 'ok' };
      if (st.p === 'vpv') return { p: 'gv', bulb: v === ROOT ? 1 : 0 };
      if (st.p === 'gv') return { p: 'vau', bulb: st.bulb, gv: v };
      if (st.p === 'vau') {
        if (st.bulb) return v === st.gv ? { p: 'ok' } : undefined;
        const sum = st.gv + v;
        return sum <= 9 ? { p: 'vav', need: sum } : undefined;
      }
      return v === st.need ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);

  // [VP(u), VC(u), grid(u), VA(v), VA(u)]
  edgeRenbanMinSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'cat' } : { p: 'ok' };
      if (st.p === 'cat') return v === CAT_RENBAN ? { p: 'gu' } : { p: 'ok' };
      if (st.p === 'gu') return { p: 'vav', gu: v };
      if (st.p === 'vav') return { p: 'vau', need: Math.min(st.gu, v) };
      return v === st.need ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);

  // [VP(u), VC(u), grid(u), VB(v), VB(u)]
  edgeRenbanMaxSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'cat' } : { p: 'ok' };
      if (st.p === 'cat') return v === CAT_RENBAN ? { p: 'gu' } : { p: 'ok' };
      if (st.p === 'gu') return { p: 'vbv', gu: v };
      if (st.p === 'vbv') return { p: 'vbu', need: Math.max(st.gu, v) };
      return v === st.need ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);

  // [VP(u), VC(u), grid(u), grid(v)]
  edgeWpSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'cat' } : { p: 'ok' };
      if (st.p === 'cat') {
        return v === CAT_WHISPER || v === CAT_PARITY ? { p: 'gu', cat: v } : { p: 'ok' };
      }
      if (st.p === 'gu') return { p: 'gv', cat: st.cat, gu: v };
      if (st.cat === CAT_WHISPER) return Math.abs(st.gu - v) >= 4 ? { p: 'ok' } : undefined;
      return ((st.gu + v) & 1) === 1 ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);

  // [VP(u), VC(u), VB(v), VB(u), VH(v), VH(u)]
  const makeRsTargetSpec = sameBox => NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'cat' } : { p: 'ok' };
      if (st.p === 'cat') return v === CAT_REGSUM ? { p: 'vbv' } : { p: 'ok' };
      if (st.p === 'vbv') return { p: 'vbu', tlo: v };
      if (st.p === 'vbu') return v === st.tlo ? { p: 'vhv' } : undefined;
      if (st.p === 'vhv') {
        const tHi = ((v - 1) >> 1) & 1;
        const cr = ((v - 1) >> 2) & 1;
        return { p: 'vhu', tHi, needCr: sameBox ? cr : 1 };
      }
      const tHi = ((v - 1) >> 1) & 1;
      const cr = ((v - 1) >> 2) & 1;
      return tHi === st.tHi && cr === st.needCr ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);
  edgeRsTargetSameSpecs[d] = makeRsTargetSpec(true);
  edgeRsTargetDiffSpecs[d] = makeRsTargetSpec(false);

  // Same-box segment accumulation: [VP(u), VC(u), grid(u), VA(v), VH(v), VA(u), VH(u)]
  edgeRsSameSegSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'cat' } : { p: 'ok' };
      if (st.p === 'cat') return v === CAT_REGSUM ? { p: 'gu' } : { p: 'ok' };
      if (st.p === 'gu') return { p: 'vav', gu: v };
      if (st.p === 'vav') return { p: 'vhv', base: st.gu + v };
      if (st.p === 'vhv') {
        const total = st.base + 11 * ((v - 1) & 1);
        if (total > 22) return undefined;
        return { p: 'vau', needLo: ((total - 1) % 11) + 1, needHi: total > 11 ? 1 : 0 };
      }
      if (st.p === 'vau') return v === st.needLo ? { p: 'vhu', needHi: st.needHi } : undefined;
      return ((v - 1) & 1) === st.needHi ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);

  // Cross-box previous segment end: [VP(u), VC(u), VA(v), VB(v), VH(v)]
  edgeRsCrossEndSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'cat' } : { p: 'ok' };
      if (st.p === 'cat') return v === CAT_REGSUM ? { p: 'vav' } : { p: 'ok' };
      if (st.p === 'vav') return { p: 'vbv', lo: v };
      if (st.p === 'vbv') return v === st.lo ? { p: 'vhv' } : undefined;
      const segHi = (v - 1) & 1;
      const tHi = ((v - 1) >> 1) & 1;
      return segHi === tHi ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);

  // Cross-box new segment start: [VP(u), VC(u), grid(u), VA(u), VH(u)]
  edgeRsCrossStartSpecs[d] = NFA.encodeSpec({
    startState: { p: 'vp' },
    transition: (st, v) => {
      if (st.p === 'ok') return st;
      if (st.p === 'vp') return v === d ? { p: 'cat' } : { p: 'ok' };
      if (st.p === 'cat') return v === CAT_REGSUM ? { p: 'gu' } : { p: 'ok' };
      if (st.p === 'gu') return { p: 'vau', gu: v };
      if (st.p === 'vau') return v === st.gu ? { p: 'vhu' } : undefined;
      return ((v - 1) & 1) === 0 ? { p: 'ok' } : undefined;
    },
    accept: st => st.p === 'ok',
  }, shape);
}

const edgeConstraints = allCells.flatMap(u => adjacentLinks(u).flatMap(({ dir: d, cell: v }) => {
  const sameBox = boxOf(u) === boxOf(v);
  const base = [
    new NFA(edgeCatSpecs[d], 'eCat', [VP.at(u), VC.at(u), VC.at(v)]),
    new NFA(edgeDepthSpecs[d], 'eDep', [VP.at(u), VD.at(v), VD.at(u)]),
    new NFA(edgeRootSpecs[d], 'eRoot', [VP.at(u), VC.at(u), VR.at(u), VR.at(v)]),
    new NFA(edgeArrowSpecs[d], 'eArr', [VP.at(u), VC.at(u), VP.at(v), v, VA.at(u), VA.at(v)]),
    new NFA(edgeRenbanMinSpecs[d], 'eRbMin', [VP.at(u), VC.at(u), u, VA.at(v), VA.at(u)]),
    new NFA(edgeRenbanMaxSpecs[d], 'eRbMax', [VP.at(u), VC.at(u), u, VB.at(v), VB.at(u)]),
    new NFA(edgeWpSpecs[d], 'eWp', [VP.at(u), VC.at(u), u, v]),
    new NFA(
      sameBox ? edgeRsTargetSameSpecs[d] : edgeRsTargetDiffSpecs[d],
      'eRsT',
      [VP.at(u), VC.at(u), VB.at(v), VB.at(u), VH.at(v), VH.at(u)],
    ),
  ];
  if (sameBox) {
    return [
      ...base,
      new NFA(
        edgeRsSameSegSpecs[d],
        'eRsSeg',
        [VP.at(u), VC.at(u), u, VA.at(v), VH.at(v), VA.at(u), VH.at(u)],
      ),
    ];
  }
  return [
    ...base,
    new NFA(edgeRsCrossEndSpecs[d], 'eRsEnd', [VP.at(u), VC.at(u), VA.at(v), VB.at(v), VH.at(v)]),
    new NFA(edgeRsCrossStartSpecs[d], 'eRsStart', [VP.at(u), VC.at(u), u, VA.at(u), VH.at(u)]),
  ];
}));

return [
  shape,
  VC.toVar('line family category'),
  VP.toVar('parent direction'),
  VD.toVar('depth from root'),
  VA.toVar('accumulator 1'),
  VB.toVar('accumulator 2'),
  VH.toVar('region sum flags'),
  VR.toVar('path root digit'),
  gridDomain,
  vcDomain,
  vdDomain,
  vrDomain,
  vhDomain,
  ...vpDomains,
  ...circleGivens,
  ...coverageConstraints,
  ...cellSelfConstraints,
  ...cellInDegConstraints,
  ...edgeConstraints,
];
