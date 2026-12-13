// Title: Pentominophibian
// Author: Lil Gunga Jr
// Video: https://www.youtube.com/watch?v=c0Yo-CKfuwI
// Source: https://app.crackingthecryptic.com/t4vu4ndtl3

// Normal 9x9 sudoku rules apply.
// Draw three snakes connecting the yellow, green, and blue dot pairs. Each
// snake is an orthogonally connected path that does not branch, does not touch
// itself (even diagonally), and does not share cells with another snake.
// Gray squares are even, gray circles are odd; neither may lie on any snake,
// and each digit counts how many of its up-to-8 surrounding cells lie on a
// snake. Black dots mark a 1:2 ratio; white dots mark consecutive digits (not
// all dots given).
// Each snake is partitioned along its path into contiguous 5-cell pentominoes;
// no two pentominoes in the entire grid may be congruent by pure rotation
// (reflections are distinct shapes).
// One snake is a Dutch whisper (adjacent digits differ by >= 4), one is a
// palindrome (reads the same in both directions), and one is a renban
// (consecutive digits without repeats); which snake is which is deduced.
//
// Shape is widened to 1-11 to hold the 10 one-sided pentomino shapes possible
// on a non-branching, non-self-touching path (I, L1, L2, N1, N2, U, V, W, Z1,
// Z2) plus a sentinel. Grid cells are restricted back to 1-9.

const shape = new Shape('9x9', 11);
const graph = cellGraph(shape);
const gridCells = graph.cells();

// Snake color codes on VS.
const S_OFF = 1;
const YELLOW = 2;
const GREEN = 3;
const BLUE = 4;
const SNAKE_COLORS = [YELLOW, GREEN, BLUE];

// Step direction codes on VI (direction moved into cell) and VO (direction
// moved out of cell). D_TERM marks START on VI and END on VO.
const D_OFF = 1;
const DIR_N = 2;
const DIR_E = 3;
const DIR_S = 4;
const DIR_W = 5;
const D_TERM = 6;

const DIR_DELTAS = [
  [DIR_N, -1, 0],
  [DIR_E, 0, 1],
  [DIR_S, 1, 0],
  [DIR_W, 0, -1],
];
const OPP_DIR = {
  [DIR_N]: DIR_S,
  [DIR_E]: DIR_W,
  [DIR_S]: DIR_N,
  [DIR_W]: DIR_E,
};

// Turn codes on VT for interior snake cells.
const T_NONE = 1;
const T_S = 2;
const T_L = 3;
const T_R = 4;

const TURN_OF = (inD, outD) => {
  if (inD === outD) return T_S;
  if (
    (inD === DIR_N && outD === DIR_W) ||
    (inD === DIR_W && outD === DIR_S) ||
    (inD === DIR_S && outD === DIR_E) ||
    (inD === DIR_E && outD === DIR_N)
  ) {
    return T_L;
  }
  if (
    (inD === DIR_N && outD === DIR_E) ||
    (inD === DIR_E && outD === DIR_S) ||
    (inD === DIR_S && outD === DIR_W) ||
    (inD === DIR_W && outD === DIR_N)
  ) {
    return T_R;
  }
  return 0;
};

// Position within a 5-cell pentomino along the oriented snake on VP.
const P_OFF = 1;
const P1 = 2;
const P2 = 3;
const P3 = 4;
const P4 = 5;
const P5 = 6;
const NEXT_SLOT = { [P1]: P2, [P2]: P3, [P3]: P4, [P4]: P5, [P5]: P1 };

// One-sided pentomino shapes on VQ (recorded on the middle cell VP === P3).
// The 17 self-avoiding turn triples (t2, t3, t4) partition into exactly 10
// equivalence classes under pure 90-degree rotations (reflections distinct).
const Q_NONE = 1;
const SHAPE_CODES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const TRIPLE_TO_SHAPE = {
  [`${T_S},${T_S},${T_S}`]: 2,  // I
  [`${T_S},${T_S},${T_L}`]: 3,  // L1
  [`${T_R},${T_S},${T_S}`]: 3,  // L1 (reversed)
  [`${T_S},${T_S},${T_R}`]: 4,  // L2
  [`${T_L},${T_S},${T_S}`]: 4,  // L2 (reversed)
  [`${T_S},${T_L},${T_R}`]: 5,  // N1
  [`${T_L},${T_R},${T_S}`]: 5,  // N1 (reversed)
  [`${T_S},${T_R},${T_L}`]: 6,  // N2
  [`${T_R},${T_L},${T_S}`]: 6,  // N2 (reversed)
  [`${T_L},${T_S},${T_L}`]: 7,  // U
  [`${T_R},${T_S},${T_R}`]: 7,  // U (reversed)
  [`${T_S},${T_L},${T_S}`]: 8,  // V
  [`${T_S},${T_R},${T_S}`]: 8,  // V (reversed)
  [`${T_L},${T_R},${T_L}`]: 9,  // W
  [`${T_R},${T_L},${T_R}`]: 9,  // W (reversed)
  [`${T_L},${T_S},${T_R}`]: 10, // Z1
  [`${T_R},${T_S},${T_L}`]: 11, // Z2
};

