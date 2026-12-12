// Title: Parity Lies
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=8eahNI4J_AE
// Source: https://sudokupad.app/456z6oflbq

// Normal 9x9 sudoku rules apply to the grid digits (1-9).
// Every row, column, and 3x3 box contains one liar cell whose real value
// differs from its digit; non-liar cells have value equal to their digit.
// The 9 liar cells contain all different digits 1-9 and have all different
// values 1-9.
// All line, dot, and X clues apply to cell values:
// - Red parity lines: adjacent cells alternate odd and even values.
// - Black dots: one value is double the other.
// - White dots: values are consecutive.
// - Yellow dots: values are neither equal nor consecutive.
// - X marks: values sum to 10.
// Columns 10-11 on the source canvas are a UI-only note-taking tracker.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

const val = graph.makeOverlay('VV');
const liar = graph.makeOverlay('VL');
const liarDigit = new Var('D', 'liar digit per row', 9);
const liarValue = new Var('W', 'liar value per row', 9);

// Liar flags: 1 = normal cell (value === digit), 2 = liar cell (value !== digit).
const liarDomain = liar.makeReplicate(new Given(liar.at('R1C1'), 1, 2));

const liarHouses = graph.rowsColumnsBoxes().map(
  house => new ContainExact('2', ...liar.at(house))
);

const valueLinks = graph.cells().map(cell => new Or([
  new And([new Given(liar.at(cell), 1), new SameValues(2, cell, val.at(cell))]),
  new And([new Given(liar.at(cell), 2), new AllDifferent(cell, val.at(cell))]),
]));

// Extracts the unique liar cell's entry from a row.
// Input order: [target, x1, flag1, x2, flag2, ..., x9, flag9].
// States:
// - target: waiting for the expected value `target` (1-9)
// - val: waiting for the next cell entry before the liar has been seen
// - flag: waiting for that cell's liar flag (`match` records x_i === target)
// - doneVal / doneFlag: liar already matched; remaining flags must be 1
const liarExtractSpec = NFA.encodeSpec({
  startState: { phase: 'target', target: null, match: false },
  transition: ({ phase, target, match }, v) => {
    if (phase === 'target') return { phase: 'val', target: v, match: false };
    if (phase === 'val') return { phase: 'flag', target, match: v === target };
    if (phase === 'flag') {
      if (v === 1) return { phase: 'val', target, match: false };
      if (v === 2 && match) return { phase: 'doneVal', target: null, match: false };
      return undefined;
    }
    if (phase === 'doneVal') return { phase: 'doneFlag', target: null, match: false };
    if (phase === 'doneFlag') return v === 1 ? { phase: 'doneVal', target: null, match: false } : undefined;
    return undefined;
  },
  accept: ({ phase }) => phase === 'doneVal',
}, shape);

const rowLiarDigits = graph.rows().map((row, idx) => new NFA(
  liarExtractSpec,
  'row liar digit',
  liarDigit.cell(idx + 1),
  ...row.flatMap(cell => [cell, liar.at(cell)]),
));

const rowLiarValues = graph.rows().map((row, idx) => new NFA(
  liarExtractSpec,
  'row liar value',
  liarValue.cell(idx + 1),
  ...row.flatMap(cell => [val.at(cell), liar.at(cell)]),
));

const distinctLiarDigitsAndValues = [
  new AllDifferent(...liarDigit.cells()),
  new AllDifferent(...liarValue.cells()),
];

// Four red parity lines (1 open perimeter path, 3 closed loops) from the drawn red strokes.
const parityLinePaths = [
  [
    'R1C9', 'R2C9', 'R3C9', 'R4C9', 'R5C9', 'R6C9', 'R7C9', 'R8C9', 'R9C9',
    'R9C8', 'R9C7', 'R9C6', 'R9C5', 'R9C4', 'R9C3', 'R9C2', 'R9C1',
    'R8C1', 'R7C1', 'R6C1', 'R5C1', 'R4C1', 'R3C1', 'R2C1', 'R1C1',
    'R1C2', 'R1C3', 'R1C4', 'R1C5', 'R1C6', 'R1C7', 'R1C8',
  ],
  [
    'R4C2', 'R5C2', 'R6C2', 'R6C3', 'R6C4', 'R6C5', 'R6C6', 'R6C7', 'R6C8',
    'R5C8', 'R4C8', 'R5C7', 'R4C6', 'R5C6', 'R5C5', 'R5C4', 'R4C4', 'R5C3',
    'R4C2',
  ],
  ['R7C2', 'R8C2', 'R8C3', 'R7C3', 'R7C2'],
  ['R7C7', 'R8C7', 'R8C8', 'R7C8', 'R7C7'],
];

const parityLines = parityLinePaths.map(
  path => new Modular(2, ...val.at(path))
);

// Edge clues from the drawn black, white, and yellow circle overlays and X overlays.
// Pair predicates are used because built-in dot/X classes require grid-adjacent board cells.
const blackDotKey = Pair.fnToKey((a, b) => a === 2 * b || b === 2 * a, shape);
const blackDotEdges = [
  ['R4C3', 'R4C4'],
  ['R5C1', 'R5C2'],
  ['R5C8', 'R5C9'],
  ['R8C1', 'R8C2'],
  ['R8C8', 'R8C9'],
];
const blackDots = blackDotEdges.map(
  ([a, b]) => new Pair(blackDotKey, 'black dot', val.at(a), val.at(b))
);

const whiteDotKey = Pair.fnToKey((a, b) => Math.abs(a - b) === 1, shape);
const whiteDotEdges = [
  ['R1C6', 'R2C6'],
  ['R1C8', 'R1C9'],
  ['R3C2', 'R4C2'],
  ['R3C7', 'R3C8'],
  ['R7C4', 'R7C5'],
];
const whiteDots = whiteDotEdges.map(
  ([a, b]) => new Pair(whiteDotKey, 'white dot', val.at(a), val.at(b))
);

// Yellow dot: values are neither equal (|a - b| === 0) nor consecutive (|a - b| === 1).
const yellowDotKey = Pair.fnToKey((a, b) => Math.abs(a - b) >= 2, shape);
const yellowDotEdges = [
  ['R2C4', 'R2C5'],
  ['R6C1', 'R6C2'],
  ['R6C7', 'R7C7'],
];
const yellowDots = yellowDotEdges.map(
  ([a, b]) => new Pair(yellowDotKey, 'yellow dot', val.at(a), val.at(b))
);

const xEdges = [
  ['R2C7', 'R3C7'],
  ['R2C8', 'R3C8'],
  ['R8C5', 'R8C6'],
];
const xMarks = xEdges.map(
  ([a, b]) => new Sum(10, val.at(a), val.at(b))
);

return [
  shape,
  val.toVar('cell values'),
  liar.toVar('liar flags'),
  liarDigit,
  liarValue,
  liarDomain,
  ...liarHouses,
  ...valueLinks,
  ...rowLiarDigits,
  ...rowLiarValues,
  ...distinctLiarDigitsAndValues,
  ...parityLines,
  ...blackDots,
  ...whiteDots,
  ...yellowDots,
  ...xMarks,
];
