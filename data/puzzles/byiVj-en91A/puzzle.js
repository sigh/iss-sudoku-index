// Title: Fillominosaurus
// Author: ThePedallingPianist
// Video: https://www.youtube.com/watch?v=byiVj-en91A
// Source: https://sudokupad.app/xpkfq77yk0

// Rules encoded (no omissions):
// - Fillomino on the 64 green-shaded Fillominosaurus cells within the 10x11
//   canvas: partition into orthogonally connected regions of size 1..9 so that
//   regions of equal size do not share an orthogonal border, and fill each cell
//   with its region's size. The 46 outside cells are not part of the Fillomino.
// - Thick black internal lines are region borders (separating distinct regions).
// - Adjacent digits along each dark green line differ by exactly 5.
// - Digits separated by a white dot are consecutive.
// - The digit in the white circle shows how many times it appears in that circle.
// - The eight "gum" cells with teeth attached all contain different digits.

const shape = new Shape('10x11', '1-9', 'Raw');
const graph = cellGraph(shape);

// 64 Fillominosaurus cells, from the light-green 1x1 underlays inside the
// thick black dinosaur outline (row -> sorted list of columns).
const ACTIVE_ROWS = [
  [1, [3, 4, 5]],
  [2, [2, 3, 4, 5, 6, 7, 8, 9, 10]],
  [3, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
  [4, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
  [5, [1, 2, 3]],
  [6, [1, 2, 3, 4]],
  [7, [1, 2, 3, 4, 5, 6]],
  [8, [1, 2, 3, 4, 5, 6, 7, 8]],
  [9, [1, 2, 6, 7, 8, 9, 10]],
  [10, [9, 10]],
];

const activeCoords = ACTIVE_ROWS.flatMap(([r, cols]) => cols.map(c => [r, c]));
const activeCells = activeCoords.map(([r, c]) => makeCellId(r, c));
const activeIndex = new Map(activeCells.map((id, i) => [id, i]));

// Pin the 46 non-play canvas cells outside the Fillominosaurus to 1 so they add
// no free variables to the search space.
const outsidePins = graph.cells()
  .filter(id => !activeIndex.has(id))
  .map(id => new Given(id, 1));

// Internal thick black border segments between playable cells (from the two
// thick black edge-paths).
const WALL_PAIRS = [
  [[6, 1], [7, 1]],
  [[8, 2], [8, 3]],
];
const wallEdges = WALL_PAIRS.map(([a, b]) => [makeCellId(...a), makeCellId(...b)]);
const wallKeySet = new Set(wallEdges.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));

// Dark green lines (from the 6 forestgreen stroke paths).
const DARK_GREEN_LINES = [
  [[2, 4], [3, 5]],
  [[3, 3], [4, 4]],
  [[9, 1], [8, 1], [8, 2], [7, 2], [7, 3], [6, 3]],
  [[2, 3], [3, 4]],
  [[8, 7], [8, 8]],
  [[3, 2], [4, 3]],
].map(pts => pts.map(([r, c]) => makeCellId(r, c)));

// White dots on horizontal borders (from the two white rounded edge overlays).
const WHITE_DOT_PAIRS = [
  [[3, 10], [4, 10]],
  [[3, 11], [4, 11]],
].map(([a, b]) => [makeCellId(...a), makeCellId(...b)]);

// White circle in the eye (from the white circle overlay).
const CIRCLE_CELL = makeCellId(2, 5);

// Eight "gum" cells adjacent to the 4 downward "V" teeth (R5C7..R5C10) and
// 4 upward "^" teeth (R7C7, R7C8, R8C9, R8C10).
const GUM_CELLS = [
  [4, 7], [4, 8], [4, 9], [4, 10],
  [8, 7], [8, 8], [9, 9], [9, 10],
].map(([r, c]) => makeCellId(r, c));

// Per-cell canonical BFS Fillomino accumulator over the 64 active cells.
// Each active cell's reading-order index idx in 0..63 maps to 1-based base-8
// coordinates (hi, lo) in 1..8 x 1..8 on an 8x8 auxiliary Var grid so all
// Vars fit in 1..9:
//   VRH: rootHi = floor(rootIdx / 8) + 1 (1..8)
//   VRL: rootLo = (rootIdx % 8) + 1 (1..8)
//   VD:  BFS distance from root + 1 (1 = root, up to 9 for max region size 9)
//   VP:  canonical parent direction (1=NONE at root, 2=UP, 3=LEFT, 4=RIGHT, 5=DOWN),
//        always choosing the first same-region neighbour at depth - 1 in UP/LEFT/RIGHT/DOWN order
//   VS:  subtree size in the canonical BFS spanning tree (1..9; equals digit at root)
const auxGraph = cellGraph(8, 8);
const rootHi = auxGraph.makeOverlay('VRH');
const rootLo = auxGraph.makeOverlay('VRL');
const depth = auxGraph.makeOverlay('VD');
const parent = auxGraph.makeOverlay('VP');
const subtree = auxGraph.makeOverlay('VS');
const rootHiCells = rootHi.cells();
const rootLoCells = rootLo.cells();
const depthCells = depth.cells();
const parentCells = parent.cells();
const subtreeCells = subtree.cells();

const DIRS = [
  { code: 2, opp: 5, dr: -1, dc: 0 },
  { code: 3, opp: 4, dr: 0, dc: -1 },
  { code: 4, opp: 3, dr: 0, dc: 1 },
  { code: 5, opp: 2, dr: 1, dc: 0 },
];
const OPP = { 2: 5, 3: 4, 4: 3, 5: 2 };

// Open-edge NFA over [d(u), d(v), rootHi(u), rootHi(v), rootLo(u), rootLo(v),
// depth(u), depth(v)]: equal digits iff same root; same root implies BFS depths
// differ by at most 1.
const openEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'du' },
  transition: (s, v) => {
    switch (s.phase) {
      case 'du': return { phase: 'dv', du: v };
      case 'dv': return { phase: 'rhu', same: v === s.du };
      case 'rhu': return { phase: 'rhv', same: s.same, rhu: v };
      case 'rhv':
        if (s.same) {
          if (v !== s.rhu) return undefined;
          return { phase: 'rlu', mode: 'eq' };
        }
        return { phase: 'rlu', mode: v === s.rhu ? 'neq' : 'any' };
      case 'rlu':
        if (s.mode === 'any') return { phase: 'rlv', mode: 'any' };
        return { phase: 'rlv', mode: s.mode, rlu: v };
      case 'rlv':
        if (s.mode === 'eq') {
          if (v !== s.rlu) return undefined;
          return { phase: 'depu', check: true };
        }
        if (s.mode === 'neq' && v === s.rlu) return undefined;
        return { phase: 'depu', check: false };
      case 'depu': return { phase: 'depv', depu: s.check ? v : 0 };
      case 'depv':
        if (s.depu > 0 && Math.abs(v - s.depu) > 1) return undefined;
        return { phase: 'done' };
      default: return undefined;
    }
  },
  accept: s => s.phase === 'done',
}, shape);

