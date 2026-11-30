// Title: Mystery Islands
// Author: Jonesy
// Video: https://www.youtube.com/watch?v=jqpkRPjR7zE
// Source: https://sudokupad.app/bnynpr8379

// Rules encoded:
//  - Normal sudoku.
//  - The digits 1-9 are divided into 3 mystery sets of 3 digits each (VM below).
//  - A group is a maximal orthogonally connected set of cells holding digits of
//    one mystery set. A circled cell's digit is the size of its group.
//  - No group contains more than one circled cell. Uncircled groups are free.
//  - Digits across a red diamond are not in a 2:1 ratio (either direction).
// No rule is omitted.

const shape = new Shape('9x9');
const graph = cellGraph(shape);
const cells = graph.cells();

// Circled cells, from the 12 white circle overlays.
const circles = ['R7C8', 'R1C8', 'R1C1', 'R1C2', 'R2C1', 'R2C2', 'R3C2', 'R3C3',
  'R5C1', 'R7C5', 'R8C3', 'R9C3'];

// Red diamonds, each on the shared edge of the two cells listed.
const diamonds = [['R5C8', 'R6C8'], ['R1C1', 'R1C2'], ['R1C1', 'R2C1'],
  ['R1C2', 'R2C2'], ['R2C2', 'R3C2'], ['R4C1', 'R5C1']];

// VM1..VM9: the mystery set (1-3) of digit k. Three digits per set; the set
// labels are named in order of their smallest digit so relabelling adds no
// solutions.
const mysteryVar = new Var('M', 'mystery', 9);
const mystery = mysteryVar.cells();

// VS: the mystery set (1-3) of the digit in each grid cell.
const setOverlay = graph.makeOverlay('VS');
const setAt = c => setOverlay.at(c);

// One NFA per grid cell over [digit, set, M1..M9]: the set equals the M entry
// indexed by the digit. State: d = digit read, s = set read, i = M entries read.
const linkSpec = NFA.encodeSpec({
  startState: { d: 0, s: 0, i: 0 },
  transition: ({ d, s, i }, value) => {
    if (d === 0) return { d: value, s: 0, i: 0 };
    if (s === 0) return { d, s: value, i: 0 };
    const next = i + 1;
    if (next === d && value !== s) return undefined;
    return { d, s, i: next };
  },
  accept: ({ i }) => i === 9,
  maxDepth: 11, // digit, set, then the 9 M entries
}, shape);
const setLinks = cells.map(c => new NFA(linkSpec, 'setOf', c, setAt(c), ...mystery));

// Group layers VA..VD. Each layer serves three circled cells (its anchors):
// a layer cell holds the anchor's index 1-3 (1-based position among the
// layer's anchors) when the cell is in that anchor's group, else OUT.
const OUT = 4;
const ANCHORS_PER_LAYER = 3;
const layerPrefixes = ['VA', 'VB', 'VC', 'VD'];

// Across a grid edge with layer codes a, b and the cells' sets sa, sb:
//  - both in the same group: same set;
//  - otherwise, unless both are OUT, the sets differ (an edge between two cells
//    of one set never separates a group from outside it, nor two groups).
const edgeSpec = NFA.encodeSpec({
  startState: { vals: [] },
  // Reads [a, b, sa, sb]; codes above OUT and sets above 3 are rejected, which
  // also restricts every layer cell to 1-3 or OUT, and keeps the state count small.
  transition: ({ vals }, value) =>
    value > (vals.length < 2 ? OUT : 3) ? undefined : { vals: [...vals, value] },
  accept: ({ vals: [a, b, sa, sb] }) => {
    if (a === OUT && b === OUT) return true;
    if (a === b) return sa === sb;
    return sa !== sb;
  },
  maxDepth: 4,
}, shape);

// Number of cells in the group equals the anchor's digit. State: d = digit,
// n = count clamped at d + 1.
const sizeSpec = index => NFA.encodeSpec({
  startState: { d: 0, n: 0 },
  transition: ({ d, n }, value) => {
    if (d === 0) return { d: value, n: 0 };
    return { d, n: Math.min(n + (value === index ? 1 : 0), d + 1) };
  },
  accept: ({ d, n }) => d > 0 && n === d,
}, shape);

const adjacentPairs = cells.flatMap(c => [graph.step(c, 0, 1), graph.step(c, 1, 0)]
  .filter(n => n !== null)
  .map(n => [c, n]));

const layers = layerPrefixes.map((prefix, k) => {
  const layer = graph.makeOverlay(prefix);
  const anchors = circles.slice(k * ANCHORS_PER_LAYER, (k + 1) * ANCHORS_PER_LAYER);
  return [
    layer.toVar('group' + (k + 1)),
    // An anchor is in its own group; other circles are never in it, so every
    // circle outside this layer's anchors is OUT here.
    ...circles.map(circle => {
      const i = anchors.indexOf(circle);
      return new Given(layer.at(circle), i >= 0 ? i + 1 : OUT);
    }),
    ...adjacentPairs.map(([a, b]) => new NFA(edgeSpec, 'edge',
      layer.at(a), layer.at(b), setAt(a), setAt(b))),
    ...anchors.flatMap((anchor, i) => [
      new ConnectedValues(prefix, i + 1),
      new NFA(sizeSpec(i + 1), 'size', anchor, ...layer.at(cells)),
    ]),
  ];
});

const notDouble = Pair.fnToKey((a, b) => a !== 2 * b && b !== 2 * a, shape);

return [
  shape,
  mysteryVar,
  setOverlay.toVar('set'),
  new ContainExact('1_1_1_2_2_2_3_3_3', ...mystery),
  new Regex('1+2.*', ...mystery),
  ...setLinks,
  ...layers.flat(),
  ...diamonds.map(([a, b]) => new Pair(notDouble, 'diamond', a, b)),
];
