// Title: A Very Merry Christmas
// Author: AaronH
// Video: https://www.youtube.com/watch?v=BR0D0zbNfrE
// Source: https://sudokupad.app/e03hai0dfw

// Rules encoded (9x9 Sudoku, standard 3x3 boxes, no givens):
// - Sudoku: digits 1-9 without repeats in each row, column, and 3x3 box.
// - Santa's Little Helper: Grudolph starts at R5C2 and must reach Santa at
//   R6C2. If Grudolph cannot reach Santa directly, Grudolph ends at Rudolph
//   (R5C5) and Rudolph continues from R5C5 to R6C2. Paths never revisit a
//   cell, cross themselves or each other, share a cell (except R5C5 in relay
//   mode), pass through garland walls, or step diagonally through a corner
//   with a garland wall/wall end or a Christmas tree.
// - Grudolph's path is a German Whisper line (adjacent difference >= 5).
// - Rudolph's path is a Parity line (adjacent digits alternate odd and even).
// - Black coal (3 edges): 2:1 ratio.
// - Snowflake (3 edges): consecutive digits.
// - Christmas stars (4 edges): nonconsecutive digits.
// - One-way candycanes (5 edges): arrow points to the smaller digit, and a
//   reindeer may only cross that edge directly in the arrow's direction.
// - Presents (5 cells): digit equals the number of cells visited by either
//   reindeer's path in the present's 3x3 neighbourhood (including itself).
//   "Of course, as this is Christmas, ALL PRESENTS ARE GIVEN!" is treated as a
//   Christmas pun rather than a negative constraint on unmarked cells.
//
// Shape is widened to 1-11 solely for the coprime modular position counters
// (mod 9 and mod 10, lcm 90 > 81) that eliminate subtours; grid cells are
// restricted back to 1-9.

const shape = new Shape('9x9', 11);
const graph = cellGraph(shape);

const MOD_P = 9;
const MOD_Q = 10;
const SENTINEL = 11;

// Edge Var codes (for each legal undirected edge [u, v] with u before v):
const UNUSED = 1;
const G_FWD = 2; // Grudolph u -> v
const G_BACK = 3; // Grudolph v -> u
const R_FWD = 4; // Rudolph u -> v
const R_BACK = 5; // Rudolph v -> u

// Drawn characters (vector reindeer graphics and under-grid Santa overlay).
const GRUDOLPH = 'R5C2';
const RUDOLPH = 'R5C5';
const SANTA = 'R6C2';

// Drawn interior horizontal garland walls: [r, c] separates R{r}C{c}|R{r+1}C{c}.
const H_WALLS = [
  [1, 2], [1, 4], [1, 7],
  [2, 1], [2, 4], [2, 6], [2, 8],
  [3, 2], [3, 4], [3, 5], [3, 6],
  [4, 2], [4, 5], [4, 6],
  [5, 2], [5, 6], [5, 7],
  [6, 1], [6, 2], [6, 3], [6, 5], [6, 7],
  [7, 2], [7, 4], [7, 6],
  [8, 3], [8, 6],
];

// Drawn interior vertical garland walls: [r, c] separates R{r}C{c}|R{r}C{c+1}.
const V_WALLS = [
  [2, 5], [3, 7], [4, 3], [4, 7], [4, 8],
  [5, 3], [6, 3], [7, 8], [8, 4], [8, 7],
];

// Drawn Christmas tree corner markers: [r, c] is top-left of the 2x2 block.
const TREES = [
  [1, 8], [2, 2], [5, 4], [8, 1],
];

// Drawn black coal edge overlays (2:1 ratio).
const COALS = [
  ['R5C8', 'R5C9'],
  ['R6C1', 'R6C2'],
  ['R6C2', 'R6C3'],
];

// Drawn snowflake edge overlays (consecutive).
const SNOWFLAKES = [
  ['R2C7', 'R3C7'],
  ['R4C7', 'R5C7'],
  ['R8C2', 'R8C3'],
];

// Drawn Christmas star edge overlays (nonconsecutive).
const STARS = [
  ['R3C2', 'R3C3'],
  ['R7C5', 'R8C5'],
  ['R8C8', 'R8C9'],
  ['R8C8', 'R9C8'],
];

