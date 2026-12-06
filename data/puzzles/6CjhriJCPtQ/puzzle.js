// Title: RAT RUN 32: Veracity
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=6CjhriJCPtQ
// Source: https://sudokupad.app/o2u3rfkurb

// Normal 9x9 sudoku. Finkz and Phinx start at the two rat cells (R4C7, R8C6)
// and each must reach a distinct cupcake (R4C8, R9C5) via an orthogonal
// self-avoiding path that shares no cells with the other path and crosses no
// thick maze wall. Which rat is Finkz and which is Phinx is to be determined.
// Clues: blackcurrants (2:1 ratio), redcurrants (opposite parity),
// goldenberries (non-consecutive), grapes (difference >= 5), and motion sensors
// (digit equals the count of rat-visited cells in its up-to-9 3x3 neighborhood).
// Every clue Phinx passes through is fake (breaks its rule); every other clue
// (passed through by Finkz or unvisited by either rat) is truthful.

const OFF = 1;
const FINKZ = 2;
const PHINX = 3;

const shape = new Shape('9x9');
const graph = cellGraph(shape);
const geometry = graph.gridGeometry();

// Expanded 17x17 cell-and-edge layer: (odd, odd) nodes are 9x9 grid cells,
// (odd, even) and (even, odd) nodes are orthogonal grid edges, and (even, even)
// nodes are grid corners (always OFF). With per-cell degree NFAs and OFF-pinned
// wall edges, ConnectedValues on FINKZ and PHINX closes each rat's used-edge
// subgraph into a single simple path even when a path touches itself or the
// other rat orthogonally.
const mazeLayer = cellGraph('17x17~3~Raw').makeOverlay('VM');
const mazeVar = mazeLayer.toVar('maze');
const node = (row, col) => mazeVar.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};
const edgeNode = (cellA, cellB) => {
  const a = parseCellId(cellA);
  const b = parseCellId(cellB);
  return node(a.row + b.row - 1, a.col + b.col - 1);
};

// Thick interior maze walls drawn as dark-blue edge lines (46 edges).
const wallPairs = [
  ['R1C2', 'R2C2'], ['R1C3', 'R2C3'], ['R1C4', 'R2C4'], ['R1C7', 'R2C7'],
  ['R1C8', 'R2C8'], ['R2C1', 'R2C2'], ['R2C3', 'R3C3'], ['R2C4', 'R2C5'],
  ['R2C5', 'R2C6'], ['R2C7', 'R2C8'], ['R3C3', 'R4C3'], ['R3C4', 'R3C5'],
  ['R3C5', 'R4C5'], ['R3C6', 'R3C7'], ['R3C6', 'R4C6'], ['R3C7', 'R4C7'],
  ['R3C8', 'R3C9'], ['R3C8', 'R4C8'], ['R4C1', 'R4C2'], ['R4C4', 'R4C5'],
  ['R5C2', 'R5C3'], ['R5C3', 'R6C3'], ['R5C4', 'R5C5'], ['R5C4', 'R6C4'],
  ['R5C5', 'R5C6'], ['R5C6', 'R5C7'], ['R5C8', 'R5C9'], ['R6C1', 'R6C2'],
  ['R6C6', 'R6C7'], ['R6C6', 'R7C6'], ['R6C7', 'R6C8'], ['R7C1', 'R7C2'],
  ['R7C2', 'R7C3'], ['R7C3', 'R7C4'], ['R7C4', 'R7C5'], ['R7C5', 'R7C6'],
  ['R7C7', 'R7C8'], ['R7C7', 'R8C7'], ['R7C8', 'R7C9'], ['R8C2', 'R9C2'],
  ['R8C3', 'R8C4'], ['R8C3', 'R9C3'], ['R8C4', 'R9C4'], ['R8C6', 'R8C7'],
  ['R8C6', 'R9C6'], ['R9C7', 'R9C8'],
];
const wallNodes = new Set(wallPairs.map(([a, b]) => edgeNode(a, b)));

// Rat start cells and cupcake goal cells drawn as emoji overlays.
const ratCells = ['R4C7', 'R8C6'];
const cupcakeCells = ['R4C8', 'R9C5'];
const endpointSet = new Set([...ratCells, ...cupcakeCells]);

