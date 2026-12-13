// Title: The Arkenstone
// Author: Blobz
// Video: https://www.youtube.com/watch?v=60hq7eiq6TQ
// Source: https://sudokupad.app/blobz/the-arkenstone

// Full encoding of The Arkenstone:
// - Normal 9x9 Sudoku (values 1-9 on the board; Shape uses 0-9 so masked
//   passage values can use 0 as the off-passage sentinel).
// - Cell partition on an 11x11 Var overlay VS (1-cell outer border ring pinned
//   to WALL so ConnectedValues on WALL forces every wall component to reach
//   the grid's edge):
//     1 = WALL (shaded)
//     2 = PATH (Whispering Tunnel cell on the 26-cell path from R9C1 to lair)
//     3 = DEADEND (Whispering Tunnel deadend cell off the main path)
//     4 = LAIR (Dragon Snyder's 2x2 Lair in box 5 containing R5C5)
//     5 = PASSAGE (unbranching Modular Passage from opposite side of lair to R5C9)
// - No 2x2 fully shaded, no 2x2 fully unshaded except the Lair, no 2x2
//   checkerboard (unshaded does not touch itself diagonally).
// - Whispering Tunnels (PATH + DEADEND): connected, starts at R9C1, adjacent
//   tunnel cells differ by >= 5, simple path from R9C1 to lair has 26 cells.
// - Modular Passage (PASSAGE): connected unbranching path starting on the
//   opposite side of the lair from the tunnel entry and ending at R5C9; every
//   consecutive triple has one digit from each of {1,4,7}, {2,5,8}, {3,6,9};
//   total sum of digits along the passage is 45.
// - 17 single-cell cages: each is tunnel or passage; its digit plus modifier
//   equals the number of unshaded cells seen orthogonally (including itself),
//   blocked by walls.

const WALL = 1;
const PATH = 2;
const DEADEND = 3;
const LAIR = 4;
const PASSAGE = 5;

const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);
const ringGraph = cellGraph(11, 11);
const state = ringGraph.makeOverlay('VS');
const stateVar = state.toVar('state');
const masked = graph.makeOverlay('VM');

const vsAt = cell => {
  const { row, col } = parseCellId(cell);
  return stateVar.cell(row + 1, col + 1);
};

// 17 single-cell cages from the drawn puzzle (cell and additive sight modifier).
const cages = [
  ['R4C1', 1],
  ['R2C4', 2],
  ['R1C6', -2],
  ['R2C8', 2],
  ['R8C6', -1],
  ['R8C8', 2],
  ['R6C8', 2],
  ['R2C1', 0],
  ['R6C1', 0],
  ['R6C2', 0],
  ['R9C1', 0],
  ['R9C4', 0],
  ['R3C6', 0],
  ['R3C7', 0],
  ['R7C3', 1],
  ['R5C9', -1],
  ['R7C4', -3],
];
const box5VsSet = new Set(graph.box(5).map(vsAt));

// Outer border ring of the 11x11 VS overlay, pinned to WALL.
const ringBorderCells = ringGraph.cells().filter(cell => {
  const { row, col } = parseCellId(cell);
  return row === 1 || row === 11 || col === 1 || col === 11;
});

// Domain restrictions for the 9x9 board (1-9) and the 11x11 VS layer (1-5).
const boardDomains = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
);

const vsBaseDomain = state.makeReplicate(
  new Given(stateVar.cell(1, 1), WALL, PATH, DEADEND, LAIR, PASSAGE),
);

const ringBorderWall = state.makeReplicate(
  new Given(stateVar.cell(1, 1), WALL),
  state.at(ringBorderCells),
);

const vsPinned = [
  new Given(vsAt('R5C5'), LAIR),
  new Given(vsAt('R9C1'), PATH),
  new Given(vsAt('R5C9'), PASSAGE),
];

// All caged cells are tunnel or passage; LAIR can only appear in box 5.
const vsNarrowing = [
  state.makeReplicate(
    new Given(stateVar.cell(1, 1), PATH, DEADEND, PASSAGE),
    cages.map(([cell]) => vsAt(cell)),
  ),
  state.makeReplicate(
    new Given(stateVar.cell(1, 1), WALL, PATH, DEADEND, PASSAGE),
    state.cells().filter(vs => !box5VsSet.has(vs)),
  ),
];