// Per-cell root/depth/parent/subtree NFA over [d, rootHi, rootLo, depth, parent,
// subtree] for a cell at reading-order (hi, lo): root <= (hi, lo); root == (hi, lo)
// iff depth == 1 iff parent == 1; depth <= d; subtree == d at root and
// subtree <= d - depth + 1 otherwise.
function makeCellRootSpec(hi, lo) {
  return NFA.encodeSpec({
    startState: { phase: 'd' },
    transition: (s, v) => {
      switch (s.phase) {
        case 'd': return { phase: 'rh', d: v };
        case 'rh':
          if (v > hi) return undefined;
          return { phase: 'rl', d: s.d, eqHi: v === hi };
        case 'rl':
          if (s.eqHi && v > lo) return undefined;
          return { phase: 'dep', d: s.d, isRoot: s.eqHi && v === lo };
        case 'dep':
          if (s.isRoot) {
            if (v !== 1) return undefined;
            return { phase: 'par', isRoot: true, maxSub: s.d };
          }
          if (v < 2 || v > s.d) return undefined;
          return { phase: 'par', isRoot: false, maxSub: s.d - v + 1 };
        case 'par':
          if (s.isRoot ? v !== 1 : v === 1) return undefined;
          return { phase: 'sub', isRoot: s.isRoot, maxSub: s.maxSub };
        case 'sub':
          if (s.isRoot ? v !== s.maxSub : v > s.maxSub) return undefined;
          return { phase: 'done' };
        default: return undefined;
      }
    },
    accept: s => s.phase === 'done',
  }, shape);
}

