// Title: Inception
// Author: matyas
// Video: https://www.youtube.com/watch?v=4mfPEtnttPw
// Source: https://tinyurl.com/inceptionpuzzle

// Rules encoded (all five stages on one 9x9 grid, no omissions):
// 1. Hitori (overlay VA): using the 81 corner pencil marks, shade cells (VA=0)
//    so no row or column has duplicate unshaded marks, no two shaded cells are
//    orthogonally adjacent, and all unshaded cells (VA in {1,2}) form one
//    orthogonally connected region.
// 2. Akari (overlays VA, VL): Hitori-shaded cells act as Akari clue walls
//    (marks > 4 act as 0), showing the count of orthogonally adjacent light
//    bulbs (VA=2). Bulbs sit in unshaded cells, illuminate their row/column
//    until a wall or border, cannot illuminate each other, and must illuminate
//    every unshaded cell.
// 3. Placed numbers: every bulb cell whose corner mark is in 1..7 places that
//    mark as a fixed digit in the Sudoku grid and as a Nurikabe clue.
// 4. Nurikabe (overlays VR, VC, VD): partition the grid into one orthogonally
//    connected river (water, VR=VC=VD=0) with no 2x2 lakes and orthogonally
//    isolated islands, each containing exactly one placed clue (VD=1) and
//    having cell count equal to that clue.
// 5. Killer Sudoku (main grid): standard 9x9 Sudoku (digits 1..9); each
//    Nurikabe island is a Killer cage with no repeated digits whose digit sum
//    equals the sum of the corner pencil marks in that island, keeping all
//    placed numbers fixed.
// 6. Star Battle (overlay VS): place 2 stars (VS=1) per row, column, and 3x3
//    box, with no two stars orthogonally or diagonally adjacent, and no star
//    on a cell containing Sudoku digit 4 or 5.

const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);

// Corner pencil marks from the 9x9 grid (row-major, 1..9).
const CLUES = [
  [1, 8, 3, 9, 9, 6, 7, 2, 5],
  [9, 7, 2, 6, 4, 8, 1, 9, 2],
  [6, 1, 1, 7, 8, 3, 8, 5, 8],
  [2, 9, 8, 7, 1, 2, 5, 9, 3],
  [1, 3, 2, 4, 5, 3, 8, 6, 1],
  [2, 3, 2, 8, 3, 9, 2, 1, 4],
  [2, 2, 9, 2, 8, 4, 3, 7, 6],
  [8, 6, 5, 2, 1, 1, 9, 3, 2],
  [3, 1, 4, 5, 6, 7, 7, 8, 1],
];

const clueOf = (cell) => {
  const { row, col } = parseCellId(cell);
  return CLUES[row - 1][col - 1];
};

// Six full-grid overlays (7 * 81 = 567 search cells):
// VA: 0 = Hitori-shaded (Akari wall), 1 = unshaded no bulb, 2 = bulb.
// VL: 0 = wall or not horizontally lit, 1 = horizontally lit unshaded cell.
// VR, VC: 0 = Nurikabe water, 1..9 = row/col of the island's unique clue cell.
// VD: 0 = water, 1 = island clue cell, 2..7 = 1 + BFS distance from clue cell.
// VS: 0 = no star, 1 = star.
const va = graph.makeOverlay('VA');
const vl = graph.makeOverlay('VL');
const vr = graph.makeOverlay('VR');
const vc = graph.makeOverlay('VC');
const vd = graph.makeOverlay('VD');
const vs = graph.makeOverlay('VS');

const allCells = graph.cells();
const horizOrigins = allCells.filter(c => parseCellId(c).col <= 8);
const vertOrigins = allCells.filter(c => parseCellId(c).row <= 8);
const block2x2Origins = allCells.filter(c => {
  const { row, col } = parseCellId(c);
  return row <= 8 && col <= 8;
});

// Domains: restrict Sudoku cells to 1..9 and each overlay to its code set.
const domains = [
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  va.makeReplicate(new Given(va.at('R1C1'), 0, 1, 2)),
  vl.makeReplicate(new Given(vl.at('R1C1'), 0, 1)),
  vd.makeReplicate(new Given(vd.at('R1C1'), 0, 1, 2, 3, 4, 5, 6, 7)),
  vs.makeReplicate(new Given(vs.at('R1C1'), 0, 1)),
];

