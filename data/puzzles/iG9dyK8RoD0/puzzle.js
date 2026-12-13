// Title: Monopoly Sudoku
// Author: Trevor Nicholas
// Video: https://www.youtube.com/watch?v=iG9dyK8RoD0
// Source: https://sudokupad.app/MONOPOLYSUDOKU

// Rules encoded (all stated rules, no omissions):
// - Normal 9x9 Sudoku (digits 1-9 in every row, column, and 3x3 box).
// - Killer cages: digits in each cage are distinct and sum to its corner total.
// - Arrow (Pass Go, Collect $200): digits on R9C9-R8C8-R7C7-R6C6 multiply to 200.
// - Properties: each colored property set (including gray Utilities) holds
//   consecutive digits in any order, and every set holds a different group of digits.
// - Chance (?): digits in the three ? cells (R3C1, R7C9, R9C6) give the row,
//   column, and digit (in some permutation) of a cell in the grid.
// - Railroads (RR): the four RR cells (R1C5, R5C9, R9C5, R5C1) connect in two
//   pairs via 1-cell-wide tracks whose digits form palindromes starting and
//   ending at the RR cells; tracks cannot touch themselves or each other
//   orthogonally and cannot pass through properties, cages, or Chance cells.

// Widened 14-value alphabet supports track-depth codes 1..13 plus OFF (14) on
// the depth Var overlay; main grid cells are restricted back to 1..9 below.
// Bound proof: 39 cells are forbidden (24 properties, 12 cage cells, 3 Chance)
// and R9C9 has only forbidden orthogonal neighbors, leaving 41 reachable cells.
// Six pairwise-disjoint 2x2 blocks inside those 41 cells (R2-3C4-5, R4-5C2-3,
// R4-5C4-5, R4-5C6-7, R6-7C4-5, R6-7C6-7) can each hold at most 3 track cells
// without creating a cycle or track contact, leaving at most 35 track cells
// across both tracks. Every pair of RR cells has Manhattan distance 8 (at least
// 9 cells per track), so each track has length L <= 26, hence distance from the
// nearer RR endpoint satisfies 1 + min(i, L - 1 - i) <= 13.
const shape = new Shape('9x9', 14);
const graph = cellGraph(shape);
const gridCells = graph.cells();

// Drawn given (single given digit in the grid).
const givens = [
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  new Given('R3C3', 9),
];

// Drawn killer cages (three 2x2 cages labeled |20, |30, |10 in the interior).
const cageDefs = [
  [20, ['R2C2', 'R2C3', 'R3C2', 'R3C3']],
  [30, ['R2C7', 'R2C8', 'R3C7', 'R3C8']],
  [10, ['R7C2', 'R7C3', 'R8C2', 'R8C3']],
];
const cages = cageDefs.map(([total, cells]) => new Cage(total, ...cells));

// Drawn Go arrow (starts at R9C9 with a white circle hiding the arrow bulb,
// points diagonally through R8C8, R7C7 to R6C6; labeled "200" outside R9C9).
const arrowCells = ['R9C9', 'R8C8', 'R7C7', 'R6C6'];
// NFA state is the running product, keeping only divisors of 200.
const product200Spec = NFA.encodeSpec({
  startState: 1,
  transition: (prod, v) => (v <= 9 && 200 % (prod * v) === 0 ? prod * v : undefined),
  accept: prod => prod === 200,
}, shape);
const arrow = [new NFA(product200Spec, 'prod200', ...arrowCells)];

// Drawn property sets (24 outer-ring cells with colored inward border bars:
// 6 three-cell sets and 3 two-cell sets including gray Utilities).
const propertySets3 = [
  ['R9C2', 'R9C3', 'R9C4'], // light blue
  ['R6C1', 'R7C1', 'R9C1'], // pink
  ['R1C1', 'R2C1', 'R4C1'], // orange
  ['R1C2', 'R1C3', 'R1C4'], // red
  ['R1C6', 'R1C7', 'R1C9'], // yellow
  ['R2C9', 'R3C9', 'R4C9'], // green
];
const propertySets2 = [
  ['R9C7', 'R9C8'], // brown
  ['R6C9', 'R8C9'], // dark blue
  ['R8C1', 'R1C8'], // gray utilities
];

// A k-cell Renban {m, ..., m+k-1} is uniquely identified by its minimum m,
// pinned by the linear identity sum(cells) - k*m = k*(k-1)/2.
const prop3Min = new Var('VP', 'prop3Min', propertySets3.length);
const prop2Min = new Var('VQ', 'prop2Min', propertySets2.length);
const prop3Vars = prop3Min.cells();
const prop2Vars = prop2Min.cells();
const properties = [
  prop3Min,
  prop2Min,
  ...propertySets3.map(cells => new Renban(...cells)),
  ...propertySets2.map(cells => new Renban(...cells)),
  ...propertySets3.flatMap((cells, i) => [
    new Given(prop3Vars[i], 1, 2, 3, 4, 5, 6, 7),
    new Sum(3, ...cells, [prop3Vars[i], -3]),
  ]),
  ...propertySets2.flatMap((cells, i) => [
    new Given(prop2Vars[i], 1, 2, 3, 4, 5, 6, 7, 8),
    new Sum(1, ...cells, [prop2Vars[i], -2]),
  ]),
  new AllDifferent(...prop3Vars),
  new AllDifferent(...prop2Vars),
];

