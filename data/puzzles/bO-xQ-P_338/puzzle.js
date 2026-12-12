// Title: Sixteen dots
// Author: Braden Weber
// Video: https://www.youtube.com/watch?v=bO-xQ-P_338
// Source: https://sudokupad.app/r6ni7t1bhl

// Rules:
// - 6x6 grid with digits 1-6; no repeats in rows, columns, or the nine 2x2 marked regions.
// - White Kropki dots: adjacent digits are consecutive (10 dots; no negative constraint).
// - Black Kropki dots: adjacent digits are in a 1:2 ratio (6 dots; no negative constraint).
// - Little killer: outside clue 16 gives the sum along R5C6-R4C5-R3C4-R2C3-R1C2.

const shape = new Shape('6x6');
const graph = cellGraph(shape);
const geom = cellGeometry(shape);

// 10 white Kropki dots from the rounded white edge overlays.
const whiteDots = [
  ['R5C1', 'R6C1'],
  ['R5C1', 'R5C2'],
  ['R4C2', 'R5C2'],
  ['R4C2', 'R4C3'],
  ['R3C3', 'R4C3'],
  ['R3C3', 'R3C4'],
  ['R2C4', 'R3C4'],
  ['R2C4', 'R2C5'],
  ['R1C5', 'R2C5'],
  ['R1C5', 'R1C6'],
];

// 6 black Kropki dots from the rounded black edge overlays.
const blackDots = [
  ['R5C3', 'R6C3'],
  ['R5C3', 'R5C4'],
  ['R4C4', 'R5C4'],
  ['R4C4', 'R4C5'],
  ['R3C5', 'R4C5'],
  ['R3C5', 'R3C6'],
];

return [
  shape,
  // Nine 2x2 marked regions replace the default 2x3 boxes on 6x6.
  new RegionSize(4),
  ...whiteDots.map(([a, b]) => new WhiteDot(a, b)),
  ...blackDots.map(([a, b]) => new BlackDot(a, b)),
  // Outside clue 16 pointing up-left from the right of R6C6.
  LittleKiller.fromCells(16, graph.ray('R5C6', -1, -1), geom),
];