// Endpoints must be visited by one rat each (one Finkz, one Phinx per pair)
// and have exactly 1 incident edge of that rat and 0 of the other rat.
const endpointDegreeSpec = NFA.encodeSpec({
  startState: { phase: 'start', who: 0, used: 0 },
  transition: ({ phase, who, used }, value) => {
    if (phase === 'start') {
      if (value !== FINKZ && value !== PHINX) return undefined;
      return { phase: 'edges', who: value, used: 0 };
    }
    if (value === OFF) return { phase: 'edges', who, used };
    if (value === who && used < 1) return { phase: 'edges', who, used: used + 1 };
    return undefined;
  },
  accept: ({ phase, used }) => phase === 'edges' && used === 1,
}, geometry);

// Non-endpoint cells: if OFF, all incident edges are OFF; if FINKZ or PHINX,
// exactly 2 incident edges match that rat and all other incident edges are OFF.
const interiorDegreeSpec = NFA.encodeSpec({
  startState: { phase: 'start', who: 0, used: 0 },
  transition: ({ phase, who, used }, value) => {
    if (phase === 'start') {
      if (value !== OFF && value !== FINKZ && value !== PHINX) return undefined;
      return { phase: 'edges', who: value, used: 0 };
    }
    if (who === OFF) {
      return value === OFF ? { phase: 'edges', who: OFF, used: 0 } : undefined;
    }
    if (value === OFF) return { phase: 'edges', who, used };
    if (value === who && used < 2) return { phase: 'edges', who, used: used + 1 };
    return undefined;
  },
  accept: ({ phase, who, used }) =>
    phase === 'edges' && (who === OFF || used === 2),
}, geometry);

const cellDegrees = graph.cells().map((cell) => {
  const vertex = cellNode(cell);
  const passableEdges = mazeLayer.neighbours(vertex).filter((e) => !wallNodes.has(e));
  const spec = endpointSet.has(cell) ? endpointDegreeSpec : interiorDegreeSpec;
  const label = endpointSet.has(cell) ? 'endpoint-degree' : 'interior-degree';
  return new NFA(spec, label, vertex, ...passableEdges);
});

const cornerNodes = Array.from({ length: 8 }, (_, r) =>
  Array.from({ length: 8 }, (_, c) => node(2 * r + 2, 2 * c + 2))
).flat();
const offPins = mazeLayer.makeReplicate(
  new Given(node(1, 1), OFF), [...cornerNodes, ...wallNodes]);

const endpointPins = [
  ...ratCells.map((c) => new Given(cellNode(c), FINKZ, PHINX)),
  new AllDifferent(...ratCells.map(cellNode)),
  ...cupcakeCells.map((c) => new Given(cellNode(c), FINKZ, PHINX)),
  new AllDifferent(...cupcakeCells.map(cellNode)),
];

