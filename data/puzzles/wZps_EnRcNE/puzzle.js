// Title: Rockingham
// Author: damo_89
// Video: https://www.youtube.com/watch?v=wZps_EnRcNE
// Source: https://sudokupad.app/9o9qq364b1

// Rules encoded (complete, no omissions):
// - Normal 9x9 sudoku (digits 1-9 in every row, column, and 3x3 box).
// - Mid Loop: a single 1-cell-wide orthogonal loop that does not branch or
//   revisit cells; it passes through all 14 grey edge dots, and each dot sits
//   at the midpoint of its straight loop segment (equal distance to the next
//   turn in both directions).
// - Ambiguous Kropki: digits separated by a grey dot are consecutive or in a
//   1:2 ratio; adjacent digits along the loop not separated by a dot must not
//   be consecutive or in a 1:2 ratio.

const OFF = 1;
const ON = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Expanded 17x17 ON/OFF layer (VL) representing the loop:
// odd-odd nodes are grid cells, odd-even and even-odd nodes are orthogonal
// grid edges, and even-even nodes are corners (pinned OFF). Connectedness on
// VL equals used-edge-graph connectedness, allowing the loop to run adjacent
// to itself without admitting disjoint sub-loops.
const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNode = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return node(pa.row + pb.row - 1, pa.col + pb.col - 1);
};

// Givens transcribed from the 9 drawn given digits.
const givens = [
  ['R1C5', 2], ['R2C2', 1], ['R2C8', 9],
  ['R3C8', 3], ['R4C3', 4], ['R4C6', 7],
  ['R5C9', 5], ['R7C2', 8], ['R7C8', 6],
].map(([cell, value]) => new Given(cell, value));

// Grey dots transcribed from the 14 drawn edge-circle overlays.
const dots = [
  // Horizontal edges (9)
  ['R1C8', 'R1C9'], ['R2C3', 'R2C4'], ['R3C1', 'R3C2'],
  ['R4C4', 'R4C5'], ['R4C7', 'R4C8'], ['R5C7', 'R5C8'],
  ['R7C3', 'R7C4'], ['R9C3', 'R9C4'], ['R9C7', 'R9C8'],
  // Vertical edges (5)
  ['R1C1', 'R2C1'], ['R3C2', 'R4C2'], ['R3C9', 'R4C9'],
  ['R6C1', 'R7C1'], ['R7C7', 'R8C7'],
];

// Even-even nodes on the 17x17 layer are grid corners, never part of the loop.
const cornerCells = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (_, c) => node(2 * (r + 1), 2 * (c + 1)))
).flat();
const corners = layer.makeReplicate(new Given(node(1, 1), OFF), cornerCells);

// Degree rule on VL: each cell node uses 2 incident edges if ON, or 0 if OFF.
// States:
// - phase 'vertex': awaiting the cell node value
// - phase 'edges': counting ON incident edge nodes (capped at 2 if ON, 0 if OFF)
const degreeSpec = NFA.encodeSpec({
  startState: { phase: 'vertex', on: false, used: 0 },
  transition: ({ phase, on, used }, value) => {
    if (value !== OFF && value !== ON) return undefined;
    if (phase === 'vertex') {
      return { phase: 'edges', on: value === ON, used: 0 };
    }
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { phase: 'edges', on, used: nextUsed } : undefined;
  },
  accept: ({ phase, on, used }) => phase === 'edges' && used === (on ? 2 : 0),
}, geometry);

const degrees = graph.cells().map(cell => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));
});

