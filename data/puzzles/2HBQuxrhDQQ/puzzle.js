// Title: Airlocks
// Author: Gliperal
// Video: https://www.youtube.com/watch?v=2HBQuxrhDQQ
// Source: https://test.crackingthecryptic.com/sudoku/7tPnB8m9m3

// Rules encoded (all clauses):
// 1. Divide the 11x15 grid into pentominos (orthogonally connected 5-cell regions).
// 2. Cells on either side of a given border belong to different pentominos.
// 3. Two pentominos of the same shape (including rotations and reflections) cannot
//    share an edge.
//
// Representation:
// - Main board (11x15 Raw, values 1-12): free pentomino shape of each cell's region
//   (1=F, 2=I, 3=L, 4=N, 5=P, 6=T, 7=U, 8=V, 9=W, 10=X, 11=Y, 12=Z).
// - VO overlay (11x15, values 1..numOrientations(shape) <= 8): fixed orientation index.
// - VP overlay (11x15, values 1..5): reading-order slot index within the 5-cell shape.
// Because equal-shape pentominos cannot touch orthogonally, every pentomino is a
// maximal equal-value connected component on the main board, and (shape, VO, VP) is
// uniquely determined at every cell with no auxiliary freedom.

const shape = new Shape('11x15', '1-12', 'Raw');
const graph = cellGraph(shape);
const orient = graph.makeOverlay('VO');
const pos = graph.makeOverlay('VP');

// Drawn interior border polylines in 0-indexed lattice corner coordinates [row, col]
// from the 12 thick black interior border strokes on the 11x15 grid.
const BORDER_POLYLINES = [
  [[1, 3], [4, 3], [2, 3], [2, 6], [1, 6], [1, 7], [2, 7], [3, 7], [2, 7], [2, 12], [3, 12]],
  [[3, 1], [4, 1], [4, 4], [5, 4], [5, 3], [6, 3]],
  [[5, 4], [6, 4]],
  [[6, 2], [6, 1]],
  [[7, 3], [8, 3], [8, 4], [7, 4], [9, 4], [9, 3], [9, 5], [8, 5], [8, 7], [9, 7], [9, 8]],
  [[8, 7], [6, 7], [7, 7], [7, 10], [6, 10]],
  [[10, 2], [11, 2]],
  [[10, 4], [11, 4]],
  [[10, 6], [11, 6]],
  [[9, 9], [9, 12], [7, 12], [7, 11], [7, 12], [6, 12], [6, 14], [6, 13], [4, 13], [4, 14], [4, 6]],
  [[10, 9], [10, 10]],
  [[5, 14], [5, 15]],
];

// Decompose border polylines into unit cell-edge keys "r,c" (1-indexed):
// hWalls: separates (r, c) and (r + 1, c); vWalls: separates (r, c) and (r, c + 1).
const hWalls = new Set();
const vWalls = new Set();
for (const pts of BORDER_POLYLINES) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [r1, c1] = pts[i];
    const [r2, c2] = pts[i + 1];
    if (r1 === r2) {
      for (let c = Math.min(c1, c2); c < Math.max(c1, c2); c++) {
        if (r1 > 0 && r1 < 11) hWalls.add(`${r1},${c + 1}`);
      }
    } else {
      for (let r = Math.min(r1, r2); r < Math.max(r1, r2); r++) {
        if (c1 > 0 && c1 < 15) vWalls.add(`${r + 1},${c1}`);
      }
    }
  }
}

// Canonical cell coordinates for the 12 free pentominos (values 1..12).
const BASE_SHAPES = [
  null,
  [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]], // 1: F
  [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], // 2: I
  [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]], // 3: L
  [[0, 1], [1, 1], [2, 0], [2, 1], [3, 0]], // 4: N
  [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]], // 5: P
  [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]], // 6: T
  [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]], // 7: U
  [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], // 8: V
  [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]], // 9: W
  [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], // 10: X
  [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]], // 11: Y
  [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]], // 12: Z
];

