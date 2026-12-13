// Title: FEEDING FRIENDSy: Lettuce Experiment!
// Author: Ratfinkz
// Video: https://www.youtube.com/watch?v=X5fGvcke9r4
// Source: https://sudokupad.app/vdnlyzrag0

// Normal 9x9 sudoku (no givens).
// #FRIENDSHIPGOALS: Prof Sears travels from R9C2 to the super-lettuce at R5C3
// along a self-avoiding, non-crossing path without crossing thick blue maze
// walls. He may step orthogonally or diagonally through any open 2x2 corner
// that has no wall edge and no rounded blue wall-spot.
// ONE-WAY DOORS: Each of the 7 purple arrows points from the larger digit to
// the smaller digit and may only be crossed directly in its arrow direction.
// TEST TUBES: Each of the 6 test-tube pairs has a 1:2 digit ratio.
// TRIALS and TRAILS: Box borders divide the path into 1-indexed hitline
// segments (re-entering a box starts a new segment). A cell matching its
// segment position is a hitpoint contributing its value to the segment's hit
// total. Each 3x3 box contains at least one segment, and its clipboard cell
// equals the hit total of every segment in that box.

const MAX_VAL = 11; // 1..9 digits; 10..11 sentinel/zero states on Var layers
const shape = new Shape('9x9', MAX_VAL);
const graph = cellGraph(shape);

const START = 'R9C2'; // Prof Sears underlay
const END = 'R5C3';   // Super-lettuce underlay

// 9 clipboards (tan underlay, one per 3x3 box in box order 1..9).
const CLIPBOARDS = [
  'R1C2', 'R1C6', 'R1C9',
  'R4C3', 'R6C4', 'R6C9',
  'R8C3', 'R8C5', 'R8C8',
];

// 6 test tubes (edge overlays with 1:2 ratio).
const TEST_TUBES = [
  ['R1C8', 'R2C8'],
  ['R3C6', 'R3C7'],
  ['R4C7', 'R4C8'],
  ['R4C9', 'R5C9'],
  ['R6C1', 'R7C1'],
  ['R8C9', 'R9C9'],
];

// 7 purple one-way door chevrons, ordered [base/larger, tip/smaller].
const ONE_WAY_DOORS = [
  ['R1C3', 'R2C3'],
  ['R3C1', 'R3C2'],
  ['R3C4', 'R2C4'],
  ['R3C5', 'R3C4'],
  ['R4C1', 'R4C2'],
  ['R4C4', 'R5C4'],
  ['R5C1', 'R5C2'],
];

// 35 interior thick blue maze wall edges (16 horizontal, 19 vertical).
const WALL_EDGES = [
  ['R1C1', 'R2C1'], ['R1C7', 'R2C7'], ['R3C3', 'R4C3'], ['R3C4', 'R4C4'],
  ['R3C5', 'R4C5'], ['R3C7', 'R4C7'], ['R3C8', 'R4C8'], ['R4C6', 'R5C6'],
  ['R5C1', 'R6C1'], ['R5C2', 'R6C2'], ['R6C8', 'R7C8'], ['R6C9', 'R7C9'],
  ['R7C5', 'R8C5'], ['R7C7', 'R8C7'], ['R8C2', 'R9C2'], ['R8C6', 'R9C6'],
  ['R1C3', 'R1C4'], ['R1C6', 'R1C7'], ['R2C6', 'R2C7'], ['R3C5', 'R3C6'],
  ['R4C2', 'R4C3'], ['R4C5', 'R4C6'], ['R4C6', 'R4C7'], ['R5C8', 'R5C9'],
  ['R6C6', 'R6C7'], ['R6C8', 'R6C9'], ['R7C1', 'R7C2'], ['R7C4', 'R7C5'],
  ['R7C6', 'R7C7'], ['R8C1', 'R8C2'], ['R8C4', 'R8C5'], ['R8C5', 'R8C6'],
  ['R8C7', 'R8C8'], ['R9C2', 'R9C3'], ['R9C7', 'R9C8'],
];