// Canonical BFS parent NFA over [d(v), depth(v), parent(v), d(u0), depth(u0), ...]
// where open neighbours are ordered by increasing direction code in `dirs`.
// `rem` counts how many earlier neighbours must NOT be eligible parents
// (same digit and depth - 1) before the selected parent at rem == 0 matches both.
const parentSpecCache = new Map();
function getParentSpec(dirs) {
  const key = dirs.join(',');
  if (parentSpecCache.has(key)) return parentSpecCache.get(key);
  const spec = NFA.encodeSpec({
    startState: { phase: 'd' },
    transition: (s, v) => {
      switch (s.phase) {
        case 'd': return { phase: 'dep', dv: v };
        case 'dep':
          if (v === 1) return { phase: 'parRoot' };
          if (v > s.dv) return undefined;
          return { phase: 'par', dv: s.dv, needDep: v - 1 };
        case 'parRoot':
          return v === 1 ? { phase: 'done' } : undefined;
        case 'par': {
          const rem = dirs.indexOf(v);
          if (rem === -1) return undefined;
          return { phase: 'nbrD', rem, dv: s.dv, needDep: s.needDep };
        }
        case 'nbrD':
          if (s.rem === 0) {
            return v === s.dv ? { phase: 'mustDep', needDep: s.needDep } : undefined;
          }
          return {
            phase: v === s.dv ? 'forbidDep' : 'skipDep',
            rem: s.rem,
            dv: s.dv,
            needDep: s.needDep,
          };
        case 'mustDep':
          return v === s.needDep ? { phase: 'done' } : undefined;
        case 'forbidDep':
          if (v === s.needDep) return undefined;
          return { phase: 'nbrD', rem: s.rem - 1, dv: s.dv, needDep: s.needDep };
        case 'skipDep':
          return { phase: 'nbrD', rem: s.rem - 1, dv: s.dv, needDep: s.needDep };
        case 'done':
          return { phase: 'done' };
        default: return undefined;
      }
    },
    accept: s => s.phase === 'done',
  }, shape);
  parentSpecCache.set(key, spec);
  return spec;
}

// Subtree-size accumulator NFA over [subtree(v), parent(u0), subtree(u0), ...]:
// subtracts each open neighbour's subtree size iff that neighbour's parent
// points back to v (oppDirs[idx]), accepting when remaining total reaches 0.
const subtreeSpecCache = new Map();
function getSubtreeSpec(dirs) {
  const key = dirs.join(',');
  if (subtreeSpecCache.has(key)) return subtreeSpecCache.get(key);
  const oppDirs = dirs.map(d => OPP[d]);
  const spec = NFA.encodeSpec({
    startState: { phase: 'self' },
    transition: (s, v) => {
      switch (s.phase) {
        case 'self': return { phase: 'par', idx: 0, rem: v - 1 };
        case 'par':
          if (s.idx >= oppDirs.length) return undefined;
          if (v === oppDirs[s.idx]) {
            if (s.rem === 0) return undefined;
            return { phase: 'add', idx: s.idx, rem: s.rem };
          }
          return { phase: 'skip', idx: s.idx, rem: s.rem };
        case 'add':
          if (v > s.rem) return undefined;
          return { phase: 'par', idx: s.idx + 1, rem: s.rem - v };
        case 'skip':
          return { phase: 'par', idx: s.idx + 1, rem: s.rem };
        default: return undefined;
      }
    },
    accept: s => s.phase === 'par' && s.idx === oppDirs.length && s.rem === 0,
  }, shape);
  subtreeSpecCache.set(key, spec);
  return spec;
}

