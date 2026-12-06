// Title: Limbo
// Author: Testarossa
// Video: https://www.youtube.com/watch?v=23jE9PBUmQI
// Source: https://sudokupad.app/n4qHMLbtTd

// Rules encoded (all four stages):
// 1. Shikaku: partition the 9x9 grid into 18 rectangles/squares, each
//    containing exactly one of the 18 given digits (whose sum is 81) and
//    having area equal to that digit.
// 2. Star battle: place stars so each Shikaku piece has 1 star, each row,
//    column, and 3x3 box has 2 stars, and no two stars touch orthogonally
//    or diagonally.
// 3. Masyu: stars act as Masyu circles (black on a given digit, white
//    otherwise). Draw one non-branching non-intersecting closed loop passing
//    through all circles: straight through white circles with a turn in at
//    least one adjacent cell along the loop; turning on black circles with
//    straight segments through both adjacent cells.
// 4. Killer sudoku: normal 9x9 sudoku rules apply; drawn cages {R5C5, R6C5}
//    and {R6C7} and every orthogonally connected group of cells not visited
//    by the Masyu loop act as killer cages (distinct digits) sharing one
//    common sum, which equals the single-cell drawn cage R6C7 (<= 9).

const OFF = 1;
const ON = 2;

const shape = new Shape('9x9');
const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// 18 given digits from the puzzle grid (also the Shikaku area clues and
// black-circle markers for Stages 1-3).
const GIVENS = [
  ['R1C3', 8], ['R1C9', 4],
  ['R2C1', 4], ['R2C7', 2],
  ['R3C3', 3], ['R3C4', 5], ['R3C9', 6],
  ['R4C3', 6], ['R4C4', 2], ['R4C8', 4],
  ['R5C6', 3],
  ['R7C1', 8], ['R7C5', 3],
  ['R8C1', 2], ['R8C6', 4], ['R8C7', 8],
  ['R9C1', 5], ['R9C7', 4],
];

const givenSet = new Set(GIVENS.map(([cell]) => cell));
const givens = GIVENS.map(([cell, val]) => new Given(cell, val));

// --- Stage 1: Shikaku ---
// Enumerate every in-grid rectangle of the required area containing a given
// and no other given. Each piece has at most 9 candidates, held in VK1..VK18.
// Because the 18 given areas sum to 81, pairwise disjointness implies exact
// coverage of the 9x9 grid.
const shikakuCandidates = GIVENS.map(([givenCell, area]) => {
  const { row: gr, col: gc } = parseCellId(givenCell);
  const rects = [];
  for (let h = 1; h <= area; h++) {
    if (area % h !== 0) continue;
    const w = area / h;
    for (let r0 = Math.max(1, gr - h + 1); r0 <= Math.min(9 - h + 1, gr); r0++) {
      for (let c0 = Math.max(1, gc - w + 1); c0 <= Math.min(9 - w + 1, gc); c0++) {
        const cells = [];
        let ok = true;
        for (let r = r0; r < r0 + h && ok; r++) {
          for (let c = c0; c < c0 + w && ok; c++) {
            const id = makeCellId(r, c);
            if (id !== givenCell && givenSet.has(id)) ok = false;
            cells.push(id);
          }
        }
        if (ok) rects.push({ cells, cellSet: new Set(cells) });
      }
    }
  }
  return rects;
});

const shikakuVar = new Var('K', 'shikaku', GIVENS.length);
const shikakuDomains = shikakuCandidates.map((rects, i) => new Given(
  shikakuVar.cell(i + 1),
  ...Array.from({ length: rects.length }, (_, k) => k + 1),
));

