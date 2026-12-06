// Title: Masyu
// Author: Jonas Gleim
// Video: https://www.youtube.com/watch?v=Xg9radRLT8s
// Source: http://pzv.jp/p.html?mashu/12/5/0000479c9220410c0000

// Standard Masyu rules (genre 'mashu' / 'Masyu', no Sudoku layer):
//   (1) Draw a single closed, non-branching, non-crossing loop through the
//       centres of some cells of the 5x12 grid, stepping orthogonally. The
//       loop may run alongside itself in adjacent cells.
//   (2) Every white circle must be passed straight through, with a 90-degree
//       turn in at least one of the two cells visited on either side of it.
//   (3) Every black circle must be turned on (90 degrees), and the loop must
//       go straight through both of the cells visited on either side of it.
// No rules are omitted.
//
// Each 5x12 Raw board cell holds a loop shape code (1..7): OFF, straight
// HORIZ/VERT, or one of the four 90-degree turns UL/UR/DL/DR. To close the
// single loop without forbidding adjacent parallel strands, an expanded 9x23
// binary Var layer VL subdivides the board: odd-odd nodes represent cells,
// odd-even and even-odd nodes represent horizontal/vertical grid edges, and
// even-even nodes are fixed-OFF corners. Tying adjacent cells to their shared
// edge node enforces edge agreement, so the ON nodes of VL are the exact
// 1-subdivision of the 2-regular used-edge graph; ConnectedValues on VL=ON
// therefore enforces a single non-empty simple cycle.

const OFF = 1, HORIZ = 2, VERT = 3, UL = 4, UR = 5, DL = 6, DR = 7;
const ALL_SHAPES = [OFF, HORIZ, VERT, UL, UR, DL, DR];
const NODE_OFF = 1, NODE_ON = 2;

const usesUp = s => s === VERT || s === UL || s === UR;
const usesDown = s => s === VERT || s === DL || s === DR;
const usesLeft = s => s === HORIZ || s === UL || s === DL;
const usesRight = s => s === HORIZ || s === UR || s === DR;
const isTurn = s => s >= UL;

const ROWS = 5, COLS = 12;
const shape = new Shape(`${ROWS}x${COLS}`, 7, 'Raw');
const graph = cellGraph(shape);
const gridCells = graph.cells();

// 15 circle clues (1-indexed [row, col]), transcribed from the source clue table.
const WHITE_CIRCLES = [
  [2, 2], [2, 3], [2, 6], [2, 7], [2, 10], [2, 11],
  [3, 1],
  [4, 2], [4, 3], [4, 6], [4, 10], [4, 11],
].map(([r, c]) => makeCellId(r, c));

const BLACK_CIRCLES = [
  [2, 5],
  [3, 6], [3, 9],
].map(([r, c]) => makeCellId(r, c));

// Border cells cannot use edges leading off the 5x12 grid.
const borderDomains = gridCells.flatMap(cell => {
  const { row, col } = parseCellId(cell);
  const allowed = ALL_SHAPES.filter(s =>
    !(row === 1 && usesUp(s)) && !(row === ROWS && usesDown(s)) &&
    !(col === 1 && usesLeft(s)) && !(col === COLS && usesRight(s)));
  return allowed.length < ALL_SHAPES.length ? [new Given(cell, ...allowed)] : [];
});

// Expanded 9x23 subdivision layer: (2r-1, 2c-1) = cell, (2r-1, 2c) = right edge,
// (2r, 2c-1) = down edge, (2r, 2c) = fixed-OFF corner.
const EXP_ROWS = 2 * ROWS - 1;
const EXP_COLS = 2 * COLS - 1;
const layer = cellGraph(`${EXP_ROWS}x${EXP_COLS}~7~Raw`).makeOverlay('VL');
const loopVar = layer.toVar('loop subdivision');
const layerNode = (r, c) => loopVar.cell(r, c);

const cornerNodes = layer.cells().filter(id => {
  const { row, col } = parseCellId(layer.gridAt(id));
  return row % 2 === 0 && col % 2 === 0;
});

const layerDomains = [
  layer.makeReplicate(new Given(layerNode(1, 1), NODE_OFF, NODE_ON)),
  layer.makeReplicate(new Given(layerNode(1, 1), NODE_OFF), cornerNodes),
];

// Pair keys tying a board shape code to a binary VL node (NODE_ON iff pred holds).
const tieKey = pred => Pair.fnToKey((s, flag) => pred(s) === (flag === NODE_ON), shape);
const keyOnLoop = tieKey(s => s !== OFF);
const keyRight = tieKey(usesRight);
const keyLeft = tieKey(usesLeft);
const keyDown = tieKey(usesDown);
const keyUp = tieKey(usesUp);

