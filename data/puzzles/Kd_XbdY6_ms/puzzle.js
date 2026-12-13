// Title: Ninja Palindromes
// Author: Testarossa
// Video: https://www.youtube.com/watch?v=Kd_XbdY6_ms
// Source: https://app.crackingthecryptic.com/sudoku/F7GPt8n2ff

// Rules encoded:
// - Normal 9x9 sudoku rules.
// - Outside numbers are Sandwich clues (sum of digits between 1 and 9 in that
//   row or column).
// - Connect the 8 grey circles in 4 pairs with orthogonal lines that do not
//   cross or touch themselves, other lines, or circles orthogonally.
// - Every line is a valid palindrome, and no digit appears more than twice on
//   any line.
//
// Palindrome + at-most-twice reduction:
// - On a palindrome of length L, position i and mirrored position L+1-i share
//   one digit. Because no digit appears more than twice on any line, all
//   M = ceil(L/2) mirrored positions must hold distinct digits, so M <= 9
//   (L <= 18) and the 1-indexed rank r = min(i, L+1-i) lies in 1..9.
// - Because no two circles are orthogonally adjacent, every line has L >= 3
//   and M >= 2.
//
// Auxiliary Var layers (all uniquely determined by the grid and the 4 paths):
// - VL (9x9): line label 1..4 (ordered by first appearance across the 8
//   circles in reading order) or 5 (off-line).
// - VR (9x9): rank 1..9 (fixed to 1 at circles; on non-circles, 1 = off-line
//   and 2..9 = on-line rank).
// - VM (1x4): maximum rank M_k = ceil(L_k/2) in 2..9 for each line k = 1..4.
// - VD (4x9): row k holds the digit at rank r in slot r for 1 <= r <= M_k,
//   and the remaining unused digits in strictly increasing order in slots
//   M_k+1..9 (AllDifferent per row).

const shape = new Shape('9x9');
const geometry = cellGeometry(shape);
const graph = cellGraph(shape);

const OFF = 5;
const LINES = [1, 2, 3, 4];

// Drawn grey circle overlays, sorted in reading order.
const CIRCLES = [
  'R2C8', 'R3C5', 'R5C2', 'R5C5',
  'R5C9', 'R6C7', 'R7C6', 'R9C2',
];
const circleSet = new Set(CIRCLES);
const nonCircles = graph.cells().filter(c => !circleSet.has(c));

// Drawn outside sandwich totals (top columns, left rows).
const SANDWICH_COLS = [
  [1, 27], [5, 35], [6, 23], [7, 3], [8, 6],
];
const SANDWICH_ROWS = [
  [6, 4], [7, 21], [8, 16], [9, 9],
];

const vl = graph.makeOverlay('VL');
const vr = graph.makeOverlay('VR');
const vd = cellGraph(4, 9).makeOverlay('VD');
const vm = cellGraph(1, 4).makeOverlay('VM');
const vdRows = vd.rows();
const vmCells = vm.cells();

// Adjacent cells may not belong to two different lines (forbids orthogonal
// line-line and line-circle touching).
const sameLineEdgeKey = Pair.fnToKey(
  (a, b) => a === OFF || b === OFF || a === b, shape);

// On non-circle cells, VL = OFF iff VR = 1.
const offRankKey = Pair.fnToKey(
  (l, r) => (l === OFF) === (r === 1), shape);

// Canonical first-occurrence order on the 8 circles breaks the 4! line-label
// symmetry: label k cannot first appear before label k-1, and all 4 appear.
// State {p: 'S', max} tracks the highest line label seen so far (0..4).
const canonicalOrderSpec = NFA.encodeSpec({
  startState: { p: 'S', max: 0 },
  transition: ({ max }, v) => {
    if (v < 1 || v > 4) return undefined;
    if (v <= max) return { p: 'S', max };
    if (v === max + 1) return { p: 'S', max: v };
    return undefined;
  },
  accept: ({ max }) => max === 4,
}, shape);

