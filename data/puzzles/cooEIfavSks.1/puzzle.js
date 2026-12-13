// Title: unknown
// Author: Unknown
// Video: https://www.youtube.com/watch?v=cooEIfavSks
// Source: https://cracking-the-cryptic.web.app/sudoku/TdnQtbGqqL

// Normal 9x9 sudoku (standard rows, columns, and 3x3 boxes).
//
// Rules (no embedded rules prose in source; video description calls it "An
// Arrow Sandwich Sudoku, which will definitely need you to think outside the
// box!"):
// - Sandwich: each cell in the top/left outside margin holds the sum of the
//   digits strictly between 1 and 9 in that column/row (0..35). Four printed
//   0s force the sandwich reading; the 10 printed margin numbers fix those
//   rows/columns' sandwich sums.
// - Arrows: all 9 grey-bordered circles with grey shafts obey standard arrow
//   rules -- the value in the circle equals the sum of the values along its
//   shaft (repeats allowed). Six arrows start in outside margin cells, where
//   each margin cell's value is its line's sandwich sum:
//   * 4 start at numbered margin circles (12, 23, 32, 21), with the 21 arrow
//     drawn horizontally through the centre of the blank margin cell above C4
//     before entering R1C4-R2C4 (so sandwich(C4) + R1C4 + R2C4 = 21; without
//     that margin cell R1C4 + R2C4 <= 17 < 21 is impossible).
//   * 2 start at blank margin circles above C6 and C9, equating each column's
//     sandwich sum to its two-cell arrow shaft.
//   * 3 start at blank in-grid circles (R9C1, R7C9, R6C6).

const shape = new Shape('9x9');
const graph = cellGraph(shape);
const geometry = graph.gridGeometry();

// Given digits from the source grid cells.
const givens = [
  new Given('R7C7', 8),
  new Given('R8C1', 4),
];

// Printed outside sandwich clues (6 plain margin numbers + 4 numbered margin
// arrow circles), from the drawn top/left margin overlays.
const rowSandwiches = [
  [1, 12],
  [2, 23],
  [4, 32],
  [6, 0],
  [7, 3],
  [9, 0],
].map(([r, total]) => Sandwich.fromCells(total, graph.row(r), geometry));

const colSandwiches = [
  [2, 0],
  [3, 23],
  [5, 21],
  [8, 0],
].map(([c, total]) => Sandwich.fromCells(total, graph.column(c), geometry));

// Three in-grid arrows, from the drawn in-grid circle overlays and arrow paths
// (bulb cell first, then shaft cells).
const inGridArrows = [
  ['R9C1', 'R9C2', 'R9C3'],
  ['R7C9', 'R8C9', 'R8C8'],
  ['R6C6', 'R7C6', 'R8C6', 'R8C5'],
].map(cells => new Arrow(...cells));

// Three outside-bulb arrows whose bulb holds a fixed printed sandwich total
// and whose shaft lies wholly inside the grid (from the drawn margin circles
// and arrow paths; Sum allows repeats along arrows).
const fixedOutsideArrows = [
  new Sum(12, 'R1C1', 'R1C2'),
  new Sum(23, 'R1C3', 'R2C3', 'R3C3', 'R4C3', 'R5C3', 'R5C2'),
  new Sum(32, 'R5C1', 'R6C2', 'R7C3', 'R7C4'),
];

// Outside arrow from the 21 bulb above C5, drawn through the blank margin cell
// above C4 into R1C4-R2C4: sandwich(C4) + R1C4 + R2C4 = 21.
// Scans column 4 top-to-bottom. State {step, phase, total}:
// - step (0, 1, or 2): counts the first two cells (R1C4, R2C4), adding each
//   cell's digit once for its arrow-shaft role (clamped at 2 thereafter).
// - phase ('before' | 'between' | 'after'): tracks the 1..9 sandwich span,
//   adding digits strictly between 1 and 9 for the margin-cell sandwich role
//   (so if R2C4 lies between 1 and 9, it contributes to both shaft and sum).
// - total: running combined sum, pruned immediately when > target.
const sandwichPlusTop2Spec = (target) => NFA.encodeSpec({
  startState: { step: 0, phase: 'before', total: 0 },
  transition: (state, value) => {
    const shaftAdd = state.step < 2 ? value : 0;
    let nextPhase = state.phase;
    let sandAdd = 0;
    if (state.phase === 'before') {
      if (value === 1 || value === 9) nextPhase = 'between';
    } else if (state.phase === 'between') {
      if (value === 1 || value === 9) nextPhase = 'after';
      else sandAdd = value;
    }
    const nextTotal = state.total + shaftAdd + sandAdd;
    if (nextTotal > target) return undefined;
    return { step: Math.min(state.step + 1, 2), phase: nextPhase, total: nextTotal };
  },
  accept: state => state.step === 2 && state.phase === 'after' && state.total === target,
}, shape);

// Outside arrows from the blank margin circles above C6 and C9 into their top
// two column cells: sandwich(col) = R1C# + R2C#, i.e. sandwich - top2 = 0.
// Scans the column top-to-bottom. State {step, phase, diff}:
// - step (0, 1, or 2): subtracts the first two cells (shaft) from diff.
// - phase ('before' | 'between' | 'after'): adds digits strictly between 1 and
//   9 to diff. Once step >= 2, diff is non-decreasing, so diff > 0 is pruned.
const sandwichEqTop2Spec = NFA.encodeSpec({
  startState: { step: 0, phase: 'before', diff: 0 },
  transition: (state, value) => {
    const shaftSub = state.step < 2 ? value : 0;
    let nextPhase = state.phase;
    let sandAdd = 0;
    if (state.phase === 'before') {
      if (value === 1 || value === 9) nextPhase = 'between';
    } else if (state.phase === 'between') {
      if (value === 1 || value === 9) nextPhase = 'after';
      else sandAdd = value;
    }
    const nextDiff = state.diff - shaftSub + sandAdd;
    if (nextDiff > 0) return undefined;
    return { step: Math.min(state.step + 1, 2), phase: nextPhase, diff: nextDiff };
  },
  accept: state => state.step === 2 && state.phase === 'after' && state.diff === 0,
}, shape);

const marginSandwichArrows = [
  new NFA(sandwichPlusTop2Spec(21), 'C4 sandwich + R1C4 + R2C4 = 21', ...graph.column(4)),
  new NFA(sandwichEqTop2Spec, 'C6 sandwich = R1C6 + R2C6', ...graph.column(6)),
  new NFA(sandwichEqTop2Spec, 'C9 sandwich = R1C9 + R2C9', ...graph.column(9)),
];

return [
  shape,
  ...givens,
  ...rowSandwiches,
  ...colSandwiches,
  ...inGridArrows,
  ...fixedOutsideArrows,
  ...marginSandwichArrows,
];
