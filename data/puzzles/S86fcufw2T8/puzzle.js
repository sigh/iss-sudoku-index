// Title: Haunted Mansion
// Author: Eccentric Panda
// Video: https://www.youtube.com/watch?v=S86fcufw2T8
// Source: https://sudokupad.app/l01qpi8oc3

// Rules encoded (all stated rules, with the hot-and-cold path rule settled by
// the archived video solve):
// - Chaos construction: divide the 9x9 grid into 9 orthogonally connected
//   9-cell rooms; digits 1-9 appear once each per row, column, and room.
// - Orthogonal non-revisiting path from entry R8C9 to the attic ghost R3C9,
//   visiting all 7 ghosts; the path may cross a room wall only at a door, and
//   doors always lie on room walls.
// - Ghost digits are all different; each ghost's digit counts the cells of its
//   own room visible horizontally and vertically (including itself), blocked by
//   walls.
// - Hot and cold path (path-order monotonicity per the archived video solve):
//   along any in-room path step in a room with a ghost, digits decrease before
//   reaching the ghost and increase after leaving it (including on re-entry),
//   and the ghost always holds the lowest path digit in its room. Ghostless
//   rooms have no temperature restriction.
// - Secret passages: the 6 hole cells pair into 3 distinct same-digit pairs;
//   entering a passage orthogonally teleports immediately to its partner and
//   exits orthogonally.
// - Bats: digits separated by a bat are in a 1:3 ratio.

// Shape widened to 1-10 so base-9 path positions (1..9 x 1..9 = 81 states)
// have value 10 as a clean sentinel for off-path cells and ghostless rooms.
const shape = new Shape('9x9', 10);
const graph = cellGraph(shape);

const NONE = 1;
const DIR_N = 2;
const DIR_S = 3;
const DIR_W = 4;
const DIR_E = 5;
const PORTAL = 6;
const SENTINEL = 10;

const PHASE_NONE = 1;
const PHASE_BEFORE = 2;
const PHASE_AFTER = 3;

// Drawn features from the puzzle artwork:
const START = 'R8C9'; // door icon on right border of R8C9
const END = 'R3C9';   // attic ghost

// 7 ghost overlays (ghost emoji)
const GHOSTS = ['R1C5', 'R3C9', 'R4C1', 'R4C6', 'R5C9', 'R6C1', 'R9C9'];
const GHOST_SET = new Set(GHOSTS);

// 6 secret-passage underlays (hole emoji)
const PASSAGES = ['R1C8', 'R2C5', 'R5C4', 'R7C5', 'R7C9', 'R9C2'];
const PASSAGE_SET = new Set(PASSAGES);

// 9 brown door bars on cell borders
const DOORS = [
  ['R2C4', 'R3C4'],
  ['R3C1', 'R3C2'],
  ['R4C4', 'R4C5'],
  ['R4C6', 'R5C6'],
  ['R5C1', 'R5C2'],
  ['R5C1', 'R6C1'],
  ['R6C7', 'R6C8'],
  ['R7C4', 'R7C5'],
  ['R8C7', 'R9C7'],
];
const DOOR_KEYS = new Set(DOORS.map(([a, b]) => `${a}|${b}`));

// 3 bat overlays on cell borders (1:3 ratio)
const BATS = [
  ['R5C5', 'R5C6'],
  ['R7C7', 'R8C7'],
  ['R8C4', 'R8C5'],
];

