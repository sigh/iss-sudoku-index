// Title: Cave Sudoku
// Author: Phistomefel
// Video: https://www.youtube.com/watch?v=YXl4G5JP9Rc
// Source: https://cracking-the-cryptic.web.app/sudoku/Hph4Qn9fB9

// Rules encoded (all stated rules):
// - Normal 9x9 Sudoku rules apply.
// - Shade some cells as walls (grey) so that all wall cells are orthogonally
//   connected to the grid edge and all remaining cells form one orthogonally
//   connected cave (2x2 blocks of either cave or wall are permitted).
// - Each yellow cell is in the cave and its digit equals the number of cave
//   cells visible orthogonally from it before hitting a wall or the grid edge,
//   counting itself.
// - In each orthogonally connected component of wall cells, no digits repeat.
//
// Encoding:
// - VS is an 11x11 framed shading layer (1=CAVE, 2=WALL) with the 40 outer ring
//   cells pinned to WALL so ConnectedValues on CAVE and WALL jointly enforce
//   one connected cave and every wall component reaching the border.
// - VR, VC, VD (9x9) assign each wall cell its component's reading-order-first
//   border cell (VR, VC) and BFS distance + 1 (VD in 1..9; exact since no-repeat
//   caps every wall component at 9 cells and max BFS distance at 8). Cave cells
//   are deterministically pinned to the non-border tuple (5, 5, 1) so auxiliary
//   layers add no extra solutions.

const shape = new Shape('9x9');
const grid = cellGraph('9x9');

const CAVE = 1;
const WALL = 2;
const CAVE_ROOT_ROW = 5;
const CAVE_ROOT_COL = 5;

const shadeVar = new Var('S', 'shade', '11x11');
const rootRow = grid.makeOverlay('VR');
const rootCol = grid.makeOverlay('VC');
const depth = grid.makeOverlay('VD');

const shadeCell = (cell) => {
  const { row, col } = parseCellId(cell);
  return shadeVar.cell(row + 1, col + 1);
};

const isBorder = (row, col) => row === 1 || row === 9 || col === 1 || col === 9;

// Givens from the grid cells.
const GIVENS = [
  ['R4C6', 3],
  ['R5C3', 6],
  ['R5C9', 1],
  ['R6C3', 5],
  ['R6C8', 3],
  ['R8C2', 2],
  ['R8C9', 3],
  ['R9C7', 4],
];

// Yellow cave-clue cells from the #F7D038 cell fills.
const YELLOW_CELLS = [
  'R1C2', 'R1C9',
  'R2C1', 'R2C4', 'R2C6', 'R2C8',
  'R3C3',
  'R4C1', 'R4C5', 'R4C6',
  'R5C7',
  'R6C3', 'R6C8',
  'R7C5', 'R7C9',
  'R8C2', 'R8C6', 'R8C8',
  'R9C7',
];
const yellowSet = new Set(YELLOW_CELLS);

const allCells = grid.cells();
const nonYellowCells = allCells.filter((c) => !yellowSet.has(c));

// Pin the 11x11 outer ring to WALL; restrict playable VS cells to {CAVE, WALL}
// with yellow cells pinned to CAVE and their identity layers pinned to (5, 5, 1).
const frameRingPins = Array.from({ length: 11 }, (_, r) => r + 1)
  .flatMap((row) => Array.from({ length: 11 }, (_, c) => c + 1)
    .filter((col) => row === 1 || row === 11 || col === 1 || col === 11)
    .map((col) => new Given(shadeVar.cell(row, col), WALL)));

// Yellow cells are pinned to CAVE with fixed cave identity (5, 5, 1).
// Non-yellow VS cells are restricted to {CAVE, WALL} by cellRootConstraints.
const yellowPins = YELLOW_CELLS.flatMap((c) => [
  new Given(shadeCell(c), CAVE),
  new Given(rootRow.at(c), CAVE_ROOT_ROW),
  new Given(rootCol.at(c), CAVE_ROOT_COL),
  new Given(depth.at(c), 1),
]);

// Sightline NFA over [clueCell], ...nonEmptyRays (each ray cell is VS in {CAVE, WALL}).
// State { target, count, blocked }: target is the origin digit (null before origin),
// count starts at 1 for the origin itself and stops on exceeding target, blocked
// becomes 1 on the first WALL in a ray and resets to 0 at each SEGMENT_BREAK.
const sightSpec = NFA.encodeSpec({
  startState: { target: null, count: 0, blocked: 0 },
  transition: (state, value) => {
    if (value === SEGMENT_BREAK) {
      if (state.target === null) return undefined;
      return { target: state.target, count: state.count, blocked: 0 };
    }
    if (state.target === null) {
      return { target: value, count: 1, blocked: 0 };
    }
    if (value !== CAVE && value !== WALL) return undefined;
    if (state.blocked) return state;
    if (value === WALL) {
      return { target: state.target, count: state.count, blocked: 1 };
    }
    if (state.count >= state.target) return undefined;
    return { target: state.target, count: state.count + 1, blocked: 0 };
  },
  accept: (state) => state.target !== null && state.count === state.target,
}, shape, { multiSegment: true });

