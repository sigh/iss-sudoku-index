// Title: The Snake Nest
// Author: Matyas Martinka
// Video: https://www.youtube.com/watch?v=FDWJR8ITSJc
// Source: https://app.crackingthecryptic.com/webapp/LJQfd6G3JQ

// Rules encoded (from the video description):
// - Normal 9x9 Sudoku rules with 8 givens (digits 1..8).
// - Cells not covered by snakes form 8 orthogonally connected 'snake eggs' of
//   sizes 1..8, not touching orthogonally (may touch diagonally).
// - Egg of size n contains digits 1..n once each; given digit n lies in egg n.
// - The remaining 45 cells form a single orthogonally connected snake nest with
//   no 2x2 fully covered by snakes.
// - The 45 snake cells partition into vertex-disjoint simple orthogonal paths
//   ('snakes'), each with distinct head and tail cells ("The head and tail cell
//   of each snake need to be determined" / "must contain the same digit").
// - No snake touches itself orthogonally (diagonal self-touch allowed);
//   separate snakes may touch orthogonally anywhere, including at heads/tails.
// - Each snake's head and tail contain the same digit; digits along a snake are
//   otherwise unrestricted.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// 8 givens from the puzzle grid; each given digit n is the highest digit of egg n.
const GIVENS = [
  { cell: 'R9C5', digit: 1 },
  { cell: 'R2C8', digit: 2 },
  { cell: 'R3C7', digit: 3 },
  { cell: 'R4C8', digit: 4 },
  { cell: 'R8C7', digit: 5 },
  { cell: 'R2C1', digit: 6 },
  { cell: 'R2C3', digit: 7 },
  { cell: 'R7C3', digit: 8 },
];

// Overlays (all values in 1..9):
// - VE: 1..8 = egg of size n, 9 = snake cell.
// - VP / VN: per-cell predecessor / successor direction along a snake:
//   1 = OFF (egg), 2 = END (HEAD in VP, TAIL in VN), 3 = N, 4 = E, 5 = S, 6 = W.
// - VR / VC: head coordinates (row, col) broadcast along each snake (1 when OFF).
// - VH: head digit broadcast along each snake (1 when OFF).
// - VQ / VM: 0-based position along the snake (0..44) split base-9 as
//   pos = 9 * (VQ - 1) + (VM - 1), strictly increasing along links to forbid
//   cycles (VQ in 1..5, VM in 1..9; both 1 when OFF or HEAD).
const VE = graph.makeOverlay('VE');
const VP = graph.makeOverlay('VP');
const VN = graph.makeOverlay('VN');
const VR = graph.makeOverlay('VR');
const VC = graph.makeOverlay('VC');
const VH = graph.makeOverlay('VH');
const VQ = graph.makeOverlay('VQ');
const VM = graph.makeOverlay('VM');

const SNAKE = 9;
const OFF = 1;
const END = 2;
const DIR_N = 3;
const DIR_E = 4;
const DIR_S = 5;
const DIR_W = 6;

const allCells = graph.cells();
const givenMap = new Map(GIVENS.map(({ cell, digit }) => [cell, digit]));
const givenCoords = GIVENS.map(({ cell, digit }) => ({
  cell,
  digit,
  ...parseCellId(cell),
}));

const manhattan = (a, b) => Math.abs(a.row - b.row) + Math.abs(a.col - b.col);

// Directed orthogonal edges: east (u -> right) and south (u -> down).
const horizEdges = allCells.flatMap((u) => {
  const v = graph.step(u, 0, 1);
  return v ? [[u, v]] : [];
});
const vertEdges = allCells.flatMap((u) => {
  const v = graph.step(u, 1, 0);
  return v ? [[u, v]] : [];
});

// Grid givens and egg anchor pins.
const givens = GIVENS.flatMap(({ cell, digit }) => [
  new Given(cell, digit),
  new Given(VE.at(cell), digit),
]);

// Sound domain restriction on VE: egg n is connected of size n containing its
// given cell, so any cell at Manhattan distance >= n cannot belong to egg n.
const eggReachDomains = allCells.flatMap((cell) => {
  if (givenMap.has(cell)) return [];
  const rc = parseCellId(cell);
  const allowed = [
    ...givenCoords
      .filter((g) => manhattan(rc, g) <= g.digit - 1)
      .map((g) => g.digit),
    SNAKE,
  ];
  return allowed.length < 9 ? [new Given(VE.at(cell), ...allowed)] : [];
});