const rectsOverlap = (a, b) => a.cells.some(cell => b.cellSet.has(cell));
const shikakuDisjoint = [];
for (let i = 0; i < shikakuCandidates.length; i++) {
  for (let j = i + 1; j < shikakuCandidates.length; j++) {
    const ri = shikakuCandidates[i];
    const rj = shikakuCandidates[j];
    const hasConflict = ri.some(a => rj.some(b => rectsOverlap(a, b)));
    if (!hasConflict) continue;
    // Allow (a, b) iff candidate a of piece i and candidate b of piece j are disjoint.
    const key = Pair.fnToKey(
      (a, b) => a <= ri.length && b <= rj.length && !rectsOverlap(ri[a - 1], rj[b - 1]),
      geometry,
    );
    shikakuDisjoint.push(new Pair(
      key,
      `shikaku-disjoint-${i + 1}-${j + 1}`,
      shikakuVar.cell(i + 1),
      shikakuVar.cell(j + 1),
    ));
  }
}

// --- Stage 2: Star Battle ---
// VS holds OFF (1) / ON (2) for stars on the 9x9 grid.
const starLayer = graph.makeOverlay('VS');
const starVar = starLayer.toVar('stars');
const notBothOnKey = Pair.fnToKey((a, b) => !(a === ON && b === ON), geometry);

const starDomains = starLayer.makeReplicate(new Given(starVar.cell(1, 1), OFF, ON));
const starHouseCounts = graph.rowsColumnsBoxes().map(
  cells => new ContainExact(`${ON}_${ON}`, ...starLayer.at(cells)),
);
// No two stars adjacent horizontally, vertically, or diagonally.
const starNoTouch = [
  starLayer.makeReplicate(
    new Pair(notBothOnKey, 'star-no-touch', starVar.cell(1, 1), starVar.cell(1, 2)),
    starLayer.at(graph.cells().filter(cell => parseCellId(cell).col < 9)),
  ),
  starLayer.makeReplicate(
    new Pair(notBothOnKey, 'star-no-touch', starVar.cell(1, 1), starVar.cell(2, 1)),
    starLayer.at(graph.cells().filter(cell => parseCellId(cell).row < 9)),
  ),
  starLayer.makeReplicate(
    [
      new Pair(notBothOnKey, 'star-no-touch', starVar.cell(1, 1), starVar.cell(2, 2)),
      new Pair(notBothOnKey, 'star-no-touch', starVar.cell(1, 2), starVar.cell(2, 1)),
    ],
    starLayer.at(graph.cells().filter((cell) => {
      const { row, col } = parseCellId(cell);
      return row < 9 && col < 9;
    })),
  ),
];
const starPerShikaku = shikakuCandidates.map((rects, i) => {
  if (rects.length === 1) {
    return new ContainExact(`${ON}`, ...starLayer.at(rects[0].cells));
  }
  return new Or(rects.map((rect, idx) => new And([
    new Given(shikakuVar.cell(i + 1), idx + 1),
    new ContainExact(`${ON}`, ...starLayer.at(rect.cells)),
  ])));
});

// --- Stage 3: Masyu ---
// 17x17 expanded layer VL: odd-odd nodes are cells, odd-even and even-odd
// nodes are edges between adjacent cells, even-even nodes are corners (OFF).
// Every ON cell has degree 2 and every OFF cell has degree 0; ConnectedValues
// on ON proves the used cells and edges form a single closed loop.
const loopLayer = cellGraph('17x17~2~Raw').makeOverlay('VL');
const loopVar = loopLayer.toVar('loop');
const loopNode = (r, c) => loopVar.cell(r, c);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return loopNode(2 * row - 1, 2 * col - 1);
};
const edgeNode = (r1, c1, r2, c2) => {
  if (r1 < 1 || r1 > 9 || c1 < 1 || c1 > 9 || r2 < 1 || r2 > 9 || c2 < 1 || c2 > 9) {
    return null;
  }
  return loopNode(r1 + r2 - 1, c1 + c2 - 1);
};

const loopDomains = loopLayer.makeReplicate(new Given(loopNode(1, 1), OFF, ON));
const loopCornerCells = [];
for (let r = 2; r < 17; r += 2) {
  for (let c = 2; c < 17; c += 2) {
    loopCornerCells.push(loopNode(r, c));
  }
}
const loopCorners = loopLayer.makeReplicate(new Given(loopNode(1, 1), OFF), loopCornerCells);

