// Title: Sudoku Express
// Author: mbumbee and Synergenesis
// Video: https://www.youtube.com/watch?v=LUsotTGtY8A
// Source: https://sudokupad.app/ui5rcvo0p1

// Normal 9x9 sudoku rules apply.
// Draw a single simple orthogonal path (Cosmic Express) from R9C1 to R5C9 that
// does not revisit cells, cross itself, or enter any alien (purple: R4C5, R6C5;
// orange: R5C5) or alien home (purple: R1C1, R1C9; orange: R9C5).
// The train automatically picks up an alien when orthogonally touching it if
// fewer than 2 aliens are aboard, and automatically drops off a matching alien
// when orthogonally touching an empty home. All 3 aliens must be delivered.
// Atypical Region Sum Line & Alien Product: for every visited 3x3 box, the sum
// of all path digits in that box equals the product of the 3 alien digits.
// XV: X = sum 10, V = sum 5; every X and V separates two off-path cells, and
// every orthogonally adjacent pair of off-path cells summing to 5 or 10 is marked.
// Even homes: R1C1, R1C9, and R9C5 hold even digits.
// Quadruples: each digit in a quadruple circle appears with at least its listed
// multiplicity in the surrounding 2x2 cells.

// Value range 0-11 (12 values) accommodates the 11 purple-delivery states plus
// 0 as the off-path sentinel across all overlays; grid digits stay in 1-9.
const shape = new Shape('9x9', '0-11');
const graph = cellGraph(shape);

const OFF = 0, ON = 1;
const DIR_UP = 1, DIR_RIGHT = 2, DIR_DOWN = 3, DIR_LEFT = 4, DIR_END = 5;

const START = 'R9C1';
const END = 'R5C9';

// Aliens and homes from the rules text and background artwork.
const PURPLE_ALIENS = ['R4C5', 'R6C5'];
const ORANGE_ALIEN = 'R5C5';
const PURPLE_HOMES = ['R1C1', 'R1C9'];
const ORANGE_HOME = 'R9C5';

// Quadruple circles from the corner circle and digit overlays.
const QUADS = [
  ['R3C3', 4, 4, 8, 9],
  ['R3C6', 3, 3, 7, 7],
  ['R6C3', 1, 2, 7, 8],
  ['R6C6', 2, 5, 6, 6],
];

// X and V edge clues from the border text overlays.
const X_PAIRS = [
  ['R2C1', 'R3C1'],
  ['R3C5', 'R4C5'],
  ['R3C6', 'R3C7'],
  ['R5C4', 'R5C5'],
  ['R5C7', 'R5C8'],
];
const V_PAIRS = [
  ['R3C5', 'R3C6'],
  ['R6C1', 'R6C2'],
  ['R6C2', 'R7C2'],
  ['R7C2', 'R7C3'],
];

const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const xvEdgeSet = new Set([...X_PAIRS, ...V_PAIRS].map(([a, b]) => edgeKey(a, b)));

const offPathCells = new Set([
  ...PURPLE_ALIENS,
  ORANGE_ALIEN,
  ...PURPLE_HOMES,
  ORANGE_HOME,
  ...X_PAIRS.flat(),
  ...V_PAIRS.flat(),
]);

// --- Path topology: 17x17 expanded cell+edge layer (VE) + outgoing direction (VD) ---
// Odd (row, col) nodes in VE are grid cells; mixed-parity nodes are grid edges;
// even (row, col) nodes are corners pinned OFF. ConnectedValues on VE closes
// a self-touching path without merging non-consecutive adjacent cells.
const expLayer = cellGraph('17x17~2~Raw').makeOverlay('VE');
const expVar = expLayer.toVar('expanded path');
const expNode = (r, c) => expVar.cell(r, c);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return expNode(2 * row - 1, 2 * col - 1);
};
const edgeNode = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return expNode(pa.row + pb.row - 1, pa.col + pb.col - 1);
};

