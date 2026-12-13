// Title: A Sudoku Of Sublime Genius
// Author: Matyas Martinka
// Video: https://www.youtube.com/watch?v=CZV8IrlxHOs
// Source: https://cracking-the-cryptic.web.app/sudoku/hg764Pd67f

// Rules (from the video description):
// - Normal 9x9 sudoku rules apply.
// - Each cell is coloured blue (water) or green (land).
// - In arrow cells, the digit counts how many cells strictly in the arrow's
//   direction share the arrow cell's colour (not including the arrow cell;
//   matching cells need not be connected). Not all arrows are given.
// - Water forms a single orthogonally connected region with no 2x2 water block.
// - All land cells belong to islands: maximal orthogonally connected regions of
//   at least 3 land cells (islands may touch diagonally).
// - Land cells forming any island must contain different digits.
//
// Encoding:
// - Overlay VS holds cell colour: 1 = water, 2 = land.
// - Overlays VR, VC, VD hold per-cell island identity: each land cell stores
//   its island's reading-order-first cell (VR, VC) and 1 + BFS distance from
//   that root (VD). Because distinct digits cap every island at 9 cells, BFS
//   distance is at most 8 so VD fits in 1..9. Because every island has size at
//   least 3, no island can be rooted at R9C9, so water cells are pinned to the
//   sentinel (VR, VC, VD) = (9, 9, 9).

const shape = new Shape('9x9');
const graph = cellGraph(shape);
const cells = graph.cells();

const WATER = 1;
const LAND = 2;

const shade = graph.makeOverlay('VS');
const rootRow = graph.makeOverlay('VR');
const rootCol = graph.makeOverlay('VC');
const depth = graph.makeOverlay('VD');

// All 29 directional arrows from the drawn puzzle, as [cell, dRow, dCol].
const ARROWS = [
  ['R1C8', 0, -1],
  ['R3C9', -1, 0],
  ['R3C7', -1, 0],
  ['R3C5', 0, 1],
  ['R3C4', 0, -1],
  ['R2C4', 0, -1],
  ['R1C4', 0, -1],
  ['R1C3', 0, -1],
  ['R1C2', 1, 0],
  ['R3C2', 0, 1],
  ['R4C8', 0, -1],
  ['R6C9', 0, -1],
  ['R4C6', 1, 0],
  ['R5C4', 1, 0],
  ['R4C2', 0, -1],
  ['R5C1', 1, 0],
  ['R5C2', 1, 0],
  ['R6C1', 0, 1],
  ['R6C3', -1, 0],
  ['R7C1', 1, 0],
  ['R9C1', 0, 1],
  ['R9C2', -1, 0],
  ['R8C3', 0, -1],
  ['R9C4', 0, 1],
  ['R7C6', -1, 0],
  ['R7C8', -1, 0],
  ['R8C7', -1, 0],
  ['R9C7', 0, -1],
  ['R9C8', 0, -1],
];

// Arrow NFA over [digit, VS(origin), ...VS(ray)]: reads the arrow digit as the
// required remaining count, reads the origin's colour, then decrements rem on
// every ray cell matching that colour and accepts iff rem reaches 0.
const arrowSpec = NFA.encodeSpec({
  startState: { p: 'digit' },
  transition: (s, v) => {
    if (s.p === 'digit') return { p: 'color', rem: v };
    if (s.p === 'color') {
      return (v === WATER || v === LAND) ? { p: 'scan', color: v, rem: s.rem } : undefined;
    }
    if (v !== WATER && v !== LAND) return undefined;
    if (v === s.color) {
      return s.rem > 0 ? { p: 'scan', color: s.color, rem: s.rem - 1 } : undefined;
    }
    return s;
  },
  accept: (s) => s.p === 'scan' && s.rem === 0,
}, shape);

const arrowConstraints = ARROWS.map(([origin, dr, dc]) => {
  const ray = graph.ray(origin, dr, dc).slice(1);
  return new NFA(arrowSpec, 'arrow', origin, shade.at(origin), ...shade.at(ray));
});

// No 2x2 area of water: every 2x2 block of VS contains at least one land cell.
const blockTopLefts = cells.filter((c) => graph.block(c, 2, 2) !== null);
const no2x2Water = shade.makeReplicate(
  new ContainAtLeast(`${LAND}`, ...shade.at(graph.block('R1C1', 2, 2))),
  shade.at(blockTopLefts),
);