// Symmetrized palindrome rank r = min(i, L - 1 - i) stored base-5 across VH
// (hi = floor(r / 5) in 0..3 -> values 2..5) and VL (lo = r % 5 in 0..4 ->
// values 2..6). At most 10 distinct pentominoes total across 3 non-empty snakes
// caps any single snake at 8 pentominoes (40 cells), so r is in 0..19.
const R_OFF = 1;
const MAX_PAL_RANK = 19;

// Drawn snake endpoint dots (underlay circles), each pair given a fixed
// canonical start/end orientation.
const snakeEndpoints = [
  { color: YELLOW, start: 'R7C9', end: 'R9C6' },
  { color: GREEN, start: 'R2C2', end: 'R9C9' },
  { color: BLUE, start: 'R3C3', end: 'R3C7' },
];
const startSet = new Set(snakeEndpoints.map(e => e.start));
const endSet = new Set(snakeEndpoints.map(e => e.end));
const endpointSet = new Set([...startSet, ...endSet]);

// Drawn gray parity/count markers (0.8x0.8 gray underlays).
const graySquares = ['R3C9', 'R4C5', 'R6C1'];
const grayCircles = ['R6C5', 'R8C5', 'R9C3'];
const markerCells = [...graySquares, ...grayCircles];

// Drawn Kropki dots (0.34x0.34 border overlays).
const blackDots = [['R3C2', 'R4C2'], ['R3C8', 'R3C9']];
const whiteDots = [['R8C7', 'R8C8']];

// Overlays.
const snake = graph.makeOverlay('VS');
const inDir = graph.makeOverlay('VI');
const outDir = graph.makeOverlay('VO');
const turn = graph.makeOverlay('VT');
const slot = graph.makeOverlay('VP');
const pShape = graph.makeOverlay('VQ');
const palHi = graph.makeOverlay('VH');
const palLo = graph.makeOverlay('VL');

// Snake line-type assignment: VK1 = Whisper, VK2 = Palindrome, VK3 = Renban.
const WHISPER_VAR = 'VK1';
const PALINDROME_VAR = 'VK2';
const RENBAN_VAR = 'VK3';

const validOutDirs = cell =>
  DIR_DELTAS.filter(([, dr, dc]) => graph.step(cell, dr, dc)).map(([d]) => d);
const validInDirs = cell =>
  DIR_DELTAS.filter(([d]) => {
    const [, dr, dc] = DIR_DELTAS.find(([dd]) => dd === OPP_DIR[d]);
    return graph.step(cell, dr, dc);
  }).map(([d]) => d);

// All orthogonal edges (each unordered pair once, oriented E or S).
const orthoEdges = gridCells.flatMap(a =>
  [[DIR_E, 0, 1], [DIR_S, 1, 0]]
    .map(([dir, dr, dc]) => {
      const b = graph.step(a, dr, dc);
      return b ? { a, b, dir } : null;
    })
    .filter(Boolean)
);

