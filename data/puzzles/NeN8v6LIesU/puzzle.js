// Title: Balance Loop Sudoku
// Author: Gliperal
// Video: https://www.youtube.com/watch?v=NeN8v6LIesU
// Source: https://app.crackingthecryptic.com/sudoku/LdgRt8ddjQ

// Standard 9x9 sudoku with a single closed orthogonal loop through cell centres
// (visiting no cell more than once; orthogonal self-touching without sharing an
// edge is allowed). The loop must pass through all 16 white dots (10 at cell
// centres, 6 on cell edges). At every dot, the two loop segments extending from
// both sides up to and including the first turn cell have equal digit sums. All
// possible dots (both cell-centre and cell-edge) are given, so every other cell
// centre and edge used by the loop must have unequal extending segment sums.

// Expanded 17x17 loop layer (VL): odd-odd nodes are cells, odd-even and even-odd
// nodes are orthogonal edges, even-even nodes are fixed OFF corners.
const OFF = 1, ON = 2;

// Per-cell loop shape overlay (VS): off, straight, or one of the four turns.
const HORIZ = 2, VERT = 3, UL = 4, UR = 5, DL = 6, DR = 7;
const usesUp = s => s === VERT || s === UL || s === UR;
const usesDown = s => s === VERT || s === DL || s === DR;
const usesLeft = s => s === HORIZ || s === UL || s === DL;
const usesRight = s => s === HORIZ || s === UR || s === DR;
const isTurn = s => s >= UL;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();
const gridCells = graph.cells();

const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const hEdgeNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col);
};
const vEdgeNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row, 2 * col - 1);
};

const shape = graph.makeOverlay('VS');

// 10 cell-centre white circle overlays from the puzzle grid.
const cellDotSet = new Set([
  'R1C1', 'R2C5', 'R3C9', 'R4C2', 'R5C5',
  'R6C1', 'R6C3', 'R8C2', 'R9C1', 'R9C8',
]);
// 3 horizontal-edge white circle overlays (keyed by left cell of each pair).
const hEdgeDotSet = new Set(['R1C5', 'R5C8', 'R8C4']);
// 3 vertical-edge white circle overlays (keyed by top cell of each pair).
const vEdgeDotSet = new Set(['R1C2', 'R1C3', 'R8C7']);

// Even-even corner nodes on the 17x17 layer are never part of the loop.
const evenCoords = [2, 4, 6, 8, 10, 12, 14, 16];
const cornerCells = evenCoords.flatMap(r => evenCoords.map(c => node(r, c)));
const corners = new Replicate(
  [new Given(cornerCells[0], OFF)],
  Replicate.encodeTargetCells(cornerCells, cornerCells[0], layer),
  cornerCells[0],
);

// Tie each cell's VS shape code to its VL cell node and present incident VL
// edge nodes (in U, D, L, R order). This simultaneously enforces border shape
// domains, degree-2/0 on VL, and edge agreement between adjacent cells.
const memo = (fn) => {
  const cache = new Map();
  return (key) => (cache.has(key) ? cache : cache.set(key, fn(key))).get(key);
};
const tieSpecForMask = memo((mask) => {
  const hasU = Boolean(mask & 8);
  const hasD = Boolean(mask & 4);
  const hasL = Boolean(mask & 2);
  const hasR = Boolean(mask & 1);
  const dirPreds = [
    ...(hasU ? [usesUp] : []),
    ...(hasD ? [usesDown] : []),
    ...(hasL ? [usesLeft] : []),
    ...(hasR ? [usesRight] : []),
  ];
  return NFA.encodeSpec({
    startState: { phase: 'shape' },
    transition: (state, value) => {
      if (state.phase === 'shape') {
        if (value < OFF || value > DR) return undefined;
        if ((!hasU && usesUp(value)) || (!hasD && usesDown(value)) ||
            (!hasL && usesLeft(value)) || (!hasR && usesRight(value))) {
          return undefined;
        }
        return { phase: 'cell', s: value };
      }
      if (state.phase === 'cell') {
        const expected = state.s === OFF ? OFF : ON;
        return value === expected ? { phase: 'edge', s: state.s, idx: 0 } : undefined;
      }
      if (state.phase === 'edge') {
        if (state.idx >= dirPreds.length) return undefined;
        const expected = dirPreds[state.idx](state.s) ? ON : OFF;
        return value === expected ? { phase: 'edge', s: state.s, idx: state.idx + 1 } : undefined;
      }
      return undefined;
    },
    accept: (state) => state.phase === 'edge' && state.idx === dirPreds.length,
  }, geometry);
});

const shapeTies = gridCells.map(cell => {
  const up = graph.step(cell, -1, 0);
  const down = graph.step(cell, 1, 0);
  const left = graph.step(cell, 0, -1);
  const right = graph.step(cell, 0, 1);
  const mask = (up ? 8 : 0) | (down ? 4 : 0) | (left ? 2 : 0) | (right ? 1 : 0);
  const edges = [
    ...(up ? [vEdgeNode(up)] : []),
    ...(down ? [vEdgeNode(cell)] : []),
    ...(left ? [hEdgeNode(left)] : []),
    ...(right ? [hEdgeNode(cell)] : []),
  ];
  return new NFA(tieSpecForMask(mask), `tie-${mask}`, shape.at(cell), cellNode(cell), ...edges);
});

