// Title: Decoy Snail
// Author: ViKingPrime
// Video: https://www.youtube.com/watch?v=HYq6jNh7WAk
// Source: https://sudokupad.app/fleyhg6tnu

// Rules encoded (on the active 9x9 Sudoku grid at canvas R2C2-R10C10, indexed R1C1-R9C9):
// - Standard 9x9 Sudoku (digits 1-9 in every row, column, and 3x3 box).
// - Mangoes (WhiteDot): consecutive digits; Coconuts (BlackDot): 2:1 ratio; no negative constraint.
// - Chiki's path: a single simple directed path from R9C1 (monkey entrance) to R1C9 (fruit feast
//   exit), moving orthogonally or diagonally where unblocked by bright blue maze walls, without
//   revisiting cells or crossing itself at open 2x2 corners.
// - Poison digit (VZ): one unknown digit 1-9 that never appears on Chiki's path.
// - Box thermometers: each contiguous segment of the path within a 3x3 box strictly increases
//   from entry to exit (every directed intra-box step satisfies digit(next) > digit(prev)).
// - Golden Coins: all 8 coin cells lie on the path, contain the 8 non-poison digits (all different
//   and distinct from VZ), and are collected in strictly increasing numerical order along the path.
// - Decoy snail at R5C5: rules state decoy snails are safe to cross while a non-decoy is not,
//   leaving open whether R5C5 is avoided or crossed (no extra constraint beyond poison avoidance).
//
// Shape is widened to 1-11 to hold direction codes (1-8), terminal/no-coin sentinel (10), and
// off-path sentinel (11) on Var overlays; all 81 board cells and VZ are restricted to 1-9.

const shape = new Shape('9x9', 11);
const graph = cellGraph(shape);

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const TERM = 10;    // START on VP[R9C1], END on VS[R1C9]
const NO_COIN = 10; // VL before the first Golden Coin is collected
const OFF = 11;     // cell not on Chiki's path

// Compass direction codes 1..8 and their opposites.
const DIRS = [
  { code: 1, opp: 5, dr: -1, dc: 0 },  // N
  { code: 2, opp: 6, dr: -1, dc: 1 },  // NE
  { code: 3, opp: 7, dr: 0, dc: 1 },   // E
  { code: 4, opp: 8, dr: 1, dc: 1 },   // SE
  { code: 5, opp: 1, dr: 1, dc: 0 },   // S
  { code: 6, opp: 2, dr: 1, dc: -1 },  // SW
  { code: 7, opp: 3, dr: 0, dc: -1 },  // W
  { code: 8, opp: 4, dr: -1, dc: -1 }, // NW
];
const DIR_NE = 2;
const DIR_SE = 4;
const DIR_SW = 6;
const DIR_NW = 8;

// Drawn fruit clues (mango and coconut text overlays on 9x9 cell edges).
const MANGOES = [
  ['R1C1', 'R1C2'],
  ['R1C1', 'R2C1'],
  ['R7C9', 'R8C9'],
];
const COCONUTS = [
  ['R1C2', 'R1C3'],
  ['R2C1', 'R3C1'],
  ['R8C8', 'R9C8'],
];

// Drawn Golden Coin circles (8 gold circle overlays) and entrance/exit cells.
const START = 'R9C1';
const END = 'R1C9';
const COINS = ['R1C1', 'R1C9', 'R2C6', 'R2C8', 'R3C3', 'R4C4', 'R6C3', 'R8C4'];
const coinSet = new Set(COINS);