// --- Stage 1: Hitori ---
// Pairwise: two equal-mark cells in a row/col cannot both be unshaded (VA != 0).
const hitoriNoDupKey = Pair.fnToKey((a, b) => a === 0 || b === 0, shape);
const hitoriNoDup = [...graph.rows(), ...graph.columns()].flatMap(line =>
  line.flatMap((c1, i) =>
    line.slice(i + 1)
      .filter(c2 => clueOf(c1) === clueOf(c2))
      .map(c2 => new Pair(hitoriNoDupKey, 'hitori no dup', va.at(c1), va.at(c2)))
  )
);

// Orthogonally adjacent cells cannot both be Hitori-shaded (VA == 0).
const hitoriNoAdjKey = Pair.fnToKey((a, b) => a !== 0 || b !== 0, shape);
const hitoriNoAdj = [
  va.makeReplicate(
    new Pair(hitoriNoAdjKey, 'hitori no adj', va.at('R1C1'), va.at('R1C2')),
    va.at(horizOrigins),
  ),
  va.makeReplicate(
    new Pair(hitoriNoAdjKey, 'hitori no adj', va.at('R1C1'), va.at('R2C1')),
    va.at(vertOrigins),
  ),
];

const hitoriConnected = new ConnectedValues('VA', [1, 2]);

// --- Stage 2: Akari ---
// Shaded-wall bulb count NFA over [VA(cell), ...VA(orthogonal neighbours)].
// phase 'start': reads cell; VA!=0 enters sink 'skip', VA=0 enters 'count'.
// phase 'count': counts adjacent bulbs (VA=2), rejecting above target.
const akariCountSpecs = Array.from({ length: 5 }, (_, target) =>
  NFA.encodeSpec({
    startState: { phase: 'start', seen: 0 },
    transition: ({ phase, seen }, value) => {
      if (phase === 'start') {
        if (value === 0) return { phase: 'count', seen: 0 };
        if (value === 1 || value === 2) return { phase: 'skip', seen: 0 };
        return undefined;
      }
      if (phase === 'skip') return { phase: 'skip', seen: 0 };
      if (value === 2) {
        return seen + 1 <= target ? { phase: 'count', seen: seen + 1 } : undefined;
      }
      return (value === 0 || value === 1) ? { phase: 'count', seen } : undefined;
    },
    accept: ({ phase, seen }) =>
      phase === 'skip' || (phase === 'count' && seen === target),
  }, shape)
);

const akariClues = allCells.map(cell => {
  const m = clueOf(cell);
  const target = m > 4 ? 0 : m;
  return new NFA(
    akariCountSpecs[target],
    `akari count ${target}`,
    va.at(cell),
    ...va.at(graph.neighbours(cell)),
  );
});

// Row illumination NFA over interleaved [VA, VL] along a row.
// seg tracks the current wall-bounded segment: 'wall' (at border/wall),
// 'noBulb' (no bulb in segment, VL=0), 'needBulb' (bulb promised later, VL=1),
// 'hasBulb' (one bulb already seen, VL=1; a second bulb is rejected).
const akariRowSpec = NFA.encodeSpec({
  startState: { phase: 'readA', seg: 'wall' },
  transition: ({ phase, seg }, value) => {
    if (phase === 'readA') {
      if (value === 0) {
        return seg === 'needBulb' ? undefined : { phase: 'expectL0', seg: 'wall' };
      }
      if (value === 1) {
        if (seg === 'wall') {
          return [
            { phase: 'expectL0', seg: 'noBulb' },
            { phase: 'expectL1', seg: 'needBulb' },
          ];
        }
        if (seg === 'noBulb') return { phase: 'expectL0', seg: 'noBulb' };
        return { phase: 'expectL1', seg };
      }
      if (value === 2) {
        return (seg === 'wall' || seg === 'needBulb')
          ? { phase: 'expectL1', seg: 'hasBulb' }
          : undefined;
      }
      return undefined;
    }
    if (phase === 'expectL0') return value === 0 ? { phase: 'readA', seg } : undefined;
    if (phase === 'expectL1') return value === 1 ? { phase: 'readA', seg } : undefined;
    return undefined;
  },
  accept: ({ phase, seg }) => phase === 'readA' && seg !== 'needBulb',
}, shape);

