// Title: Pentomino Loop Sudoku
// Author: Jeremy Butler
// Video: https://www.youtube.com/watch?v=cEjvUqaI4oY
// Source: https://app.crackingthecryptic.com/webapp/2DTRn7hQqH

// Rules encoded (all clauses; none omitted):
// - Normal 9x9 Sudoku rules (digits 1-9 in rows, columns, and 3x3 boxes).
// - Place 10 different free pentominos in the grid without overlapping each
//   other or covering any given digit.
// - Each pentomino touches exactly two other pentominos orthogonally and all 10
//   form a single loop; each touching pair shares exactly one orthogonal cell
//   edge (and non-adjacent pairs share zero).
// - Each pentomino acts as a killer cage (no repeated digits; sum given by its
//   numeric corner clue), and each letter corner clue gives the shape of the
//   pentomino occupying that cell.
//
// Shape is widened to 12 values so Var cells can hold the 12 free pentomino
// shape ids (1-12), pentomino owner labels (1-10 plus 11=uncovered), and loop
// ranks (1-10). All 81 board cells are restricted back to 1-9.
//
// Every numeric corner clue lies in a distinct pentomino: distinct totals cannot
// share a cage, and the only equal totals (three 27s at R1C3, R3C8, R7C5) have
// pairwise Manhattan distances 7, 8, and 7, exceeding the max pentomino diameter
// of 4. Thus the 10 numeric corner clues anchor pentominos 1..10 one-to-one.

const shape = new Shape('9x9', 12);
const graph = cellGraph(shape);
const NONE = 11;

// Givens from the 9x9 grid.
const GIVENS = [
  ['R2C1', 2], ['R2C8', 7],
  ['R3C5', 4],
  ['R4C1', 8], ['R4C3', 3], ['R4C4', 4], ['R4C6', 7], ['R4C9', 5],
  ['R5C5', 5],
  ['R6C5', 9], ['R6C9', 7],
  ['R7C1', 1], ['R7C9', 8],
  ['R8C3', 8],
  ['R9C5', 2],
];

// Numeric corner clues (one anchor per pentomino, indexed 1..10).
const SUM_CLUES = [
  { id: 1, cell: 'R1C3', total: 27 },
  { id: 2, cell: 'R2C6', total: 15 },
  { id: 3, cell: 'R3C8', total: 27 },
  { id: 4, cell: 'R5C8', total: 16 },
  { id: 5, cell: 'R8C8', total: 18 },
  { id: 6, cell: 'R7C6', total: 24 },
  { id: 7, cell: 'R7C5', total: 27 },
  { id: 8, cell: 'R8C2', total: 23 },
  { id: 9, cell: 'R5C2', total: 19 },
  { id: 10, cell: 'R3C1', total: 28 },
];

// Letter corner clues (drawn top-left overlays naming pentomino shapes).
const LETTER_CLUES = {
  R1C2: 'L',
  R1C6: 'P',
  R3C9: 'U',
  R7C3: 'W',
  R8C7: 'X',
};

// Standard 12 free pentominos (id 1..12) as relative [dr, dc] cell offsets.
const PENTOMINOS = [
  { id: 1, name: 'F', cells: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]] },
  { id: 2, name: 'I', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]] },
  { id: 3, name: 'L', cells: [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]] },
  { id: 4, name: 'N', cells: [[0, 1], [1, 1], [2, 0], [2, 1], [3, 0]] },
  { id: 5, name: 'P', cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]] },
  { id: 6, name: 'T', cells: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]] },
  { id: 7, name: 'U', cells: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]] },
  { id: 8, name: 'V', cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
  { id: 9, name: 'W', cells: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]] },
  { id: 10, name: 'X', cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]] },
  { id: 11, name: 'Y', cells: [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]] },
  { id: 12, name: 'Z', cells: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]] },
];

const orientationsOf = (cells) => {
  const seen = new Set();
  const out = [];
  let cur = cells;
  for (let flip = 0; flip < 2; flip++) {
    for (let rot = 0; rot < 4; rot++) {
      const minR = Math.min(...cur.map(([r]) => r));
      const minC = Math.min(...cur.map(([, c]) => c));
      const norm = cur
        .map(([r, c]) => [r - minR, c - minC])
        .sort(([r1, c1], [r2, c2]) => (r1 - r2) || (c1 - c2));
      const key = norm.map(([r, c]) => `${r},${c}`).join(';');
      if (!seen.has(key)) {
        seen.add(key);
        out.push(norm);
      }
      cur = cur.map(([r, c]) => [c, -r]);
    }
    cur = cur.map(([r, c]) => [r, -c]);
  }
  return out;
};

const givenSet = new Set(GIVENS.map(([cell]) => cell));
const sumCellSet = new Set(SUM_CLUES.map(({ cell }) => cell));
const letterShapeSet = new Set(Object.values(LETTER_CLUES));
const letterCellList = Object.keys(LETTER_CLUES);