// Drawn Chance cells (marked with pink "?" on the perimeter).
const chanceCells = ['R3C1', 'R7C9', 'R9C6'];
const chanceSet = new Set(chanceCells);
// For a fixed grid cell (r, c), the multiset of the 3 Chance cells equals
// {r, c, digit(r, c)} iff the Chance cells contain {r, c} as a sub-multiset
// and their sum minus digit(r, c) equals r + c (or when (r, c) is itself a
// Chance cell, the other two Chance cells equal {r, c} exactly).
const chance = [
  new Or(gridCells.map(cell => {
    const { row, col } = parseCellId(cell);
    const pairStr = `${row}_${col}`;
    if (chanceSet.has(cell)) {
      const others = chanceCells.filter(c => c !== cell);
      return new ContainExact(pairStr, ...others);
    }
    return new And([
      new ContainAtLeast(pairStr, ...chanceCells),
      new Sum(row + col, ...chanceCells, [cell, -1]),
    ]);
  })),
];

// Drawn Railroad cells (marked with grey "RR" at the midpoint of each side).
const rrCells = ['R1C5', 'R5C9', 'R9C5', 'R5C1'];
const rrSet = new Set(rrCells);
const forbiddenSet = new Set([
  ...propertySets3.flat(),
  ...propertySets2.flat(),
  ...cageDefs.flatMap(([, cells]) => cells),
  ...chanceCells,
]);
const allowedCells = gridCells.filter(c => !forbiddenSet.has(c));
const interiorAllowed = allowedCells.filter(c => !rrSet.has(c));
const allowedSet = new Set(allowedCells);

// Track membership overlay VT (1 = Track 1, 2 = Track 2, 3 = OFF) and
// distance-from-nearer-RR-endpoint overlay VD (1 at RR endpoints, 2..13 along
// track interiors, 14 = OFF). Symmetry between Track 1 and Track 2 is broken by
// assigning R1C5 to Track 1.
const T1 = 1;
const T2 = 2;
const T_OFF = 3;
const D_MAX = 13;
const D_OFF = 14;
const track = graph.makeOverlay('VT');
const depth = graph.makeOverlay('VD');

const trackDomains = [
  ...gridCells.filter(c => forbiddenSet.has(c)).flatMap(c => [
    new Given(track.at(c), T_OFF),
    new Given(depth.at(c), D_OFF),
  ]),
  new Given(track.at(rrCells[0]), T1),
  new ContainExact(`${T1}_${T2}_${T2}`, ...track.at(rrCells.slice(1))),
  ...rrCells.map(c => new Given(depth.at(c), 1)),
  ...interiorAllowed.flatMap(c => [
    new Given(track.at(c), T1, T2, T_OFF),
    new Given(depth.at(c), 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, D_OFF),
  ]),
];

// Local RR endpoint NFA over [VT(c), VD(c), VT(n1), VD(n1), ...]:
// requires c on T1 or T2 at depth 1, no orthogonal neighbor on the other track,
// and exactly 1 same-track neighbor at depth 1 or 2.
const rrEndpointSpec = NFA.encodeSpec({
  startState: { phase: 'selfT' },
  transition: (state, v) => {
    switch (state.phase) {
      case 'selfT':
        return (v === T1 || v === T2) ? { phase: 'selfD', t: v } : undefined;
      case 'selfD':
        return v === 1 ? { phase: 'nbrT', t: state.t, deg: 0 } : undefined;
      case 'nbrT':
        if (v === T_OFF) return { phase: 'nbrSkipD', t: state.t, deg: state.deg };
        if (v === state.t) return state.deg === 0 ? { phase: 'nbrReadD', t: state.t, deg: 1 } : undefined;
        return undefined;
      case 'nbrSkipD':
        return { phase: 'nbrT', t: state.t, deg: state.deg };
      case 'nbrReadD':
        return (v === 1 || v === 2) ? { phase: 'nbrT', t: state.t, deg: state.deg } : undefined;
    }
  },
  accept: state => state.phase === 'nbrT' && state.deg === 1,
}, shape);