// Local degree + rank rule at a non-circle cell c with kCirc orthogonal circle
// neighbours (each contributing a mandatory rank-1 path neighbour when c is
// on-line). Input: [VR(c), ...vr.at(plainNbrs)].
// - If VR(c) = 1 (off-line), state moves to 'OFF' and accepts any neighbours.
// - If VR(c) = r in 2..9 (on-line), the path-neighbour rank multiset
//   (kCirc copies of 1 plus {VR(n) >= 2}) must have size 2 and equal
//   {r-1, r+1} (monotone step), {r-1, r-1} (odd midpoint), or {r-1, r}
//   (even twin midpoint).
// States: {p: 'START'}, {p: 'OFF'}, {p: 'DONE'},
//   {p: 'NEED', r, seen: 'none'|'minus1'|'other'} (for kCirc = 0),
//   {p: 'NEED_ONE'} (for kCirc = 1, r = 2).
const rankLocalSpecs = [0, 1, 2].map(kCirc => NFA.encodeSpec({
  startState: { p: 'START' },
  transition: (state, v) => {
    if (state.p === 'OFF') return state;
    if (state.p === 'START') {
      if (v === 1) return { p: 'OFF' };
      if (kCirc === 0) {
        if (v < 3) return undefined;
        return { p: 'NEED', r: v, seen: 'none' };
      }
      if (v !== 2) return undefined;
      return kCirc === 1 ? { p: 'NEED_ONE' } : { p: 'DONE' };
    }
    if (state.p === 'DONE') {
      return v === 1 ? state : undefined;
    }
    if (state.p === 'NEED_ONE') {
      if (v === 1) return state;
      if (v === 2 || v === 3) return { p: 'DONE' };
      return undefined;
    }
    // state.p === 'NEED' (kCirc === 0, r in 3..9)
    if (v === 1) return state;
    const { r, seen } = state;
    const isMinus1 = v === r - 1;
    const isUpper = v === r || (v === r + 1 && r < 9);
    if (seen === 'none') {
      if (isMinus1) return { p: 'NEED', r, seen: 'minus1' };
      if (isUpper) return { p: 'NEED', r, seen: 'other' };
      return undefined;
    }
    if (seen === 'minus1') {
      return (isMinus1 || isUpper) ? { p: 'DONE' } : undefined;
    }
    // seen === 'other': still requires the r-1 neighbour.
    return isMinus1 ? { p: 'DONE' } : undefined;
  },
  accept: ({ p }) => p === 'OFF' || p === 'DONE',
}, shape));

// Pins VM[k] to max_{c on line k} VR(c).
// Input: [VM[k], VL(c1), VR(c1), ..., VL(c73), VR(c73)] over non-circle cells.
// States: {p: 'START'}, {p: 'L', m, seen}, {p: 'R_MATCH', m, seen},
//   {p: 'R_SKIP', m, seen}.
const maxRankSpecs = LINES.map(k => NFA.encodeSpec({
  startState: { p: 'START' },
  transition: (state, v) => {
    if (state.p === 'START') {
      if (v < 2) return undefined;
      return { p: 'L', m: v, seen: 0 };
    }
    const { p, m, seen } = state;
    if (p === 'L') {
      return { p: v === k ? 'R_MATCH' : 'R_SKIP', m, seen };
    }
    if (p === 'R_SKIP') {
      return { p: 'L', m, seen };
    }
    // p === 'R_MATCH': cell is on line k, so VR must lie in 2..m.
    if (v < 2 || v > m) return undefined;
    return { p: 'L', m, seen: seen || (v === m ? 1 : 0) };
  },
  accept: ({ p, seen }) => p === 'L' && seen === 1,
}, shape));

// Pins unused slots VD[k][M_k+1 .. 9] in strictly increasing order so VD has
// no free auxiliary permutations.
// Input: [VM[k], VD[k][3], ..., VD[k][9]] (ranks 1 and 2 are always used).
// States: {p: 'START'}, {p: 'SKIP', rem}, {p: 'INC', prev}, {p: 'DONE'}.
const unusedSuffixSpec = NFA.encodeSpec({
  startState: { p: 'START' },
  transition: (state, v) => {
    if (state.p === 'DONE') return state;
    if (state.p === 'START') {
      if (v < 2) return undefined;
      if (v >= 8) return { p: 'DONE' };
      if (v === 2) return { p: 'INC', prev: 0 };
      return { p: 'SKIP', rem: v - 2 };
    }
    if (state.p === 'SKIP') {
      if (state.rem > 1) return { p: 'SKIP', rem: state.rem - 1 };
      return { p: 'INC', prev: 0 };
    }
    // state.p === 'INC'
    return v > state.prev ? { p: 'INC', prev: v } : undefined;
  },
  accept: ({ p }) => p === 'DONE' || p === 'INC',
}, shape);

// Circle digit binding for line k: input [VL(c), board(c), VD[k][1]].
// If VL(c) = k then board(c) = VD[k][1].
// States: {p: 'START'}, {p: 'READ_D'}, {p: 'MATCH', d}, {p: 'SKIP'}.
const circleDigitSpecs = LINES.map(k => NFA.encodeSpec({
  startState: { p: 'START' },
  transition: (state, v) => {
    if (state.p === 'SKIP') return state;
    if (state.p === 'START') {
      return v === k ? { p: 'READ_D' } : { p: 'SKIP' };
    }
    if (state.p === 'READ_D') return { p: 'MATCH', d: v };
    // state.p === 'MATCH'
    return v === state.d ? { p: 'SKIP' } : undefined;
  },
  accept: ({ p }) => p === 'SKIP',
}, shape));