// Column illumination NFA over interleaved [VA, VL] down a column.
// Same segment states as akariRowSpec, except a 'noBulb' column segment forces
// VL=1 on every unshaded cell (must be horizontally lit) while a segment with
// a bulb accepts VL in {0,1} on non-bulb cells.
const akariColSpec = NFA.encodeSpec({
  startState: { phase: 'readA', seg: 'wall' },
  transition: ({ phase, seg }, value) => {
    if (phase === 'readA') {
      if (value === 0) {
        return seg === 'needBulb' ? undefined : { phase: 'expectL0', seg: 'wall' };
      }
      if (value === 1) {
        if (seg === 'wall') {
          return [
            { phase: 'expectL1', seg: 'noBulb' },
            { phase: 'expectLAny', seg: 'needBulb' },
          ];
        }
        if (seg === 'noBulb') return { phase: 'expectL1', seg: 'noBulb' };
        return { phase: 'expectLAny', seg };
      }
      if (value === 2) {
        return (seg === 'wall' || seg === 'needBulb')
          ? { phase: 'expectL1', seg: 'hasBulb' }
          : undefined;
      }
      return undefined;
    }
    if (phase === 'expectL0') return value === 0 ? { phase: 'readA', seg } : undefined;
    if (phase === 'expectL1') return value === 1 ? { phase: 'readA', seg } : undefined;
    if (phase === 'expectLAny') {
      return (value === 0 || value === 1) ? { phase: 'readA', seg } : undefined;
    }
    return undefined;
  },
  accept: ({ phase, seg }) => phase === 'readA' && seg !== 'needBulb',
}, shape);

const akariIllum = [
  ...graph.rows().map(row =>
    new NFA(akariRowSpec, 'akari row lit', ...row.flatMap(c => [va.at(c), vl.at(c)]))
  ),
  ...graph.columns().map(col =>
    new NFA(akariColSpec, 'akari col lit', ...col.flatMap(c => [va.at(c), vl.at(c)]))
  ),
];

// --- Stage 3: Placed numbers (bulb with corner mark 1..7 fixes Sudoku digit) ---
const placedDigitKeys = Array.from({ length: 8 }, (_, d) =>
  d === 0 ? null : Pair.fnToKey((a, digit) => a !== 2 || digit === d, shape)
);
const placedDigits = allCells
  .filter(cell => clueOf(cell) <= 7)
  .map(cell => new Pair(placedDigitKeys[clueOf(cell)], 'placed clue', va.at(cell), cell));

// --- Stage 4: Nurikabe ---
// Per-cell NFA over [VA(c), VR(c), VC(c), VD(c)]:
// - Placed clue (VA=2 and mark<=7) is its own island root: VR=r, VC=col, VD=1.
// - Non-clue cell is either water (VR=VC=VD=0) or a non-root island cell whose
//   root (r0,c0) has corner mark m0<=7 and dist(c,(r0,c0))+1 <= VD <= m0.
const nurikabeCellLinks = allCells.map(cell => {
  const { row: r, col } = parseCellId(cell);
  const m = CLUES[r - 1][col - 1];
  const spec = NFA.encodeSpec({
    startState: { phase: 'a', isClue: 0, r0: 0, minD: 0, maxD: 0 },
    transition: ({ phase, isClue, r0, minD, maxD }, value) => {
      if (phase === 'a') {
        if (value > 2) return undefined;
        const clueFlag = (value === 2 && m <= 7) ? 1 : 0;
        return { phase: 'r', isClue: clueFlag, r0: 0, minD: 0, maxD: 0 };
      }
      if (phase === 'r') {
        if (isClue === 1) {
          return value === r
            ? { phase: 'c', isClue: 1, r0: r, minD: 0, maxD: 0 }
            : undefined;
        }
        if (value === 0) return { phase: 'wC', isClue: 0, r0: 0, minD: 0, maxD: 0 };
        return { phase: 'c', isClue: 0, r0: value, minD: 0, maxD: 0 };
      }
      if (phase === 'wC') {
        return value === 0 ? { phase: 'wD', isClue: 0, r0: 0, minD: 0, maxD: 0 } : undefined;
      }
      if (phase === 'wD') {
        return value === 0 ? { phase: 'done', isClue: 0, r0: 0, minD: 0, maxD: 0 } : undefined;
      }
      if (phase === 'c') {
        if (isClue === 1) {
          return value === col
            ? { phase: 'dRoot', isClue: 1, r0: 0, minD: 0, maxD: 0 }
            : undefined;
        }
        if (value === 0 || (r0 === r && value === col)) return undefined;
        const m0 = CLUES[r0 - 1][value - 1];
        if (m0 > 7) return undefined;
        const dist = Math.abs(r - r0) + Math.abs(col - value);
        if (dist > m0 - 1) return undefined;
        return { phase: 'dNonRoot', isClue: 0, r0: 0, minD: dist + 1, maxD: m0 };
      }
      if (phase === 'dRoot') {
        return value === 1 ? { phase: 'done', isClue: 0, r0: 0, minD: 0, maxD: 0 } : undefined;
      }
      if (phase === 'dNonRoot') {
        return (value >= minD && value <= maxD)
          ? { phase: 'done', isClue: 0, r0: 0, minD: 0, maxD: 0 }
          : undefined;
      }
      return undefined;
    },
    accept: ({ phase }) => phase === 'done',
  }, shape);
  return new NFA(spec, 'nurikabe cell', va.at(cell), vr.at(cell), vc.at(cell), vd.at(cell));
});