// Local interior track NFA over [VT(c), VD(c), VT(n1), VD(n1), ...]:
// If VT(c) is OFF, forces VD(c) = D_OFF. If VT(c) = t, forbids any neighbor on
// the other track, requires induced degree exactly 2 in track t (preventing
// branching and orthogonal self-touch), and requires the two same-track
// neighbors' depths to be {d-1, d+1}, {d-1, d}, or {d-1, d-1}. Together with
// ConnectedValues on T1 and T2 and depth 1 at RR endpoints, this forces each
// track to be a simple induced path whose depths are uniquely 1 + min(i, L-1-i).
const trackInteriorSpec = NFA.encodeSpec({
  startState: { phase: 'selfT' },
  transition: (state, v) => {
    switch (state.phase) {
      case 'selfT':
        if (v === T_OFF) return { phase: 'offD' };
        if (v === T1 || v === T2) return { phase: 'selfD', t: v };
        return undefined;
      case 'offD':
        return v === D_OFF ? { phase: 'offRest' } : undefined;
      case 'offRest':
        return { phase: 'offRest' };
      case 'selfD':
        if (v < 2 || v > D_MAX) return undefined;
        return { phase: 'nbrT', t: state.t, d: v, low: 0, other: 0 };
      case 'nbrT':
        if (v === T_OFF) return { phase: 'nbrSkipD', t: state.t, d: state.d, low: state.low, other: state.other };
        if (v === state.t) return { phase: 'nbrReadD', t: state.t, d: state.d, low: state.low, other: state.other };
        return undefined;
      case 'nbrSkipD':
        return { phase: 'nbrT', t: state.t, d: state.d, low: state.low, other: state.other };
      case 'nbrReadD':
        if (v === state.d - 1) {
          const low = state.low + 1;
          return low + state.other > 2 ? undefined : { phase: 'nbrT', t: state.t, d: state.d, low, other: state.other };
        }
        if (v === state.d || (v === state.d + 1 && v <= D_MAX)) {
          const other = state.other + 1;
          return (other > 1 || state.low + other > 2) ? undefined : { phase: 'nbrT', t: state.t, d: state.d, low: state.low, other };
        }
        return undefined;
    }
  },
  accept: state => state.phase === 'offRest'
    || (state.phase === 'nbrT' && state.low + state.other === 2 && state.low >= 1),
}, shape);

// Palindrome NFAs: on track t, the cells sharing depth d (0, 1, or 2 cells) are
// symmetric positions from the two RR endpoints and must hold the same digit.
// State `seen` records 0 before the first matching cell, then its digit (1..9).
const palRRSpec = t => NFA.encodeSpec({
  startState: { phase: 't', seen: 0 },
  transition: (state, v) => {
    if (state.phase === 't') return { phase: 'g', seen: state.seen, match: v === t };
    if (v < 1 || v > 9) return undefined;
    if (!state.match) return { phase: 't', seen: state.seen };
    if (state.seen === 0) return { phase: 't', seen: v };
    return v === state.seen ? { phase: 't', seen: state.seen } : undefined;
  },
  accept: state => state.phase === 't',
}, shape);

const palDepthSpec = (t, d) => NFA.encodeSpec({
  startState: { phase: 't', seen: 0 },
  transition: (state, v) => {
    if (state.phase === 't') return { phase: 'd', seen: state.seen, matchT: v === t };
    if (state.phase === 'd') return { phase: 'g', seen: state.seen, match: state.matchT && v === d };
    if (v < 1 || v > 9) return undefined;
    if (!state.match) return { phase: 't', seen: state.seen };
    if (state.seen === 0) return { phase: 't', seen: v };
    return v === state.seen ? { phase: 't', seen: state.seen } : undefined;
  },
  accept: state => state.phase === 't',
}, shape);

const localPairCells = cell => [
  track.at(cell),
  depth.at(cell),
  ...graph.neighbours(cell)
    .filter(n => allowedSet.has(n))
    .flatMap(n => [track.at(n), depth.at(n)]),
];
const palRRCells = rrCells.flatMap(c => [track.at(c), c]);
const palIntCells = interiorAllowed.flatMap(c => [track.at(c), depth.at(c), c]);
const interiorDepths = Array.from({ length: D_MAX - 1 }, (_, i) => i + 2);

const railroads = [
  track.toVar('track'),
  depth.toVar('depth'),
  ...trackDomains,
  new ConnectedValues('VT', T1),
  new ConnectedValues('VT', T2),
  ...rrCells.map(c => new NFA(rrEndpointSpec, 'rrEnd', ...localPairCells(c))),
  ...interiorAllowed.map(c => new NFA(trackInteriorSpec, 'rrTrack', ...localPairCells(c))),
  ...[T1, T2].map(t => new NFA(palRRSpec(t), `pal${t}_1`, ...palRRCells)),
  ...[T1, T2].flatMap(t => interiorDepths.map(
    d => new NFA(palDepthSpec(t, d), `pal${t}_${d}`, ...palIntCells))),
];

return [
  shape,
  ...givens,
  ...cages,
  ...arrow,
  ...properties,
  ...chance,
  ...railroads,
];
