// Title: Drafting Strategy
// Author: Sudoku Joker
// Video: https://www.youtube.com/watch?v=tgt5Gs9dBNA
// Source: https://sudokupad.app/qbx29s7dud

// Rules encoded:
// - Normal 9x9 sudoku rules.
// - No cell may be double the value of any orthogonally adjacent cell.
// - Central 5x9 house (R1..R9, C3..C7): Hamiltonian path through drawn doorways
//   starting at E (R9C5) and ending at A (R1C5).
// - Footsteps: start at E with 50; entering a purple room adds 10, entering a
//   red room halves the count (must be an exact integer), entering any other
//   room subtracts 1; count must stay a positive integer (>= 1) throughout.
// - The house path forms a region sum line divided by 3x3 sudoku box borders
//   into sections of equal sum.
// - Digits in two adjacent green rooms sum to 10.
// - A digit in a purple room is strictly smaller than every orthogonally
//   adjacent cell in the 9x9 grid (including outer purple room R6C1, which lies
//   outside the central 5x9 house and is not part of the walk).
// - Two rooms of the same colour (green, red, or purple) may not share a digit.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// Drawn givens from the 9x9 grid.
const GIVENS = [
  ['R1C3', 4],
  ['R1C4', 6],
];

// Drawn room start/end labels inside the central 5x9 house.
const START = 'R9C5'; // E (Entrance Hall)
const END = 'R1C5';   // A (Antechamber)

// Drawn 1x1 coloured room underlays.
const GREEN_ROOMS = ['R2C3', 'R2C4', 'R6C4', 'R6C5', 'R6C7', 'R7C7', 'R8C3', 'R9C3'];
const RED_ROOMS = ['R3C3', 'R7C6', 'R9C6'];
const PURPLE_ROOMS = ['R4C7', 'R9C7', 'R6C1']; // R6C1 is the outer purple room

// Drawn solid internal walls (edges without a doorway opening) inside R1..R9, C3..C7.
const INTERNAL_WALLS = [
  ['R1C5', 'R2C5'],
  ['R3C6', 'R4C6'],
  ['R6C3', 'R6C4'],
  ['R7C5', 'R8C5'],
  ['R7C6', 'R7C7'],
];

const wallKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const wallSet = new Set(INTERNAL_WALLS.map(([a, b]) => wallKey(a, b)));
const redSet = new Set(RED_ROOMS);
const purpleSet = new Set(PURPLE_ROOMS);
const greenSet = new Set(GREEN_ROOMS);

const houseCells = graph.cells().filter(c => {
  const { col } = parseCellId(c);
  return col >= 3 && col <= 7;
});
const houseSet = new Set(houseCells);

// Direction codes for the outgoing path pointer VN: 1=N, 2=S, 3=W, 4=E, 5=END.
const DIRS = [
  { code: 1, dR: -1, dC: 0 },
  { code: 2, dR: 1, dC: 0 },
  { code: 3, dR: 0, dC: -1 },
  { code: 4, dR: 0, dC: 1 },
];
const END_CODE = 5;

const boxIndex = cell => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};

const doorEdgesFrom = u => DIRS
  .map(({ code, dR, dC }) => ({ code, v: graph.step(u, dR, dC) }))
  .filter(({ v }) => v !== null && houseSet.has(v) && !wallSet.has(wallKey(u, v)));

// Overlays on the 45 house cells (all values stay in 1..9):
// - VN: outgoing doorway direction (1..4) or 5 at END.
// - VPH, VPL: path position 1..45 encoded base-9 as (VPH - 1) * 9 + VPL (VPH in 1..5).
// - VFH, VFL: footsteps 1..72 encoded base-8 as (VFH - 1) * 8 + VFL (VFL in 1..8);
//   start is 50 and only 2 house rooms are purple (+10 each), so footsteps <= 70 <= 72.
// - VSH, VSL: running region-sum-line box total 1..45 encoded base-9 as (VSH - 1) * 9 + VSL.
// - VT (2 cells): common section sum target 1..45 encoded base-9 as (VT1 - 1) * 9 + VT2.
const nextDir = graph.makeOverlay('VN', houseCells);
const posHi = graph.makeOverlay('VPH', houseCells);
const posLo = graph.makeOverlay('VPL', houseCells);
const footHi = graph.makeOverlay('VFH', houseCells);
const footLo = graph.makeOverlay('VFL', houseCells);
const sumHi = graph.makeOverlay('VSH', houseCells);
const sumLo = graph.makeOverlay('VSL', houseCells);
const targetVar = new Var('T', 'rslTarget', 2);
const [targetHi, targetLo] = targetVar.cells();

