// Title: Entropic Detour
// Author: Myxo
// Video: https://www.youtube.com/watch?v=cpnhbUQaY1s
// Source: https://sudokupad.app/cbbvbid2vt

// Normal 9x9 Sudoku. Digits separated by a small white dot are consecutive
// (no negative constraint). Draw a single closed orthogonal loop visiting each
// cell at most once and avoiding all eight big circles (orthogonal self-touch
// without reusing a cell or edge is allowed). Every three consecutive digits
// along the loop contain one low (1-3), one mid (4-6), and one high (7-9)
// digit. Each 3x3 box has a different number of loop turns, and the digit in
// each big circle equals the number of loop turns in its box.

const OFF = 1;
const ON = 2;
const NO_TURN = 1;
const TURN = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Expanded 17x17 loop layer: odd-odd nodes are grid cells, odd-even and
// even-odd nodes are edges between adjacent cells, and even-even nodes are
// fixed OFF corners. ConnectedValues on ON then proves a single loop even
// when strands run side by side.
const loopLayer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loopVar = loopLayer.toVar('loop');
const loopNode = (row, col) => loopVar.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return loopNode(2 * row - 1, 2 * col - 1);
};
const edgeBetween = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return loopNode(pa.row + pb.row - 1, pa.col + pb.col - 1);
};

// Per-cell turn indicator overlay: NO_TURN (1) or TURN (2).
const turnLayer = graph.makeOverlay('VT');
const turnVar = turnLayer.toVar('turn');

// Drawn small white dots on cell borders.
const whiteDotPairs = [
  ['R3C4', 'R3C5'],
  ['R8C1', 'R8C2'],
  ['R9C6', 'R9C7'],
];

// Drawn big white-filled circles (one in every 3x3 box except Box 5).
const bigCircles = [
  'R1C1', 'R2C6', 'R1C8', 'R5C3',
  'R6C7', 'R9C1', 'R7C5', 'R8C8',
];

const whiteDots = whiteDotPairs.map(([a, b]) => new WhiteDot(a, b));

// Corner nodes between four cells and all big circle cells are never on the loop.
const cornerIndices = [2, 4, 6, 8, 10, 12, 14, 16];
const offLoopNodes = [
  ...cornerIndices.flatMap(row =>
    cornerIndices.map(col => loopNode(row, col))
  ),
  ...bigCircles.map(cellNode),
];
const offLoop = loopLayer.makeReplicate(
  new Given(loopNode(1, 1), OFF),
  offLoopNodes,
);

// Multi-segment NFA over [[cellNode, turnFlag], vertEdges, horizEdges]:
// phase tracks the current segment; on/turn record the header flags; v and h
// count ON vertical and horizontal incident edges. An OFF cell uses 0 edges
// and is not a turn; an ON cell uses 2 edges and is a turn iff v=1 and h=1.
const degreeTurnSpec = NFA.encodeSpec({
  startState: { phase: 'node', on: false, turn: false, v: 0, h: 0 },
  transition: ({ phase, on, turn, v, h }, value) => {
    if (value === SEGMENT_BREAK) {
      if (phase === 'afterHeader') return { phase: 'vert', on, turn, v, h };
      if (phase === 'vert') return { phase: 'horiz', on, turn, v, h };
      return undefined;
    }
    if (phase === 'node') {
      if (value !== OFF && value !== ON) return undefined;
      return { phase: 'turn', on: value === ON, turn: false, v: 0, h: 0 };
    }
    if (phase === 'turn') {
      if (value !== NO_TURN && value !== TURN) return undefined;
      if (!on && value === TURN) return undefined;
      return { phase: 'afterHeader', on, turn: value === TURN, v: 0, h: 0 };
    }
    if (phase === 'vert') {
      if (value !== OFF && value !== ON) return undefined;
      const v2 = v + (value === ON ? 1 : 0);
      if (!on && v2 > 0) return undefined;
      if (turn && v2 > 1) return undefined;
      if (v2 > 2) return undefined;
      return { phase: 'vert', on, turn, v: v2, h };
    }
    if (phase === 'horiz') {
      if (value !== OFF && value !== ON) return undefined;
      const h2 = h + (value === ON ? 1 : 0);
      if (!on && h2 > 0) return undefined;
      if (turn && h2 > 1) return undefined;
      if (v + h2 > 2) return undefined;
      return { phase: 'horiz', on, turn, v, h: h2 };
    }
    return undefined;
  },
  accept: ({ phase, on, turn, v, h }) =>
    phase === 'horiz' && (
      !on
        ? (v === 0 && h === 0 && !turn)
        : (turn ? (v === 1 && h === 1) : ((v === 2 && h === 0) || (v === 0 && h === 2)))
    ),
}, geometry, { multiSegment: true });

