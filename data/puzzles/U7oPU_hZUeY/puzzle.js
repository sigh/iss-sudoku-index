// Title: Feeding Friendsy
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=U7oPU_hZUeY
// Source: https://sudokupad.app/l50613nsxb

// Rules encoded:
// - Standard 9x9 Sudoku (digits 1-9 in every row, column, and 3x3 box).
// - Nine characters each trace a simple path inside their own 3x3 box from their
//   start cell to their target food cell, visiting each cell at most once,
//   moving orthogonally or diagonally through open 2x2 spaces without crossing
//   thick walls, corner wall-ends/wall-spots, or their own path.
// - Matching paths: every character visits the exact same sequence of digits
//   in the exact same order (length L in 2..9).
// - One-way doors: each purple chevron points to the smaller of the two digits
//   it sits between and may only be crossed in the direction it points.
// - Extra items: two digits separated by a test tube (box 2), metal gear
//   (box 4), black sea urchin (box 5), or cookie (box 7) are in a 2:1 ratio;
//   extra items may or may not be visited.
//
// Model: widen the shape to 0-9 (restricting board cells to 1-9) so 0 marks
// unvisited cells/digits and 1..L marks path step order. Since every box holds
// digits 1..9 once each, a shared path sequence is a global map VF[d] in 0..L
// giving the step index of digit d, and VP[cell] = VF[grid[cell]] gives each
// cell's step index inside its box.

const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);

// Character [start, end] cells per box 1..9, from the drawn character and food marks.
const missions = [
  ['R3C1', 'R2C3'], // Box 1: frog -> fly on waterlily
  ['R1C6', 'R3C6'], // Box 2: mad scientist -> lettuce
  ['R2C7', 'R1C9'], // Box 3: digital snake -> cake
  ['R4C2', 'R5C1'], // Box 4: robot -> battery
  ['R5C5', 'R6C4'], // Box 5: dolphin -> fish
  ['R6C9', 'R4C8'], // Box 6: flamingo -> pancakes
  ['R7C3', 'R7C2'], // Box 7: cat -> milk
  ['R8C4', 'R9C5'], // Box 8: zebra -> broccoli
  ['R9C8', 'R8C7'], // Box 9: hippo -> doughnut
];

// Internal thick walls between orthogonally adjacent box cells, from the thick wall strokes.
const walls = [
  ['R2C2', 'R3C2'], // Box 1
  ['R1C6', 'R2C6'], // Box 2
  ['R2C7', 'R2C8'], // Box 3
  ['R5C2', 'R5C3'], // Box 4
  ['R4C8', 'R5C8'], // Box 6
];

// Standalone round wall-spots on interior 2x2 corners (named by top-left cell),
// from the two purple corner circles flanking Box 9's one-way door.
const standaloneSpots = new Set(['R7C8', 'R8C8']);

// Purple one-way doors [largerFrom, smallerTo], from the three purple chevrons pointing right.
const oneWayDoors = [
  ['R3C1', 'R3C2'], // Box 1
  ['R1C8', 'R1C9'], // Box 3
  ['R8C8', 'R8C9'], // Box 9
];

// Extra items [cellA, cellB] with 2:1 ratio, from the drawn test tube, gear, sea urchin, and cookie.
const extraItems = [
  ['R1C4', 'R2C4'], // Box 2: test tube
  ['R6C2', 'R6C3'], // Box 4: metal gear
  ['R5C6', 'R6C6'], // Box 5: black sea urchin
  ['R7C1', 'R8C1'], // Box 7: cookie
];

// Auxiliary Vars: VL = shared path length (2..9), VF1..VF9 = step index of digit 1..9 (0 if unvisited),
// VP = per-cell step index overlay (0 if unvisited, 1..VL on the box's path).
const lengthVar = new Var('VL', 'length', 1);
const digitPosVar = new Var('VF', 'digitPos', 9);
const vfCells = digitPosVar.cells();
const lenCell = lengthVar.cells()[0];
const pos = graph.makeOverlay('VP');