const sightlineConstraints = YELLOW_CELLS.map((cell) => {
  const rays = [[-1, 0], [1, 0], [0, -1], [0, 1]]
    .map(([dr, dc]) => grid.ray(cell, dr, dc).slice(1).map(shadeCell))
    .filter((ray) => ray.length > 0);
  return new NFA(sightSpec, 'sightline', [cell], ...rays);
});

// Per-cell root/depth validity NFA over [VS(c), VR(c), VC(c), VD(c)].
// Cave cells take (5, 5, 1). Wall cells take a non-yellow border root (br, bc)
// at or before c in reading order if c is on the border, with VD = 1 iff c is
// the root and VD - 1 >= Manhattan(c, root) with matching grid-bipartite parity.
const makeCellRootSpec = (row, col) => {
  const cellOnBorder = isBorder(row, col);
  return NFA.encodeSpec({
    startState: { p: 'start' },
    transition: (state, value) => {
      if (state.p === 'start') {
        if (value === CAVE) return { p: 'caveR' };
        if (value === WALL) return { p: 'wallR' };
        return undefined;
      }
      if (state.p === 'caveR') {
        return value === CAVE_ROOT_ROW ? { p: 'caveC' } : undefined;
      }
      if (state.p === 'caveC') {
        return value === CAVE_ROOT_COL ? { p: 'caveD' } : undefined;
      }
      if (state.p === 'caveD') {
        return value === 1 ? { p: 'ok' } : undefined;
      }
      if (state.p === 'wallR') {
        if (cellOnBorder && value > row) return undefined;
        return { p: 'wallC', br: value };
      }
      if (state.p === 'wallC') {
        const br = state.br;
        const bc = value;
        if (!isBorder(br, bc)) return undefined;
        if (yellowSet.has(makeCellId(br, bc))) return undefined;
        if (cellOnBorder && (br > row || (br === row && bc > col))) return undefined;
        const dist = Math.abs(row - br) + Math.abs(col - bc);
        if (dist > 8) return undefined;
        if (dist === 0) return { p: 'wallD', minD: 1, maxD: 1, parity: 0 };
        return { p: 'wallD', minD: dist + 1, maxD: 9, parity: dist % 2 };
      }
      if (state.p === 'wallD') {
        if (value >= state.minD && value <= state.maxD
          && ((value - 1) % 2 === state.parity)) {
          return { p: 'ok' };
        }
        return undefined;
      }
      return undefined;
    },
    accept: (state) => state.p === 'ok',
  }, shape);
};

const cellRootConstraints = nonYellowCells.map((c) => {
  const { row, col } = parseCellId(c);
  return new NFA(
    makeCellRootSpec(row, col),
    `root_${c}`,
    [shadeCell(c), rootRow.at(c), rootCol.at(c), depth.at(c)],
  );
});

// Edge root-agreement NFA over [VS(u), VS(v), X(u), X(v)]:
// if both u and v are WALL, then X(u) === X(v).
const wallSameRootSpec = NFA.encodeSpec({
  startState: { p: 's0' },
  transition: (state, value) => {
    if (state.p === 's0') {
      if (value === CAVE) return { p: 'skip1' };
      if (value === WALL) return { p: 's1' };
      return undefined;
    }
    if (state.p === 's1') {
      if (value === CAVE) return { p: 'skip2' };
      if (value === WALL) return { p: 'eq1' };
      return undefined;
    }
    if (state.p === 'skip1') {
      return (value === CAVE || value === WALL) ? { p: 'skip2' } : undefined;
    }
    if (state.p === 'skip2') return { p: 'skip3' };
    if (state.p === 'skip3') return { p: 'ok' };
    if (state.p === 'eq1') return { p: 'eq2', val: value };
    if (state.p === 'eq2') return value === state.val ? { p: 'ok' } : undefined;
    return undefined;
  },
  accept: (state) => state.p === 'ok',
}, shape);