const degreeTurns = graph.cells().map(cell => {
  const { row, col } = parseCellId(cell);
  const neighbours = graph.neighbours(cell);
  const vertEdges = neighbours
    .filter(nb => parseCellId(nb).col === col)
    .map(nb => edgeBetween(cell, nb));
  const horizEdges = neighbours
    .filter(nb => parseCellId(nb).row === row)
    .map(nb => edgeBetween(cell, nb));
  return new NFA(
    degreeTurnSpec,
    'degree-turn',
    [cellNode(cell), turnLayer.at(cell)],
    vertEdges,
    horizEdges,
  );
});

// Single-segment NFA over [cell, edge_1, nb_1, edge_2, nb_2, ...]:
// Every consecutive triple along the closed loop is centered at some ON cell c
// with its two ON incident edges leading to neighbours n1 and n2. State holds
// phase ('center' | 'edge' | 'nb'), a 3-bit entropy mask (1=low, 2=mid, 4=high),
// used edge count (0..2), and whether the current edge is active.
const entropyBit = (digit) => 1 << Math.floor((digit - 1) / 3);
const entropicSpec = NFA.encodeSpec({
  startState: { phase: 'center', mask: 0, used: 0, active: false },
  transition: ({ phase, mask, used, active }, value) => {
    if (phase === 'center') {
      return { phase: 'edge', mask: entropyBit(value), used: 0, active: false };
    }
    if (phase === 'edge') {
      if (value !== OFF && value !== ON) return undefined;
      if (value === OFF) return { phase: 'nb', mask, used, active: false };
      if (used >= 2) return undefined;
      return { phase: 'nb', mask, used: used + 1, active: true };
    }
    if (!active) return { phase: 'edge', mask, used, active: false };
    const bit = entropyBit(value);
    if (mask & bit) return undefined;
    return { phase: 'edge', mask: mask | bit, used, active: false };
  },
  accept: ({ phase, mask, used }) =>
    phase === 'edge' && (used === 0 || (used === 2 && mask === 7)),
}, geometry);

const entropicTriples = graph.cells().map(cell => {
  const edgeAndNb = graph.neighbours(cell).flatMap(nb => [edgeBetween(cell, nb), nb]);
  return new NFA(entropicSpec, 'entropic-loop', cell, ...edgeAndNb);
});

// NFA over [circleDigit, ...boxTurns] asserting that the turn count (0..9) of
// a box without a big circle differs from a given big circle digit (1..9).
// phase='above' is an accepting sink once the count exceeds the target digit.
const boxTurnDiffSpec = NFA.encodeSpec({
  startState: { phase: 'target', target: 0, count: 0 },
  transition: ({ phase, target, count }, value) => {
    if (phase === 'target') return { phase: 'scan', target: value, count: 0 };
    if (value !== NO_TURN && value !== TURN) return undefined;
    if (phase === 'above') return { phase: 'above', target: 0, count: 0 };
    const next = count + (value === TURN ? 1 : 0);
    if (next > target) return { phase: 'above', target: 0, count: 0 };
    return { phase: 'scan', target, count: next };
  },
  accept: ({ phase, target, count }) =>
    phase === 'above' || (phase === 'scan' && count !== target),
}, geometry);

// In boxes with a big circle, each cell contributes 1 (NO_TURN) or 2 (TURN),
// so sum(boxTurns) = 9 + turns = 9 + circleDigit. In the unclued box (Box 5),
// turns (0..9) must differ from every big circle digit; AllDifferent on the
// eight big circles ensures all nine box turn counts are pairwise distinct.
const boxTurnConstraints = graph.boxes().flatMap(box => {
  const boxTurns = turnLayer.at(box);
  const circle = bigCircles.find(cell => box.includes(cell));
  if (circle) {
    return [new Sum(9, ...boxTurns, [circle, -1])];
  }
  return bigCircles.map(c => new NFA(boxTurnDiffSpec, 'box-turn-diff', c, ...boxTurns));
});

return [
  new Shape('9x9'),
  loopVar,
  turnVar,
  loopLayer.makeReplicate(new Given(loopNode(1, 1), OFF, ON)),
  turnLayer.makeReplicate(new Given(turnLayer.at('R1C1'), NO_TURN, TURN)),
  ...whiteDots,
  offLoop,
  ...degreeTurns,
  new ConnectedValues('VL', ON),
  ...entropicTriples,
  ...boxTurnConstraints,
  new AllDifferent(...bigCircles),
];