// Drawn red-and-white chevron overlays: [from, to], pointing to smaller digit.
const CANDYCANES = [
  ['R2C5', 'R1C5'],
  ['R3C6', 'R3C5'],
  ['R3C7', 'R3C6'],
  ['R5C8', 'R6C8'],
  ['R9C6', 'R9C7'],
];

// Drawn present overlays.
const PRESENTS = ['R1C7', 'R2C7', 'R3C4', 'R4C5', 'R6C5'];

const hWallSet = new Set(H_WALLS.map(([r, c]) => `${r},${c}`));
const vWallSet = new Set(V_WALLS.map(([r, c]) => `${r},${c}`));
const treeSet = new Set(TREES.map(([r, c]) => `${r},${c}`));

// Build legal undirected move edges (walls and tree corners excluded).
const cornerOpen = (r, c) =>
  !treeSet.has(`${r},${c}`) &&
  !hWallSet.has(`${r},${c}`) &&
  !hWallSet.has(`${r},${c + 1}`) &&
  !vWallSet.has(`${r},${c}`) &&
  !vWallSet.has(`${r + 1},${c}`);

const legalEdges = [];
const diagCrossPairs = [];
for (let r = 1; r <= 9; r++) {
  for (let c = 1; c <= 9; c++) {
    const u = makeCellId(r, c);
    if (c < 9 && !vWallSet.has(`${r},${c}`)) {
      legalEdges.push([u, makeCellId(r, c + 1)]);
    }
    if (r < 9 && !hWallSet.has(`${r},${c}`)) {
      legalEdges.push([u, makeCellId(r + 1, c)]);
    }
    if (r < 9 && c < 9 && cornerOpen(r, c)) {
      const seIdx = legalEdges.length;
      legalEdges.push([u, makeCellId(r + 1, c + 1)]);
      const swIdx = legalEdges.length;
      legalEdges.push([makeCellId(r, c + 1), makeCellId(r + 1, c)]);
      diagCrossPairs.push([seIdx, swIdx]);
    }
  }
}

const edgeVar = new Var('E', 'edge', legalEdges.length);
const posP = graph.makeOverlay('VP'); // mod 9 + 1 (1..9), 11 = unvisited
const posPVar = posP.toVar('pos9');
const posQ = graph.makeOverlay('VQ'); // mod 10 + 1 (1..10), 11 = unvisited
const posQVar = posQ.toVar('pos10');

const edgeIndex = new Map(
  legalEdges.map(([u, v], i) => [`${u}|${v}`, i])
);
const incident = new Map(graph.cells().map(cell => [cell, []]));
legalEdges.forEach(([u, v], i) => {
  incident.get(u).push({ varId: edgeVar.cell(i + 1), isU: true });
  incident.get(v).push({ varId: edgeVar.cell(i + 1), isU: false });
});

// Restrict grid cells back to 1-9 on the widened 1-11 shape.
const gridDomain = graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9));

// Diagonal crossing ban: both diagonals of an open 2x2 cannot be used.
const noCrossKey = Pair.fnToKey((a, b) => a === UNUSED || b === UNUSED, shape);
const noCrossings = diagCrossPairs.map(([se, sw]) =>
  new Pair(noCrossKey, 'no-cross', edgeVar.cell(se + 1), edgeVar.cell(sw + 1))
);

// Per-cell degree NFA over [...incidentEdgeVars, VP(cell), VQ(cell)].
// Tracks (gIn, gOut, rIn, rOut) through edge reads, then enforces that VP/VQ
// hold valid residues iff the cell is visited, and SENTINEL otherwise.
// Role tuples allow both direct (Grudolph -> Santa) and relay
// (Grudolph -> Rudolph -> Santa) modes; at Rudolph (R5C5) and Santa (R6C2),
// flow conservation plus cycle elimination couple the two modes.
const ROLE_TUPLES = {
  grudolph: new Set(['0,1,0,0']),
  rudolph: new Set(['0,0,0,0', '1,1,0,0', '1,0,0,1']),
  santa: new Set(['1,0,0,0', '0,0,1,0']),
  normal: new Set(['0,0,0,0', '1,1,0,0', '0,0,1,1']),
};