// Every island has at least 3 land cells iff there are no isolated 1-cell land
// components and no isolated 2-cell land dominoes.
const noSize1Islands = cells.map((c) => new Regex(
  `${WATER}.*|${LAND}.*${LAND}.*`,
  shade.at(c),
  ...shade.at(graph.neighbours(c)),
));

const orthogonalEdges = cells.flatMap((u) => {
  const right = graph.step(u, 0, 1);
  const down = graph.step(u, 1, 0);
  return [
    ...(right ? [[u, right]] : []),
    ...(down ? [[u, down]] : []),
  ];
});

const noSize2Islands = orthogonalEdges.map(([u, v]) => {
  const otherNeighbours = [
    ...graph.neighbours(u).filter((w) => w !== v),
    ...graph.neighbours(v).filter((w) => w !== u),
  ];
  return new Regex(
    `${WATER}.*|${LAND}${WATER}.*|${LAND}${LAND}.*${LAND}.*`,
    shade.at(u),
    shade.at(v),
    ...shade.at(otherNeighbours),
  );
});

// Per-cell identity binding over [VS(u), VR(u), VC(u), VD(u)]:
// - Water pins (VR, VC, VD) = (9, 9, 9).
// - Land requires (VR, VC) <= (row, col) in reading order, (VR, VC) != (9, 9),
//   and VD = 1 iff (VR, VC) = (row, col).
const cellIdentity = cells.map((cell) => {
  const { row, col } = parseCellId(cell);
  const spec = NFA.encodeSpec({
    startState: { p: 's' },
    transition: (s, v) => {
      if (s.p === 's') {
        if (v === WATER) return { p: 'wr' };
        if (v === LAND) return { p: 'lr' };
        return undefined;
      }
      if (s.p === 'wr') return v === 9 ? { p: 'wc' } : undefined;
      if (s.p === 'wc') return v === 9 ? { p: 'wd' } : undefined;
      if (s.p === 'wd') return v === 9 ? { p: 'ok' } : undefined;
      if (s.p === 'lr') {
        if (v < row) return { p: 'lc_any' };
        if (v === row) return { p: 'lc_eq' };
        return undefined;
      }
      if (s.p === 'lc_any') return { p: 'ld_nonroot' };
      if (s.p === 'lc_eq') {
        if (v < col) return { p: 'ld_nonroot' };
        if (v === col) return (row === 9 && col === 9) ? undefined : { p: 'ld_root' };
        return undefined;
      }
      if (s.p === 'ld_root') return v === 1 ? { p: 'ok' } : undefined;
      if (s.p === 'ld_nonroot') return v >= 2 ? { p: 'ok' } : undefined;
      return undefined;
    },
    accept: (s) => s.p === 'ok',
  }, shape);
  return new NFA(
    spec,
    'cell_id',
    shade.at(cell),
    rootRow.at(cell),
    rootCol.at(cell),
    depth.at(cell),
  );
});

// Edge agreement NFAs over [VS(u), VS(v), X(u), X(v)]:
// When both endpoints are land, they share VR and VC (maximal islands) and
// their BFS depths VD differ by at most 1 (so VD <= 1 + true BFS distance).
const makeEdgeLandSpec = (rel) => NFA.encodeSpec({
  startState: { p: 's1' },
  transition: (s, v) => {
    if (s.p === 's1') {
      if (v === WATER) return { p: 'any1' };
      if (v === LAND) return { p: 's2_land' };
      return undefined;
    }
    if (s.p === 'any1') return (v === WATER || v === LAND) ? { p: 'any2' } : undefined;
    if (s.p === 'any2') return { p: 'any3' };
    if (s.p === 'any3') return { p: 'ok' };
    if (s.p === 's2_land') {
      if (v === WATER) return { p: 'any2' };
      if (v === LAND) return { p: 'v1' };
      return undefined;
    }
    if (s.p === 'v1') return { p: 'v2', first: v };
    if (s.p === 'v2') return rel(s.first, v) ? { p: 'ok' } : undefined;
    return undefined;
  },
  accept: (s) => s.p === 'ok',
}, shape);

const sameIfBothLandSpec = makeEdgeLandSpec((a, b) => a === b);
const closeDepthIfBothLandSpec = makeEdgeLandSpec((a, b) => Math.abs(a - b) <= 1);