// Derive open edges between adjacent active cells (excluding thick black borders).
const openEdges = activeCoords.flatMap(([r, c], i) => {
  const u = activeCells[i];
  return [[0, 1], [1, 0]].flatMap(([dr, dc]) => {
    const v = makeCellId(r + dr, c + dc);
    const j = activeIndex.get(v);
    if (j === undefined || wallKeySet.has(`${u}|${v}`)) return [];
    return [[i, j]];
  });
});

const openEdgeConstraints = openEdges.map(([i, j]) => new NFA(
  openEdgeSpec, 'FillominoEdge',
  activeCells[i], activeCells[j],
  rootHiCells[i], rootHiCells[j],
  rootLoCells[i], rootLoCells[j],
  depthCells[i], depthCells[j],
));

// Thick black internal borders force adjacent cells into different regions,
// which under Fillomino's no-touching-same-size rule means different digits.
const wallConstraints = wallEdges.map(([a, b]) => new AllDifferent(a, b));

const cellFillominoConstraints = activeCoords.flatMap(([r, c], i) => {
  const hi = Math.floor(i / 8) + 1;
  const lo = (i % 8) + 1;
  const u = activeCells[i];
  const nbrs = DIRS.flatMap(dir => {
    const v = makeCellId(r + dir.dr, c + dir.dc);
    const j = activeIndex.get(v);
    if (j === undefined || wallKeySet.has(`${u}|${v}`)) return [];
    return [{ code: dir.code, j }];
  });
  const dirs = nbrs.map(n => n.code);
  const hiDomain = Array.from({ length: hi }, (_, k) => k + 1);
  return [
    new Given(rootHiCells[i], ...hiDomain),
    new Given(parentCells[i], 1, ...dirs),
    new NFA(
      makeCellRootSpec(hi, lo), 'FillominoCell',
      activeCells[i], rootHiCells[i], rootLoCells[i],
      depthCells[i], parentCells[i], subtreeCells[i],
    ),
    new NFA(
      getParentSpec(dirs), 'FillominoParent',
      activeCells[i], depthCells[i], parentCells[i],
      ...nbrs.flatMap(n => [activeCells[n.j], depthCells[n.j]]),
    ),
    new NFA(
      getSubtreeSpec(dirs), 'FillominoSubtree',
      subtreeCells[i],
      ...nbrs.flatMap(n => [parentCells[n.j], subtreeCells[n.j]]),
    ),
  ];
});

// Adjacent digits on dark green lines differ by exactly 5.
const diff5Key = Pair.fnToKey((a, b) => Math.abs(a - b) === 5, shape);
const darkGreenConstraints = DARK_GREEN_LINES.map(
  line => new Pair(diff5Key, 'Diff5', ...line)
);

const whiteDotConstraints = WHITE_DOT_PAIRS.map(([a, b]) => new WhiteDot(a, b));

return [
  shape,
  rootHi.toVar('RootHi'),
  rootLo.toVar('RootLo'),
  depth.toVar('Depth'),
  parent.toVar('Parent'),
  subtree.toVar('Subtree'),
  ...outsidePins,
  rootLo.makeReplicate(new Given(rootLoCells[0], 1, 2, 3, 4, 5, 6, 7, 8)),
  ...wallConstraints,
  ...openEdgeConstraints,
  ...cellFillominoConstraints,
  ...darkGreenConstraints,
  ...whiteDotConstraints,
  new CountingCircles(CIRCLE_CELL),
  new AllDifferent(...GUM_CELLS),
];
