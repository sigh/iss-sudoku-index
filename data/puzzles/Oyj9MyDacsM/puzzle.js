// Title: The Killer's Shadow
// Author: Sudokun
// Video: https://www.youtube.com/watch?v=Oyj9MyDacsM
// Source: https://sudokupad.app/ntxdy1l84j

// Rules encoded:
// - Normal 9x9 sudoku rules (rows, columns, 3x3 boxes contain 1-9).
// - Killer: each of the 7 drawn cages has distinct digits summing to its total.
// - Shadow: each killer cage has one shadow cage of the same shape under proper
//   0/90/180/270-degree rotation (no reflection) and the same sum, satisfying
//   killer rules, sharing at least one orthogonal edge with its own killer, and
//   overlapping no other killer or shadow. "Any other killer or shadow" is read
//   as disjoint from all 7 killers (including its own) and all 6 other shadows,
//   matching a separate adjacent shadow cage (and the Korean text stating it
//   cannot overlap another killer or another killer's shadow).
// - Minimum: the gray cell R4C9 is strictly smaller than all orthogonally
//   adjacent cells (R3C9, R5C9, R4C8).
// Omissions: none.

const GRID_SIZE = 9;
const graph = cellGraph('9x9');

// Drawn killer cages (totals and 1-indexed cells) from the puzzle payload.
const killerCages = [
  { total: 22, cells: ['R3C9', 'R4C9', 'R5C9', 'R6C9', 'R7C9', 'R8C9'] },
  { total: 14, cells: ['R9C5', 'R9C6'] },
  { total: 19, cells: ['R8C1', 'R8C2', 'R9C1'] },
  { total: 8,  cells: ['R8C4', 'R9C3', 'R9C4'] },
  { total: 25, cells: ['R3C1', 'R4C1', 'R5C1', 'R5C2', 'R6C1'] },
  { total: 28, cells: ['R2C6', 'R2C7', 'R3C7', 'R4C7'] },
  { total: 16, cells: ['R3C3', 'R4C2', 'R4C3', 'R4C4', 'R5C3'] },
];

// Drawn gray minimum cell (with 3 inward edge chevrons from R4C8, R3C9, R5C9).
const minimumCell = 'R4C9';

const killerCellSet = new Set(killerCages.flatMap(cage => cage.cells));

// Proper rotation (det = +1) keeps chirality: (r, c) -> (c, -r), then shift to (0, 0).
const rotateShape = (coords, turns) => {
  let pts = coords;
  for (let t = 0; t < turns; t++) {
    pts = pts.map(([r, c]) => [c, -r]);
  }
  const minR = Math.min(...pts.map(([r]) => r));
  const minC = Math.min(...pts.map(([, c]) => c));
  return pts
    .map(([r, c]) => [r - minR, c - minC])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};

const sharesOrthogonalEdge = (placed, originSet) =>
  placed.some(id => graph.neighbours(id).some(n => originSet.has(n)));

const getShadowCandidates = (cageCells) => {
  const originCoords = cageCells.map(id => {
    const { row, col } = parseCellId(id);
    return [row, col];
  });
  const originSet = new Set(cageCells);
  const shapesByKey = new Map();
  for (let turns = 0; turns < 4; turns++) {
    const shape = rotateShape(originCoords, turns);
    shapesByKey.set(shape.map(([r, c]) => `${r},${c}`).join(';'), shape);
  }
  const placedByKey = new Map();
  for (const shape of shapesByKey.values()) {
    const maxR = Math.max(...shape.map(([r]) => r));
    const maxC = Math.max(...shape.map(([, c]) => c));
    for (let baseR = 1; baseR <= GRID_SIZE - maxR; baseR++) {
      for (let baseC = 1; baseC <= GRID_SIZE - maxC; baseC++) {
        const placed = shape
          .map(([r, c]) => makeCellId(baseR + r, baseC + c))
          .sort((a, b) => {
            const pa = parseCellId(a);
            const pb = parseCellId(b);
            return pa.row - pb.row || pa.col - pb.col;
          });
        if (placed.some(id => killerCellSet.has(id))) continue;
        if (!sharesOrthogonalEdge(placed, originSet)) continue;
        placedByKey.set(placed.join(','), placed);
      }
    }
  }
  return [...placedByKey.values()];
};

const shadowInfos = killerCages.map((cage, idx) => {
  const candidates = getShadowCandidates(cage.cells);
  const unionCells = [...new Set(candidates.flat())];
  return { label: idx + 1, total: cage.total, size: cage.cells.length, candidates, unionCells };
});

const compareCellIds = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return pa.row - pb.row || pa.col - pb.col;
};

const reachableCells = [...new Set(shadowInfos.flatMap(info => info.unionCells))].sort(compareCellIds);
const EMPTY_LABEL = killerCages.length + 1;

// One label Var per cell reachable by at least one shadow: 1..7 = shadow cage owner, 8 = none.
// Disjointness of all shadows follows from each cell holding a single owner label.
const shadowVar = new Var('S', 'shadow cage labels', reachableCells.length);
const labelCell = new Map(reachableCells.map((id, idx) => [id, shadowVar.cell(idx + 1)]));

const labelDomains = reachableCells.map(id => {
  const allowed = [
    ...shadowInfos.filter(info => info.unionCells.includes(id)).map(info => info.label),
    EMPTY_LABEL,
  ];
  return new Given(labelCell.get(id), ...allowed);
});

// ContainExact pins the count of label k in unionCells to the cage's size, so the
// chosen Or branch's positive Givens forbid label k on all other reachable cells.
const shadowConstraints = shadowInfos.flatMap(info => [
  new ContainExact(
    Array(info.size).fill(info.label).join('_'),
    ...info.unionCells.map(id => labelCell.get(id)),
  ),
  new Or(info.candidates.map(placed => new And([
    ...placed.map(id => new Given(labelCell.get(id), info.label)),
    new Cage(info.total, ...placed),
  ]))),
]);

const minimumConstraints = graph.neighbours(minimumCell)
  .map(n => new GreaterThan(n, minimumCell));

return [
  new Shape('9x9'),
  ...killerCages.map(cage => new Cage(cage.total, ...cage.cells)),
  ...minimumConstraints,
  shadowVar,
  ...labelDomains,
  ...shadowConstraints,
];
