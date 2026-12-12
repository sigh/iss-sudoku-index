// Title: FEEDING FRIENDSy: Donut Panic
// Author: ViKingPrime & heliopolix
// Video: https://www.youtube.com/watch?v=VB-HhX_BClY
// Source: https://sudokupad.app/12gquoiyh4?setting-nogrid=1

// Rules encoded (complete, no omissions):
// - 14x11 Raw canvas holding 81 playable cells (digits 1-9; blank margin and
//   donut-hole cells pinned to 0): the 9x9 donut at canvas R2-R10, C2-C10
//   minus Box 5 (canvas R5-R7, C5-C7), plus Separated Box 5 at canvas
//   R12-R14, C7-C9. Digits do not repeat in any donut row, donut column,
//   donut 3x3 box, or Separated Box 5 (which has no row/column rules).
// - Self-avoiding, non-crossing path from Hippo (R9C1) to Donut (R3C7) using
//   orthogonal moves and 2x2 diagonal moves (not across thick walls or round
//   wall-spots), on the toroidal donut (R1/R9, C1/C9, Box 2/8, Box 4/6 wrap)
//   and inside the walled Separated Box 5.
// - Red X forbidden doors: pairs sum to 10; path may not cross directly.
// - Purple arrow one-way doors: arrow points to smaller digit; path may only
//   cross directly in the arrow direction.
// - Teleports A-H: matching teleports have identical digits and non-matching
//   teleports have different digits (the 8 Box 5 ends already share Box 5's
//   AllDifferent). Entering a teleport transports directly to its partner,
//   visiting both cells consecutively on the path.
// - Coloured circular buttons: CountingCircles per colour (red, green, blue).
// - Trapdoors: stepping on any trapdoor cell requires visiting all circular
//   buttons of that colour strictly earlier along the path.
// - Palindrome trail: the entire sequence of digits along the path reads the
//   same forward and backward (including consecutive identical digits from
//   each used teleport).

const shape = new Shape('14x11', '0-9', 'Raw');
const gBoard = cellGraph(shape);
const g9 = cellGraph('9x9');

// Drawn geometry in 1-based Sudoku coordinates on the 9x9 donut (1..9 x 1..9,
// hole at 4..6 x 4..6) and canvas coordinates (11..13 x 6..8, 0-indexed + 1 ->
// rows 12..14, cols 7..9) for Separated Box 5. Here we index all 81 playable
// cells by [r, c] where donut cells use r,c in 1..9 (mapping to canvas
// R(r+1)C(c+1)) and Box 5 cells use r in 11..13, c in 6..8 (mapping to canvas
// R(r+1)C(c+1)).

const PLAYABLE = [];
for (let r = 1; r <= 9; r++) {
  for (let c = 1; c <= 9; c++) {
    if (r >= 4 && r <= 6 && c >= 4 && c <= 6) continue;
    PLAYABLE.push([r, c]);
  }
}
for (let r = 11; r <= 13; r++) {
  for (let c = 6; c <= 8; c++) {
    PLAYABLE.push([r, c]);
  }
}

const MARGIN = 1;
const keyOf = ([r, c]) => `${r},${c}`;
const boardId = ([r, c]) => makeCellId(r + MARGIN, c + MARGIN);
const slotId = ([r, c]) => (
  r >= 11 ? makeCellId(r - 7, c - 2) : makeCellId(r, c)
);

// Drawn endpoints (underlays: Hippo at R9C1, Donut at R3C7).
const START = [9, 1];
const END = [3, 7];

// Drawn thick blue maze walls (#5b5efd, th=12.16) on the donut grid:
// h-wall [r, c] sits on horizontal boundary r (1..10) along col c (1..9).
// v-wall [r, c] sits on vertical boundary c (1..10) along row r (1..9).
const H_WALLS = new Set([
  '1,1', '1,2', '1,3', '10,1', '10,2', '10,3',
  '2,7', '2,8', '3,2', '5,8', '7,9',
]);
const V_WALLS = new Set([
  '1,2', '9,2', '1,5', '8,5', '9,5', '2,4',
  '3,6', '7,6', '4,9', '5,3', '7,9',
]);

