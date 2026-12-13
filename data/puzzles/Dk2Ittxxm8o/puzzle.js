// Title: Symmetric Fillomino #1 (13x13)
// Author: Jesper Josefsson
// Video: https://www.youtube.com/watch?v=Dk2Ittxxm8o
// Source: https://swaroopg92.github.io/penpa-edit/?m=solve&p=7VVNj9s2EL37VwxUBGgANjDltWzrtt2PAkHqNPUWQSAYC9qibSKS6JJUdq3F5rdnOLS7ku3mUKA9FbIGo8f5eKT8RvbPWhjJ+ND/BgnrM47XcJTQzcf4jPfhulOukCnMdmUpnVFLuFVFoUtVafiBw4988MgHr9ll7TbapPBW2q008FZbubJWV4zx1zBzosqFyVuppi6kBbHdFrv0VXz9E1yrLyqX4DYS1kbloCqnQRusutaVKIodLHVVyaWTORi5VrqylHcjlhsIO4Kyts6HOaEqEFDV5QK5SFwsAKv52ntMr/Y5FhuBcnZfk0pOMfQBKYYuFCtKCVY12ELswG58M1GBzNcSM/B3mefKYbQnmoL0nEJ64LSQsNW4I7CHU3wVX4F6I99gwS0gY+1JyGIFagVGO+G3iW8Bcrk20p+U0XWVg9VIhEqx97e3bCUKK3uZf314zXtZFEeMbh7NvzbTrxk6bDLvPTW/p0/NfZrNn1nzx4s7S5/QTtOnKOlHKUZjOKdsFiUDjwxbwNADyQswDjltZHSUM54c5Uy4B0YvAOfHOTy+oLpthGIuWsgg8ci4hVxQZY67f4GIcRsZEdIOijl1a1WKk1Cp1S4e0WG0KMWTmJBBGyKWfyF4spzO9xPZW7Ix2Ts8ftYMyF6T7ZMdkn1HMTdkP5K9IntBNqGYEdnx4VU+93pZEoR87hr9v/JPVlBRqJ3I6uLe1mYlljJKSXOMsDBMOlCh9bZQVTdOrStt5NklD/oxEqXO1J3whTb5UfEHHC8dIMywDrRUZll0IZw3nWdhjH7oIKVwmw6wEA6nvt2obbeSrFyXgBNdiuKzOOqG4/5A57kXPUZ0ZzGL/efHT6ZJ2nxgzS9BqIfhxZoP+Nf+NW1mfkhlUcQSEgZpcIDuTXBjdD/SugevyON9dKd7uaL7Cd1wLPfvQsZvadbcsci3+ZlSvBuV+gsypTR6XupygXvJotZphBVb5/pzfZgIXuiXge30wJb7xqd0vfs9upMu3dnsX+A78dPCv4T+9z4LNP6b935kjoNDg5KcETnhw/HfDrnHvRq1OStIhM9oEtGz2tvjQX5d/ERpvuGp2BA9ozdEjyWH0KnqEDwRHmJ/oz1f9Vh+ntWxAn2rExH6Vm0dZvPeNw==&a=TZVRbsQgEEPv0u/9SMJ4Amepev9r1AbPtNJKtkYOPCKc/f7++ej3Fdfzief+3F8f+qAf9kkP+0U/j7/vT4zreD4XUX4wE/ZcJ7wO14io+aR/7blmr0MfXn+QZ/hZeZiN+0SU176PPTNZczJkzcVgfmpE/vk0D2fNI5+VF+f681kZcsLM1Gajxltz5uFnqZGeU+P1nLwxay5+n5fabNTmoUaaX35WRsxmk5+VF3PtRT8rQ57p90zemM68L9lqzvxynryxPCdvTJ+XGtPvmRrT/PS4KjPoK8OzFBs9rsqL2XvR46rMS+/zkhdXZRa9eciI2xkyxvJZqLj8buXvk9cM98mIEc/JiBG+/+ICO3C8OA+PFL7b4oJ7IS48h0FceA6nuHD/88N5zpqH2jxUDM/JheE5ufCcd7i9u6YZ3AVxNY+8e6cZ3Dsxwl0QI9wFcQHODHGaWR7OcwZUnszFRpZmkPed1wzuprR5qM1DbR6ywPdcLHid5/69r/zrZzkDzEkF+3Y82YqBCt9nsHfw92F7d1Az+FshhTu4ve+5ZnAfpc0p7zuvGdxNsWN5TfJiOUMWuFPaH+6U9oF7JO01uUY/S5/85h6v9c1DxTIPFcsM1N6Lmu6I9kzfyWQX0j3d3vdQs3RnpeleaP/0tzpv8Ry27UdlBr2fvYOZw7a9v+ea5Tj84kr3QlzpXmzP+3e8mM0m7/uZ7EizyftOapbuy/bui2bp/7Xkf02fhZr+zusczU/e5iRjuiPiagZ2ofeV953UrPelpjsiTfdi+/2/cP6E9fv5BQ==