// Connectedness and exact sizes: 8 eggs of sizes 1..8, 1 snake nest of 45 cells.
const connectivity = [
  ...GIVENS.map(({ digit }) => new ConnectedValues('VE', digit, digit)),
  new ConnectedValues('VE', SNAKE, 45),
];

// Separate eggs may not touch orthogonally.
const eggNoTouchKey = Pair.fnToKey(
  (a, b) => a === SNAKE || b === SNAKE || a === b,
  shape,
);
const eggNoTouch = [
  VE.makeReplicate(
    new Pair(eggNoTouchKey, 'egg-no-touch', VE.at('R1C1'), VE.at('R1C2')),
    VE.at(horizEdges.map(([u]) => u)),
  ),
  VE.makeReplicate(
    new Pair(eggNoTouchKey, 'egg-no-touch', VE.at('R1C1'), VE.at('R2C1')),
    VE.at(vertEdges.map(([u]) => u)),
  ),
];

// No 2x2 block is completely covered by snakes.
// States: 'all9' until a non-snake (egg) cell is seen, then 'hasEgg'.
const no2x2SnakeSpec = NFA.encodeSpec({
  startState: 'all9',
  transition: (s, v) => (s === 'hasEgg' || v !== SNAKE ? 'hasEgg' : 'all9'),
  accept: (s) => s === 'hasEgg',
}, shape);
const blockTopLefts = allCells.filter((c) => graph.block(c, 2, 2) !== null);
const no2x2Snake = [
  VE.makeReplicate(
    new NFA(no2x2SnakeSpec, 'no-2x2-snake', ...VE.at(graph.block('R1C1', 2, 2))),
    VE.at(blockTopLefts),
  ),
];

// Egg digit bounds: every cell of egg n holds a digit <= n.
const eggMaxDigitKey = Pair.fnToKey(
  (ve, d) => ve === SNAKE || d <= ve,
  shape,
);
const eggMaxDigit = allCells.map((cell) => (
  new Pair(eggMaxDigitKey, 'egg-max-digit', VE.at(cell), cell)
));

// Egg digit completeness: for each egg n (n >= 2) and each digit d in 1..n,
// exactly one reachable cell has VE = n and grid digit = d.
// States: { phase: 've'|'hit'|'skip', count: 0|1 }; rejects a second match.
const makeEggDigitSpec = (eggSize, digit) => NFA.encodeSpec({
  startState: { phase: 've', count: 0 },
  transition: ({ phase, count }, v) => {
    if (phase === 've') {
      return { phase: v === eggSize ? 'hit' : 'skip', count };
    }
    if (phase === 'skip') return { phase: 've', count };
    if (v === digit) {
      return count === 0 ? { phase: 've', count: 1 } : undefined;
    }
    return { phase: 've', count };
  },
  accept: ({ phase, count }) => phase === 've' && count === 1,
}, shape);

const eggDigits = givenCoords.flatMap((g) => {
  if (g.digit === 1) return [];
  const reachable = allCells.filter((cell) => (
    manhattan(parseCellId(cell), g) <= g.digit - 1
  ));
  const interleaved = reachable.flatMap((cell) => [VE.at(cell), cell]);
  return Array.from({ length: g.digit }, (_, i) => (
    new NFA(
      makeEggDigitSpec(g.digit, i + 1),
      `egg-${g.digit}-has-${i + 1}`,
      ...interleaved,
    )
  ));
});

// Per-cell domain pins on VP, VN (forbid pointing off-grid) and VQ (1..5).
const snakeDomains = [
  VQ.makeReplicate(new Given(VQ.at('R1C1'), 1, 2, 3, 4, 5)),
  ...allCells.flatMap((cell) => {
    const { row, col } = parseCellId(cell);
    const dirs = [
      OFF,
      END,
      ...(row > 1 ? [DIR_N] : []),
      ...(col < 9 ? [DIR_E] : []),
      ...(row < 9 ? [DIR_S] : []),
      ...(col > 1 ? [DIR_W] : []),
    ];
    return [
      new Given(VP.at(cell), ...dirs),
      new Given(VN.at(cell), ...dirs),
    ];
  }),
];