// Generate all rule-valid placements per anchored pentomino: in-grid, disjoint
// from givens and other sum-clue anchors, and carrying a clued letter shape iff
// covering that exact letter clue cell (since all 10 shapes are distinct and
// every letter clue cell must be covered by a pentomino of that shape).
const rawCandidates = new Map(SUM_CLUES.map(({ id, cell }) => {
  const anchor = parseCellId(cell);
  const cands = [];
  for (const pento of PENTOMINOS) {
    for (const ori of orientationsOf(pento.cells)) {
      for (const [dr, dc] of ori) {
        const r0 = anchor.row - dr;
        const c0 = anchor.col - dc;
        const placed = ori.map(([r, c]) => [r0 + r, c0 + c]);
        if (placed.some(([r, c]) => r < 1 || r > 9 || c < 1 || c > 9)) continue;
        const ids = placed.map(([r, c]) => makeCellId(r, c));
        if (ids.some((idCell) => givenSet.has(idCell))) continue;
        if (ids.some((idCell) => idCell !== cell && sumCellSet.has(idCell))) continue;
        const hitLetters = ids.filter((idCell) => LETTER_CLUES[idCell]);
        if (letterShapeSet.has(pento.name)) {
          if (hitLetters.length !== 1 || LETTER_CLUES[hitLetters[0]] !== pento.name) continue;
        } else if (hitLetters.length > 0) {
          continue;
        }
        cands.push({ shapeId: pento.id, cells: ids });
      }
    }
  }
  return [id, cands];
}));

// If a letter clue cell can only be covered by one pentomino, that pentomino
// must cover it (every letter clue cell belongs to some pentomino).
const forcedLetterFor = new Map();
for (const lCell of letterCellList) {
  const coverers = SUM_CLUES
    .map(({ id }) => id)
    .filter((id) => rawCandidates.get(id).some(({ cells }) => cells.includes(lCell)));
  if (coverers.length === 1) {
    const pid = coverers[0];
    if (!forcedLetterFor.has(pid)) forcedLetterFor.set(pid, []);
    forcedLetterFor.get(pid).push(lCell);
  }
}

const candidates = new Map(SUM_CLUES.map(({ id }) => {
  const req = forcedLetterFor.get(id) || [];
  const filtered = rawCandidates.get(id).filter(
    ({ cells }) => req.every((lCell) => cells.includes(lCell)),
  );
  return [id, filtered];
}));

// Reachable cells per pentomino and covering pentominos per board cell.
const reachById = new Map(SUM_CLUES.map(({ id }) => [
  id,
  [...new Set(candidates.get(id).flatMap(({ cells }) => cells))],
]));
const coverersByCell = new Map(graph.cells().map((cell) => [
  cell,
  SUM_CLUES.map(({ id }) => id).filter((id) => reachById.get(id).includes(cell)),
]));

// Auxiliary Vars:
// - VP (9x9 overlay): owner pentomino id (1..10) or NONE (11) per grid cell.
// - VS (10 cells): free pentomino shape id (1..12) per pentomino.
// - VR (10 cells): cyclic position (1..10) of each pentomino around the loop.
const owner = graph.makeOverlay('VP');
const shapeVar = new Var('S', 'pentomino shape (1-12)', 10);
const rankVar = new Var('R', 'pentomino loop rank (1-10)', 10);
const shapeCells = SUM_CLUES.map(({ id }) => shapeVar.cell(id));
const rankCells = SUM_CLUES.map(({ id }) => rankVar.cell(id));

// Restrict all 81 board cells to Sudoku digits 1-9.
const boardDomain = graph.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
);

const givens = GIVENS.map(([cell, digit]) => new Given(cell, digit));

// Per-cell owner domain: givens are NONE, sum anchors are pinned to their id,
// letter clues exclude NONE (must be covered), other cells allow NONE or any
// pentomino whose reach contains them.
const ownerDomains = graph.cells().map((cell) => {
  if (givenSet.has(cell)) return new Given(owner.at(cell), NONE);
  const sumClue = SUM_CLUES.find((s) => s.cell === cell);
  if (sumClue) return new Given(owner.at(cell), sumClue.id);
  const cov = coverersByCell.get(cell);
  if (LETTER_CLUES[cell]) return new Given(owner.at(cell), ...cov);
  return new Given(owner.at(cell), NONE, ...cov);
});

// Exact 5-cell count per pentomino on VP so pinning a candidate's 5 cells to p
// forces every other cell in reach(p) not to hold p.
const ownerCounts = SUM_CLUES.map(({ id }) => new ContainExact(
  `${id}_${id}_${id}_${id}_${id}`,
  ...owner.at(reachById.get(id)),
));

