// Title: The Puzzle Of The Popular Vote
// Author: Volatility
// Video: https://www.youtube.com/watch?v=8WWaybbLKr8
// Source: https://tinyurl.com/y5ord7hj

// Rules:
// - 12x12 grid partitioned into 12 irregular regions (A-L), with 14 sun and 15
//   moon symbols and no given digits.
// - Star Battle: place two stars in each row, column, and region so that no two
//   stars touch orthogonally or diagonally. Stars may not be placed on sun or
//   moon cells.
// - Moon-or-Sun Loop: draw a single closed orthogonal cell-centre loop passing
//   through each region exactly once and avoiding all stars. Within each
//   region, the loop passes through either all sun cells (and no moon cells) or
//   all moon cells (and no sun cells), visiting at least one symbol cell in
//   every region. Consecutively visited regions alternate between suns and
//   moons.
//
// Board encoding: 12x12 Raw grid with 1=empty, 2=loop, 3=star (stars and loop
// are mutually exclusive). A 23x23 incidence overlay VL (1=off, 2=on) holds
// cell nodes at (2r-1, 2c-1), edge nodes between adjacent cells, and corner
// nodes pinned OFF at (2r, 2c), so parallel adjacent loop strands are allowed
// while ConnectedValues('VL', ON) plus degree 0/2 enforces one simple cycle.
// A 12-cell Var group VR holds each region's chosen symbol role (1=sun, 2=moon).

const EMPTY = 1;
const LOOP = 2;
const STAR = 3;

const OFF = 1;
const ON = 2;

const SUN = 1;
const MOON = 2;

const shape = new Shape('12x12', '1-3', 'Raw');
const graph = cellGraph(shape);

// 12 wall-enclosed regions (A-L) from the 77 internal drawn region borders.
const REGION_ROWS = [
  'BBBHHHHHAAAA',
  'BBBBHHHHLAAA',
  'BBBBBHHLLLAA',
  'CCBBIIFFLAAA',
  'CCCIIIIFFAAA',
  'CCCIIIIFFAAA',
  'CCCJJJJFFDDD',
  'CCCJJJJFFDDD',
  'EEGGJJFFDDDD',
  'EEGGGGGGDDDD',
  'EEEGGGGKKKKK',
  'EEEEEEEKKKKK',
];

// Drawn sun_moon symbols: style 1 (sun, 14 cells) and style 2 (moon, 15 cells).
const SUN_COORDS = [
  [1, 9], [2, 7], [3, 5], [3, 9], [4, 1], [4, 5], [4, 6],
  [6, 12], [7, 11], [9, 6], [10, 2], [10, 5], [10, 9], [12, 10],
];
const MOON_COORDS = [
  [1, 5], [1, 11], [2, 3], [4, 7], [6, 9], [6, 10], [7, 5], [8, 1],
  [8, 10], [9, 7], [9, 12], [10, 4], [11, 3], [11, 9], [11, 11],
];

const regionNames = [...'ABCDEFGHIJKL'];
const regionCells = new Map(regionNames.map(r => [r, []]));
const regionOfCell = new Map();
for (let r = 1; r <= 12; r++) {
  for (let c = 1; c <= 12; c++) {
    const reg = REGION_ROWS[r - 1][c - 1];
    const id = makeCellId(r, c);
    regionCells.get(reg).push(id);
    regionOfCell.set(id, reg);
  }
}

const sunCells = SUN_COORDS.map(([r, c]) => makeCellId(r, c));
const moonCells = MOON_COORDS.map(([r, c]) => makeCellId(r, c));

const regionSuns = new Map(regionNames.map(r => [r, []]));
const regionMoons = new Map(regionNames.map(r => [r, []]));
for (const cell of sunCells) regionSuns.get(regionOfCell.get(cell)).push(cell);
for (const cell of moonCells) regionMoons.get(regionOfCell.get(cell)).push(cell);