// Rules encoded (nothing omitted):
//  * 13x13 Standard Fillomino (no Sudoku row/column/box rules): divide the grid
//    into orthogonally connected regions; each cell holds the size of its
//    region; no two orthogonally adjacent regions have the same size.
//  * Point symmetry: each region maps onto itself under a 180-degree rotation
//    around some point (which may fall on a cell, edge midpoint, or vertex, and
//    is not drawn).
//
// Encoding fits in 1000 <= 1000 search cells by splitting small regions (size
// 1..15) from big regions (size >= 16) on shared sparse overlays:
//  * Main board (13x13 Raw, 0..15): 1..15 for small regions, 0 for big regions.
//  * Small regions (G in 1..15): VR/VC hold the region's reading-order first
//    cell (rootRow/rootCol in 1..13) and VD holds exact BFS depth (0..14).
//  * Big regions (G = 0): VD holds the big-region label (1..3, where 1 is
//    anchored at R2C2=16 and 2..3 are optional big regions ordered by size
//    descending with reading-order tie-break), and (VR mod 7, VC mod 8) holds
//    coprime BFS depth residues (lcm 56 > 42, the max possible big-region area).
//  * Point symmetry (all cells): VM/VN hold each cell's image (mirrorRow,
//    mirrorCol in 1..13) under its region's 180-degree rotation. Within any
//    region, stepping down lowers VM by 1 and leaves VN fixed, and stepping
//    right does the reverse; per-cell closure requires (VM, VN) to lie in the
//    same region.
//  * Why at most 3 big regions and max optional sum 42 (rules + givens only):
//    Pairwise Manhattan distances force disjoint regions for the two 1s (2),
//    one 2 (2), one 3 (3), one 4 (4), all three 5s (dist 6, 6, 10 -> 15), both
//    6s (dist 6 -> 12), one 7 (7), one 11 (11), at least one 12 (12), one 13
//    (13), one 14 (14), and R2C2=16 (16). In addition, R5C1=8 and R9C3=8
//    (dist 6) admit only 51 connected 8-cell sets avoiding the other givens
//    (notably R7C2=12), none of which is 180-degree point symmetric, so the two
//    8s are disjoint (16). That accounts for at least 127 cells, leaving at
//    most 169 - 127 = 42 cells for optional big regions (>= 16): at most
//    floor(42/16) = 2 optional big regions (labels 2 and 3), with size(2) >=
//    size(3) and size(2) + size(3) <= 42. All 64 valid (size(2), size(3)) pairs
//    encode bijectively in two scalar Vars VS1, VS2.
//  * Sparse overlays omit 16 forced constant slots (small givens in row 1 have
//    VR=1; R1C1=11 has VC=1, VD=0; the two 1-givens have fixed VR, VC, VD, VM,
//    VN; R2C2=16 has VD=1): 169 + 164 + 166 + 165 + 167 + 167 + 2 = 1000 cells.

const SIDE = 13;
const MAX_SMALL = 15;
const BIG_MIN = 16;
const MAX_OPT_SUM = 42;
const MAX_BIG = 3;
const MOD_A = 7;
const MOD_B = 8;

const shape = new Shape('13x13', '0-15', 'Raw');
const graph = cellGraph(shape);
const allCells = graph.cells();
const cellCoords = allCells.map(c => parseCellId(c));
const cellIndex = new Map(allCells.map((c, i) => [c, i]));

// Transcribed from the 19 printed numbers on the 13x13 playable board
// (rows 2..14, cols 2..14 of the 15x15 canvas): [row, col, value].
const GIVENS = [
  [1, 1, 11], [1, 4, 5], [1, 6, 6],
  [2, 2, 16], [2, 9, 5], [2, 11, 6], [2, 13, 7],
  [4, 1, 5], [4, 8, 1], [4, 11, 4],
  [5, 1, 8], [5, 6, 12], [5, 10, 2],
  [7, 2, 12],
  [9, 3, 8],
  [11, 12, 14],
  [12, 5, 1],
  [13, 5, 13], [13, 10, 3],
];

const givenMap = new Map(GIVENS.map(([r, c, v]) => [makeCellId(r, c), v]));
const cell11 = makeCellId(1, 1);
const cell14 = makeCellId(1, 4);
const cell16 = makeCellId(1, 6);
const cell22 = makeCellId(2, 2);
const cell48 = makeCellId(4, 8);
const cell125 = makeCellId(12, 5);
const oneCells = new Set([cell48, cell125]);
const nonGivenCells = allCells.filter(c => !givenMap.has(c));

const makeSparseLayer = (prefix, label, fixedEntries) => {
  const fixed = new Map(fixedEntries);
  const dyn = allCells.filter(c => !fixed.has(c));
  const decl = new Var(prefix, label, dyn.length);
  const vars = decl.cells();
  const varMap = new Map(dyn.map((c, i) => [c, vars[i]]));
  return {
    decl,
    slot: c => fixed.has(c) ? fixed.get(c) : varMap.get(c),
    at: c => varMap.get(c),
    isFixed: c => fixed.has(c),
  };
};

const vr = makeSparseLayer('R', 'root-row / big-d7', [
  [cell11, 1], [cell14, 1], [cell16, 1], [cell48, 4], [cell125, 12],
]);
const vc = makeSparseLayer('C', 'root-col / big-d8', [
  [cell11, 1], [cell48, 8], [cell125, 5],
]);
const vd = makeSparseLayer('D', 'depth / big-label', [
  [cell11, 0], [cell48, 0], [cell125, 0], [cell22, 1],
]);
const vm = makeSparseLayer('M', 'mirror-row', [
  [cell48, 4], [cell125, 12],
]);
const vn = makeSparseLayer('N', 'mirror-col', [
  [cell48, 8], [cell125, 5],
]);