// Global connectivity on VS:
// - WALL (+ border ring): every wall component touches the grid's edge.
// - [PATH, DEADEND]: Whispering Tunnels form one connected region.
// - PATH (size 26): main tunnel path from R9C1 to lair is 26 cells.
// - PASSAGE: Modular Passage forms one connected region.
const connectivity = [
  new ConnectedValues('VS', WALL),
  new ConnectedValues('VS', [PATH, DEADEND]),
  new ConnectedValues('VS', PATH, 26),
  new ConnectedValues('VS', PASSAGE),
];

// 2x2 shading rules over [NW, NE, SW, SE] on VS:
// Reject all-WALL, all-unshaded (unless all 4 are LAIR), and checkerboards.
// State tracks { len: 0..4, wMask: 4-bit WALL pattern, allLair: boolean }.
const block2x2Spec = NFA.encodeSpec({
  startState: { len: 0, wMask: 0, allLair: true },
  transition: ({ len, wMask, allLair }, v) => {
    if (len >= 4 || v < WALL || v > PASSAGE) return undefined;
    const isWall = v === WALL ? 1 : 0;
    return {
      len: len + 1,
      wMask: (wMask << 1) | isWall,
      allLair: allLair && v === LAIR,
    };
  },
  accept: ({ len, wMask, allLair }) => {
    if (len !== 4) return false;
    if (wMask === 0b1111) return false;
    if (wMask === 0b0000 && !allLair) return false;
    if (wMask === 0b1001 || wMask === 0b0110) return false;
    return true;
  },
}, shape);

const block2x2Targets = [];
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 8; c++) {
    block2x2Targets.push(stateVar.cell(r + 1, c + 1));
  }
}
const shading2x2 = state.makeReplicate(
  new NFA(
    block2x2Spec,
    'shade2x2',
    stateVar.cell(1, 1),
    stateVar.cell(1, 2),
    stateVar.cell(2, 1),
    stateVar.cell(2, 2),
  ),
  block2x2Targets,
);

// Interior orthogonal edge compatibility on VS:
// Tunnels (PATH/DEADEND) and PASSAGE connect only through the Lair; DEADEND
// never touches LAIR (the single tunnel-to-lair step ends PATH).
const vsEdgeKey = Pair.fnToKey((a, b) => {
  if (a < WALL || a > PASSAGE || b < WALL || b > PASSAGE) return false;
  const tunnelA = a === PATH || a === DEADEND;
  const tunnelB = b === PATH || b === DEADEND;
  if ((tunnelA && b === PASSAGE) || (tunnelB && a === PASSAGE)) return false;
  if ((a === DEADEND && b === LAIR) || (b === DEADEND && a === LAIR)) return false;
  return true;
}, shape);

const horizTargets = [];
const vertTargets = [];
for (let r = 1; r <= 9; r++) {
  for (let c = 1; c <= 9; c++) {
    const vs = stateVar.cell(r + 1, c + 1);
    if (c < 9) horizTargets.push(vs);
    if (r < 9) vertTargets.push(vs);
  }
}
const vsEdgeCompat = [
  state.makeReplicate(
    new Pair(vsEdgeKey, 'vsEdgeH', stateVar.cell(1, 1), stateVar.cell(1, 2)),
    horizTargets,
  ),
  state.makeReplicate(
    new Pair(vsEdgeKey, 'vsEdgeV', stateVar.cell(1, 1), stateVar.cell(2, 1)),
    vertTargets,
  ),
];