// Drawn round blue corner wall-spots (#5b5efd, 0.32x0.32) on lattice corners.
const WALL_SPOTS = new Set([
  '1,1', '1,4', '1,10', '2,2', '2,4', '2,5', '2,7', '2,9',
  '3,2', '3,3', '3,4', '3,6', '4,4', '4,7', '4,9',
  '5,1', '5,3', '5,8', '5,9', '5,10', '6,3',
  '7,1', '7,4', '7,7', '7,8', '7,9', '7,10',
  '8,5', '8,6', '8,9', '9,2', '9,3', '9,8', '10,1', '10,4', '10,10',
]);

// Drawn red X forbidden doors (7 undirected pairs; last two wrap C9 <-> C1).
const RED_XS = [
  [[8, 3], [9, 3]],
  [[8, 4], [9, 4]],
  [[8, 5], [9, 5]],
  [[8, 6], [9, 6]],
  [[3, 9], [4, 9]],
  [[4, 9], [4, 1]],
  [[7, 9], [7, 1]],
];

// Drawn purple one-way arrows (bigger -> smaller; allowed traversal direction).
const PURPLE_ARROWS = [
  [[1, 3], [1, 4]],
  [[8, 9], [7, 9]],
  [[5, 2], [4, 2]],
  [[4, 2], [4, 1]],
  [[7, 5], [7, 4]],
];

// Drawn teleport pairs A-H (main donut cell <-> Separated Box 5 cell).
const TELEPORTS = [
  [[7, 4], [11, 6]], // A
  [[7, 5], [11, 7]], // B
  [[6, 1], [11, 8]], // C
  [[9, 3], [12, 6]], // D
  [[9, 9], [12, 8]], // E
  [[1, 9], [13, 6]], // F
  [[2, 4], [13, 7]], // G
  [[3, 4], [13, 8]], // H
];

// Drawn circular buttons by colour (underlays 0.58x0.58).
const BUTTONS = {
  red: [
    [1, 5], [2, 9], [3, 2], [5, 7], [6, 3], [7, 8], [8, 1], [9, 6], [12, 7],
  ],
  green: [[1, 3], [7, 2], [7, 3], [8, 7]],
  blue: [[1, 2], [6, 7], [8, 8]],
};

// Drawn trapdoor regions by colour (shaded overlays + inset borders).
const TRAPDOORS = {
  red: [[2, 5], [2, 6], [2, 7], [2, 8], [3, 8], [4, 8]],
  green: [[2, 2], [4, 3], [5, 3], [4, 7]],
  blue: [[2, 3], [3, 6], [7, 6]],
};

// Compute legal directed moves and crossing diagonal pairs from drawn geometry.
const redXSet = new Set(
  RED_XS.flatMap(([a, b]) => [`${keyOf(a)}>${keyOf(b)}`, `${keyOf(b)}>${keyOf(a)}`])
);
const purpleForbidSet = new Set(
  PURPLE_ARROWS.map(([a, b]) => `${keyOf(b)}>${keyOf(a)}`)
);
const telePartner = new Map(
  TELEPORTS.flatMap(([a, b]) => [[keyOf(a), b], [keyOf(b), a]])
);

const stepOrtho = ([r, c], dr, dc) => {
  if (r >= 11) {
    const nr = r + dr;
    const nc = c + dc;
    return (nr >= 11 && nr <= 13 && nc >= 6 && nc <= 8)
      ? { cell: [nr, nc], wall: false }
      : { cell: null, wall: true };
  }
  let nr = r + dr;
  let nc = c + dc;
  let wall = false;
  if (dr === -1) {
    wall = H_WALLS.has(`${r},${c}`) || (r === 1 && H_WALLS.has(`10,${c}`));
    if (nr === 0) nr = 9;
    else if (nr === 6 && nc >= 4 && nc <= 6) nr = 3;
  } else if (dr === 1) {
    wall = H_WALLS.has(`${r + 1},${c}`) || (r === 9 && H_WALLS.has(`1,${c}`));
    if (nr === 10) nr = 1;
    else if (nr === 4 && nc >= 4 && nc <= 6) nr = 7;
  } else if (dc === -1) {
    wall = V_WALLS.has(`${r},${c}`) || (c === 1 && V_WALLS.has(`${r},10`));
    if (nc === 0) nc = 9;
    else if (nc === 6 && nr >= 4 && nr <= 6) nc = 3;
  } else if (dc === 1) {
    wall = V_WALLS.has(`${r},${c + 1}`) || (c === 9 && V_WALLS.has(`${r},1`));
    if (nc === 10) nc = 1;
    else if (nc === 4 && nr >= 4 && nr <= 6) nc = 7;
  }
  return { cell: [nr, nc], wall };
};