// Expanded 23x23 incidence layer for the loop.
const layer = cellGraph('23x23~1-3~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (r, c) => loop.cell(r, c);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};

// Collect all 77 internal region-border edge nodes in VL.
const regionBorderEdges = new Map(regionNames.map(r => [r, []]));
const borderEdges = [];
for (let r = 1; r <= 12; r++) {
  for (let c = 1; c <= 12; c++) {
    const regA = REGION_ROWS[r - 1][c - 1];
    if (c < 12) {
      const regB = REGION_ROWS[r - 1][c];
      if (regA !== regB) {
        const edge = node(2 * r - 1, 2 * c);
        borderEdges.push({ edge, regA, regB });
        regionBorderEdges.get(regA).push(edge);
        regionBorderEdges.get(regB).push(edge);
      }
    }
    if (r < 12) {
      const regB = REGION_ROWS[r][c - 1];
      if (regA !== regB) {
        const edge = node(2 * r, 2 * c - 1);
        borderEdges.push({ edge, regA, regB });
        regionBorderEdges.get(regA).push(edge);
        regionBorderEdges.get(regB).push(edge);
      }
    }
  }
}

// Star Battle: 2 stars per row, column, and region; no stars on symbols; no
// orthogonally or diagonally touching stars (equivalent to <= 1 star per 2x2).
const starRows = graph.rows().map(cells => new ContainExact(`${STAR}_${STAR}`, ...cells));
const starCols = graph.columns().map(cells => new ContainExact(`${STAR}_${STAR}`, ...cells));
const starRegions = regionNames.map(r => new ContainExact(`${STAR}_${STAR}`, ...regionCells.get(r)));
const blockTopLefts = graph.cells().filter(cell => {
  const { row, col } = parseCellId(cell);
  return row < 12 && col < 12;
});
const noTouchingStars = graph.makeReplicate(
  new Regex('[12]*3?[12]*', 'R1C1', 'R1C2', 'R2C1', 'R2C2'), blockTopLefts);
const noStarOnSymbols = [...sunCells, ...moonCells].map(
  cell => new Given(cell, EMPTY, LOOP));

// Loop membership and degree on VL.
// Pair predicate: board cell is LOOP iff its VL cell node is ON.
const onLoopKey = Pair.fnToKey(
  (cellVal, nodeVal) => (cellVal === LOOP) === (nodeVal === ON), shape);
const loopMembership = graph.cells().map(
  cell => new Pair(onLoopKey, 'on-loop', cell, cellNode(cell)));

// Degree NFA over [cellNode, ...incidentEdgeNodes]:
// State { on, used } tracks whether cellNode is ON and counts ON incident edges;
// ON requires exactly 2 used edges, OFF requires 0.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (on === null) return { on: value === ON, used };
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { on, used: nextUsed } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, shape);
// Interior cell nodes (r,c in 2..11) share one 4-neighbour template shifted on VL;
// origin (1,1) maps to (2r-2, 2c-2) so template centre (2,2) lands on (2r-1, 2c-1).
const interiorDegreeTargets = [];
const boundaryDegrees = [];
for (let r = 1; r <= 12; r++) {
  for (let c = 1; c <= 12; c++) {
    if (r >= 2 && r <= 11 && c >= 2 && c <= 11) {
      interiorDegreeTargets.push(node(2 * r - 2, 2 * c - 2));
    } else {
      const vertex = node(2 * r - 1, 2 * c - 1);
      boundaryDegrees.push(new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex)));
    }
  }
}
const interiorDegrees = layer.makeReplicate(
  new NFA(degreeSpec, 'loop-degree', node(2, 2), ...layer.neighbours(node(2, 2))),
  interiorDegreeTargets);
const loopDegrees = [interiorDegrees, ...boundaryDegrees];

const cornerCells = Array.from({ length: 11 }, (_, i) =>
  Array.from({ length: 11 }, (_, j) => node(2 * (i + 1), 2 * (j + 1)))
).flat();
const loopCorners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerCells);

// Single connected loop visits each region once iff each region has 2 ON border edges.
const regionVisits = regionNames.map(
  r => new ContainExact(`${ON}_${ON}`, ...regionBorderEdges.get(r)));

// Region Moon-or-Sun role Vars (VR1..VR12 for A..L).
const roles = new Var('R', 'region role', regionNames.length);
const roleCell = (r) => roles.cells()[regionNames.indexOf(r)];
const roleDomains = regionNames.map(r => {
  const hasSun = regionSuns.get(r).length > 0;
  const hasMoon = regionMoons.get(r).length > 0;
  if (hasSun && hasMoon) return new Given(roleCell(r), SUN, MOON);
  return new Given(roleCell(r), hasSun ? SUN : MOON);
});

// Pair predicates: a sun cell is LOOP iff its region role is SUN (and never STAR);
// a moon cell is LOOP iff its region role is MOON (and never STAR).
const sunVisitKey = Pair.fnToKey(
  (cellVal, role) => cellVal !== STAR && (cellVal === LOOP) === (role === SUN), shape);
const moonVisitKey = Pair.fnToKey(
  (cellVal, role) => cellVal !== STAR && (cellVal === LOOP) === (role === MOON), shape);
const symbolVisits = [
  ...sunCells.map(cell => new Pair(sunVisitKey, 'sun-visit', cell, roleCell(regionOfCell.get(cell)))),
  ...moonCells.map(cell => new Pair(moonVisitKey, 'moon-visit', cell, roleCell(regionOfCell.get(cell)))),
];

// Any used edge between two regions forces their roles to differ.
// Pattern over [edge, roleA, roleB]: edge OFF (1) allows any role pair in {1,2};
// edge ON (2) requires opposite roles (1,2) or (2,1).
const roleAlternation = borderEdges.map(({ edge, regA, regB }) =>
  new Regex('1[12][12]|2(12|21)', edge, roleCell(regA), roleCell(regB)));

return [
  shape,
  loop,
  roles,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  loopCorners,
  ...starRows,
  ...starCols,
  ...starRegions,
  noTouchingStars,
  ...noStarOnSymbols,
  ...loopMembership,
  ...loopDegrees,
  new ConnectedValues('VL', ON),
  ...regionVisits,
  ...roleDomains,
  ...symbolVisits,
  ...roleAlternation,
];
