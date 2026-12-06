// Title: Viper in the Fog
// Author: Jolly Rogers
// Video: https://www.youtube.com/watch?v=oESsa9u-_zo
// Source: https://sudokupad.app/23fMD676d3

// Rules encoded:
// - Normal 9x9 Sudoku.
// - Four quadruple circles (digits in a circle appear in its 4 surrounding cells).
// - A single one-cell-wide orthogonally connected snake beginning and ending in
//   Box 4, allowed to touch itself orthogonally/diagonally without branching or
//   overlapping (reversal symmetry broken by start < end in Box 4 reading order).
// - Box N (1-9 in reading order) contains N snake cells, and digit N appears on
//   the snake in Box N (forcing total snake length 1+2+...+9 = 45).
// - Box borders divide the snake into segments each summing to 1, 5, 10, 15 or 20.
// - Every non-snake cell orthogonally connects to the grid boundary.
// UI-only fog-of-war reveal rules impose no final-grid constraint.

const shape = new Shape('9x9');
const graph = cellGraph(shape);
const cells = graph.cells();
const boxes = graph.boxes();

// Direction codes shared by VP (predecessor) and VN (successor) overlays.
const OFF = 1;
const TERM = 2; // START in VP, END in VN (Box 4 only)
const UP = 3;
const DOWN = 4;
const LEFT = 5;
const RIGHT = 6;

const DIRS = [
  { code: UP, opp: DOWN, dR: -1, dC: 0 },
  { code: DOWN, opp: UP, dR: 1, dC: 0 },
  { code: LEFT, opp: RIGHT, dR: 0, dC: -1 },
  { code: RIGHT, opp: LEFT, dR: 0, dC: 1 },
];

const boxOf = new Map();
boxes.forEach((boxCells, idx) => {
  for (const c of boxCells) boxOf.set(c, idx + 1);
});

// Overlays:
// VP, VN: predecessor/successor direction codes (1..6).
// VA, VB: 1-based position along the 45-cell snake mod 5 (1..5) and mod 9 (1..9);
//         lcm(5, 9) = 45 exceeds every possible subtour length (<= 43).
// VS, VT: running in-box segment sum mod 5 (1..5) and mod 9 (1..9), encoding
//         ((S - 1) % M) + 1; distinct digits in a box cap S <= 45 = lcm(5, 9).
// VO:     11x11 ring-padded outside-connectivity layer (1 = non-snake/border, 2 = snake).
const vp = graph.makeOverlay('VP');
const vn = graph.makeOverlay('VN');
const va = graph.makeOverlay('VA');
const vb = graph.makeOverlay('VB');
const vs = graph.makeOverlay('VS');
const vt = graph.makeOverlay('VT');

const outsideVar = new Var('O', 'outside', '11x11');

// Drawn quadruple circles from the puzzle layout (top-left cell of each 2x2).
const quads = [
  new Quad('R2C4', 3, 9),
  new Quad('R2C7', 4, 6),
  new Quad('R5C2', 3, 8),
  new Quad('R8C2', 7, 9),
];

// Per-cell domain restrictions for VP/VN (no off-grid steps; TERM only in Box 4;
// Box 9 has all 9 cells on the snake so OFF is excluded there), and mod-5 domains
// for VA and VS.
const domains = [
  ...cells.flatMap((c) => {
    const b = boxOf.get(c);
    const allowed = [
      ...(b === 9 ? [] : [OFF]),
      ...(b === 4 ? [TERM] : []),
      ...DIRS.filter((d) => graph.step(c, d.dR, d.dC) !== null).map((d) => d.code),
    ];
    return [
      new Given(vp.at(c), ...allowed),
      new Given(vn.at(c), ...allowed),
    ];
  }),
  va.makeReplicate(new Given(va.at('R1C1'), 1, 2, 3, 4, 5)),
  vs.makeReplicate(new Given(vs.at('R1C1'), 1, 2, 3, 4, 5)),
];

// Per-cell path consistency: ON/OFF agrees, start != end, no 2-cell backtrack.
const cellConsistencyKey = Pair.fnToKey(
  (p, n) => (p === OFF) === (n === OFF) && !(p === TERM && n === TERM) && !(p >= UP && p === n),
  shape,
);
const cellConsistency = cells.map(
  (c) => new Pair(cellConsistencyKey, 'vpVn', vp.at(c), vn.at(c)),
);

