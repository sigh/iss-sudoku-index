// Title: Rank Up 20.mg12.3 - Fill-rank-omino
// Author: MathGuy_12
// Video: https://www.youtube.com/watch?v=zbVTcjsWvAc
// Source: https://sudokupad.app/420l0gdv0c

// Rules encoded (all stated rules, no omissions):
// 1. Inner 5x5 (R6C7..R10C11): Latin square on digits 1..5 (no repeats in rows
//    or columns).
// 2. Full Rank on the inner 5x5: the 20 grey-outlined clue cells orthogonally
//    adjacent to the inner 5x5 hold the ranks 1..20 (no ties) of the 20
//    5-digit row/column readings taken from each clue's direction.
// 3. Fillomino on the remaining 230 cells of the 15x17 grid (including the 20
//    Full Rank clue cells): partition into orthogonally connected regions, each
//    cell holding its region's size (ones digit on the board for answer check);
//    regions of the same full size cannot share an edge.
//    Because the 20 clue cells carry the 20 distinct ranks 1..20, their 20
//    Fillomino regions are pairwise disjoint and cover 1+2+...+20 = 210 cells,
//    leaving exactly 20 cells for unanchored regions; every region size is in
//    1..20, at most 6 unanchored regions have size >= 3, and at most one
//    unanchored region has size >= 11.
// 4. Six printed Fillomino numbers (overlays) fix both the ones digit and the
//    decade (all six are <= 10).
// 5. Eleven no-repeat cages: full numbers (1..5 inside the 5x5, 1..20 in the
//    Fillomino area) cannot repeat within any cage.

// Layout (995 / 1000 search cells):
// - Board (15x17, 0-15, Raw): 255 cells (1..5 in inner 5x5; size mod 10 in Fillomino).
// - VA (15x17 overlay): 255 cells; 1..15 = clue regions 1..15 (ConnectedValues), 0 elsewhere.
// - VB (15x17 overlay): 255 cells; 1..5 = clue regions 16..20 (ConnectedValues);
//     6 = unanchored size-1; 7 = unanchored size-2;
//     8..13 = up to 6 unanchored regions of size 3..10 (decade 0);
//     14 = unique unanchored region #1 of size 11..20 at BFS depth 0..15;
//     15 = that same region #1 at BFS depth 16..19; 0 elsewhere.
// - VD (15x14 flat Var, 210 cells): BFS depth for the 210 non-clue Fillomino cells
//     (0 for VB in 0..7; depth 0..9 for VB in 8..13; depth 0..15 for VB=14; depth-16 in 0..3 for VB=15).
// - VH (20-cell flat Var): decade bit (0 => 1..10, 1 => 11..20) for the 20 clue cells.

const shape = new Shape('15x17', '0-15', 'Raw');
const graph = cellGraph(shape);
const va = graph.makeOverlay('VA');
const vb = graph.makeOverlay('VB');
const vdVar = new Var('D', 'unanchored BFS depth', '15x14');
const vhVar = new Var('H', 'clue rank decade', 20);

const cid = (r, c) => makeCellId(r, c);

const inInner = (r, c) => r >= 6 && r <= 10 && c >= 7 && c <= 11;

// 20 grey-outlined Full Rank clue cells and their 5-cell reading lines (drawn borders).
const clues = [
  // Top (clue 1..5): columns C7..C11 top-to-bottom
  ...[7, 8, 9, 10, 11].map(c => ({
    cell: cid(5, c),
    line: [6, 7, 8, 9, 10].map(r => cid(r, c)),
  })),
  // Right (clue 6..10): rows R6..R10 right-to-left
  ...[6, 7, 8, 9, 10].map(r => ({
    cell: cid(r, 12),
    line: [11, 10, 9, 8, 7].map(c => cid(r, c)),
  })),
  // Bottom (clue 11..15): columns C7..C11 bottom-to-top
  ...[7, 8, 9, 10, 11].map(c => ({
    cell: cid(11, c),
    line: [10, 9, 8, 7, 6].map(r => cid(r, c)),
  })),
  // Left (clue 16..20): rows R6..R10 left-to-right
  ...[6, 7, 8, 9, 10].map(r => ({
    cell: cid(r, 6),
    line: [7, 8, 9, 10, 11].map(c => cid(r, c)),
  })),
];
const clueIndexByCell = new Map(clues.map((cl, i) => [cl.cell, i + 1]));
const vhCells = clues.map((_, i) => vhVar.cell(i + 1));

// 6 printed Fillomino numbers (text overlays).
const printedNumbers = [
  [cid(1, 1), 10],
  [cid(3, 16), 9],
  [cid(5, 4), 4],
  [cid(7, 1), 6],
  [cid(11, 13), 3],
  [cid(15, 17), 9],
];
const printedByCell = new Map(printedNumbers);