// Each board cell ties to its subdivision cell node and to its incident edge nodes.
// Sharing an edge node between two adjacent cells enforces edge agreement.
const subdivisionLinks = gridCells.flatMap(cell => {
  const { row: r, col: c } = parseCellId(cell);
  const right = graph.step(cell, 0, 1);
  const down = graph.step(cell, 1, 0);
  const rightEdge = right ? layerNode(2 * r - 1, 2 * c) : null;
  const downEdge = down ? layerNode(2 * r, 2 * c - 1) : null;
  return [
    new Pair(keyOnLoop, 'cell-on', cell, layerNode(2 * r - 1, 2 * c - 1)),
    ...(right ? [
      new Pair(keyRight, 'edge-r', cell, rightEdge),
      new Pair(keyLeft, 'edge-l', right, rightEdge),
    ] : []),
    ...(down ? [
      new Pair(keyDown, 'edge-d', cell, downEdge),
      new Pair(keyUp, 'edge-u', down, downEdge),
    ] : []),
  ];
});

const DIRS = ['up', 'down', 'left', 'right'];
const dirStep = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
const usesDir = { up: usesUp, down: usesDown, left: usesLeft, right: usesRight };
const oppositeUses = { up: usesDown, down: usesUp, left: usesRight, right: usesLeft };
const presentDirs = cell => DIRS.filter(d => graph.step(cell, ...dirStep[d]));

// White circle NFA over [center, ...presentNeighbours]: center is HORIZ or VERT
// with both endpoints on-grid, both loop-adjacent neighbours connect back, and
// at least one of those two neighbours is a turn.
const whiteSpecs = new Map();
function whiteSpecFor(dirs) {
  const key = dirs.join(',');
  if (!whiteSpecs.has(key)) {
    const hasHoriz = dirs.includes('left') && dirs.includes('right');
    const hasVert = dirs.includes('up') && dirs.includes('down');
    whiteSpecs.set(key, NFA.encodeSpec({
      startState: { phase: 'center' },
      transition: (state, value) => {
        if (state.phase === 'center') {
          if (value === HORIZ && hasHoriz) return { phase: 'dir', idx: 0, axis: 'h', sawTurn: false };
          if (value === VERT && hasVert) return { phase: 'dir', idx: 0, axis: 'v', sawTurn: false };
          return undefined;
        }
        if (state.phase !== 'dir') return undefined;
        const dir = dirs[state.idx];
        const onAxis = (state.axis === 'h' && (dir === 'left' || dir === 'right')) ||
          (state.axis === 'v' && (dir === 'up' || dir === 'down'));
        if (onAxis && !oppositeUses[dir](value)) return undefined;
        const sawTurn = state.sawTurn || (onAxis && isTurn(value));
        const idx = state.idx + 1;
        if (idx < dirs.length) return { phase: 'dir', idx, axis: state.axis, sawTurn };
        return sawTurn ? { phase: 'done' } : undefined;
      },
      accept: state => state.phase === 'done',
    }, shape));
  }
  return whiteSpecs.get(key);
}

const whiteRules = WHITE_CIRCLES.map(cell => {
  const dirs = presentDirs(cell);
  const neighbours = dirs.map(d => graph.step(cell, ...dirStep[d]));
  return new NFA(whiteSpecFor(dirs), 'masyu-white', cell, ...neighbours);
});

// Black circle NFA over [center, ...presentNeighbours]: center is a turn whose
// two used directions are on-grid, and the neighbour in each used direction goes
// straight along that same axis.
const blackSpecs = new Map();
function blackSpecFor(dirs) {
  const key = dirs.join(',');
  if (!blackSpecs.has(key)) {
    blackSpecs.set(key, NFA.encodeSpec({
      startState: { phase: 'center' },
      transition: (state, value) => {
        if (state.phase === 'center') {
          if (!isTurn(value)) return undefined;
          for (const d of DIRS) {
            if (usesDir[d](value) && !dirs.includes(d)) return undefined;
          }
          return { phase: 'dir', idx: 0, shapeVal: value };
        }
        if (state.phase !== 'dir') return undefined;
        const dir = dirs[state.idx];
        if (usesDir[dir](state.shapeVal)) {
          const required = (dir === 'up' || dir === 'down') ? VERT : HORIZ;
          if (value !== required) return undefined;
        }
        const idx = state.idx + 1;
        return idx < dirs.length ? { phase: 'dir', idx, shapeVal: state.shapeVal } : { phase: 'done' };
      },
      accept: state => state.phase === 'done',
    }, shape));
  }
  return blackSpecs.get(key);
}

const blackRules = BLACK_CIRCLES.map(cell => {
  const dirs = presentDirs(cell);
  const neighbours = dirs.map(d => graph.step(cell, ...dirStep[d]));
  return new NFA(blackSpecFor(dirs), 'masyu-black', cell, ...neighbours);
});

return [
  shape,
  loopVar,
  ...borderDomains,
  ...layerDomains,
  ...subdivisionLinks,
  new ConnectedValues('VL', NODE_ON),
  ...whiteRules,
  ...blackRules,
];
