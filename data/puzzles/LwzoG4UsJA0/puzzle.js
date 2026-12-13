// Title: Starmie
// Author: MaizeGator
// Video: https://www.youtube.com/watch?v=LwzoG4UsJA0
// Source: https://sudokupad.app/04zedl744q

// Rules encoded (complete):
// - 10x10 grid of cells; each cell holds 1 (star) or 0 (empty), no standard
//   Sudoku digit rules.
// - Masyu: a single closed, non-branching, non-crossing loop along the 11x11
//   dotted gridline lattice (including the outer perimeter). The loop visits
//   all 25 circles: turns on black circles and goes straight through at least
//   one vertex on both sides; goes straight through white circles and turns on
//   at least one adjacent vertex; gray circles act as either black or white.
// - Star Battle: the Masyu loop divides the 10x10 grid into regions. Place
//   exactly one star in each row, column, and region, with no two stars
//   touching orthogonally or diagonally.

const OUT = 0;
const IN = 1;

// 10x10 Raw grid over values 0-9: the board uses 0/1 (empty/star), while the
// 10 values 0..9 also label the 10 Star Battle regions on overlay VR.
const shape = new Shape('10x10', '0-9', 'Raw');
const graph = cellGraph(shape);

// Padded 12x12 loop-side overlay VP: outer ring is pinned OUT (0), interior
// VP(r+1, c+1) marks whether grid cell (r, c) is inside (1) or outside (0) the
// Masyu loop. A gridline edge is on the loop iff its two adjacent VP cells
// differ. Together with ConnectedValues on IN and OUT and no interior 2x2
// checkerboard, the boundary is a single simple closed loop.
const padGraph = cellGraph('12x12~0-9~Raw');
const padLayer = padGraph.makeOverlay('VP');
const padVar = padLayer.toVar('loop-side');
const padCell = (r, c) => padVar.cell(r + 1, c + 1); // 1-based grid (r, c)

// Region-label overlay VR (values 0..9): every Star Battle region holds one
// star, and each row holds one star, so each region is canonically labelled by
// its star's 0-based row index (0..9).
const regLayer = graph.makeOverlay('VR');
const regVar = regLayer.toVar('region');

const gridDomain = graph.makeReplicate(new Given(makeCellId(1, 1), 0, 1));

const padBorderPins = padGraph.cells()
  .filter((cell) => {
    const { row, col } = parseCellId(cell);
    return row === 1 || row === 12 || col === 1 || col === 12;
  })
  .map((cell) => new Given(padLayer.at(cell), OUT));

const padInteriorCells = graph.cells().map((cell) => {
  const { row, col } = parseCellId(cell);
  return padCell(row, col);
});
const padInteriorDomain = padLayer.makeReplicate(
  new Given(padCell(1, 1), OUT, IN),
  padInteriorCells,
);