// 11 no-repeat cages (drawn dashed cages, no totals).
const cages = [
  [cid(1, 11), cid(1, 12)],
  [cid(10, 10), cid(10, 11), cid(10, 12)],
  [cid(1, 16), cid(1, 17)],
  [cid(6, 15), cid(6, 16), cid(6, 17)],
  [cid(14, 9), cid(15, 9)],
  [cid(8, 17), cid(9, 16), cid(9, 17)],
  [cid(11, 14), cid(11, 15)],
  [cid(8, 1), cid(8, 2)],
  [cid(5, 1), cid(5, 2)],
  [cid(5, 7), cid(6, 7), cid(7, 7)],
  [cid(3, 2), cid(3, 3)],
];

// Partition all 255 board cells in reading order.
const allCells = graph.cells();
const innerCells = allCells.filter(id => {
  const { row, col } = parseCellId(id);
  return inInner(row, col);
});
const innerSet = new Set(innerCells);
const fillominoCells = allCells.filter(id => !innerSet.has(id));
const fillominoSet = new Set(fillominoCells);
const nonClueCells = fillominoCells.filter(id => !clueIndexByCell.has(id));
const nonClueSet = new Set(nonClueCells);
const vdByCell = new Map(nonClueCells.map((id, i) => [id, vdVar.cell(i + 1)]));

const fillominoNbrs = (cell, allowedSet) =>
  graph.neighbours(cell).filter(nid => allowedSet.has(nid));

// Orthogonal edges inside the Fillomino area (excluding clue-to-clue edges,
// which are always distinct clue regions with distinct sizes 1..20).
const fillominoEdges = fillominoCells.flatMap(u =>
  graph.neighbours(u)
    .filter(v => u < v && fillominoSet.has(v)
      && !(clueIndexByCell.has(u) && clueIndexByCell.has(v)))
    .map(v => [u, v])
);

// Orthogonal edges between two non-clue Fillomino cells (for BFS distance bound).
const nonClueEdges = nonClueCells.flatMap(u =>
  graph.neighbours(u)
    .filter(v => u < v && nonClueSet.has(v))
    .map(v => [u, v])
);

// --- Domains & basic layer ties ---

const innerDomains = [
  ...innerCells.map(cell => new Given(cell, 1, 2, 3, 4, 5)),
  ...innerCells.map(cell => new Given(va.at(cell), 0)),
  ...innerCells.map(cell => new Given(vb.at(cell), 0)),
];

const clueDomains = clues.flatMap(({ cell }, i) => {
  const k = i + 1;
  return [
    new Given(va.at(cell), k <= 15 ? k : 0),
    new Given(vb.at(cell), k <= 15 ? 0 : k - 15),
    new Given(vhVar.cell(k), 0, 1),
  ];
});

