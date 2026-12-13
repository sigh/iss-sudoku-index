// Title: Zip
// Author: Bartok_the_Magnificent
// Video: https://www.youtube.com/watch?v=cZjpWVk2dhU
// Source: https://sudokupad.app/a15tt4jnj4

// Rules encoded:
// - Normal 6x6 sudoku (1-6 in every row, column, and 2x3 box).
// - A single orthogonal Hamiltonian path (Parity Line) visits all 36 cells once
//   without crossing itself or the thick black wall segments, starting at the 1
//   bubble (R6C1) and ending at the 6 bubble (R1C3).
// - Digits alternate even and odd along the Parity Line.
// - The six bubbles hold 1-6 (with 1 at R6C1 and 6 at R1C3) and are visited in
//   numerical order along the line.
// - Every bubble digit is immediately preceded or followed on the line by a
//   digit with the same remainder modulo 3: {1,4}, {2,5}, or {3,6}.

const shape = new Shape('6x6');
const graph = cellGraph(shape);

// Per-cell 1-based visit position along the 36-cell path, encoded in base 6 as
// pos = (posHi - 1) * 6 + posLo in 1..36 so both overlays fit the 1..6 alphabet.
const posHi = graph.makeOverlay('VH');
const posLo = graph.makeOverlay('VL');

// Givens from the grid.
const givens = [
  new Given('R1C3', 6),
  new Given('R6C1', 1),
];

// Six white black-bordered circle underlays (bubbles).
const START = 'R6C1';
const END = 'R1C3';
const INNER_BUBBLES = ['R4C2', 'R3C4', 'R6C4', 'R1C4'];
const BUBBLES = [START, END, ...INNER_BUBBLES];

