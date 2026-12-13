// Title: Slitherlink Take Me Home
// Author: Phistomefel
// Video: https://www.youtube.com/watch?v=HJQAUuy2cAg
// Source: https://test.crackingthecryptic.com/sudoku/qQt27GmmF2

// Rules: Draw two closed loops in the 8x8 grid -- a Touching Slitherlink along
// the grid edges and a Country Road from cell centre to cell centre -- neither
// touching or crossing itself. Each printed number is a Touching Slitherlink
// clue (how many separate times the Slitherlink contacts the cell's boundary,
// including corner-only contacts), a Country Road clue (cells visited by the
// Country Road in that cell's Slitherlink-bounded region), or both. The Country
// Road visits each Slitherlink-bounded region exactly once (at least one cell
// per region), and orthogonally adjacent cells not visited by the Country Road
// must lie in the same region. Each region may contain at most one Country Road
// clue and any number of Touching Slitherlink clues. Nothing is omitted.
//
// Because a single non-self-touching edge loop encloses one connected interior
// region (IN) and separates it from every exterior component (OUT_i), no two
// exterior components are orthogonally adjacent; visiting every region exactly
// once therefore holds iff OUT is also a single non-empty connected region
// (touching the outer frame so it is not a hole) and the Country Road crosses
// the Slitherlink exactly twice.
//
// Main 8x8 grid cells hold the Slitherlink side (0 = OUT, 1 = IN). An expanded
// 15x15 binary overlay VL holds the Country Road (odd,odd = cell; odd,even and
// even,odd = edges; even,even = corners pinned 0). Every auxiliary Var is a
// deterministic function of the two loops.

const OUT = 0, IN = 1;
const OFF = 0, ON = 1;
const SIZE = 8;

const shape = new Shape('8x8', '0-1', 'Raw');
const graph = cellGraph(shape);
const gridCells = graph.cells();

// Printed clue numbers transcribed from the 8x8 grid.
const CLUES = [
  ['R1C1', 2], ['R1C2', 1], ['R1C8', 2],
  ['R2C1', 1],
  ['R3C4', 1], ['R3C5', 2],
  ['R4C3', 1], ['R4C6', 1],
  ['R6C3', 4], ['R6C6', 4],
  ['R8C1', 0], ['R8C8', 1],
];

// --- Slitherlink loop on the main 8x8 grid (0 = OUT, 1 = IN) ---
// No checkerboard 2x2 forbids the edge loop from touching itself at a vertex.
const noSelfTouchSpec = NFA.encodeSpec({
  startState: { phase: 'read', i: 0, tl: 0, tr: 0, bl: 0 },
  transition: (st, v) => {
    if (st.phase !== 'read') return undefined;
    if (st.i === 0) return { phase: 'read', i: 1, tl: v, tr: 0, bl: 0 };
    if (st.i === 1) return { phase: 'read', i: 2, tl: st.tl, tr: v, bl: 0 };
    if (st.i === 2) return { phase: 'read', i: 3, tl: st.tl, tr: st.tr, bl: v };
    const isChecker = st.tl === v && st.tr === st.bl && st.tl !== st.tr;
    return isChecker ? undefined : { phase: 'done' };
  },
  accept: st => st.phase === 'done',
}, shape);

const noSelfTouch = graph.makeReplicate(
  new NFA(noSelfTouchSpec, 'no-self-touch', 'R1C1', 'R1C2', 'R2C1', 'R2C2'),
  gridCells.filter(c => graph.step(c, 1, 1) !== null));

// At least one outer-border cell is OUT so the connected OUT region cannot be
// an interior hole enclosed by an annular IN ring.
const borderCells = gridCells.filter(c => {
  const { row, col } = parseCellId(c);
  return row === 1 || row === SIZE || col === 1 || col === SIZE;
});

// --- Country Road loop on the 15x15 expanded overlay VL ---
const crLayer = cellGraph(2 * SIZE - 1, 2 * SIZE - 1).makeOverlay('VL');
const crVar = crLayer.toVar('country road');
const crNode = (row, col) => crVar.cell(row, col);
const crCell = cell => {
  const { row, col } = parseCellId(cell);
  return crNode(2 * row - 1, 2 * col - 1);
};
const crEdgeBetween = (cellA, cellB) => {
  const a = parseCellId(cellA);
  const b = parseCellId(cellB);
  return crNode(a.row + b.row - 1, a.col + b.col - 1);
};

