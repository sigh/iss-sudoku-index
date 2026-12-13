// Title: Coordi-Loop
// Author: Celery
// Video: https://www.youtube.com/watch?v=-EE86bUPSn8
// Source: https://app.crackingthecryptic.com/sudoku/TqHHLMgRNh

// Rules: Normal 9x9 sudoku. Draw a single orthogonal closed loop through cell
// centres that visits every 3x3 box at least once, contains no 2x2 of loop
// cells, and has adjacent digits along the loop differing by at least 5.
// Each 2-cell cage sums to Z (given as 6 for R7C1-R7C2; no other cage may sum
// to 6) and reveals coordinate Row X Column Y (X = uppermost/leftmost digit,
// Y = lowermost/rightmost digit) where Z must be placed and which must lie on
// the loop; multiple cages may reference the same cell.

const OFF = 1;
const ON = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// Expanded 17x17 ON/OFF loop layer (odd-odd = grid cells, odd-even and
// even-odd = orthogonal grid edges, even-even = corners fixed OFF).
// Representing edges explicitly allows the loop to touch itself orthogonally
// while ConnectedValues on ON plus degree 0/2 per cell enforces one simple loop.
const layer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loop = layer.toVar('loop');
const node = (row, col) => loop.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNode = (cellA, cellB) => {
  const a = parseCellId(cellA);
  const b = parseCellId(cellB);
  return node(a.row + b.row - 1, a.col + b.col - 1);
};

// State { on, used }: first symbol sets whether the cell is ON the loop;
// remaining symbols are incident edges, accepting iff ON uses 2 and OFF uses 0.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (on === null) {
      return value === OFF || value === ON ? { on: value === ON, used } : undefined;
    }
    if (value !== OFF && value !== ON) return undefined;
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { on, used: nextUsed } : undefined;
  },
  accept: ({ on, used }) => on !== null && used === (on ? 2 : 0),
}, geometry);

const degrees = graph.cells().map(cell => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...layer.neighbours(vertex));
});

const cornerNodes = [];
const topLeft2x2Nodes = [];
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 8; c++) {
    cornerNodes.push(node(2 * r, 2 * c));
    topLeft2x2Nodes.push(node(2 * r - 1, 2 * c - 1));
  }
}

const boxVisits = graph.boxes().map(box =>
  new ContainAtLeast(String(ON), ...box.map(cellNode)));

const no2x2 = layer.makeReplicate(
  new ContainAtLeast(String(OFF), node(1, 1), node(1, 3), node(3, 1), node(3, 3)),
  topLeft2x2Nodes);

const loopWhispers = graph.cells().flatMap(cell =>
  [[0, 1], [1, 0]]
    .map(([dr, dc]) => graph.step(cell, dr, dc))
    .filter(Boolean)
    .map(next => new Or([
      new Given(edgeNode(cell, next), OFF),
      new Whisper(5, cell, next),
    ])));

// Drawn 2-cell cages from the source puzzle: [X cell, Y cell, given total or null].
const CAGES = [
  ['R1C4', 'R1C5', null],
  ['R1C9', 'R2C9', null],
  ['R2C3', 'R3C3', null],
  ['R3C1', 'R3C2', null],
  ['R4C3', 'R5C3', null],
  ['R4C5', 'R4C6', null],
  ['R6C5', 'R6C6', null],
  ['R7C1', 'R7C2', 6],
  ['R7C5', 'R8C5', null],
  ['R7C6', 'R7C7', null],
  ['R9C7', 'R9C8', null],
];

// Each cage's digits (X, Y) are distinct (same row or column), sum to a single
// grid digit Z = X + Y <= 9 (with Z = 6 only for R7C1-R7C2), place Z at R{X}C{Y}
// (which cannot be cX or cY since Z > X, Y), and put R{X}C{Y} on the loop.
const cageCoords = CAGES.map(([cX, cY, givenTotal]) => {
  const branches = [];
  for (let x = 1; x <= 8; x++) {
    for (let y = 1; y <= 8; y++) {
      const z = x + y;
      if (x === y || z > 9) continue;
      if (givenTotal !== null ? z !== givenTotal : z === 6) continue;
      const target = makeCellId(x, y);
      if (target === cX || target === cY) continue;
      branches.push(new And([
        new Given(cX, x),
        new Given(cY, y),
        new Given(target, z),
        new Given(cellNode(target), ON),
      ]));
    }
  }
  return new Or(branches);
});

return [
  new Shape('9x9'),
  loop,
  layer.makeReplicate(new Given(node(1, 1), OFF, ON)),
  layer.makeReplicate(new Given(node(1, 1), OFF), cornerNodes),
  ...degrees,
  new ConnectedValues('VL', ON),
  ...boxVisits,
  no2x2,
  ...loopWhispers,
  new Cage(6, 'R7C1', 'R7C2'),
  ...cageCoords,
];