// State { on, used }: first symbol is the cell node (ON/OFF); remaining
// symbols are its incident edge nodes, requiring 2 ON edges iff on === true.
const degreeSpec = NFA.encodeSpec({
  startState: { on: null, used: 0 },
  transition: ({ on, used }, value) => {
    if (on === null) return { on: value === ON, used };
    const nextUsed = used + (value === ON ? 1 : 0);
    return nextUsed <= (on ? 2 : 0) ? { on, used: nextUsed } : undefined;
  },
  accept: ({ on, used }) => used === (on ? 2 : 0),
}, geometry);

const loopDegrees = graph.cells().map((cell) => {
  const vertex = cellNode(cell);
  return new NFA(degreeSpec, 'loop-degree', vertex, ...loopLayer.neighbours(vertex));
});

// Star implies loop visits cell (redundant with circle edge rules below, but
// directly links star and loop cell nodes).
const starOnLoopKey = Pair.fnToKey((star, onLoop) => star === OFF || onLoop === ON, geometry);
const starOnLoop = graph.cells().map(
  cell => new Pair(starOnLoopKey, 'star-on-loop', starLayer.at(cell), cellNode(cell)),
);

// Masyu black/white circle rules at every cell:
// - Given cell with star = black circle: turn at (r,c) and go straight through
//   both adjacent loop cells (both 2-step arms use both edges).
// - Non-given cell with star = white circle: go straight through (r,c) and turn
//   in at least one adjacent loop cell (not both continuation edges ON).
const masyuCircles = graph.cells().map((cell) => {
  const { row: r, col: c } = parseCellId(cell);
  const starCell = starLayer.at(cell);
  if (givenSet.has(cell)) {
    const turnBranches = [[-1, -1], [-1, 1], [1, -1], [1, 1]].flatMap(([dr, dc]) => {
      const eV1 = edgeNode(r, c, r + dr, c);
      const eV2 = edgeNode(r + dr, c, r + 2 * dr, c);
      const eH1 = edgeNode(r, c, r, c + dc);
      const eH2 = edgeNode(r, c + dc, r, c + 2 * dc);
      if (!eV1 || !eV2 || !eH1 || !eH2) return [];
      return [new And([
        new Given(eV1, ON),
        new Given(eV2, ON),
        new Given(eH1, ON),
        new Given(eH2, ON),
      ])];
    });
    return new Or([new Given(starCell, OFF), ...turnBranches]);
  }

  const straightBranches = [];
  if (c >= 2 && c <= 8) {
    const eL = edgeNode(r, c, r, c - 1);
    const eR = edgeNode(r, c, r, c + 1);
    const eL2 = edgeNode(r, c - 1, r, c - 2);
    const eR2 = edgeNode(r, c + 1, r, c + 2);
    const parts = [new Given(eL, ON), new Given(eR, ON)];
    if (eL2 && eR2) parts.push(new Pair(notBothOnKey, 'white-turn', eL2, eR2));
    straightBranches.push(new And(parts));
  }
  if (r >= 2 && r <= 8) {
    const eU = edgeNode(r, c, r - 1, c);
    const eD = edgeNode(r, c, r + 1, c);
    const eU2 = edgeNode(r - 1, c, r - 2, c);
    const eD2 = edgeNode(r + 1, c, r + 2, c);
    const parts = [new Given(eU, ON), new Given(eD, ON)];
    if (eU2 && eD2) parts.push(new Pair(notBothOnKey, 'white-turn', eU2, eD2));
    straightBranches.push(new And(parts));
  }
  if (straightBranches.length === 0) return new Given(starCell, OFF);
  return new Or([new Given(starCell, OFF), ...straightBranches]);
});

// --- Stage 4: Killer Sudoku ---
// Drawn cages from the puzzle grid: {R5C5, R6C5} and {R6C7} (no printed total).
// Because {R6C7} is a single-cell killer cage, the common killer total equals
// the digit in R6C7 (<= 9).
const drawnCageSum = new Arrow('R6C7', 'R5C5', 'R6C5');