// Drawn bright blue (#59dcfd) maze walls blocking 37 interior orthogonal cell edges.
const BLOCKED_ORTHO = [
  ['R1C2', 'R2C2'], ['R1C3', 'R2C3'], ['R1C6', 'R1C7'],
  ['R2C1', 'R2C2'], ['R2C8', 'R3C8'],
  ['R3C1', 'R3C2'], ['R3C3', 'R3C4'], ['R3C3', 'R4C3'], ['R3C4', 'R3C5'],
  ['R3C5', 'R3C6'], ['R3C6', 'R3C7'], ['R3C7', 'R4C7'], ['R3C9', 'R4C9'],
  ['R4C3', 'R5C3'], ['R4C5', 'R5C5'], ['R4C6', 'R5C6'], ['R4C7', 'R5C7'],
  ['R5C1', 'R5C2'], ['R5C2', 'R6C2'], ['R5C3', 'R6C3'], ['R5C6', 'R6C6'],
  ['R5C7', 'R6C7'], ['R5C8', 'R6C8'],
  ['R6C1', 'R7C1'], ['R6C3', 'R7C3'], ['R6C7', 'R7C7'], ['R6C9', 'R7C9'],
  ['R7C2', 'R8C2'], ['R7C3', 'R7C4'], ['R7C4', 'R7C5'], ['R7C5', 'R7C6'],
  ['R7C6', 'R7C7'],
  ['R8C2', 'R9C2'], ['R8C7', 'R8C8'],
  ['R9C3', 'R9C4'], ['R9C6', 'R9C7'], ['R9C7', 'R9C8'],
];

// Top-left cells [row, col] of the 12 unblocked 2x2 corners where bright blue walls leave room
// for diagonal movement (all other 52 interior corners are covered by wall segments/stubs).
const OPEN_DIAG_CORNERS = [
  [1, 4], [1, 5], [1, 7], [1, 8],
  [2, 2],
  [4, 8],
  [5, 4],
  [7, 7], [7, 8],
  [8, 4], [8, 5], [8, 8],
];

const edgeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const blockedOrthoSet = new Set(BLOCKED_ORTHO.map(([a, b]) => edgeKey(a, b)));
const openDiagSet = new Set(
  OPEN_DIAG_CORNERS.flatMap(([r, c]) => [
    edgeKey(makeCellId(r, c), makeCellId(r + 1, c + 1)),
    edgeKey(makeCellId(r, c + 1), makeCellId(r + 1, c)),
  ])
);

const boxOf = (cellId) => {
  const { row, col } = parseCellId(cellId);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};

// Build directed open maze edges per cell from the drawn walls and open corners.
const neighborsOf = new Map();
const allCells = graph.cells();
for (const cell of allCells) {
  const { row, col } = parseCellId(cell);
  const list = [];
  for (const dir of DIRS) {
    const r2 = row + dir.dr;
    const c2 = col + dir.dc;
    if (r2 < 1 || r2 > 9 || c2 < 1 || c2 > 9) continue;
    const other = makeCellId(r2, c2);
    const key = edgeKey(cell, other);
    const isDiag = dir.dr !== 0 && dir.dc !== 0;
    if (isDiag ? openDiagSet.has(key) : !blockedOrthoSet.has(key)) {
      list.push({ to: other, code: dir.code, opp: dir.opp });
    }
  }
  neighborsOf.set(cell, list);
}

// Overlays:
// VP: predecessor direction (1-8, TERM at START, OFF off-path).
// VS: successor direction (1-8, TERM at END, OFF off-path).
// VM, VN: path step index mod 8 (1-8) and mod 9 (1-9), OFF off-path. Coprime lcm(8,9)=72 exceeds
//         the maximum possible disconnected cycle length (<= 81 - 9 poison - 8 coins = 64), so
//         no disconnected cycle can be consistently numbered.
// VL: digit of most recent Golden Coin collected up to and including this cell (1-9, NO_COIN
//     before the first coin, OFF off-path).
const pred = graph.makeOverlay('VP');
const succ = graph.makeOverlay('VS');
const mod8 = graph.makeOverlay('VM');
const mod9 = graph.makeOverlay('VN');
const lastCoin = graph.makeOverlay('VL');
const poisonVar = new Var('Z', 'Poison digit', 1);
const poisonCell = poisonVar.cell(1);

// Pairwise predicates.
const predSuccKey = Pair.fnToKey(
  (p, s) => (p === OFF) === (s === OFF) && (p === OFF || p !== s),
  shape
);
const offSyncKey = Pair.fnToKey((p, v) => (p === OFF) === (v === OFF), shape);
const edgeAgreeKeys = new Map(
  DIRS.map((d) => [
    d.code,
    Pair.fnToKey((su, pv) => (su === d.code) === (pv === d.opp), shape),
  ])
);
const forbidPairKey = (aBad, bBad) =>
  Pair.fnToKey((a, b) => !(a === aBad && b === bBad), shape);