const outMap = new Map(PLAYABLE.map((u) => [keyOf(u), []]));
const inMap = new Map(PLAYABLE.map((u) => [keyOf(u), []]));
const addEdge = (u, v) => {
  outMap.get(keyOf(u)).push(v);
  inMap.get(keyOf(v)).push(u);
};

// Index 1 in VN/VP of every teleport cell is reserved for the teleport jump.
for (const [a, b] of TELEPORTS) {
  addEdge(a, b);
  addEdge(b, a);
}

// Orthogonal moves (not across walls, red X's, or reverse purple arrows).
for (const u of PLAYABLE) {
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const { cell: v, wall } = stepOrtho(u, dr, dc);
    if (!v || wall) continue;
    const ek = `${keyOf(u)}>${keyOf(v)}`;
    if (redXSet.has(ek) || purpleForbidSet.has(ek)) continue;
    addEdge(u, v);
  }
}

// Diagonal moves across every open 2x2 corner (no wall on its 4 edges and no
// corner wall-spot); also record crossing diagonal pairs to forbid self-cross.
const diagCrossBlocks = [];
for (const u of PLAYABLE) {
  const [r, c] = u;
  const rt = stepOrtho(u, 0, 1);
  const dn = stepOrtho(u, 1, 0);
  if (!rt.cell || !dn.cell) continue;
  const rd = stepOrtho(rt.cell, 1, 0);
  const dr = stepOrtho(dn.cell, 0, 1);
  if (!rd.cell || !dr.cell || keyOf(rd.cell) !== keyOf(dr.cell)) continue;
  if (rt.wall || dn.wall || rd.wall || dr.wall) continue;

  const cornerVerts = [];
  if (r >= 11) {
    cornerVerts.push(`${r + 1},${c + 1}`);
  } else {
    const rs = [r + 1];
    if (r === 9) rs.push(1);
    if (r === 3 && (c === 4 || c === 5)) rs.push(7);
    const cs = [c + 1];
    if (c === 9) cs.push(1);
    if (c === 3 && (r === 4 || r === 5)) cs.push(7);
    for (const rr of rs) for (const cc of cs) cornerVerts.push(`${rr},${cc}`);
  }
  if (cornerVerts.some((cv) => WALL_SPOTS.has(cv))) continue;

  const diag1 = [u, rd.cell];
  const diag2 = [rt.cell, dn.cell];
  addEdge(diag1[0], diag1[1]);
  addEdge(diag1[1], diag1[0]);
  addEdge(diag2[0], diag2[1]);
  addEdge(diag2[1], diag2[0]);
  diagCrossBlocks.push([diag1, diag2]);
}

const outIdxOf = (u, v) => outMap.get(keyOf(u)).findIndex((x) => keyOf(x) === keyOf(v)) + 1;
const inIdxOf = (u, v) => inMap.get(keyOf(v)).findIndex((x) => keyOf(x) === keyOf(u)) + 1;

// Auxiliary 9x9 Var overlays (1-to-1 with the 81 playable cells; Box 5 sits in
// overlay slots R4-R6, C4-C6):
// - VN / VP: outgoing / incoming edge index (0 = off-path; 1 = teleport on teleports)
// - VH / VL: base-10 path position pos = 10*VH + VL (0 = off-path, 1..81 on path)
// - VF / VG: base-10 folded palindrome distance fold = min(pos, pos(END)+1-pos)
const VN = g9.makeOverlay('VN');
const VP = g9.makeOverlay('VP');
const VH = g9.makeOverlay('VH');
const VL = g9.makeOverlay('VL');
const VF = g9.makeOverlay('VF');
const VG = g9.makeOverlay('VG');
const vAt = (ov, u) => ov.at(slotId(u));

const startKey = keyOf(START);
const endKey = keyOf(END);
const INTERNAL = PLAYABLE.filter((u) => keyOf(u) !== startKey && keyOf(u) !== endKey);
const playableSet = new Set(PLAYABLE.map(boardId));