// Every maximal orthogonally connected component of OFF cells is a killer cage
// of distinct digits in 1..9 summing to R6C7 <= 9, so its size is at most 3
// (1 + 2 + 3 + 4 = 10 > 9). Each component is uniquely anchored at its
// reading-order minimum cell (r, c), where none of up(r, c), left(r, c), or
// the J-tromino pair (right(r, c), up(right(r, c))) can be OFF. Conversely,
// every non-root cell of any size-1..3 polyomino satisfies one of those skip
// conditions, while any larger component fails at its reading-order minimum.
const ROOTED_SHAPES = [
  [[0, 0]],
  [[0, 0], [0, 1]],
  [[0, 0], [1, 0]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [0, 1], [1, 0]],
  [[0, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [1, -1], [1, 0]],
];

const sharesSudokuHouse = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return pa.row === pb.row || pa.col === pb.col ||
    (Math.floor((pa.row - 1) / 3) === Math.floor((pb.row - 1) / 3) &&
     Math.floor((pa.col - 1) / 3) === Math.floor((pb.col - 1) / 3));
};

const complementKillerCages = graph.cells().map((cell) => {
  const { row: r, col: c } = parseCellId(cell);
  const branches = [new Given(cellNode(cell), ON)];
  if (r > 1) branches.push(new Given(cellNode(makeCellId(r - 1, c)), OFF));
  if (c > 1) branches.push(new Given(cellNode(makeCellId(r, c - 1)), OFF));
  if (r > 1 && c < 9) {
    branches.push(new And([
      new Given(cellNode(makeCellId(r, c + 1)), OFF),
      new Given(cellNode(makeCellId(r - 1, c + 1)), OFF),
    ]));
  }

  for (const deltas of ROOTED_SHAPES) {
    const coords = deltas.map(([dr, dc]) => [r + dr, c + dc]);
    if (coords.some(([rr, cc]) => rr < 1 || rr > 9 || cc < 1 || cc > 9)) continue;
    const polyCells = coords.map(([rr, cc]) => makeCellId(rr, cc));
    // A multi-cell cage containing R6C7 would sum strictly above R6C7.
    if (polyCells.length >= 2 && polyCells.includes('R6C7')) continue;
    // A single-cell cage seeing R6C7 cannot equal R6C7 under normal sudoku.
    if (polyCells.length === 1 && polyCells[0] !== 'R6C7' && sharesSudokuHouse(polyCells[0], 'R6C7')) {
      continue;
    }

    const polySet = new Set(polyCells);
    const borderSet = new Set();
    for (const pc of polyCells) {
      for (const nb of graph.neighbours(pc)) {
        if (!polySet.has(nb)) borderSet.add(nb);
      }
    }

    const parts = [
      ...polyCells.map(pc => new Given(cellNode(pc), OFF)),
      ...[...borderSet].map(bc => new Given(cellNode(bc), ON)),
    ];
    if (polyCells.length === 1) {
      if (polyCells[0] !== 'R6C7') parts.push(new SameValues(2, 'R6C7', polyCells[0]));
    } else {
      parts.push(new Arrow('R6C7', ...polyCells));
      if (polyCells.length === 3) {
        for (let i = 0; i < 3; i++) {
          for (let j = i + 1; j < 3; j++) {
            if (!sharesSudokuHouse(polyCells[i], polyCells[j])) {
              parts.push(new AllDifferent(polyCells[i], polyCells[j]));
            }
          }
        }
      }
    }
    branches.push(new And(parts));
  }
  return new Or(branches);
});

return [
  shape,
  ...givens,
  shikakuVar,
  ...shikakuDomains,
  ...shikakuDisjoint,
  starVar,
  starDomains,
  ...starHouseCounts,
  ...starNoTouch,
  ...starPerShikaku,
  loopVar,
  loopDomains,
  loopCorners,
  ...loopDegrees,
  new ConnectedValues('VL', ON),
  ...starOnLoop,
  ...masyuCircles,
  drawnCageSum,
  ...complementKillerCages,
];
