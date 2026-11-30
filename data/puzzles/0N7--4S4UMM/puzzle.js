// Title: Sweeper Whisper Loop Chaos Construction
// Author: Christounet
// Video: https://www.youtube.com/watch?v=0N7--4S4UMM
// Source: https://sudokupad.app/q44lq4k6j3

// Rules encoded:
// - Chaos construction: nine orthogonally connected regions of 9 cells, no
//   repeated digit in any row, column or region. There are no 3x3 boxes.
// - Whisper loop: one 1-cell-wide loop of orthogonally connected cells that
//   does not touch itself, not even diagonally.
// - The loop visits each region exactly once.
// - Adjacent digits on the loop differ by at least 5.
// - Circled cells are on the loop; a circle's digit is the number of cells in
//   the 3x3 area centred on it (itself included) in the same region as it.
// Givens: R8C8=9, R9C5=5, R9C6=3.

const ON = 1;   // loop-membership values stored in the VL cells
const OFF = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();
const gridCells = graph.cells();

// Paired Var cells: VL = loop membership, CC = chaos region label.
const loop = graph.makeOverlay('VL');
const cc = graph.makeOverlay('CC');

const circles = ['R1C5', 'R2C2', 'R2C3', 'R2C7', 'R2C8', 'R4C7', 'R5C4', 'R6C6'];

// Orthogonal edges, each listed once (right and down steps).
const edges = gridCells.flatMap(cell => [[0, 1], [1, 0]]
  .map(([dR, dC]) => [cell, graph.step(cell, dR, dC)])
  .filter(([, other]) => other));

// --- Loop membership: every cell is on or off; circles are on.
const membership = [
  loop.makeReplicate(new Given(loop.cells()[0], ON, OFF)),
  ...loop.at(circles).map(cell => new Given(cell, ON)),
];

// --- Degree: an on cell has exactly two on orthogonal neighbours. Reads the
// cell, then its neighbours.
const degreeMachine = NFA.encodeSpec({
  startState: { phase: 'start' },
  transition: ({ phase, onNeighbours }, membership) => {
    if (phase === 'start') {
      return membership === ON ? { phase: 'on', onNeighbours: 0 } : { phase: 'off' };
    }
    if (phase === 'off') return { phase: 'off' };
    const count = onNeighbours + (membership === ON ? 1 : 0);
    return count > 2 ? undefined : { phase: 'on', onNeighbours: count };
  },
  accept: ({ phase, onNeighbours }) => phase === 'off' || onNeighbours === 2,
}, geometry.numValues);
const degrees = gridCells.map(cell => new NFA(degreeMachine, 'degree',
  ...loop.at([cell, ...graph.neighbours(cell)])));

// --- No diagonal touch: a 2x2 block whose only on cells are a diagonal pair.
// Reads the four membership cells top-left, top-right, bottom-left,
// bottom-right; `block` is null once the block has passed.
const noDiagonalTouchMachine = NFA.encodeSpec({
  startState: { block: [] },
  transition: ({ block }, membership) => {
    if (block === null) return { block: null };
    const next = [...block, membership === ON];
    if (next.length < 4) return { block: next };
    const [tl, tr, bl, br] = next;
    const diagonalOnly = (tl && br && !tr && !bl) || (tr && bl && !tl && !br);
    return diagonalOnly ? undefined : { block: null };
  },
  accept: ({ block }) => block === null,
}, geometry.numValues);
// Stamped from the top-left 2x2 block onto every block origin.
const blockOrigins = gridCells.filter(cell => graph.block(cell, 2, 2));
const noDiagonalTouches = new Replicate(
  [new NFA(noDiagonalTouchMachine, 'no-touch', ...loop.at(graph.block('R1C1', 2, 2)))],
  Replicate.encodeTargetCells(loop.at(blockOrigins), loop.at('R1C1'), loop),
  loop.at('R1C1'),
);