const noCrossKeys = {
  SE_SW: forbidPairKey(DIR_SE, DIR_SW),
  SE_NE: forbidPairKey(DIR_SE, DIR_NE),
  NW_SW: forbidPairKey(DIR_NW, DIR_SW),
  NW_NE: forbidPairKey(DIR_NW, DIR_NE),
};

// 3-cell NFA helper: fires check(val1, val2) only when cell 0 equals activeVal (or != OFF).
const makeGuardedPairNFA = (isActive, validFirst, validSecond) =>
  NFA.encodeSpec(
    {
      startState: { step: 0 },
      transition: (state, value) => {
        if (state.step === 0) {
          return { step: 1, active: isActive(value) };
        }
        if (state.step === 1) {
          if (!state.active) return { step: 2, active: false };
          return validFirst(value) ? { step: 2, active: true, first: value } : undefined;
        }
        if (state.step === 2) {
          if (!state.active) return { step: 3 };
          return validSecond(state.first, value) ? { step: 3 } : undefined;
        }
        return undefined;
      },
      accept: (state) => state.step === 3,
    },
    shape
  );

// Per-direction NFA specs for step transitions along VS[u] == d.
const mod8StepSpecs = new Map(
  DIRS.map((d) => [
    d.code,
    makeGuardedPairNFA(
      (vs) => vs === d.code,
      (m1) => m1 >= 1 && m1 <= 8,
      (m1, m2) => m2 === (m1 % 8) + 1
    ),
  ])
);
const mod9StepSpecs = new Map(
  DIRS.map((d) => [
    d.code,
    makeGuardedPairNFA(
      (vs) => vs === d.code,
      (n1) => n1 >= 1 && n1 <= 9,
      (n1, n2) => n2 === (n1 % 9) + 1
    ),
  ])
);
const coinCarrySpecs = new Map(
  DIRS.map((d) => [
    d.code,
    makeGuardedPairNFA(
      (vs) => vs === d.code,
      (l1) => l1 !== OFF,
      (l1, l2) => l2 === l1
    ),
  ])
);
const coinCollectSpecs = new Map(
  DIRS.map((d) => [
    d.code,
    makeGuardedPairNFA(
      (vs) => vs === d.code,
      (l1) => l1 === NO_COIN || (l1 >= 1 && l1 <= 9),
      (l1, l2) => l2 >= 1 && l2 <= 9 && (l1 === NO_COIN || l2 > l1)
    ),
  ])
);
const thermoStepSpecs = new Map(
  DIRS.map((d) => [
    d.code,
    makeGuardedPairNFA(
      (vs) => vs === d.code,
      (d1) => d1 >= 1 && d1 <= 9,
      (d1, d2) => d2 >= 1 && d2 <= 9 && d2 > d1
    ),
  ])
);

// Poison avoidance NFA on [VS[v], v, VZ]: if v is on-path (VS[v] !== OFF), digit(v) !== VZ.
const poisonAvoidSpec = makeGuardedPairNFA(
  (vs) => vs !== OFF,
  (dv) => dv >= 1 && dv <= 9,
  (dv, pz) => dv !== pz
);

// Per-cell domain restrictions and overlay synchronization.
const mustVisitCells = [...COINS, START];

const domainConstraints = [
  // Restrict the 81 Sudoku grid cells back to 1-9 on the widened 1-11 shape.
  graph.makeReplicate(new Given('R1C1', ...DIGITS)),
  new Given(poisonCell, ...DIGITS),
  // Path step mod-8, mod-9, and last-coin domains via Replicate.
  mod8.makeReplicate(new Given(mod8.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, OFF)),
  mod8.makeReplicate(new Given(mod8.at(mustVisitCells[0]), 1, 2, 3, 4, 5, 6, 7, 8), mod8.at(mustVisitCells)),
  new Given(mod8.at(START), 1),
  mod9.makeReplicate(new Given(mod9.at('R1C1'), ...DIGITS, OFF)),
  mod9.makeReplicate(new Given(mod9.at(mustVisitCells[0]), ...DIGITS), mod9.at(mustVisitCells)),
  new Given(mod9.at(START), 1),
  lastCoin.makeReplicate(new Given(lastCoin.at(COINS[0]), ...DIGITS), lastCoin.at(COINS)),
  new Given(lastCoin.at(START), NO_COIN),
];