const DIRS = [
  ['U', -1, 0],
  ['D', 1, 0],
  ['L', 0, -1],
  ['R', 0, 1],
];

// Generate all 63 distinct oriented pentominos grouped by free shape s in 1..12,
// storing for each slot p in 1..5 (reading order) its internal neighbour slot in
// each direction ('U','D','L','R'), or 0 when that side is on the piece boundary.
const orientations = [null];
for (let s = 1; s <= 12; s++) {
  const seen = new Map();
  for (const swap of [false, true]) {
    for (const sr of [-1, 1]) {
      for (const sc of [-1, 1]) {
        const transformed = BASE_SHAPES[s].map(([r, c]) =>
          swap ? [sr * c, sc * r] : [sr * r, sc * c]
        );
        const minR = Math.min(...transformed.map(([r]) => r));
        const minC = Math.min(...transformed.map(([, c]) => c));
        const norm = transformed
          .map(([r, c]) => [r - minR, c - minC])
          .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const key = norm.map(([r, c]) => `${r},${c}`).join(';');
        if (!seen.has(key)) seen.set(key, norm);
      }
    }
  }
  const list = [null];
  for (const key of [...seen.keys()].sort()) {
    const cells = seen.get(key);
    const cellToSlot = new Map(cells.map(([r, c], i) => [`${r},${c}`, i + 1]));
    const nbr = [null];
    for (let p = 1; p <= 5; p++) {
      const [r, c] = cells[p - 1];
      const map = {};
      for (const [name, dr, dc] of DIRS) {
        map[name] = cellToSlot.get(`${r + dr},${c + dc}`) || 0;
      }
      nbr.push(map);
    }
    list.push({ nbr });
  }
  orientations.push(list);
}

// Per-cell boundary NFA over [shape, VO, VP]:
// - step 's': reads free shape s in 1..12
// - step 'o': reads orientation o in 1..numOrientations(s)
// - step 'p': reads slot p in 1..5 and rejects if any blocked direction (grid edge
//   or given border) requires an internal neighbour of the pentomino.
const cellSpecCache = new Map();
const getCellSpec = (blockedDirs) => {
  const key = blockedDirs.join('');
  if (!cellSpecCache.has(key)) {
    cellSpecCache.set(key, NFA.encodeSpec({
      startState: { step: 's' },
      transition: (state, value) => {
        if (state.step === 's') {
          return value >= 1 && value <= 12 ? { step: 'o', s: value } : undefined;
        }
        if (state.step === 'o') {
          const maxO = orientations[state.s].length - 1;
          return value >= 1 && value <= maxO
            ? { step: 'p', s: state.s, o: value }
            : undefined;
        }
        if (state.step === 'p') {
          if (value < 1 || value > 5) return undefined;
          const n = orientations[state.s][state.o].nbr[value];
          for (const d of blockedDirs) {
            if (n[d] !== 0) return undefined;
          }
          return { step: 'done' };
        }
        return undefined;
      },
      accept: (state) => state.step === 'done',
    }, shape));
  }
  return cellSpecCache.get(key);
};

