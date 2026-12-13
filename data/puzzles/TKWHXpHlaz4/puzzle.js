// Title: The Popular Pond
// Author: 99%Sneaky
// Video: https://www.youtube.com/watch?v=TKWHXpHlaz4
// Source: https://sudokupad.app/c0rebcbl3j

// Rules:
// - Anglers (13x13, no Sudoku house rules): from each of the 19 outside clues,
//   draw an orthogonal path beginning at the nearest grid cell and ending at a
//   fish. All empty cells are used; paths do not cross themselves, each other,
//   or fish. Numbered clues give the path length (cells occupied, including the
//   fish); '?' clues have unknown length.
// - Whose Line is it Anyway?: no two paths of the same length may touch
//   orthogonally or diagonally.
// - Answer Check: cells on each '?' path carry (length mod 10). Cells on
//   numbered paths are unfilled in the answer check and are fixed to sentinel
//   value 10 on the main board so every cell is uniquely determined.
//
// Encoding overview (Raw 13x13, alphabet 0-12; 851 search cells total):
// - Main board: 0..9 = ones digit of length for '?' paths; 10 = numbered path.
// - VP (13x13): path index within group (0..12 for numbered, 0..5 for '?').
//   Together, (board === 10, VP) uniquely identifies all 19 paths in 1 overlay.
// - VD (13x13): directed link shape along path (start -> fish).
// - VH, VL (13x13): base-10 step index pos = 10*VH + VL (1 at start, +1 per
//   step, no wrap-around, which also forbids phantom cycles). Since numbered
//   paths sum to 115 and each of the 6 '?' paths has length >= 2, max path
//   length is 169 - 115 - 10 = 44 (fits in VH in 0..4, VL in 0..9).
// - VQ (6 vars): tens digit floor(length / 10) for each of the 6 '?' paths.

const shape = new Shape('13x13', '0-12', 'Raw');
const graph = cellGraph(shape);

const vp = graph.makeOverlay('VP');
const vd = graph.makeOverlay('VD');
const vh = graph.makeOverlay('VH');
const vl = graph.makeOverlay('VL');
const vq = new Var('Q', 'q_len_hi', 6);
const vqCells = vq.cells();

// Drawn outside numbered clues (13) from the puzzle frame: [row, col, length].
const NUM_CLUES = [
  [1, 2, 6],   // top C2
  [1, 6, 2],   // top C6
  [1, 8, 7],   // top C8
  [1, 13, 17], // top C13
  [6, 13, 12], // right R6
  [7, 13, 4],  // right R7
  [9, 13, 8],  // right R9
  [13, 3, 7],  // bottom C3
  [3, 1, 6],   // left R3
  [8, 1, 11],  // left R8
  [9, 1, 5],   // left R9
  [10, 1, 13], // left R10
  [12, 1, 17], // left R12
];
const NUM_LENS = NUM_CLUES.map(([, , len]) => len);

// Drawn outside '?' clues (6) from the puzzle frame: [row, col].
const Q_CLUES = [
  [1, 10],  // top C10
  [2, 13],  // right R2
  [5, 13],  // right R5
  [11, 13], // right R11
  [13, 13], // right R13
  [13, 7],  // bottom C7
];

// Drawn fish cells (19) from the grid underlays: [row, col].
const FISH_COORDS = [
  [1, 1], [1, 4], [1, 7],
  [2, 4], [2, 10],
  [4, 4],
  [6, 4],
  [7, 2], [7, 10],
  [8, 10], [8, 13],
  [9, 3], [9, 8],
  [10, 6], [10, 9], [10, 13],
  [12, 7], [12, 10],
  [13, 10],
];

const numStartSet = new Set(NUM_CLUES.map(([r, c]) => makeCellId(r, c)));
const qStartSet = new Set(Q_CLUES.map(([r, c]) => makeCellId(r, c)));
const fishSet = new Set(FISH_COORDS.map(([r, c]) => makeCellId(r, c)));

const roleOf = (id) =>
  (numStartSet.has(id) || qStartSet.has(id)) ? 'S' : fishSet.has(id) ? 'F' : 'I';

// Directions: 0=N, 1=E, 2=S, 3=W.
// VD codes: role 'S' uses 0..3 as outDir; role 'F' uses 0..3 as inDir;
// role 'I' uses 0..11 as the 12 ordered (inDir, outDir) pairs with inDir !== outDir.
const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
const opp = (d) => (d + 2) % 4;
const INTERIOR_PAIRS = [0, 1, 2, 3].flatMap((i) =>
  [0, 1, 2, 3].filter((o) => o !== i).map((o) => [i, o])
);

const inDirOf = (role, code) =>
  role === 'S' ? -1 : role === 'F' ? (code < 4 ? code : -2) : (code < 12 ? INTERIOR_PAIRS[code][0] : -2);