// 6 standalone blue wall-spot circles on interior corners [r, c] (between rows
// r/r+1 and cols c/c+1) not incident to any wall edge.
const STANDALONE_WALL_SPOTS = [
  [1, 2], [1, 4], [1, 8], [2, 2], [2, 7], [6, 3],
];

const edgeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const boxOf = (cell) => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};

const wallSet = new Set(WALL_EDGES.map(([a, b]) => edgeKey(a, b)));

// Any interior corner touched by a wall edge or a standalone wall-spot blocks
// diagonal moves across that 2x2 block.
const blockedCorners = new Set(STANDALONE_WALL_SPOTS.map(([r, c]) => `${r},${c}`));
for (const [a, b] of WALL_EDGES) {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  if (pa.row === pb.row) {
    // Vertical wall between col c and c+1 touches corners (row-1, c) and (row, c).
    const c = Math.min(pa.col, pb.col);
    if (pa.row > 1) blockedCorners.add(`${pa.row - 1},${c}`);
    if (pa.row < 9) blockedCorners.add(`${pa.row},${c}`);
  } else {
    // Horizontal wall between row r and r+1 touches corners (r, col-1) and (r, col).
    const r = Math.min(pa.row, pb.row);
    if (pa.col > 1) blockedCorners.add(`${r},${pa.col - 1}`);
    if (pa.col < 9) blockedCorners.add(`${r},${pa.col}`);
  }
}

const oneWayMap = new Map(ONE_WAY_DOORS.map(([hi, lo]) => [edgeKey(hi, lo), [hi, lo]]));

// Build all legal undirected edges (109 orthogonal + 42 diagonal = 151).
// One-way doors are oriented [high, low] so EDGE_FWD is the sole legal direction.
const orthoEdges = [];
for (const u of graph.cells()) {
  for (const v of graph.neighbours(u)) {
    if (u >= v) continue;
    const key = edgeKey(u, v);
    if (wallSet.has(key)) continue;
    const door = oneWayMap.get(key);
    if (door) {
      orthoEdges.push({ u: door[0], v: door[1], oneWay: true });
    } else {
      orthoEdges.push({ u, v, oneWay: false });
    }
  }
}

const diagEdges = [];
const crossingIndexPairs = [];
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 8; c++) {
    if (blockedCorners.has(`${r},${c}`)) continue;
    const nw = makeCellId(r, c);
    const ne = makeCellId(r, c + 1);
    const sw = makeCellId(r + 1, c);
    const se = makeCellId(r + 1, c + 1);
    const idx1 = orthoEdges.length + diagEdges.length;
    diagEdges.push({ u: nw, v: se, oneWay: false });
    const idx2 = orthoEdges.length + diagEdges.length;
    diagEdges.push({ u: ne, v: sw, oneWay: false });
    crossingIndexPairs.push([idx1 + 1, idx2 + 1]);
  }
}

const rawEdges = [...orthoEdges, ...diagEdges];
const edgeVar = new Var('E', 'edge', rawEdges.length);
const edges = rawEdges.map((e, i) => ({
  ...e,
  id: edgeVar.cell(i + 1),
  sameBox: boxOf(e.u) === boxOf(e.v),
}));
const crossingPairs = crossingIndexPairs.map(([i, j]) => [edgeVar.cell(i), edgeVar.cell(j)]);

// Value codes on auxiliary Var layers:
// VE (edges): 1 = unused, 2 = u -> v, 3 = v -> u
// VP (segPos): 1..9 = position in box segment, 10 = unvisited
// VH (hitSum): 1..9 = running hit total, 10 = visited with total 0, 11 = unvisited
// VA (mod9): 1..9 = (global step % 9) + 1, 10 = unvisited
// VB (mod10): 1..10 = (global step % 10) + 1, 11 = unvisited
// Coprime moduli 9 and 10 (lcm 90 > 81) forbid disconnected cycles.
const EDGE_OFF = 1;
const EDGE_FWD = 2;
const EDGE_REV = 3;
const POS_OFF = 10;
const SUM_ZERO = 10;
const SUM_OFF = 11;
const MOD9_OFF = 10;
const MOD10_OFF = 11;