const dirLayer = graph.makeOverlay('VD');
const purpleLayer = graph.makeOverlay('VP');
const orangeLayer = graph.makeOverlay('VO');
const maskLayer = graph.makeOverlay('VM');
const targetVar = new Var('T', 'box sum', 2);

const dirBetween = (from, to) => {
  const a = parseCellId(from);
  const b = parseCellId(to);
  if (b.row === a.row - 1 && b.col === a.col) return DIR_UP;
  if (b.row === a.row && b.col === a.col + 1) return DIR_RIGHT;
  if (b.row === a.row + 1 && b.col === a.col) return DIR_DOWN;
  if (b.row === a.row && b.col === a.col - 1) return DIR_LEFT;
  throw new Error(`Not orthogonally adjacent: ${from}, ${to}`);
};

const cornerCells = Array.from({ length: 8 }, (_, i) => 2 * (i + 1))
  .flatMap(r => Array.from({ length: 8 }, (_, j) => expNode(r, 2 * (j + 1))));
const cornersOff = expLayer.makeReplicate(new Given(expNode(1, 1), OFF), cornerCells);

// Degree NFA over [cellNode, ...incidentEdgeNodes]:
// interior cells use 2 edges when ON and 0 when OFF; START and END use 1 edge.
const interiorDegreeSpec = NFA.encodeSpec({
  startState: { phase: 'cell', on: false, used: 0 },
  transition: ({ phase, on, used }, value) => {
    if (phase === 'cell') return { phase: 'edges', on: value === ON, used: 0 };
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { phase: 'edges', on, used: nextUsed } : undefined;
  },
  accept: ({ phase, on, used }) => phase === 'edges' && used === (on ? 2 : 0),
}, shape);

const endpointDegreeSpec = NFA.encodeSpec({
  startState: { phase: 'cell', used: 0 },
  transition: ({ phase, used }, value) => {
    if (phase === 'cell') return value === ON ? { phase: 'edges', used: 0 } : undefined;
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= 1 ? { phase: 'edges', used: nextUsed } : undefined;
  },
  accept: ({ phase, used }) => phase === 'edges' && used === 1,
}, shape);

const degreeConstraints = graph.cells().map((cell) => {
  const vertex = cellNode(cell);
  const spec = (cell === START || cell === END) ? endpointDegreeSpec : interiorDegreeSpec;
  return new NFA(spec, 'path-degree', vertex, ...expLayer.neighbours(vertex));
});

// Outgoing-direction domains: off-path cells pinned 0, END pinned DIR_END,
// START restricted to in-bounds moves, other cells to 0 plus in-bounds moves.
const dirDomains = graph.cells().map((cell) => {
  if (offPathCells.has(cell)) return new Given(dirLayer.at(cell), OFF);
  if (cell === END) return new Given(dirLayer.at(cell), DIR_END);
  const moves = graph.neighbours(cell).map(n => dirBetween(cell, n));
  return cell === START
    ? new Given(dirLayer.at(cell), ...moves)
    : new Given(dirLayer.at(cell), OFF, ...moves);
});

const activeTieKey = Pair.fnToKey((expVal, val) => (expVal === ON) === (val !== OFF), shape);
const activeTies = graph.cells().flatMap(cell => [
  new Pair(activeTieKey, 'exp-dir', cellNode(cell), dirLayer.at(cell)),
  new Pair(activeTieKey, 'exp-purple', cellNode(cell), purpleLayer.at(cell)),
  new Pair(activeTieKey, 'exp-orange', cellNode(cell), orangeLayer.at(cell)),
]);