// Overlays:
// CC: ChaosConstruction room labels (1..9)
// VI/VO: directed path incoming/outgoing edge code (1=none, 2..5=N/S/W/E, 6=portal)
// VH/VL: base-9 path position 0..80 (1..9 x 1..9), or (10, 10) off-path
// VD/VG/VW: room ghost's digit and (VH, VL) broadcast across its room, or 10 in ghostless rooms
// VT: hot-and-cold phase (1=off-path/ghostless, 2=before room's ghost, 3=at/after room's ghost)
// VP1..VP6: partner index (1..6) for each secret passage
const cc = graph.makeOverlay('CC');
const vi = graph.makeOverlay('VI');
const vo = graph.makeOverlay('VO');
const vh = graph.makeOverlay('VH');
const vl = graph.makeOverlay('VL');
const vd = graph.makeOverlay('VD');
const vg = graph.makeOverlay('VG');
const vw = graph.makeOverlay('VW');
const vt = graph.makeOverlay('VT');

const allCells = graph.cells();
const nonDoorEdges = [];
const allOrthEdges = [];
for (const cell of allCells) {
  const { row, col } = parseCellId(cell);
  if (col < 9) {
    const right = makeCellId(row, col + 1);
    const edge = { u: cell, v: right, dFwd: DIR_E, dRev: DIR_W };
    allOrthEdges.push(edge);
    if (!DOOR_KEYS.has(`${cell}|${right}`)) nonDoorEdges.push(edge);
  }
  if (row < 9) {
    const down = makeCellId(row + 1, col);
    const edge = { u: cell, v: down, dFwd: DIR_S, dRev: DIR_N };
    allOrthEdges.push(edge);
    if (!DOOR_KEYS.has(`${cell}|${down}`)) nonDoorEdges.push(edge);
  }
}

const legalOrthDirs = cell => {
  const { row, col } = parseCellId(cell);
  const dirs = [];
  if (row > 1) dirs.push(DIR_N);
  if (row < 9) dirs.push(DIR_S);
  if (col > 1) dirs.push(DIR_W);
  if (col < 9) dirs.push(DIR_E);
  return dirs;
};

// Restrict playable grid digits back to 1..9 and VT to 1..3.
const gridDigitsDomain = graph.makeReplicate(
  [new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)],
  allCells,
  'R1C1',
);
const vtCells = vt.cells();
const vtDomain = vt.makeReplicate(
  [new Given(vtCells[0], PHASE_NONE, PHASE_BEFORE, PHASE_AFTER)],
  vtCells,
  vtCells[0],
);

// Bats: 1:3 ratio.
const batRatioKey = Pair.fnToKey((a, b) => a === 3 * b || b === 3 * a, shape);
const batConstraints = BATS.map(([a, b]) => new Pair(batRatioKey, 'BatRatio', a, b));

// Doors: always separate two different rooms.
const doorWallConstraints = DOORS.map(([a, b]) => new AllDifferent(cc.at(a), cc.at(b)));

// Ghosts: distinct digits, distinct rooms (entailed by visiting all ghosts with
// each ghost holding the lowest path digit in its room), and orthogonal room vision.
// Multi-segment NFA over [ghost, CC(ghost)] and each outward ray of CC cells:
// counts contiguous cells matching CC(ghost) starting at 1 (itself), stopping at walls.
const ghostVisionSpec = NFA.encodeSpec({
  startState: { phase: 'digit' },
  transition(state, v) {
    if (v === SEGMENT_BREAK) {
      if (state.phase !== 'ray') return undefined;
      return {
        phase: 'ray',
        target: state.target,
        reg: state.reg,
        count: state.count,
        blocked: false,
      };
    }
    if (state.phase === 'digit') {
      return v >= 1 && v <= 9 ? { phase: 'reg', target: v } : undefined;
    }
    if (state.phase === 'reg') {
      return v >= 1 && v <= 9
        ? { phase: 'ray', target: state.target, reg: v, count: 1, blocked: false }
        : undefined;
    }
    if (state.phase === 'ray') {
      if (state.blocked) return state;
      if (v === state.reg) {
        const next = state.count + 1;
        return next <= state.target
          ? { phase: 'ray', target: state.target, reg: state.reg, count: next, blocked: false }
          : undefined;
      }
      return {
        phase: 'ray',
        target: state.target,
        reg: state.reg,
        count: state.count,
        blocked: true,
      };
    }
    return undefined;
  },
  accept: state => state.phase === 'ray' && state.count === state.target,
}, shape, { multiSegment: true });