// Pair predicate: two digits cannot share the same nonzero path step index.
const vfDistinctKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a !== b, shape);

// Pair predicate: two cells with no legal direct move between them cannot hold consecutive steps >= 1.
const nonStepKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || Math.abs(a - b) !== 1, shape);

// Pair predicate on (from, to) for a one-way door from -> to: forbids stepping backwards (to -> from)
// while allowing forward steps (from -> to) and unvisited endpoints.
const noBackStepKey = Pair.fnToKey((from, to) => to === 0 || from !== to + 1, shape);

// NFA on [VL, VF1..VF9]: verifies VL >= 2, every VF[d] <= VL, and exactly VL entries of VF are nonzero.
// States: phase='len' reads VL into target; phase='scan' counts nonzero VF[d] <= target; accepts at count === target.
const vfValidSpec = NFA.encodeSpec({
  startState: { phase: 'len', target: 0, count: 0 },
  transition: (state, v) => {
    if (state.phase === 'len') {
      if (v < 2) return undefined;
      return { phase: 'scan', target: v, count: 0 };
    }
    if (v > state.target) return undefined;
    const nextCount = state.count + (v > 0 ? 1 : 0);
    if (nextCount > state.target) return undefined;
    return { phase: 'scan', target: state.target, count: nextCount };
  },
  accept: (state) => state.phase === 'scan' && state.count === state.target,
}, shape);

// NFA on [gridCell, VP[cell], VF1..VF9]: enforces VP[cell] === VF[gridCell].
// States: phase='digit' reads grid digit (1..9); phase='step' reads VP[cell];
// phase='scan' advances idx=1..digit until idx === digit and checks VF[digit] === step; phase='done' absorbs tail.
const posLookupSpec = NFA.encodeSpec({
  startState: { phase: 'digit', digit: 0, step: 0, idx: 0 },
  transition: (state, v) => {
    if (state.phase === 'digit') {
      if (v < 1) return undefined;
      return { phase: 'step', digit: v, step: 0, idx: 0 };
    }
    if (state.phase === 'step') {
      return { phase: 'scan', digit: state.digit, step: v, idx: 1 };
    }
    if (state.phase === 'scan') {
      if (state.idx === state.digit) {
        return v === state.step
          ? { phase: 'done', digit: 0, step: 0, idx: 0 }
          : undefined;
      }
      return { phase: 'scan', digit: state.digit, step: state.step, idx: state.idx + 1 };
    }
    return state;
  },
  accept: (state) => state.phase === 'done',
}, shape);

// NFA on [VP[tl], VP[br], VP[tr], VP[bl]] for an open 2x2 corner: forbids using both crossing diagonals.
// States: phase='a' reads VP[tl]; phase='d' checks whether (tl,br) is a consecutive path step;
// if not, jumps to phase='ok'; otherwise phase='b','c' reject if (tr,bl) is also a consecutive path step.
const noCrossSpec = NFA.encodeSpec({
  startState: { phase: 'a', val: 0 },
  transition: (state, v) => {
    if (state.phase === 'a') return { phase: 'd', val: v };
    if (state.phase === 'd') {
      const adStep = state.val >= 1 && v >= 1 && Math.abs(state.val - v) === 1;
      return adStep ? { phase: 'b', val: 0 } : { phase: 'ok', val: 0 };
    }
    if (state.phase === 'b') return { phase: 'c', val: v };
    if (state.phase === 'c') {
      const bcStep = state.val >= 1 && v >= 1 && Math.abs(state.val - v) === 1;
      return bcStep ? undefined : { phase: 'ok', val: 0 };
    }
    return state;
  },
  accept: (state) => state.phase === 'ok',
}, shape);

const edgeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const wallSet = new Set(walls.map(([a, b]) => edgeKey(a, b)));
const doorMap = new Map(oneWayDoors.map(([from, to]) => [edgeKey(from, to), [from, to]]));

