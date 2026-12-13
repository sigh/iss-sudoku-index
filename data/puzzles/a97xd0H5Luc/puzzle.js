// Title: FEEDING FRIENDSy: A Byte to Eat
// Author: Scojo
// Video: https://www.youtube.com/watch?v=a97xd0H5Luc
// Source: https://sudokupad.app/hba1a9t660

// Rules:
// - Normal 9x9 sudoku rules (digits 1-9 in each row, column, and 3x3 box).
// - Maze path (#FRIENDSHIPGOALS): simple non-crossing directed path from Scobot
//   (R9C1) to the battery (R5C2) using orthogonal moves (not across thick maze
//   walls) or diagonal moves across unobstructed 2x2 corners (not through any
//   wall corner or rounded wall end).
// - One-way doors (purple arrows): an arrow points to the smaller of the two
//   digits it separates; direct orthogonal path traversal across a purple arrow
//   must follow the arrow direction (reversals along the robot line are
//   restricted at box borders by the explicit "not even by reversing back along
//   the path" clause below).
// - Gears: digits separated by a gear have a 1:2 ratio (negative constraint
//   does not apply).
// - Robot line (Trials and Trails) + Box non-re-entry: starting at R9C1 and
//   ending at R5C2, Scobot inspects his current digit d and moves d cells
//   forwards or backwards along the path (without overshooting or reversing
//   mid-move), inspecting every path cell once and finishing at R5C2 (whose
//   digit is not inspected). Scobot may never re-enter a 3x3 box once he has
//   left it, not even by reversing back along the path, so each visited box
//   forms one contiguous path segment whose cells are all inspected before
//   jumping into the next box.

// 0-9 alphabet: board cells hold digits 1-9; auxiliary layers use 0 for off-path / unused.
const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);

const boardDomain = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)
);

const START = 'R9C1';
const END = 'R5C2';
const START_BOX = 7;
const END_BOX = 4;

// Gears (15 edges) from drawn gear icons on cell borders.
const GEARS = [
  ['R1C1', 'R1C2'], ['R3C2', 'R3C3'], ['R3C3', 'R4C3'], ['R4C1', 'R5C1'],
  ['R4C3', 'R5C3'], ['R6C4', 'R6C5'], ['R5C5', 'R6C5'], ['R5C6', 'R6C6'],
  ['R3C5', 'R4C5'], ['R3C4', 'R3C5'], ['R1C7', 'R2C7'], ['R6C8', 'R7C8'],
  ['R7C8', 'R7C9'], ['R7C6', 'R8C6'], ['R8C6', 'R9C6'],
];

// Purple one-way arrows (4 edges, [from/larger, to/smaller]) from drawn purple chevrons.
const ARROWS = [
  ['R2C8', 'R3C8'],
  ['R7C7', 'R7C8'],
  ['R9C9', 'R9C8'],
  ['R9C3', 'R9C2'],
];

// Thick maze walls (18 horizontal edges between (r,c)-(r+1,c), 21 vertical edges
// between (r,c)-(r,c+1)) from drawn thick steel-blue wall segments.
const H_WALLS = new Set([
  '1,4', '1,8', '2,5', '3,4', '3,6', '3,7', '4,6', '4,7', '5,2',
  '5,3', '6,1', '6,2', '6,3', '6,4', '7,4', '7,5', '8,3', '8,4',
]);
const V_WALLS = new Set([
  '1,2', '1,5', '2,1', '2,2', '2,7', '3,5', '4,2', '4,4', '4,8',
  '5,3', '5,4', '5,5', '5,8', '6,6', '6,8', '7,1', '7,5', '7,6',
  '8,2', '8,6', '8,7',
]);

// 8 compass directions: 1=N, 2=NE, 3=E, 4=SE, 5=S, 6=SW, 7=W, 8=NW.
// 0 = off-path; 9 = terminal sentinel (START in VI, END in VO).
const DIRS = [
  { id: 1, dr: -1, dc: 0, opp: 5 },
  { id: 2, dr: -1, dc: 1, opp: 6 },
  { id: 3, dr: 0, dc: 1, opp: 7 },
  { id: 4, dr: 1, dc: 1, opp: 8 },
  { id: 5, dr: 1, dc: 0, opp: 1 },
  { id: 6, dr: 1, dc: -1, opp: 2 },
  { id: 7, dr: 0, dc: -1, opp: 3 },
  { id: 8, dr: -1, dc: -1, opp: 4 },
];

const forbiddenArrowStep = new Set(ARROWS.map(([a, b]) => `${b}->${a}`));

const isCornerOpen = (r, c) =>
  !H_WALLS.has(`${r},${c}`) && !H_WALLS.has(`${r},${c + 1}`) &&
  !V_WALLS.has(`${r},${c}`) && !V_WALLS.has(`${r + 1},${c}`);