// Directed edge agreement: VN(u) points to v iff VP(v) points back to u.
const edgeAgreeKeys = new Map(
  DIRS.map((d) => [
    d.code,
    Pair.fnToKey((nextU, prevV) => (nextU === d.code) === (prevV === d.opp), shape),
  ]),
);
const edgeAgreement = cells.flatMap((u) =>
  DIRS.flatMap((d) => {
    const v = graph.step(u, d.dR, d.dC);
    if (!v) return [];
    return [new Pair(edgeAgreeKeys.get(d.code), 'edge', vn.at(u), vp.at(v))];
  }),
);

// Box 4 endpoints & reversal symmetry break: scans [VP, VN] pairs of Box 4 in
// reading order; requires exactly one START (VP=TERM) and one END (VN=TERM) with
// START strictly before END so each undirected snake has one directed assignment.
const box4EndpointsSpec = NFA.encodeSpec({
  startState: { p: 'waitStart', side: 'prev' },
  transition: (s, v) => {
    if (s.side === 'prev') {
      if (v === TERM) {
        return s.p === 'waitStart' ? { p: 'justStarted', side: 'next' } : undefined;
      }
      return { p: s.p, side: 'next' };
    }
    if (s.p === 'justStarted') {
      return v === TERM ? undefined : { p: 'waitEnd', side: 'prev' };
    }
    if (v === TERM) {
      return s.p === 'waitEnd' ? { p: 'done', side: 'prev' } : undefined;
    }
    return { p: s.p, side: 'prev' };
  },
  accept: (s) => s.p === 'done' && s.side === 'prev',
}, shape);

const box4Endpoints = [
  new NFA(
    box4EndpointsSpec,
    'box4Ends',
    ...boxes[3].flatMap((c) => [vp.at(c), vn.at(c)]),
  ),
];

// Position CRT constraints (VA mod 5, VB mod 9):
// - OFF and START (pos 1) pin VA=1, VB=1; END (pos 45, in Box 4) pins VA=5, VB=9.
// - Every directed snake step increments VA mod 5 and VB mod 9.
const offOrStartPinKey = Pair.fnToKey(
  (p, pos) => (p !== OFF && p !== TERM) || pos === 1,
  shape,
);
const endPinKeys = {
  5: Pair.fnToKey((n, pos) => n !== TERM || pos === 5, shape),
  9: Pair.fnToKey((n, pos) => n !== TERM || pos === 9, shape),
};

const posPins = [
  ...cells.flatMap((c) => [
    new Pair(offOrStartPinKey, 'posPin5', vp.at(c), va.at(c)),
    new Pair(offOrStartPinKey, 'posPin9', vp.at(c), vb.at(c)),
  ]),
  ...boxes[3].flatMap((c) => [
    new Pair(endPinKeys[5], 'endPin5', vn.at(c), va.at(c)),
    new Pair(endPinKeys[9], 'endPin9', vn.at(c), vb.at(c)),
  ]),
];

// 3-cell NFA over [VN(u), pos(u), pos(v)]: if VN(u) === dir, pos(v) = (pos(u) % mod) + 1.
const makePosStepSpec = (dirCode, mod) => NFA.encodeSpec({
  startState: { p: 'dir' },
  transition: (s, v) => {
    if (s.p === 'dir') return v === dirCode ? { p: 'src' } : { p: 'skip' };
    if (s.p === 'skip') return { p: 'skip' };
    if (s.p === 'src') return v <= mod ? { p: 'dst', exp: (v % mod) + 1 } : undefined;
    if (s.p === 'dst') return v === s.exp ? { p: 'ok' } : undefined;
    return undefined;
  },
  accept: (s) => s.p === 'ok' || s.p === 'skip',
}, shape);

const posStepSpecs5 = new Map(DIRS.map((d) => [d.code, makePosStepSpec(d.code, 5)]));
const posStepSpecs9 = new Map(DIRS.map((d) => [d.code, makePosStepSpec(d.code, 9)]));