// Edge orientation NFA over [edgeNode(u, v), VD(u), VD(v)]:
// edge is ON iff exactly one endpoint points across the edge toward the other.
const makeEdgeOrientSpec = (dirUV, dirVU) => NFA.encodeSpec({
  startState: { phase: 'edge', edgeOn: false, uPoints: false },
  transition: ({ phase, edgeOn, uPoints }, value) => {
    if (phase === 'edge') return { phase: 'u', edgeOn: value === ON, uPoints: false };
    if (phase === 'u') {
      const pts = value === dirUV;
      if (!edgeOn && pts) return undefined;
      return { phase: 'v', edgeOn, uPoints: pts };
    }
    if (phase === 'v') {
      const vPoints = value === dirVU;
      const ok = edgeOn ? (uPoints !== vPoints) : (!uPoints && !vPoints);
      return ok ? { phase: 'done', edgeOn, uPoints } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const horizOrientSpec = makeEdgeOrientSpec(DIR_RIGHT, DIR_LEFT);
const vertOrientSpec = makeEdgeOrientSpec(DIR_DOWN, DIR_UP);

const undirectedEdges = graph.cells().flatMap((u) => {
  const pu = parseCellId(u);
  return graph.neighbours(u)
    .filter((v) => {
      const pv = parseCellId(v);
      return pv.row > pu.row || pv.col > pu.col;
    })
    .map(v => [u, v]);
});

const edgeOrientConstraints = undirectedEdges.map(([u, v]) => {
  const spec = parseCellId(u).row === parseCellId(v).row ? horizOrientSpec : vertOrientSpec;
  return new NFA(spec, 'edge-orient', edgeNode(u, v), dirLayer.at(u), dirLayer.at(v));
});

// --- Cosmic Express alien pickup/dropoff state (VP: purple, VO: orange) ---
// VP codes 1..11 enumerate all valid (p1, p2, h1, h2) bit tuples with
// pAboard = (p1 + p2) - (h1 + h2) >= 0; 0 means off-path.
// VO codes: 0 off-path, 1 waiting at R5C5, 2 aboard, 3 delivered at R9C5.
const PURPLE_STATES = [];
for (let p1 = 0; p1 <= 1; p1++) {
  for (let p2 = 0; p2 <= 1; p2++) {
    for (let h1 = 0; h1 <= 1; h1++) {
      for (let h2 = 0; h2 <= 1; h2++) {
        if (p1 + p2 >= h1 + h2) {
          PURPLE_STATES.push({ p1, p2, h1, h2, aboard: (p1 + p2) - (h1 + h2) });
        }
      }
    }
  }
}
const purpleCode = (p1, p2, h1, h2) =>
  PURPLE_STATES.findIndex(s => s.p1 === p1 && s.p2 === p2 && s.h1 === h1 && s.h2 === h2) + 1;

const START_PURPLE = purpleCode(0, 0, 0, 0);
const GOAL_PURPLE = purpleCode(1, 1, 1, 1);
const ORANGE_WAIT = 1, ORANGE_ABOARD = 2, ORANGE_DONE = 3;

const capacityKey = Pair.fnToKey((p, o) => {
  if (p === OFF || o === OFF) return p === OFF && o === OFF;
  const pAb = PURPLE_STATES[p - 1].aboard;
  const oAb = o === ORANGE_ABOARD ? 1 : 0;
  return pAb + oAb <= 2;
}, shape);
const capacityConstraints = graph.cells().map(cell =>
  new Pair(capacityKey, 'capacity-2', purpleLayer.at(cell), orangeLayer.at(cell)));

// Deterministic state transition when stepping onto a cell adjacent to an event.
const nextPurpleOnly = (p, event) => {
  const s = PURPLE_STATES[p - 1];
  if (event === 'H1' && s.h1 === 0 && s.aboard > 0) return purpleCode(s.p1, s.p2, 1, s.h2);
  if (event === 'H2' && s.h2 === 0 && s.aboard > 0) return purpleCode(s.p1, s.p2, s.h1, 1);
  return p;
};
const nextPurpleWithOrange = (p, o, event) => {
  const s = PURPLE_STATES[p - 1];
  const load = s.aboard + (o === ORANGE_ABOARD ? 1 : 0);
  if (event === 'P1' && s.p1 === 0 && load < 2) return purpleCode(1, s.p2, s.h1, s.h2);
  if (event === 'P2' && s.p2 === 0 && load < 2) return purpleCode(s.p1, 1, s.h1, s.h2);
  return p;
};
const nextOrangeOnly = (o, event) => (event === 'HO' && o === ORANGE_ABOARD ? ORANGE_DONE : o);
const nextOrangeWithPurple = (p, o) => {
  const s = PURPLE_STATES[p - 1];
  return (o === ORANGE_WAIT && s.aboard < 2) ? ORANGE_ABOARD : o;
};

// Map each non-forbidden cell to the unique alien/home it orthogonally touches, if any.
const eventMap = new Map();
const registerEvent = (sourceCell, tag) => {
  for (const n of graph.neighbours(sourceCell)) {
    if (offPathCells.has(n)) continue;
    if (eventMap.has(n)) throw new Error(`Multiple events adjacent to ${n}`);
    eventMap.set(n, tag);
  }
};
registerEvent(PURPLE_ALIENS[0], 'P1');
registerEvent(PURPLE_ALIENS[1], 'P2');
registerEvent(ORANGE_ALIEN, 'O');
registerEvent(PURPLE_HOMES[0], 'H1');
registerEvent(PURPLE_HOMES[1], 'H2');
registerEvent(ORANGE_HOME, 'HO');

// 3-cell transition NFA over [VD(u), state(u), state(v)]:
// if VD(u) === dirUV, then state(v) === stepFn(state(u)); else unrestricted.
const makeSimpleTransSpec = (dirUV, maxCode, stepFn) => NFA.encodeSpec({
  startState: { phase: 'dir', need: 0 },
  transition: ({ phase, need }, value) => {
    if (phase === 'dir') return value === dirUV ? { phase: 'src', need: 0 } : { phase: 'skip', need: 0 };
    if (phase === 'skip') return { phase: 'skip', need: 0 };
    if (phase === 'src') {
      if (value < 1 || value > maxCode) return undefined;
      return { phase: 'dst', need: stepFn(value) };
    }
    if (phase === 'dst') return value === need ? { phase: 'done', need: 0 } : undefined;
    return undefined;
  },
  accept: ({ phase }) => phase === 'skip' || phase === 'done',
}, shape);

// 4-cell transition NFA over [VD(u), VP(u), VO(u), target(v)] for pickups where
// carrying capacity couples VP(u) and VO(u).
const makeCoupledTransSpec = (dirUV, stepFn) => NFA.encodeSpec({
  startState: { phase: 'dir', p: 0, need: 0 },
  transition: ({ phase, p, need }, value) => {
    if (phase === 'dir') return value === dirUV ? { phase: 'p', p: 0, need: 0 } : { phase: 'skip', p: 0, need: 0 };
    if (phase === 'skip') return { phase: 'skip', p: 0, need: 0 };
    if (phase === 'p') {
      if (value < 1 || value > 11) return undefined;
      return { phase: 'o', p: value, need: 0 };
    }
    if (phase === 'o') {
      if (value < 1 || value > 3) return undefined;
      if (PURPLE_STATES[p - 1].aboard + (value === ORANGE_ABOARD ? 1 : 0) > 2) return undefined;
      return { phase: 'dst', p: 0, need: stepFn(p, value) };
    }
    if (phase === 'dst') return value === need ? { phase: 'done', p: 0, need: 0 } : undefined;
    return undefined;
  },
  accept: ({ phase }) => phase === 'skip' || phase === 'done',
}, shape);

const specCache = new Map();
const getCachedSpec = (key, builder) => {
  if (!specCache.has(key)) specCache.set(key, builder());
  return specCache.get(key);
};

const stateTransitions = graph.cells().flatMap((u) => {
  if (offPathCells.has(u) || u === END) return [];
  return graph.neighbours(u).flatMap((v) => {
    if (offPathCells.has(v) || v === START) return [];
    const dirUV = dirBetween(u, v);
    const ev = eventMap.get(v) || 'NONE';

    const purpleConstraint = (ev === 'P1' || ev === 'P2')
      ? new NFA(
          getCachedSpec(`p-${ev}-${dirUV}`, () =>
            makeCoupledTransSpec(dirUV, (p, o) => nextPurpleWithOrange(p, o, ev))),
          `pickup-${ev}`, dirLayer.at(u), purpleLayer.at(u), orangeLayer.at(u), purpleLayer.at(v))
      : new NFA(
          getCachedSpec(`p-${ev === 'H1' || ev === 'H2' ? ev : 'id'}-${dirUV}`, () =>
            makeSimpleTransSpec(dirUV, 11, p => nextPurpleOnly(p, ev))),
          `purple-${ev}`, dirLayer.at(u), purpleLayer.at(u), purpleLayer.at(v));

    const orangeConstraint = (ev === 'O')
      ? new NFA(
          getCachedSpec(`o-O-${dirUV}`, () =>
            makeCoupledTransSpec(dirUV, (p, o) => nextOrangeWithPurple(p, o))),
          'pickup-O', dirLayer.at(u), purpleLayer.at(u), orangeLayer.at(u), orangeLayer.at(v))
      : new NFA(
          getCachedSpec(`o-${ev === 'HO' ? 'HO' : 'id'}-${dirUV}`, () =>
            makeSimpleTransSpec(dirUV, 3, o => nextOrangeOnly(o, ev))),
          `orange-${ev}`, dirLayer.at(u), orangeLayer.at(u), orangeLayer.at(v));

    return [purpleConstraint, orangeConstraint];
  });
});

// --- Masked path digits, Alien Product, and atypical Region Sum Line ---
// VM(c) = grid(c) if c is on the path, else 0.
const maskSpec = NFA.encodeSpec({
  startState: { phase: 'on', isOn: false, digit: 0 },
  transition: ({ phase, isOn, digit }, value) => {
    if (phase === 'on') return { phase: 'digit', isOn: value === ON, digit: 0 };
    if (phase === 'digit') {
      if (value < 1 || value > 9) return undefined;
      return { phase: 'mask', isOn, digit: isOn ? value : 0 };
    }
    if (phase === 'mask') return value === digit ? { phase: 'done', isOn: false, digit: 0 } : undefined;
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const maskConstraints = graph.cells().map(cell => (
  offPathCells.has(cell)
    ? new Given(maskLayer.at(cell), 0)
    : new NFA(maskSpec, 'path-mask', cellNode(cell), cell, maskLayer.at(cell))
));

// Alien product P = R4C5 * R5C5 * R6C5 = 10 * VT1 + VT2.
// Any visited 3x3 box holds distinct digits 1-9, so P <= 45.
const alienProductSpec = NFA.encodeSpec({
  startState: { phase: 'a', prod: 1 },
  transition: ({ phase, prod }, value) => {
    if (phase === 'a') return value >= 1 && value <= 9 ? { phase: 'b', prod: value } : undefined;
    if (phase === 'b') {
      const p = prod * value;
      return value >= 1 && value <= 9 && p <= 45 ? { phase: 'c', prod: p } : undefined;
    }
    if (phase === 'c') {
      const p = prod * value;
      return value >= 1 && value <= 9 && p <= 45 ? { phase: 'hi', prod: p } : undefined;
    }
    if (phase === 'hi') {
      return value === Math.floor(prod / 10) ? { phase: 'lo', prod: prod % 10 } : undefined;
    }
    if (phase === 'lo') return value === prod ? { phase: 'done', prod: 0 } : undefined;
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const alienProduct = new NFA(
  alienProductSpec, 'alien-product',
  PURPLE_ALIENS[0], ORANGE_ALIEN, PURPLE_ALIENS[1], 'VT1', 'VT2',
);

// For each 3x3 box, either no cell is on the path (sum 0) or the sum of all
// path digits in the box equals 10 * VT1 + VT2.
const boxSumConstraints = graph.boxes().map((box) => {
  const masks = maskLayer.at(box);
  return new Or([
    new Sum(0, ...masks),
    new Sum(0, ...masks, ['VT1', -10], ['VT2', -1]),
  ]);
});

// --- XV negative constraint on unmarked orthogonal borders ---
// Over [VE(a), VE(b), a, b]: if both a and b are OFF the path, a + b !== 5 and 10.
const condNotXvSpec = NFA.encodeSpec({
  startState: { phase: 'ea', d: 0 },
  transition: ({ phase, d }, value) => {
    if (phase === 'ea') return value === ON ? { phase: 'skip', d: 0 } : { phase: 'eb', d: 0 };
    if (phase === 'eb') return value === ON ? { phase: 'skip', d: 0 } : { phase: 'a', d: 0 };
    if (phase === 'skip') return { phase: 'skip', d: 0 };
    if (phase === 'a') return value >= 1 && value <= 9 ? { phase: 'b', d: value } : undefined;
    if (phase === 'b') {
      if (value < 1 || value > 9) return undefined;
      const s = d + value;
      return (s !== 5 && s !== 10) ? { phase: 'done', d: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'skip' || phase === 'done',
}, shape);

const notXvKey = Pair.fnToKey((a, b) => a + b !== 5 && a + b !== 10, shape);

const negativeXvConstraints = undirectedEdges
  .filter(([a, b]) => !xvEdgeSet.has(edgeKey(a, b)) && a !== START && b !== START && a !== END && b !== END)
  .map(([a, b]) => (
    offPathCells.has(a) && offPathCells.has(b)
      ? new Pair(notXvKey, 'not-xv', a, b)
      : new NFA(condNotXvSpec, 'cond-not-xv', cellNode(a), cellNode(b), a, b)
  ));

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),

  // Even homes, quadruples, and positive XV clues.
  ...[...PURPLE_HOMES, ORANGE_HOME].map(c => new Given(c, 2, 4, 6, 8)),
  ...QUADS.map(([tl, ...digits]) => new Quad(tl, ...digits)),
  ...X_PAIRS.map(([a, b]) => new X(a, b)),
  ...V_PAIRS.map(([a, b]) => new V(a, b)),

  // Expanded path connectivity and directed path structure.
  expVar,
  expLayer.makeReplicate(new Given(expNode(1, 1), OFF, ON)),
  cornersOff,
  ...degreeConstraints,
  new ConnectedValues('VE', ON),

  dirLayer.toVar('path direction'),
  ...dirDomains,
  ...edgeOrientConstraints,

  // Cosmic Express alien delivery state along the directed path.
  purpleLayer.toVar('purple state'),
  orangeLayer.toVar('orange state'),
  orangeLayer.makeReplicate(new Given(orangeLayer.at('R1C1'), 0, 1, 2, 3)),
  ...activeTies,
  ...capacityConstraints,
  new Given(purpleLayer.at(START), START_PURPLE),
  new Given(orangeLayer.at(START), ORANGE_WAIT),
  new Given(purpleLayer.at(END), GOAL_PURPLE),
  new Given(orangeLayer.at(END), ORANGE_DONE),
  ...stateTransitions,

  // Masked path digits, alien product, and per-box sums.
  maskLayer.toVar('path mask'),
  maskLayer.makeReplicate(new Given(maskLayer.at('R1C1'), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  ...maskConstraints,
  targetVar,
  new Given('VT1', 0, 1, 2, 3, 4),
  new Given('VT2', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
  alienProduct,
  ...boxSumConstraints,

  // Conditional negative XV constraint.
  ...negativeXvConstraints,
];
