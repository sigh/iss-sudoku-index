// Title: Tic Tac Toe Sudoku
// Author: Akash Doulani
// Video: https://www.youtube.com/watch?v=YwZCkdi94kk
// Source: https://cracking-the-cryptic.web.app/sudoku/Gf2M6rQgFJ

// Rules: Normal 9x9 sudoku rules apply. In each 3x3 box, one 'winning line'
// (three odd digits or three even digits in a row, column, or diagonal of the
// box) has been marked with a grey line, and there is no other winning line in
// that box.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// 20 given digits from the 9x9 grid.
const givens = [
  ['R1C1', 8], ['R1C5', 7], ['R1C7', 9],
  ['R2C6', 5],
  ['R3C3', 7], ['R3C4', 6], ['R3C9', 3],
  ['R4C3', 2], ['R4C4', 7], ['R4C8', 1],
  ['R5C1', 5], ['R5C9', 6],
  ['R6C2', 1], ['R6C6', 6],
  ['R7C1', 9], ['R7C7', 2],
  ['R8C4', 1],
  ['R9C3', 8], ['R9C5', 5], ['R9C9', 7],
];

// 9 light-grey (#CFCFCF) diagonal winning lines, one per 3x3 box.
const markedLines = [
  ['R3C1', 'R2C2', 'R1C3'],
  ['R1C4', 'R2C5', 'R3C6'],
  ['R3C7', 'R2C8', 'R1C9'],
  ['R4C7', 'R5C8', 'R6C9'],
  ['R4C6', 'R5C5', 'R6C4'],
  ['R6C3', 'R5C2', 'R4C1'],
  ['R9C1', 'R8C2', 'R7C3'],
  ['R7C4', 'R8C5', 'R9C6'],
  ['R9C7', 'R8C8', 'R7C9'],
];

// All 3 cells odd or all 3 even.
const WINNING_LINE = '[13579]{3}|[2468]{3}';
// Contains both an odd and an even digit (so not all odd and not all even).
const NON_WINNING_LINE = '.*([13579][2468]|[2468][13579]).*';

const lineKey = (cells) => [...cells].sort().join(',');
const markedKeys = new Set(markedLines.map(lineKey));

// Indices of the 8 tic-tac-toe lines within a row-major 3x3 box.
const LINE_INDICES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [6, 4, 2],
];

const boxLines = graph.boxes().flatMap((box) =>
  LINE_INDICES.map((indices) => indices.map((i) => box[i]))
);

// Group translated line constraints by (pattern, relative cell offsets) for Replicate.
const groupedLines = new Map();
for (const cells of boxLines) {
  const pattern = markedKeys.has(lineKey(cells)) ? WINNING_LINE : NON_WINNING_LINE;
  const origin = parseCellId(cells[0]);
  const offsets = cells.map((c) => {
    const p = parseCellId(c);
    return `${p.row - origin.row},${p.col - origin.col}`;
  }).join(';');
  const groupKey = `${pattern}|${offsets}`;
  const group = groupedLines.get(groupKey) ?? [];
  group.push({ pattern, cells });
  groupedLines.set(groupKey, group);
}

const ticTacToeConstraints = [...groupedLines.values()].map((group) => {
  const [{ pattern, cells }] = group;
  const template = new Regex(pattern, ...cells);
  if (group.length === 1) return template;
  const origin = cells[0];
  const targets = group.map((entry) => entry.cells[0]);
  return new Replicate(
    [template],
    Replicate.encodeTargetCells(targets, origin, graph),
    origin,
  );
});

return [
  shape,
  ...givens.map(([cell, value]) => new Given(cell, value)),
  ...ticTacToeConstraints,
];
