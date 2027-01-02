// Title: Christmas Day-ja Vous
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=YR7fRjzirB0
// Source: https://sudokupad.app/qiguxbaqim

// Four separate 6x6 Mean Mini sudokus on a 13x13 canvas separated by a blank
// cross (row 7 and col 7 pinned to 0). Each sub-grid uses 6 digits from 1-9
// with no repeats in any row, column, or 3x2 box (3 wide, 2 tall). All four
// sub-grids share identical dots, purple arrows (pointing to the smaller
// digit), and grey lines, differing only in their top-left corner given.
// Each sub-grid's lines take a distinct rule from: 1 = Parity (Modular 2),
// 2 = German Whisper (diff >= 5), 3 = Nabner (no two digits equal or
// consecutive anywhere on a line), 4 = Region Sum (equal sum per 3x2 box
// segment). No negative/all-dots-given rule is stated.

const shape = new Shape('13x13', '0-9', 'Raw');
const graph = cellGraph(shape);

// Sub-grid origins [row, col, given] (1-indexed) from the four 6x6 frames.
const GRIDS = [
  [1, 1, 1],
  [1, 8, 2],
  [8, 1, 3],
  [8, 8, 4],
];

const cellAt = (r0, c0, r, c) => makeCellId(r0 + r - 1, c0 + c - 1);

const inAnyGrid = (r, c) => GRIDS.some(([r0, c0]) =>
  r >= r0 && r < r0 + 6 && c >= c0 && c < c0 + 6);

// Blank row 7 and col 7 separator cross pinned to 0; playable cells 1-9.
const blankCells = [];
const playableCells = [];
for (let r = 1; r <= 13; r++) {
  for (let c = 1; c <= 13; c++) {
    const id = makeCellId(r, c);
    if (!inAnyGrid(r, c)) {
      blankCells.push(new Given(id, 0));
    } else {
      playableCells.push(id);
    }
  }
}
const cornerGivens = GRIDS.map(([r0, c0, val]) =>
  new Given(makeCellId(r0, c0), val));
const domainGivens = [
  ...blankCells,
  ...cornerGivens,
  // Template anchored at R1C1 (makeReplicate's origin), stamped onto all 144 playable cells.
  graph.makeReplicate(
    new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
    playableCells),
];

// Local 6x6 clue geometry shared identically across all four sub-grids.
const BLACK_DOTS = [
  [[2, 2], [3, 2]],
  [[2, 5], [3, 5]],
];
const WHITE_DOTS = [
  [[3, 5], [4, 5]],
];
// [largerCell, smallerCell] from purple arrows pointing to the smaller digit.
const PURPLE_ARROWS = [
  [[1, 2], [1, 1]],
  [[2, 3], [2, 4]],
  [[3, 1], [3, 2]],
  [[3, 1], [4, 1]],
  [[5, 1], [5, 2]],
  [[6, 2], [6, 1]],
];
// Four grey lines per grid: cells (unique, in loop order where closed),
// closed flag, and segments split by 3x2 box borders.
const LINES = [
  {
    cells: [[3, 5], [2, 4], [2, 5], [2, 6]],
    closed: true,
    segments: [[[3, 5]], [[2, 4], [2, 5], [2, 6]]],
  },
  {
    cells: [[3, 2], [4, 2], [5, 2], [6, 2], [6, 3]],
    closed: false,
    segments: [[[3, 2], [4, 2]], [[5, 2], [6, 2], [6, 3]]],
  },
  {
    cells: [[4, 4], [5, 3], [5, 4], [6, 5]],
    closed: false,
    segments: [[[4, 4]], [[5, 3]], [[5, 4], [6, 5]]],
  },
  {
    cells: [[4, 5], [4, 6], [5, 6], [5, 5]],
    closed: true,
    segments: [[[4, 5], [4, 6]], [[5, 6], [5, 5]]],
  },
];

// All pairs on a line must differ by at least 2 (Nabner rule).
const nabnerKey = Pair.fnToKey((a, b) => Math.abs(a - b) >= 2, shape);

const lineRuleVar = new Var('C', 'Line rule', 4);
const ruleVarIds = lineRuleVar.cells();
const ruleVarConstraints = [
  ...ruleVarIds.map(id => new Given(id, 1, 2, 3, 4)),
  new AllDifferent(...ruleVarIds),
];

const gridConstraints = GRIDS.flatMap(([r0, c0], idx) => {
  const rows = [];
  const cols = [];
  const boxes = [];
  for (let i = 1; i <= 6; i++) {
    const row = [];
    const col = [];
    for (let j = 1; j <= 6; j++) {
      row.push(cellAt(r0, c0, i, j));
      col.push(cellAt(r0, c0, j, i));
    }
    rows.push(row);
    cols.push(col);
  }
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 2; bc++) {
      const box = [];
      for (let dr = 1; dr <= 2; dr++) {
        for (let dc = 1; dc <= 3; dc++) {
          box.push(cellAt(r0, c0, br * 2 + dr, bc * 3 + dc));
        }
      }
      boxes.push(box);
    }
  }

  // Row/col/box AllDifferent plus equal multiset across all 6 rows forces
  // every row, column, and 3x2 box of this grid to hold the same 6 digits.
  const houses = [
    ...rows.map(r => new AllDifferent(...r)),
    ...cols.map(c => new AllDifferent(...c)),
    ...boxes.map(b => new AllDifferent(...b)),
    new SameValues(6, ...rows.flat()),
  ];

  const dotsAndArrows = [
    ...BLACK_DOTS.map(([a, b]) =>
      new BlackDot(cellAt(r0, c0, ...a), cellAt(r0, c0, ...b))),
    ...WHITE_DOTS.map(([a, b]) =>
      new WhiteDot(cellAt(r0, c0, ...a), cellAt(r0, c0, ...b))),
    ...PURPLE_ARROWS.map(([hi, lo]) =>
      new GreaterThan(cellAt(r0, c0, ...hi), cellAt(r0, c0, ...lo))),
  ];

  const ruleVar = ruleVarIds[idx];
  const mapLine = line => line.cells.map(([r, c]) => cellAt(r0, c0, r, c));
  const seqCells = line => {
    const cs = mapLine(line);
    return line.closed ? [...cs, cs[0]] : cs;
  };
  const nabnerPairs = line => {
    const cs = mapLine(line);
    const out = [];
    for (let i = 0; i < cs.length; i++) {
      for (let j = i + 1; j < cs.length; j++) {
        out.push(new Pair(nabnerKey, 'Nabner', cs[i], cs[j]));
      }
    }
    return out;
  };

  // Or selects which of the four rules applies to all lines in this sub-grid.
  const ambiguousLines = new Or([
    new And([
      new Given(ruleVar, 1),
      ...LINES.map(line => new Modular(2, ...seqCells(line))),
    ]),
    new And([
      new Given(ruleVar, 2),
      ...LINES.map(line => new Whisper(5, ...seqCells(line))),
    ]),
    new And([
      new Given(ruleVar, 3),
      ...LINES.flatMap(nabnerPairs),
    ]),
    new And([
      new Given(ruleVar, 4),
      ...LINES.map(line => new EqualSum(
        ...line.segments.map(seg => seg.map(([r, c]) => cellAt(r0, c0, r, c))))),
    ]),
  ]);

  return [...houses, ...dotsAndArrows, ambiguousLines];
});

return [shape, lineRuleVar, ...domainGivens, ...ruleVarConstraints, ...gridConstraints];
