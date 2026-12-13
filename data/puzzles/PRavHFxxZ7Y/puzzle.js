// Title: House of Cards
// Author: James Sinclair
// Video: https://www.youtube.com/watch?v=PRavHFxxZ7Y
// Source: https://sudokupad.app/nam4l5oykp

// Rules encoded (all stated rules, zero omissions):
// - Normal 6x6 sudoku rules within the 6x6 grid (digits 1-6 in every row,
//   column, and 2x3 box).
// - The 24 cells outside the 6x6 grid hold skyscraper clues (1-6), giving the
//   number of visible digits in that direction into the 6x6 grid.
// - All 8 cages (the 4 six-cell outside skyscraper borders and 4 interior
//   cages) have the same sum; digits may repeat within a cage.
// - Digits separated by the gold dot (R3C1-R3C2) are not consecutive.
// (Canvas framing: 4 black corners, 12 hidden 6x6 row/col cages, and 7 thin
// interior cell-border polylines are visual scaffolding only.)

const shape = new Shape('6x6');
const graph = cellGraph(shape);

// 24 outside skyscraper clue cells (6 per side of the 6x6 grid).
const topVar = new Var('T', 'top skyscraper clues', 6);
const bottomVar = new Var('B', 'bottom skyscraper clues', 6);
const leftVar = new Var('L', 'left skyscraper clues', 6);
const rightVar = new Var('R', 'right skyscraper clues', 6);

// Multi-segment NFA over [lineCellsInViewingOrder, [clueCell]]:
// - phase 'scan': tracks running max height and count of visible digits.
// - SEGMENT_BREAK: transitions to phase 'check' carrying only count.
// - phase 'check': consumes the outside clue cell and accepts iff value === count.
const skyscraperSpec = NFA.encodeSpec({
  startState: { phase: 'scan', max: 0, count: 0 },
  transition: ({ phase, max, count }, value) => {
    if (value === SEGMENT_BREAK) {
      return phase === 'scan' && count > 0 ? { phase: 'check', count } : undefined;
    }
    if (phase === 'scan') {
      return value > max
        ? { phase: 'scan', max: value, count: count + 1 }
        : { phase: 'scan', max, count };
    }
    if (phase === 'check') {
      return value === count ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape, { multiSegment: true });

const rows = graph.rows();
const cols = graph.columns();

const skyscraperConstraints = [
  ...cols.map((col, i) => new NFA(skyscraperSpec, 'skyscraper', col, [topVar.cells()[i]])),
  ...cols.map((col, i) => new NFA(skyscraperSpec, 'skyscraper', [...col].reverse(), [bottomVar.cells()[i]])),
  ...rows.map((row, i) => new NFA(skyscraperSpec, 'skyscraper', row, [leftVar.cells()[i]])),
  ...rows.map((row, i) => new NFA(skyscraperSpec, 'skyscraper', [...row].reverse(), [rightVar.cells()[i]])),
];

// Four interior cages from the drawn 8x8 canvas (R2C2-R7C7 mapped to 6x6 R1C1-R6C6).
const interiorCages = [
  ['R1C2', 'R1C3', 'R2C2'],
  ['R2C3', 'R2C4', 'R2C5'],
  ['R2C6', 'R3C6', 'R4C6'],
  ['R4C2', 'R4C3', 'R5C2', 'R5C3'],
];

const equalSumCages = new EqualSum(
  topVar.cells(),
  bottomVar.cells(),
  leftVar.cells(),
  rightVar.cells(),
  ...interiorCages,
);

// Gold dot (canvas edge R4C2|R4C3 -> 6x6 R3C1|R3C2): digits are not consecutive.
const notConsecutiveKey = Pair.fnToKey((a, b) => Math.abs(a - b) !== 1, shape);
const goldDot = new Pair(notConsecutiveKey, 'not consecutive', 'R3C1', 'R3C2');

return [
  shape,
  topVar,
  bottomVar,
  leftVar,
  rightVar,
  ...skyscraperConstraints,
  equalSumCages,
  goldDot,
];