// --- Domain restrictions and drawn clues ---
const domainConstraints = [
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  snake.makeReplicate(new Given(snake.cells()[0], S_OFF, YELLOW, GREEN, BLUE)),
  turn.makeReplicate(new Given(turn.cells()[0], T_NONE, T_S, T_L, T_R)),
  slot.makeReplicate(new Given(slot.cells()[0], P_OFF, P1, P2, P3, P4, P5)),
  palHi.makeReplicate(new Given(palHi.cells()[0], R_OFF, 2, 3, 4, 5)),
  palLo.makeReplicate(new Given(palLo.cells()[0], R_OFF, 2, 3, 4, 5, 6)),
  new Given(WHISPER_VAR, ...SNAKE_COLORS),
  new Given(PALINDROME_VAR, ...SNAKE_COLORS),
  new Given(RENBAN_VAR, ...SNAKE_COLORS),
  new AllDifferent(WHISPER_VAR, PALINDROME_VAR, RENBAN_VAR),
  ...gridCells.map(c => {
    const allowedIn = startSet.has(c)
      ? [D_TERM]
      : endSet.has(c)
        ? validInDirs(c)
        : [D_OFF, ...validInDirs(c)];
    const allowedOut = endSet.has(c)
      ? [D_TERM]
      : startSet.has(c)
        ? validOutDirs(c)
        : [D_OFF, ...validOutDirs(c)];
    return [
      new Given(inDir.at(c), ...allowedIn),
      new Given(outDir.at(c), ...allowedOut),
    ];
  }).flat(),
  ...snakeEndpoints.flatMap(({ color, start, end }) => [
    new Given(snake.at(start), color),
    new Given(snake.at(end), color),
    new Given(slot.at(start), P1),
    new Given(slot.at(end), P5),
    new Given(turn.at(start), T_NONE),
    new Given(turn.at(end), T_NONE),
  ]),
  ...graySquares.map(c => new Given(c, 2, 4, 6, 8)),
  ...grayCircles.map(c => new Given(c, 1, 3, 5, 7, 9)),
  ...markerCells.map(c => new Given(snake.at(c), S_OFF)),
  ...blackDots.map(([a, b]) => new BlackDot(a, b)),
  ...whiteDots.map(([a, b]) => new WhiteDot(a, b)),
];

// --- Snake topology: connected, non-branching, no orthogonal/diagonal self-touch ---
// Reads [VS[c], ...VS[neighbours(c)]]; enforces exact same-color degree.
const makeDegreeSpec = reqDeg => NFA.encodeSpec({
  startState: { phase: 'self' },
  transition: (state, v) => {
    if (v < S_OFF || v > BLUE) return undefined;
    if (state.phase === 'self') {
      if (v === S_OFF) return reqDeg === 2 ? { phase: 'off' } : undefined;
      return { phase: 'on', color: v, deg: 0 };
    }
    if (state.phase === 'off') return state;
    const deg = state.deg + (v === state.color ? 1 : 0);
    return deg > reqDeg ? undefined : { phase: 'on', color: state.color, deg };
  },
  accept: s => s.phase === 'off' || (s.phase === 'on' && s.deg === reqDeg),
}, shape);

const endpointDegreeSpec = makeDegreeSpec(1);
const interiorDegreeSpec = makeDegreeSpec(2);

// Reads 2x2 block [TL, TR, BL, BR] of VS; forbids same-color diagonal contact
// unless bridged by a third cell of that color (an L-turn).
const noDiagSpec = NFA.encodeSpec({
  startState: { step: 0, tl: 0, tr: 0, bl: 0 },
  transition: (s, v) => {
    if (v < S_OFF || v > BLUE) return undefined;
    if (s.step === 0) return { step: 1, tl: v, tr: 0, bl: 0 };
    if (s.step === 1) return { step: 2, tl: s.tl, tr: v, bl: 0 };
    if (s.step === 2) return { step: 3, tl: s.tl, tr: s.tr, bl: v };
    if (s.step === 3) {
      const { tl, tr, bl } = s;
      const br = v;
      if (tl !== S_OFF && tl === br && tr !== tl && bl !== tl) return undefined;
      if (tr !== S_OFF && tr === bl && tl !== tr && br !== tr) return undefined;
      return { step: 4, tl: 0, tr: 0, bl: 0 };
    }
    return undefined;
  },
  accept: s => s.step === 4,
}, shape);

const topLeft2x2 = snake.at(gridCells.filter(c => graph.block(c, 2, 2)));

const snakeTopology = [
  ...SNAKE_COLORS.map(c => new ConnectedValues('VS', c)),
  ...gridCells.map(c => new NFA(
    endpointSet.has(c) ? endpointDegreeSpec : interiorDegreeSpec,
    endpointSet.has(c) ? 'end-deg' : 'int-deg',
    ...snake.at([c, ...graph.neighbours(c)]),
  )),
  snake.makeReplicate(
    new NFA(noDiagSpec, 'no-diag', ...snake.at(graph.block('R1C1', 2, 2))),
    topLeft2x2,
  ),
];

// --- Gray square/circle surrounding snake counts ---
// Reads [digit, ...VS[kingNeighbours(c)]]; counts neighbors with VS !== S_OFF.
const markerCountSpec = NFA.encodeSpec({
  startState: { target: 0, count: 0 },
  transition: ({ target, count }, v) => {
    if (target === 0) {
      return v >= 1 && v <= 9 ? { target: v, count: 0 } : undefined;
    }
    if (v < S_OFF || v > BLUE) return undefined;
    const next = count + (v !== S_OFF ? 1 : 0);
    return next > target ? undefined : { target, count: next };
  },
  accept: ({ target, count }) => target > 0 && count === target,
}, shape);