// Board cell domains: 1..9 for playable cells, 0 for blank canvas cells.
const replicateGiven = (cells, values, locator) => new Replicate(
  [new Given(cells[0], ...values)],
  Replicate.encodeTargetCells(cells, cells[0], locator),
  cells[0]
);
const playableBoardCells = PLAYABLE.map(boardId);
const blankBoardCells = [];
for (let r = 1; r <= 14; r++) {
  for (let c = 1; c <= 11; c++) {
    const id = makeCellId(r, c);
    if (!playableSet.has(id)) blankBoardCells.push(id);
  }
}
const boardDomains = [
  replicateGiven(playableBoardCells, [1, 2, 3, 4, 5, 6, 7, 8, 9], gBoard),
  replicateGiven(blankBoardCells, [0], gBoard),
];

// Sudoku houses: 9 donut rows, 9 donut cols, 8 donut boxes, 1 Separated Box 5.
const donutRows = Array.from({ length: 9 }, (_, i) => {
  const r = i + 1;
  return new AllDifferent(
    ...PLAYABLE.filter(([pr]) => pr === r).map(boardId)
  );
});
const donutCols = Array.from({ length: 9 }, (_, i) => {
  const c = i + 1;
  return new AllDifferent(
    ...PLAYABLE.filter(([pr, pc]) => pr <= 9 && pc === c).map(boardId)
  );
});
const donutBoxes = [0, 1, 2].flatMap((br) => [0, 1, 2].flatMap((bc) => {
  if (br === 1 && bc === 1) return [];
  const cells = PLAYABLE
    .filter(([r, c]) => r <= 9 && Math.floor((r - 1) / 3) === br && Math.floor((c - 1) / 3) === bc)
    .map(boardId);
  return [new AllDifferent(...cells)];
}));
const box5House = new AllDifferent(
  ...PLAYABLE.filter(([r]) => r >= 11).map(boardId)
);

// Static digit clues: Red X's (X for canvas-adjacent pairs, Sum(10) for wraps),
// purple arrows, teleport equality (Box 5 AllDifferent already enforces
// distinctness across non-matching teleports), and button CountingCircles.
const redXDigitConstraints = RED_XS.map(([a, b]) => (
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1
    ? new X(boardId(a), boardId(b))
    : new Sum(10, boardId(a), boardId(b))
));
const purpleDigitConstraints = PURPLE_ARROWS.map(
  ([big, small]) => new GreaterThan(boardId(big), boardId(small))
);
const teleportDigitConstraints = TELEPORTS.map(
  ([a, b]) => new SameValues(2, boardId(a), boardId(b))
);
const buttonDigitConstraints = Object.values(BUTTONS).map(
  (cells) => new CountingCircles(...cells.map(boardId))
);

// Path endpoint pins and internal Var domains.
const rangeVals = (n) => Array.from({ length: n + 1 }, (_, i) => i);
const endPosKey = Pair.fnToKey(
  (h, l) => (h === 0 && l >= 2) || (h >= 1 && h <= 7) || (h === 8 && l <= 1),
  shape
);
const endpointConstraints = [
  new Given(vAt(VP, START), 0),
  new Given(vAt(VN, START), ...rangeVals(outMap.get(startKey).length).slice(1)),
  new Given(vAt(VH, START), 0),
  new Given(vAt(VL, START), 1),
  new Given(vAt(VF, START), 0),
  new Given(vAt(VG, START), 1),
  new Given(vAt(VN, END), 0),
  new Given(vAt(VP, END), ...rangeVals(inMap.get(endKey).length).slice(1)),
  new Pair(endPosKey, 'endPosRange', vAt(VH, END), vAt(VL, END)),
  new Given(vAt(VF, END), 0),
  new Given(vAt(VG, END), 1),
  new SameValues(2, boardId(START), boardId(END)),
];

const internalDomains = [
  replicateGiven(VH.cells(), rangeVals(8), VH),
  replicateGiven(VF.cells(), rangeVals(4), VF),
  ...INTERNAL.flatMap((u) => [
    new Given(vAt(VN, u), ...rangeVals(outMap.get(keyOf(u)).length)),
    new Given(vAt(VP, u), ...rangeVals(inMap.get(keyOf(u)).length)),
  ]),
];