// Global negative 1:2 ratio: neither orthogonally adjacent cell may be double the other.
const noDoubleKey = Pair.fnToKey((a, b) => a !== 2 * b && b !== 2 * a, shape);
const noDoubleConstraints = [
  graph.makeReplicate(
    new Pair(noDoubleKey, 'noDouble', 'R1C1', 'R1C2'),
    graph.cells().filter(c => parseCellId(c).col < 9)
  ),
  graph.makeReplicate(
    new Pair(noDoubleKey, 'noDouble', 'R1C1', 'R2C1'),
    graph.cells().filter(c => parseCellId(c).row < 9)
  ),
];

// Adjacent green rooms sum to 10 (derived from GREEN_ROOMS adjacency).
const adjacentGreenSums = GREEN_ROOMS.flatMap(a =>
  graph.neighbours(a)
    .filter(b => greenSet.has(b) && a < b)
    .map(b => new Sum(10, a, b))
);

// Purple rooms are strictly smaller than every orthogonally adjacent 9x9 cell.
const purpleMinimums = PURPLE_ROOMS.flatMap(p =>
  graph.neighbours(p).map(n => new GreaterThan(n, p))
);

// Same-colour rooms may not repeat a digit.
const colourDistinct = [
  new AllDifferent(...GREEN_ROOMS),
  new AllDifferent(...RED_ROOMS),
  new AllDifferent(...PURPLE_ROOMS),
];

// Exact in-degree 1 for every house cell except START: among doorway neighbours
// u (excluding END), exactly one has VN(u) pointing into v.
const inDegNfaCache = new Map();
const getInDegNfaSpec = dirs => {
  const key = dirs.join(',');
  if (!inDegNfaCache.has(key)) {
    inDegNfaCache.set(key, NFA.encodeSpec({
      startState: { phase: 'scan', idx: 0, hits: 0 },
      transition: ({ phase, idx, hits }, val) => {
        if (phase !== 'scan' || idx >= dirs.length) return undefined;
        const nextHits = hits + (val === dirs[idx] ? 1 : 0);
        if (nextHits > 1) return undefined;
        return { phase: 'scan', idx: idx + 1, hits: nextHits };
      },
      accept: ({ idx, hits }) => idx === dirs.length && hits === 1,
      maxDepth: dirs.length,
    }, shape));
  }
  return inDegNfaCache.get(key);
};

const inDegPairCache = new Map();
const getInDegPairKey = (d0, d1) => {
  const key = `${d0},${d1}`;
  if (!inDegPairCache.has(key)) {
    // Exactly one of the two neighbours points into the cell.
    inDegPairCache.set(key, Pair.fnToKey((a, b) => (a === d0) !== (b === d1), shape));
  }
  return inDegPairCache.get(key);
};