// Per-cell structural ties between VE, VP, VN, VR, VC, VQ, VM.
const snakeOnOffKey = Pair.fnToKey((ve, vp) => (ve === SNAKE) === (vp !== OFF), shape);
// Enforces OFF agreement, no 1-cell snake (HEAD != TAIL), and prev != next.
const vpVnKey = Pair.fnToKey(
  (vp, vn) => (vp === OFF ? vn === OFF : vn !== OFF && vp !== vn),
  shape,
);
// Pins VQ = 1 and VM = 1 on OFF cells and HEAD cells (pos = 0).
const headPosZeroKey = Pair.fnToKey(
  (vp, p) => (vp === OFF || vp === END ? p === 1 : true),
  shape,
);
const headCoordKeys = Array.from({ length: 9 }, (_, i) => {
  const coord = i + 1;
  return Pair.fnToKey(
    (vp, v) => (vp === OFF ? v === 1 : (vp === END ? v === coord : true)),
    shape,
  );
});

const snakeCellTies = allCells.flatMap((cell) => {
  const { row, col } = parseCellId(cell);
  return [
    new Pair(snakeOnOffKey, 'snake-on-off', VE.at(cell), VP.at(cell)),
    new Pair(vpVnKey, 'snake-vp-vn', VP.at(cell), VN.at(cell)),
    new Pair(headCoordKeys[row - 1], `head-row-${row}`, VP.at(cell), VR.at(cell)),
    new Pair(headCoordKeys[col - 1], `head-col-${col}`, VP.at(cell), VC.at(cell)),
    new Pair(headPosZeroKey, 'pos-q-zero', VP.at(cell), VQ.at(cell)),
    new Pair(headPosZeroKey, 'pos-m-zero', VP.at(cell), VM.at(cell)),
  ];
});