const markerCounts = markerCells.map(c => new NFA(
  markerCountSpec,
  'snake-count',
  c,
  ...snake.at(graph.kingNeighbours(c)),
));

// --- Directed path orientation (VI, VO, VT) ---
// Per-cell consistency on [VS[c], VI[c], VO[c], VT[c]]: off cells have all
// off/none; endpoints have one D_TERM and T_NONE; interior cells forbid 180-deg
// reversal and pin VT to the turn from VI to VO.
const cellOrientSpec = NFA.encodeSpec({
  startState: { step: 0 },
  transition: (s, v) => {
    if (s.step === 0) {
      if (v < S_OFF || v > BLUE) return undefined;
      return { step: 1, on: v !== S_OFF };
    }
    if (s.step === 1) {
      if (!s.on) return v === D_OFF ? { step: 2, on: false } : undefined;
      if (v === D_TERM || (v >= DIR_N && v <= DIR_W)) {
        return { step: 2, on: true, inD: v };
      }
      return undefined;
    }
    if (s.step === 2) {
      if (!s.on) return v === D_OFF ? { step: 3, expectedT: T_NONE } : undefined;
      if (s.inD === D_TERM) {
        return v >= DIR_N && v <= DIR_W ? { step: 3, expectedT: T_NONE } : undefined;
      }
      if (v === D_TERM) return { step: 3, expectedT: T_NONE };
      if (v < DIR_N || v > DIR_W || v === OPP_DIR[s.inD]) return undefined;
      return { step: 3, expectedT: TURN_OF(s.inD, v) };
    }
    if (s.step === 3) {
      return v === s.expectedT ? { step: 4 } : undefined;
    }
    return undefined;
  },
  accept: s => s.step === 4,
}, shape);

// Per-edge orientation agreement on [VS[a], VS[b], VI[a], VO[a], VI[b], VO[b]]:
// because snakes do not self-touch orthogonally, a and b share a snake iff
// exactly one directed step crosses the edge (a->b or b->a).
const makeEdgeOrientSpec = dir => {
  const opp = OPP_DIR[dir];
  return NFA.encodeSpec({
    startState: { step: 0 },
    transition: (s, v) => {
      if (s.step === 0) {
        if (v < S_OFF || v > BLUE) return undefined;
        return { step: 1, sa: v };
      }
      if (s.step === 1) {
        if (v < S_OFF || v > BLUE) return undefined;
        const same = s.sa !== S_OFF && s.sa === v;
        return { step: 2, same };
      }
      if (s.step === 2) {
        if (v < D_OFF || v > D_TERM) return undefined;
        const inA = v === opp;
        if (inA && !s.same) return undefined;
        return { step: 3, same: s.same, inA };
      }
      if (s.step === 3) {
        if (v < D_OFF || v > D_TERM) return undefined;
        const outA = v === dir;
        if (s.same ? (outA === s.inA) : outA) return undefined;
        return { step: 4, inA: s.inA, outA };
      }
      if (s.step === 4) {
        if (v < D_OFF || v > D_TERM) return undefined;
        if ((v === dir) !== s.outA) return undefined;
        return { step: 5, inA: s.inA };
      }
      if (s.step === 5) {
        if (v < D_OFF || v > D_TERM) return undefined;
        if ((v === opp) !== s.inA) return undefined;
        return { step: 6 };
      }
      return undefined;
    },
    accept: s => s.step === 6,
  }, shape);
};

const edgeOrientSpecs = {
  [DIR_E]: makeEdgeOrientSpec(DIR_E),
  [DIR_S]: makeEdgeOrientSpec(DIR_S),
};

const orientationConstraints = [
  ...gridCells.map(c => new NFA(
    cellOrientSpec,
    'cell-orient',
    snake.at(c), inDir.at(c), outDir.at(c), turn.at(c),
  )),
  ...orthoEdges.map(({ a, b, dir }) => new NFA(
    edgeOrientSpecs[dir],
    'edge-orient',
    snake.at(a), snake.at(b), inDir.at(a), outDir.at(a), inDir.at(b), outDir.at(b),
  )),
];

// --- Pentomino division (VP) and one-sided shape uniqueness (VQ) ---
const slotOffPairKey = Pair.fnToKey(
  (s, p) => (s === S_OFF) === (p === P_OFF),
  shape,
);