// Island isolation (adjacent island cells share VR and VC) and BFS edge bound
// (adjacent island cells differ in VD by at most 1).
const sameOrWaterKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a === b, shape);
const depthEdgeKey = Pair.fnToKey(
  (a, b) => a === 0 || b === 0 || Math.abs(a - b) <= 1,
  shape,
);
const nurikabeEdges = [
  vr.makeReplicate(
    new Pair(sameOrWaterKey, 'same root row', vr.at('R1C1'), vr.at('R1C2')),
    vr.at(horizOrigins),
  ),
  vr.makeReplicate(
    new Pair(sameOrWaterKey, 'same root row', vr.at('R1C1'), vr.at('R2C1')),
    vr.at(vertOrigins),
  ),
  vc.makeReplicate(
    new Pair(sameOrWaterKey, 'same root col', vc.at('R1C1'), vc.at('R1C2')),
    vc.at(horizOrigins),
  ),
  vc.makeReplicate(
    new Pair(sameOrWaterKey, 'same root col', vc.at('R1C1'), vc.at('R2C1')),
    vc.at(vertOrigins),
  ),
  vd.makeReplicate(
    new Pair(depthEdgeKey, 'bfs depth edge', vd.at('R1C1'), vd.at('R1C2')),
    vd.at(horizOrigins),
  ),
  vd.makeReplicate(
    new Pair(depthEdgeKey, 'bfs depth edge', vd.at('R1C1'), vd.at('R2C1')),
    vd.at(vertOrigins),
  ),
];

// BFS descent NFA over [VD(cell), ...VD(orthogonal neighbours)]:
// every non-root island cell (VD >= 2) has an orthogonal neighbour at VD - 1.
// Combined with island isolation and bfs depth edge, this guarantees every
// island contains exactly its unique clue cell and uniquely fixes VD as 1+dist.
const bfsDescentSpec = NFA.encodeSpec({
  startState: { phase: 'start', target: 0 },
  transition: ({ phase, target }, value) => {
    if (phase === 'start') {
      if (value <= 1) return { phase: 'ok', target: 0 };
      if (value <= 7) return { phase: 'seek', target: value - 1 };
      return undefined;
    }
    if (phase === 'ok') return { phase: 'ok', target: 0 };
    return value === target ? { phase: 'ok', target: 0 } : { phase: 'seek', target };
  },
  accept: ({ phase }) => phase === 'ok',
}, shape);