// Non-circle digit binding for line k:
// input [VL(c), VR(c), board(c), VD[k][2], ..., VD[k][9]].
// If VL(c) = k then VR(c) in 2..9 and board(c) = VD[k][VR(c)].
// States: {p: 'START'}, {p: 'READ_R'}, {p: 'READ_D', r},
//   {p: 'WAIT', rem, d}, {p: 'SKIP'}.
const cellDigitSpecs = LINES.map(k => NFA.encodeSpec({
  startState: { p: 'START' },
  transition: (state, v) => {
    if (state.p === 'SKIP') return state;
    if (state.p === 'START') {
      return v === k ? { p: 'READ_R' } : { p: 'SKIP' };
    }
    if (state.p === 'READ_R') {
      return v >= 2 ? { p: 'READ_D', r: v } : undefined;
    }
    if (state.p === 'READ_D') {
      return { p: 'WAIT', rem: state.r - 1, d: v };
    }
    // state.p === 'WAIT': count down to VD[k][r] and compare with d.
    if (state.rem > 1) return { p: 'WAIT', rem: state.rem - 1, d: state.d };
    return v === state.d ? { p: 'SKIP' } : undefined;
  },
  accept: ({ p }) => p === 'SKIP',
}, shape));

const sandwichConstraints = [
  ...SANDWICH_COLS.map(([col, total]) =>
    Sandwich.fromCells(total, graph.column(col), geometry)),
  ...SANDWICH_ROWS.map(([row, total]) =>
    Sandwich.fromCells(total, graph.row(row), geometry)),
];

// Domains and VL/VR coupling.
const domainConstraints = [
  vl.makeReplicate(new Given(vl.at('R1C1'), 1, 2, 3, 4, OFF)),
  ...CIRCLES.map(c => new Given(vl.at(c), 1, 2, 3, 4)),
  ...CIRCLES.map(c => new Given(vr.at(c), 1)),
  ...nonCircles.map(c => new Pair(offRankKey, 'off-rank', vl.at(c), vr.at(c))),
  ...vmCells.map(m => new Given(m, 2, 3, 4, 5, 6, 7, 8, 9)),
];

// Circle pairing (2 circles per line) and canonical label order.
const circleVL = vl.at(CIRCLES);
const pairingConstraints = [
  new ContainExact('1_1_2_2_3_3_4_4', ...circleVL),
  new NFA(canonicalOrderSpec, 'line-order', ...circleVL),
];

// No orthogonal touching between different lines.
const horizStarts = graph.cells().filter(c => graph.step(c, 0, 1) !== null);
const vertStarts = graph.cells().filter(c => graph.step(c, 1, 0) !== null);
const noTouchConstraints = [
  vl.makeReplicate(
    new Pair(sameLineEdgeKey, 'no-touch', vl.at('R1C1'), vl.at('R1C2')),
    vl.at(horizStarts)),
  vl.makeReplicate(
    new Pair(sameLineEdgeKey, 'no-touch', vl.at('R1C1'), vl.at('R2C1')),
    vl.at(vertStarts)),
];

// Each line forms a single orthogonally connected component.
const connectivityConstraints = LINES.map(k => new ConnectedValues('VL', k));

// Circle degree = 1 with neighbour rank = 2 (no two circles are adjacent).
const circleDegreeConstraints = CIRCLES.map(c => {
  const nbrs = vr.at(graph.neighbours(c));
  const counts = [...Array(nbrs.length - 1).fill(1), 2].join('_');
  return new ContainExact(counts, ...nbrs);
});

// Non-circle local degree = 2 (when on-line) and palindrome rank propagation.
const nonCircleRankConstraints = nonCircles.map(c => {
  const nbrs = graph.neighbours(c);
  const kCirc = nbrs.filter(n => circleSet.has(n)).length;
  const plainNbrs = vr.at(nbrs.filter(n => !circleSet.has(n)));
  return new NFA(rankLocalSpecs[kCirc], `rank-${kCirc}`, vr.at(c), ...plainNbrs);
});

// Max rank VM[k], distinct line digits VD[k], and canonical unused suffix.
const nonCircleVLVR = nonCircles.flatMap(c => [vl.at(c), vr.at(c)]);
const lineTableConstraints = LINES.flatMap((k, idx) => [
  new NFA(maxRankSpecs[idx], `max-rank-${k}`, vmCells[idx], ...nonCircleVLVR),
  new AllDifferent(...vdRows[idx]),
  new NFA(unusedSuffixSpec, 'unused-asc', vmCells[idx], ...vdRows[idx].slice(2)),
]);

// Bind board digits on each line to VD[k][VR(c)].
const digitBindingConstraints = LINES.flatMap((k, idx) => [
  ...CIRCLES.map(c =>
    new NFA(circleDigitSpecs[idx], `c-dig-${k}`, vl.at(c), c, vdRows[idx][0])),
  ...nonCircles.map(c =>
    new NFA(
      cellDigitSpecs[idx], `dig-${k}`,
      vl.at(c), vr.at(c), c, ...vdRows[idx].slice(1))),
]);

return [
  shape,
  vl.toVar('line'),
  vr.toVar('rank'),
  vd.toVar('line digits'),
  vm.toVar('max rank'),
  // Drawn given in grid.
  new Given('R4C2', 1),
  ...sandwichConstraints,
  ...domainConstraints,
  ...pairingConstraints,
  ...noTouchConstraints,
  ...connectivityConstraints,
  ...circleDegreeConstraints,
  ...nonCircleRankConstraints,
  ...lineTableConstraints,
  ...digitBindingConstraints,
];
