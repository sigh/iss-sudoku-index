// Title: Caves can hide secrets
// Author: cornishjohn
// Video: https://www.youtube.com/watch?v=YNTpvdIpA58
// Source: https://sudokupad.app/f75ku3v4p7

// Rules:
// - Normal 9x9 Sudoku (digits 1-9 in every row, column, and 3x3 box).
// - Arrows: digits on each arrow sum to the digit in its circle.
// - Cave: shade some cells to form a single orthogonally connected area.
//   Every unshaded cell belongs to an orthogonally connected group that
//   touches the outside of the grid and contains digits 1..N once, where N
//   is the group's size. All circles (10 arrow bulbs + 2 standalone) are
//   unshaded.

// Widen values to 0-9 so 0 represents shaded / empty auxiliary states;
// restrict all 81 board cells back to 1-9.
const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);
const gridCells = graph.cells();
const gridRange = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
  gridCells
);

// 10 arrows from the drawn bulb overlays and arrow shafts (bulb first).
const arrowSpecs = [
  ['R1C7', 'R2C7', 'R2C6', 'R2C5'],
  ['R2C3', 'R2C4', 'R3C5', 'R3C6'],
  ['R3C4', 'R4C4', 'R4C3', 'R4C2', 'R5C2'],
  ['R4C5', 'R4C6', 'R3C7'],
  ['R4C8', 'R5C7', 'R6C6'],
  ['R4C9', 'R3C9', 'R2C9', 'R1C9'],
  ['R5C3', 'R6C2', 'R7C1', 'R8C1'],
  ['R6C5', 'R7C5', 'R7C4'],
  ['R7C8', 'R6C7'],
  ['R9C8', 'R9C7', 'R8C6'],
];
const arrows = arrowSpecs.map(cells => new Arrow(...cells));

// 2 standalone white circles from the underlay layer, plus the 10 arrow bulbs.
const unshadedCircleSet = new Set([
  ...arrowSpecs.map(([bulb]) => bulb),
  'R7C9',
  'R9C1',
]);

// 11x11 padded shading overlay VB: 0 = shaded, 1 = unshaded or outside ring.
// Pinning the outer ring to 1 makes ConnectedValues('VB', 1) force every
// unshaded component to reach the grid border.
const padGraph = cellGraph(11, 11);
const shade = padGraph.makeOverlay('VB');
const shadeVar = shade.toVar('shade');
const shadeAt = cell => {
  const { row, col } = parseCellId(cell);
  return shadeVar.cell(row + 1, col + 1);
};
const innerShadeSet = new Set(gridCells.map(shadeAt));
const circleShadeCells = new Set([...unshadedCircleSet].map(shadeAt));
const shadePinnedUnshadedCells = shade.cells().filter(
  vc => !innerShadeSet.has(vc) || circleShadeCells.has(vc)
);
const shadeDomain = shade.makeReplicate(
  new Given(shadeVar.cell(1, 1), 0, 1),
  shade.cells()
);
const shadePinnedUnshaded = shade.makeReplicate(
  new Given(shadeVar.cell(1, 1), 1),
  shadePinnedUnshadedCells
);

// Each unshaded group of size N (1..9) contains a unique 1, and each Sudoku
// row holds one 1, so the row (1..9) of a group's 1 uniquely labels it.
// VL: 0 = shaded, 1..9 = row of the group's 1.
// VD: 0 = shaded, 1 = the group's 1, 2..9 = 1 + BFS distance from that 1.
// VS1..VS9: size N (0..9) of group k (0 if row k's 1 is shaded).
const label = graph.makeOverlay('VL');
const depth = graph.makeOverlay('VD');
const sizeVar = new Var('S', 'size', 9);

const shadeLabelKey = Pair.fnToKey((b, l) => (b === 0) === (l === 0), shape);
const shadeLabelTies = gridCells.map(
  cell => new Pair(shadeLabelKey, 'shade-label', shadeAt(cell), label.at(cell))
);

// Adjacent unshaded cells share one label (groups are maximal components).
const sameGroupKey = Pair.fnToKey(
  (a, b) => a === 0 || b === 0 || a === b,
  shape
);
const sameGroupHoriz = label.makeReplicate(
  new Pair(sameGroupKey, 'same-group', label.at('R1C1'), label.at('R1C2')),
  label.cells().filter(c => label.step(c, 0, 1))
);
const sameGroupVert = label.makeReplicate(
  new Pair(sameGroupKey, 'same-group', label.at('R1C1'), label.at('R2C1')),
  label.cells().filter(c => label.step(c, 1, 0))
);