// Lair placement (4 possible 2x2 blocks in box 5 containing R5C5) and
// opposite-side entry/exit rule.
// Border scan reads [N0, N1, S0, S1, W0, W1, E0, E1] (side = floor(pos / 2)):
// exactly one PATH, one PASSAGE on the opposite side (side ^ 1), six WALLs.
const lairBorderSpec = NFA.encodeSpec({
  startState: { pos: 0, pathSide: null, passSide: null },
  transition: ({ pos, pathSide, passSide }, v) => {
    if (pos >= 8) return undefined;
    const side = pos >> 1;
    if (v === WALL) return { pos: pos + 1, pathSide, passSide };
    if (v === PATH) {
      if (pathSide !== null) return undefined;
      return { pos: pos + 1, pathSide: side, passSide };
    }
    if (v === PASSAGE) {
      if (passSide !== null) return undefined;
      return { pos: pos + 1, pathSide, passSide: side };
    }
    return undefined;
  },
  accept: ({ pos, pathSide, passSide }) => (
    pos === 8 && pathSide !== null && passSide !== null && (pathSide ^ 1) === passSide
  ),
}, shape);

const lairOrigins = [[4, 4], [4, 5], [5, 4], [5, 5]];
const lairPlacement = new Or(lairOrigins.map(([r0, c0]) => {
  const lairCells = [
    makeCellId(r0, c0),
    makeCellId(r0, c0 + 1),
    makeCellId(r0 + 1, c0),
    makeCellId(r0 + 1, c0 + 1),
  ];
  const lairSet = new Set(lairCells);
  const nonLairBox5 = graph.box(5).filter(cell => !lairSet.has(cell));
  const borderCells = [
    // North, South, West, East (pairs aligned with side ^ 1 opposite)
    makeCellId(r0 - 1, c0),
    makeCellId(r0 - 1, c0 + 1),
    makeCellId(r0 + 2, c0),
    makeCellId(r0 + 2, c0 + 1),
    makeCellId(r0, c0 - 1),
    makeCellId(r0 + 1, c0 - 1),
    makeCellId(r0, c0 + 2),
    makeCellId(r0 + 1, c0 + 2),
  ];
  return new And([
    ...lairCells.map(cell => new Given(vsAt(cell), LAIR)),
    ...nonLairBox5.map(cell => new Given(vsAt(cell), WALL, PATH, DEADEND, PASSAGE)),
    new NFA(lairBorderSpec, 'lairBorder', ...borderCells.map(vsAt)),
  ]);
}));

// Simple-path degree rules for PATH (start at R9C1, ends adjacent to LAIR):
// R9C1 has 1 PATH neighbor; every other PATH cell has 2 neighbors in {PATH, LAIR}.
const onePathNbrKey = Pair.fnToKey(
  (a, b) => (a === PATH) !== (b === PATH),
  shape,
);

// Reads [center, up, down, left, right] on VS (border ring is WALL, so all
// 9x9 cells use the same 5-cell template shifted from origin (2,2)).
const pathDegreeSpec = NFA.encodeSpec({
  startState: { phase: 'CENTER' },
  transition: (st, v) => {
    if (v < WALL || v > PASSAGE) return undefined;
    if (st.phase === 'CENTER') {
      return v === PATH ? { phase: 'COUNT', count: 0 } : { phase: 'SKIP' };
    }
    if (st.phase === 'SKIP') return st;
    if (v === PATH || v === LAIR) {
      return st.count < 2 ? { phase: 'COUNT', count: st.count + 1 } : undefined;
    }
    return st;
  },
  accept: st => st.phase === 'SKIP' || (st.phase === 'COUNT' && st.count === 2),
}, shape);

const pathDegOrigin = stateVar.cell(2, 2);
const pathDegreeTargets = graph.cells()
  .filter(cell => cell !== 'R9C1')
  .map(vsAt);

const pathDegree = [
  new Pair(onePathNbrKey, 'tunnelStartDeg', vsAt('R8C1'), vsAt('R9C2')),
  new Replicate(
    [
      new NFA(
        pathDegreeSpec,
        'pathDeg',
        stateVar.cell(2, 2),
        stateVar.cell(1, 2),
        stateVar.cell(3, 2),
        stateVar.cell(2, 1),
        stateVar.cell(2, 3),
      ),
    ],
    Replicate.encodeTargetCells(pathDegreeTargets, pathDegOrigin, state),
    pathDegOrigin,
  ),
];