// Even-even nodes are grid vertices between four cells, never used by the loop.
const replicateFrom = (layer, template, origin, targets) => new Replicate(
  [template], Replicate.encodeTargetCells(targets, origin, layer), origin);

const crCornerNodes = [];
for (let r = 2; r < 2 * SIZE - 1; r += 2) {
  for (let c = 2; c < 2 * SIZE - 1; c += 2) {
    crCornerNodes.push(crNode(r, c));
  }
}
const crCorners = replicateFrom(
  crLayer, new Given(crNode(2, 2), OFF), crNode(2, 2), crCornerNodes);

// Every visited cell uses 2 incident edges; every unvisited cell uses 0.
const degreeSpec = NFA.encodeSpec({
  startState: { phase: 'cell', target: 0, used: 0 },
  transition: (st, v) => {
    if (st.phase === 'cell') {
      return { phase: 'edges', target: v === ON ? 2 : 0, used: 0 };
    }
    const next = st.used + v;
    return next <= st.target ? { phase: 'edges', target: st.target, used: next } : undefined;
  },
  accept: st => st.phase === 'edges' && st.used === st.target,
}, shape);

const crDegreeAt = cell => {
  const vertex = crCell(cell);
  return new NFA(degreeSpec, 'cr-degree', vertex, ...crLayer.neighbours(vertex));
};
const crDegrees = [
  // Interior cells (4 incident edges)
  replicateFrom(
    crLayer, crDegreeAt('R2C2'), crCell('R2C2'),
    gridCells.filter(c => {
      const { row, col } = parseCellId(c);
      return row > 1 && row < SIZE && col > 1 && col < SIZE;
    }).map(crCell)),
  // Four straight borders (3 incident edges each)
  replicateFrom(
    crLayer, crDegreeAt('R1C2'), crCell('R1C2'),
    gridCells.filter(c => {
      const { row, col } = parseCellId(c);
      return row === 1 && col > 1 && col < SIZE;
    }).map(crCell)),
  replicateFrom(
    crLayer, crDegreeAt('R8C2'), crCell('R8C2'),
    gridCells.filter(c => {
      const { row, col } = parseCellId(c);
      return row === SIZE && col > 1 && col < SIZE;
    }).map(crCell)),
  replicateFrom(
    crLayer, crDegreeAt('R2C1'), crCell('R2C1'),
    gridCells.filter(c => {
      const { row, col } = parseCellId(c);
      return col === 1 && row > 1 && row < SIZE;
    }).map(crCell)),
  replicateFrom(
    crLayer, crDegreeAt('R2C8'), crCell('R2C8'),
    gridCells.filter(c => {
      const { row, col } = parseCellId(c);
      return col === SIZE && row > 1 && row < SIZE;
    }).map(crCell)),
  // Four board corners (2 incident edges each)
  ...['R1C1', 'R1C8', 'R8C1', 'R8C8'].map(crDegreeAt),
];

// --- Interior cell adjacencies: crossings and unvisited-cell separation ---
const interiorEdges = gridCells.flatMap(a => [[0, 1], [1, 0]].flatMap(([dr, dc]) => {
  const b = graph.step(a, dr, dc);
  return b ? [{ a, b }] : [];
}));

const crossingVar = new Var('X', 'loop crossings', interiorEdges.length);

