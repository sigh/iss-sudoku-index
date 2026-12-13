// Title: Chaos CaveSudoku
// Author: MagnusJosefsson
// Video: https://www.youtube.com/watch?v=7RVIT4v5PCc
// Source: https://app.crackingthecryptic.com/sudoku/49MN7MfH37

// Rules:
// 1. A 9x9 subgrid within the 16x16 grid holds digits 1-9 forming a standard
//    sudoku (rows, columns, and 3x3 boxes each contain 1-9 once). Non-given
//    cells outside this 9x9 subgrid hold 0 (blank).
// 2. Disregarding the 7x7 interior of the 9x9 sudoku subgrid, the remaining
//    cells form a valid Cave:
//    - Every unshaded cell belongs to a single orthogonally connected region.
//    - Every shaded cell is orthogonally connected to an edge of the cave
//      (either the outer 16x16 border or the border of the 7x7 interior).
//    - Each number (1-9) in an unshaded cell equals the count of unshaded
//      cells visible from it orthogonally (including itself), stopping at any
//      shaded cell or cave edge.
//    - Each number (1-9) in a shaded cell equals the total number of cells in
//      its orthogonally connected shaded group.

// Shape uses values 0-14 (15 symbols, reserving the 16th symbol for NFA
// SEGMENT_BREAK). Board cells are restricted to 0-9 (0 = blank, 1-9 = digit).
const shape = new Shape('16x16', '0-14', 'Raw');
const graph = cellGraph(shape);
const shadeVar = new Var('S', 'cave state', '18x18');
const shadeOverlay = cellGraph('18x18').makeOverlay('VS');
const codeVar = new Var('P', 'shaded offset code', '16x16');

// Top-left corner (row, col in 1..8) of the 9x9 sudoku subgrid.
const posVar = new Var('T', 'sudoku top-left', 2);
const topRow = posVar.cell(1);
const leftCol = posVar.cell(2);