// Whispering Tunnels digit rule: adjacent tunnel cells (PATH or DEADEND) differ
// by at least 5. Scans [vs(a), vs(b), digit(a), digit(b)].
const whisperEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'VS_A' },
  transition: (st, v) => {
    if (st.phase === 'VS_A') {
      if (v < WALL || v > PASSAGE) return undefined;
      return { phase: 'VS_B', tA: v === PATH || v === DEADEND };
    }
    if (st.phase === 'VS_B') {
      if (v < WALL || v > PASSAGE) return undefined;
      return st.tA && (v === PATH || v === DEADEND)
        ? { phase: 'DIG_A' }
        : { phase: 'SKIP' };
    }
    if (st.phase === 'SKIP') return st;
    if (st.phase === 'DIG_A') {
      return v >= 1 ? { phase: 'DIG_B', dA: v } : undefined;
    }
    if (st.phase === 'DIG_B') {
      return v >= 1 && Math.abs(v - st.dA) >= 5 ? { phase: 'DONE' } : undefined;
    }
    return undefined;
  },
  accept: st => st.phase === 'SKIP' || st.phase === 'DONE',
}, shape);

const interiorEdges = [];
for (const a of graph.cells()) {
  const right = graph.step(a, 0, 1);
  if (right) interiorEdges.push([a, right]);
  const down = graph.step(a, 1, 0);
  if (down) interiorEdges.push([a, down]);
}
const whisperEdges = interiorEdges.map(
  ([a, b]) => new NFA(whisperEdgeSpec, 'whisperEdge', vsAt(a), vsAt(b), a, b),
);

// Modular Passage degree + Modular(3) rule:
// Because PASSAGE is a simple path that never touches itself orthogonally, every
// consecutive triple along the passage is an interior PASSAGE cell together with
// its two PASSAGE neighbors.
// R5C9 has 1 PASSAGE neighbor; for each cell != R5C9, scan
// [vs(c), digit(c), vs(n1), digit(n1), ...]:
// - if vs(c) != PASSAGE, accept;
// - if interior (lair=0), require pass=2 and mod-3 residue bitmask === 7;
// - if adjacent to LAIR (lair=1), require pass=1 and distinct mod-3 residues.
const onePassageNbrSpec = NFA.encodeSpec({
  startState: { count: 0 },
  transition: ({ count }, v) => {
    if (v < WALL || v > PASSAGE) return undefined;
    if (v === PASSAGE) {
      return count < 1 ? { count: count + 1 } : undefined;
    }
    return { count };
  },
  accept: ({ count }) => count === 1,
}, shape);

const passageModSpec = NFA.encodeSpec({
  startState: { phase: 'START' },
  transition: (st, v) => {
    if (st.phase === 'START') {
      if (v < WALL || v > PASSAGE) return undefined;
      return v === PASSAGE ? { phase: 'CENTER_DIGIT' } : { phase: 'SKIP' };
    }
    if (st.phase === 'SKIP') return st;
    if (st.phase === 'CENTER_DIGIT') {
      if (v < 1) return undefined;
      return { phase: 'NBR_STATE', mask: 1 << (v % 3), lair: 0, pass: 0 };
    }
    if (st.phase === 'NBR_STATE') {
      if (v < WALL || v > PASSAGE) return undefined;
      if (v === PASSAGE) {
        if (st.pass >= 2) return undefined;
        return { phase: 'NBR_PASS_DIGIT', mask: st.mask, lair: st.lair, pass: st.pass + 1 };
      }
      if (v === LAIR) {
        if (st.lair >= 1) return undefined;
        return { phase: 'NBR_SKIP_DIGIT', mask: st.mask, lair: 1, pass: st.pass };
      }
      return { phase: 'NBR_SKIP_DIGIT', mask: st.mask, lair: st.lair, pass: st.pass };
    }
    if (st.phase === 'NBR_PASS_DIGIT') {
      if (v < 1) return undefined;
      const bit = 1 << (v % 3);
      if ((st.mask & bit) !== 0) return undefined;
      return { phase: 'NBR_STATE', mask: st.mask | bit, lair: st.lair, pass: st.pass };
    }
    if (st.phase === 'NBR_SKIP_DIGIT') {
      if (v < 1) return undefined;
      return { phase: 'NBR_STATE', mask: st.mask, lair: st.lair, pass: st.pass };
    }
    return undefined;
  },
  accept: st => (
    st.phase === 'SKIP'
    || (st.phase === 'NBR_STATE' && (
      (st.lair === 0 && st.pass === 2 && st.mask === 7)
      || (st.lair === 1 && st.pass === 1)
    ))
  ),
}, shape);