const posSteps = cells.flatMap((u) =>
  DIRS.flatMap((d) => {
    const v = graph.step(u, d.dR, d.dC);
    if (!v) return [];
    return [
      new NFA(posStepSpecs5.get(d.code), 'pos5', vn.at(u), va.at(u), va.at(v)),
      new NFA(posStepSpecs9.get(d.code), 'pos9', vn.at(u), vb.at(u), vb.at(v)),
    ];
  }),
);

// Outside-connectivity layer VO (11x11): border ring pinned to 1 (non-snake),
// interior cell (r+1, c+1) equals 1 iff board cell (r, c) is OFF else 2.
const voBorder = Array.from({ length: 11 }, (_, i) => i + 1).flatMap((r) =>
  Array.from({ length: 11 }, (_, j) => j + 1)
    .filter((c) => r === 1 || r === 11 || c === 1 || c === 11)
    .map((c) => new Given(outsideVar.cell(r, c), 1)),
);

const voTieKey = Pair.fnToKey(
  (p, o) => (p === OFF ? o === 1 : o === 2),
  shape,
);
const voCellOf = (cell) => {
  const { row, col } = parseCellId(cell);
  return outsideVar.cell(row + 1, col + 1);
};
const voTies = cells.map(
  (c) => new Pair(voTieKey, 'voTie', vp.at(c), voCellOf(c)),
);
// 40 border ring cells + (81 - 45) = 36 non-snake cells = 76 total value-1 cells.
const outsideConnected = [new ConnectedValues('VO', 1, 76)];

// Box N rules: N snake cells in Box N (via VO=2 count for Boxes 1..8; Box 9 is
// all-ON by domain), and digit N appears on the snake in Box N.
const boxCounts = boxes.slice(0, 8).map(
  (boxCells, idx) => new ContainExact(
    Array(idx + 1).fill(2).join('_'),
    ...boxCells.map(voCellOf),
  ),
);

const boxDigitOnSnake = boxes.slice(0, 8).flatMap((boxCells, idx) => {
  const n = idx + 1;
  const key = Pair.fnToKey((d, p) => d !== n || p !== OFF, shape);
  return boxCells.map((c) => new Pair(key, `box${n}Dig`, c, vp.at(c)));
});

// Segment sum CRT constraints (VS mod 5, VT mod 9):
// A cell starts a box-segment when VP is TERM (Box 4) or crosses a box border;
// it ends a box-segment when VN is TERM (Box 4) or crosses a box border.
const borderDirs = (c) => {
  const b = boxOf.get(c);
  const dirs = new Set(b === 4 ? [TERM] : []);
  for (const d of DIRS) {
    const nb = graph.step(c, d.dR, d.dC);
    if (nb && boxOf.get(nb) !== b) dirs.add(d.code);
  }
  return dirs;
};

// 3-cell NFA over [VP(c), digit(c), segSumMod(c)]:
// VP=OFF pins residue to 1; VP in startDirs sets residue to ((digit-1)%mod)+1.
const segStartCache = new Map();
const getSegStartSpec = (dirs, mod) => {
  const cacheKey = `${mod}:${[...dirs].sort((a, b) => a - b).join(',')}`;
  if (!segStartCache.has(cacheKey)) {
    segStartCache.set(cacheKey, NFA.encodeSpec({
      startState: { p: 'prev' },
      transition: (s, v) => {
        if (s.p === 'prev') {
          if (v === OFF) return { p: 'offDig' };
          if (dirs.has(v)) return { p: 'startDig' };
          return { p: 'skip' };
        }
        if (s.p === 'skip') return { p: 'skip' };
        if (s.p === 'offDig') return { p: 'check', exp: 1 };
        if (s.p === 'startDig') return { p: 'check', exp: ((v - 1) % mod) + 1 };
        if (s.p === 'check') return v === s.exp ? { p: 'ok' } : undefined;
        return undefined;
      },
      accept: (s) => s.p === 'ok' || s.p === 'skip',
    }, shape));
  }
  return segStartCache.get(cacheKey);
};

const segStarts = cells.flatMap((c) => {
  const dirs = borderDirs(c);
  return [
    new NFA(getSegStartSpec(dirs, 5), 'segStart5', vp.at(c), c, vs.at(c)),
    new NFA(getSegStartSpec(dirs, 9), 'segStart9', vp.at(c), c, vt.at(c)),
  ];
});