// Mid-loop symmetry around a dot edge. Input sequence: [a1, b1, ..., am, bm, stopper],
// where (ai, bi) are symmetric edge nodes outward from the dot along its line
// and stopper is the first edge on the longer side past the shorter side's grid
// boundary (a 9-cell line has 8 edges, so one side is always strictly longer).
// States:
// - 'run': straight segment still extends outward; reading ai (or stopper)
// - 'needOn': ai was ON, so bi must be ON to extend symmetrically
// - 'needOff': ai (or stopper) was OFF; bi must be OFF to turn symmetrically
// - 'done': straight segment already ended symmetrically; later edges are free
const midLoopSpec = NFA.encodeSpec({
  startState: 'run',
  transition: (state, value) => {
    if (value !== OFF && value !== ON) return undefined;
    if (state === 'done') return 'done';
    if (state === 'run') return value === ON ? 'needOn' : 'needOff';
    if (state === 'needOn') return value === ON ? 'run' : undefined;
    if (state === 'needOff') return value === OFF ? 'done' : undefined;
    return undefined;
  },
  accept: (state) => state === 'done' || state === 'needOff',
}, geometry);

const inLayer = (r, c) => r >= 1 && r <= 17 && c >= 1 && c <= 17;

const midLoopConstraints = dots.flatMap(([a, b]) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  const er = pa.row + pb.row - 1;
  const ec = pa.col + pb.col - 1;
  const dr = pb.row - pa.row;
  const dc = pb.col - pa.col;

  const seq = [];
  for (let step = 1; ; step++) {
    const r1 = er - 2 * step * dr;
    const c1 = ec - 2 * step * dc;
    const r2 = er + 2 * step * dr;
    const c2 = ec + 2 * step * dc;
    const in1 = inLayer(r1, c1);
    const in2 = inLayer(r2, c2);
    if (in1 && in2) {
      seq.push(node(r1, c1), node(r2, c2));
    } else if (in1) {
      seq.push(node(r1, c1));
      break;
    } else if (in2) {
      seq.push(node(r2, c2));
      break;
    } else {
      break;
    }
  }

  const symConstraint = seq.length === 1
    ? new Given(seq[0], OFF)
    : new NFA(midLoopSpec, 'mid-loop', ...seq);
  return [new Given(node(er, ec), ON), symConstraint];
});

// Ambiguous Kropki predicate: consecutive or 1:2 ratio.
const isKropki = (a, b) => Math.abs(a - b) === 1 || a === 2 * b || b === 2 * a;
const kropkiKey = Pair.fnToKey(isKropki, geometry);

const dotPairs = dots.map(([a, b]) => new Pair(kropkiKey, 'grey-dot', a, b));

// Negative Kropki along undotted loop edges: [edgeNode, cellA, cellB].
// States:
// - phase 'edge': reading edgeNode; OFF skips digit check, ON activates it
// - phase 'off' / 'off2': edge is OFF; consume cellA and cellB freely
// - phase 'on': edge is ON; store cellA digit in `first`
// - phase 'check': edge is ON; reject if cellB is Kropki with `first`
// - phase 'accept': valid 3-cell assignment
const nonKropkiOnLoopSpec = NFA.encodeSpec({
  startState: { phase: 'edge', first: 0 },
  transition: ({ phase, first }, value) => {
    if (phase === 'edge') {
      if (value === OFF) return { phase: 'off', first: 0 };
      if (value === ON) return { phase: 'on', first: 0 };
      return undefined;
    }
    if (phase === 'off') return { phase: 'off2', first: 0 };
    if (phase === 'off2') return { phase: 'accept', first: 0 };
    if (phase === 'on') return { phase: 'check', first: value };
    if (phase === 'check') {
      return !isKropki(first, value) ? { phase: 'accept', first: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'accept',
}, geometry);

const dotSet = new Set(dots.map(([a, b]) => `${a}-${b}`));
const undottedEdges = graph.cells().flatMap(a => {
  const pa = parseCellId(a);
  return graph.neighbours(a)
    .filter(b => {
      const pb = parseCellId(b);
      return pb.row > pa.row || (pb.row === pa.row && pb.col > pa.col);
    })
    .filter(b => !dotSet.has(`${a}-${b}`))
    .map(b => new NFA(nonKropkiOnLoopSpec, 'no-kropki-edge', edgeNode(a, b), a, b));
});

return [
  new Shape('9x9'),
  ...givens,
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  corners,
  ...degrees,
  new ConnectedValues('VL', ON),
  ...midLoopConstraints,
  ...dotPairs,
  ...undottedEdges,
];
