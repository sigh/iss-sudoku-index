// Title: Connect the Dits
// Author: Undar_Beyond; Dance1211
// Video: https://www.youtube.com/watch?v=-8jqf74kd3A
// Source: https://app.crackingthecryptic.com/sudoku/hFdr98R6BQ

// Rules: Normal 9x9 sudoku. White dots separate consecutive digits; black dots
// separate digits in a 1:2 ratio; grey dots act as either a white dot or a
// black dot. All possible dots are marked (unmarked orthogonal neighbours are
// neither consecutive nor in a 1:2 ratio).
// Omitted: Decrypting the deduced grey dots to determine the final step
// (unspecified cipher / natural-language instruction not stated in the rules).

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// White dots (#FFFFFF edge overlays), stored by their top/left cell.
const whiteH = [
  'R1C2', 'R3C2', 'R3C3', 'R4C2', 'R4C3',
  'R6C7', 'R7C4', 'R8C6', 'R9C3', 'R9C6',
];
const whiteV = [
  'R1C6', 'R1C9', 'R2C1', 'R2C4', 'R2C5',
  'R4C4', 'R4C6', 'R4C9', 'R8C1',
];

// Black dots (#000000 edge overlays), stored by their top/left cell.
const blackH = ['R3C5', 'R5C5', 'R6C1'];
const blackV = ['R1C2', 'R1C7', 'R2C9', 'R4C1', 'R5C9', 'R7C4', 'R8C3'];

// Grey dots (#CFCFCF edge overlays), stored by their top/left cell.
const greyH = ['R1C5', 'R1C6', 'R1C7', 'R4C5', 'R4C6', 'R4C7', 'R4C8'];
const greyV = [
  'R3C2', 'R3C3', 'R3C4', 'R3C5', 'R3C6',
  'R5C1', 'R5C2', 'R5C3', 'R5C4', 'R5C5',
  'R7C1', 'R7C2', 'R7C7', 'R7C8', 'R7C9',
  'R8C4', 'R8C5', 'R8C6', 'R8C7', 'R8C8',
];

const markedH = new Set([...whiteH, ...blackH, ...greyH]);
const markedV = new Set([...whiteV, ...blackV, ...greyV]);

const unmarkedH = graph.cells().filter(
  c => graph.step(c, 0, 1) && !markedH.has(c),
);
const unmarkedV = graph.cells().filter(
  c => graph.step(c, 1, 0) && !markedV.has(c),
);

const isKropki = (a, b) => Math.abs(a - b) === 1 || a === 2 * b || b === 2 * a;

// Grey dot: adjacent pair is consecutive (white) or in a 1:2 ratio (black).
const greyKey = Pair.fnToKey(isKropki, shape);

// Negative closure: StrictKropki only exempts unconditional WhiteDot/BlackDot
// pairs, so unmarked orthogonal edges are negated explicitly via Pair.
const notKropkiKey = Pair.fnToKey((a, b) => !isKropki(a, b), shape);

return [
  shape,

  ...whiteH.map(c => new WhiteDot(c, graph.step(c, 0, 1))),
  ...whiteV.map(c => new WhiteDot(c, graph.step(c, 1, 0))),
  ...blackH.map(c => new BlackDot(c, graph.step(c, 0, 1))),
  ...blackV.map(c => new BlackDot(c, graph.step(c, 1, 0))),

  graph.makeReplicate(
    new Pair(greyKey, 'grey dot', 'R1C1', 'R1C2'), greyH,
  ),
  graph.makeReplicate(
    new Pair(greyKey, 'grey dot', 'R1C1', 'R2C1'), greyV,
  ),

  graph.makeReplicate(
    new Pair(notKropkiKey, 'no dot', 'R1C1', 'R1C2'), unmarkedH,
  ),
  graph.makeReplicate(
    new Pair(notKropkiKey, 'no dot', 'R1C1', 'R2C1'), unmarkedV,
  ),
];