// --- German whisper: orthogonally adjacent on-loop cells differ by >= 5.
// With no touching, every such pair is consecutive on the loop.
// Reads [membership a, digit a, membership b, digit b]; an off cell skips the
// rest of the pair.
const whisperMachine = NFA.encodeSpec({
  startState: { phase: 'aOn' },
  transition: (state, value) => {
    switch (state.phase) {
      case 'aOn':
        return value === ON ? { phase: 'aDigit' } : { phase: 'skip', left: 3 };
      case 'aDigit':
        return { phase: 'bOn', aDigit: value };
      case 'bOn':
        return value === ON
          ? { phase: 'bDigit', aDigit: state.aDigit }
          : { phase: 'skip', left: 1 };
      case 'bDigit':
        return Math.abs(state.aDigit - value) >= 5 ? { phase: 'done' } : undefined;
      case 'skip':
        return state.left > 1 ? { phase: 'skip', left: state.left - 1 } : { phase: 'done' };
    }
  },
  accept: ({ phase }) => phase === 'done',
}, geometry.numValues);
const whispers = edges.map(([a, b]) => new NFA(whisperMachine, 'whisper',
  loop.at(a), a, loop.at(b), b));

// --- Sweeper circles: digit = count of 3x3 cells in the circle's region.
const sweeps = circles.map(cell => new ChaosCount(cell));

// --- The loop visits each region exactly once.
// Crossing flag per edge (VX, 1 = both cells on the loop with different region
// labels, 2 = otherwise). A closed loop splits into as many region-segments as
// it has crossings; 9 crossings with all 9 regions touched is one segment per
// region. Reads [on a, on b, label a, label b, flag].
const crossingMachine = NFA.encodeSpec({
  startState: { phase: 'onA' },
  transition: (state, value) => {
    switch (state.phase) {
      case 'onA': return { phase: 'onB', aOn: value === ON };
      case 'onB': return { phase: 'labelA', both: state.aOn && value === ON };
      case 'labelA': return { phase: 'labelB', both: state.both, label: value };
      case 'labelB': return { phase: 'flag', cross: state.both && value !== state.label };
      case 'flag': return value === (state.cross ? 1 : 2) ? { phase: 'done' } : undefined;
    }
  },
  accept: ({ phase }) => phase === 'done',
}, geometry.numValues);
const crossingVar = new Var('X', 'crossing', edges.length);
const crossingIds = crossingVar.cells();
// The Var group is not paired with the grid; a 9x16 locator graph has its 144 cells.
const crossingLocator = cellGraph('9x16').makeOverlay('VX');
const crossingDomain = crossingLocator.makeReplicate(new Given(crossingIds[0], 1, 2));
const crossings = edges.map(([a, b], i) => new NFA(crossingMachine, 'crossing',
  loop.at(a), loop.at(b), cc.at(a), cc.at(b), crossingIds[i]));
// 144 flags of 1 or 2; nine 1s.
const crossingTotal = new Sum(2 * edges.length - 9, ...crossingIds);

// Region label k has a cell on the loop. Reads [on, label] for each cell.
const touchMachine = label => NFA.encodeSpec({
  startState: { phase: 'on', found: false },
  transition: ({ phase, found, on }, value) => phase === 'on'
    ? { phase: 'label', found, on: value === ON }
    : { phase: 'on', found: found || (on && value === label) },
  accept: ({ found }) => found,
}, geometry.numValues);
const touches = Array.from({ length: geometry.numValues }, (_, i) => i + 1).map(label =>
  new NFA(touchMachine(label), `touch${label}`,
    ...gridCells.flatMap(cell => [loop.at(cell), cc.at(cell)])));

return [
  new Shape('9x9'),
  new ChaosConstruction(),
  new NoBoxes(),
  new Given('R8C8', 9),
  new Given('R9C5', 5),
  new Given('R9C6', 3),
  loop.toVar('loop'),
  crossingVar,
  ...membership,
  crossingDomain,
  new ConnectedValues('VL', ON),
  ...degrees,
  noDiagonalTouches,
  ...whispers,
  ...sweeps,
  ...crossings,
  crossingTotal,
  ...touches,
];