// Per-cell degree/teleport pairing on (VP[u], VN[u]):
// non-teleport cells enter iff they exit; teleport cells must pair a normal
// edge (>=2) with the teleport edge (1).
const normalPairKey = Pair.fnToKey((a, b) => (a === 0) === (b === 0), shape);
const telePairKey = Pair.fnToKey(
  (a, b) => (a === 0 && b === 0) || (a >= 2 && b === 1) || (a === 1 && b >= 2),
  shape
);
const cellFlowConstraints = INTERNAL.map((u) => new Pair(
  telePartner.has(keyOf(u)) ? telePairKey : normalPairKey,
  telePartner.has(keyOf(u)) ? 'teleFlow' : 'cellFlow',
  vAt(VP, u),
  vAt(VN, u)
));

// Directed edge agreement: VN[u] === oi iff VP[v] === ii.
const edgeAgreeCache = new Map();
const edgeAgreeKey = (oi, ii) => {
  const k = `${oi},${ii}`;
  if (!edgeAgreeCache.has(k)) {
    edgeAgreeCache.set(k, Pair.fnToKey((a, b) => (a === oi) === (b === ii), shape));
  }
  return edgeAgreeCache.get(k);
};

// Directed step position increment NFA on [VN[u], VH[u], VL[u], VH[v], VL[v]]:
// when VN[u] === oi, enforces pos(v) === pos(u) + 1 (eliminates all subtours).
const stepIncSpecCache = new Map();
const stepIncSpec = (oi) => {
  if (!stepIncSpecCache.has(oi)) {
    stepIncSpecCache.set(oi, NFA.encodeSpec({
      startState: { ph: 'vn' },
      transition: (st, v) => {
        if (st.ph === 'vn') return v === oi ? { ph: 'hu' } : { ph: 'skip' };
        if (st.ph === 'skip') return { ph: 'skip' };
        if (st.ph === 'hu') return v <= 8 ? { ph: 'lu', hu: v } : undefined;
        if (st.ph === 'lu') {
          const pos = 10 * st.hu + v;
          if (pos < 1 || pos >= 81) return undefined;
          return { ph: 'hv', nh: Math.floor((pos + 1) / 10), nl: (pos + 1) % 10 };
        }
        if (st.ph === 'hv') return v === st.nh ? { ph: 'lv', nl: st.nl } : undefined;
        if (st.ph === 'lv') return v === st.nl ? { ph: 'ok' } : undefined;
        return undefined;
      },
      accept: (st) => st.ph === 'skip' || st.ph === 'ok',
    }, shape));
  }
  return stepIncSpecCache.get(oi);
};

const edgeConstraints = PLAYABLE.flatMap((u) => {
  if (keyOf(u) === endKey) return [];
  return outMap.get(keyOf(u)).flatMap((v, idx) => {
    if (keyOf(v) === startKey) return [];
    const oi = idx + 1;
    const ii = inIdxOf(u, v);
    return [
      new Pair(edgeAgreeKey(oi, ii), 'edgeAgree', vAt(VN, u), vAt(VP, v)),
      new NFA(
        stepIncSpec(oi),
        'stepInc',
        vAt(VN, u), vAt(VH, u), vAt(VL, u), vAt(VH, v), vAt(VL, v)
      ),
    ];
  });
});

// Diagonal non-crossing: at each open 2x2 corner, forbid using both diagonals.
const forbidPairCache = new Map();
const forbidPairKey = (i1, i2) => {
  const k = `${i1},${i2}`;
  if (!forbidPairCache.has(k)) {
    forbidPairCache.set(k, Pair.fnToKey((a, b) => !(a === i1 && b === i2), shape));
  }
  return forbidPairCache.get(k);
};
const noCrossConstraints = diagCrossBlocks.flatMap(([[a, b], [c, d]]) => {
  const dirs1 = [[a, b], [b, a]].filter(([x, y]) => keyOf(x) !== endKey && keyOf(y) !== startKey);
  const dirs2 = [[c, d], [d, c]].filter(([x, y]) => keyOf(x) !== endKey && keyOf(y) !== startKey);
  return dirs1.flatMap(([u1, v1]) => dirs2.map(([u2, v2]) => new Pair(
    forbidPairKey(outIdxOf(u1, v1), outIdxOf(u2, v2)),
    'noDiagCross',
    vAt(VN, u1),
    vAt(VN, u2)
  )));
});