// VS (18x18 framed layer) codes:
// 0 = UNSHADED
// 1 = INTERIOR (7x7 interior of the 9x9 sudoku subgrid)
// 2 = OUTER_RING (fixed 1-cell border around the 16x16 grid)
// 3 = SHADED_O (unnumbered shaded component touching only OUTER_RING)
// 4 = SHADED_I (unnumbered shaded component touching only INTERIOR)
// 5 = SHADED_B (unnumbered shaded component touching both OUTER_RING & INTERIOR)
// 6..14 = SMALL shaded component (contains at least one number 1-9, so size <= 9).
// Combined with VP (0..14), values 6..14 x 0..14 give 135 codes encoding each
// cell's (dr, dc, depth) relative to its component's reading-order root.
const UNSHADED = 0;
const INTERIOR = 1;
const OUTER_RING = 2;
const SHADED_O = 3;
const SHADED_I = 4;
const SHADED_B = 5;
const SMALL_BASE = 6;
const NON_INTERIOR_VS = [0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const BORDER_VS = [0, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const POS_RANGE = [1, 2, 3, 4, 5, 6, 7, 8];

// Givens from the 16x16 grid (row, col, digit).
const GIVEN_LIST = [
  [1, 2, 6], [1, 16, 3],
  [2, 1, 5], [2, 10, 4], [2, 12, 2], [2, 15, 2],
  [3, 3, 2],
  [5, 8, 1],
  [6, 3, 1], [6, 6, 2],
  [7, 10, 7], [7, 12, 2],
  [8, 1, 1],
  [9, 2, 2], [9, 6, 6],
  [10, 13, 6], [10, 16, 5],
  [11, 7, 9],
  [12, 4, 4], [12, 12, 2],
  [15, 1, 5], [15, 16, 3],
  [16, 2, 5], [16, 5, 2], [16, 14, 1],
];
const givenSet = new Set(GIVEN_LIST.map(([r, c]) => `${r},${c}`));

const cellAt = (r, c) => makeCellId(r, c);
const vsAt = (r, c) => shadeVar.cell(r + 1, c + 1);
const vpAt = (r, c) => codeVar.cell(r, c);
// Fixed OUTER_RING cell used to pad out-of-bounds diamond slots in per-root NFAs.
const DUMMY_VS = shadeVar.cell(1, 1);

// Enumerate the 73 relative offsets (dr, dc) reachable from a component's
// reading-order root within size <= 9 (dr >= 0, dr + |dc| <= 8, dr > 0 || dc >= 0),
// ordered by Manhattan distance d.
const OFFSETS = [];
for (let d = 0; d <= 8; d++) {
  if (d === 0) {
    OFFSETS.push({ dr: 0, dc: 0, d: 0 });
    continue;
  }
  OFFSETS.push({ dr: 0, dc: d, d });
  for (let dr = 1; dr < d; dr++) {
    OFFSETS.push({ dr, dc: -(d - dr), d });
    OFFSETS.push({ dr, dc: d - dr, d });
  }
  OFFSETS.push({ dr: d, dc: 0, d });
}

// Pack all 135 valid (dr, dc, depth) triples into VS in 6..14 and VP in 0..14.
// For d = 1 the cell is orthogonally adjacent to the root, so BFS depth is 1;
// for d >= 2 parity forces depth in {d, d + 2, ..., <= 8}.
const TRIPLES = [];
const tripleByKey = new Map();
const offsetBuckets = OFFSETS.map(({ dr, dc, d }) => {
  const depths = d <= 1 ? [d] : [];
  if (d >= 2) {
    for (let dep = d; dep <= 8; dep += 2) depths.push(dep);
  }
  const byVs = new Map();
  for (const depth of depths) {
    const id = TRIPLES.length;
    const vs = SMALL_BASE + Math.floor(id / 15);
    const vp = id % 15;
    const entry = { id, dr, dc, depth, vs, vp };
    TRIPLES.push(entry);
    tripleByKey.set(`${dr},${dc},${depth}`, entry);
    if (!byVs.has(vs)) byVs.set(vs, []);
    byVs.get(vs).push(vp);
  }
  return [...byVs.entries()].map(([vs, vps]) => ({ vs, vps }));
});

const ROOT_VS = TRIPLES[0].vs;
const ROOT_VP = TRIPLES[0].vp;

// Offset counts within Manhattan radius <= r (for r = 0..8).
const offsetCountUpTo = (maxD) => OFFSETS.filter(o => o.d <= maxD).length;

const range = (lo, hi) => {
  const out = [];
  for (let i = lo; i <= hi; i++) out.push(i);
  return out;
};

// --- 1. Domains and fixed frame ---

const outerRingCells = range(1, 18).flatMap(sr =>
  range(1, 18)
    .filter(sc => sr === 1 || sr === 18 || sc === 1 || sc === 18)
    .map(sc => shadeVar.cell(sr, sc))
);
const borderCells = range(1, 16).flatMap(r =>
  range(1, 16)
    .filter(c => r === 1 || r === 16 || c === 1 || c === 16)
    .map(c => vsAt(r, c))
);

const domainConstraints = [
  graph.makeReplicate(new Given(cellAt(1, 1), 0, ...DIGITS)),
  ...GIVEN_LIST.map(([r, c, v]) => new Given(cellAt(r, c), v)),
  new Given(topRow, ...POS_RANGE),
  new Given(leftCol, ...POS_RANGE),
  new Replicate(
    [new Given(outerRingCells[0], OUTER_RING)],
    Replicate.encodeTargetCells(outerRingCells, outerRingCells[0], shadeOverlay),
    outerRingCells[0],
  ),
  new Replicate(
    [new Given(borderCells[0], ...BORDER_VS)],
    Replicate.encodeTargetCells(borderCells, borderCells[0], shadeOverlay),
    borderCells[0],
  ),
];

// --- 2. 9x9 sudoku subgrid and 7x7 interior membership ---

const gridMembership = range(1, 16).flatMap(r =>
  range(1, 16)
    .filter(c => !givenSet.has(`${r},${c}`))
    .map(c => {
      const inR = POS_RANGE.filter(r0 => r >= r0 && r <= r0 + 8);
      const outR = POS_RANGE.filter(r0 => !(r >= r0 && r <= r0 + 8));
      const inC = POS_RANGE.filter(c0 => c >= c0 && c <= c0 + 8);
      const outC = POS_RANGE.filter(c0 => !(c >= c0 && c <= c0 + 8));
      const cell = cellAt(r, c);
      if (outR.length === 0 && outC.length === 0) {
        return new Given(cell, ...DIGITS);
      }
      const inParts = [
        ...(outR.length > 0 ? [new Given(topRow, ...inR)] : []),
        ...(outC.length > 0 ? [new Given(leftCol, ...inC)] : []),
        new Given(cell, ...DIGITS),
      ];
      const outCond = (outR.length > 0 && outC.length > 0)
        ? new Or([new Given(topRow, ...outR), new Given(leftCol, ...outC)])
        : (outR.length > 0 ? new Given(topRow, ...outR) : new Given(leftCol, ...outC));
      return new Or([
        new And(inParts),
        new And([outCond, new Given(cell, 0)]),
      ]);
    })
);

const interiorMembership = range(2, 15).flatMap(r =>
  range(2, 15).map(c => {
    const inR = POS_RANGE.filter(r0 => r >= r0 + 1 && r <= r0 + 7);
    const outR = POS_RANGE.filter(r0 => !(r >= r0 + 1 && r <= r0 + 7));
    const inC = POS_RANGE.filter(c0 => c >= c0 + 1 && c <= c0 + 7);
    const outC = POS_RANGE.filter(c0 => !(c >= c0 + 1 && c <= c0 + 7));
    const vs = vsAt(r, c);
    return new Or([
      new And([
        new Given(topRow, ...inR),
        new Given(leftCol, ...inC),
        new Given(vs, INTERIOR),
      ]),
      new And([
        new Or([new Given(topRow, ...outR), new Given(leftCol, ...outC)]),
        new Given(vs, ...NON_INTERIOR_VS),
      ]),
    ]);
  })
);

const sudokuRows = range(1, 16).map(r => {
  const inR = POS_RANGE.filter(r0 => r >= r0 && r <= r0 + 8);
  const outR = POS_RANGE.filter(r0 => !(r >= r0 && r <= r0 + 8));
  const branches = [
    ...(outR.length > 0 ? [new Given(topRow, ...outR)] : []),
    ...POS_RANGE.map(c0 => new And([
      ...(outR.length > 0 ? [new Given(topRow, ...inR)] : []),
      new Given(leftCol, c0),
      new AllDifferent(...range(0, 8).map(dc => cellAt(r, c0 + dc))),
    ])),
  ];
  return new Or(branches);
});

const sudokuCols = range(1, 16).map(c => {
  const inC = POS_RANGE.filter(c0 => c >= c0 && c <= c0 + 8);
  const outC = POS_RANGE.filter(c0 => !(c >= c0 && c <= c0 + 8));
  const branches = [
    ...(outC.length > 0 ? [new Given(leftCol, ...outC)] : []),
    ...POS_RANGE.map(r0 => new And([
      ...(outC.length > 0 ? [new Given(leftCol, ...inC)] : []),
      new Given(topRow, r0),
      new AllDifferent(...range(0, 8).map(dr => cellAt(r0 + dr, c))),
    ])),
  ];
  return new Or(branches);
});

const sudokuBoxes = new Or(
  POS_RANGE.flatMap(r0 =>
    POS_RANGE.map(c0 => new And([
      new Given(topRow, r0),
      new Given(leftCol, c0),
      ...range(0, 2).flatMap(br =>
        range(0, 2).map(bc => new AllDifferent(
          ...range(0, 2).flatMap(dr =>
            range(0, 2).map(dc => cellAt(r0 + 3 * br + dr, c0 + 3 * bc + dc))
          )
        ))
      ),
    ]))
  )
);

// --- 3. Cave global connectivity ---

const caveConnectivity = [
  new ConnectedValues('VS', [UNSHADED]),
  new ConnectedValues('VS', [OUTER_RING, SHADED_O, SHADED_B]),
  new ConnectedValues('VS', [INTERIOR, SHADED_I, SHADED_B]),
];

// --- 4. Per-cell VS/VP/grid coupling ---

// Non-SMALL VS values pin VP = 0; SMALL (VS, VP) pairs must point to an
// in-bounds root (1 <= r - dr <= 16, 1 <= c - dc <= 16).
const codePairKeyCache = new Map();
const getCodePairKey = (r, c) => {
  const key = `${Math.min(r, 9)},${Math.min(c, 8)},${Math.min(17 - c, 8)}`;
  if (!codePairKeyCache.has(key)) {
    codePairKeyCache.set(key, Pair.fnToKey((vs, vp) => {
      if (vs < SMALL_BASE) return vp === 0;
      const t = TRIPLES[(vs - SMALL_BASE) * 15 + vp];
      if (!t) return false;
      const rr = r - t.dr;
      const rc = c - t.dc;
      return rr >= 1 && rr <= 16 && rc >= 1 && rc <= 16;
    }, shape));
  }
  return codePairKeyCache.get(key);
};

// Unnumbered shaded components (SHADED_O/I/B) cannot contain a nonzero digit.
const unnumNoDigitKey = Pair.fnToKey(
  (g, vs) => (vs !== SHADED_O && vs !== SHADED_I && vs !== SHADED_B) || g === 0,
  shape,
);

const cellCoupling = range(1, 16).flatMap(r =>
  range(1, 16).flatMap(c => [
    new Pair(getCodePairKey(r, c), 'valid offset code', vsAt(r, c), vpAt(r, c)),
    new Pair(unnumNoDigitKey, 'unnumbered shaded has no digit', cellAt(r, c), vsAt(r, c)),
  ])
);

// --- 5. Unshaded sightline clues ---

// Multi-segment NFA over [grid(cell), VS(cell)] followed by the cell's 2..4
// orthogonal rays (each up to 9 cells). Skips if grid == 0 or VS != UNSHADED;
// otherwise counts remaining visible unshaded cells down from grid - 1 to 0.
const sightlineSpec = NFA.encodeSpec({
  startState: { phase: 'grid' },
  transition: (state, value) => {
    if (state.phase === 'skip') return state;
    if (value === SEGMENT_BREAK) {
      if (state.phase === 'ray') return { phase: 'ray', rem: state.rem, blocked: 0 };
      return undefined;
    }
    if (state.phase === 'grid') {
      if (value === 0) return { phase: 'skip' };
      if (value >= 1 && value <= 9) return { phase: 'self', rem: value - 1 };
      return undefined;
    }
    if (state.phase === 'self') {
      if (value === UNSHADED) return { phase: 'ray', rem: state.rem, blocked: 0 };
      return { phase: 'skip' };
    }
    if (state.blocked) return state;
    if (value === UNSHADED) {
      if (state.rem === 0) return undefined;
      return { phase: 'ray', rem: state.rem - 1, blocked: 0 };
    }
    return { phase: 'ray', rem: state.rem, blocked: 1 };
  },
  accept: state => state.phase === 'skip' || (state.phase === 'ray' && state.rem === 0),
}, shape, { multiSegment: true });

const sightlineClues = range(1, 16).flatMap(r =>
  range(1, 16).map(c => {
    const up = range(1, Math.min(9, r - 1)).map(k => vsAt(r - k, c));
    const down = range(1, Math.min(9, 16 - r)).map(k => vsAt(r + k, c));
    const left = range(1, Math.min(9, c - 1)).map(k => vsAt(r, c - k));
    const right = range(1, Math.min(9, 16 - c)).map(k => vsAt(r, c + k));
    const rays = [up, down, left, right].filter(ray => ray.length > 0);
    return new NFA(sightlineSpec, 'cave sightline', [cellAt(r, c), vsAt(r, c)], ...rays);
  })
);

// --- 6. Edge consistency & BFS descent for shaded components ---

// 4-cell NFA over [VS(u), VP(u), VS(v), VP(v)] where v = u + (stepR, stepC).
// Enforces: no mixing between UNNUM types or between UNNUM and SMALL; SHADED_O
// never touches INTERIOR; adjacent SMALL cells share the same root and differ
// in BFS depth by 1.
const makeEdgeSpec = (stepR, stepC) => NFA.encodeSpec({
  startState: { phase: 'u_vs' },
  transition: (state, value) => {
    if (state.phase === 'u_vs') {
      if (value === OUTER_RING) return undefined;
      return { phase: 'u_vp', uVs: value };
    }
    if (state.phase === 'u_vp') {
      if (state.uVs < SMALL_BASE) {
        if (value !== 0) return undefined;
        return { phase: 'v_vs_non', uVs: state.uVs };
      }
      const uT = TRIPLES[(state.uVs - SMALL_BASE) * 15 + value];
      if (!uT) return undefined;
      return { phase: 'v_vs_small', dr: uT.dr + stepR, dc: uT.dc + stepC, depth: uT.depth };
    }
    if (state.phase === 'v_vs_non') {
      if (value === OUTER_RING) return undefined;
      const u = state.uVs;
      if (u === SHADED_O && (value === INTERIOR || value === SHADED_I || value === SHADED_B || value >= SMALL_BASE)) {
        return undefined;
      }
      if (u === SHADED_I && (value === SHADED_O || value === SHADED_B || value >= SMALL_BASE)) {
        return undefined;
      }
      if (u === SHADED_B && (value === SHADED_O || value === SHADED_I || value >= SMALL_BASE)) {
        return undefined;
      }
      if (u === INTERIOR && value === SHADED_O) return undefined;
      if (value < SMALL_BASE) return { phase: 'v_vp_zero' };
      return { phase: 'v_vp_any' };
    }
    if (state.phase === 'v_vs_small') {
      if (value === UNSHADED || value === INTERIOR) return { phase: 'v_vp_zero' };
      if (value < SMALL_BASE) return undefined;
      // Both SMALL: v must have offset (state.dr, state.dc) and depth state.depth +/- 1.
      const allowedVps = [];
      for (const nd of [state.depth - 1, state.depth + 1]) {
        const vT = tripleByKey.get(`${state.dr},${state.dc},${nd}`);
        if (vT && vT.vs === value) allowedVps.push(vT.vp);
      }
      if (allowedVps.length === 0) return undefined;
      return { phase: 'v_vp_set', allowed: allowedVps.join(',') };
    }
    if (state.phase === 'v_vp_zero') return value === 0 ? { phase: 'ok' } : undefined;
    if (state.phase === 'v_vp_any') return { phase: 'ok' };
    if (state.phase === 'v_vp_set') {
      return state.allowed.split(',').includes(String(value)) ? { phase: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'ok',
}, shape);

const edgeHSpec = makeEdgeSpec(0, 1);
const edgeVSpec = makeEdgeSpec(1, 0);

const edgeConstraints = [
  ...range(1, 16).flatMap(r =>
    range(1, 15).map(c => new NFA(
      edgeHSpec, 'shaded edge H',
      vsAt(r, c), vpAt(r, c), vsAt(r, c + 1), vpAt(r, c + 1),
    ))
  ),
  ...range(1, 15).flatMap(r =>
    range(1, 16).map(c => new NFA(
      edgeVSpec, 'shaded edge V',
      vsAt(r, c), vpAt(r, c), vsAt(r + 1, c), vpAt(r + 1, c),
    ))
  ),
];

// 4-cell NFA over [VS(u), VP(u), VS(w), VP(w)] where w = u + (stepR, stepC).
// Accepts iff u is a non-root SMALL cell and w is a SMALL cell with the same
// root and depth(w) = depth(u) - 1.
const makeParentSpec = (stepR, stepC) => NFA.encodeSpec({
  startState: { phase: 'u_vs' },
  transition: (state, value) => {
    if (state.phase === 'u_vs') {
      if (value < SMALL_BASE) return undefined;
      return { phase: 'u_vp', uVs: value };
    }
    if (state.phase === 'u_vp') {
      const uT = TRIPLES[(state.uVs - SMALL_BASE) * 15 + value];
      if (!uT || uT.depth === 0) return undefined;
      const wT = tripleByKey.get(`${uT.dr + stepR},${uT.dc + stepC},${uT.depth - 1}`);
      if (!wT) return undefined;
      return { phase: 'w_vs', vs: wT.vs, vp: wT.vp };
    }
    if (state.phase === 'w_vs') {
      return value === state.vs ? { phase: 'w_vp', vp: state.vp } : undefined;
    }
    if (state.phase === 'w_vp') {
      return value === state.vp ? { phase: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'ok',
}, shape);

const parentSpecs = [
  { dr: -1, dc: 0, spec: makeParentSpec(-1, 0), name: 'parent N' },
  { dr: 1, dc: 0, spec: makeParentSpec(1, 0), name: 'parent S' },
  { dr: 0, dc: -1, spec: makeParentSpec(0, -1), name: 'parent W' },
  { dr: 0, dc: 1, spec: makeParentSpec(0, 1), name: 'parent E' },
];

const notSmallOrRootKey = Pair.fnToKey(
  (vs, vp) => vs < SMALL_BASE || (vs === ROOT_VS && vp === ROOT_VP),
  shape,
);

const bfsDescent = range(1, 16).flatMap(r =>
  range(1, 16).map(c => new Or([
    new Pair(notSmallOrRootKey, 'not small non-root', vsAt(r, c), vpAt(r, c)),
    ...parentSpecs
      .filter(({ dr, dc }) => r + dr >= 1 && r + dr <= 16 && c + dc >= 1 && c + dc <= 16)
      .map(({ dr, dc, spec, name }) => new NFA(
        spec, name,
        vsAt(r, c), vpAt(r, c), vsAt(r + dr, c + dc), vpAt(r + dr, c + dc),
      )),
  ]))
);

// --- 7. Per-root SMALL shaded component checks (size, digits, edge contact) ---
//
// Each check is a top-level NFA shared across all 256 candidate roots (so its
// compiled spec serializes once). Out-of-bounds diamond slots are padded with
// DUMMY_VS (pinned to OUTER_RING = 2, which never matches SMALL codes 6..14).

// If the candidate root is a SMALL root, requires at least one cell in its
// 73-cell diamond pointing to it to carry a nonzero digit (1-9).
const smallHasDigitSpec = NFA.encodeSpec({
  startState: { phase: 'vs', k: 0 },
  transition: (state, value) => {
    if (state.phase === 'done') return state;
    if (state.phase === 'vs') {
      if (state.k === 0) {
        return value === ROOT_VS ? { phase: 'vp', k: 0, b: 0 } : { phase: 'done' };
      }
      const bIdx = offsetBuckets[state.k].findIndex(b => b.vs === value);
      if (bIdx >= 0) return { phase: 'vp', k: state.k, b: bIdx };
      return { phase: 'skip_vp', k: state.k };
    }
    if (state.phase === 'skip_vp') return { phase: 'skip_g', k: state.k };
    if (state.phase === 'vp') {
      if (state.k === 0) {
        return value === ROOT_VP ? { phase: 'check_g', k: 0 } : { phase: 'done' };
      }
      const matched = offsetBuckets[state.k][state.b].vps.includes(value);
      return matched ? { phase: 'check_g', k: state.k } : { phase: 'skip_g', k: state.k };
    }
    if (state.phase === 'check_g') {
      if (value >= 1 && value <= 9) return { phase: 'done' };
      return state.k + 1 < OFFSETS.length ? { phase: 'vs', k: state.k + 1 } : undefined;
    }
    if (state.phase === 'skip_g') {
      return state.k + 1 < OFFSETS.length ? { phase: 'vs', k: state.k + 1 } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape);

// For a fixed digit d in 1..9: if the candidate root is a SMALL root, either
// (branch 'no_d') no cell in its 73-cell diamond pointing to it holds digit d,
// or (branch 'cnt') exactly d cells within Manhattan radius <= min(d, 8) point
// to it. Together across d = 1..9 plus smallHasDigitSpec, every SMALL component
// has at least one digit, all its digits equal the same d, and its exact size is d.
const makeIfDigitThenSizeSpec = (d) => {
  const countLen = offsetCountUpTo(Math.min(d, 8));
  return NFA.encodeSpec({
    startState: { phase: 'root_vs' },
    transition: (state, value) => {
      if (state.phase === 'done') return state;
      if (state.phase === 'root_vs') {
        return value === ROOT_VS ? { phase: 'root_vp' } : { phase: 'done' };
      }
      if (state.phase === 'root_vp') {
        if (value !== ROOT_VP) return { phase: 'done' };
        // Nondeterministically choose: forbid digit d everywhere, or enforce size === d.
        return [
          { phase: 'nd_check_g', k: 0 },
          { phase: 'cnt_skip_g', k: 0, count: 1 },
        ];
      }
      // Branch A: no cell pointing to this root has grid === d.
      if (state.phase === 'nd_vs') {
        const bIdx = offsetBuckets[state.k].findIndex(b => b.vs === value);
        if (bIdx >= 0) return { phase: 'nd_vp', k: state.k, b: bIdx };
        return { phase: 'nd_skip_vp', k: state.k };
      }
      if (state.phase === 'nd_skip_vp') return { phase: 'nd_skip_g', k: state.k };
      if (state.phase === 'nd_vp') {
        const matched = offsetBuckets[state.k][state.b].vps.includes(value);
        return matched ? { phase: 'nd_check_g', k: state.k } : { phase: 'nd_skip_g', k: state.k };
      }
      if (state.phase === 'nd_check_g') {
        if (value === d) return undefined;
        return state.k + 1 < OFFSETS.length
          ? { phase: 'nd_vs', k: state.k + 1 }
          : { phase: 'done' };
      }
      if (state.phase === 'nd_skip_g') {
        return state.k + 1 < OFFSETS.length
          ? { phase: 'nd_vs', k: state.k + 1 }
          : { phase: 'done' };
      }
      // Branch B: exact cell count === d within countLen offsets (ignores grid).
      if (state.phase === 'cnt_skip_g') {
        const rem = countLen - 1 - state.k;
        if (state.count + rem < d) return undefined;
        if (state.k + 1 >= countLen) {
          return state.count === d ? { phase: 'done' } : undefined;
        }
        return { phase: 'cnt_vs', k: state.k + 1, count: state.count };
      }
      if (state.phase === 'cnt_vs') {
        const bIdx = offsetBuckets[state.k].findIndex(b => b.vs === value);
        if (bIdx >= 0) return { phase: 'cnt_vp', k: state.k, count: state.count, b: bIdx };
        return { phase: 'cnt_skip_vp', k: state.k, count: state.count };
      }
      if (state.phase === 'cnt_skip_vp') {
        return { phase: 'cnt_skip_g', k: state.k, count: state.count };
      }
      if (state.phase === 'cnt_vp') {
        const matched = offsetBuckets[state.k][state.b].vps.includes(value);
        const nextCount = matched ? state.count + 1 : state.count;
        if (nextCount > d) return undefined;
        return { phase: 'cnt_skip_g', k: state.k, count: nextCount };
      }
      return undefined;
    },
    accept: state => state.phase === 'done',
  }, shape);
};

// If the candidate root is a SMALL root, checks that at least one cell in its
// 73-cell diamond pointing to it has an 18x18 VS neighbour equal to INTERIOR or
// OUTER_RING (touching an edge of the cave).
const smallEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'vs', k: 0 },
  transition: (state, value) => {
    if (state.phase === 'done') return state;
    if (state.phase === 'vs') {
      if (state.k === 0) {
        return value === ROOT_VS ? { phase: 'vp', k: 0, b: 0 } : { phase: 'done' };
      }
      const bIdx = offsetBuckets[state.k].findIndex(b => b.vs === value);
      if (bIdx >= 0) return { phase: 'vp', k: state.k, b: bIdx };
      return { phase: 'skip_vp', k: state.k };
    }
    if (state.phase === 'skip_vp') {
      return { phase: 'skip_nb', k: state.k, rem: 4 };
    }
    if (state.phase === 'vp') {
      if (state.k === 0) {
        return value === ROOT_VP ? { phase: 'check_nb', k: 0, rem: 4 } : { phase: 'done' };
      }
      const matched = offsetBuckets[state.k][state.b].vps.includes(value);
      return matched
        ? { phase: 'check_nb', k: state.k, rem: 4 }
        : { phase: 'skip_nb', k: state.k, rem: 4 };
    }
    if (state.phase === 'check_nb') {
      if (value === INTERIOR || value === OUTER_RING) return { phase: 'done' };
      if (state.rem > 1) return { phase: 'check_nb', k: state.k, rem: state.rem - 1 };
      return state.k + 1 < OFFSETS.length ? { phase: 'vs', k: state.k + 1 } : undefined;
    }
    if (state.phase === 'skip_nb') {
      if (state.rem > 1) return { phase: 'skip_nb', k: state.k, rem: state.rem - 1 };
      return state.k + 1 < OFFSETS.length ? { phase: 'vs', k: state.k + 1 } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape);

const ifDigitSizeSpecs = DIGITS.map(d => ({ d, spec: makeIfDigitThenSizeSpec(d) }));

const smallRootChecks = range(1, 16).flatMap(r =>
  range(1, 16).flatMap(c => {
    const diamondCells = OFFSETS.flatMap(({ dr, dc }) => {
      const ur = r + dr;
      const uc = c + dc;
      return (ur >= 1 && ur <= 16 && uc >= 1 && uc <= 16)
        ? [vsAt(ur, uc), vpAt(ur, uc), cellAt(ur, uc)]
        : [DUMMY_VS, DUMMY_VS, DUMMY_VS];
    });
    const edgeCells = OFFSETS.flatMap(({ dr, dc }) => {
      const ur = r + dr;
      const uc = c + dc;
      if (ur < 1 || ur > 16 || uc < 1 || uc > 16) {
        return [DUMMY_VS, DUMMY_VS, DUMMY_VS, DUMMY_VS, DUMMY_VS, DUMMY_VS];
      }
      return [
        vsAt(ur, uc),
        vpAt(ur, uc),
        shadeVar.cell(ur, uc + 1),
        shadeVar.cell(ur + 2, uc + 1),
        shadeVar.cell(ur + 1, uc),
        shadeVar.cell(ur + 1, uc + 2),
      ];
    });
    return [
      new NFA(smallHasDigitSpec, 'small shaded has digit', ...diamondCells),
      ...ifDigitSizeSpecs.map(({ d, spec }) => new NFA(spec, `shaded size if ${d}`, ...diamondCells)),
      new NFA(smallEdgeSpec, 'small shaded touches edge', ...edgeCells),
    ];
  })
);

return [
  shape,
  posVar,
  shadeVar,
  codeVar,
  ...domainConstraints,
  ...gridMembership,
  ...interiorMembership,
  ...sudokuRows,
  ...sudokuCols,
  sudokuBoxes,
  ...caveConnectivity,
  ...cellCoupling,
  ...sightlineClues,
  ...edgeConstraints,
  ...bfsDescent,
  ...smallRootChecks,
];