// Interleave [shape, digit] along a ray starting at `start` (inclusive) in step (dr, dc).
const rayFrom = (start, dr, dc) => {
  const out = [];
  let cur = start;
  while (cur) {
    out.push(shape.at(cur), cur);
    cur = graph.step(cur, dr, dc);
  }
  return out;
};
const rayAfter = (cell, dr, dc) => rayFrom(graph.step(cell, dr, dc), dr, dc);

// Edge balance NFA: reads [edgeNode], BREAK, ray1 (interleaved shape, digit from
// endpoint A outward), BREAK, ray2 (from endpoint B outward). When edgeNode is
// OFF, dots reject and non-dots accept. When ON, ray1 sums digits up to and
// including its first turn cell, and ray2 subtracts digits up to and including
// its first turn cell. Because both rays are disjoint subsets of one sudoku
// row or column (total sum 45), equal sums cannot exceed 22.
const makeEdgeBalanceSpec = (straight, isDot) => NFA.encodeSpec({
  startState: { phase: 'edge' },
  transition: (state, value) => {
    if (value === SEGMENT_BREAK) {
      if (state.phase === 'ok') return { phase: 'ok' };
      if (state.phase === 'afterEdge') return { phase: 'lShape', sum: 0 };
      if (state.phase === 'lDone') return { phase: 'rShape', diff: state.sum };
      return undefined;
    }
    if (state.phase === 'ok') return { phase: 'ok' };
    if (state.phase === 'edge') {
      if (value === ON) return { phase: 'afterEdge' };
      if (value === OFF) return isDot ? undefined : { phase: 'ok' };
      return undefined;
    }
    if (state.phase === 'lShape') {
      if (value === straight) return { phase: 'lDigCont', sum: state.sum };
      if (isTurn(value)) return { phase: 'lDigStop', sum: state.sum };
      return undefined;
    }
    if (state.phase === 'lDigCont' || state.phase === 'lDigStop') {
      const next = state.sum + value;
      if (next > 22) return isDot ? undefined : { phase: 'ok' };
      return state.phase === 'lDigCont'
        ? { phase: 'lShape', sum: next }
        : { phase: 'lDone', sum: next };
    }
    if (state.phase === 'lDone') return state;
    if (state.phase === 'rShape') {
      if (value === straight) return { phase: 'rDigCont', diff: state.diff };
      if (isTurn(value)) return { phase: 'rDigStop', diff: state.diff };
      return undefined;
    }
    if (state.phase === 'rDigCont') {
      const next = state.diff - value;
      if (next <= 0) return isDot ? undefined : { phase: 'ok' };
      return { phase: 'rShape', diff: next };
    }
    if (state.phase === 'rDigStop') {
      const next = state.diff - value;
      if (isDot) return next === 0 ? { phase: 'ok' } : undefined;
      return next !== 0 ? { phase: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'ok',
}, geometry, { multiSegment: true });

// Cell-centre balance NFA: reads [shape(C)], BREAK, rayU, BREAK, rayD, BREAK,
// rayL, BREAK, rayR (rays may be empty on grid borders). The two active rays
// come from shape(C) (ray indices 0=U, 1=D, 2=L, 3=R); the first active ray
// accumulates the sum up to and including its first turn cell after C (excluding
// C itself, which cancels on both sides and cannot be its own turn since border
// cells R1C2/R1C3 turn without cell dots), and the second active ray subtracts
// up to and including its first turn. Straight shapes (VERT/HORIZ) lie in one
// row or column excluding C (equal sums <= 22); turn shapes span two lines (each
// ray excludes C, so sum <= 44).
const makeCellBalanceSpec = (isDot) => NFA.encodeSpec({
  startState: { phase: 'init' },
  transition: (state, value) => {
    if (value === SEGMENT_BREAK) {
      if (state.phase === 'ok') return { phase: 'ok' };
      if (state.phase === 'afterShape') {
        return state.first === 0
          ? { phase: 'addShape', ray: 0, second: state.second, sum: 0 }
          : { phase: 'pre', ray: 0, first: state.first, second: state.second };
      }
      if (state.phase === 'pre') {
        const nextRay = state.ray + 1;
        if (nextRay === state.first) {
          return { phase: 'addShape', ray: nextRay, second: state.second, sum: 0 };
        }
        if (nextRay < state.first) {
          return { phase: 'pre', ray: nextRay, first: state.first, second: state.second };
        }
        return undefined;
      }
      if (state.phase === 'addDone' || state.phase === 'mid') {
        const nextRay = state.ray + 1;
        if (nextRay === state.second) {
          return { phase: 'subShape', ray: nextRay, diff: state.sum };
        }
        if (nextRay < state.second) {
          return { phase: 'mid', ray: nextRay, second: state.second, sum: state.sum };
        }
        return undefined;
      }
      return undefined;
    }
    if (state.phase === 'ok') return { phase: 'ok' };
    if (state.phase === 'init') {
      if (value === OFF) return isDot ? undefined : { phase: 'ok' };
      if (value === VERT) return { phase: 'afterShape', first: 0, second: 1 };
      if (value === UL) return { phase: 'afterShape', first: 0, second: 2 };
      if (value === UR) return { phase: 'afterShape', first: 0, second: 3 };
      if (value === DL) return { phase: 'afterShape', first: 1, second: 2 };
      if (value === DR) return { phase: 'afterShape', first: 1, second: 3 };
      if (value === HORIZ) return { phase: 'afterShape', first: 2, second: 3 };
      return undefined;
    }
    if (state.phase === 'pre' || state.phase === 'mid' || state.phase === 'addDone') {
      return state;
    }
    if (state.phase === 'addShape') {
      const straight = state.ray < 2 ? VERT : HORIZ;
      if (value === straight) {
        return { phase: 'addDigCont', ray: state.ray, second: state.second, sum: state.sum };
      }
      if (isTurn(value)) {
        return { phase: 'addDigStop', ray: state.ray, second: state.second, sum: state.sum };
      }
      return undefined;
    }
    if (state.phase === 'addDigCont' || state.phase === 'addDigStop') {
      const next = state.sum + value;
      const isStraightCell = (state.ray === 0 && state.second === 1) ||
        (state.ray === 2 && state.second === 3);
      const maxSum = isStraightCell ? 22 : 44;
      if (next > maxSum) {
        return isStraightCell ? (isDot ? undefined : { phase: 'ok' }) : undefined;
      }
      return state.phase === 'addDigCont'
        ? { phase: 'addShape', ray: state.ray, second: state.second, sum: next }
        : { phase: 'addDone', ray: state.ray, second: state.second, sum: next };
    }
    if (state.phase === 'subShape') {
      const straight = state.ray < 2 ? VERT : HORIZ;
      if (value === straight) {
        return { phase: 'subDigCont', ray: state.ray, diff: state.diff };
      }
      if (isTurn(value)) {
        return { phase: 'subDigStop', ray: state.ray, diff: state.diff };
      }
      return undefined;
    }
    if (state.phase === 'subDigCont') {
      const next = state.diff - value;
      if (next <= 0) return isDot ? undefined : { phase: 'ok' };
      return { phase: 'subShape', ray: state.ray, diff: next };
    }
    if (state.phase === 'subDigStop') {
      const next = state.diff - value;
      if (isDot) return next === 0 ? { phase: 'ok' } : undefined;
      return next !== 0 ? { phase: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'ok',
}, geometry, { multiSegment: true });

const edgeDotH = makeEdgeBalanceSpec(HORIZ, true);
const edgeNoDotH = makeEdgeBalanceSpec(HORIZ, false);
const edgeDotV = makeEdgeBalanceSpec(VERT, true);
const edgeNoDotV = makeEdgeBalanceSpec(VERT, false);
const cellDotSpec = makeCellBalanceSpec(true);
const cellNoDotSpec = makeCellBalanceSpec(false);

const dotPins = [
  ...[...cellDotSet].map(cell => new Given(cellNode(cell), ON)),
  ...[...hEdgeDotSet].map(cell => new Given(hEdgeNode(cell), ON)),
  ...[...vEdgeDotSet].map(cell => new Given(vEdgeNode(cell), ON)),
];

const edgeBalanceConstraints = gridCells.flatMap(cell => {
  const right = graph.step(cell, 0, 1);
  const down = graph.step(cell, 1, 0);
  return [
    ...(right ? [new NFA(
      hEdgeDotSet.has(cell) ? edgeDotH : edgeNoDotH,
      hEdgeDotSet.has(cell) ? 'edge-dot-h' : 'edge-nodot-h',
      [hEdgeNode(cell)],
      rayFrom(cell, 0, -1),
      rayFrom(right, 0, 1),
    )] : []),
    ...(down ? [new NFA(
      vEdgeDotSet.has(cell) ? edgeDotV : edgeNoDotV,
      vEdgeDotSet.has(cell) ? 'edge-dot-v' : 'edge-nodot-v',
      [vEdgeNode(cell)],
      rayFrom(cell, -1, 0),
      rayFrom(down, 1, 0),
    )] : []),
  ];
});

const cellBalanceConstraints = gridCells.map(cell => new NFA(
  cellDotSet.has(cell) ? cellDotSpec : cellNoDotSpec,
  cellDotSet.has(cell) ? 'cell-dot' : 'cell-nodot',
  [shape.at(cell)],
  rayAfter(cell, -1, 0),
  rayAfter(cell, 1, 0),
  rayAfter(cell, 0, -1),
  rayAfter(cell, 0, 1),
));

return [
  new Shape('9x9'),
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  corners,
  shape.toVar('shape'),
  shape.makeReplicate(new Given(shape.at('R1C1'), OFF, HORIZ, VERT, UL, UR, DL, DR)),
  ...shapeTies,
  new ConnectedValues('VL', ON),
  ...dotPins,
  ...edgeBalanceConstraints,
  ...cellBalanceConstraints,
];