// Internal position-visit consistency NFA on [VN[u], VH[u], VL[u]]:
// VN[u] === 0 iff pos(u) === 0; otherwise 2 <= pos(u) <= 81.
const posZeroSpec = NFA.encodeSpec({
  startState: { ph: 'vn' },
  transition: (st, v) => {
    if (st.ph === 'vn') return v === 0 ? { ph: 'off_h' } : { ph: 'on_h' };
    if (st.ph === 'off_h') return v === 0 ? { ph: 'off_l' } : undefined;
    if (st.ph === 'off_l') return v === 0 ? { ph: 'ok' } : undefined;
    if (st.ph === 'on_h') {
      if (v === 0) return { ph: 'on_l0' };
      if (v <= 7) return { ph: 'on_lm' };
      if (v === 8) return { ph: 'on_l8' };
      return undefined;
    }
    if (st.ph === 'on_l0') return v >= 2 ? { ph: 'ok' } : undefined;
    if (st.ph === 'on_lm') return { ph: 'ok' };
    if (st.ph === 'on_l8') return v <= 1 ? { ph: 'ok' } : undefined;
    return undefined;
  },
  accept: (st) => st.ph === 'ok',
}, shape);
const posZeroConstraints = INTERNAL.map((u) => new NFA(
  posZeroSpec, 'posZero', vAt(VN, u), vAt(VH, u), vAt(VL, u)
));

// Trapdoor-before-button ordering NFA on [VH[B], VH[T], VL[B], VL[T]]:
// accepts iff pos(T) === 0 or 0 < pos(B) < pos(T).
const trapOrderSpec = NFA.encodeSpec({
  startState: { ph: 'hb' },
  transition: (st, v) => {
    if (st.ph === 'hb') return v <= 8 ? { ph: 'ht', hb: v } : undefined;
    if (st.ph === 'ht') {
      if (v > 8) return undefined;
      if (v === 0) return st.hb === 0 ? { ph: 'eq0' } : { ph: 't0' };
      if (st.hb < v) return st.hb === 0 ? { ph: 'need_b' } : { ph: 'skip' };
      if (st.hb === v) return { ph: 'eq' };
      return undefined;
    }
    if (st.ph === 'skip') return { ph: 'ok_wait' };
    if (st.ph === 't0') return { ph: 'need_t0' };
    if (st.ph === 'need_b') return v > 0 ? { ph: 'ok_wait' } : undefined;
    if (st.ph === 'eq0') return { ph: 'eq0_lb', lb: v };
    if (st.ph === 'eq') return { ph: 'eq_lb', lb: v };
    if (st.ph === 'ok_wait') return { ph: 'ok' };
    if (st.ph === 'need_t0') return v === 0 ? { ph: 'ok' } : undefined;
    if (st.ph === 'eq0_lb') return (v === 0 || (st.lb > 0 && st.lb < v)) ? { ph: 'ok' } : undefined;
    if (st.ph === 'eq_lb') return st.lb < v ? { ph: 'ok' } : undefined;
    return undefined;
  },
  accept: (st) => st.ph === 'ok',
}, shape);
const trapdoorConstraints = ['red', 'green', 'blue'].flatMap((col) => (
  TRAPDOORS[col].flatMap((t) => BUTTONS[col].map((b) => new NFA(
    trapOrderSpec, 'trapOrder', vAt(VH, b), vAt(VH, t), vAt(VL, b), vAt(VL, t)
  )))
));