// Bijective encoding of optional big-region sizes (s2, s3) in two scalar Vars:
//   (0, 0)         -> [0, 0]
//   (1, 0..15)     -> [16..31, 0]
//   (2, 0..10)     -> [32..42, 0]
//   (3..8, 0..10)  -> [size3 + s2, size3] with size3 = 13 + s1 in 16..21 and
//                     size2 + size3 <= 42.
const vsDecl = new Var('S', 'opt-big-sizes', 2);
const [vs1, vs2] = vsDecl.cells();

const decodeOptSizes = (a, b) => {
  if (a === 0) return b === 0 ? [0, 0] : null;
  if (a === 1) return [BIG_MIN + b, 0];
  if (a === 2) return b <= MAX_OPT_SUM - 32 ? [32 + b, 0] : null;
  if (a >= 3 && a <= 8) {
    const s3 = 13 + a;
    const s2 = s3 + b;
    return s2 + s3 <= MAX_OPT_SUM ? [s2, s3] : null;
  }
  return null;
};

const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

const givens = [
  ...GIVENS.map(([r, c, v]) => new Given(makeCellId(r, c), v >= BIG_MIN ? 0 : v)),
  new Pair(Pair.fnToKey((a, b) => decodeOptSizes(a, b) !== null, shape),
    'opt-big-sizes', vs1, vs2),
];

// Compiles a short fixed-length NFA over mixed dynamic cell IDs and fixed
// numeric constants by stepping through constant slots at compile time.
const makeSlotNFA = (cache, baseKey, rawSpec, name, slots) => {
  const fixed = new Map();
  const dyn = [];
  slots.forEach((s, idx) => {
    if (typeof s === 'number') fixed.set(idx, s);
    else dyn.push(s);
  });
  const sig = fixed.size === 0
    ? baseKey
    : baseKey + '|' + [...fixed.entries()].map(([i, v]) => i + '=' + v).join(',');
  if (!cache.has(sig)) {
    if (fixed.size === 0) {
      cache.set(sig, NFA.encodeSpec(rawSpec, shape));
    } else {
      const total = slots.length;
      const advance = (st, pos) => {
        let cur = st;
        let p = pos;
        while (p < total && fixed.has(p)) {
          cur = rawSpec.transition(cur, fixed.get(p));
          if (cur === undefined) return undefined;
          p += 1;
        }
        return { pos: p, s: cur };
      };
      cache.set(sig, NFA.encodeSpec({
        startState: advance(rawSpec.startState, 0),
        transition: (st, val) => {
          const next = rawSpec.transition(st.s, val);
          return next === undefined ? undefined : advance(next, st.pos + 1);
        },
        accept: st => st.pos === total && rawSpec.accept(st.s),
      }, shape));
    }
  }
  return new NFA(cache.get(sig), name, ...dyn);
};

// Helpers for building And branches over mixed dynamic/fixed slots.
const addEq = (out, slot, vals) => {
  if (typeof slot === 'number') return vals.includes(slot);
  out.push(new Given(slot, ...vals));
  return true;
};

const addSame = (out, a, b) => {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (typeof a === 'number') {
    out.push(new Given(b, a));
    return true;
  }
  if (typeof b === 'number') {
    out.push(new Given(a, b));
    return true;
  }
  out.push(new SameValues(2, a, b));
  return true;
};

const addPair = (out, key, fn, name, a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return fn(a, b);
  if (typeof a === 'number') {
    const allowed = range(0, 15).filter(y => fn(a, y));
    if (allowed.length === 0) return false;
    out.push(new Given(b, ...allowed));
    return true;
  }
  if (typeof b === 'number') {
    const allowed = range(0, 15).filter(x => fn(x, b));
    if (allowed.length === 0) return false;
    out.push(new Given(a, ...allowed));
    return true;
  }
  out.push(new Pair(key, name, a, b));
  return true;
};