const edgeIdentity = orthogonalEdges.flatMap(([u, v]) => [
  new NFA(sameIfBothLandSpec, 'edge_rr', shade.at(u), shade.at(v), rootRow.at(u), rootRow.at(v)),
  new NFA(sameIfBothLandSpec, 'edge_rc', shade.at(u), shade.at(v), rootCol.at(u), rootCol.at(v)),
  new NFA(closeDepthIfBothLandSpec, 'edge_d', shade.at(u), shade.at(v), depth.at(u), depth.at(v)),
]);

// BFS descent NFA over [VS(u), VD(u), VS(w1), VD(w1), ...]:
// Every non-root land cell (VS = LAND, VD >= 2) has an orthogonal land
// neighbour with depth VD - 1. Combined with edge agreement, every land cell
// reaches its unique reading-order root with exact BFS distance VD - 1.
const descentSpec = NFA.encodeSpec({
  startState: { p: 'su' },
  transition: (s, v) => {
    if (s.p === 'su') {
      if (v === WATER) return { p: 'ok' };
      if (v === LAND) return { p: 'du' };
      return undefined;
    }
    if (s.p === 'du') {
      if (v === 1) return { p: 'ok' };
      return { p: 'sw', need: v - 1 };
    }
    if (s.p === 'sw') {
      if (v === WATER) return { p: 'dw', need: s.need, land: false };
      if (v === LAND) return { p: 'dw', need: s.need, land: true };
      return undefined;
    }
    if (s.p === 'dw') {
      if (s.land && v === s.need) return { p: 'ok' };
      return { p: 'sw', need: s.need };
    }
    return s;
  },
  accept: (s) => s.p === 'ok',
}, shape);

const descentConstraints = cells.map((u) => new NFA(
  descentSpec,
  'descent',
  shade.at(u),
  depth.at(u),
  ...graph.neighbours(u).flatMap((w) => [shade.at(w), depth.at(w)]),
));

// In-island digit distinctness over [VR(u), VR(v), VC(u), VC(v), u, v]:
// If u and v share the same non-sentinel root (VR, VC) != (9, 9), they belong
// to the same land island and must carry different digits. Applied to all 2430
// non-peer pairs (row/col/box peers are already distinct by Sudoku rules).
const distinctInIslandSpec = NFA.encodeSpec({
  startState: { p: 'r1' },
  transition: (s, v) => {
    if (s.p === 'r1') return { p: 'r2', r1: v };
    if (s.p === 'r2') return v !== s.r1 ? { p: 'ok' } : { p: 'c1', r9: s.r1 === 9 };
    if (s.p === 'c1') return (s.r9 && v === 9) ? { p: 'ok' } : { p: 'c2', c1: v };
    if (s.p === 'c2') return v !== s.c1 ? { p: 'ok' } : { p: 'd1' };
    if (s.p === 'd1') return { p: 'd2', d1: v };
    if (s.p === 'd2') return v !== s.d1 ? { p: 'ok' } : undefined;
    return s;
  },
  accept: (s) => s.p === 'ok',
}, shape);

const arePeers = (u, v) => {
  const a = parseCellId(u);
  const b = parseCellId(v);
  return a.row === b.row
    || a.col === b.col
    || (Math.floor((a.row - 1) / 3) === Math.floor((b.row - 1) / 3)
      && Math.floor((a.col - 1) / 3) === Math.floor((b.col - 1) / 3));
};

const islandDistinct = cells.flatMap((u, i) => cells.slice(i + 1)
  .filter((v) => !arePeers(u, v))
  .map((v) => new NFA(
    distinctInIslandSpec,
    'island_diff',
    rootRow.at(u),
    rootRow.at(v),
    rootCol.at(u),
    rootCol.at(v),
    u,
    v,
  )));

return [
  shape,
  shade.toVar('Water/Land'),
  rootRow.toVar('Island root row'),
  rootCol.toVar('Island root col'),
  depth.toVar('Island BFS depth'),
  shade.makeReplicate(new Given(shade.at('R1C1'), WATER, LAND)),
  new ConnectedValues('VS', WATER),
  no2x2Water,
  ...noSize1Islands,
  ...noSize2Islands,
  ...arrowConstraints,
  ...cellIdentity,
  ...edgeIdentity,
  ...descentConstraints,
  ...islandDistinct,
];
