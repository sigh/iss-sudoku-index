// Title: Nurikabe
// Author: Jakhob & wooferzfg
// Video: https://www.youtube.com/watch?v=p7G1jRv64Ks
// Source: https://sudokupad.app/461uk6qjh2

// Rules (20x20 Nurikabe):
// - Shade some cells so that all shaded cells form one orthogonally connected
//   area and no 2x2 region is entirely shaded.
// - Clues cannot be shaded; every orthogonally connected area of unshaded cells
//   contains exactly one clue, whose value is the size of that area.
// - Solution entry convention: enter 1 in every non-clue island cell and 2 in
//   every non-island (shaded) cell; printed single-digit clues keep their value.
//
// Encoding:
// - The 20x20 Raw board (values 1-16) holds the solution convention directly:
//   1 = island, 2 = sea on non-clue cells, exact printed digit (1..6) on the 28
//   single-digit clues, and 1 on the 5 two-digit text clues.
// - A 20x20 overlay VL partitions the grid into 16 classes:
//     1..14 = the 13 islands of size >= 5 plus the widest size-4 clue (R16C16),
//     15    = shaded sea (221 cells),
//     16    = the remaining 19 small islands (sizes 1..4).
// - ConnectedValues enforces exact sizes and single-component connectivity for
//   the sea (value 15, size 221) and each of the 14 labelled islands (1..14).
// - Orthogonal edge pairs on VL require adjacent non-sea cells to share their VL
//   label, separating all 14 labelled islands from each other and from class 16.
// - Each of the 19 small clues (sizes 1..4) is encoded on VL as an Or over every
//   connected shape S containing the clue (avoiding other clues and their
//   orthogonal neighbours), pinning S to 16 and its orthogonal moat to 15 (sea).
// - Because all 33 islands are pairwise disjoint and sum to 179 cells, sizing
//   the sea at 400 - 179 = 221 leaves no cells for clueless islands.

const SIZE = 20;
const ISLAND = 1;
const SEA = 2;
const VL_SEA = 15;
const VL_SMALL = 16;

const shape = new Shape(`${SIZE}x${SIZE}`, '1-16', 'Raw');
const graph = cellGraph(shape);
const vl = graph.makeOverlay('VL');
const vlVar = vl.toVar('islands');

// All 33 island clues from the 28 given digits and 5 two-digit text clues.
const CLUES = [
  [1, 5, 3], [1, 10, 3], [1, 16, 6],
  [2, 6, 4],
  [3, 3, 3], [3, 8, 5], [3, 18, 2],
  [4, 12, 5], [4, 19, 2],
  [5, 6, 4], [5, 9, 5], [5, 16, 4],
  [6, 2, 2], [6, 14, 5],
  [8, 4, 3], [8, 12, 10], [8, 20, 6],
  [9, 6, 3], [9, 17, 5],
  [10, 10, 4], [10, 13, 4],
  [11, 6, 3], [11, 19, 5],
  [12, 4, 11], [12, 9, 10],
  [13, 2, 4],
  [15, 2, 1],
  [16, 8, 2], [16, 11, 19], [16, 16, 4],
  [18, 13, 3],
  [19, 4, 2], [19, 19, 27],
].map(([row, col, size], index) => ({
  index,
  row,
  col,
  size,
  cell: makeCellId(row, col),
}));

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const inBounds = (r, c) => r >= 1 && r <= SIZE && c >= 1 && c <= SIZE;
const posKey = (r, c) => (r - 1) * SIZE + (c - 1);
const keyToRC = (k) => [Math.floor(k / SIZE) + 1, (k % SIZE) + 1];

// Any cell that is another clue or orthogonally adjacent to another clue cannot
// belong to this clue's island, since every clue cell is unshaded.
const blockedFor = (clueIdx) => {
  const blocked = new Set();
  for (const other of CLUES) {
    if (other.index === clueIdx) continue;
    blocked.add(posKey(other.row, other.col));
    for (const [dr, dc] of DIRS) {
      const nr = other.row + dr;
      const nc = other.col + dc;
      if (inBounds(nr, nc)) blocked.add(posKey(nr, nc));
    }
  }
  return blocked;
};