// Forbid 2x2 checkerboards (0,1,1,0) and (1,0,0,1) on interior vertices of VP
// so no lattice vertex has degree 4 in the loop boundary.
const noCheckerSpec = NFA.encodeSpec({
  startState: { phase: 'read', bits: [] },
  transition: ({ phase, bits }, value) => {
    if (phase !== 'read' || (value !== OUT && value !== IN)) return undefined;
    const next = [...bits, value];
    if (next.length < 4) return { phase: 'read', bits: next };
    const [nw, ne, sw, se] = next;
    const checker = (nw === se) && (ne === sw) && (nw !== ne);
    return checker ? undefined : { phase: 'done', bits: [] };
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const interiorVertexStarts = [];
const padTopLeftBlock = [
  padCell(1, 1), padCell(1, 2),
  padCell(2, 1), padCell(2, 2),
];
for (let r = 1; r <= 9; r++) {
  for (let c = 1; c <= 9; c++) interiorVertexStarts.push(padCell(r, c));
}
const noCheckerboards = padLayer.makeReplicate(
  new NFA(noCheckerSpec, 'no-checkerboard', ...padTopLeftBlock),
  interiorVertexStarts,
);

const loopConnectivity = [
  new ConnectedValues('VP', IN),
  new ConnectedValues('VP', OUT),
];

// Drawn circle overlays on the 11x11 lattice, 0-based vertex coordinates [vr, vc]:
const BLACK_CIRCLES = [
  [2, 9], [3, 5], [5, 2], [7, 5], [7, 8], [9, 1],
];
const WHITE_CIRCLES = [
  [1, 4], [1, 6], [2, 6], [4, 7], [5, 10], [6, 3], [8, 7],
];
const GRAY_CIRCLES = [
  [0, 3], [0, 5], [0, 7],
  [3, 0], [3, 10],
  [5, 0],
  [7, 0], [7, 10],
  [9, 9],
  [10, 3], [10, 5], [10, 7],
];

// Masyu circle NFA over VP cells around vertex (vr, vc):
// Reads center 2x2 [nw, ne, sw, se], then each in-bounds 2-cell extension in
// order U, D, L, R. Edge d is on the loop iff its center pair (c1, c2) differs.
// - Black (turn): exactly two orthogonal edges active; each active extension
//   pair (e1, e2) must match (c1, c2) (straight through that neighbor vertex).
// - White (straight): opposite edges active; at least one active extension must
//   turn (e1 === e2), and neither may form a checkerboard (e1 === c2 && e2 === c1).
// - Gray: accepts either black or white behaviour.
const DIR_CENTER = { U: [0, 1], D: [2, 3], L: [0, 2], R: [1, 3] };
const masyuSpecCache = new Map();

function getMasyuSpec(kind, dirs) {
  const key = `${kind}:${dirs.join('')}`;
  if (masyuSpecCache.has(key)) return masyuSpecCache.get(key);
  const spec = NFA.encodeSpec({
    startState: { phase: 'center', c: [] },
    transition: (state, value) => {
      if (value !== OUT && value !== IN) return undefined;
      if (state.phase === 'center') {
        const c = [...state.c, value];
        if (c.length < 4) return { phase: 'center', c };
        const [nw, ne, sw, se] = c;
        const active = { U: nw !== ne, D: sw !== se, L: nw !== sw, R: ne !== se };
        const deg = (active.U ? 1 : 0) + (active.D ? 1 : 0)
          + (active.L ? 1 : 0) + (active.R ? 1 : 0);
        if (deg !== 2) return undefined;
        const isStraight = (active.U && active.D) || (active.L && active.R);
        if (isStraight && kind === 'black') return undefined;
        if (!isStraight && kind === 'white') return undefined;
        for (const d of ['U', 'D', 'L', 'R']) {
          if (active[d] && !dirs.includes(d)) return undefined;
        }
        return {
          phase: 'ext',
          idx: 0,
          mode: isStraight ? 'white' : 'black',
          turned: false,
          c,
          first: null,
        };
      }
      if (state.phase === 'ext') {
        const d = dirs[state.idx];
        const [i1, i2] = DIR_CENTER[d];
        const c1 = state.c[i1];
        const c2 = state.c[i2];
        const isActive = c1 !== c2;
        if (state.first === null) return { ...state, first: value };
        const e1 = state.first;
        const e2 = value;
        let turned = state.turned;
        if (isActive) {
          if (state.mode === 'black') {
            if (e1 !== c1 || e2 !== c2) return undefined;
          } else if (e1 === e2) {
            turned = true;
          } else if (e1 !== c1 || e2 !== c2) {
            return undefined;
          }
        }
        const nextIdx = state.idx + 1;
        if (nextIdx === dirs.length) {
          if (state.mode === 'white' && !turned) return undefined;
          return { phase: 'done' };
        }
        return { phase: 'ext', idx: nextIdx, mode: state.mode, turned, c: state.c, first: null };
      }
      return undefined;
    },
    accept: (state) => state.phase === 'done',
  }, shape);
  masyuSpecCache.set(key, spec);
  return spec;
}

function buildMasyuConstraint(kind, vr, vc) {
  const cells = [
    padVar.cell(vr + 1, vc + 1), // nw
    padVar.cell(vr + 1, vc + 2), // ne
    padVar.cell(vr + 2, vc + 1), // sw
    padVar.cell(vr + 2, vc + 2), // se
  ];
  const dirs = [];
  if (vr >= 1) {
    dirs.push('U');
    cells.push(padVar.cell(vr, vc + 1), padVar.cell(vr, vc + 2));
  }
  if (vr <= 9) {
    dirs.push('D');
    cells.push(padVar.cell(vr + 3, vc + 1), padVar.cell(vr + 3, vc + 2));
  }
  if (vc >= 1) {
    dirs.push('L');
    cells.push(padVar.cell(vr + 1, vc), padVar.cell(vr + 2, vc));
  }
  if (vc <= 9) {
    dirs.push('R');
    cells.push(padVar.cell(vr + 1, vc + 3), padVar.cell(vr + 2, vc + 3));
  }
  return new NFA(getMasyuSpec(kind, dirs), `masyu-${kind}`, ...cells);
}

const masyuCircles = [
  ...BLACK_CIRCLES.map(([vr, vc]) => buildMasyuConstraint('black', vr, vc)),
  ...WHITE_CIRCLES.map(([vr, vc]) => buildMasyuConstraint('white', vr, vc)),
  ...GRAY_CIRCLES.map(([vr, vc]) => buildMasyuConstraint('gray', vr, vc)),
];

// Region partition induced by the loop: two orthogonally adjacent cells share
// a region label in VR iff they lie on the same side of the loop in VP.
// Reads [VP(u), VP(v), VR(u), VR(v)].
const regionSyncSpec = NFA.encodeSpec({
  startState: { phase: 'p1' },
  transition: (state, value) => {
    switch (state.phase) {
      case 'p1':
        return (value === OUT || value === IN) ? { phase: 'p2', p1: value } : undefined;
      case 'p2':
        return (value === OUT || value === IN) ? { phase: 'r1', same: value === state.p1 } : undefined;
      case 'r1':
        return { phase: 'r2', same: state.same, r1: value };
      case 'r2':
        return (state.same ? value === state.r1 : value !== state.r1)
          ? { phase: 'done' }
          : undefined;
      default:
        return undefined;
    }
  },
  accept: (state) => state.phase === 'done',
}, shape);

const regionEdges = graph.cells().flatMap((cell) => {
  const { row, col } = parseCellId(cell);
  const edges = [];
  if (col < 10) {
    const right = makeCellId(row, col + 1);
    edges.push(new NFA(
      regionSyncSpec, 'region-edge',
      padCell(row, col), padCell(row, col + 1),
      regLayer.at(cell), regLayer.at(right),
    ));
  }
  if (row < 10) {
    const down = makeCellId(row + 1, col);
    edges.push(new NFA(
      regionSyncSpec, 'region-edge',
      padCell(row, col), padCell(row + 1, col),
      regLayer.at(cell), regLayer.at(down),
    ));
  }
  return edges;
});

const regionConnectivity = Array.from({ length: 10 }, (_, k) => new ConnectedValues('VR', k));

// Star Battle: 1 star per row and column, no two stars touching (even
// diagonally), and the star in row r anchors region label (r - 1).
const rowStars = graph.rows().map((row) => new Sum(1, ...row));
const colStars = graph.columns().map((col) => new Sum(1, ...col));

const starBlockStarts = [];
for (let r = 1; r <= 9; r++) {
  for (let c = 1; c <= 9; c++) starBlockStarts.push(makeCellId(r, c));
}
const noTouchStars = graph.makeReplicate(
  new Regex(
    '0*(10*)?',
    makeCellId(1, 1), makeCellId(1, 2),
    makeCellId(2, 1), makeCellId(2, 2),
  ),
  starBlockStarts,
);

// Row-r star implies region label (r - 1): star === 0 || reg === r - 1.
const starRegionLinks = graph.rows().flatMap((row, rIdx) => {
  const key = Pair.fnToKey((star, reg) => star === 0 || reg === rIdx, shape);
  return row.map((cell) => new Pair(key, `star-reg-${rIdx}`, cell, regLayer.at(cell)));
});

return [
  shape,
  padVar,
  regVar,
  gridDomain,
  ...padBorderPins,
  padInteriorDomain,
  noCheckerboards,
  ...loopConnectivity,
  ...masyuCircles,
  ...regionEdges,
  ...regionConnectivity,
  ...rowStars,
  ...colStars,
  noTouchStars,
  ...starRegionLinks,
];