// Adjacent unshaded BFS distances differ by at most 1 (pins VD uniquely).
const bfsEdgeKey = Pair.fnToKey(
  (a, b) => a === 0 || b === 0 || Math.abs(a - b) <= 1,
  shape
);
const bfsHoriz = depth.makeReplicate(
  new Pair(bfsEdgeKey, 'bfs-step', depth.at('R1C1'), depth.at('R1C2')),
  depth.cells().filter(c => depth.step(c, 0, 1))
);
const bfsVert = depth.makeReplicate(
  new Pair(bfsEdgeKey, 'bfs-step', depth.at('R1C1'), depth.at('R2C1')),
  depth.cells().filter(c => depth.step(c, 1, 0))
);

// Per-cell [digit, VL, VD] tie for row r:
// shaded (VL=0) => VD=0; unshaded 1 => VL=r and VD=1; unshaded >1 => VD>=2.
const rowRootSpecs = Array.from({ length: 9 }, (_, i) => {
  const rowNum = i + 1;
  return NFA.encodeSpec({
    startState: { phase: 'G', isOne: false },
    transition: (s, v) => {
      if (s.phase === 'G') return { phase: 'L', isOne: v === 1 };
      if (s.phase === 'L') {
        if (v === 0) return { phase: 'D', req: 'ZERO' };
        if (s.isOne) return v === rowNum ? { phase: 'D', req: 'ONE' } : undefined;
        return { phase: 'D', req: 'GE2' };
      }
      if (s.phase === 'D') {
        if (s.req === 'ZERO') return v === 0 ? { phase: 'DONE' } : undefined;
        if (s.req === 'ONE') return v === 1 ? { phase: 'DONE' } : undefined;
        if (s.req === 'GE2') return v >= 2 ? { phase: 'DONE' } : undefined;
      }
      return undefined;
    },
    accept: s => s.phase === 'DONE',
  }, shape);
});
const cellRootConstraints = gridCells.map(cell => {
  const { row } = parseCellId(cell);
  return new NFA(
    rowRootSpecs[row - 1],
    'root',
    [cell, label.at(cell), depth.at(cell)]
  );
});

// Descent: every cell with VD >= 2 has an orthogonal neighbour with VD - 1,
// proving every label-k cell reaches row k's unique 1 inside the unshaded set.
const descentSpec = NFA.encodeSpec({
  startState: { phase: 'SELF', need: 0 },
  transition: (s, v) => {
    if (s.phase === 'SELF') {
      return v <= 1 ? { phase: 'OK', need: 0 } : { phase: 'FIND', need: v - 1 };
    }
    if (s.phase === 'OK') return s;
    return v === s.need ? { phase: 'OK', need: 0 } : s;
  },
  accept: s => s.phase === 'OK',
}, shape);
const descentConstraints = gridCells.map(cell => new NFA(
  descentSpec,
  'descent',
  [depth.at(cell), ...depth.at(graph.neighbours(cell))]
));

// For each group k (1..9) and digit d (1..9), scan [VS_k, VL(c1), c1, ...]
// and require (VL === k && digit === d) to occur once if d <= VS_k, else 0.
const interleavedLabelGrid = gridCells.flatMap(cell => [label.at(cell), cell]);
const groupDigitConstraints = Array.from({ length: 9 }, (_, ki) => ki + 1).flatMap(k =>
  Array.from({ length: 9 }, (_, di) => di + 1).map(d => {
    const spec = NFA.encodeSpec({
      startState: { phase: 'SIZE', need: 0 },
      transition: (s, v) => {
        if (s.phase === 'SIZE') {
          return { phase: 'L', need: d <= v ? 1 : 0 };
        }
        if (s.phase === 'L') {
          return { phase: v === k ? 'G_HIT' : 'G_SKIP', need: s.need };
        }
        if (s.phase === 'G_SKIP') {
          return { phase: 'L', need: s.need };
        }
        if (s.phase === 'G_HIT') {
          if (v !== d) return { phase: 'L', need: s.need };
          return s.need === 1 ? { phase: 'L', need: 0 } : undefined;
        }
        return undefined;
      },
      accept: s => s.phase === 'L' && s.need === 0,
    }, shape);
    return new NFA(spec, `g${k}d${d}`, [sizeVar.cell(k), ...interleavedLabelGrid]);
  })
);

return [
  shape,
  gridRange,
  shadeVar,
  label.toVar('label'),
  depth.toVar('depth'),
  sizeVar,
  ...arrows,
  shadeDomain,
  shadePinnedUnshaded,
  new ConnectedValues('VB', 0),
  new ConnectedValues('VB', 1),
  ...shadeLabelTies,
  sameGroupHoriz,
  sameGroupVert,
  bfsHoriz,
  bfsVert,
  ...cellRootConstraints,
  ...descentConstraints,
  ...groupDigitConstraints,
];