// Enumerate all connected shapes of exact size containing clue, avoiding blocked.
const enumerateShapes = (clue) => {
  const blocked = blockedFor(clue.index);
  const start = posKey(clue.row, clue.col);
  const seen = new Set();
  const shapes = [];

  const dfs = (cells) => {
    if (cells.length === clue.size) {
      shapes.push(cells);
      return;
    }
    const frontier = new Set();
    for (const k of cells) {
      const [r, c] = keyToRC(k);
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const nk = posKey(nr, nc);
        if (!blocked.has(nk) && !cells.includes(nk)) frontier.add(nk);
      }
    }
    for (const nk of frontier) {
      const next = [...cells, nk].sort((a, b) => a - b);
      const sig = next.join(',');
      if (!seen.has(sig)) {
        seen.add(sig);
        dfs(next);
      }
    }
  };

  dfs([start]);
  return shapes;
};

// Partition clues: 14 labelled islands on VL (all 13 of size >= 5 plus the
// widest size-4 clue), and the remaining 19 small clues as exact shape Or's.
const NUM_VL_ISLANDS = 14;
const smallWithShapes = CLUES
  .filter(c => c.size <= 4)
  .map(c => ({ clue: c, shapes: enumerateShapes(c) }))
  .sort((a, b) => a.shapes.length - b.shapes.length);

const smallEntries = smallWithShapes.slice(0, CLUES.length - NUM_VL_ISLANDS);
const smallIndices = new Set(smallEntries.map(e => e.clue.index));
const vlClues = CLUES
  .filter(c => !smallIndices.has(c.index))
  .map((c, idx) => ({ ...c, label: idx + 1 }));

// Cells reachable by at least one valid shape of a small-Or island.
const smallReachable = new Set();
for (const { shapes } of smallEntries) {
  for (const cells of shapes) {
    for (const k of cells) smallReachable.add(k);
  }
}

const allCells = [];
for (let r = 1; r <= SIZE; r++) {
  for (let c = 1; c <= SIZE; c++) allCells.push(makeCellId(r, c));
}

const clueByKey = new Map(CLUES.map(c => [posKey(c.row, c.col), c]));

// Any 2x2 block containing a clue cell already holds an unshaded cell; on every
// clue-free 2x2 block, all four cells hold 1 (island) or 2 (sea) on the board.
const clueFreeBlockOrigins = [];
for (let r = 1; r < SIZE; r++) {
  for (let c = 1; c < SIZE; c++) {
    if (
      !clueByKey.has(posKey(r, c)) &&
      !clueByKey.has(posKey(r, c + 1)) &&
      !clueByKey.has(posKey(r + 1, c)) &&
      !clueByKey.has(posKey(r + 1, c + 1))
    ) {
      clueFreeBlockOrigins.push(makeCellId(r, c));
    }
  }
}

const totalIslandCells = CLUES.reduce((s, c) => s + c.size, 0);
const totalSeaCells = SIZE * SIZE - totalIslandCells;

// Board clue pins: single-digit clues keep their printed digit; two-digit text
// clues (size >= 10) hold 1 (island).
const cluePins = CLUES.map(
  c => new Given(c.cell, c.size <= 9 ? c.size : ISLAND),
);

const no2x2Sea = graph.makeReplicate(
  new Quad('R1C1', ISLAND),
  clueFreeBlockOrigins,
);

// VL overlay: clue pins, non-small-reachable exclusion, sea & island sizing.
const vlCluePins = [
  ...vlClues.map(vc => new Given(vlVar.cell(vc.row, vc.col), vc.label)),
  vl.makeReplicate(
    new Given(vlVar.cell(1, 1), VL_SMALL),
    smallEntries.map(({ clue }) => vlVar.cell(clue.row, clue.col)),
  ),
];

const notSmallReachableCells = [];
for (let r = 1; r <= SIZE; r++) {
  for (let c = 1; c <= SIZE; c++) {
    if (!smallReachable.has(posKey(r, c))) {
      notSmallReachableCells.push(vlVar.cell(r, c));
    }
  }
}
const nonSmallVals = Array.from({ length: VL_SEA }, (_, i) => i + 1);
const vlNonSmallDomain = vl.makeReplicate(
  new Given(vlVar.cell(1, 1), ...nonSmallVals),
  notSmallReachableCells,
);