const degreeSpecCache = new Map();
const getDegreeSpec = (role, isUFlags) => {
  const sig = `${role}:${isUFlags.map(f => (f ? '1' : '0')).join('')}`;
  if (degreeSpecCache.has(sig)) return degreeSpecCache.get(sig);
  const deg = isUFlags.length;
  const allowed = ROLE_TUPLES[role];
  const allowMix = role === 'rudolph';
  const spec = NFA.encodeSpec({
    startState: { p: 'e', i: 0, gi: 0, go: 0, ri: 0, ro: 0 },
    transition: (s, v) => {
      if (s.p === 'e') {
        if (v > R_BACK) return undefined;
        let { gi, go, ri, ro } = s;
        const fwd = isUFlags[s.i];
        if (v === G_FWD) { if (fwd) go++; else gi++; }
        else if (v === G_BACK) { if (fwd) gi++; else go++; }
        else if (v === R_FWD) { if (fwd) ro++; else ri++; }
        else if (v === R_BACK) { if (fwd) ri++; else ro++; }
        if (gi > 1 || go > 1 || ri > 1 || ro > 1) return undefined;
        if (!allowMix && (gi + go > 0) && (ri + ro > 0)) return undefined;
        const nextI = s.i + 1;
        if (nextI < deg) return { p: 'e', i: nextI, gi, go, ri, ro };
        if (!allowed.has(`${gi},${go},${ri},${ro}`)) return undefined;
        const vis = (gi + go + ri + ro) > 0 ? 1 : 0;
        return { p: 'vp', vis };
      }
      if (s.p === 'vp') {
        const ok = s.vis ? (v >= 1 && v <= MOD_P) : v === SENTINEL;
        return ok ? { p: 'vq', vis: s.vis } : undefined;
      }
      if (s.p === 'vq') {
        const ok = s.vis ? (v >= 1 && v <= MOD_Q) : v === SENTINEL;
        return ok ? { p: 'done' } : undefined;
      }
      return undefined;
    },
    accept: s => s.p === 'done',
  }, shape);
  degreeSpecCache.set(sig, spec);
  return spec;
};

const degreeConstraints = graph.cells().map(cell => {
  const role =
    cell === GRUDOLPH ? 'grudolph' :
    cell === RUDOLPH ? 'rudolph' :
    cell === SANTA ? 'santa' :
    'normal';
  const inc = incident.get(cell);
  const spec = getDegreeSpec(role, inc.map(e => e.isU));
  return new NFA(
    spec,
    `deg-${role}`,
    ...inc.map(e => e.varId),
    posP.at(cell),
    posQ.at(cell)
  );
});

// Modular counter step NFA over [VE, pos(u), pos(v)]: any used edge advances
// the counter by +1 mod M (fwd) or -1 mod M (back), forbidding SENTINEL.
// Any cycle would need length a multiple of lcm(9, 10) = 90 > 81, impossible.
const makeStepSpec = mod => NFA.encodeSpec({
  startState: { p: 'e' },
  transition: (s, v) => {
    if (s.p === 'e') {
      if (v === UNUSED) return { p: 'skip1' };
      if (v === G_FWD || v === R_FWD) return { p: 'u', dir: 1 };
      if (v === G_BACK || v === R_BACK) return { p: 'u', dir: -1 };
      return undefined;
    }
    if (s.p === 'skip1') return { p: 'skip2' };
    if (s.p === 'skip2') return { p: 'done' };
    if (s.p === 'u') {
      if (v < 1 || v > mod) return undefined;
      const need = s.dir === 1 ? (v % mod) + 1 : (v === 1 ? mod : v - 1);
      return { p: 'v', need };
    }
    if (s.p === 'v') {
      return v === s.need ? { p: 'done' } : undefined;
    }
    return undefined;
  },
  accept: s => s.p === 'done',
}, shape);

const stepSpecP = makeStepSpec(MOD_P);
const stepSpecQ = makeStepSpec(MOD_Q);