// Per-pentomino placement disjunction: pins its non-anchor VP cells, pins its
// shape Var, and applies its killer cage (sum + no repeated digits).
const pentominoPlacements = SUM_CLUES.map(({ id, cell: anchorCell, total }) => new Or(
  candidates.get(id).map(({ shapeId, cells }) => new And([
    ...cells
      .filter((c) => c !== anchorCell)
      .map((c) => new Given(owner.at(c), id)),
    new Given(shapeVar.cell(id), shapeId),
    new Cage(total, ...cells),
  ])),
));

// Loop rank domains and symmetry breaking: pin pentomino 1 at rank 1 and force
// its smaller-indexed loop neighbor to rank 2 (and larger to rank 10) so every
// 10-pentomino cycle has a unique rank assignment.
const rankDomains = [
  new Given(rankVar.cell(1), 1),
  ...SUM_CLUES
    .filter(({ id }) => id > 1)
    .map(({ id }) => new Given(rankVar.cell(id), 2, 3, 4, 5, 6, 7, 8, 9, 10)),
];

// All undirected orthogonal grid edges.
const allGridEdges = graph.cells().flatMap((u) => {
  const { row, col } = parseCellId(u);
  const edges = [];
  if (row < 9) edges.push([u, makeCellId(row + 1, col)]);
  if (col < 9) edges.push([u, makeCellId(row, col + 1)]);
  return edges;
});

// For pairs that cannot touch, forbid adjacent loop ranks directly.
const nonAdjRankKey = Pair.fnToKey(
  (a, b) => Math.abs(a - b) !== 1 && Math.abs(a - b) !== 9,
  shape,
);

// For pairs (idA, idB) that can touch, an NFA scans [VR_A, VR_B, VP_u1, VP_v1, ...]
// over every possible shared border edge: adjacent loop ranks require exactly 1
// orthogonal contact edge between idA and idB; non-adjacent ranks require 0.
const makeContactSpec = (idA, idB) => NFA.encodeSpec({
  startState: { p: 'r1' },
  transition: (s, v) => {
    if (s.p === 'r1') {
      if (v < 1 || v > 10) return undefined;
      return { p: 'r2', r1: v };
    }
    if (s.p === 'r2') {
      if (v < 1 || v > 10 || v === s.r1) return undefined;
      const diff = Math.abs(s.r1 - v);
      const need = (diff === 1 || diff === 9) ? 1 : 0;
      return { p: 'u', need, count: 0 };
    }
    if (s.p === 'u') {
      const uTag = v === idA ? 1 : (v === idB ? 2 : 0);
      return { p: 'v', need: s.need, count: s.count, uTag };
    }
    const hit = (s.uTag === 1 && v === idB) || (s.uTag === 2 && v === idA) ? 1 : 0;
    const count = s.count + hit;
    if (count > s.need) return undefined;
    return { p: 'u', need: s.need, count };
  },
  accept: (s) => s.p === 'u' && s.count === s.need,
}, shape);

const pairEdgeMap = [];
for (let a = 1; a <= 10; a++) {
  const reachA = new Set(reachById.get(a));
  for (let b = a + 1; b <= 10; b++) {
    const reachB = new Set(reachById.get(b));
    const edges = allGridEdges.filter(
      ([u, v]) => (reachA.has(u) && reachB.has(v)) || (reachA.has(v) && reachB.has(u)),
    );
    pairEdgeMap.push({ a, b, edges });
  }
}

const contactConstraints = pairEdgeMap.map(({ a, b, edges }) => (
  edges.length === 0
    ? new Pair(nonAdjRankKey, 'non-adjacent in loop', rankVar.cell(a), rankVar.cell(b))
    : new NFA(
      makeContactSpec(a, b),
      `contact_${a}_${b}`,
      rankVar.cell(a),
      rankVar.cell(b),
      ...edges.flatMap(([u, v]) => [owner.at(u), owner.at(v)]),
    )
));

// Orientation symmetry breaking: among pentominos that can touch pentomino 1,
// forbid a larger index taking rank 2 while a smaller index takes rank 10.
const orientKey = Pair.fnToKey((a, b) => !(a === 2 && b === 10), shape);
const touchersOf1 = pairEdgeMap
  .filter(({ a, edges }) => a === 1 && edges.length > 0)
  .map(({ b }) => b);
const orientationBreaks = touchersOf1.flatMap((high, idx) => touchersOf1
  .slice(0, idx)
  .map((low) => new Pair(orientKey, 'loop orientation', rankVar.cell(high), rankVar.cell(low))));

return [
  shape,
  owner.toVar('pentomino owner'),
  shapeVar,
  rankVar,
  boardDomain,
  ...givens,
  ...ownerDomains,
  ...ownerCounts,
  new AllDifferent(...shapeCells),
  new AllDifferent(...rankCells),
  ...rankDomains,
  ...orientationBreaks,
  ...pentominoPlacements,
  ...contactConstraints,
];