// Blocked orthogonal borders from the two thick black border strokes.
const WALLS = [
  ['R3C2', 'R4C2'],
  ['R3C3', 'R4C3'],
  ['R5C2', 'R5C3'],
];
const wallKeys = new Set(WALLS.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
const unwalledNeighbours = (cell) =>
  graph.neighbours(cell).filter((n) => !wallKeys.has(`${cell}|${n}`));

// Pin the line endpoints: pos(START) = 1 = (1, 1) and pos(END) = 36 = (6, 6).
const endpointPositions = [
  new Given(posHi.at(START), 1),
  new Given(posLo.at(START), 1),
  new Given(posHi.at(END), 6),
  new Given(posLo.at(END), 6),
];

// Local predecessor/successor NFA over [posHi(c), posLo(c), posHi(n1), posLo(n1), ...].
// States track phase ('hi' -> 'lo' -> 'nh'/'nl' scanning neighbors -> 'matched')
// and the required target (tHi, tLo) = pos(c) + delta in 1..36.
// Requiring every cell except START to have an unwalled neighbor at pos - 1 forces
// a backward chain of 36 distinct positions from END (36) to START (1), which by
// pigeonhole over the 36 cells makes pos a bijection onto 1..36 (a Hamiltonian path).
const stepNeighborSpec = (delta) => NFA.encodeSpec({
  startState: { phase: 'hi' },
  transition: (state, value) => {
    if (state.phase === 'matched') return state;
    if (state.phase === 'hi') return { phase: 'lo', hi: value };
    if (state.phase === 'lo') {
      const target = (state.hi - 1) * 6 + value + delta;
      if (target < 1 || target > 36) return undefined;
      return {
        phase: 'nh',
        tHi: Math.floor((target - 1) / 6) + 1,
        tLo: ((target - 1) % 6) + 1,
      };
    }
    if (state.phase === 'nh') {
      return {
        phase: 'nl',
        tHi: state.tHi,
        tLo: state.tLo,
        hiMatch: value === state.tHi,
      };
    }
    if (state.phase === 'nl') {
      if (state.hiMatch && value === state.tLo) return { phase: 'matched' };
      return { phase: 'nh', tHi: state.tHi, tLo: state.tLo };
    }
    return undefined;
  },
  accept: (state) => state.phase === 'matched',
}, shape);

const predSpec = stepNeighborSpec(-1);
const succSpec = stepNeighborSpec(1);

const pathSteps = graph.cells().flatMap((cell) => {
  const nbrPosCells = unwalledNeighbours(cell).flatMap((n) => [posHi.at(n), posLo.at(n)]);
  const cellPos = [posHi.at(cell), posLo.at(cell)];
  const list = [];
  if (cell !== START) list.push(new NFA(predSpec, 'pred', ...cellPos, ...nbrPosCells));
  if (cell !== END) list.push(new NFA(succSpec, 'succ', ...cellPos, ...nbrPosCells));
  return list;
});

// Parity Line: START has odd digit 1 at odd position 1, and pos % 2 === posLo % 2
// because the base 6 is even, so alternating parity is digit % 2 === posLo % 2.
const sameParityKey = Pair.fnToKey((a, b) => a % 2 === b % 2, shape);
const parityRules = graph.cells().map((c) => new Pair(sameParityKey, 'parity', c, posLo.at(c)));

// Bubble order NFA over [a, b, posHi(a), posHi(b), posLo(a), posLo(b)].
// Enforces a !== b and (digit(a) < digit(b)) === (pos(a) < pos(b)).
// Phases: 'da' -> 'db' -> 'ha' -> 'hb' -> ('la' -> 'lb' on tie) -> 'ok'.
const bubbleOrderSpec = NFA.encodeSpec({
  startState: { phase: 'da' },
  transition: (state, value) => {
    if (state.phase === 'ok') return state;
    if (state.phase === 'da') return { phase: 'db', da: value };
    if (state.phase === 'db') {
      if (value === state.da) return undefined;
      return { phase: 'ha', wantLess: state.da < value };
    }
    if (state.phase === 'ha') return { phase: 'hb', wantLess: state.wantLess, ha: value };
    if (state.phase === 'hb') {
      if (state.ha < value) return state.wantLess ? { phase: 'ok' } : undefined;
      if (state.ha > value) return state.wantLess ? undefined : { phase: 'ok' };
      return { phase: 'la', wantLess: state.wantLess };
    }
    if (state.phase === 'la') return { phase: 'lb', wantLess: state.wantLess, la: value };
    if (state.phase === 'lb') {
      if (state.la === value) return undefined;
      return (state.la < value) === state.wantLess ? { phase: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'ok',
}, shape);

// START is pinned to (digit 1, pos 1) and END to (digit 6, pos 36), so ordering
// the four inner bubbles (plus AllDifferent over all six) orders 1..6.
const bubbleOrder = [
  new AllDifferent(...BUBBLES),
  ...INNER_BUBBLES.flatMap((a, i) =>
    INNER_BUBBLES.slice(i + 1).map((b) =>
      new NFA(bubbleOrderSpec, 'bubbleOrder', a, b, posHi.at(a), posHi.at(b), posLo.at(a), posLo.at(b))
    )
  ),
];

// Adjacent-position NFA over [posHi(a), posLo(a), posHi(b), posLo(b)].
// Accepts iff |pos(a) - pos(b)| === 1.
const adjPosSpec = NFA.encodeSpec({
  startState: { phase: 'ha' },
  transition: (state, value) => {
    if (state.phase === 'ha') return { phase: 'la', ha: value };
    if (state.phase === 'la') {
      return { phase: 'hb', pos: (state.ha - 1) * 6 + value };
    }
    if (state.phase === 'hb') {
      const prev = state.pos - 1;
      const next = state.pos + 1;
      const prevHi = prev >= 1 ? Math.floor((prev - 1) / 6) + 1 : 0;
      const nextHi = next <= 36 ? Math.floor((next - 1) / 6) + 1 : 0;
      if (value !== prevHi && value !== nextHi) return undefined;
      return { phase: 'lb', pos: state.pos, hb: value };
    }
    if (state.phase === 'lb') {
      const posB = (state.hb - 1) * 6 + value;
      return Math.abs(state.pos - posB) === 1 ? { phase: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'ok',
}, shape);

// Same residue mod 3 with opposite parity on 1..6 is {1,4}, {2,5}, {3,6}: |a - b| === 3.
const mod3PartnerKey = Pair.fnToKey((a, b) => Math.abs(a - b) === 3, shape);
const bubbleMod3 = BUBBLES.map((b) =>
  new Or(
    unwalledNeighbours(b).map((n) => new And([
      new Pair(mod3PartnerKey, 'mod3', b, n),
      new NFA(adjPosSpec, 'adjPos', posHi.at(b), posLo.at(b), posHi.at(n), posLo.at(n)),
    ]))
  )
);

return [
  shape,
  posHi.toVar('pos hi'),
  posLo.toVar('pos lo'),
  ...givens,
  ...endpointPositions,
  ...pathSteps,
  ...parityRules,
  ...bubbleOrder,
  ...bubbleMod3,
];