// Derive interior 2x2 corners inside each box and classify them as wall/spot-blocked vs open.
const boxCorners = graph.boxes().flatMap((cells) => {
  const { row: r0, col: c0 } = parseCellId(cells[0]);
  return [0, 1].flatMap((dr) => [0, 1].map((dc) => {
    const tl = makeCellId(r0 + dr, c0 + dc);
    const tr = makeCellId(r0 + dr, c0 + dc + 1);
    const bl = makeCellId(r0 + dr + 1, c0 + dc);
    const br = makeCellId(r0 + dr + 1, c0 + dc + 1);
    const blocked = standaloneSpots.has(tl) ||
      [edgeKey(tl, tr), edgeKey(bl, br), edgeKey(tl, bl), edgeKey(tr, br)]
        .some((e) => wallSet.has(e));
    return { tl, tr, bl, br, blocked };
  }));
});
const blockedCorners = new Set(boxCorners.filter((c) => c.blocked).map((c) => c.tl));

// Distinct nonzero steps across VF1..VF9.
const vfDistinct = vfCells.flatMap((a, i) =>
  vfCells.slice(i + 1).map((b) => new Pair(vfDistinctKey, 'vfDistinct', a, b)));

// Link every grid cell's step index VP[cell] to VF[grid[cell]].
const posLookups = graph.cells().map(
  (cell) => new NFA(posLookupSpec, 'posLookup', cell, pos.at(cell), ...vfCells));

// Fix start step = 1 and end step = VL in every box.
const missionEndpoints = missions.flatMap(([start, end]) => [
  new Given(pos.at(start), 1),
  new SameValues(2, pos.at(end), lenCell),
]);

// Enforce legal orthogonal/diagonal moves and one-way doors within each 3x3 box.
const movementConstraints = graph.boxes().flatMap((cells) =>
  cells.flatMap((u, i) => cells.slice(i + 1).flatMap((v) => {
    const pu = parseCellId(u);
    const pv = parseCellId(v);
    const dr = Math.abs(pu.row - pv.row);
    const dc = Math.abs(pu.col - pv.col);
    if (dr + dc === 1) {
      const ek = edgeKey(u, v);
      if (wallSet.has(ek)) return [new Pair(nonStepKey, 'nonStep', pos.at(u), pos.at(v))];
      const door = doorMap.get(ek);
      if (door) return [new Pair(noBackStepKey, 'oneWay', pos.at(door[0]), pos.at(door[1]))];
      return [];
    }
    if (dr === 1 && dc === 1) {
      const corner = makeCellId(Math.min(pu.row, pv.row), Math.min(pu.col, pv.col));
      return blockedCorners.has(corner)
        ? [new Pair(nonStepKey, 'nonStep', pos.at(u), pos.at(v))]
        : [];
    }
    return [new Pair(nonStepKey, 'nonStep', pos.at(u), pos.at(v))];
  })));

// Forbid self-crossing diagonal steps on every open interior 2x2 corner.
const noCrossConstraints = boxCorners
  .filter((c) => !c.blocked)
  .map((c) => new NFA(noCrossSpec, 'noCross', pos.at(c.tl), pos.at(c.br), pos.at(c.tr), pos.at(c.bl)));

// Digit constraints from one-way doors (purple arrows) and extra items (2:1 ratio).
const doorInequalities = oneWayDoors.map(([from, to]) => new GreaterThan(from, to));
const extraItemDots = extraItems.map(([a, b]) => new BlackDot(a, b));

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  lengthVar,
  digitPosVar,
  pos.toVar('pos'),
  new Given(lenCell, 2, 3, 4, 5, 6, 7, 8, 9),
  new NFA(vfValidSpec, 'vfValid', lenCell, ...vfCells),
  ...vfDistinct,
  ...posLookups,
  ...missionEndpoints,
  ...movementConstraints,
  ...noCrossConstraints,
  ...doorInequalities,
  ...extraItemDots,
];