const interiorCells = allCells.filter(c => {
  const { row, col } = parseCellId(c);
  return row >= 2 && row <= 8 && col >= 2 && col <= 8;
});
const topEdgeCells = allCells.filter(c => {
  const { row, col } = parseCellId(c);
  return row === 1 && col >= 2 && col <= 8;
});
const bottomEdgeCells = allCells.filter(c => {
  const { row, col } = parseCellId(c);
  return row === 9 && col >= 2 && col <= 8;
});
const leftEdgeCells = allCells.filter(c => {
  const { row, col } = parseCellId(c);
  return col === 1 && row >= 2 && row <= 8;
});
const rightEdgeCells = allCells.filter(c => {
  const { row, col } = parseCellId(c);
  return col === 9 && row >= 2 && row <= 8;
});
const cornerCells = ['R1C1', 'R1C9', 'R9C1', 'R9C9'];

const descentAt = (cell) =>
  new NFA(bfsDescentSpec, 'bfs descent', vd.at(cell), ...vd.at(graph.neighbours(cell)));

const replicateDescent = (origin, targets) => new Replicate(
  [descentAt(origin)],
  Replicate.encodeTargetCells(vd.at(targets), vd.at(origin), vd),
  vd.at(origin),
);

const nurikabeDescent = [
  replicateDescent('R2C2', interiorCells),
  replicateDescent('R1C2', topEdgeCells),
  replicateDescent('R9C2', bottomEdgeCells),
  replicateDescent('R2C1', leftEdgeCells),
  replicateDescent('R2C9', rightEdgeCells),
  ...cornerCells.map(descentAt),
];

// No 2x2 water lakes: at least one cell in every 2x2 block has VD != 0.
const noLakeSpec = NFA.encodeSpec({
  startState: { phase: 'allZero' },
  transition: ({ phase }, value) =>
    (phase === 'hasLand' || value !== 0) ? { phase: 'hasLand' } : { phase: 'allZero' },
  accept: ({ phase }) => phase === 'hasLand',
}, shape);

const nurikabeNoLakes = vd.makeReplicate(
  new NFA(noLakeSpec, 'no 2x2 water', vd.at('R1C1'), vd.at('R1C2'), vd.at('R2C1'), vd.at('R2C2')),
  vd.at(block2x2Origins),
);

const nurikabeWaterConnected = new ConnectedValues('VD', 0);

// Reachable non-root cells for a candidate clue cell u with mark K in 2..7.
// Cells beyond Manhattan distance K-1 cannot belong to u's island.
const reachableFrom = (u) => {
  const { row: r0, col: c0 } = parseCellId(u);
  const k = CLUES[r0 - 1][c0 - 1];
  return allCells.filter(v => {
    if (v === u) return false;
    const { row, col } = parseCellId(v);
    return Math.abs(row - r0) + Math.abs(col - c0) <= k - 1;
  });
};

const multiCellClueCandidates = allCells.filter(c => {
  const k = clueOf(c);
  return k >= 2 && k <= 7;
});

// Island size NFA for each candidate clue cell u with mark K in 2..7
// (K=1 needs none: nurikabeCellLinks already forbids non-root cells pointing to K=1).
// Reads [VD(u), ...interleaved(VR(v), VC(v)) for v in reach(u)].
// If VD(u)=1, exactly K-1 reachable cells must have (VR,VC)=(r0,c0); else sink 'skip'.
const nurikabeSizes = multiCellClueCandidates.map(u => {
  const { row: r0, col: c0 } = parseCellId(u);
  const need = CLUES[r0 - 1][c0 - 1] - 1;
  const spec = NFA.encodeSpec({
    startState: { phase: 'start', count: 0 },
    transition: ({ phase, count }, value) => {
      if (phase === 'start') {
        return value === 1 ? { phase: 'readR', count: 0 } : { phase: 'skip', count: 0 };
      }
      if (phase === 'skip') return { phase: 'skip', count: 0 };
      if (phase === 'readR') {
        return value === r0 ? { phase: 'matchR', count } : { phase: 'skipC', count };
      }
      if (phase === 'skipC') return { phase: 'readR', count };
      if (phase === 'matchR') {
        if (value === c0) {
          return count + 1 <= need ? { phase: 'readR', count: count + 1 } : undefined;
        }
        return { phase: 'readR', count };
      }
      return undefined;
    },
    accept: ({ phase, count }) =>
      phase === 'skip' || (phase === 'readR' && count === need),
  }, shape);
  return new NFA(
    spec,
    'island size',
    vd.at(u),
    ...reachableFrom(u).flatMap(v => [vr.at(v), vc.at(v)]),
  );
});