// Reads [crEdge, sideA, sideB, crossingFlag]: flag = 1 iff crEdge is ON and
// the two cells lie on opposite sides of the Slitherlink.
const crossingSpec = NFA.encodeSpec({
  startState: { phase: 'e', on: false, a: 0, expected: 0 },
  transition: (st, v) => {
    if (st.phase === 'e') return { phase: 'a', on: v === ON, a: 0, expected: 0 };
    if (st.phase === 'a') return { phase: 'b', on: st.on, a: v, expected: 0 };
    if (st.phase === 'b') {
      return { phase: 'flag', on: false, a: 0, expected: st.on && st.a !== v ? 1 : 0 };
    }
    if (st.phase === 'flag') return v === st.expected ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: st => st.phase === 'done',
}, shape);

const crossingFlags = interiorEdges.map(({ a, b }, idx) =>
  new NFA(crossingSpec, 'crossing', crEdgeBetween(a, b), a, b, crossingVar.cell(idx + 1)));

// Reads [sideA, sideB, crA, crB]: if sideA !== sideB, at least one cell is ON.
const gapSpec = NFA.encodeSpec({
  startState: { phase: 'a', a: 0, diff: false, needB: false },
  transition: (st, v) => {
    if (st.phase === 'a') return { phase: 'b', a: v, diff: false, needB: false };
    if (st.phase === 'b') return { phase: 'ca', a: 0, diff: st.a !== v, needB: false };
    if (st.phase === 'ca') return { phase: 'cb', a: 0, diff: false, needB: st.diff && v === OFF };
    if (st.phase === 'cb') return st.needB && v === OFF ? undefined : { phase: 'done' };
    return undefined;
  },
  accept: st => st.phase === 'done',
}, shape);

const unvisitedSeparation = interiorEdges.map(({ a, b }) =>
  new NFA(gapSpec, 'unvisited-gap', a, b, crCell(a), crCell(b)));

// --- Region-scoped Country Road visit indicators (VI for IN, VO for OUT) ---
// Reads [a, b, flag]: flag = 1 iff a === aVal and b === bVal.
const andFlagSpec = (aVal, bVal) => NFA.encodeSpec({
  startState: { phase: 'a', ok: false, expected: 0 },
  transition: (st, v) => {
    if (st.phase === 'a') return { phase: 'b', ok: v === aVal, expected: 0 };
    if (st.phase === 'b') return { phase: 'flag', ok: false, expected: st.ok && v === bVal ? 1 : 0 };
    if (st.phase === 'flag') return v === st.expected ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: st => st.phase === 'done',
}, shape);

const inAndOnSpec = andFlagSpec(IN, ON);
const outAndOnSpec = andFlagSpec(OUT, ON);
const flagAndInSpec = andFlagSpec(1, IN);
const flagAndOutSpec = andFlagSpec(1, OUT);

const inVisitLayer = graph.makeOverlay('VI');
const outVisitLayer = graph.makeOverlay('VO');
const inVisitVar = inVisitLayer.toVar('IN visited');
const outVisitVar = outVisitLayer.toVar('OUT visited');

const visitIndicators = gridCells.flatMap(cell => [
  new NFA(inAndOnSpec, 'in-visit', cell, crCell(cell), inVisitLayer.at(cell)),
  new NFA(outAndOnSpec, 'out-visit', cell, crCell(cell), outVisitLayer.at(cell)),
]);

// --- Dual-role clues (Touching Slitherlink and/or Country Road) ---
// The 9 offsets of a cell's 3x3 neighbourhood: C, N, E, S, W, NW, NE, SE, SW.
// Off-board cells are fixed OUT (0). For a simple edge loop, the number of
// boundary touch components of L intersecting the cell's 4-edge perimeter is
// 1 if all 4 edges are on L, else (# visited corners) - (# edges on L).
const NBR_OFFSETS = [
  [0, 0], [-1, 0], [0, 1], [1, 0], [0, -1],
  [-1, -1], [-1, 1], [1, 1], [1, -1],
];

const touchCountFromMask = vals => {
  const [c, n, e, s, w, nw, ne, se, sw] = vals;
  const edgeCount = (c !== n) + (c !== e) + (c !== s) + (c !== w);
  if (edgeCount === 4) return 1;
  const vTL = !(c === nw && c === n && c === w) ? 1 : 0;
  const vTR = !(c === n && c === ne && c === e) ? 1 : 0;
  const vBR = !(c === e && c === se && c === s) ? 1 : 0;
  const vBL = !(c === w && c === sw && c === s) ? 1 : 0;
  return vTL + vTR + vBR + vBL - edgeCount;
};

// Reads the on-board cells of a clue's 3x3 neighbourhood followed by a 0/1 flag
// VF that is 0 when the Touching Slitherlink count matches `target` and 1 when
// it fails (so the clue must act as a Country Road clue for its region).
const touchFailSpec = (onBoardIndices, target) => {
  const k = onBoardIndices.length;
  return NFA.encodeSpec({
    startState: { phase: 'read', i: 0, bits: 0 },
    transition: (st, v) => {
      if (st.phase === 'read') {
        const nextBits = st.bits | (v << st.i);
        if (st.i + 1 < k) return { phase: 'read', i: st.i + 1, bits: nextBits };
        const vals = Array(9).fill(OUT);
        for (let j = 0; j < k; j++) vals[onBoardIndices[j]] = (nextBits >> j) & 1;
        return { phase: 'flag', expected: touchCountFromMask(vals) === target ? 0 : 1 };
      }
      if (st.phase === 'flag') return v === st.expected ? { phase: 'done' } : undefined;
      return undefined;
    },
    accept: st => st.phase === 'done',
  }, shape);
};

// A clue whose Touching Slitherlink condition fails must be a Country Road clue
// in its region. Any clue satisfying both may act as a Slitherlink clue without
// using its region's single Country Road clue slot, so a valid role assignment
// exists iff every failing clue matches its region's Country Road count and at
// most one clue fails per region.
const failVar = new Var('F', 'slitherlink clue failed', CLUES.length);
const failInVar = new Var('FI', 'IN country road clue', CLUES.length);
const failOutVar = new Var('FO', 'OUT country road clue', CLUES.length);

const inVisitCells = inVisitLayer.at(gridCells);
const outVisitCells = outVisitLayer.at(gridCells);

const clueConstraints = CLUES.flatMap(([cell, target], idx) => {
  const onBoardIndices = [];
  const nbrCells = [];
  for (let j = 0; j < NBR_OFFSETS.length; j++) {
    const [dr, dc] = NBR_OFFSETS[j];
    const nbr = graph.step(cell, dr, dc);
    if (nbr !== null) {
      onBoardIndices.push(j);
      nbrCells.push(nbr);
    }
  }
  const fCell = failVar.cell(idx + 1);
  const fiCell = failInVar.cell(idx + 1);
  const foCell = failOutVar.cell(idx + 1);
  return [
    new NFA(touchFailSpec(onBoardIndices, target), 'touch-clue', ...nbrCells, fCell),
    new NFA(flagAndInSpec, 'cr-in-flag', fCell, cell, fiCell),
    new NFA(flagAndOutSpec, 'cr-out-flag', fCell, cell, foCell),
    new Or([new Given(fiCell, 0), new Sum(target, ...inVisitCells)]),
    new Or([new Given(foCell, 0), new Sum(target, ...outVisitCells)]),
  ];
});

// Counts 1s across a region's Country Road clue flags, accepting at most 1.
const atMostOneSpec = NFA.encodeSpec({
  startState: { phase: 'count', count: 0 },
  transition: (st, v) => {
    const next = st.count + v;
    return next <= 1 ? { phase: 'count', count: next } : undefined;
  },
  accept: () => true,
}, shape);

const maxOneCrCluePerRegion = [
  new NFA(atMostOneSpec, 'max-one-cr-in',
    ...CLUES.map((_, i) => failInVar.cell(i + 1))),
  new NFA(atMostOneSpec, 'max-one-cr-out',
    ...CLUES.map((_, i) => failOutVar.cell(i + 1))),
];

return [
  shape,
  crVar,
  crossingVar,
  inVisitVar,
  outVisitVar,
  failVar,
  failInVar,
  failOutVar,
  new ConnectedValues('', IN),
  new ConnectedValues('', OUT),
  new ContainAtLeast(OUT, ...borderCells),
  noSelfTouch,
  crCorners,
  ...crDegrees,
  new ConnectedValues('VL', ON),
  ...crossingFlags,
  new Sum(2, ...interiorEdges.map((_, i) => crossingVar.cell(i + 1))),
  ...unvisitedSeparation,
  ...visitIndicators,
  ...clueConstraints,
  ...maxOneCrCluePerRegion,
];