// Edge BFS-distance NFA over [VS(u), VS(v), VD(u), VD(v)]:
// if both u and v are WALL, then |VD(u) - VD(v)| === 1 (triangle inequality
// plus opposite parity on adjacent cells of the bipartite grid).
const wallDepthEdgeSpec = NFA.encodeSpec({
  startState: { p: 's0' },
  transition: (state, value) => {
    if (state.p === 's0') {
      if (value === CAVE) return { p: 'skip1' };
      if (value === WALL) return { p: 's1' };
      return undefined;
    }
    if (state.p === 's1') {
      if (value === CAVE) return { p: 'skip2' };
      if (value === WALL) return { p: 'adj1' };
      return undefined;
    }
    if (state.p === 'skip1') {
      return (value === CAVE || value === WALL) ? { p: 'skip2' } : undefined;
    }
    if (state.p === 'skip2') return { p: 'skip3' };
    if (state.p === 'skip3') return { p: 'ok' };
    if (state.p === 'adj1') return { p: 'adj2', val: value };
    if (state.p === 'adj2') {
      return Math.abs(value - state.val) === 1 ? { p: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.p === 'ok',
}, shape);

const nonYellowEdges = allCells
  .flatMap((u) => [grid.step(u, 0, 1), grid.step(u, 1, 0)]
    .filter(Boolean)
    .map((v) => [u, v]))
  .filter(([u, v]) => !yellowSet.has(u) && !yellowSet.has(v));

const wallEdgeConstraints = nonYellowEdges.flatMap(([u, v]) => [
  new NFA(
    wallSameRootSpec,
    'wall_same_root',
    [shadeCell(u), shadeCell(v), rootRow.at(u), rootRow.at(v)],
  ),
  new NFA(
    wallSameRootSpec,
    'wall_same_root',
    [shadeCell(u), shadeCell(v), rootCol.at(u), rootCol.at(v)],
  ),
  new NFA(
    wallDepthEdgeSpec,
    'wall_depth_edge',
    [shadeCell(u), shadeCell(v), depth.at(u), depth.at(v)],
  ),
]);

// BFS descent NFA over [VS(u), VD(u), ...neighbors (VS(w), VD(w))]:
// accepts if u is CAVE, u is a root (VD(u)=1), or at least one orthogonal
// non-yellow neighbor w is WALL with VD(w) === VD(u) - 1.
const wallDescentSpec = NFA.encodeSpec({
  startState: { p: 's0' },
  transition: (state, value) => {
    if (state.p === 'done') return state;
    if (state.p === 's0') {
      if (value === CAVE) return { p: 'done' };
      if (value === WALL) return { p: 's1' };
      return undefined;
    }
    if (state.p === 's1') {
      if (value === 1) return { p: 'done' };
      return { p: 'waitS', need: value - 1 };
    }
    if (state.p === 'waitS') {
      if (value === CAVE) return { p: 'skipD', need: state.need };
      if (value === WALL) return { p: 'chkD', need: state.need };
      return undefined;
    }
    if (state.p === 'skipD') return { p: 'waitS', need: state.need };
    if (state.p === 'chkD') {
      return value === state.need ? { p: 'done' } : { p: 'waitS', need: state.need };
    }
    return undefined;
  },
  accept: (state) => state.p === 'done',
}, shape);

const wallDescentConstraints = nonYellowCells.map((u) => {
  const neighborPairs = grid.neighbours(u)
    .filter((w) => !yellowSet.has(w))
    .flatMap((w) => [shadeCell(w), depth.at(w)]);
  return new NFA(
    wallDescentSpec,
    'wall_descent',
    [shadeCell(u), depth.at(u), ...neighborPairs],
  );
});

// Pairwise wall-component distinctness NFA over [VR(u), VR(v), VC(u), VC(v), u, v]:
// if u and v share a wall root (same (VR, VC) and not the cave dummy (5, 5)),
// their Sudoku digits must differ. Applied to all non-peer non-yellow pairs;
// Sudoku rules already keep peers distinct.
const wallDistinctSpec = NFA.encodeSpec({
  startState: { p: 'r1' },
  transition: (state, value) => {
    if (state.p === 'ok') return state;
    if (state.p === 'r1') return { p: 'r2', r1: value };
    if (state.p === 'r2') {
      if (value !== state.r1) return { p: 'ok' };
      return { p: 'c1', is5: state.r1 === CAVE_ROOT_ROW ? 1 : 0 };
    }
    if (state.p === 'c1') {
      if (state.is5 && value === CAVE_ROOT_COL) return { p: 'ok' };
      return { p: 'c2', c1: value };
    }
    if (state.p === 'c2') {
      return value !== state.c1 ? { p: 'ok' } : { p: 'd1' };
    }
    if (state.p === 'd1') return { p: 'd2', d1: value };
    if (state.p === 'd2') {
      return value === state.d1 ? undefined : { p: 'ok' };
    }
    return undefined;
  },
  accept: (state) => state.p === 'ok',
}, shape);

const isPeer = (u, v) => {
  const a = parseCellId(u);
  const b = parseCellId(v);
  if (a.row === b.row || a.col === b.col) return true;
  return Math.floor((a.row - 1) / 3) === Math.floor((b.row - 1) / 3)
    && Math.floor((a.col - 1) / 3) === Math.floor((b.col - 1) / 3);
};

const wallDistinctConstraints = nonYellowCells.flatMap((u, i) =>
  nonYellowCells.slice(i + 1)
    .filter((v) => !isPeer(u, v))
    .map((v) => new NFA(
      wallDistinctSpec,
      'wall_distinct',
      [rootRow.at(u), rootRow.at(v), rootCol.at(u), rootCol.at(v), u, v],
    )));

return [
  shape,
  shadeVar,
  rootRow.toVar('root row'),
  rootCol.toVar('root col'),
  depth.toVar('wall depth'),
  ...GIVENS.map(([cell, digit]) => new Given(cell, digit)),
  ...frameRingPins,
  ...yellowPins,
  new ConnectedValues('VS', CAVE),
  new ConnectedValues('VS', WALL),
  ...sightlineConstraints,
  ...cellRootConstraints,
  ...wallEdgeConstraints,
  ...wallDescentConstraints,
  ...wallDistinctConstraints,
];