// Per-edge slot step on [VO[a], VO[b], VP[a], VP[b]]: along any used directed
// step, VP advances cyclically P1 -> P2 -> P3 -> P4 -> P5 -> P1.
const makeSlotStepSpec = dir => {
  const opp = OPP_DIR[dir];
  return NFA.encodeSpec({
    startState: { step: 0 },
    transition: (s, v) => {
      if (s.step === 0) {
        if (v < D_OFF || v > D_TERM) return undefined;
        return { step: 1, fwd: v === dir };
      }
      if (s.step === 1) {
        if (v < D_OFF || v > D_TERM) return undefined;
        const bwd = v === opp;
        if (s.fwd && bwd) return undefined;
        if (!s.fwd && !bwd) return { step: 2, mode: 'skip' };
        return { step: 2, mode: s.fwd ? 'fwd' : 'bwd' };
      }
      if (s.step === 2) {
        if (v < P_OFF || v > P5) return undefined;
        if (s.mode === 'skip') return { step: 3, mode: 'skip' };
        if (v === P_OFF) return undefined;
        return { step: 3, mode: s.mode, pa: v };
      }
      if (s.step === 3) {
        if (v < P_OFF || v > P5) return undefined;
        if (s.mode === 'skip') return { step: 4 };
        if (v === P_OFF) return undefined;
        const ok = s.mode === 'fwd'
          ? v === NEXT_SLOT[s.pa]
          : s.pa === NEXT_SLOT[v];
        return ok ? { step: 4 } : undefined;
      }
      return undefined;
    },
    accept: s => s.step === 4,
  }, shape);
};

const slotStepSpecs = {
  [DIR_E]: makeSlotStepSpec(DIR_E),
  [DIR_S]: makeSlotStepSpec(DIR_S),
};

// Reads [VP[c], VI[c], VO[c], ...VT[nbrs], VQ[c]] for a given neighbor
// direction list; pins VQ[c] to the one-sided pentomino shape at VP === P3 and
// to Q_NONE otherwise.
const shapeSpecCache = new Map();
const getPentominoShapeSpec = nbrDirs => {
  const key = nbrDirs.join(',');
  if (shapeSpecCache.has(key)) return shapeSpecCache.get(key);
  const n = nbrDirs.length;
  const spec = NFA.encodeSpec({
    startState: { phase: 'slot' },
    transition: (s, v) => {
      if (s.phase === 'slot') {
        if (v < P_OFF || v > P5) return undefined;
        if (v !== P3) return { phase: 'skip', left: 2 + n };
        return { phase: 'inDir' };
      }
      if (s.phase === 'skip') {
        if (s.left > 1) return { phase: 'skip', left: s.left - 1 };
        return { phase: 'expectNone' };
      }
      if (s.phase === 'expectNone') {
        return v === Q_NONE ? { phase: 'done' } : undefined;
      }
      if (s.phase === 'inDir') {
        if (v < DIR_N || v > DIR_W) return undefined;
        const predDir = OPP_DIR[v];
        if (!nbrDirs.includes(predDir)) return undefined;
        return { phase: 'outDir', inD: v, predDir };
      }
      if (s.phase === 'outDir') {
        if (v < DIR_N || v > DIR_W || v === s.predDir) return undefined;
        if (!nbrDirs.includes(v)) return undefined;
        return {
          phase: 'nbr',
          idx: 0,
          predDir: s.predDir,
          succDir: v,
          t2: 0,
          t3: TURN_OF(s.inD, v),
          t4: 0,
        };
      }
      if (s.phase === 'nbr') {
        if (v < T_NONE || v > T_R) return undefined;
        const d = nbrDirs[s.idx];
        let t2 = s.t2;
        let t4 = s.t4;
        if (d === s.predDir) {
          if (v === T_NONE) return undefined;
          t2 = v;
        } else if (d === s.succDir) {
          if (v === T_NONE) return undefined;
          t4 = v;
        }
        if (s.idx + 1 < n) {
          return {
            phase: 'nbr',
            idx: s.idx + 1,
            predDir: s.predDir,
            succDir: s.succDir,
            t2,
            t3: s.t3,
            t4,
          };
        }
        const shapeCode = TRIPLE_TO_SHAPE[`${t2},${s.t3},${t4}`];
        return shapeCode ? { phase: 'expectShape', shapeCode } : undefined;
      }
      if (s.phase === 'expectShape') {
        return v === s.shapeCode ? { phase: 'done' } : undefined;
      }
      return undefined;
    },
    accept: s => s.phase === 'done',
  }, shape);
  shapeSpecCache.set(key, spec);
  return spec;
};