const segPos = graph.makeOverlay('VP');
const hitSum = graph.makeOverlay('VH');
const mod9 = graph.makeOverlay('VA');
const mod10 = graph.makeOverlay('VB');

const edgeCellIndex = new Map(edgeVar.cells().map((id, idx) => [id, idx]));
const edgeLocator = { parseCellId: id => ({ cellIndex: edgeCellIndex.get(id) }) };
const oneWayEdgeIds = edges.filter(e => e.oneWay).map(e => e.id);
const edgeDomains = [
  new Replicate(
    [new Given(edgeVar.cell(1), EDGE_OFF, EDGE_FWD, EDGE_REV)],
    Replicate.encodeTargetCells(edgeVar.cells(), edgeVar.cell(1), edgeLocator),
    edgeVar.cell(1)
  ),
  ...oneWayEdgeIds.map(id => new Given(id, EDGE_OFF, EDGE_FWD)),
];

// Crossing diagonals at an open 2x2 corner cannot both be used.
const noCrossKey = Pair.fnToKey((a, b) => a === EDGE_OFF || b === EDGE_OFF, shape);
const noCrossings = crossingPairs.map(([e1, e2]) => new Pair(noCrossKey, 'no-cross', e1, e2));

// Tie off-path sentinels across VP, VA, VB (VH off-path is tied inside hitInit).
const posMod9OffKey = Pair.fnToKey((p, a) => (p === POS_OFF) === (a === MOD9_OFF), shape);
const posMod10OffKey = Pair.fnToKey((p, b) => (p === POS_OFF) === (b === MOD10_OFF), shape);
const sentinelTies = graph.cells().flatMap(cell => [
  new Pair(posMod9OffKey, 'pos-mod9-off', segPos.at(cell), mod9.at(cell)),
  new Pair(posMod10OffKey, 'pos-mod10-off', segPos.at(cell), mod10.at(cell)),
]);

// Per-cell in/out-degree NFA over [VP[cell]], [edges where cell is u], [edges where cell is v].
// Only non-empty edge groups are passed so SEGMENT_BREAK always advances roles cleanly.
const degreeSpecCache = new Map();
const getDegreeSpec = (mode, roles) => {
  const key = `${mode}:${roles.join(',')}`;
  if (degreeSpecCache.has(key)) return degreeSpecCache.get(key);
  const lastRole = roles[roles.length - 1];
  const spec = NFA.encodeSpec({
    startState: { phase: 'vis', vis: null, inD: 0, outD: 0 },
    transition: ({ phase, vis, inD, outD }, value) => {
      if (value === SEGMENT_BREAK) {
        if (phase === 'vis') {
          if (vis === null) return undefined;
          return { phase: roles[0], vis, inD, outD };
        }
        if (phase === roles[0] && roles.length === 2) {
          return { phase: roles[1], vis, inD, outD };
        }
        return undefined;
      }
      if (phase === 'vis') {
        if (vis !== null) return undefined;
        const isVis = value !== POS_OFF;
        if ((mode === 'start' || mode === 'end') && !isVis) return undefined;
        return { phase: 'vis', vis: isVis, inD: 0, outD: 0 };
      }
      const addOut = (phase === 'fwd' ? value === EDGE_FWD : value === EDGE_REV) ? 1 : 0;
      const addIn = (phase === 'fwd' ? value === EDGE_REV : value === EDGE_FWD) ? 1 : 0;
      const nextIn = inD + addIn;
      const nextOut = outD + addOut;
      const maxIn = !vis ? 0 : (mode === 'start' ? 0 : 1);
      const maxOut = !vis ? 0 : (mode === 'end' ? 0 : 1);
      if (nextIn > maxIn || nextOut > maxOut) return undefined;
      return { phase, vis, inD: nextIn, outD: nextOut };
    },
    accept: ({ phase, vis, inD, outD }) => {
      if (phase !== lastRole || vis === null) return false;
      if (!vis) return inD === 0 && outD === 0;
      if (mode === 'start') return inD === 0 && outD === 1;
      if (mode === 'end') return inD === 1 && outD === 0;
      return inD === 1 && outD === 1;
    },
  }, shape, { multiSegment: true });
  degreeSpecCache.set(key, spec);
  return spec;
};