const passageRules = [
  new NFA(
    onePassageNbrSpec,
    'passageEndDeg',
    vsAt('R4C9'),
    vsAt('R6C9'),
    vsAt('R5C8'),
  ),
  ...graph.cells()
    .filter(cell => cell !== 'R5C9')
    .map(cell => new NFA(
      passageModSpec,
      'passageMod',
      vsAt(cell),
      cell,
      ...graph.neighbours(cell).flatMap(n => [vsAt(n), n]),
    )),
];

// Modular Passage sum = 45 via masked digit overlay VM:
// VM(c) = digit(c) if VS(c) === PASSAGE, else 0.
const maskCopySpec = NFA.encodeSpec({
  startState: { phase: 'STATE' },
  transition: (st, v) => {
    if (st.phase === 'STATE') {
      if (v < WALL || v > PASSAGE) return undefined;
      return v === PASSAGE ? { phase: 'COPY' } : { phase: 'ZERO_SKIP' };
    }
    if (st.phase === 'COPY') {
      return v >= 1 ? { phase: 'MATCH', d: v } : undefined;
    }
    if (st.phase === 'MATCH') {
      return v === st.d ? { phase: 'DONE' } : undefined;
    }
    if (st.phase === 'ZERO_SKIP') {
      return v >= 1 ? { phase: 'EXPECT_ZERO' } : undefined;
    }
    if (st.phase === 'EXPECT_ZERO') {
      return v === 0 ? { phase: 'DONE' } : undefined;
    }
    return undefined;
  },
  accept: st => st.phase === 'DONE',
}, shape);

const passageSum = [
  ...graph.cells().map(
    cell => new NFA(maskCopySpec, 'passageMask', vsAt(cell), cell, masked.at(cell)),
  ),
  new Sum(45, ...masked.cells()),
];

// Sightline cages: multi-segment NFA per cage over [cageCell] followed by each
// non-empty orthogonal ray of VS cells outward from cageCell.
// State tracks { target: digit + mod, count: visible unshaded cells (incl. self),
// blocked: whether WALL has been hit on the current ray }.
const sightSpecByMod = new Map();
const getSightSpec = mod => {
  if (!sightSpecByMod.has(mod)) {
    sightSpecByMod.set(mod, NFA.encodeSpec({
      startState: { target: null, count: 1, blocked: false },
      transition: (st, v) => {
        if (v === SEGMENT_BREAK) {
          if (st.target === null) return undefined;
          return { target: st.target, count: st.count, blocked: false };
        }
        if (st.target === null) {
          if (v < 1) return undefined;
          const target = v + mod;
          if (target < 1) return undefined;
          return { target, count: 1, blocked: false };
        }
        if (v < WALL || v > PASSAGE) return undefined;
        if (st.blocked) return st;
        if (v === WALL) return { target: st.target, count: st.count, blocked: true };
        if (st.count >= st.target) return undefined;
        return { target: st.target, count: st.count + 1, blocked: false };
      },
      accept: st => st.target !== null && st.count === st.target,
    }, shape, { multiSegment: true }));
  }
  return sightSpecByMod.get(mod);
};

const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const sightCages = cages.map(([cell, mod]) => {
  const rays = dirs
    .map(([dr, dc]) => graph.ray(cell, dr, dc).slice(1))
    .filter(ray => ray.length > 0)
    .map(ray => ray.map(vsAt));
  return new NFA(getSightSpec(mod), `sight_${cell}`, [cell], ...rays);
});

return [
  shape,
  stateVar,
  masked.toVar('masked'),
  boardDomains,
  vsBaseDomain,
  ringBorderWall,
  ...vsPinned,
  ...vsNarrowing,
  ...connectivity,
  shading2x2,
  ...vsEdgeCompat,
  lairPlacement,
  ...pathDegree,
  ...whisperEdges,
  ...passageRules,
  ...passageSum,
  ...sightCages,
];