// Each of the 10 one-sided pentomino shapes may occur at most once in VQ.
const makeAtMostOneSpec = target => NFA.encodeSpec({
  startState: 0,
  transition: (seen, v) => {
    if (v !== target) return seen;
    return seen === 0 ? 1 : undefined;
  },
  accept: () => true,
}, shape);

const pentominoConstraints = [
  ...gridCells.map(c => new Pair(slotOffPairKey, 'slot-off', snake.at(c), slot.at(c))),
  ...orthoEdges.map(({ a, b, dir }) => new NFA(
    slotStepSpecs[dir],
    'slot-step',
    outDir.at(a), outDir.at(b), slot.at(a), slot.at(b),
  )),
  ...gridCells.map(c => {
    const nbrs = DIR_DELTAS
      .map(([d, dr, dc]) => [d, graph.step(c, dr, dc)])
      .filter(([, n]) => n);
    const spec = getPentominoShapeSpec(nbrs.map(([d]) => d));
    return new NFA(
      spec,
      'pent-shape',
      slot.at(c),
      inDir.at(c),
      outDir.at(c),
      ...nbrs.map(([, n]) => turn.at(n)),
      pShape.at(c),
    );
  }),
  ...SHAPE_CODES.map(q => new NFA(
    makeAtMostOneSpec(q),
    `uniq-shape-${q}`,
    ...pShape.cells(),
  )),
];

// --- Dutch whisper snake (VK1) ---
// Reads [VK1, VS[a], VS[b], grid[a], grid[b]]: adjacent cells on the whisper
// snake differ by at least 4.
const whisperEdgeSpec = NFA.encodeSpec({
  startState: { step: 0 },
  transition: (s, v) => {
    if (s.step === 0) {
      return v >= YELLOW && v <= BLUE ? { step: 1, w: v } : undefined;
    }
    if (s.step === 1) {
      if (v < S_OFF || v > BLUE) return undefined;
      return v === s.w ? { step: 2, w: s.w } : { step: 'skip', left: 3 };
    }
    if (s.step === 2) {
      if (v < S_OFF || v > BLUE) return undefined;
      return v === s.w ? { step: 3 } : { step: 'skip', left: 2 };
    }
    if (s.step === 3) {
      return v >= 1 && v <= 9 ? { step: 4, a: v } : undefined;
    }
    if (s.step === 4) {
      return v >= 1 && v <= 9 && Math.abs(s.a - v) >= 4 ? { step: 'done' } : undefined;
    }
    if (s.step === 'skip') {
      return s.left > 1 ? { step: 'skip', left: s.left - 1 } : { step: 'done' };
    }
    return undefined;
  },
  accept: s => s.step === 'done',
}, shape);

const whisperConstraints = orthoEdges.map(({ a, b }) => new NFA(
  whisperEdgeSpec,
  'dutch-whisper',
  WHISPER_VAR, snake.at(a), snake.at(b), a, b,
));

// --- Renban snake (VK3) ---
// Interleaved [VK3, VS[0], G[0], VS[1], G[1], ...]: 9 per-digit no-repeat
// scans plus one (count, min, max) span scan enforcing max - min + 1 === count.
const snakeAndGrid = gridCells.flatMap(c => [snake.at(c), c]);

const makeRenbanUniqueDigitSpec = digit => NFA.encodeSpec({
  startState: { phase: 'color' },
  transition: (s, v) => {
    if (s.phase === 'color') {
      return v >= YELLOW && v <= BLUE ? { phase: 'vs', c: v, seen: 0 } : undefined;
    }
    if (s.phase === 'vs') {
      if (v < S_OFF || v > BLUE) return undefined;
      return { phase: v === s.c ? 'take' : 'skip', c: s.c, seen: s.seen };
    }
    if (s.phase === 'skip') {
      return v >= 1 && v <= 9 ? { phase: 'vs', c: s.c, seen: s.seen } : undefined;
    }
    if (s.phase === 'take') {
      if (v < 1 || v > 9) return undefined;
      if (v === digit) {
        return s.seen === 0 ? { phase: 'vs', c: s.c, seen: 1 } : undefined;
      }
      return { phase: 'vs', c: s.c, seen: s.seen };
    }
    return undefined;
  },
  accept: s => s.phase === 'vs',
}, shape);