const canStep = (u, d) => {
  const v = graph.step(u, d.dr, d.dc);
  if (!v) return false;
  if (forbiddenArrowStep.has(`${u}->${v}`)) return false;
  const p = parseCellId(u);
  const q = parseCellId(v);
  if (d.dr === 0) return !V_WALLS.has(`${p.row},${Math.min(p.col, q.col)}`);
  if (d.dc === 0) return !H_WALLS.has(`${Math.min(p.row, q.row)},${p.col}`);
  return isCornerOpen(Math.min(p.row, q.row), Math.min(p.col, q.col));
};

const boxIndexOf = (cell) => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3) + 1;
};

// Auxiliary overlays (81 cells each) and per-box Vars (9 cells each):
// - VO: outgoing step direction (0=off, 1..8=dir, 9=END at R5C2)
// - VI: incoming step direction (0=off, 1..8=dir, 9=START at R9C1)
// - VP: 1-based path position within the cell's 3x3 box (0=off)
// - VT: 1-based robot-line inspection order within the cell's 3x3 box (0=off)
// - VB: 1-based visit order of each 3x3 box along the path (0=unvisited)
// - VN: number of path cells inside each 3x3 box (0=unvisited)
// - VE: box-local path position VP of the first inspected cell (VT=1) in box b
// - VX: carry-over distance VP[u_out]+D[u_out]-VN[b] leaving box b into next box
const vo = graph.makeOverlay('VO');
const vi = graph.makeOverlay('VI');
const vp = graph.makeOverlay('VP');
const vt = graph.makeOverlay('VT');
const voVar = vo.toVar('outDir');
const viVar = vi.toVar('inDir');
const vpVar = vp.toVar('boxPos');
const vtVar = vt.toVar('boxTime');
const vbVar = new Var('B', 'boxOrder', 9);
const vnVar = new Var('N', 'boxLen', 9);
const veVar = new Var('E', 'boxEntry', 9);
const vxVar = new Var('X', 'boxExit', 9);

const boxes = graph.boxes();
const allCells = graph.cells();

// Precompute legal directed edges (u -> v with dir) and per-cell legal in/out dirs.
const legalEdges = allCells.flatMap((u) =>
  DIRS.filter((d) => canStep(u, d)).map((d) => ({
    u,
    v: graph.step(u, d.dr, d.dc),
    dir: d.id,
    opp: d.opp,
    b1: boxIndexOf(u),
    b2: boxIndexOf(graph.step(u, d.dr, d.dc)),
  }))
);

const outDirsByCell = new Map(allCells.map((c) => [c, []]));
const inDirsByCell = new Map(allCells.map((c) => [c, []]));
for (const e of legalEdges) {
  outDirsByCell.get(e.u).push(e.dir);
  inDirsByCell.get(e.v).push(e.opp);
}

// Pair keys (0-9 alphabet):
const bothZeroKey = Pair.fnToKey((a, b) => (a === 0) === (b === 0), shape);
const diffNonZeroKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a !== b, shape);
const edgeAgreeKey = Object.fromEntries(
  DIRS.map((d) => [d.id, Pair.fnToKey((o, i) => (o === d.id) === (i === d.opp), shape)])
);
const dirImpliesOneKey = Object.fromEntries(
  DIRS.map((d) => [d.id, Pair.fnToKey((o, p) => o !== d.id || p === 1, shape)])
);

// NFA specs:
// 1. countPosSpec: [VN[b], X1..X9] -> every non-zero Xi <= VN[b] and count(Xi > 0) === VN[b].
const countPosSpec = NFA.encodeSpec({
  startState: { phase: 'len', n: 0, count: 0 },
  transition: ({ phase, n, count }, v) => {
    if (phase === 'len') return { phase: 'scan', n: v, count: 0 };
    if (v === 0) return { phase: 'scan', n, count };
    if (v > n || count + 1 > n) return undefined;
    return { phase: 'scan', n, count: count + 1 };
  },
  accept: ({ phase, n, count }) => phase === 'scan' && count === n,
}, shape);

// 2. incIfDirSpec[dir]: [flag, a, b] -> if flag === dir then a in 1..8 and b === a + 1.
const incIfDirSpec = Object.fromEntries(
  DIRS.map((d) => [
    d.id,
    NFA.encodeSpec({
      startState: { phase: 'f', val: 0 },
      transition: ({ phase, val }, v) => {
        if (phase === 'ok') return { phase: 'ok', val: 0 };
        if (phase === 'f') return v === d.id ? { phase: 'a', val: 0 } : { phase: 'ok', val: 0 };
        if (phase === 'a') return v >= 1 && v <= 8 ? { phase: 'b', val: v } : undefined;
        return v === val + 1 ? { phase: 'ok', val: 0 } : undefined;
      },
      accept: ({ phase }) => phase === 'ok',
    }, shape),
  ])
);