// Folded palindrome distance NFA on [VH[END], VH[u], VF[u], VL[END], VL[u], VG[u]]:
// enforces fold(u) = 0 when pos(u) = 0, else 2 <= pos(u) <= pos(END)-1 and
// fold(u) = min(pos(u), pos(END)+1-pos(u)). Interleaving tens before ones keeps
// the compiled automaton under 250 states via 3 nondeterministic branches:
// b0 (off-path), b1 (first half, fold = pos), b2 (second half, fold = E+1-pos).
const foldSpec = NFA.encodeSpec({
  startState: { ph: 'eh' },
  transition: (st, v) => {
    if (st.ph === 'eh') return v <= 8 ? { ph: 'ph', eh: v } : undefined;
    if (st.ph === 'ph') return v <= st.eh ? { ph: 'fh', eh: st.eh, phVal: v } : undefined;
    if (st.ph === 'fh') {
      if (v > 4) return undefined;
      const out = [];
      if (st.phVal === 0 && v === 0) out.push({ ph: 'b0_el' });
      if (v === st.phVal && st.eh - 2 * st.phVal >= -1) {
        out.push({
          ph: 'b1_el',
          d: Math.min(2, st.eh - 2 * st.phVal),
          p0: st.phVal === 0 ? 1 : 0,
        });
      }
      const c = st.eh - st.phVal - v;
      if ((c === -1 || c === 0 || c === 1) && v <= st.phVal) {
        out.push({
          ph: 'b2_el',
          c,
          eq: v === st.phVal ? 1 : 0,
          f0: v === 0 ? 1 : 0,
        });
      }
      return out.length ? out : undefined;
    }
    if (st.ph === 'b0_el') return { ph: 'b0_pl' };
    if (st.ph === 'b0_pl') return v === 0 ? { ph: 'req', fl: 0 } : undefined;
    if (st.ph === 'b1_el') {
      const rhs = 10 * st.d + v + 1;
      if (rhs < 0) return undefined;
      return { ph: 'b1_pl', lim: Math.min(9, Math.floor(rhs / 2)), p0: st.p0 };
    }
    if (st.ph === 'b1_pl') {
      if ((st.p0 && v < 2) || v > st.lim) return undefined;
      return { ph: 'req', fl: v };
    }
    if (st.ph === 'b2_el') {
      const sumL = 10 * st.c + v + 1;
      if (sumL < 0 || sumL > 18) return undefined;
      return { ph: 'b2_pl', sumL, eq: st.eq, f0: st.f0 };
    }
    if (st.ph === 'b2_pl') {
      const fl = st.sumL - v;
      if (fl < 0 || fl > 9) return undefined;
      if (st.eq && fl > v) return undefined;
      if (st.f0 && fl < 2) return undefined;
      return { ph: 'req', fl };
    }
    if (st.ph === 'req') return v === st.fl ? { ph: 'ok' } : undefined;
    return undefined;
  },
  accept: (st) => st.ph === 'ok',
}, shape);
const foldConstraints = INTERNAL.map((u) => new NFA(
  foldSpec, 'foldPos',
  vAt(VH, END), vAt(VH, u), vAt(VF, u),
  vAt(VL, END), vAt(VL, u), vAt(VG, u)
));

// Palindrome mirror equality: for each folded distance k in 2..40, all internal
// cells with fold(u) === k (0, 1, or the mirror pair of 2 cells) must carry the
// same digit. State carries {ph, d, m} where d=0 means unseen, d in 1..9 is the
// digit of the first matched cell, and m marks whether the current cell matches k.
const palindromeScanCells = INTERNAL.flatMap(
  (u) => [vAt(VF, u), vAt(VG, u), boardId(u)]
);
const palindromeConstraints = Array.from({ length: 39 }, (_, i) => {
  const k = i + 2;
  const kh = Math.floor(k / 10);
  const kl = k % 10;
  const spec = NFA.encodeSpec({
    startState: { ph: 'fh', d: 0 },
    transition: (st, v) => {
      if (st.ph === 'fh') return { ph: 'fl', d: st.d, m: v === kh ? 1 : 0 };
      if (st.ph === 'fl') return { ph: 'dig', d: st.d, m: st.m && v === kl ? 1 : 0 };
      if (!st.m) return { ph: 'fh', d: st.d };
      if (v === 0) return undefined;
      if (st.d === 0 || st.d === v) return { ph: 'fh', d: v };
      return undefined;
    },
    accept: (st) => st.ph === 'fh',
  }, shape);
  return new NFA(spec, `pal_${k}`, ...palindromeScanCells);
});

return [
  shape,
  VN.toVar('next'),
  VP.toVar('prev'),
  VH.toVar('posHi'),
  VL.toVar('posLo'),
  VF.toVar('foldHi'),
  VG.toVar('foldLo'),
  ...boardDomains,
  ...donutRows,
  ...donutCols,
  ...donutBoxes,
  box5House,
  ...redXDigitConstraints,
  ...purpleDigitConstraints,
  ...teleportDigitConstraints,
  ...buttonDigitConstraints,
  ...endpointConstraints,
  ...internalDomains,
  ...cellFlowConstraints,
  ...edgeConstraints,
  ...noCrossConstraints,
  ...posZeroConstraints,
  ...trapdoorConstraints,
  ...foldConstraints,
  ...palindromeConstraints,
];