const outDirOf = (role, code) =>
  role === 'F' ? -1 : role === 'S' ? (code < 4 ? code : -2) : (code < 12 ? INTERIOR_PAIRS[code][1] : -2);

const allCellIds = graph.cells();
const nonStartIds = allCellIds.filter((id) => roleOf(id) !== 'S');
const originId = allCellIds[0];

// Stamp the full-layer domains once; narrower start/border/fish Givens intersect cleanly.
const vdRestricted = allCellIds.flatMap((id) => {
  const role = roleOf(id);
  const maxCode = role === 'I' ? 12 : 4;
  const validVd = Array.from({ length: maxCode }, (_, code) => code).filter((code) => {
    const iDir = inDirOf(role, code);
    const oDir = outDirOf(role, code);
    const iOk = iDir === -1 || graph.step(id, DIRS[iDir][0], DIRS[iDir][1]) !== null;
    const oOk = oDir === -1 || graph.step(id, DIRS[oDir][0], DIRS[oDir][1]) !== null;
    return iOk && oOk;
  });
  return validVd.length === 12 ? [] : [new Given(vd.at(id), ...validVd)];
});

const layerDomains = [
  vd.makeReplicate(new Given(vd.at(originId), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11)),
  ...vdRestricted,
  vh.makeReplicate(new Given(vh.at(originId), 0, 1, 2, 3, 4)),
  vl.makeReplicate(new Given(vl.at(originId), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  ...vqCells.map((cell) => new Given(cell, 0, 1, 2, 3, 4)),
];

const startPins = [
  ...NUM_CLUES.flatMap(([r, c], idx) => {
    const id = makeCellId(r, c);
    return [
      new Given(id, 10),
      new Given(vp.at(id), idx),
      new Given(vh.at(id), 0),
      new Given(vl.at(id), 1),
    ];
  }),
  ...Q_CLUES.flatMap(([r, c], qIdx) => {
    const id = makeCellId(r, c);
    return [
      new Given(id, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
      new Given(vp.at(id), qIdx),
      new Given(vh.at(id), 0),
      new Given(vl.at(id), 1),
    ];
  }),
];

// On every non-start cell, board 0..9 pairs with VP 0..5 ('?' paths) and board 10
// pairs with VP 0..12 (numbered paths). This also excludes board values 11 and 12.
const bVpKey = Pair.fnToKey(
  (b, p) => (b <= 9 && p <= 5) || (b === 10 && p <= 12),
  shape
);
const boardPathGroup = nonStartIds.map((id) =>
  new Pair(bVpKey, 'board_path_group', id, vp.at(id))
);

// Cached Pair keys and NFA specs indexed by endpoint roles and direction (1=E, 2=S).
const linkKeyCache = new Map();
const getLinkKey = (roleU, roleV, d) => {
  const tag = `${roleU}_${roleV}_${d}`;
  if (!linkKeyCache.has(tag)) {
    const od = opp(d);
    linkKeyCache.set(tag, Pair.fnToKey((a, b) => {
      const iu = inDirOf(roleU, a);
      const ou = outDirOf(roleU, a);
      const iv = inDirOf(roleV, b);
      const ov = outDirOf(roleV, b);
      if (iu === -2 || ou === -2 || iv === -2 || ov === -2) return false;
      return (ou === d) === (iv === od) && (iu === d) === (ov === od);
    }, shape));
  }
  return linkKeyCache.get(tag);
};

// Equal-value propagation along a used edge: reads [VD(u), X(u), X(v)].
// States: 'start' -> 'eq' (if VD(u) uses edge d) or 'ok' (unused);
// 'eq' remembers X(u) and requires X(v) === X(u).
const propSpecCache = new Map();
const getPropSpec = (roleU, d) => {
  const tag = `${roleU}_${d}`;
  if (!propSpecCache.has(tag)) {
    propSpecCache.set(tag, NFA.encodeSpec({
      startState: 'start',
      transition: (s, v) => {
        if (s === 'start') {
          const iu = inDirOf(roleU, v);
          const ou = outDirOf(roleU, v);
          if (iu === -2 || ou === -2) return undefined;
          return (iu === d || ou === d) ? 'eq' : 'ok';
        }
        if (s === 'ok') return 'ok';
        if (s === 'eq') return { need: v };
        return v === s.need ? 'ok' : undefined;
      },
      accept: (s) => s === 'ok',
    }, shape));
  }
  return propSpecCache.get(tag);
};

// Directed step-position increment: reads [VD(u), VH(u), VL(u), VH(v), VL(v)].
// States: 'fwd' (u->v: posV = posU + 1), 'bwd' (v->u: posV = posU - 1), or 'ok' (unused).
// Rejects pos < 1 or pos > 49 (no wrap-around, so directed cycles are impossible).
const stepSpecCache = new Map();
const getStepSpec = (roleU, d) => {
  const tag = `${roleU}_${d}`;
  if (!stepSpecCache.has(tag)) {
    stepSpecCache.set(tag, NFA.encodeSpec({
      startState: 'start',
      transition: (s, v) => {
        if (s === 'start') {
          const iu = inDirOf(roleU, v);
          const ou = outDirOf(roleU, v);
          if (iu === -2 || ou === -2) return undefined;
          if (ou === d) return 'fwd';
          if (iu === d) return 'bwd';
          return 'ok';
        }
        if (s === 'ok') return 'ok';
        if (s === 'fwd' || s === 'bwd') {
          return v <= 4 ? { t: s, hi: v } : undefined;
        }
        if (s.t === 'fwd' || s.t === 'bwd') {
          if (v > 9) return undefined;
          const posU = 10 * s.hi + v;
          const posV = s.t === 'fwd' ? posU + 1 : posU - 1;
          if (posU < 1 || posV < 1 || posV > 49) return undefined;
          return { t: 'need_hi', hi: Math.floor(posV / 10), lo: posV % 10 };
        }
        if (s.t === 'need_hi') {
          return v === s.hi ? { t: 'need_lo', lo: s.lo } : undefined;
        }
        if (s.t === 'need_lo') {
          return v === s.lo ? 'ok' : undefined;
        }
        return undefined;
      },
      accept: (s) => s === 'ok',
    }, shape));
  }
  return stepSpecCache.get(tag);
};

const orthoEdges = allCellIds.flatMap((u) => {
  const roleU = roleOf(u);
  return [1, 2].flatMap((d) => {
    const v = graph.step(u, DIRS[d][0], DIRS[d][1]);
    return v === null ? [] : [{ u, v, roleU, roleV: roleOf(v), d }];
  });
});

// Group link-agreement Pairs by (roleU, roleV, direction) so large interior sets use Replicate.
const linkPairGroups = new Map();
for (const e of orthoEdges) {
  const tag = `${e.roleU}_${e.roleV}_${e.d}`;
  if (!linkPairGroups.has(tag)) linkPairGroups.set(tag, []);
  linkPairGroups.get(tag).push(e);
}
const linkConstraints = [...linkPairGroups.values()].flatMap((edges) => {
  const first = edges[0];
  const key = getLinkKey(first.roleU, first.roleV, first.d);
  if (edges.length >= 4) {
    const originStep = graph.step(originId, DIRS[first.d][0], DIRS[first.d][1]);
    return [vd.makeReplicate(
      new Pair(key, 'link_agree', vd.at(originId), vd.at(originStep)),
      vd.at(edges.map((e) => e.u))
    )];
  }
  return edges.map((e) => new Pair(key, 'link_agree', vd.at(e.u), vd.at(e.v)));
});

const edgePropConstraints = orthoEdges.flatMap(({ u, v, roleU, d }) => [
  new NFA(getPropSpec(roleU, d), 'prop_board', vd.at(u), u, v),
  new NFA(getPropSpec(roleU, d), 'prop_path', vd.at(u), vp.at(u), vp.at(v)),
  new NFA(getStepSpec(roleU, d), 'step_inc', vd.at(u), vh.at(u), vl.at(u), vh.at(v), vl.at(v)),
]);

// Fish endpoint length check: reads [B(f), VL(f), VP(f), VH(f), VQ1..VQ6].
// If B(f) === 10 (numbered path k = VP(f)), requires 10*VH(f) + VL(f) === NUM_LENS[k].
// If B(f) <= 9 ('?' path q = VP(f)), requires VL(f) === B(f) and VQ[q] === VH(f).
const fishSpec = NFA.encodeSpec({
  startState: 'start',
  transition: (s, v) => {
    if (s === 'start') {
      if (v <= 9) return { t: 'q_lo', lo: v };
      if (v === 10) return { t: 'n_lo' };
      return undefined;
    }
    if (s === 'ok') return 'ok';
    if (s.t === 'q_lo') return v === s.lo ? { t: 'q_vp' } : undefined;
    if (s.t === 'n_lo') return v <= 9 ? { t: 'n_vp', lo: v } : undefined;
    if (s.t === 'q_vp') return v <= 5 ? { t: 'q_hi', q: v } : undefined;
    if (s.t === 'n_vp') {
      const len = NUM_LENS[v];
      if (len === undefined || len % 10 !== s.lo) return undefined;
      return { t: 'n_hi', hi: Math.floor(len / 10) };
    }
    if (s.t === 'q_hi') return v <= 4 ? { t: 'check_q', q: s.q, hi: v, i: 0 } : undefined;
    if (s.t === 'n_hi') return v === s.hi ? 'ok' : undefined;
    if (s.t === 'check_q') {
      if (v > 4) return undefined;
      if (s.i === s.q) return v === s.hi ? 'ok' : undefined;
      return { t: 'check_q', q: s.q, hi: s.hi, i: s.i + 1 };
    }
    return undefined;
  },
  accept: (s) => s === 'ok',
}, shape);

const fishConstraints = FISH_COORDS.map(([r, c]) => {
  const f = makeCellId(r, c);
  return new NFA(fishSpec, 'fish_length', f, vl.at(f), vp.at(f), vh.at(f), ...vqCells);
});

// No-touch rule across all king-adjacent pairs (u, v):
// Reads [B(u), B(v), VP(u), VP(v), VQ1..VQ6].
// Rejects iff u and v belong to different paths with equal length:
// - Both numbered (B=10): rejects different paths sharing a repeated length (6, 7, 17).
// - Both '?' (B<=9): if B(u)===B(v) and VP(u)!==VP(v), requires VQ[VP(u)] !== VQ[VP(v)].
// - One '?' (q, B=lo) and one numbered (k): if NUM_LENS[k]%10 === lo,
//   requires VQ[q] !== floor(NUM_LENS[k]/10).
const REPEATED_NUM_LENS = new Set([6, 7, 17]);
const NUM_ONES_DIGITS = new Set(NUM_LENS.map((l) => l % 10));

const noTouchSpec = NFA.encodeSpec({
  startState: 'start',
  transition: (s, v) => {
    if (s === 'start') return v <= 10 ? { t: 'bu', bu: v } : undefined;
    if (s === 'ok') return 'ok';
    if (s.t === 'bu') {
      if (v > 10) return undefined;
      if (s.bu === 10 && v === 10) return { t: 'nn' };
      if (s.bu <= 9 && v <= 9) return s.bu === v ? { t: 'qq' } : 'ok';
      if (s.bu <= 9 && v === 10) return NUM_ONES_DIGITS.has(s.bu) ? { t: 'qn', lo: s.bu } : 'ok';
      return NUM_ONES_DIGITS.has(v) ? { t: 'nq', lo: v } : 'ok';
    }
    if (s.t === 'nn') {
      const len = NUM_LENS[v];
      if (len === undefined) return undefined;
      return REPEATED_NUM_LENS.has(len) ? { t: 'nn2', pu: v, len } : 'ok';
    }
    if (s.t === 'qq') return v <= 5 ? { t: 'qq2', pu: v } : undefined;
    if (s.t === 'qn') return v <= 5 ? { t: 'qn2', q: v, lo: s.lo } : undefined;
    if (s.t === 'nq') {
      const len = NUM_LENS[v];
      if (len === undefined) return undefined;
      return len % 10 === s.lo ? { t: 'nq2', hi: Math.floor(len / 10) } : 'ok';
    }
    if (s.t === 'nn2') {
      const len = NUM_LENS[v];
      if (len === undefined) return undefined;
      return (v !== s.pu && len === s.len) ? undefined : 'ok';
    }
    if (s.t === 'qq2') {
      if (v > 5) return undefined;
      if (v === s.pu) return 'ok';
      const a = Math.min(s.pu, v);
      const b = Math.max(s.pu, v);
      return { t: 'diff', a, b, i: 0 };
    }
    if (s.t === 'qn2') {
      const len = NUM_LENS[v];
      if (len === undefined) return undefined;
      if (len % 10 !== s.lo) return 'ok';
      return { t: 'forbid', q: s.q, hi: Math.floor(len / 10), i: 0 };
    }
    if (s.t === 'nq2') {
      if (v > 5) return undefined;
      return { t: 'forbid', q: v, hi: s.hi, i: 0 };
    }
    if (s.t === 'forbid') {
      if (v > 4) return undefined;
      if (s.i === s.q) return v === s.hi ? undefined : 'ok';
      return { t: 'forbid', q: s.q, hi: s.hi, i: s.i + 1 };
    }
    if (s.t === 'diff') {
      if (v > 4) return undefined;
      if (s.i === s.a) return { t: 'forbid', q: s.b, hi: v, i: s.i + 1 };
      return { t: 'diff', a: s.a, b: s.b, i: s.i + 1 };
    }
    return undefined;
  },
  accept: (s) => s === 'ok',
}, shape);

const noTouchConstraints = graph.cells().flatMap((u) =>
  graph.kingNeighbours(u)
    .filter((v) => u < v)
    .map((v) => new NFA(noTouchSpec, 'no_same_length_touch', u, v, vp.at(u), vp.at(v), ...vqCells))
);

return [
  shape,
  vp.toVar('path_id'),
  vd.toVar('link_dir'),
  vh.toVar('step_hi'),
  vl.toVar('step_lo'),
  vq,
  ...layerDomains,
  ...startPins,
  ...boardPathGroup,
  ...linkConstraints,
  ...edgePropConstraints,
  ...fishConstraints,
  ...noTouchConstraints,
];