// 3. eqIfValSpec[trigger]: [flag, a, b] -> if flag === trigger then a >= 1 and b === a.
const eqIfValSpec = Object.fromEntries(
  DIRS.map((d) => [
    d.id,
    NFA.encodeSpec({
      startState: { phase: 'f', val: 0 },
      transition: ({ phase, val }, v) => {
        if (phase === 'ok') return { phase: 'ok', val: 0 };
        if (phase === 'f') return v === d.id ? { phase: 'a', val: 0 } : { phase: 'ok', val: 0 };
        if (phase === 'a') return v >= 1 ? { phase: 'b', val: v } : undefined;
        return v === val ? { phase: 'ok', val: 0 } : undefined;
      },
      accept: ({ phase }) => phase === 'ok',
    }, shape),
  ])
);

// 4. noCrossSpec: [VO[nw], VO[se], VO[ne], VO[sw]] -> reject if both crossing diagonals are used.
const noCrossSpec = NFA.encodeSpec({
  startState: { phase: 'nw', d1: false },
  transition: ({ phase, d1 }, v) => {
    if (phase === 'nw') return { phase: 'se', d1: v === 4 };
    if (phase === 'se') return { phase: 'ne', d1: d1 || v === 8 };
    if (phase === 'ne') return d1 && v === 6 ? undefined : { phase: 'sw', d1 };
    if (phase === 'sw') return d1 && v === 2 ? undefined : { phase: 'done', d1: false };
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

// 5. robotStepSpec: [VT[u], VT[v], VP[u], VP[v], D[u]] ->
//    if VT[u] in 1..8 and VT[v] === VT[u] + 1, then |VP[v] - VP[u]| === D[u].
const robotStepSpec = NFA.encodeSpec({
  startState: { phase: 't1', val: 0 },
  transition: ({ phase, val }, v) => {
    if (phase === 'ok') return { phase: 'ok', val: 0 };
    if (phase === 't1') return v >= 1 && v <= 8 ? { phase: 't2', val: v } : { phase: 'ok', val: 0 };
    if (phase === 't2') return v === val + 1 ? { phase: 'p1', val: 0 } : { phase: 'ok', val: 0 };
    if (phase === 'p1') return v >= 1 ? { phase: 'p2', val: v } : undefined;
    if (phase === 'p2') return v >= 1 && v !== val ? { phase: 'd', val: Math.abs(v - val) } : undefined;
    return v === val ? { phase: 'ok', val: 0 } : undefined;
  },
  accept: ({ phase }) => phase === 'ok',
}, shape);

// 6. exitCarrySpec: [VN[b], VT[u], VP[u], D[u], VX[b]] ->
//    if VN[b] > 0 and VT[u] === VN[b], then VX[b] === VP[u] + D[u] - VN[b] (in 1..9).
const exitCarrySpec = NFA.encodeSpec({
  startState: { phase: 'n', val: 0 },
  transition: ({ phase, val }, v) => {
    if (phase === 'ok') return { phase: 'ok', val: 0 };
    if (phase === 'n') return v >= 1 ? { phase: 't', val: v } : { phase: 'ok', val: 0 };
    if (phase === 't') return v === val ? { phase: 'p', val } : { phase: 'ok', val: 0 };
    if (phase === 'p') return v >= 1 && v <= val ? { phase: 'd', val: val - v } : undefined;
    if (phase === 'd') {
      const carry = v - val;
      return carry >= 1 && carry <= 9 ? { phase: 'x', val: carry } : undefined;
    }
    return v === val ? { phase: 'ok', val: 0 } : undefined;
  },
  accept: ({ phase }) => phase === 'ok',
}, shape);

// Gear and one-way arrow digit constraints.
const gearConstraints = GEARS.map(([a, b]) => new BlackDot(a, b));
const arrowDigitConstraints = ARROWS.map(([hi, lo]) => new GreaterThan(hi, lo));

// Per-cell domains and zero-alignment between VO, VI, VP, VT.
const dirDomains = allCells.flatMap((c) => {
  const voDomain = c === END ? [9]
    : c === START ? outDirsByCell.get(c)
    : [0, ...outDirsByCell.get(c)];
  const viDomain = c === START ? [9]
    : c === END ? inDirsByCell.get(c)
    : [0, ...inDirsByCell.get(c)];
  return [
    new Given(vo.at(c), ...voDomain),
    new Given(vi.at(c), ...viDomain),
    new Pair(bothZeroKey, 'onPathIO', vo.at(c), vi.at(c)),
    new Pair(bothZeroKey, 'onPathOP', vo.at(c), vp.at(c)),
    new Pair(bothZeroKey, 'onPathPT', vp.at(c), vt.at(c)),
  ];
});

// Directed edge agreement and (VB, VP) progression.
const edgeConstraints = legalEdges.flatMap(({ u, v, dir, b1, b2 }) => {
  const agree = new Pair(edgeAgreeKey[dir], 'edgeAgree', vo.at(u), vi.at(v));
  if (b1 === b2) {
    return [
      agree,
      new NFA(incIfDirSpec[dir], 'stepSameBox', vo.at(u), vp.at(u), vp.at(v)),
    ];
  }
  return [
    agree,
    new NFA(eqIfValSpec[dir], 'exitBoxPos', vo.at(u), vp.at(u), vnVar.cell(b1)),
    new Pair(dirImpliesOneKey[dir], 'enterBoxPos', vo.at(u), vp.at(v)),
    new NFA(incIfDirSpec[dir], 'stepBoxOrder', vo.at(u), vbVar.cell(b1), vbVar.cell(b2)),
    new NFA(eqIfValSpec[dir], 'boxCarryLink', vo.at(u), vxVar.cell(b1), veVar.cell(b2)),
  ];
});

// Diagonal non-crossing at the 12 open 2x2 corners.
const openCorners = [];
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 8; c++) {
    if (isCornerOpen(r, c)) openCorners.push([r, c]);
  }
}
const noCrossConstraints = openCorners.map(([r, c]) =>
  new NFA(
    noCrossSpec,
    'noCross',
    voVar.cell(r, c),
    voVar.cell(r + 1, c + 1),
    voVar.cell(r, c + 1),
    voVar.cell(r + 1, c)
  )
);

// Endpoint boundary conditions on box/position/time layers.
const endpointConstraints = [
  new Given(vbVar.cell(START_BOX), 1),
  new Given(veVar.cell(START_BOX), 1),
  new Given(vp.at(START), 1),
  new Given(vt.at(START), 1),
  new Given(vxVar.cell(END_BOX), 0),
  new SameValues(vp.at(END), vnVar.cell(END_BOX)),
  new SameValues(vt.at(END), vnVar.cell(END_BOX)),
];

// Pairwise distinctness of non-zero VT values within each 3x3 box, stamped across all 9 boxes.
const vtBox1Pairs = boxes[0].flatMap((u, i) =>
  boxes[0].slice(i + 1).map((v) =>
    new Pair(diffNonZeroKey, 'vtDistinct', vt.at(u), vt.at(v))
  )
);
const vtDistinctReplicate = vt.makeReplicate(
  vtBox1Pairs,
  boxes.map((b) => vt.at(b[0]))
);

// Per-box path count, VT bijection, entry/exit links, and intra-box robot jumps.
const boxConstraints = boxes.flatMap((boxCells, idx) => {
  const b = idx + 1;
  const vn = vnVar.cell(b);
  const vb = vbVar.cell(b);
  const ve = veVar.cell(b);
  const vx = vxVar.cell(b);

  const boxMeta = [
    new Pair(bothZeroKey, 'boxVisited', vb, vn),
    new Pair(bothZeroKey, 'boxEntryZero', vn, ve),
    ...(b !== END_BOX ? [new Pair(bothZeroKey, 'boxExitZero', vn, vx)] : []),
    new NFA(countPosSpec, 'boxPosCount', vn, ...vp.at(boxCells)),
    new NFA(countPosSpec, 'boxTimeCount', vn, ...vt.at(boxCells)),
  ];

  // Entry link: VT[u] === 1 => VE[b] === VP[u].
  const entryLinks = boxCells.map((u) =>
    new NFA(eqIfValSpec[1], 'boxEntry', vt.at(u), vp.at(u), ve)
  );

  // Exit carry-over link (for non-final boxes): VT[u] === VN[b] => VX[b] === VP[u] + D[u] - VN[b].
  const exitLinks = b === END_BOX ? [] : boxCells.map((u) =>
    new NFA(exitCarrySpec, 'boxExit', vn, vt.at(u), vp.at(u), u, vx)
  );

  // Intra-box robot-line jumps: VT[v] === VT[u] + 1 => |VP[v] - VP[u]| === D[u].
  const robotSteps = boxCells.flatMap((u) =>
    boxCells.filter((v) => v !== u).map((v) =>
      new NFA(robotStepSpec, 'robotStep', vt.at(u), vt.at(v), vp.at(u), vp.at(v), u)
    )
  );

  return [...boxMeta, ...entryLinks, ...exitLinks, ...robotSteps];
});

return [
  shape,
  boardDomain,
  voVar,
  viVar,
  vpVar,
  vtVar,
  vbVar,
  vnVar,
  veVar,
  vxVar,
  ...gearConstraints,
  ...arrowDigitConstraints,
  ...dirDomains,
  ...edgeConstraints,
  ...noCrossConstraints,
  ...endpointConstraints,
  vtDistinctReplicate,
  ...boxConstraints,
];