// Head/tail digit tie on [VP, VN, VH, grid]:
// OFF pins VH = 1; HEAD or TAIL requires VH = grid digit; body leaves VH free.
const headTailDigitSpec = NFA.encodeSpec({
  startState: { phase: 'vp' },
  transition: (s, v) => {
    if (s.phase === 'vp') {
      if (v === OFF) return { phase: 'vn_off' };
      if (v === END) return { phase: 'vn_match' };
      return { phase: 'vn_body' };
    }
    if (s.phase === 'vn_off') return v === OFF ? { phase: 'vh_off' } : undefined;
    if (s.phase === 'vn_match') return v >= DIR_N ? { phase: 'vh_match' } : undefined;
    if (s.phase === 'vn_body') {
      if (v === END) return { phase: 'vh_match' };
      if (v >= DIR_N) return { phase: 'vh_any' };
      return undefined;
    }
    if (s.phase === 'vh_off') return v === 1 ? { phase: 'd_any' } : undefined;
    if (s.phase === 'vh_any') return { phase: 'd_any' };
    if (s.phase === 'vh_match') return { phase: 'd_eq', target: v };
    if (s.phase === 'd_any') return { phase: 'done' };
    if (s.phase === 'd_eq') return v === s.target ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: (s) => s.phase === 'done',
}, shape);

const headTailDigits = allCells.map((cell) => (
  new NFA(
    headTailDigitSpec,
    'head-tail-digit',
    VP.at(cell), VN.at(cell), VH.at(cell), cell,
  )
));

// Orientation symmetry breaking: every snake's head precedes its tail in
// reading order, removing the 2x head/tail reversal symmetry per snake.
// On [VN, VR, VC]: if VN === END (TAIL), require (VR, VC) < (row, col).
const makeTailAfterHeadSpec = (row, col) => NFA.encodeSpec({
  startState: { phase: 'vn' },
  transition: (s, v) => {
    if (s.phase === 'vn') {
      return v === END ? { phase: 'vr_chk' } : { phase: 'vr_any' };
    }
    if (s.phase === 'vr_any') return { phase: 'vc_any' };
    if (s.phase === 'vc_any') return { phase: 'done' };
    if (s.phase === 'vr_chk') {
      if (v < row) return { phase: 'vc_any' };
      if (v === row) return { phase: 'vc_lt' };
      return undefined;
    }
    if (s.phase === 'vc_lt') return v < col ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: (s) => s.phase === 'done',
}, shape);

const tailAfterHead = allCells.map((cell) => {
  const { row, col } = parseCellId(cell);
  return new NFA(
    makeTailAfterHeadSpec(row, col),
    `tail-after-head-r${row}c${col}`,
    VN.at(cell), VR.at(cell), VC.at(cell),
  );
});

// Edge constraints across every orthogonal pair (u, v), directed u -> v as
// DIR_E (horizontal) or DIR_S (vertical), with opposite dir opp.
const makeLinkAgreeKey = (d, opp) => Pair.fnToKey(
  (a, b) => (a === d) === (b === opp),
  shape,
);
const linkAgreeE = makeLinkAgreeKey(DIR_E, DIR_W);
const linkAgreeS = makeLinkAgreeKey(DIR_S, DIR_N);

// Combined head-identity propagation and no-orthogonal-self-touch NFA on
// [VN[u], VP[u], VN[v], VR[u], VR[v], VC[u], VC[v]]:
// - If either u or v is OFF: accept.
// - If u and v are linked (VN[u] === d or VP[u] === d): require same (VR, VC).
// - Otherwise (both snake cells, unlinked): require different (VR, VC).
const makeHeadIdEdgeSpec = (d) => NFA.encodeSpec({
  startState: { phase: 'vnu' },
  transition: (s, v) => {
    if (s.phase === 'vnu') {
      if (v === OFF) return { phase: 'skip', rem: 6 };
      if (v === d) return { phase: 'vpu_same' };
      return { phase: 'vpu_chk' };
    }
    if (s.phase === 'skip') {
      return s.rem > 1 ? { phase: 'skip', rem: s.rem - 1 } : { phase: 'done' };
    }
    if (s.phase === 'vpu_same') return { phase: 'vnv_same' };
    if (s.phase === 'vpu_chk') {
      return v === d ? { phase: 'vnv_same' } : { phase: 'vnv_diff' };
    }
    if (s.phase === 'vnv_same') return { phase: 'vru_same' };
    if (s.phase === 'vnv_diff') {
      return v === OFF ? { phase: 'skip', rem: 4 } : { phase: 'vru_diff' };
    }
    if (s.phase === 'vru_same') return { phase: 'vrv_same', r: v };
    if (s.phase === 'vru_diff') return { phase: 'vrv_diff', r: v };
    if (s.phase === 'vrv_same') {
      return v === s.r ? { phase: 'vcu_same' } : undefined;
    }
    if (s.phase === 'vrv_diff') {
      return v !== s.r ? { phase: 'skip', rem: 2 } : { phase: 'vcu_diff' };
    }
    if (s.phase === 'vcu_same') return { phase: 'vcv_same', c: v };
    if (s.phase === 'vcu_diff') return { phase: 'vcv_diff', c: v };
    if (s.phase === 'vcv_same') return v === s.c ? { phase: 'done' } : undefined;
    if (s.phase === 'vcv_diff') return v !== s.c ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: (s) => s.phase === 'done',
}, shape);

// Head-digit propagation NFA on [VN[u], VP[u], VH[u], VH[v]]:
// If u and v are linked (VN[u] === d or VP[u] === d), require VH[u] === VH[v].
const makeHeadDigitEdgeSpec = (d) => NFA.encodeSpec({
  startState: { phase: 'vnu' },
  transition: (s, v) => {
    if (s.phase === 'vnu') {
      return v === d ? { phase: 'vpu_same' } : { phase: 'vpu_chk' };
    }
    if (s.phase === 'vpu_same') return { phase: 'vhu_same' };
    if (s.phase === 'vpu_chk') {
      return v === d ? { phase: 'vhu_same' } : { phase: 'skip', rem: 2 };
    }
    if (s.phase === 'skip') {
      return s.rem > 1 ? { phase: 'skip', rem: s.rem - 1 } : { phase: 'done' };
    }
    if (s.phase === 'vhu_same') return { phase: 'vhv_same', h: v };
    if (s.phase === 'vhv_same') return v === s.h ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: (s) => s.phase === 'done',
}, shape);

// Acyclicity via base-9 position counter on [VN[u], VP[u], VQ[u], VM[u], VQ[v], VM[v]]:
// If u -> v (VN[u] === d), pos(v) = pos(u) + 1; if v -> u (VP[u] === d), pos(v) = pos(u) - 1.
const makePosEdgeSpec = (d) => NFA.encodeSpec({
  startState: { phase: 'vnu' },
  transition: (s, v) => {
    if (s.phase === 'vnu') {
      return v === d ? { phase: 'vpu_fwd' } : { phase: 'vpu_chk' };
    }
    if (s.phase === 'vpu_fwd') return { phase: 'vqu', dir: 1 };
    if (s.phase === 'vpu_chk') {
      return v === d ? { phase: 'vqu', dir: -1 } : { phase: 'skip', rem: 4 };
    }
    if (s.phase === 'skip') {
      return s.rem > 1 ? { phase: 'skip', rem: s.rem - 1 } : { phase: 'done' };
    }
    if (s.phase === 'vqu') {
      return v <= 5 ? { phase: 'vmu', dir: s.dir, q: v } : undefined;
    }
    if (s.phase === 'vmu') {
      const nextPos = (s.q - 1) * 9 + (v - 1) + s.dir;
      if (nextPos < 0 || nextPos >= 45) return undefined;
      return {
        phase: 'vqv',
        nq: Math.floor(nextPos / 9) + 1,
        nm: (nextPos % 9) + 1,
      };
    }
    if (s.phase === 'vqv') return v === s.nq ? { phase: 'vmv', nm: s.nm } : undefined;
    if (s.phase === 'vmv') return v === s.nm ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: (s) => s.phase === 'done',
}, shape);

const headIdEdgeE = makeHeadIdEdgeSpec(DIR_E);
const headIdEdgeS = makeHeadIdEdgeSpec(DIR_S);
const headDigitEdgeE = makeHeadDigitEdgeSpec(DIR_E);
const headDigitEdgeS = makeHeadDigitEdgeSpec(DIR_S);
const posEdgeE = makePosEdgeSpec(DIR_E);
const posEdgeS = makePosEdgeSpec(DIR_S);

const buildEdgeConstraints = (edges, linkKey, headIdSpec, headDigitSpec, posSpec, tag) => (
  edges.flatMap(([u, v]) => [
    new Pair(linkKey, `link-fwd-${tag}`, VN.at(u), VP.at(v)),
    new Pair(linkKey, `link-bwd-${tag}`, VP.at(u), VN.at(v)),
    new NFA(
      headIdSpec,
      `head-id-${tag}`,
      VN.at(u), VP.at(u), VN.at(v),
      VR.at(u), VR.at(v), VC.at(u), VC.at(v),
    ),
    new NFA(
      headDigitSpec,
      `head-digit-${tag}`,
      VN.at(u), VP.at(u), VH.at(u), VH.at(v),
    ),
    new NFA(
      posSpec,
      `pos-step-${tag}`,
      VN.at(u), VP.at(u),
      VQ.at(u), VM.at(u), VQ.at(v), VM.at(v),
    ),
  ])
);

const snakeEdges = [
  ...buildEdgeConstraints(horizEdges, linkAgreeE, headIdEdgeE, headDigitEdgeE, posEdgeE, 'e'),
  ...buildEdgeConstraints(vertEdges, linkAgreeS, headIdEdgeS, headDigitEdgeS, posEdgeS, 's'),
];

return [
  shape,
  VE.toVar('egg-or-snake'),
  VP.toVar('snake-prev'),
  VN.toVar('snake-next'),
  VR.toVar('snake-head-row'),
  VC.toVar('snake-head-col'),
  VH.toVar('snake-head-digit'),
  VQ.toVar('snake-pos-q'),
  VM.toVar('snake-pos-m'),
  ...givens,
  ...eggReachDomains,
  ...connectivity,
  ...eggNoTouch,
  ...no2x2Snake,
  ...eggMaxDigit,
  ...eggDigits,
  ...snakeDomains,
  ...snakeCellTies,
  ...headTailDigits,
  ...tailAfterHead,
  ...snakeEdges,
];