// Combined digit rule NFA over [VE, u, v]:
// Grudolph edge enforces |u - v| >= 5 (German Whisper);
// Rudolph edge enforces (u % 2) !== (v % 2) (Parity line).
const digitRuleSpec = NFA.encodeSpec({
  startState: { p: 'e' },
  transition: (s, v) => {
    if (s.p === 'e') {
      if (v === UNUSED) return { p: 'skip1' };
      if (v === G_FWD || v === G_BACK) return { p: 'u', kind: 'g' };
      if (v === R_FWD || v === R_BACK) return { p: 'u', kind: 'r' };
      return undefined;
    }
    if (s.p === 'skip1') return { p: 'skip2' };
    if (s.p === 'skip2') return { p: 'done' };
    if (s.p === 'u') {
      if (v < 1 || v > 9) return undefined;
      return { p: 'v', kind: s.kind, u: v };
    }
    if (s.p === 'v') {
      if (v < 1 || v > 9) return undefined;
      const ok = s.kind === 'g'
        ? Math.abs(s.u - v) >= 5
        : (s.u % 2) !== (v % 2);
      return ok ? { p: 'done' } : undefined;
    }
    return undefined;
  },
  accept: s => s.p === 'done',
}, shape);

const edgeConstraints = legalEdges.flatMap(([u, v], i) => {
  const eId = edgeVar.cell(i + 1);
  return [
    new NFA(stepSpecP, 'step-mod9', eId, posP.at(u), posP.at(v)),
    new NFA(stepSpecQ, 'step-mod10', eId, posQ.at(u), posQ.at(v)),
    new NFA(digitRuleSpec, 'path-digit', eId, u, v),
  ];
});

// Anchor the modular counter origin at Grudolph's start cell.
const counterOrigin = [
  new Given(posP.at(GRUDOLPH), 1),
  new Given(posQ.at(GRUDOLPH), 1),
];

// Edge digit marks: coals (2:1), snowflakes (diff 1), stars (nonconsecutive).
const coals = COALS.map(([a, b]) => new BlackDot(a, b));
const snowflakes = SNOWFLAKES.map(([a, b]) => new WhiteDot(a, b));
const nonConsecKey = Pair.fnToKey((a, b) => Math.abs(a - b) !== 1, shape);
const stars = STARS.map(([a, b]) => new Pair(nonConsecKey, 'star', a, b));

// One-way candycanes: arrow points to smaller digit and restricts edge direction.
const candycanes = CANDYCANES.flatMap(([from, to]) => {
  const fwdKey = `${from}|${to}`;
  const isFwd = edgeIndex.has(fwdKey);
  const idx = isFwd ? edgeIndex.get(fwdKey) : edgeIndex.get(`${to}|${from}`);
  const allowed = isFwd ? [UNUSED, G_FWD, R_FWD] : [UNUSED, G_BACK, R_BACK];
  return [
    new GreaterThan(from, to),
    new Given(edgeVar.cell(idx + 1), ...allowed),
  ];
});

// Present counters over [presentCell, ...3x3 posP cells]:
// posP is 1..9 iff the cell is visited by either reindeer (11 if unvisited).
const presentSpec = NFA.encodeSpec({
  startState: { target: null, count: 0 },
  transition: (s, v) => {
    if (s.target === null) {
      return v >= 1 && v <= 9 ? { target: v, count: 0 } : undefined;
    }
    const next = s.count + (v !== SENTINEL ? 1 : 0);
    if (next > s.target) return undefined;
    return { target: s.target, count: next };
  },
  accept: s => s.target !== null && s.count === s.target,
}, shape);

const presents = PRESENTS.map(cell => {
  const { row, col } = parseCellId(cell);
  const nb = [];
  for (let r = Math.max(1, row - 1); r <= Math.min(9, row + 1); r++) {
    for (let c = Math.max(1, col - 1); c <= Math.min(9, col + 1); c++) {
      nb.push(posPVar.cell(r, c));
    }
  }
  return new NFA(presentSpec, 'present', cell, ...nb);
});

return [
  shape,
  edgeVar,
  posPVar,
  posQVar,
  gridDomain,
  ...counterOrigin,
  ...noCrossings,
  ...degreeConstraints,
  ...edgeConstraints,
  ...coals,
  ...snowflakes,
  ...stars,
  ...candycanes,
  ...presents,
];