// --- Stage 5: Killer Sudoku (cages = Nurikabe islands) ---
// In-cage distinctness for candidate clues with K in 3..7 (K=1 is a single cell;
// K=2 is two orthogonally adjacent cells, already distinct by Sudoku row/col).
// For each digit d in 1..9: at most (d===K ? 0 : 1) cell in reach(u) may hold
// (VR,VC)=(r0,c0) and grid digit d (since u itself already holds K).
const killerDistinct = multiCellClueCandidates
  .filter(u => clueOf(u) >= 3)
  .flatMap(u => {
    const { row: r0, col: c0 } = parseCellId(u);
    const k = CLUES[r0 - 1][c0 - 1];
    const scanCells = reachableFrom(u).flatMap(v => [vr.at(v), vc.at(v), v]);
    return Array.from({ length: 9 }, (_, idx) => {
      const d = idx + 1;
      const maxSeen = d === k ? 0 : 1;
      const spec = NFA.encodeSpec({
        startState: { phase: 'start', seen: 0 },
        transition: ({ phase, seen }, value) => {
          if (phase === 'start') {
            return value === 1 ? { phase: 'readR', seen: 0 } : { phase: 'skip', seen: 0 };
          }
          if (phase === 'skip') return { phase: 'skip', seen: 0 };
          if (phase === 'readR') {
            return value === r0 ? { phase: 'matchR', seen } : { phase: 'skip2', seen };
          }
          if (phase === 'skip2') return { phase: 'skip1', seen };
          if (phase === 'matchR') {
            return value === c0 ? { phase: 'readG', seen } : { phase: 'skip1', seen };
          }
          if (phase === 'skip1') return { phase: 'readR', seen };
          if (phase === 'readG') {
            if (value === d) {
              return seen + 1 <= maxSeen ? { phase: 'readR', seen: seen + 1 } : undefined;
            }
            return { phase: 'readR', seen };
          }
          return undefined;
        },
        accept: ({ phase }) => phase === 'skip' || phase === 'readR',
      }, shape);
      return new NFA(spec, 'cage distinct', vd.at(u), ...scanCells);
    });
  });

// In-cage digit sum == corner-mark sum.
// At clue u, grid(u) == clue(u), so sum_{v in island \ {u}} (grid(v) - clue(v)) == 0.
// For K=2, there is 1 neighbour v, so VR(v)=r0 & VC(v)=c0 => grid(v)=clue(v).
const killerSumSize2 = multiCellClueCandidates
  .filter(u => clueOf(u) === 2)
  .flatMap(u => {
    const { row: r0, col: c0 } = parseCellId(u);
    return reachableFrom(u).map(v => {
      const target = clueOf(v);
      const spec = NFA.encodeSpec({
        startState: { phase: 'r' },
        transition: ({ phase }, value) => {
          if (phase === 'r') return value === r0 ? { phase: 'c' } : { phase: 'skip2' };
          if (phase === 'skip2') return { phase: 'skip1' };
          if (phase === 'c') return value === c0 ? { phase: 'g' } : { phase: 'skip1' };
          if (phase === 'skip1') return { phase: 'done' };
          if (phase === 'g') return value === target ? { phase: 'done' } : undefined;
          return undefined;
        },
        accept: ({ phase }) => phase === 'done',
      }, shape);
      return new NFA(spec, 'cage sum k2', vr.at(v), vc.at(v), v);
    });
  });

// For K in 3..7, |diff| <= 8*(K-1) because each of the K-1 non-root cells adds
// grid(v)-clue(v) in [-8, +8]. Checking diff == 0 modulo two coprime moduli
// M1, M2 with M1*M2 > 8*(K-1) is exact. Cells in reach(u) are grouped into M
// segments by clue(v) % M so SEGMENT_BREAK advances cMod = 0..M-1.
const MOD_PAIRS = {
  3: [4, 5],
  4: [5, 6],
  5: [5, 7],
  6: [6, 7],
  7: [7, 8],
};