const cellConstraints = allCells.flatMap((cell) => {
  const nb = neighborsOf.get(cell);
  const predDirs = nb.filter((e) => e.to !== END).map((e) => e.code);
  const succDirs = nb.filter((e) => e.to !== START).map((e) => e.code);
  const isStart = cell === START;
  const isEnd = cell === END;
  const isCoin = coinSet.has(cell);
  const mustVisit = isStart || isEnd || isCoin;

  const predVals = isStart ? [TERM] : mustVisit ? predDirs : [...predDirs, OFF];
  const succVals = isEnd ? [TERM] : mustVisit ? succDirs : [...succDirs, OFF];

  return [
    new Given(pred.at(cell), ...predVals),
    new Given(succ.at(cell), ...succVals),
    new Pair(predSuccKey, 'Path degree', pred.at(cell), succ.at(cell)),
    ...(mustVisit
      ? []
      : [
          new Pair(offSyncKey, 'Mod8 off-sync', pred.at(cell), mod8.at(cell)),
          new Pair(offSyncKey, 'Mod9 off-sync', pred.at(cell), mod9.at(cell)),
          new Pair(offSyncKey, 'Coin off-sync', pred.at(cell), lastCoin.at(cell)),
          new NFA(poisonAvoidSpec, 'Avoid poison', succ.at(cell), cell, poisonCell),
        ]),
  ];
});

// Directed edge constraints along all traversable open maze edges (excluding u=END and v=START).
const edgeConstraints = allCells.flatMap((u) => {
  if (u === END) return [];
  return neighborsOf
    .get(u)
    .filter((e) => e.to !== START)
    .flatMap(({ to: v, code }) => {
      const sameBox = boxOf(u) === boxOf(v);
      const coinSpec = coinSet.has(v)
        ? coinCollectSpecs.get(code)
        : coinCarrySpecs.get(code);
      return [
        new Pair(edgeAgreeKeys.get(code), 'Edge link', succ.at(u), pred.at(v)),
        new NFA(mod8StepSpecs.get(code), 'Step mod 8', succ.at(u), mod8.at(u), mod8.at(v)),
        new NFA(mod9StepSpecs.get(code), 'Step mod 9', succ.at(u), mod9.at(u), mod9.at(v)),
        new NFA(coinSpec, 'Coin order', succ.at(u), lastCoin.at(u), lastCoin.at(v)),
        ...(sameBox
          ? [new NFA(thermoStepSpecs.get(code), 'Box thermo', succ.at(u), u, v)]
          : []),
      ];
    });
});

// No self-crossing across the 12 open 2x2 diagonal corners.
const noCrossConstraints = OPEN_DIAG_CORNERS.flatMap(([r, c]) => {
  const nw = makeCellId(r, c);
  const ne = makeCellId(r, c + 1);
  const sw = makeCellId(r + 1, c);
  const se = makeCellId(r + 1, c + 1);
  return [
    new Pair(noCrossKeys.SE_SW, 'No crossing', succ.at(nw), succ.at(ne)),
    new Pair(noCrossKeys.SE_NE, 'No crossing', succ.at(nw), succ.at(sw)),
    new Pair(noCrossKeys.NW_SW, 'No crossing', succ.at(se), succ.at(ne)),
    new Pair(noCrossKeys.NW_NE, 'No crossing', succ.at(se), succ.at(sw)),
  ];
});

return [
  shape,
  pred.toVar('Predecessor dir'),
  succ.toVar('Successor dir'),
  mod8.toVar('Step mod 8'),
  mod9.toVar('Step mod 9'),
  lastCoin.toVar('Last coin'),
  poisonVar,
  ...domainConstraints,
  // Fruit clues (Mangoes = consecutive, Coconuts = 2:1).
  ...MANGOES.map(([a, b]) => new WhiteDot(a, b)),
  ...COCONUTS.map(([a, b]) => new BlackDot(a, b)),
  // Golden Coins: 8 distinct non-poison digits, tied to VL on each coin cell.
  new AllDifferent(...COINS, poisonCell),
  new AllDifferent(START, poisonCell),
  ...COINS.map((c) => new SameValues(2, c, lastCoin.at(c))),
  ...cellConstraints,
  ...edgeConstraints,
  ...noCrossConstraints,
];