const ghostRays = cell => [[-1, 0], [1, 0], [0, -1], [0, 1]]
  .map(([dr, dc]) => cc.ray(cc.at(cell), dr, dc).slice(1))
  .filter(ray => ray.length > 0);

const ghostConstraints = [
  new AllDifferent(...GHOSTS),
  new AllDifferent(...cc.at(GHOSTS)),
  ...GHOSTS.map(g => new NFA(ghostVisionSpec, 'GhostVision', [g, cc.at(g)], ...ghostRays(g))),
];

// Secret passage pairing: VP1..VP6 is a fixed-point-free involution on 1..6
// where VP[i] === j+1 iff digit(PASSAGES[i]) === digit(PASSAGES[j]).
const vpVar = new Var('VP', 'passagePartner', 6);
const vpCells = vpVar.cells();
const vpCell = i => vpCells[i];
const passagePairingConstraints = [
  ...PASSAGES.map((_, i) => new Given(
    vpCell(i),
    ...[1, 2, 3, 4, 5, 6].filter(v => v !== i + 1),
  )),
];

const sameDigitPairSpecs = [1, 2, 3, 4, 5, 6].map(jCode => NFA.encodeSpec({
  startState: { phase: 'vp' },
  transition(state, v) {
    if (state.phase === 'vp') return { phase: 'd1', paired: v === jCode };
    if (state.phase === 'd1') return { phase: 'd2', paired: state.paired, d1: v };
    if (state.phase === 'd2') return (v === state.d1) === state.paired ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape));

const teleportDirSpecs = [1, 2, 3, 4, 5, 6].map(jCode => NFA.encodeSpec({
  startState: { phase: 'vp' },
  transition(state, v) {
    if (state.phase === 'vp') return v === jCode ? { phase: 'out' } : { phase: 'skip' };
    if (state.phase === 'skip') return state;
    if (state.phase === 'out') return { phase: 'in', isPortal: v === PORTAL };
    if (state.phase === 'in') return (v === PORTAL) === state.isPortal ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'skip' || state.phase === 'done',
}, shape));

const passagePairRelations = [];
for (let i = 0; i < PASSAGES.length; i++) {
  for (let j = i + 1; j < PASSAGES.length; j++) {
    const iCode = i + 1;
    const jCode = j + 1;
    const involKey = Pair.fnToKey((a, b) => (a === jCode) === (b === iCode), shape);
    passagePairRelations.push(
      new Pair(involKey, 'PassageInvolution', vpCell(i), vpCell(j)),
      new NFA(sameDigitPairSpecs[j], 'PassageSameDigit', vpCell(i), PASSAGES[i], PASSAGES[j]),
      new NFA(teleportDirSpecs[j], 'PassageTeleportFwd', vpCell(i), vo.at(PASSAGES[i]), vi.at(PASSAGES[j])),
      new NFA(teleportDirSpecs[j], 'PassageTeleportRev', vpCell(i), vo.at(PASSAGES[j]), vi.at(PASSAGES[i])),
    );
  }
}

// Local directed path structure on VI/VO:
// - START has VI=NONE, VO in legal orthogonal dirs.
// - END has VO=NONE, VI in legal orthogonal dirs.
// - Other ghosts must be visited orthogonally with VI !== VO.
// - Passages are off-path (NONE, NONE), entered orthogonally and exiting via PORTAL,
//   or entered via PORTAL and exiting orthogonally.
// - All other cells are off-path (NONE, NONE) or in/out orthogonal with VI !== VO.
const regularIoKey = Pair.fnToKey(
  (a, b) => (a === NONE && b === NONE) || (a >= 2 && a <= 5 && b >= 2 && b <= 5 && a !== b),
  shape,
);
const passageIoKey = Pair.fnToKey(
  (a, b) => (a === NONE && b === NONE)
    || (a >= 2 && a <= 5 && b === PORTAL)
    || (a === PORTAL && b >= 2 && b <= 5),
  shape,
);

const pathNodeConstraints = allCells.flatMap(cell => {
  const dirs = legalOrthDirs(cell);
  if (cell === START) {
    return [new Given(vi.at(cell), NONE), new Given(vo.at(cell), ...dirs)];
  }
  if (cell === END) {
    return [new Given(vi.at(cell), ...dirs), new Given(vo.at(cell), NONE)];
  }
  if (GHOST_SET.has(cell)) {
    return [
      new Given(vi.at(cell), ...dirs),
      new Given(vo.at(cell), ...dirs),
      new AllDifferent(vi.at(cell), vo.at(cell)),
    ];
  }
  if (PASSAGE_SET.has(cell)) {
    return [
      new Given(vi.at(cell), NONE, PORTAL, ...dirs),
      new Given(vo.at(cell), NONE, PORTAL, ...dirs),
      new Pair(passageIoKey, 'PassageIO', vi.at(cell), vo.at(cell)),
    ];
  }
  return [
    new Given(vi.at(cell), NONE, ...dirs),
    new Given(vo.at(cell), NONE, ...dirs),
    new Pair(regularIoKey, 'PathIO', vi.at(cell), vo.at(cell)),
  ];
});

// Orthogonal edge agreement: VO(u) points to v iff VI(v) comes from u.
const edgeAgreeKeys = {
  [DIR_N]: Pair.fnToKey((a, b) => (a === DIR_N) === (b === DIR_S), shape),
  [DIR_S]: Pair.fnToKey((a, b) => (a === DIR_S) === (b === DIR_N), shape),
  [DIR_W]: Pair.fnToKey((a, b) => (a === DIR_W) === (b === DIR_E), shape),
  [DIR_E]: Pair.fnToKey((a, b) => (a === DIR_E) === (b === DIR_W), shape),
};
const edgeAgreeConstraints = allOrthEdges.flatMap(({ u, v, dFwd, dRev }) => [
  new Pair(edgeAgreeKeys[dFwd], 'EdgeAgree', vo.at(u), vi.at(v)),
  new Pair(edgeAgreeKeys[dRev], 'EdgeAgree', vo.at(v), vi.at(u)),
]);

// Wall gate: on any non-door edge, using the edge in either direction requires CC(u) === CC(v).
const makeWallGateSpec = (dFwd, dRev) => NFA.encodeSpec({
  startState: { phase: 'u' },
  transition(state, v) {
    if (state.phase === 'u') return { phase: 'v', used: v === dFwd };
    if (state.phase === 'v') return (state.used || v === dRev) ? { phase: 'c1' } : { phase: 'skip' };
    if (state.phase === 'skip') return state;
    if (state.phase === 'c1') return { phase: 'c2', c1: v };
    if (state.phase === 'c2') return v === state.c1 ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'skip' || state.phase === 'done',
}, shape);

const wallGateHSpec = makeWallGateSpec(DIR_E, DIR_W);
const wallGateVSpec = makeWallGateSpec(DIR_S, DIR_N);
const wallGateConstraints = nonDoorEdges.map(({ u, v, dFwd }) => new NFA(
  dFwd === DIR_E ? wallGateHSpec : wallGateVSpec,
  'WallGate',
  vo.at(u),
  vo.at(v),
  cc.at(u),
  cc.at(v),
));

// Base-9 path position (VH, VL): pos = 9*(VH-1) + (VL-1) in 0..80 on-path,
// (10, 10) off-path. Strictly increasing by 1 along every used orthogonal or
// teleport step eliminates all subtours and provides exact path order.
const onPathSentinelKey = Pair.fnToKey((a, b) => (a === NONE) === (b === SENTINEL), shape);
const bothSentinelKey = Pair.fnToKey((a, b) => (a === SENTINEL) === (b === SENTINEL), shape);

const posDomainConstraints = allCells.flatMap(cell => {
  if (cell === START) {
    return [new Given(vh.at(cell), 1), new Given(vl.at(cell), 1)];
  }
  return [
    new Pair(onPathSentinelKey, 'PosOnPath', vi.at(cell), vh.at(cell)),
    new Pair(bothSentinelKey, 'PosSentinelPair', vh.at(cell), vl.at(cell)),
  ];
});

const makeOrthPosStepSpec = dirCode => NFA.encodeSpec({
  startState: { phase: 'dir' },
  transition(state, v) {
    if (state.phase === 'dir') return v === dirCode ? { phase: 'hu' } : { phase: 'skip' };
    if (state.phase === 'skip') return state;
    if (state.phase === 'hu') return v >= 1 && v <= 9 ? { phase: 'lu', hu: v } : undefined;
    if (state.phase === 'lu') {
      if (v < 1 || v > 9) return undefined;
      const nh = v === 9 ? state.hu + 1 : state.hu;
      const nl = v === 9 ? 1 : v + 1;
      return nh <= 9 ? { phase: 'hv', nh, nl } : undefined;
    }
    if (state.phase === 'hv') return v === state.nh ? { phase: 'lv', nl: state.nl } : undefined;
    if (state.phase === 'lv') return v === state.nl ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'skip' || state.phase === 'done',
}, shape);

const orthPosSpecs = {
  [DIR_N]: makeOrthPosStepSpec(DIR_N),
  [DIR_S]: makeOrthPosStepSpec(DIR_S),
  [DIR_W]: makeOrthPosStepSpec(DIR_W),
  [DIR_E]: makeOrthPosStepSpec(DIR_E),
};

const orthPosStepConstraints = allOrthEdges.flatMap(({ u, v, dFwd, dRev }) => [
  new NFA(orthPosSpecs[dFwd], 'OrthPosStep', vo.at(u), vh.at(u), vl.at(u), vh.at(v), vl.at(v)),
  new NFA(orthPosSpecs[dRev], 'OrthPosStep', vo.at(v), vh.at(v), vl.at(v), vh.at(u), vl.at(u)),
]);

const makePortalPosStepSpec = jCode => NFA.encodeSpec({
  startState: { phase: 'vp' },
  transition(state, v) {
    if (state.phase === 'vp') return v === jCode ? { phase: 'dir' } : { phase: 'skip' };
    if (state.phase === 'skip') return state;
    if (state.phase === 'dir') return v === PORTAL ? { phase: 'hu' } : { phase: 'skip' };
    if (state.phase === 'hu') return v >= 1 && v <= 9 ? { phase: 'lu', hu: v } : undefined;
    if (state.phase === 'lu') {
      if (v < 1 || v > 9) return undefined;
      const nh = v === 9 ? state.hu + 1 : state.hu;
      const nl = v === 9 ? 1 : v + 1;
      return nh <= 9 ? { phase: 'hv', nh, nl } : undefined;
    }
    if (state.phase === 'hv') return v === state.nh ? { phase: 'lv', nl: state.nl } : undefined;
    if (state.phase === 'lv') return v === state.nl ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'skip' || state.phase === 'done',
}, shape);

const portalPosSpecs = [1, 2, 3, 4, 5, 6].map(makePortalPosStepSpec);
const portalPosStepConstraints = [];
for (let i = 0; i < PASSAGES.length; i++) {
  for (let j = 0; j < PASSAGES.length; j++) {
    if (i === j) continue;
    portalPosStepConstraints.push(new NFA(
      portalPosSpecs[j],
      'PortalPosStep',
      vpCell(i),
      vo.at(PASSAGES[i]),
      vh.at(PASSAGES[i]),
      vl.at(PASSAGES[i]),
      vh.at(PASSAGES[j]),
      vl.at(PASSAGES[j]),
    ));
  }
}

// Room ghost broadcast (VD = ghost digit, VG = ghost VH, VW = ghost VL):
// Equal across all in-room edges, pinned to each ghost's (digit, VH, VL) at
// ghost cells, and equal to 10 on the exactly 18 cells of the 2 ghostless rooms.
const sameRegionEqualSpec = NFA.encodeSpec({
  startState: { phase: 'c1' },
  transition(state, v) {
    if (state.phase === 'c1') return { phase: 'c2', c1: v };
    if (state.phase === 'c2') return v === state.c1 ? { phase: 'x1' } : { phase: 'skip' };
    if (state.phase === 'skip') return state;
    if (state.phase === 'x1') return { phase: 'x2', x1: v };
    if (state.phase === 'x2') return v === state.x1 ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'skip' || state.phase === 'done',
}, shape);

const ghostlessCountSpec = NFA.encodeSpec({
  startState: { count: 0 },
  transition(state, v) {
    const next = state.count + (v === SENTINEL ? 1 : 0);
    return next <= 18 ? { count: next } : undefined;
  },
  accept: state => state.count === 18,
}, shape);

const roomGhostBroadcastConstraints = [
  ...GHOSTS.flatMap(g => [
    new SameValues(2, vd.at(g), g),
    new SameValues(2, vg.at(g), vh.at(g)),
    new SameValues(2, vw.at(g), vl.at(g)),
  ]),
  ...allCells.flatMap(c => [
    new Pair(bothSentinelKey, 'GhostSentinelDG', vd.at(c), vg.at(c)),
    new Pair(bothSentinelKey, 'GhostSentinelGW', vg.at(c), vw.at(c)),
  ]),
  ...nonDoorEdges.flatMap(({ u, v }) => [
    new NFA(sameRegionEqualSpec, 'BroadcastGhostDigit', cc.at(u), cc.at(v), vd.at(u), vd.at(v)),
    new NFA(sameRegionEqualSpec, 'BroadcastGhostVH', cc.at(u), cc.at(v), vg.at(u), vg.at(v)),
    new NFA(sameRegionEqualSpec, 'BroadcastGhostVL', cc.at(u), cc.at(v), vw.at(u), vw.at(v)),
  ]),
  new NFA(ghostlessCountSpec, 'GhostlessRoomCells', ...vd.cells()),
];

// Ghost holds the lowest path digit in its room.
const startAboveGhostKey = Pair.fnToKey((a, b) => a === SENTINEL || b > a, shape);
const lowestInRoomSpec = NFA.encodeSpec({
  startState: { phase: 'in' },
  transition(state, v) {
    if (state.phase === 'in') return v === NONE ? { phase: 'skip' } : { phase: 'gd' };
    if (state.phase === 'skip') return state;
    if (state.phase === 'gd') return v === SENTINEL ? { phase: 'skip' } : { phase: 'd', gd: v };
    if (state.phase === 'd') return v > state.gd ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'skip' || state.phase === 'done',
}, shape);

const lowestPathDigitConstraints = allCells
  .filter(c => !GHOST_SET.has(c))
  .map(c => (c === START
    ? new Pair(startAboveGhostKey, 'StartAboveGhost', vd.at(c), c)
    : new NFA(lowestInRoomSpec, 'GhostLowestInRoom', vi.at(c), vd.at(c), c)));

// Hot-and-cold phase VT per cell: compares (VH, VL) against room ghost's (VG, VW).
// Cells: [VH, VG, VL, VW, VT].
const phaseSpec = NFA.encodeSpec({
  startState: { phase: 'ph' },
  transition(state, v) {
    if (state.phase === 'ph') {
      return v === SENTINEL ? { phase: 'skip1' } : { phase: 'gh', ph: v };
    }
    if (state.phase === 'skip1') return { phase: 'skip2' };
    if (state.phase === 'skip2') return { phase: 'skip3' };
    if (state.phase === 'skip3') return { phase: 'expect', vt: PHASE_NONE };
    if (state.phase === 'gh') {
      if (v === SENTINEL) return { phase: 'skip2' };
      if (state.ph < v) return { phase: 'decided1', vt: PHASE_BEFORE };
      if (state.ph > v) return { phase: 'decided1', vt: PHASE_AFTER };
      return { phase: 'pl' };
    }
    if (state.phase === 'decided1') return { phase: 'decided2', vt: state.vt };
    if (state.phase === 'decided2') return { phase: 'expect', vt: state.vt };
    if (state.phase === 'pl') return { phase: 'gl', pl: v };
    if (state.phase === 'gl') {
      return { phase: 'expect', vt: state.pl < v ? PHASE_BEFORE : PHASE_AFTER };
    }
    if (state.phase === 'expect') return v === state.vt ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape);

const phaseConstraints = allCells.map(c => new NFA(
  phaseSpec,
  'HotColdPhase',
  vh.at(c),
  vg.at(c),
  vl.at(c),
  vw.at(c),
  vt.at(c),
));

// Hot-and-cold step monotonicity on every non-door directed edge u -> v:
// since non-door used edges stay in one room, VT(u) governs the step direction.
const makeTempStepSpec = dirCode => NFA.encodeSpec({
  startState: { phase: 'dir' },
  transition(state, v) {
    if (state.phase === 'dir') return v === dirCode ? { phase: 'vt' } : { phase: 'skip' };
    if (state.phase === 'skip') return state;
    if (state.phase === 'vt') {
      if (v === PHASE_NONE) return { phase: 'skip' };
      if (v === PHASE_BEFORE) return { phase: 'u', mode: 'dec' };
      if (v === PHASE_AFTER) return { phase: 'u', mode: 'inc' };
      return undefined;
    }
    if (state.phase === 'u') return { phase: 'v', mode: state.mode, u: v };
    if (state.phase === 'v') {
      const ok = state.mode === 'dec' ? v < state.u : v > state.u;
      return ok ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'skip' || state.phase === 'done',
}, shape);

const tempStepSpecs = {
  [DIR_N]: makeTempStepSpec(DIR_N),
  [DIR_S]: makeTempStepSpec(DIR_S),
  [DIR_W]: makeTempStepSpec(DIR_W),
  [DIR_E]: makeTempStepSpec(DIR_E),
};

const hotColdStepConstraints = nonDoorEdges.flatMap(({ u, v, dFwd, dRev }) => [
  new NFA(tempStepSpecs[dFwd], 'HotColdStep', vo.at(u), vt.at(u), u, v),
  new NFA(tempStepSpecs[dRev], 'HotColdStep', vo.at(v), vt.at(v), v, u),
]);

return [
  shape,
  new NoBoxes(),
  new ChaosConstruction(),
  vi.toVar('pathIn'),
  vo.toVar('pathOut'),
  vh.toVar('posHi'),
  vl.toVar('posLo'),
  vd.toVar('roomGhostDigit'),
  vg.toVar('roomGhostPosHi'),
  vw.toVar('roomGhostPosLo'),
  vt.toVar('hotColdPhase'),
  vpVar,
  gridDigitsDomain,
  vtDomain,
  ...batConstraints,
  ...doorWallConstraints,
  ...ghostConstraints,
  ...passagePairingConstraints,
  ...passagePairRelations,
  ...pathNodeConstraints,
  ...edgeAgreeConstraints,
  ...wallGateConstraints,
  ...posDomainConstraints,
  ...orthPosStepConstraints,
  ...portalPosStepConstraints,
  ...roomGhostBroadcastConstraints,
  ...lowestPathDigitConstraints,
  ...phaseConstraints,
  ...hotColdStepConstraints,
];