const fillominoBoardDomains = [
  graph.makeReplicate(new Given(cid(1, 1), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  ...printedNumbers.map(([cell, val]) => new Given(cell, val % 10)),
];

// Exactly one of VA, VB is nonzero on every non-clue Fillomino cell.
const exclusiveLayerKey = Pair.fnToKey((a, b) => (a === 0) !== (b === 0), shape);
// VB value restricts VD range: 0 for clue/size-1/size-2; 0..9 for size 3..10;
// 0..15 for VB=14 (depth 0..15); 0..3 for VB=15 (depth 16..19).
const vbVdKey = Pair.fnToKey((b, d) => {
  if (b <= 7) return d === 0;
  if (b <= 13) return d <= 9;
  if (b === 14) return d <= 15;
  return d <= 3;
}, shape);
// VB value restricts board ones digit: size-1 => 1, size-2 => 2,
// size 3..10 (VB in 8..13) => 0 or 3..9.
const vbBoardKey = Pair.fnToKey((b, dig) => {
  if (dig > 9) return false;
  if (b === 6) return dig === 1;
  if (b === 7) return dig === 2;
  if (b >= 8 && b <= 13) return dig === 0 || dig >= 3;
  return true;
}, shape);

const nonClueLayerPairs = nonClueCells.flatMap(cell => [
  new Pair(exclusiveLayerKey, 'one region layer', va.at(cell), vb.at(cell)),
  new Pair(vbVdKey, 'depth domain', vb.at(cell), vdByCell.get(cell)),
  new Pair(vbBoardKey, 'unanchored digit domain', vb.at(cell), cell),
]);

// --- Inner 5x5 Latin square ---

const innerLatin = [
  ...[6, 7, 8, 9, 10].map(r => new AllDifferent(...[7, 8, 9, 10, 11].map(c => cid(r, c)))),
  ...[7, 8, 9, 10, 11].map(c => new AllDifferent(...[6, 7, 8, 9, 10].map(r => cid(r, c)))),
];

// --- Full Rank (ranks 1..20, no ties) ---
// Rank of clue i is r = 10 * hi + (d === 0 ? 10 : d) in 1..20.
// Pairwise strict order (r_i < r_j iff line_i < line_j, with r_i != r_j and
// line_i != line_j) over all 190 clue pairs forces {r_1..r_20} = {1..20}
// matching the strict lexicographic order of the 20 5-digit readings.

const rankOf = (hi, d) => 10 * hi + (d === 0 ? 10 : d);

// NFA for two disjoint (or equal-index-omitted) lines:
// reads [hi1, d1, hi2, d2, a0, b0, a1, b1, ...].
// States: h1 -> d1 -> h2 -> d2 -> {p:'a', dir} / {p:'b', dir, a} -> 'ok'.
const rankDisjointSpec = NFA.encodeSpec({
  startState: { p: 'h1' },
  transition: (st, v) => {
    if (st === 'ok') return (v >= 1 && v <= 5) ? 'ok' : undefined;
    if (st.p === 'h1') return v <= 1 ? { p: 'd1', h1: v } : undefined;
    if (st.p === 'd1') return v <= 9 ? { p: 'h2', r1: rankOf(st.h1, v) } : undefined;
    if (st.p === 'h2') return v <= 1 ? { p: 'd2', r1: st.r1, h2: v } : undefined;
    if (st.p === 'd2') {
      if (v > 9) return undefined;
      const r2 = rankOf(st.h2, v);
      if (st.r1 === r2) return undefined;
      return { p: 'a', dir: st.r1 < r2 ? -1 : 1 };
    }
    if (v < 1 || v > 5) return undefined;
    if (st.p === 'a') return { p: 'b', dir: st.dir, a: v };
    if (st.a === v) return { p: 'a', dir: st.dir };
    const cmp = st.a < v ? -1 : 1;
    return cmp === st.dir ? 'ok' : undefined;
  },
  accept: st => st === 'ok',
}, shape);

// NFA for an intersecting row and column where lineA[p] === lineB[q] with p < q.
// Reads [hi1, d1, hi2, d2, ...interleaved (a_k, b_k) with b_q omitted];
// remembers a_p in `sh` until step q where a_q is compared directly to `sh`.
const rankSharedSpecCache = new Map();
const getRankSharedSpec = (pIdx, qIdx) => {
  const key = `${pIdx}_${qIdx}`;
  if (rankSharedSpecCache.has(key)) return rankSharedSpecCache.get(key);
  const spec = NFA.encodeSpec({
    startState: { p: 'h1' },
    transition: (st, v) => {
      if (st === 'ok') return (v >= 1 && v <= 5) ? 'ok' : undefined;
      if (st.p === 'h1') return v <= 1 ? { p: 'd1', h1: v } : undefined;
      if (st.p === 'd1') return v <= 9 ? { p: 'h2', r1: rankOf(st.h1, v) } : undefined;
      if (st.p === 'h2') return v <= 1 ? { p: 'd2', r1: st.r1, h2: v } : undefined;
      if (st.p === 'd2') {
        if (v > 9) return undefined;
        const r2 = rankOf(st.h2, v);
        if (st.r1 === r2) return undefined;
        return { p: 'a', dir: st.r1 < r2 ? -1 : 1, k: 0, sh: 0 };
      }
      if (v < 1 || v > 5) return undefined;
      if (st.k >= 5) return undefined;
      if (st.p === 'a') {
        if (st.k === qIdx) {
          // Compare a_q against remembered shared value b_q === a_p.
          if (v === st.sh) return { p: 'a', dir: st.dir, k: st.k + 1, sh: 0 };
          return (v < st.sh ? -1 : 1) === st.dir ? 'ok' : undefined;
        }
        const nextSh = st.k === pIdx ? v : st.sh;
        return { p: 'b', dir: st.dir, k: st.k, sh: nextSh, a: v };
      }
      // st.p === 'b'
      if (st.a === v) return { p: 'a', dir: st.dir, k: st.k + 1, sh: st.sh };
      return (st.a < v ? -1 : 1) === st.dir ? 'ok' : undefined;
    },
    accept: st => st === 'ok',
  }, shape);
  rankSharedSpecCache.set(key, spec);
  return spec;
};

const fullRankConstraints = clues.flatMap((c1, i) =>
  clues.slice(i + 1).map((c2, dj) => {
    const j = i + 1 + dj;
    // Opposite directions of the same row/column: digits are all distinct,
    // so the comparison is decided by the first vs last cell.
    if (c1.line[0] === c2.line[4] && c1.line[4] === c2.line[0]) {
      return new NFA(
        rankDisjointSpec, 'full rank reverse pair',
        vhVar.cell(i + 1), c1.cell, vhVar.cell(j + 1), c2.cell,
        c1.line[0], c2.line[0],
      );
    }
    const pIdx = c1.line.findIndex(cell => c2.line.includes(cell));
    if (pIdx === -1) {
      const pairs = c1.line.flatMap((cell, k) => [cell, c2.line[k]]);
      return new NFA(
        rankDisjointSpec, 'full rank parallel pair',
        vhVar.cell(i + 1), c1.cell, vhVar.cell(j + 1), c2.cell,
        ...pairs,
      );
    }
    const qIdx = c2.line.indexOf(c1.line[pIdx]);
    if (pIdx === qIdx) {
      // Shared cell at the same index always ties; compare the other 4 indices.
      const pairs = c1.line.flatMap((cell, k) => (k === pIdx ? [] : [cell, c2.line[k]]));
      return new NFA(
        rankDisjointSpec, 'full rank diag-shared pair',
        vhVar.cell(i + 1), c1.cell, vhVar.cell(j + 1), c2.cell,
        ...pairs,
      );
    }
    // Orient so the shared cell appears earlier in first line (aP < bQ).
    const swap = pIdx > qIdx;
    const [iA, clA, aP, iB, clB, bQ] = swap
      ? [j + 1, c2, qIdx, i + 1, c1, pIdx]
      : [i + 1, c1, pIdx, j + 1, c2, qIdx];
    const seq = clA.line.flatMap((cell, k) => (k === bQ ? [cell] : [cell, clB.line[k]]));
    return new NFA(
      getRankSharedSpec(aP, bQ), 'full rank crossing pair',
      vhVar.cell(iA), clA.cell, vhVar.cell(iB), clB.cell,
      ...seq,
    );
  })
);

// --- Clue-anchored Fillomino regions (20 regions, sizes 1..20) ---

const clueConnected = [
  ...Array.from({ length: 15 }, (_, i) => new ConnectedValues('VA', i + 1)),
  ...Array.from({ length: 5 }, (_, i) => new ConnectedValues('VB', i + 1)),
];

// Counts non-clue cells matching targetLabel against rank(vh, d) - 1.
// States: 'h' -> 'd' (h in 0..1) -> rem in 0..19 (23 states).
const makeClueSizeSpec = targetLabel => NFA.encodeSpec({
  startState: { p: 'h' },
  transition: (st, v) => {
    if (st.p === 'h') return v <= 1 ? { p: 'd', h: v } : undefined;
    if (st.p === 'd') return v <= 9 ? { p: 'c', rem: rankOf(st.h, v) - 1 } : undefined;
    if (v !== targetLabel) return st;
    return st.rem > 0 ? { p: 'c', rem: st.rem - 1 } : undefined;
  },
  accept: st => st.p === 'c' && st.rem === 0,
}, shape);

const clueSizeSpecs = Array.from({ length: 15 }, (_, i) => makeClueSizeSpec(i + 1));
const nonClueVA = va.at(nonClueCells);
const nonClueVB = vb.at(nonClueCells);

const clueSizes = clues.map(({ cell }, i) => {
  const k = i + 1;
  const label = k <= 15 ? k : k - 15;
  const scanCells = k <= 15 ? nonClueVA : nonClueVB;
  return new NFA(
    clueSizeSpecs[label - 1], 'clue region size',
    vhVar.cell(k), cell, ...scanCells,
  );
});

// --- Unanchored Fillomino regions (the remaining 20 cells) ---

// Size-2 unanchored cells (VB=7): every VB=7 cell has degree exactly 1 in VB=7,
// which partitions VB=7 into non-touching dominoes.
const size2DegSpec = NFA.encodeSpec({
  startState: 'start',
  transition: (st, v) => {
    if (st === 'start') return v === 7 ? 'c0' : 'ok';
    if (st === 'ok') return 'ok';
    if (v !== 7) return st;
    if (st === 'c0') return 'c1';
    return undefined;
  },
  accept: st => st === 'ok' || st === 'c1',
}, shape);

const interiorSize2Cells = nonClueCells.filter(id => fillominoNbrs(id, nonClueSet).length === 4);
const boundarySize2Cells = nonClueCells.filter(id => fillominoNbrs(id, nonClueSet).length !== 4);
const size2Anchor = interiorSize2Cells[0];
const size2Degree = [
  new Replicate(
    [new NFA(size2DegSpec, 'unanchored domino degree', vb.at(size2Anchor), ...vb.at(fillominoNbrs(size2Anchor, nonClueSet)))],
    Replicate.encodeTargetCells(vb.at(interiorSize2Cells), vb.at(size2Anchor), vb),
    vb.at(size2Anchor),
  ),
  ...boundarySize2Cells.map(id =>
    new NFA(size2DegSpec, 'unanchored domino degree', vb.at(id), ...vb.at(fillominoNbrs(id, nonClueSet)))
  ),
];

// Canonical label order for unanchored regions of size >= 3 on VB (8..15):
// - If any region has size >= 11, it uses {14, 15} (no 8 allowed), and any
//   size 3..10 regions use 9..13 in reading-order of first appearance.
// - Otherwise {14, 15} never appear, and size 3..10 regions use 8..13 in
//   reading-order of first appearance.
// States: 'init', {m:'S', max:8..13}, {m:'NL', max:9..13}, {m:'L', max:8..13} (18 states).
const canonOrderSpec = NFA.encodeSpec({
  startState: { m: 'init' },
  transition: (st, v) => {
    if (v <= 7) return st;
    if (st.m === 'init') {
      if (v === 8) return { m: 'S', max: 8 };
      if (v === 9) return { m: 'NL', max: 9 };
      if (v >= 14) return { m: 'L', max: 8 };
      return undefined;
    }
    if (st.m === 'S') {
      if (v >= 14) return undefined;
      if (v <= st.max) return st;
      return v === st.max + 1 ? { m: 'S', max: v } : undefined;
    }
    if (st.m === 'NL') {
      if (v === 8) return undefined;
      if (v >= 14) return { m: 'L', max: st.max };
      if (v <= st.max) return st;
      return v === st.max + 1 ? { m: 'NL', max: v } : undefined;
    }
    // st.m === 'L'
    if (v === 8) return undefined;
    if (v >= 14 || v <= st.max) return st;
    return v === st.max + 1 ? { m: 'L', max: v } : undefined;
  },
  accept: st => st.m !== 'NL',
}, shape);

const unanchoredOrder = [new NFA(canonOrderSpec, 'unanchored label order', ...nonClueVB)];

// Root uniqueness per unanchored label (8/14/15 and 9..13):
// scans interleaved [VB, VD, ...]; the first reading-order cell of the label
// must have trueDepth === 0 (VB !== 15 and VD === 0), and all later cells must
// have trueDepth > 0.
const makeRootSpec = activeSet => NFA.encodeSpec({
  startState: { seen: 0, act: 0 },
  transition: (st, v) => {
    if (st.act === 0) {
      if (!activeSet.has(v)) return { seen: st.seen, act: 1 };
      if (st.seen === 0) return v === 15 ? undefined : { seen: 0, act: 2 };
      return { seen: 1, act: v === 15 ? 1 : 3 };
    }
    if (st.act === 1) return { seen: st.seen, act: 0 };
    if (st.act === 2) return v === 0 ? { seen: 1, act: 0 } : undefined;
    return v > 0 ? { seen: 1, act: 0 } : undefined;
  },
  accept: st => st.act === 0,
}, shape);

const nonClueVBVD = nonClueCells.flatMap(cell => [vb.at(cell), vdByCell.get(cell)]);
const unanchoredRoots = [
  new NFA(makeRootSpec(new Set([8, 14, 15])), 'unanchored region 1 root', ...nonClueVBVD),
  ...[9, 10, 11, 12, 13].map(lbl =>
    new NFA(makeRootSpec(new Set([lbl])), `unanchored region ${lbl - 7} root`, ...nonClueVBVD)
  ),
];

// BFS descent per non-clue cell: scans [VB(c), VD(c), VB(n1), VD(n1), ...].
// Every cell with VB in 8..15 and trueDepth > 0 must have a same-region
// neighbour with trueDepth - 1.
const descentSpec = NFA.encodeSpec({
  startState: { p: 'b0' },
  transition: (st, v) => {
    if (st === 'ok') return 'ok';
    if (st.p === 'b0') return v <= 7 ? { p: 'd0_zero' } : { p: 'd0', b: v };
    if (st.p === 'd0_zero') return v === 0 ? 'ok' : undefined;
    if (st.p === 'd0') {
      if (st.b <= 13) {
        if (v > 9) return undefined;
        return v === 0 ? 'ok' : { p: 'nb', tb: st.b, td: v - 1 };
      }
      if (st.b === 14) return v === 0 ? 'ok' : { p: 'nb', tb: 14, td: v - 1 };
      // st.b === 15 (depth 16..19)
      if (v > 3) return undefined;
      return v === 0 ? { p: 'nb', tb: 14, td: 15 } : { p: 'nb', tb: 15, td: v - 1 };
    }
    if (st.p === 'nb') return { p: v === st.tb ? 'nd_hit' : 'nd_skip', tb: st.tb, td: st.td };
    if (st.p === 'nd_skip') return { p: 'nb', tb: st.tb, td: st.td };
    // st.p === 'nd_hit'
    return v === st.td ? 'ok' : { p: 'nb', tb: st.tb, td: st.td };
  },
  accept: st => st === 'ok',
}, shape);

const unanchoredDescent = nonClueCells.map(id => {
  const nbrPairs = fillominoNbrs(id, nonClueSet).flatMap(nid => [vb.at(nid), vdByCell.get(nid)]);
  return new NFA(descentSpec, 'unanchored BFS descent', vb.at(id), vdByCell.get(id), ...nbrPairs);
});

// BFS distance bound across every non-clue Fillomino edge:
// scans [VB(u), VD(u), VB(v), VD(v)]; if u and v are in the same region in
// 8..13 or {14, 15}, their trueDepths differ by at most 1.
const distBoundSpec = NFA.encodeSpec({
  startState: { p: 'bu' },
  transition: (st, v) => {
    if (st === 'ok') return 'ok';
    if (st.p === 'bu') {
      if (v <= 7) return 'ok';
      return { p: 'du', reg: v >= 14 ? 14 : v, hi: v === 15 ? 16 : 0 };
    }
    if (st.p === 'du') {
      if (st.reg <= 13 && v > 9) return undefined;
      if (st.hi === 16 && v > 3) return undefined;
      return { p: 'bv', reg: st.reg, d: st.hi + v };
    }
    if (st.p === 'bv') {
      const reg2 = v >= 14 ? 14 : v;
      if (v <= 7 || reg2 !== st.reg) return 'ok';
      return { p: 'dv', d: st.d, hi2: v === 15 ? 16 : 0 };
    }
    // st.p === 'dv'
    if (st.hi2 === 16 && v > 3) return undefined;
    return Math.abs(st.d - (st.hi2 + v)) <= 1 ? 'ok' : undefined;
  },
  accept: st => st === 'ok',
}, shape);

const unanchoredDistBound = nonClueEdges.map(([u, v]) =>
  new NFA(distBoundSpec, 'unanchored BFS distance', vb.at(u), vdByCell.get(u), vb.at(v), vdByCell.get(v))
);

// Size scans for unanchored regions of size >= 3:
// scans interleaved [VB(c), board(c), ...]; verifies mutex between 8 and {14,15},
// uniform board digit across the region, count in 3..10 (small) or 11..20 (large),
// and count % 10 === board digit.
const unanchoredSize1Spec = NFA.encodeSpec({
  startState: { m: 'N', p: 'b' },
  transition: (st, v) => {
    if (st.p === 'b') {
      const isS = v === 8;
      const isL = v === 14 || v === 15;
      if (!isS && !isL) return { ...st, p: 'skip' };
      if (st.m === 'N') return { m: isS ? 'S' : 'L', p: 'rd', c: 1 };
      if (st.m === 'S') return isS && st.c < 10 ? { m: 'S', p: 'chk', d: st.d, c: st.c + 1 } : undefined;
      return isL && st.c < 20 ? { m: 'L', p: 'chk', d: st.d, c: st.c + 1 } : undefined;
    }
    if (v > 9) return undefined;
    if (st.p === 'skip') return { ...st, p: 'b' };
    if (st.p === 'rd') {
      if (st.m === 'S' && (v === 1 || v === 2)) return undefined;
      return { m: st.m, p: 'b', d: v, c: st.c };
    }
    // st.p === 'chk'
    return v === st.d ? { m: st.m, p: 'b', d: st.d, c: st.c } : undefined;
  },
  accept: st => st.p === 'b' && (
    st.m === 'N'
    || (st.m === 'S' && st.c >= 3 && st.c % 10 === st.d)
    || (st.m === 'L' && st.c >= 11 && st.c % 10 === st.d)
  ),
}, shape);

const makeSmallUnanchoredSizeSpec = lbl => NFA.encodeSpec({
  startState: { m: 'N', p: 'b' },
  transition: (st, v) => {
    if (st.p === 'b') {
      if (v !== lbl) return { ...st, p: 'skip' };
      if (st.m === 'N') return { m: 'S', p: 'rd', c: 1 };
      return st.c < 10 ? { m: 'S', p: 'chk', d: st.d, c: st.c + 1 } : undefined;
    }
    if (v > 9) return undefined;
    if (st.p === 'skip') return { ...st, p: 'b' };
    if (st.p === 'rd') {
      if (v === 1 || v === 2) return undefined;
      return { m: 'S', p: 'b', d: v, c: st.c };
    }
    return v === st.d ? { m: 'S', p: 'b', d: st.d, c: st.c } : undefined;
  },
  accept: st => st.p === 'b' && (st.m === 'N' || (st.c >= 3 && st.c % 10 === st.d)),
}, shape);

const nonClueVBBoard = nonClueCells.flatMap(cell => [vb.at(cell), cell]);
const unanchoredSizes = [
  new NFA(unanchoredSize1Spec, 'unanchored region 1 size', ...nonClueVBBoard),
  ...[9, 10, 11, 12, 13].map(lbl =>
    new NFA(makeSmallUnanchoredSizeSpec(lbl), `unanchored region ${lbl - 7} size`, ...nonClueVBBoard)
  ),
];

// --- Fillomino edge rule (same region => same digit; diff regions => diff full size) ---
// Tag mapping for a Fillomino cell from (va, vb) with (va===0) !== (vb===0):
//   1..15: clue 1..15 (va=1..15, vb=0)
//  16..20: clue 16..20 (va=0, vb=1..5)
//      21: unanchored size-1 (vb=6, hi=0, distinct per cell)
//      22: unanchored size-2 (vb=7, hi=0, same-region across edges via deg=1)
//  23..28: unanchored 3..10 (vb=8..13, hi=0)
//      29: unanchored 11..20 (vb=14..15, hi=1)

const vbToTag = vbVal => (vbVal <= 5 ? 15 + vbVal : vbVal <= 13 ? 15 + vbVal : 29);

// Scans [board(u), board(v), VA(u), VB(u), VA(v), VB(v), VH[1..20]].
// When board(u) === board(v) and one cell is clue i while the other is unanchored
// with decade hi, counts down VH[1..20] and rejects iff VH[i] === hi.
const fillominoEdgeSpec = NFA.encodeSpec({
  startState: { p: 'b1' },
  transition: (st, v) => {
    if (st === 'ok') return v <= 1 ? 'ok' : undefined;
    if (st.p === 'b1') return v <= 9 ? { p: 'b2', d: v } : undefined;
    if (st.p === 'b2') return v <= 9 ? { p: 'va1', eq: v === st.d ? 1 : 0 } : undefined;
    if (st.p === 'va1') return { p: 'vb1', eq: st.eq, va1: v };
    if (st.p === 'vb1') {
      if ((st.va1 === 0) === (v === 0)) return undefined;
      const uTag = st.va1 > 0 ? st.va1 : vbToTag(v);
      if (st.eq === 0) {
        return uTag === 21 ? { p: 'va2_any' } : { p: 'va2_neq', uTag };
      }
      return { p: 'va2_eq', uTag };
    }
    if (st.p === 'va2_any') return { p: v > 0 ? 'vb2_0' : 'vb2_pos' };
    if (st.p === 'va2_neq') {
      if (v > 0) return v === st.uTag ? undefined : { p: 'vb2_0' };
      return st.uTag <= 15 ? { p: 'vb2_pos' } : { p: 'vb2_neq', uTag: st.uTag };
    }
    if (st.p === 'va2_eq') {
      if (v > 0) {
        if (st.uTag <= 20) return { p: 'vb2_0' };
        return { p: 'vb2_0_vh', rem: v, forbid: st.uTag === 29 ? 1 : 0 };
      }
      return { p: 'vb2_eq', uTag: st.uTag };
    }
    if (st.p === 'vb2_0') return v === 0 ? 'ok' : undefined;
    if (st.p === 'vb2_pos') return v > 0 ? 'ok' : undefined;
    if (st.p === 'vb2_0_vh') return v === 0 ? { p: 'vh', rem: st.rem, forbid: st.forbid } : undefined;
    if (st.p === 'vb2_neq') {
      if (v === 0) return undefined;
      const vTag = vbToTag(v);
      return (vTag !== 21 && vTag === st.uTag) ? undefined : 'ok';
    }
    if (st.p === 'vb2_eq') {
      if (v === 0) return undefined;
      const vTag = vbToTag(v);
      if (st.uTag <= 20 && vTag <= 20) return 'ok';
      if (st.uTag <= 20) return { p: 'vh', rem: st.uTag, forbid: vTag === 29 ? 1 : 0 };
      if (vTag <= 20) return { p: 'vh', rem: vTag, forbid: st.uTag === 29 ? 1 : 0 };
      if (st.uTag === 21 && vTag === 21) return undefined;
      if (st.uTag === vTag) return 'ok';
      return (st.uTag === 29) !== (vTag === 29) ? 'ok' : undefined;
    }
    // st.p === 'vh'
    if (v > 1) return undefined;
    if (st.rem === 1) return v === st.forbid ? undefined : 'ok';
    return { p: 'vh', rem: st.rem - 1, forbid: st.forbid };
  },
  accept: st => st === 'ok',
}, shape);

const fillominoEdgeConstraints = fillominoEdges.map(([u, v]) =>
  new NFA(
    fillominoEdgeSpec, 'fillomino edge',
    u, v, va.at(u), vb.at(u), va.at(v), vb.at(v), ...vhCells,
  )
);

// --- Printed Fillomino numbers: enforce decade 0 (size <= 10) ---
// Scans [VA(cell), VB(cell), VH[1..20]]: rejects VB in {14, 15} and, when cell
// belongs to clue region i, requires VH[i] === 0.
const decadeZeroSpec = NFA.encodeSpec({
  startState: { p: 'va' },
  transition: (st, v) => {
    if (st === 'ok') return v <= 1 ? 'ok' : undefined;
    if (st.p === 'va') return { p: 'vb', va: v };
    if (st.p === 'vb') {
      if ((st.va === 0) === (v === 0)) return undefined;
      if (st.va > 0) return { p: 'vh', rem: st.va };
      if (v <= 5) return { p: 'vh', rem: 15 + v };
      return v <= 13 ? 'ok' : undefined;
    }
    // st.p === 'vh'
    if (v > 1) return undefined;
    if (st.rem === 1) return v === 0 ? 'ok' : undefined;
    return { p: 'vh', rem: st.rem - 1 };
  },
  accept: st => st === 'ok',
}, shape);

const printedDecades = printedNumbers.map(([cell]) =>
  new NFA(decadeZeroSpec, 'given decade 0', va.at(cell), vb.at(cell), ...vhCells)
);

// --- Cages: full numbers cannot repeat within a cage ---

// Pair of one inner 5x5 cell (decade 0) and one Full Rank clue cell (decade VH[i]):
// scans [innerCell, clueCell, VH[i]]; rejects iff digits match and VH[i] === 0.
const cageInnerClueSpec = NFA.encodeSpec({
  startState: { p: 'a' },
  transition: (st, v) => {
    if (st.p === 'a') return (v >= 1 && v <= 5) ? { p: 'b', a: v } : undefined;
    if (st.p === 'b') return v <= 9 ? { p: 'h', eq: v === st.a ? 1 : 0 } : undefined;
    if (v > 1) return undefined;
    return (st.eq === 1 && v === 0) ? undefined : 'ok';
  },
  accept: st => st === 'ok',
}, shape);

// Pair of two Fillomino cells in a cage: scans [board(u), board(v), VA(u), VB(u), VA(v), VB(v), VH[1..20]].
// Accepts if board digits differ; if board digits match, requires full sizes to differ
// (distinct clue regions, opposite unanchored decades, or VH[clue] !== unanchored decade).
const cageFillominoPairSpec = NFA.encodeSpec({
  startState: { p: 'b1' },
  transition: (st, v) => {
    if (st === 'ok') return v <= 1 ? 'ok' : undefined;
    if (st.p === 'b1') return v <= 9 ? { p: 'b2', d: v } : undefined;
    if (st.p === 'b2') return v <= 9 ? { p: 'va1', eq: v === st.d ? 1 : 0 } : undefined;
    if (st.p === 'va1') return st.eq === 0 ? { p: 'vb1_any' } : { p: 'vb1_eq', va1: v };
    if (st.p === 'vb1_any') return { p: 'va2_any' };
    if (st.p === 'va2_any') return { p: 'vb2_any' };
    if (st.p === 'vb2_any') return 'ok';
    if (st.p === 'vb1_eq') {
      if ((st.va1 === 0) === (v === 0)) return undefined;
      const uTag = st.va1 > 0 ? st.va1 : vbToTag(v);
      return { p: 'va2_eq', uTag };
    }
    if (st.p === 'va2_eq') {
      if (v > 0) {
        if (st.uTag <= 20) return st.uTag === v ? undefined : { p: 'vb2_0' };
        return { p: 'vb2_0_vh', rem: v, forbid: st.uTag === 29 ? 1 : 0 };
      }
      return { p: 'vb2_eq', uTag: st.uTag };
    }
    if (st.p === 'vb2_0') return v === 0 ? 'ok' : undefined;
    if (st.p === 'vb2_0_vh') return v === 0 ? { p: 'vh', rem: st.rem, forbid: st.forbid } : undefined;
    if (st.p === 'vb2_eq') {
      if (v === 0) return undefined;
      const vTag = vbToTag(v);
      if (st.uTag <= 20 && vTag <= 20) return st.uTag === vTag ? undefined : 'ok';
      if (st.uTag <= 20) return { p: 'vh', rem: st.uTag, forbid: vTag === 29 ? 1 : 0 };
      if (vTag <= 20) return { p: 'vh', rem: vTag, forbid: st.uTag === 29 ? 1 : 0 };
      return (st.uTag === 29) !== (vTag === 29) ? 'ok' : undefined;
    }
    // st.p === 'vh'
    if (v > 1) return undefined;
    if (st.rem === 1) return v === st.forbid ? undefined : 'ok';
    return { p: 'vh', rem: st.rem - 1, forbid: st.forbid };
  },
  accept: st => st === 'ok',
}, shape);

const cageConstraints = cages.flatMap(cells =>
  cells.flatMap((u, i) =>
    cells.slice(i + 1).flatMap(v => {
      const uIn = innerSet.has(u);
      const vIn = innerSet.has(v);
      if (uIn && vIn) return [];
      if (uIn || vIn) {
        const innerCell = uIn ? u : v;
        const clueCell = uIn ? v : u;
        const k = clueIndexByCell.get(clueCell);
        return [new NFA(cageInnerClueSpec, 'cage inner-clue distinct', innerCell, clueCell, vhVar.cell(k))];
      }
      return [new NFA(
        cageFillominoPairSpec, 'cage fillomino distinct',
        u, v, va.at(u), vb.at(u), va.at(v), vb.at(v), ...vhCells,
      )];
    })
  )
);

return [
  shape,
  va.toVar('clue regions 1-15'),
  vb.toVar('clue regions 16-20 and unanchored'),
  vdVar,
  vhVar,
  ...innerDomains,
  ...clueDomains,
  ...fillominoBoardDomains,
  ...nonClueLayerPairs,
  ...innerLatin,
  ...fullRankConstraints,
  ...clueConnected,
  ...clueSizes,
  ...size2Degree,
  ...unanchoredOrder,
  ...unanchoredRoots,
  ...unanchoredDescent,
  ...unanchoredDistBound,
  ...unanchoredSizes,
  ...fillominoEdgeConstraints,
  ...printedDecades,
  ...cageConstraints,
];