// 4-cell NFA over [VN(u), segSumMod(u), digit(v), segSumMod(v)] for in-box edges:
// if VN(u) === dir, segSumMod(v) = ((segSumMod(u) + digit(v) - 1) % mod) + 1.
const makeSegStepSpec = (dirCode, mod) => NFA.encodeSpec({
  startState: { p: 'dir' },
  transition: (s, v) => {
    if (s.p === 'dir') return v === dirCode ? { p: 'srcSum' } : { p: 'skip' };
    if (s.p === 'skip') return { p: 'skip' };
    if (s.p === 'srcSum') return v <= mod ? { p: 'dstDig', sum: v } : undefined;
    if (s.p === 'dstDig') return { p: 'dstSum', exp: ((s.sum + v - 1) % mod) + 1 };
    if (s.p === 'dstSum') return v === s.exp ? { p: 'ok' } : undefined;
    return undefined;
  },
  accept: (s) => s.p === 'ok' || s.p === 'skip',
}, shape);

const segStepSpecs5 = new Map(DIRS.map((d) => [d.code, makeSegStepSpec(d.code, 5)]));
const segStepSpecs9 = new Map(DIRS.map((d) => [d.code, makeSegStepSpec(d.code, 9)]));

const segSteps = cells.flatMap((u) => {
  const b = boxOf.get(u);
  return DIRS.flatMap((d) => {
    const v = graph.step(u, d.dR, d.dC);
    if (!v || boxOf.get(v) !== b) return [];
    return [
      new NFA(segStepSpecs5.get(d.code), 'seg5', vn.at(u), vs.at(u), v, vs.at(v)),
      new NFA(segStepSpecs9.get(d.code), 'seg9', vn.at(u), vt.at(u), v, vt.at(v)),
    ];
  });
});

// 3-cell NFA over [VN(c), VS(c), VT(c)]: when VN(c) ends a box-segment,
// (VS, VT) must be one of the 5 CRT images of {1, 5, 10, 15, 20}:
// 1->(1,1), 5->(5,5), 10->(5,1), 15->(5,6), 20->(5,2).
const segEndCache = new Map();
const getSegEndSpec = (dirs) => {
  const cacheKey = [...dirs].sort((a, b) => a - b).join(',');
  if (!segEndCache.has(cacheKey)) {
    segEndCache.set(cacheKey, NFA.encodeSpec({
      startState: { p: 'next' },
      transition: (s, v) => {
        if (s.p === 'next') return dirs.has(v) ? { p: 's5' } : { p: 'skip' };
        if (s.p === 'skip') return { p: 'skip' };
        if (s.p === 's5') {
          if (v === 1) return { p: 's9_one' };
          if (v === 5) return { p: 's9_five' };
          return undefined;
        }
        if (s.p === 's9_one') return v === 1 ? { p: 'ok' } : undefined;
        if (s.p === 's9_five') {
          return (v === 1 || v === 2 || v === 5 || v === 6) ? { p: 'ok' } : undefined;
        }
        return undefined;
      },
      accept: (s) => s.p === 'ok' || s.p === 'skip',
    }, shape));
  }
  return segEndCache.get(cacheKey);
};

const segEnds = cells.flatMap((c) => {
  const dirs = borderDirs(c);
  if (dirs.size === 0) return [];
  return [new NFA(getSegEndSpec(dirs), 'segEnd', vn.at(c), vs.at(c), vt.at(c))];
});

return [
  shape,
  vp.toVar('snakePrev'),
  vn.toVar('snakeNext'),
  va.toVar('posMod5'),
  vb.toVar('posMod9'),
  vs.toVar('segSumMod5'),
  vt.toVar('segSumMod9'),
  outsideVar,
  ...quads,
  ...domains,
  ...cellConsistency,
  ...edgeAgreement,
  ...box4Endpoints,
  ...posPins,
  ...posSteps,
  ...voBorder,
  ...voTies,
  ...outsideConnected,
  ...boxCounts,
  ...boxDigitOnSnake,
  ...segStarts,
  ...segSteps,
  ...segEnds,
];