const vlConnected = [
  new ConnectedValues('VL', [VL_SEA], totalSeaCells),
  ...vlClues.map(vc => new ConnectedValues('VL', [vc.label], vc.size)),
];

// Link every non-clue board cell to VL: board = 2 iff VL = VL_SEA, else 1.
const boardVlKey = Pair.fnToKey(
  (b, v) => (b === ISLAND && v !== VL_SEA) || (b === SEA && v === VL_SEA),
  shape,
);
const vlBoardLinks = allCells
  .filter((_, k) => !clueByKey.has(k))
  .map(cell => new Pair(boardVlKey, 'board-vl', cell, vl.at(cell)));

// Edge separation on VL: adjacent non-sea cells must hold the same VL label,
// separating all 14 labelled islands from each other and from VL_SMALL.
const vlSepKey = Pair.fnToKey(
  (a, b) => a === VL_SEA || b === VL_SEA || a === b,
  shape,
);
const horizOrigins = [];
const vertOrigins = [];
for (let r = 1; r <= SIZE; r++) {
  for (let c = 1; c <= SIZE; c++) {
    if (c < SIZE) horizOrigins.push(vlVar.cell(r, c));
    if (r < SIZE) vertOrigins.push(vlVar.cell(r, c));
  }
}
const vlEdgeSeparation = [
  vl.makeReplicate(
    new Pair(vlSepKey, 'vl-sep', vlVar.cell(1, 1), vlVar.cell(1, 2)),
    horizOrigins,
  ),
  vl.makeReplicate(
    new Pair(vlSepKey, 'vl-sep', vlVar.cell(1, 1), vlVar.cell(2, 1)),
    vertOrigins,
  ),
];

// Small islands (19 clues, sizes 1..4): exact shape (VL_SMALL) + moat (VL_SEA).
const smallCommonSea = new Set();
const smallCommonSmall = new Set();
const smallIslandOrs = [];
for (const { clue, shapes } of smallEntries) {
  const clueKey = posKey(clue.row, clue.col);
  const branches = shapes.map(cells => {
    const cellSet = new Set(cells);
    const moat = new Set();
    for (const k of cells) {
      const [r, c] = keyToRC(k);
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const nk = posKey(nr, nc);
        if (!cellSet.has(nk)) moat.add(nk);
      }
    }
    const req = new Map();
    for (const k of cells) if (k !== clueKey) req.set(k, VL_SMALL);
    for (const k of moat) req.set(k, VL_SEA);
    return req;
  });

  // Factor out cells forced to the same VL state in every valid shape.
  const common = new Map();
  for (const [k, val] of branches[0]) {
    if (branches.every(b => b.get(k) === val)) {
      common.set(k, val);
      if (val === VL_SEA) smallCommonSea.add(k);
      else smallCommonSmall.add(k);
    }
  }
  if (branches.length === 1) continue;

  const orBranches = branches.map(req => {
    const parts = [];
    for (const [k, val] of req) {
      if (common.has(k)) continue;
      const [r, c] = keyToRC(k);
      parts.push(new Given(vlVar.cell(r, c), val));
    }
    return parts.length === 1 ? parts[0] : new And(parts);
  });
  smallIslandOrs.push(new Or(orBranches));
}

const smallForcedGivens = [
  ...(smallCommonSea.size >= 4
    ? [vl.makeReplicate(
        new Given(vlVar.cell(1, 1), VL_SEA),
        [...smallCommonSea].map(k => vlVar.cell(...keyToRC(k))),
      )]
    : [...smallCommonSea].map(k => new Given(vlVar.cell(...keyToRC(k)), VL_SEA))),
  ...[...smallCommonSmall].map(
    k => new Given(vlVar.cell(...keyToRC(k)), VL_SMALL),
  ),
];

return [
  shape,
  vlVar,
  ...cluePins,
  no2x2Sea,
  ...vlCluePins,
  vlNonSmallDomain,
  ...vlConnected,
  ...vlBoardLinks,
  ...vlEdgeSeparation,
  ...smallForcedGivens,
  ...smallIslandOrs,
];