// 1. Per-cell state consistency over [G, VR, VC, VD, VM, VN]:
// - Small (G in 1..15): (VR,VC) <= (r,c) in reading order; VD=0 iff root else
//   1 <= VD <= G-1; mirror (VM,VN) on board within Manhattan distance <= G-1.
// - Big (G = 0): VR in 0..6, VC in 0..7, VD in 1..3, VM/VN in 1..13.
const cellSpecCache = new Map();
const makeRawCellSpec = (r, c) => ({
  startState: { phase: 'g' },
  transition: (s, val) => {
    switch (s.phase) {
      case 'g':
        if (val === 0) return { phase: 'br' };
        return (val >= 1 && val <= MAX_SMALL) ? { phase: 'sr', g: val } : undefined;
      case 'sr':
        return (val >= 1 && val <= r)
          ? { phase: 'sc', g: s.g, sameRow: val === r } : undefined;
      case 'sc':
        if (val < 1 || val > SIDE) return undefined;
        if (s.sameRow && val > c) return undefined;
        return { phase: 'sd', g: s.g, isRoot: s.sameRow && val === c };
      case 'sd':
        if (s.isRoot) return val === 0 ? { phase: 'sm', rem: s.g - 1 } : undefined;
        return (val >= 1 && val <= s.g - 1) ? { phase: 'sm', rem: s.g - 1 } : undefined;
      case 'sm': {
        if (val < 1 || val > SIDE) return undefined;
        const left = s.rem - Math.abs(val - r);
        return left >= 0 ? { phase: 'sn', rem: left } : undefined;
      }
      case 'sn':
        return (val >= 1 && val <= SIDE && Math.abs(val - c) <= s.rem)
          ? { phase: 'done' } : undefined;
      case 'br':
        return val < MOD_A ? { phase: 'bc' } : undefined;
      case 'bc':
        return val < MOD_B ? { phase: 'bd' } : undefined;
      case 'bd':
        return (val >= 1 && val <= MAX_BIG) ? { phase: 'bm' } : undefined;
      case 'bm':
        return (val >= 1 && val <= SIDE) ? { phase: 'bn' } : undefined;
      case 'bn':
        return (val >= 1 && val <= SIDE) ? { phase: 'done' } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'done',
});

const cellConsistency = allCells
  .filter(c => !oneCells.has(c)) // 1-givens have all five overlay slots fixed
  .map(cell => {
    const { row, col } = parseCellId(cell);
    return makeSlotNFA(
      cellSpecCache,
      row + '_' + col,
      makeRawCellSpec(row, col),
      'cell-state',
      [cell, vr.slot(cell), vc.slot(cell), vd.slot(cell), vm.slot(cell), vn.slot(cell)],
    );
  });

// 2. Unified BFS descent per cell: either a small root (G in 1..15, VD=0), a
// big root (G=0, VR=0, VC=0), or an orthogonal same-region neighbour one step
// nearer the root (exact -1 for small; -1 mod 7 and -1 mod 8 for big).
const smallPrevFn = (a, b) => a >= 1 && a <= MAX_SMALL - 1 && b === a - 1;
const modAPrevFn = (a, b) => a < MOD_A && b === (a + MOD_A - 1) % MOD_A;
const modBPrevFn = (a, b) => a < MOD_B && b === (a + MOD_B - 1) % MOD_B;
const smallPrevKey = Pair.fnToKey(smallPrevFn, shape);
const modAPrevKey = Pair.fnToKey(modAPrevFn, shape);
const modBPrevKey = Pair.fnToKey(modBPrevFn, shape);
const smallVals = range(1, MAX_SMALL);

const buildDescentBranch = (kind, cell, nb) => {
  const out = [];
  if (kind === 'sroot') {
    if (givenMap.get(cell) === BIG_MIN) return null;
    if (!addEq(out, cell, smallVals)) return null;
    if (!addEq(out, vd.slot(cell), [0])) return null;
    return out;
  }
  if (kind === 'broot') {
    if (givenMap.has(cell) && givenMap.get(cell) !== BIG_MIN) return null;
    if (!addEq(out, cell, [0])) return null;
    if (!addEq(out, vr.slot(cell), [0])) return null;
    if (!addEq(out, vc.slot(cell), [0])) return null;
    return out;
  }
  if (kind === 'sstep') {
    if (givenMap.get(cell) === BIG_MIN || givenMap.get(nb) === BIG_MIN) return null;
    if (!addEq(out, cell, smallVals)) return null;
    if (!addSame(out, cell, nb)) return null;
    if (!addSame(out, vr.slot(cell), vr.slot(nb))) return null;
    if (!addSame(out, vc.slot(cell), vc.slot(nb))) return null;
    if (!addPair(out, smallPrevKey, smallPrevFn, 'd-prev', vd.slot(cell), vd.slot(nb))) {
      return null;
    }
    return out;
  }
  if ((givenMap.has(cell) && givenMap.get(cell) !== BIG_MIN)
      || (givenMap.has(nb) && givenMap.get(nb) !== BIG_MIN)) {
    return null;
  }
  if (!addEq(out, cell, [0])) return null;
  if (!addEq(out, nb, [0])) return null;
  if (!addSame(out, vd.slot(cell), vd.slot(nb))) return null;
  if (!addPair(out, modAPrevKey, modAPrevFn, 'd7-prev', vr.slot(cell), vr.slot(nb))) {
    return null;
  }
  if (!addPair(out, modBPrevKey, modBPrevFn, 'd8-prev', vc.slot(cell), vc.slot(nb))) {
    return null;
  }
  return out;
};

const descent = allCells
  // R1C1=11 and both 1-givens are guaranteed small roots (VD=0 fixed).
  .filter(c => c !== cell11 && !oneCells.has(c))
  .map(cell => {
    const nbs = graph.neighbours(cell);
    const branches = [
      buildDescentBranch('sroot', cell, null),
      buildDescentBranch('broot', cell, null),
      ...nbs.flatMap(nb => [
        buildDescentBranch('sstep', cell, nb),
        buildDescentBranch('bstep', cell, nb),
      ]),
    ].filter(Boolean).map(list => list.length === 1 ? list[0] : new And(list));
    return new Or(branches);
  });

// 3. Orthogonal edge consistency over [Gu, Gv, VRu, VRv, VCu, VCv, VDu, VDv]:
// - Small-Small: equal values iff same root; same root implies |VDu - VDv| <= 1.
// - Big-Big: same label implies (VRu-VRv) mod 7 and (VCu-VCv) mod 8 agree in
//   {-1, 0, +1}.
// - Small-Big: always distinct sizes, always allowed.
const rawEdgeSpec = {
  startState: { phase: 'gu' },
  transition: (s, val) => {
    switch (s.phase) {
      case 'gu':
        return { phase: 'gv', gu: val };
      case 'gv':
        if (s.gu === 0 && val === 0) return { phase: 'b_ru' };
        if (s.gu === 0 || val === 0) return { phase: 'sink', left: 6 };
        return { phase: 's_ru', sameG: s.gu === val };
      case 'sink':
        return s.left > 1 ? { phase: 'sink', left: s.left - 1 } : { phase: 'done' };
      case 's_ru':
        return (val >= 1 && val <= SIDE)
          ? { phase: 's_rv', sameG: s.sameG, ru: val } : undefined;
      case 's_rv': {
        if (val < 1 || val > SIDE) return undefined;
        const sameR = val === s.ru;
        if (s.sameG && !sameR) return undefined;
        return { phase: 's_cu', sameG: s.sameG, sameR };
      }
      case 's_cu':
        if (val < 1 || val > SIDE) return undefined;
        if (!s.sameR) return { phase: 'sink', left: 3 };
        return { phase: 's_cv', sameG: s.sameG, cu: val };
      case 's_cv': {
        if (val < 1 || val > SIDE) return undefined;
        const sameRoot = val === s.cu;
        if (s.sameG !== sameRoot) return undefined;
        return sameRoot ? { phase: 's_du' } : { phase: 'sink', left: 2 };
      }
      case 's_du':
        return val < MAX_SMALL ? { phase: 's_dv', du: val } : undefined;
      case 's_dv':
        return (val < MAX_SMALL && Math.abs(val - s.du) <= 1) ? { phase: 'done' } : undefined;
      case 'b_ru':
        return val < MOD_A ? { phase: 'b_rv', ru: val } : undefined;
      case 'b_rv': {
        if (val >= MOD_A) return undefined;
        const d1 = (s.ru - val + MOD_A) % MOD_A;
        const delta1 = d1 === 0 ? 0 : d1 === 1 ? 1 : d1 === MOD_A - 1 ? -1 : 2;
        if (delta1 === 2) return { phase: 'b_skip_c', left: 2 };
        return { phase: 'b_cu', delta1 };
      }
      case 'b_skip_c':
        return s.left > 1
          ? { phase: 'b_skip_c', left: s.left - 1 } : { phase: 'b_du', close: false };
      case 'b_cu':
        return val < MOD_B ? { phase: 'b_cv', delta1: s.delta1, cu: val } : undefined;
      case 'b_cv': {
        if (val >= MOD_B) return undefined;
        const d2 = (s.cu - val + MOD_B) % MOD_B;
        const delta2 = d2 === 0 ? 0 : d2 === 1 ? 1 : d2 === MOD_B - 1 ? -1 : 2;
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
};

// 4. Point-symmetry mirror edge consistency over [Gu, Gv, VDu, VDv, Mu, Mv].
// Because adjacent regions never share a size, two orthogonally adjacent cells
// share a region iff (Gu >= 1 && Gu === Gv) or (Gu === 0 && Gv === 0 && VDu ===
// VDv). Across an in-region step, mirrorRow drops by dRow and mirrorCol by dCol.
const makeRawMirrorEdgeSpec = drop => ({
  startState: { phase: 'gu' },
  transition: (s, val) => {
    switch (s.phase) {
      case 'gu':
        return { phase: 'gv', gu: val };
      case 'gv':
        if (s.gu === 0 && val === 0) return { phase: 'du' };
        if (s.gu >= 1 && s.gu === val) return { phase: 'skip2' };
        return { phase: 'sink', left: 4 };
      case 'skip2':
        return { phase: 'skip1' };
      case 'skip1':
        return { phase: 'mu' };
      case 'du':
        return (val >= 1 && val <= MAX_BIG) ? { phase: 'dv', du: val } : undefined;
      case 'dv':
        if (val < 1 || val > MAX_BIG) return undefined;
        return val === s.du ? { phase: 'mu' } : { phase: 'sink', left: 2 };
      case 'mu':
        return (val >= 1 && val <= SIDE) ? { phase: 'mv', mu: val } : undefined;
      case 'mv':
        return (val >= 1 && val <= SIDE && val === s.mu - drop)
          ? { phase: 'done' } : undefined;
      case 'sink':
        return s.left > 1 ? { phase: 'sink', left: s.left - 1 } : { phase: 'done' };
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'done',
});

const edgeSpecCache = new Map();
const mirrorEdgeCache = new Map();
const rawMirrorDrop0 = makeRawMirrorEdgeSpec(0);
const rawMirrorDrop1 = makeRawMirrorEdgeSpec(1);

const edgeList = allCells.flatMap(u => [
  { u, v: graph.step(u, 0, 1), dRow: 0, dCol: 1 },
  { u, v: graph.step(u, 1, 0), dRow: 1, dCol: 0 },
].filter(e => e.v));

const regionEdges = edgeList.flatMap(({ u, v, dRow, dCol }) => [
  makeSlotNFA(edgeSpecCache, 'edge', rawEdgeSpec, 'edge-state', [
    u, v, vr.slot(u), vr.slot(v), vc.slot(u), vc.slot(v), vd.slot(u), vd.slot(v),
  ]),
  makeSlotNFA(
    mirrorEdgeCache, 'm' + dRow, dRow ? rawMirrorDrop1 : rawMirrorDrop0, 'mirror-row-edge',
    [u, v, vd.slot(u), vd.slot(v), vm.slot(u), vm.slot(v)],
  ),
  makeSlotNFA(
    mirrorEdgeCache, 'm' + dCol, dCol ? rawMirrorDrop1 : rawMirrorDrop0, 'mirror-col-edge',
    [u, v, vd.slot(u), vd.slot(v), vn.slot(u), vn.slot(v)],
  ),
]);

// 5. Point-symmetry closure: each cell's image (VM, VN) lies in the same region.
// A cell mapped to itself sits at its region's centre, which requires odd size
// (or G=0 for an odd big region). Otherwise either both cells share a small
// region (size >= steps+1, same root) or both share a big region (G=0, same VD).
const oddOrBigVals = [0, 1, 3, 5, 7, 9, 11, 13, 15];

const mirrorClosure = allCells
  .filter(c => !oneCells.has(c))
  .map(cell => {
    const { row, col } = parseCellId(cell);
    const gC = givenMap.get(cell);
    const branches = [];
    for (const other of allCells) {
      if (oneCells.has(other)) continue;
      const { row: r2, col: c2 } = parseCellId(other);
      if (other === cell) {
        if (gC !== undefined && gC % 2 === 0) continue;
        const out = [];
        if (addEq(out, vm.slot(cell), [row])
            && addEq(out, vn.slot(cell), [col])
            && (gC !== undefined || addEq(out, cell, oddOrBigVals))) {
          branches.push(new And(out));
        }
        continue;
      }
      const gO = givenMap.get(other);
      const steps = Math.abs(r2 - row) + Math.abs(c2 - col);

      // Small-region closure branch.
      if (steps <= MAX_SMALL - 1
          && gC !== BIG_MIN && gO !== BIG_MIN
          && (gC === undefined || gO === undefined || gC === gO)
          && (gC === undefined || gC > steps)
          && (gO === undefined || gO > steps)) {
        const out = [];
        const ok = addEq(out, vm.slot(cell), [r2])
          && addEq(out, vn.slot(cell), [c2])
          && (gC !== undefined || gO !== undefined || addEq(out, cell, range(steps + 1, MAX_SMALL)))
          && addSame(out, cell, other)
          && addSame(out, vr.slot(cell), vr.slot(other))
          && addSame(out, vc.slot(cell), vc.slot(other));
        if (ok) branches.push(new And(out));
      }

      // Big-region closure branch.
      if ((gC === undefined || gC === BIG_MIN)
          && (gO === undefined || gO === BIG_MIN)
          && ((gC !== BIG_MIN && gO !== BIG_MIN) || steps <= BIG_MIN - 1)) {
        const out = [];
        const ok = addEq(out, vm.slot(cell), [r2])
          && addEq(out, vn.slot(cell), [c2])
          && addEq(out, cell, [0])
          && addEq(out, other, [0])
          && addSame(out, vd.slot(cell), vd.slot(other));
        if (ok) branches.push(new And(out));
      }
    }
    return new Or(branches);
  });

// 6. Small-region size scans: when cell (r,c) is a small root (G in 1..15,
// VD=0), count matching later cells within Manhattan distance <= 14 (max BFS
// depth for size <= 15). Row-1 small givens R1C4=5 and R1C6=6 have VR=1 fixed,
// so when they appear as later cells for an earlier row-1 cell we check only
// their VC before the general [G, VR, VC] scan.
const makeSmallSizeSpec = (r, c, rootDIsFixedZero, fixedVCSlots) => NFA.encodeSpec({
  startState: { phase: 'g' },
  transition: (s, val) => {
    switch (s.phase) {
      case 'g':
        if (val === 0) return { phase: 'sink' };
        if (val < 1 || val > MAX_SMALL) return undefined;
        if (rootDIsFixedZero) {
          return fixedVCSlots > 0
            ? { phase: 'fixvc', left: fixedVCSlots, rem: val - 1 }
            : { phase: 'xg', rem: val - 1 };
        }
        return { phase: 'd', rem: val - 1 };
      case 'd':
        if (val !== 0) return { phase: 'sink' };
        return fixedVCSlots > 0
          ? { phase: 'fixvc', left: fixedVCSlots, rem: s.rem }
          : { phase: 'xg', rem: s.rem };
      case 'fixvc': {
        const dec = val === c ? 1 : 0;
        if (s.rem < dec) return undefined;
        const nextRem = s.rem - dec;
        return s.left > 1
          ? { phase: 'fixvc', left: s.left - 1, rem: nextRem }
          : { phase: 'xg', rem: nextRem };
      }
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

const smallSizeScans = allCells.flatMap((cell, i) => {
  if (cell === cell22) return [];
  const { row, col } = cellCoords[i];
  const gC = givenMap.get(cell);
  const fixedVCList = [];
  const reachable = [];
  for (let j = i + 1; j < allCells.length; j++) {
    const x = allCells[j];
    if (x === cell22 || oneCells.has(x)) continue;
    const { row: r2, col: c2 } = cellCoords[j];
    if (Math.abs(r2 - row) + Math.abs(c2 - col) > MAX_SMALL - 1) continue;
    const gX = givenMap.get(x);
    if (gC !== undefined && gX !== undefined && gC !== gX) continue;
    if (vr.isFixed(x)) {
      // Only R1C4=5 and R1C6=6 have fixed VR=1 and dynamic VC; reachable only
      // from earlier cells in row 1.
      if (row === 1) fixedVCList.push(vc.at(x));
      continue;
    }
    reachable.push(x, vr.at(x), vc.at(x));
  }
  const dFixed = vd.isFixed(cell);
  if (fixedVCList.length === 0 && reachable.length === 0) {
    return dFixed ? [] : [new Pair(lastCellSmallSizeKey, 'small-size', cell, vd.at(cell))];
  }
  const head = dFixed ? [cell] : [cell, vd.at(cell)];
  return [new NFA(
    makeSmallSizeSpec(row, col, dFixed, fixedVCList.length),
    'small-size',
    ...head, ...fixedVCList, ...reachable,
  )];
});

// 7. Big-region canonical roots: for each label k in 1..3, its first cell in
// reading order must have (VR, VC) = (0, 0) and no later cell of label k may
// have (0, 0). Label 1 includes R2C2=16 (whose G=0 and VD=1 are fixed); labels
// 2 and 3 can appear only on the 150 non-given cells.
const idx22 = cellIndex.get(cell22);
const pre22 = nonGivenCells.filter(c => cellIndex.get(c) < idx22);
const post22 = nonGivenCells.filter(c => cellIndex.get(c) > idx22);

const bigRoot1Spec = NFA.encodeSpec({
  startState: { phase: 'pre_g', idx: 0, seen: 0 },
  transition: (s, val) => {
    const advancePre = (seen) => s.idx + 1 < pre22.length
      ? { phase: 'pre_g', idx: s.idx + 1, seen }
      : { phase: 'c22_r', seen };
    switch (s.phase) {
      case 'pre_g':
        return val === 0
          ? { phase: 'pre_d', idx: s.idx, seen: s.seen }
          : { phase: 'pre_skip3', idx: s.idx, seen: s.seen };
      case 'pre_skip3':
        return { phase: 'pre_skip2', idx: s.idx, seen: s.seen };
      case 'pre_skip2':
        return { phase: 'pre_skip1', idx: s.idx, seen: s.seen };
      case 'pre_skip1':
        return advancePre(s.seen);
      case 'pre_d':
        if (val !== 1) return { phase: 'pre_skip2', idx: s.idx, seen: s.seen };
        return s.seen === 0
          ? { phase: 'pre_needR0', idx: s.idx }
          : { phase: 'pre_notR0', idx: s.idx };
      case 'pre_needR0':
        return val === 0 ? { phase: 'pre_needC0', idx: s.idx } : undefined;
      case 'pre_needC0':
        return val === 0 ? advancePre(1) : undefined;
      case 'pre_notR0':
        return val === 0
          ? { phase: 'pre_notC0', idx: s.idx }
          : { phase: 'pre_skip1', idx: s.idx, seen: 1 };
      case 'pre_notC0':
        return val !== 0 ? advancePre(1) : undefined;
      case 'c22_r':
        if (s.seen === 0) return val === 0 ? { phase: 'c22_needC0' } : undefined;
        return val === 0 ? { phase: 'c22_notC0' } : { phase: 'c22_skipC' };
      case 'c22_needC0':
        return val === 0 ? { phase: 'post_g' } : undefined;
      case 'c22_notC0':
        return val !== 0 ? { phase: 'post_g' } : undefined;
      case 'c22_skipC':
        return { phase: 'post_g' };
      case 'post_g':
        return val === 0 ? { phase: 'post_d' } : { phase: 'post_skip3' };
      case 'post_skip3':
        return { phase: 'post_skip2' };
      case 'post_skip2':
        return { phase: 'post_skip1' };
      case 'post_skip1':
        return { phase: 'post_g' };
      case 'post_d':
        return val === 1 ? { phase: 'post_notR0' } : { phase: 'post_skip2' };
      case 'post_notR0':
        return val === 0 ? { phase: 'post_notC0' } : { phase: 'post_skip1' };
      case 'post_notC0':
        return val !== 0 ? { phase: 'post_g' } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'post_g',
}, shape);

const makeBigRootOptSpec = k => NFA.encodeSpec({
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
        return s.seen === 0 ? { phase: 'needR0' } : { phase: 'notR0' };
      case 'needR0':
        return val === 0 ? { phase: 'needC0' } : undefined;
      case 'needC0':
        return val === 0 ? { phase: 'g', seen: 1 } : undefined;
      case 'notR0':
        return val === 0 ? { phase: 'notC0' } : { phase: 'skip1', seen: 1 };
      case 'notC0':
        return val !== 0 ? { phase: 'g', seen: 1 } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'g',
}, shape);

const nonGivenGDRV = nonGivenCells.flatMap(x => [x, vd.at(x), vr.at(x), vc.at(x)]);
const bigRoots = [
  new NFA(
    bigRoot1Spec, 'big-root-1',
    ...pre22.flatMap(x => [x, vd.at(x), vr.at(x), vc.at(x)]),
    vr.at(cell22), vc.at(cell22),
    ...post22.flatMap(x => [x, vd.at(x), vr.at(x), vc.at(x)]),
  ),
  new NFA(makeBigRootOptSpec(2), 'big-root-2', ...nonGivenGDRV),
  new NFA(makeBigRootOptSpec(3), 'big-root-3', ...nonGivenGDRV),
];

// 8. Big-region size scans and equal-size label tie-break.
// Label 1 holds R2C2 plus 15 non-given cells (total 16). Labels 2 and 3 hold
// the sizes decoded from (VS1, VS2). When size(2) === size(3) > 0, label 2 must
// appear before label 3 in reading order to eliminate label swap symmetry.
const nonGivenGD = nonGivenCells.flatMap(x => [x, vd.at(x)]);

const bigSize1Spec = NFA.encodeSpec({
  startState: { phase: 'g', rem: BIG_MIN - 1 },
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

const makeBigSizeOptSpec = k => NFA.encodeSpec({
  startState: { phase: 's1' },
  transition: (s, val) => {
    switch (s.phase) {
      case 's1':
        return val <= 8 ? { phase: 's2', a: val } : undefined;
      case 's2': {
        const pair = decodeOptSizes(s.a, val);
        if (!pair) return undefined;
        return { phase: 'g', rem: k === 2 ? pair[0] : pair[1] };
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

const bigTieBreakSpec = NFA.encodeSpec({
  startState: { phase: 's1' },
  transition: (s, val) => {
    switch (s.phase) {
      case 's1':
        return val >= 3 && val <= 8 ? { phase: 's2' } : { phase: 'sink' };
      case 's2':
        return val === 0 ? { phase: 'g' } : { phase: 'sink' };
      case 'sink':
        return s;
      case 'g':
        return val === 0 ? { phase: 'd' } : { phase: 'skip' };
      case 'skip':
        return { phase: 'g' };
      case 'd':
        if (val === 2) return { phase: 'sink' };
        if (val === 3) return undefined;
        return { phase: 'g' };
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'sink' || s.phase === 'g',
}, shape);

const bigSizes = [
  new NFA(bigSize1Spec, 'big-size-1', ...nonGivenGD),
  new NFA(makeBigSizeOptSpec(2), 'big-size-2', vs1, vs2, ...nonGivenGD),
  new NFA(makeBigSizeOptSpec(3), 'big-size-3', vs1, vs2, ...nonGivenGD),
  new NFA(bigTieBreakSpec, 'big-order-tiebreak', vs1, vs2, ...nonGivenGD),
];

// 9. No two orthogonally adjacent big regions may have the same size.
// Checked on every maximal contiguous line segment of non-given cells (length
// >= 2) plus the four orthogonal neighbours of R2C2=16 (label 1).
const sameBigSize = (j, k, a, b) => {
  const pair = decodeOptSizes(a, b);
  if (!pair) return false;
  const sizes = [0, BIG_MIN, pair[0], pair[1]];
  return sizes[j] > 0 && sizes[j] === sizes[k];
};

const makeBigNoTouchSegSpec = (j, k) => NFA.encodeSpec({
  startState: { phase: 's1' },
  transition: (s, val) => {
    switch (s.phase) {
      case 's1':
        return val <= 8 ? { phase: 's2', a: val } : undefined;
      case 's2':
        if (!decodeOptSizes(s.a, val)) return undefined;
        return sameBigSize(j, k, s.a, val) ? { phase: 'g', prev: 0 } : { phase: 'sink' };
      case 'sink':
        return s;
      case 'g':
        return val === 0 ? { phase: 'd', prev: s.prev } : { phase: 'skip' };
      case 'skip':
        return { phase: 'g', prev: 0 };
      case 'd':
        if (val === j) return s.prev === 2 ? undefined : { phase: 'g', prev: 1 };
        if (val === k) return s.prev === 1 ? undefined : { phase: 'g', prev: 2 };
        return { phase: 'g', prev: 0 };
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'sink' || s.phase === 'g',
}, shape);

const makeBigNoTouch22Spec = k => NFA.encodeSpec({
  startState: { phase: 's1' },
  transition: (s, val) => {
    switch (s.phase) {
      case 's1':
        return val <= 8 ? { phase: 's2', a: val } : undefined;
      case 's2':
        if (!decodeOptSizes(s.a, val)) return undefined;
        return sameBigSize(1, k, s.a, val) ? { phase: 'g' } : { phase: 'sink' };
      case 'sink':
        return s;
      case 'g':
        return val === 0 ? { phase: 'd' } : { phase: 'skip' };
      case 'skip':
        return { phase: 'g' };
      case 'd':
        return val === k ? undefined : { phase: 'g' };
      default:
        return undefined;
    }
  },
  accept: s => s.phase === 'sink' || s.phase === 'g',
}, shape);

const lineSegments = [...graph.rows(), ...graph.columns()].flatMap(line => {
  const segs = [];
  let cur = [];
  for (const cell of line) {
    if (!givenMap.has(cell)) {
      cur.push(cell);
    } else {
      if (cur.length >= 2) segs.push(cur);
      cur = [];
    }
  }
  if (cur.length >= 2) segs.push(cur);
  return segs;
});

const bigPairs = [[1, 2], [1, 3], [2, 3]];
const nbs22GD = graph.neighbours(cell22).flatMap(x => [x, vd.at(x)]);

const bigNoTouch = [
  ...bigPairs.flatMap(([j, k]) => {
    const spec = makeBigNoTouchSegSpec(j, k);
    return lineSegments.map(seg => new NFA(
      spec, 'big-no-touch', vs1, vs2, ...seg.flatMap(x => [x, vd.at(x)]),
    ));
  }),
  new NFA(makeBigNoTouch22Spec(2), 'big-no-touch-r2c2', vs1, vs2, ...nbs22GD),
  new NFA(makeBigNoTouch22Spec(3), 'big-no-touch-r2c2', vs1, vs2, ...nbs22GD),
];

return [
  shape,
  vr.decl,
  vc.decl,
  vd.decl,
  vm.decl,
  vn.decl,
  vsDecl,
  ...givens,
  ...cellConsistency,
  ...descent,
  ...regionEdges,
  ...mirrorClosure,
  ...smallSizeScans,
  ...bigRoots,
  ...bigSizes,
  ...bigNoTouch,
];