const incidentByCell = new Map(graph.cells().map(c => [c, { fwd: [], rev: [] }]));
for (const e of edges) {
  incidentByCell.get(e.u).fwd.push(e.id);
  incidentByCell.get(e.v).rev.push(e.id);
}

const degreeConstraints = graph.cells().map(cell => {
  const mode = cell === START ? 'start' : (cell === END ? 'end' : 'internal');
  const { fwd, rev } = incidentByCell.get(cell);
  const roles = [];
  const segs = [[segPos.at(cell)]];
  if (fwd.length > 0) { roles.push('fwd'); segs.push(fwd); }
  if (rev.length > 0) { roles.push('rev'); segs.push(rev); }
  return new NFA(getDegreeSpec(mode, roles), 'degree', ...segs);
});

// Modular counter advance along each used edge: [VE[e], V[u], V[v]].
// Active edge advances counter by +1 mod M in the edge's direction.
const makeModStepSpec = (mod, offVal) => NFA.encodeSpec({
  startState: { step: 'edge', dir: 0, first: 0 },
  transition: ({ step, dir, first }, value) => {
    if (step === 'edge') {
      if (value === EDGE_OFF) return { step: 'skip', dir: 0, first: 0 };
      if (value === EDGE_FWD || value === EDGE_REV) return { step: 'u', dir: value, first: 0 };
      return undefined;
    }
    if (step === 'skip') return { step: 'skip', dir: 0, first: 0 };
    if (step === 'u') {
      if (value === offVal || value > mod) return undefined;
      return { step: 'v', dir, first: value };
    }
    if (step === 'v') {
      if (value === offVal || value > mod) return undefined;
      const ok = dir === EDGE_FWD
        ? value === (first % mod) + 1
        : first === (value % mod) + 1;
      return ok ? { step: 'done', dir: 0, first: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ step }) => step === 'skip' || step === 'done',
}, shape);

const mod9StepSpec = makeModStepSpec(9, MOD9_OFF);
const mod10StepSpec = makeModStepSpec(10, MOD10_OFF);
const modStepConstraints = edges.flatMap(e => [
  new NFA(mod9StepSpec, 'mod9-step', e.id, mod9.at(e.u), mod9.at(e.v)),
  new NFA(mod10StepSpec, 'mod10-step', e.id, mod10.at(e.u), mod10.at(e.v)),
]);

// Segment position along edges:
// - same-box edge: active step increments VP by +1 (max 9)
// - cross-box edge: active step starts a new segment at VP = 1 in the destination box
const sameBoxPosSpec = NFA.encodeSpec({
  startState: { step: 'edge', dir: 0, first: 0 },
  transition: ({ step, dir, first }, value) => {
    if (step === 'edge') {
      if (value === EDGE_OFF) return { step: 'skip', dir: 0, first: 0 };
      if (value === EDGE_FWD || value === EDGE_REV) return { step: 'u', dir: value, first: 0 };
      return undefined;
    }
    if (step === 'skip') return { step: 'skip', dir: 0, first: 0 };
    if (step === 'u') {
      if (value === POS_OFF || value > 9) return undefined;
      return { step: 'v', dir, first: value };
    }
    if (step === 'v') {
      if (value === POS_OFF || value > 9) return undefined;
      const ok = dir === EDGE_FWD ? value === first + 1 : first === value + 1;
      return ok ? { step: 'done', dir: 0, first: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ step }) => step === 'skip' || step === 'done',
}, shape);

const fwdStartsSegKey = Pair.fnToKey((e, p) => e !== EDGE_FWD || p === 1, shape);
const revStartsSegKey = Pair.fnToKey((e, p) => e !== EDGE_REV || p === 1, shape);

const segPosSteps = edges.flatMap(e => {
  if (e.sameBox) {
    return [new NFA(sameBoxPosSpec, 'seg-pos-step', e.id, segPos.at(e.u), segPos.at(e.v))];
  }
  const out = [new Pair(fwdStartsSegKey, 'seg-start-fwd', e.id, segPos.at(e.v))];
  if (!e.oneWay) out.push(new Pair(revStartsSegKey, 'seg-start-rev', e.id, segPos.at(e.u)));
  return out;
});

// Per-cell hitSum initialization over [VP[cell], cell, VH[cell]]:
// - unvisited (VP = 10) -> VH = 11
// - segment start (VP = 1) -> VH = 1 if digit is 1, else 10 (total 0)
// - continuation (VP = 2..9) -> visited VH (1..10), and at least digit if hit
const hitInitSpec = NFA.encodeSpec({
  startState: { step: 'pos', pos: 0, rule: '' },
  transition: ({ step, pos, rule }, value) => {
    if (step === 'pos') {
      if (value === POS_OFF) return { step: 'digit', pos: POS_OFF, rule: 'off' };
      if (value >= 1 && value <= 9) return { step: 'digit', pos: value, rule: '' };
      return undefined;
    }
    if (step === 'digit') {
      if (value < 1 || value > 9) return undefined;
      if (pos === POS_OFF) return { step: 'sum', pos: 0, rule: 'off' };
      if (pos === 1) return { step: 'sum', pos: 0, rule: value === 1 ? 'eq1' : 'eq0' };
      return { step: 'sum', pos: value === pos ? pos : 0, rule: value === pos ? 'ge' : 'vis' };
    }
    if (step === 'sum') {
      if (rule === 'off') return value === SUM_OFF ? { step: 'done', pos: 0, rule: '' } : undefined;
      if (rule === 'eq1') return value === 1 ? { step: 'done', pos: 0, rule: '' } : undefined;
      if (rule === 'eq0') return value === SUM_ZERO ? { step: 'done', pos: 0, rule: '' } : undefined;
      if (rule === 'ge') return value >= pos && value <= 9 ? { step: 'done', pos: 0, rule: '' } : undefined;
      if (rule === 'vis') return value >= 1 && value <= SUM_ZERO ? { step: 'done', pos: 0, rule: '' } : undefined;
    }
    return undefined;
  },
  accept: ({ step }) => step === 'done',
}, shape);

const hitInits = graph.cells().map(cell =>
  new NFA(hitInitSpec, 'hit-init', segPos.at(cell), cell, hitSum.at(cell))
);

// Same-box hitSum accumulation over [VE[e], VH[from], VP[to], to, VH[to]]:
// When edge is used in triggerDir, VH[to] = VH[from] + (to === VP[to] ? to : 0) <= 9.
const makeHitStepSpec = (triggerDir) => NFA.encodeSpec({
  startState: { step: 'edge', prevSum: 0, pos: 0, need: 0 },
  transition: ({ step, prevSum, pos, need }, value) => {
    if (step === 'edge') {
      if (value !== triggerDir) return { step: 'skip', prevSum: 0, pos: 0, need: 0 };
      return { step: 'prevH', prevSum: 0, pos: 0, need: 0 };
    }
    if (step === 'skip') return { step: 'skip', prevSum: 0, pos: 0, need: 0 };
    if (step === 'prevH') {
      if (value === SUM_OFF) return undefined;
      const sum = value === SUM_ZERO ? 0 : value;
      return { step: 'pos', prevSum: sum, pos: 0, need: 0 };
    }
    if (step === 'pos') {
      if (value < 2 || value > 9) return undefined;
      return { step: 'digit', prevSum, pos: value, need: 0 };
    }
    if (step === 'digit') {
      if (value < 1 || value > 9) return undefined;
      const total = prevSum + (value === pos ? value : 0);
      if (total > 9) return undefined;
      return { step: 'nextH', prevSum: 0, pos: 0, need: total === 0 ? SUM_ZERO : total };
    }
    if (step === 'nextH') {
      return value === need ? { step: 'done', prevSum: 0, pos: 0, need: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ step }) => step === 'skip' || step === 'done',
}, shape);

const hitStepFwdSpec = makeHitStepSpec(EDGE_FWD);
const hitStepRevSpec = makeHitStepSpec(EDGE_REV);

// Cross-box segment end check over [VE[e], VH[from], clipboard(box(from))]:
// When leaving a box across this edge, VH[from] must equal that box's clipboard (1..9).
const makeSegEndSpec = (triggerDir) => NFA.encodeSpec({
  startState: { step: 'edge', total: 0 },
  transition: ({ step, total }, value) => {
    if (step === 'edge') {
      if (value !== triggerDir) return { step: 'skip', total: 0 };
      return { step: 'sum', total: 0 };
    }
    if (step === 'skip') return { step: 'skip', total: 0 };
    if (step === 'sum') {
      if (value < 1 || value > 9) return undefined;
      return { step: 'clip', total: value };
    }
    if (step === 'clip') {
      return value === total ? { step: 'done', total: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ step }) => step === 'skip' || step === 'done',
}, shape);

const segEndFwdSpec = makeSegEndSpec(EDGE_FWD);
const segEndRevSpec = makeSegEndSpec(EDGE_REV);

const hitTransitions = edges.flatMap(e => {
  if (e.sameBox) {
    const out = [
      new NFA(hitStepFwdSpec, 'hit-step-fwd', e.id, hitSum.at(e.u), segPos.at(e.v), e.v, hitSum.at(e.v)),
    ];
    if (!e.oneWay) {
      out.push(
        new NFA(hitStepRevSpec, 'hit-step-rev', e.id, hitSum.at(e.v), segPos.at(e.u), e.u, hitSum.at(e.u))
      );
    }
    return out;
  }
  const out = [
    new NFA(segEndFwdSpec, 'seg-end-fwd', e.id, hitSum.at(e.u), CLIPBOARDS[boxOf(e.u)]),
  ];
  if (!e.oneWay) {
    out.push(
      new NFA(segEndRevSpec, 'seg-end-rev', e.id, hitSum.at(e.v), CLIPBOARDS[boxOf(e.v)])
    );
  }
  return out;
});

// Every 3x3 box contains at least one path segment (so at least one VP = 1).
const boxVisits = segPos.boxes().map(cells => new ContainAtLeast('1', ...cells));

return [
  shape,
  edgeVar,
  segPos.toVar('segPos'),
  hitSum.toVar('hitSum'),
  mod9.toVar('mod9'),
  mod10.toVar('mod10'),

  // Restrict grid digits to 1..9 and Var domains.
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  segPos.makeReplicate(new Given(segPos.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, POS_OFF)),
  mod9.makeReplicate(new Given(mod9.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, MOD9_OFF)),
  ...edgeDomains,

  // Path endpoints: R9C2 starts at segment position 1 and global step 0;
  // R5C3 is visited and ends its Box 4 segment against clipboard R4C3.
  new Given(segPos.at(START), 1),
  new Given(mod9.at(START), 1),
  new Given(mod10.at(START), 1),
  new Given(segPos.at(END), 1, 2, 3, 4, 5, 6, 7, 8, 9),
  new SameValues(2, hitSum.at(END), CLIPBOARDS[boxOf(END)]),

  // Test tubes (1:2) and one-way door inequalities.
  ...TEST_TUBES.map(([a, b]) => new BlackDot(a, b)),
  ...ONE_WAY_DOORS.map(([hi, lo]) => new GreaterThan(hi, lo)),

  // Path structure, non-crossing, cycle prevention, and hitline rules.
  ...noCrossings,
  ...sentinelTies,
  ...degreeConstraints,
  ...modStepConstraints,
  ...segPosSteps,
  ...hitInits,
  ...hitTransitions,
  ...boxVisits,
];