// If VN(u) === dirCode, enforce pos(v) === pos(u) + 1 in base-9 (1..45).
// Input cells: [VN(u), VPH(u), VPL(u), VPH(v), VPL(v)].
const posStepSpecs = new Map(DIRS.map(({ code }) => [code, NFA.encodeSpec({
  startState: { phase: 'dir' },
  transition: (s, val) => {
    if (s.phase === 'dir') return val === code ? { phase: 'uHi' } : { phase: 'skip' };
    if (s.phase === 'skip') return { phase: 'skip' };
    if (s.phase === 'uHi') return val <= 5 ? { phase: 'uLo', hi: val } : undefined;
    if (s.phase === 'uLo') {
      const next = (s.hi - 1) * 9 + val + 1;
      if (next > 45) return undefined;
      return { phase: 'vHi', nHi: Math.floor((next - 1) / 9) + 1, nLo: ((next - 1) % 9) + 1 };
    }
    if (s.phase === 'vHi') return val === s.nHi ? { phase: 'vLo', nLo: s.nLo } : undefined;
    if (s.phase === 'vLo') return val === s.nLo ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'skip' || s.phase === 'done',
  maxDepth: 5,
}, shape)]));

// If VN(u) === dirCode, enforce footsteps(v) from footsteps(u) and v's room colour
// in base-8 (1..72): purple +10, red /2 (exact even), other -1; stays >= 1.
// Input cells: [VN(u), VFH(u), VFL(u), VFH(v), VFL(v)].
const footstepSpecs = new Map();
for (const { code } of DIRS) {
  for (const kind of ['purple', 'red', 'normal']) {
    footstepSpecs.set(`${code}:${kind}`, NFA.encodeSpec({
      startState: { phase: 'dir' },
      transition: (s, val) => {
        if (s.phase === 'dir') return val === code ? { phase: 'uHi' } : { phase: 'skip' };
        if (s.phase === 'skip') return { phase: 'skip' };
        if (s.phase === 'uHi') return { phase: 'uLo', hi: val };
        if (s.phase === 'uLo') {
          if (val > 8) return undefined;
          const cur = (s.hi - 1) * 8 + val;
          let next;
          if (kind === 'purple') next = cur + 10;
          else if (kind === 'red') {
            if (cur % 2 !== 0) return undefined;
            next = cur / 2;
          } else {
            next = cur - 1;
          }
          if (next < 1 || next > 72) return undefined;
          return { phase: 'vHi', nHi: Math.floor((next - 1) / 8) + 1, nLo: ((next - 1) % 8) + 1 };
        }
        if (s.phase === 'vHi') return val === s.nHi ? { phase: 'vLo', nLo: s.nLo } : undefined;
        if (s.phase === 'vLo') return val === s.nLo ? { phase: 'done' } : undefined;
        return undefined;
      },
      accept: s => s.phase === 'skip' || s.phase === 'done',
      maxDepth: 5,
    }, shape));
  }
}

// If VN(u) === dirCode for same-box doorway u -> v, enforce runSum(v) === runSum(u) + digit(v)
// in base-9 (1..45). Input cells: [VN(u), VSH(u), VSL(u), v, VSH(v), VSL(v)].
const rslSameBoxSpecs = new Map(DIRS.map(({ code }) => [code, NFA.encodeSpec({
  startState: { phase: 'dir' },
  transition: (s, val) => {
    if (s.phase === 'dir') return val === code ? { phase: 'uHi' } : { phase: 'skip' };
    if (s.phase === 'skip') return { phase: 'skip' };
    if (s.phase === 'uHi') return val <= 5 ? { phase: 'uLo', hi: val } : undefined;
    if (s.phase === 'uLo') return { phase: 'vDig', sumU: (s.hi - 1) * 9 + val };
    if (s.phase === 'vDig') {
      const sumV = s.sumU + val;
      if (sumV > 45) return undefined;
      return { phase: 'vHi', nHi: Math.floor((sumV - 1) / 9) + 1, nLo: ((sumV - 1) % 9) + 1 };
    }
    if (s.phase === 'vHi') return val === s.nHi ? { phase: 'vLo', nLo: s.nLo } : undefined;
    if (s.phase === 'vLo') return val === s.nLo ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'skip' || s.phase === 'done',
  maxDepth: 6,
}, shape)]));

// If VN(u) === dirCode, enforce a === b. Input cells: [VN(u), a, b].
const condEqSpecs = new Map(DIRS.map(({ code }) => [code, NFA.encodeSpec({
  startState: { phase: 'dir' },
  transition: (s, val) => {
    if (s.phase === 'dir') return val === code ? { phase: 'a' } : { phase: 'skip' };
    if (s.phase === 'skip') return { phase: 'skip' };
    if (s.phase === 'a') return { phase: 'b', a: val };
    if (s.phase === 'b') return val === s.a ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'skip' || s.phase === 'done',
  maxDepth: 3,
}, shape)]));

// If VN(u) === dirCode across a box border, enforce VSH(v) === 1 (new section starts at digit(v)).
const condStartHiKeys = new Map(DIRS.map(({ code }) => [
  code,
  Pair.fnToKey((a, b) => a !== code || b === 1, shape),
]));

// Per-cell domain restrictions and boundary pins for the house overlays.
const overlayDomains = [
  // Outgoing direction VN: END has no exit; no cell may step into START.
  new Given(nextDir.at(END), END_CODE),
  ...houseCells
    .filter(u => u !== END)
    .map(u => {
      const allowed = doorEdgesFrom(u)
        .filter(({ v }) => v !== START)
        .map(({ code }) => code);
      return new Given(nextDir.at(u), ...allowed);
    }),
  // Path position: START = 1 (1, 1), END = 45 (5, 9), all other VPH in 1..5.
  new Given(posHi.at(START), 1),
  new Given(posLo.at(START), 1),
  new Given(posHi.at(END), 5),
  new Given(posLo.at(END), 9),
  ...houseCells
    .filter(c => c !== START && c !== END)
    .map(c => new Given(posHi.at(c), 1, 2, 3, 4, 5)),
  // Footsteps: START = 50 = (7 - 1) * 8 + 2; all VFL in 1..8.
  new Given(footHi.at(START), 7),
  new Given(footLo.at(START), 2),
  ...houseCells
    .filter(c => c !== START)
    .map(c => new Given(footLo.at(c), 1, 2, 3, 4, 5, 6, 7, 8)),
  // Region sum line endpoints and base-9 high-digit bounds (1..5).
  new Given(targetHi, 1, 2, 3, 4, 5),
  new Given(sumHi.at(START), 1),
  new SameValues(2, sumLo.at(START), START),
  new SameValues(2, sumHi.at(END), targetHi),
  new SameValues(2, sumLo.at(END), targetLo),
  ...houseCells
    .filter(c => c !== START)
    .map(c => new Given(sumHi.at(c), 1, 2, 3, 4, 5)),
];

// In-degree 1 for every house cell except START.
const inDegreeConstraints = houseCells
  .filter(v => v !== START)
  .map(v => {
    const incoming = DIRS
      .map(({ code, dR, dC }) => ({
        u: graph.step(v, -dR, -dC),
        needDir: code,
      }))
      .filter(({ u }) => u !== null && houseSet.has(u) && u !== END && !wallSet.has(wallKey(u, v)));
    if (incoming.length === 1) {
      return new Given(nextDir.at(incoming[0].u), incoming[0].needDir);
    }
    if (incoming.length === 2) {
      return new Pair(
        getInDegPairKey(incoming[0].needDir, incoming[1].needDir),
        'inDeg1',
        nextDir.at(incoming[0].u),
        nextDir.at(incoming[1].u)
      );
    }
    return new NFA(
      getInDegNfaSpec(incoming.map(x => x.needDir)),
      'inDeg1',
      ...incoming.map(x => nextDir.at(x.u))
    );
  });

// Directed doorway transitions (u -> v, u !== END, v !== START) for position, footsteps, and RSL.
const directedDoorways = houseCells
  .filter(u => u !== END)
  .flatMap(u => doorEdgesFrom(u)
    .filter(({ v }) => v !== START)
    .map(({ code, v }) => ({ u, v, code })));

const roomKind = c => (purpleSet.has(c) ? 'purple' : redSet.has(c) ? 'red' : 'normal');

const pathStepConstraints = directedDoorways.flatMap(({ u, v, code }) => {
  const stepBase = [
    new NFA(
      posStepSpecs.get(code),
      'posStep',
      nextDir.at(u), posHi.at(u), posLo.at(u), posHi.at(v), posLo.at(v)
    ),
    new NFA(
      footstepSpecs.get(`${code}:${roomKind(v)}`),
      'footStep',
      nextDir.at(u), footHi.at(u), footLo.at(u), footHi.at(v), footLo.at(v)
    ),
  ];
  if (boxIndex(u) === boxIndex(v)) {
    return [
      ...stepBase,
      new NFA(
        rslSameBoxSpecs.get(code),
        'rslSame',
        nextDir.at(u), sumHi.at(u), sumLo.at(u), v, sumHi.at(v), sumLo.at(v)
      ),
    ];
  }
  return [
    ...stepBase,
    new NFA(condEqSpecs.get(code), 'rslEndHi', nextDir.at(u), sumHi.at(u), targetHi),
    new NFA(condEqSpecs.get(code), 'rslEndLo', nextDir.at(u), sumLo.at(u), targetLo),
    new Pair(condStartHiKeys.get(code), 'rslStartHi', nextDir.at(u), sumHi.at(v)),
    new NFA(condEqSpecs.get(code), 'rslStartLo', nextDir.at(u), sumLo.at(v), v),
  ];
});

return [
  shape,
  ...GIVENS.map(([cell, val]) => new Given(cell, val)),
  ...noDoubleConstraints,
  ...adjacentGreenSums,
  ...purpleMinimums,
  ...colourDistinct,
  nextDir.toVar('nextDir'),
  posHi.toVar('posHi'),
  posLo.toVar('posLo'),
  footHi.toVar('footHi'),
  footLo.toVar('footLo'),
  sumHi.toVar('sumHi'),
  sumLo.toVar('sumLo'),
  targetVar,
  ...overlayDomains,
  ...inDegreeConstraints,
  ...pathStepConstraints,
];