// Fruit edge NFA over [edgeNode, cellA, cellB]: reads edge state to decide
// whether Phinx traverses the edge (isFake), then checks pred(a, b) !== isFake.
const makeFruitSpec = (pred) => NFA.encodeSpec({
  startState: { phase: 'edge', isFake: false, first: 0 },
  transition: ({ phase, isFake, first }, value) => {
    if (phase === 'edge') {
      if (value !== OFF && value !== FINKZ && value !== PHINX) return undefined;
      return { phase: 'first', isFake: value === PHINX, first: 0 };
    }
    if (phase === 'first') {
      return { phase: 'second', isFake, first: value };
    }
    if (phase === 'second') {
      return pred(first, value) !== isFake
        ? { phase: 'done', isFake: false, first: 0 }
        : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, geometry);

// Blackcurrants drawn as black edge dots (9 edges): 2:1 ratio.
const blackcurrantEdges = [
  ['R1C6', 'R1C7'], ['R1C7', 'R1C8'], ['R1C8', 'R1C9'], ['R2C7', 'R3C7'],
  ['R5C2', 'R6C2'], ['R5C6', 'R6C6'], ['R5C7', 'R6C7'], ['R7C2', 'R8C2'],
  ['R7C4', 'R8C4'],
];
const blackcurrantSpec = makeFruitSpec((a, b) => a === 2 * b || b === 2 * a);
const blackcurrants = blackcurrantEdges.map(([a, b]) =>
  new NFA(blackcurrantSpec, 'blackcurrant', edgeNode(a, b), a, b));

// Redcurrants drawn as red edge dots (10 edges): opposite parity.
const redcurrantEdges = [
  ['R1C1', 'R1C2'], ['R1C2', 'R1C3'], ['R1C3', 'R1C4'], ['R1C4', 'R1C5'],
  ['R1C5', 'R1C6'], ['R2C4', 'R3C4'], ['R4C5', 'R4C6'], ['R4C5', 'R5C5'],
  ['R6C3', 'R7C3'], ['R8C7', 'R9C7'],
];
const redcurrantSpec = makeFruitSpec((a, b) => (a + b) % 2 === 1);
const redcurrants = redcurrantEdges.map(([a, b]) =>
  new NFA(redcurrantSpec, 'redcurrant', edgeNode(a, b), a, b));

// Goldenberries drawn as yellow edge dots (8 edges): non-consecutive.
const goldenberryEdges = [
  ['R2C5', 'R3C5'], ['R2C6', 'R3C6'], ['R3C5', 'R3C6'], ['R4C2', 'R5C2'],
  ['R4C3', 'R4C4'], ['R6C3', 'R6C4'], ['R7C8', 'R8C8'], ['R8C1', 'R8C2'],
];
const goldenberrySpec = makeFruitSpec((a, b) => Math.abs(a - b) !== 1);
const goldenberries = goldenberryEdges.map(([a, b]) =>
  new NFA(goldenberrySpec, 'goldenberry', edgeNode(a, b), a, b));

// Grapes drawn as green angled edge ovals (11 edges): difference >= 5.
const grapeEdges = [
  ['R2C2', 'R2C3'], ['R2C2', 'R3C2'], ['R2C8', 'R3C8'], ['R3C2', 'R3C3'],
  ['R4C3', 'R5C3'], ['R4C4', 'R5C4'], ['R5C1', 'R6C1'], ['R5C3', 'R5C4'],
  ['R6C1', 'R7C1'], ['R6C7', 'R7C7'], ['R8C9', 'R9C9'],
];
const grapeSpec = makeFruitSpec((a, b) => Math.abs(a - b) >= 5);
const grapes = grapeEdges.map(([a, b]) =>
  new NFA(grapeSpec, 'grape', edgeNode(a, b), a, b));

// Motion sensors drawn as concentric pink radar circles (4 cells).
// NFA over [sensorDigit, cellNode(sensor), ...other3x3CellNodes]: reads the
// sensor digit, determines isFake from whether Phinx visits the sensor cell,
// counts all rat-visited (FINKZ or PHINX) cells in the up-to-9 3x3 block
// (clamped at 10 as a sink bound), and enforces count === digit iff truthful.
const motionSensorCells = ['R2C2', 'R4C1', 'R4C5', 'R7C1'];
const motionSensorSpec = NFA.encodeSpec({
  startState: { phase: 'digit', digit: 0, isFake: false, count: 0 },
  transition: ({ phase, digit, isFake, count }, value) => {
    if (phase === 'digit') {
      return { phase: 'self', digit: value, isFake: false, count: 0 };
    }
    if (value !== OFF && value !== FINKZ && value !== PHINX) return undefined;
    const visited = value === OFF ? 0 : 1;
    if (phase === 'self') {
      return { phase: 'nbr', digit, isFake: value === PHINX, count: visited };
    }
    return { phase: 'nbr', digit, isFake, count: Math.min(count + visited, 10) };
  },
  accept: ({ phase, digit, isFake, count }) =>
    phase === 'nbr' && (isFake ? count !== digit : count === digit),
  maxDepth: 10,
}, geometry);

const motionSensors = motionSensorCells.map((cell) => {
  const { row, col } = parseCellId(cell);
  const otherNbrs = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 1 && nr <= 9 && nc >= 1 && nc <= 9) {
        otherNbrs.push(cellNode(makeCellId(nr, nc)));
      }
    }
  }
  return new NFA(motionSensorSpec, 'motion-sensor', cell, cellNode(cell), ...otherNbrs);
});

return [
  shape,
  mazeVar,
  mazeLayer.makeReplicate(new Given(node(1, 1), OFF, FINKZ, PHINX)),
  offPins,
  ...endpointPins,
  ...cellDegrees,
  new ConnectedValues('VM', FINKZ),
  new ConnectedValues('VM', PHINX),
  ...blackcurrants,
  ...redcurrants,
  ...goldenberries,
  ...grapes,
  ...motionSensors,
];