const killerSumLarge = multiCellClueCandidates
  .filter(u => clueOf(u) >= 3)
  .flatMap(u => {
    const { row: r0, col: c0 } = parseCellId(u);
    const k = CLUES[r0 - 1][c0 - 1];
    const reach = reachableFrom(u);
    return MOD_PAIRS[k].map(mod => {
      const buckets = Array.from({ length: mod }, () => []);
      for (const v of reach) {
        buckets[clueOf(v) % mod].push(vr.at(v), vc.at(v), v);
      }
      const spec = NFA.encodeSpec({
        startState: { phase: 'start', cMod: 0, sumMod: 0 },
        transition: ({ phase, cMod, sumMod }, value) => {
          if (value === SEGMENT_BREAK) {
            if (phase === 'skip') return { phase: 'skip', cMod: 0, sumMod: 0 };
            if (phase === 'afterClue') return { phase: 'readR', cMod: 0, sumMod: 0 };
            if (phase === 'readR' && cMod + 1 < mod) {
              return { phase: 'readR', cMod: cMod + 1, sumMod };
            }
            return undefined;
          }
          if (phase === 'start') {
            return value === 1
              ? { phase: 'afterClue', cMod: 0, sumMod: 0 }
              : { phase: 'skip', cMod: 0, sumMod: 0 };
          }
          if (phase === 'skip') return { phase: 'skip', cMod: 0, sumMod: 0 };
          if (phase === 'readR') {
            return value === r0
              ? { phase: 'matchR', cMod, sumMod }
              : { phase: 'skip2', cMod, sumMod };
          }
          if (phase === 'skip2') return { phase: 'skip1', cMod, sumMod };
          if (phase === 'matchR') {
            return value === c0
              ? { phase: 'readG', cMod, sumMod }
              : { phase: 'skip1', cMod, sumMod };
          }
          if (phase === 'skip1') return { phase: 'readR', cMod, sumMod };
          if (phase === 'readG') {
            if (value === 0) return undefined;
            const nextSum = (sumMod + value - cMod + 2 * mod) % mod;
            return { phase: 'readR', cMod, sumMod: nextSum };
          }
          return undefined;
        },
        accept: ({ phase, cMod, sumMod }) =>
          phase === 'skip' || (phase === 'readR' && cMod === mod - 1 && sumMod === 0),
      }, shape, { multiSegment: true });
      return new NFA(spec, `cage sum mod ${mod}`, [vd.at(u)], ...buckets);
    });
  });

// --- Stage 6: Star Battle ---
const starBattleCounts = graph.rowsColumnsBoxes().map(cells =>
  new Sum(2, ...vs.at(cells))
);

// No two stars king-adjacent <=> every 2x2 block contains at most one star (VS=1).
const atMostOneStarSpec = NFA.encodeSpec({
  startState: { phase: 'zero' },
  transition: ({ phase }, value) => {
    if (value === 0) return { phase };
    if (value === 1) return phase === 'zero' ? { phase: 'one' } : undefined;
    return undefined;
  },
  accept: () => true,
}, shape);

const starBattleNoTouch = vs.makeReplicate(
  new NFA(atMostOneStarSpec, 'star no touch', vs.at('R1C1'), vs.at('R1C2'), vs.at('R2C1'), vs.at('R2C2')),
  vs.at(block2x2Origins),
);

const noStarOn45Key = Pair.fnToKey((digit, star) => star === 0 || (digit !== 4 && digit !== 5), shape);
const starBattleNo45 = allCells.map(cell =>
  new Pair(noStarOn45Key, 'no star on 4 or 5', cell, vs.at(cell))
);

return [
  shape,
  va.toVar('hitori and akari'),
  vl.toVar('akari row lit'),
  vr.toVar('nurikabe root row'),
  vc.toVar('nurikabe root col'),
  vd.toVar('nurikabe bfs depth'),
  vs.toVar('star battle'),
  ...domains,
  ...hitoriNoDup,
  ...hitoriNoAdj,
  hitoriConnected,
  ...akariClues,
  ...akariIllum,
  ...placedDigits,
  ...nurikabeCellLinks,
  ...nurikabeEdges,
  ...nurikabeDescent,
  nurikabeNoLakes,
  nurikabeWaterConnected,
  ...nurikabeSizes,
  ...killerDistinct,
  ...killerSumSize2,
  ...killerSumLarge,
  ...starBattleCounts,
  starBattleNoTouch,
  ...starBattleNo45,
];