// Non-wall adjacent-edge NFA over [shape_u, VO_u, VP_u, shape_v, VO_v, VP_v]:
// - steps 'u_s','u_o','u_p': read cell u's (s, o, p).
// - If slot p has an internal neighbour q in dirFwd, transitions to
//   'v_s_same' -> 'v_o_same' -> 'v_p_same' -> 'done', forcing v = (s, o, q).
// - Otherwise (piece boundary), transitions to 'v_s_diff' (requiring s_v !== s_u)
//   -> 'v_o_diff' -> 'v_p_diff' (requiring v has no internal dirRev neighbour) -> 'done'.
const buildEdgeSpec = (dirFwd, dirRev) => NFA.encodeSpec({
  startState: { step: 'u_s' },
  transition: (state, value) => {
    switch (state.step) {
      case 'u_s':
        return value >= 1 && value <= 12 ? { step: 'u_o', s: value } : undefined;
      case 'u_o': {
        const maxO = orientations[state.s].length - 1;
        return value >= 1 && value <= maxO
          ? { step: 'u_p', s: state.s, o: value }
          : undefined;
      }
      case 'u_p': {
        if (value < 1 || value > 5) return undefined;
        const q = orientations[state.s][state.o].nbr[value][dirFwd];
        return q !== 0
          ? { step: 'v_s_same', s: state.s, o: state.o, q }
          : { step: 'v_s_diff', forbid: state.s };
      }
      case 'v_s_same':
        return value === state.s ? { step: 'v_o_same', o: state.o, q: state.q } : undefined;
      case 'v_o_same':
        return value === state.o ? { step: 'v_p_same', q: state.q } : undefined;
      case 'v_p_same':
        return value === state.q ? { step: 'done' } : undefined;
      case 'v_s_diff':
        return value >= 1 && value <= 12 && value !== state.forbid
          ? { step: 'v_o_diff', s: value }
          : undefined;
      case 'v_o_diff': {
        const maxO = orientations[state.s].length - 1;
        return value >= 1 && value <= maxO
          ? { step: 'v_p_diff', s: state.s, o: value }
          : undefined;
      }
      case 'v_p_diff': {
        if (value < 1 || value > 5) return undefined;
        return orientations[state.s][state.o].nbr[value][dirRev] === 0
          ? { step: 'done' }
          : undefined;
      }
      default:
        return undefined;
    }
  },
  accept: (state) => state.step === 'done',
}, shape);

const horizSpec = buildEdgeSpec('R', 'L');
const vertSpec = buildEdgeSpec('D', 'U');

// Per-cell boundary constraints (cells touching grid edge or any given border).
const cellBoundaryConstraints = graph.cells().flatMap((cell) => {
  const { row, col } = parseCellId(cell);
  const blocked = [];
  if (row === 1 || hWalls.has(`${row - 1},${col}`)) blocked.push('U');
  if (row === 11 || hWalls.has(`${row},${col}`)) blocked.push('D');
  if (col === 1 || vWalls.has(`${row},${col - 1}`)) blocked.push('L');
  if (col === 15 || vWalls.has(`${row},${col}`)) blocked.push('R');
  if (blocked.length === 0) return [];
  return [new NFA(
    getCellSpec(blocked),
    `cell_${blocked.join('')}`,
    cell,
    orient.at(cell),
    pos.at(cell)
  )];
});

// Adjacent-edge constraints: non-wall edges use the 6-cell edge NFA; given borders
// forbid same-shape neighbours with AllDifferent (and block internal links via cell NFAs).
const horizWallCells = [];
const vertWallCells = [];
const edgeNfaConstraints = graph.cells().flatMap((u) => {
  const { row, col } = parseCellId(u);
  const out = [];
  const right = graph.step(u, 0, 1);
  if (right) {
    if (vWalls.has(`${row},${col}`)) {
      vertWallCells.push(u);
    } else {
      out.push(new NFA(
        horizSpec,
        'edge_H',
        u, orient.at(u), pos.at(u),
        right, orient.at(right), pos.at(right)
      ));
    }
  }
  const down = graph.step(u, 1, 0);
  if (down) {
    if (hWalls.has(`${row},${col}`)) {
      horizWallCells.push(u);
    } else {
      out.push(new NFA(
        vertSpec,
        'edge_V',
        u, orient.at(u), pos.at(u),
        down, orient.at(down), pos.at(down)
      ));
    }
  }
  return out;
});

const wallConstraints = [
  graph.makeReplicate(new AllDifferent(makeCellId(1, 1), makeCellId(1, 2)), vertWallCells),
  graph.makeReplicate(new AllDifferent(makeCellId(1, 1), makeCellId(2, 1)), horizWallCells),
];

return [
  shape,
  orient.toVar('orientation'),
  pos.toVar('position'),
  ...cellBoundaryConstraints,
  ...edgeNfaConstraints,
  ...wallConstraints,
];