const renbanRangeSpec = NFA.encodeSpec({
  startState: { phase: 'color' },
  transition: (s, v) => {
    if (s.phase === 'color') {
      return v >= YELLOW && v <= BLUE
        ? { phase: 'vs', c: v, count: 0, lo: 0, hi: 0 }
        : undefined;
    }
    if (s.phase === 'vs') {
      if (v < S_OFF || v > BLUE) return undefined;
      return {
        phase: v === s.c ? 'take' : 'skip',
        c: s.c,
        count: s.count,
        lo: s.lo,
        hi: s.hi,
      };
    }
    if (s.phase === 'skip') {
      return v >= 1 && v <= 9
        ? { phase: 'vs', c: s.c, count: s.count, lo: s.lo, hi: s.hi }
        : undefined;
    }
    if (s.phase === 'take') {
      if (v < 1 || v > 9) return undefined;
      const count = s.count + 1;
      const lo = s.lo === 0 ? v : Math.min(s.lo, v);
      const hi = s.hi === 0 ? v : Math.max(s.hi, v);
      // Since digits on the renban snake are distinct, count <= hi - lo + 1
      // holds at every prefix and caps state count well below 4096.
      if (count > 9 || count > hi - lo + 1) return undefined;
      return { phase: 'vs', c: s.c, count, lo, hi };
    }
    return undefined;
  },
  accept: s => s.phase === 'vs' && s.count > 0 && s.hi - s.lo + 1 === s.count,
}, shape);

const renbanConstraints = [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => new NFA(
    makeRenbanUniqueDigitSpec(d),
    `renban-uniq-${d}`,
    RENBAN_VAR, ...snakeAndGrid,
  )),
  new NFA(renbanRangeSpec, 'renban-span', RENBAN_VAR, ...snakeAndGrid),
];

// --- Palindrome snake (VK2) ---
// Symmetrized distance from the nearer endpoint r(p_i) = min(i, L - 1 - i),
// encoded base-5 in (VH, VL): 0 at endpoints, > 0 inside, |r(a) - r(b)| <= 1
// along edges, and every interior cell has an orthogonal neighbor at r - 1.
// Equal-rank cells on the palindrome snake hold equal digits.
const makePalActiveSpec = isEndpoint => NFA.encodeSpec({
  startState: { step: 0 },
  transition: (s, v) => {
    if (s.step === 0) {
      return v >= YELLOW && v <= BLUE ? { step: 1, p: v } : undefined;
    }
    if (s.step === 1) {
      if (v < S_OFF || v > BLUE) return undefined;
      return { step: 2, on: v === s.p };
    }
    if (s.step === 2) {
      if (!s.on) return v === R_OFF ? { step: 3, on: false } : undefined;
      if (isEndpoint) return v === 2 ? { step: 3, on: true, hi: 0 } : undefined;
      return v >= 2 && v <= 5 ? { step: 3, on: true, hi: v - 2 } : undefined;
    }
    if (s.step === 3) {
      if (!s.on) return v === R_OFF ? { step: 4 } : undefined;
      if (isEndpoint) return v === 2 ? { step: 4 } : undefined;
      if (v < 2 || v > 6) return undefined;
      return s.hi === 0 && v === 2 ? undefined : { step: 4 };
    }
    return undefined;
  },
  accept: s => s.step === 4,
}, shape);

const palEndActiveSpec = makePalActiveSpec(true);
const palIntActiveSpec = makePalActiveSpec(false);

// Per-edge Lipschitz on [VH[a], VL[a], VH[b], VL[b]].
const palEdgeLipSpec = NFA.encodeSpec({
  startState: { step: 0 },
  transition: (s, v) => {
    if (s.step === 0) {
      if (v === R_OFF) return { step: 'skip', left: 3 };
      return v >= 2 && v <= 5 ? { step: 1, ha: v - 2 } : undefined;
    }
    if (s.step === 1) {
      return v >= 2 && v <= 6 ? { step: 2, ra: s.ha * 5 + (v - 2) } : undefined;
    }
    if (s.step === 2) {
      if (v === R_OFF) return { step: 'skip', left: 1 };
      if (v < 2 || v > 5) return undefined;
      const hb = v - 2;
      const minB = hb * 5;
      const maxB = minB + 4;
      if (maxB < s.ra - 1 || minB > s.ra + 1) return undefined;
      return { step: 3, ra: s.ra, hb };
    }
    if (s.step === 3) {
      if (v < 2 || v > 6) return undefined;
      const rb = s.hb * 5 + (v - 2);
      return Math.abs(s.ra - rb) <= 1 ? { step: 'done' } : undefined;
    }
    if (s.step === 'skip') {
      return s.left > 1 ? { step: 'skip', left: s.left - 1 } : { step: 'done' };
    }
    return undefined;
  },
  accept: s => s.step === 'done',
}, shape);

// Per-interior-cell descent on [VH[c], VL[c], ...pairs (VH[n], VL[n])].
const palDescentSpec = NFA.encodeSpec({
  startState: { phase: 'hi' },
  transition: (s, v) => {
    if (s.phase === 'hi') {
      if (v === R_OFF) return { phase: 'off' };
      return v >= 2 && v <= 5 ? { phase: 'lo', h: v - 2 } : undefined;
    }
    if (s.phase === 'off') return s;
    if (s.phase === 'lo') {
      if (v < 2 || v > 6) return undefined;
      const r = s.h * 5 + (v - 2);
      if (r < 1) return undefined;
      return { phase: 'nh', target: r - 1 };
    }
    if (s.phase === 'found') return s;
    if (s.phase === 'nh') {
      if (v === R_OFF) return { phase: 'nl_skip', target: s.target };
      if (v < 2 || v > 5) return undefined;
      const nh = v - 2;
      const tHi = Math.floor(s.target / 5);
      return nh === tHi
        ? { phase: 'nl_check', target: s.target }
        : { phase: 'nl_skip', target: s.target };
    }
    if (s.phase === 'nl_skip') {
      return v >= R_OFF && v <= 6 ? { phase: 'nh', target: s.target } : undefined;
    }
    if (s.phase === 'nl_check') {
      if (v < 2 || v > 6) return undefined;
      return (v - 2) === (s.target % 5)
        ? { phase: 'found' }
        : { phase: 'nh', target: s.target };
    }
    return undefined;
  },
  accept: s => s.phase === 'off' || s.phase === 'found',
}, shape);

// All palindrome cells with rank r hold the same digit.
const palRankAndGrid = gridCells.flatMap(c => [palHi.at(c), palLo.at(c), c]);

const makePalEqualRankSpec = rank => {
  const targetH = Math.floor(rank / 5) + 2;
  const targetL = (rank % 5) + 2;
  return NFA.encodeSpec({
    startState: { phase: 'h', d: 0 },
    transition: (s, v) => {
      if (s.phase === 'h') {
        if (v < R_OFF || v > 5) return undefined;
        return v === targetH
          ? { phase: 'l', d: s.d }
          : { phase: 'skip2', d: s.d };
      }
      if (s.phase === 'skip2') {
        return v >= R_OFF && v <= 6 ? { phase: 'skip1', d: s.d } : undefined;
      }
      if (s.phase === 'skip1') {
        return v >= 1 && v <= 9 ? { phase: 'h', d: s.d } : undefined;
      }
      if (s.phase === 'l') {
        if (v < R_OFF || v > 6) return undefined;
        return v === targetL
          ? { phase: 'g', d: s.d }
          : { phase: 'skip1', d: s.d };
      }
      if (s.phase === 'g') {
        if (v < 1 || v > 9) return undefined;
        if (s.d === 0) return { phase: 'h', d: v };
        return v === s.d ? { phase: 'h', d: s.d } : undefined;
      }
      return undefined;
    },
    accept: s => s.phase === 'h',
  }, shape);
};

const palindromeConstraints = [
  ...gridCells.map(c => new NFA(
    endpointSet.has(c) ? palEndActiveSpec : palIntActiveSpec,
    endpointSet.has(c) ? 'pal-end' : 'pal-int',
    PALINDROME_VAR, snake.at(c), palHi.at(c), palLo.at(c),
  )),
  ...orthoEdges.map(({ a, b }) => new NFA(
    palEdgeLipSpec,
    'pal-lip',
    palHi.at(a), palLo.at(a), palHi.at(b), palLo.at(b),
  )),
  ...gridCells
    .filter(c => !endpointSet.has(c))
    .map(c => new NFA(
      palDescentSpec,
      'pal-desc',
      palHi.at(c),
      palLo.at(c),
      ...graph.neighbours(c).flatMap(n => [palHi.at(n), palLo.at(n)]),
    )),
  ...Array.from({ length: MAX_PAL_RANK + 1 }, (_, r) => new NFA(
    makePalEqualRankSpec(r),
    `pal-rank-${r}`,
    ...palRankAndGrid,
  )),
];

return [
  shape,
  snake.toVar('snake'),
  inDir.toVar('in-dir'),
  outDir.toVar('out-dir'),
  turn.toVar('turn'),
  slot.toVar('pent-slot'),
  pShape.toVar('pent-shape'),
  palHi.toVar('pal-rank-hi'),
  palLo.toVar('pal-rank-lo'),
  new Var('K', 'snake-types', 3),
  ...domainConstraints,
  ...snakeTopology,
  ...markerCounts,
  ...orientationConstraints,
  ...pentominoConstraints,
  ...whisperConstraints,
  ...renbanConstraints,
  ...palindromeConstraints,
];
