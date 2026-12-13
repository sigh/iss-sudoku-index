// Title: RAT RUN 40: The Big One
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=i28jeABUr_g
// Source: https://sudokupad.app/nfqumwpslw

// Rules encoded on the 15x15 playable maze (canvas R2C2..R16C16 mapped to R1C1..RfCf):
// - Pentominous: fill every cell with 0-9; partition the maze into 5-cell
//   orthogonally connected pentominoes separated by every thick maze wall; all
//   five cells of a pentomino hold the same digit; edge-touching pentominoes
//   (even across walls) differ in both digit and free pentomino shape.
// - Rat Run path: single self-avoiding, non-crossing path from Finkz (R2Cf /
//   canvas R3C16) to the cupcake (R1Cf / canvas R2C16) using orthogonal steps
//   not crossing thick maze walls and diagonal steps across open 2x2 corners
//   (no walls on the four incident edges and no round corner wall-spot).
// - Purple probes (24): diamond in a wall between two neighbouring pentominoes;
//   the attached circle's digit equals the total number of path-visited cells
//   across both pentominoes.
// - Berries: blackcurrant (8, 2:1 ratio), redcurrant (12, odd/even), grape
//   (14, difference >= 5), goldenberry (3, non-consecutive and unequal).
// - One-way doors (5 purple arrows): sit between two different digits pointing
//   towards the smaller digit; the path may only cross in the arrow direction.
// - Illuminated panels (8 blue squares): must lie on Finkz's path.
// - Test constraint: adjacent cells along the path never sum to a prime
//   (0 and 1 are not prime).
// Fog/reveal UI is not a final-grid rule. The fog-hidden row-1 SET DESTINATION
// bar carries no stated rule in the rules text and is outside the 15x15 maze.

const N = 15;
const shape = new Shape('15x15', '0-15', 'Raw');
const graph = cellGraph(shape);
const cid = (r, c) => makeCellId(r, c);

// Thick dark-blue interior maze wall segments (#202695), 1-based maze coords.
// Horizontal walls sit between (r, c) and (r+1, c); vertical between (r, c) and (r, c+1).
const H_WALLS = [
  [3, 5], [3, 13], [3, 14], [4, 1], [4, 10], [4, 11], [4, 12], [4, 14], [4, 15],
  [5, 6], [6, 6], [6, 11], [7, 5], [7, 8], [7, 10], [7, 11], [7, 13], [8, 5],
  [8, 6], [8, 10], [8, 14], [9, 1], [9, 3], [9, 11], [9, 13], [10, 5], [10, 9],
  [10, 11], [10, 12], [10, 15], [11, 3], [11, 4], [11, 8], [11, 9], [11, 11],
  [11, 14], [12, 7], [13, 6], [13, 7], [13, 10], [13, 11], [14, 4], [14, 5],
  [14, 6], [14, 7], [14, 9], [14, 12], [14, 14],
];
const V_WALLS = [
  [1, 3], [2, 6], [2, 9], [3, 3], [3, 4], [4, 3], [4, 4], [4, 11], [5, 5],
  [5, 7], [5, 8], [6, 1], [6, 2], [6, 14], [7, 3], [7, 13], [7, 14], [8, 8],
  [8, 12], [9, 10], [10, 5], [10, 6], [10, 13], [11, 6], [12, 2], [12, 4],
  [12, 5], [12, 9], [12, 10], [12, 12], [13, 1],
];

// Wall-free 2x2 corners blocked solely by a drawn dark-blue corner wall-spot
// (#202695 circle); listed by top-left cell (r, c) of the 2x2 block.
const SPOT_ONLY_CORNERS = [
  [1, 1], [1, 2], [1, 7], [1, 8], [1, 10], [1, 11], [2, 1], [2, 11], [2, 12],
  [2, 13], [2, 14], [3, 7], [3, 8], [3, 9], [5, 13], [6, 7], [6, 8], [6, 9],
  [7, 6], [8, 1], [8, 7], [8, 11], [9, 7], [9, 9], [10, 7], [12, 8], [12, 11],
  [13, 8], [13, 12], [14, 2], [14, 10],
];

// 24 purple probes (diamond overlay on wall edge + attached circle cell):
// [r1, c1, r2, c2, circleR, circleC].
const PROBES = [
  [2, 9, 2, 10, 2, 9], [3, 14, 4, 14, 3, 14], [4, 1, 5, 1, 4, 1],
  [4, 3, 4, 4, 4, 4], [5, 5, 5, 6, 5, 6], [6, 2, 6, 3, 6, 2],
  [7, 5, 8, 5, 8, 5], [7, 11, 8, 11, 7, 11], [7, 14, 7, 15, 7, 15],
  [8, 10, 9, 10, 8, 10], [8, 14, 9, 14, 9, 14], [9, 1, 10, 1, 9, 1],
  [10, 5, 10, 6, 10, 6], [10, 9, 11, 9, 11, 9], [10, 13, 10, 14, 10, 13],
  [11, 3, 12, 3, 11, 3], [11, 6, 11, 7, 11, 7], [12, 4, 12, 5, 12, 4],
  [13, 1, 13, 2, 13, 1], [14, 4, 15, 4, 14, 4], [14, 5, 15, 5, 15, 5],
  [14, 9, 15, 9, 14, 9], [14, 12, 15, 12, 14, 12], [14, 14, 15, 14, 15, 14],
];

// Edge fruit dots from circular overlays: black (#000000), red (#ff0505),
// green (#93e77f), gold (#ffdd10).
const BLACKCURRANTS = [
  [1, 1, 1, 2], [1, 5, 1, 6], [1, 8, 1, 9], [3, 14, 3, 15],
  [4, 9, 4, 10], [9, 7, 9, 8], [10, 10, 11, 10], [11, 6, 12, 6],
];
const REDCURRANTS = [
  [2, 11, 2, 12], [2, 12, 3, 12], [5, 3, 5, 4], [6, 13, 6, 14],
  [7, 7, 8, 7], [7, 12, 7, 13], [9, 5, 9, 6], [9, 12, 10, 12],
  [11, 12, 12, 12], [13, 7, 13, 8], [14, 10, 15, 10], [14, 13, 15, 13],
];
const GRAPES = [
  [2, 6, 3, 6], [2, 8, 3, 8], [3, 7, 4, 7], [7, 1, 7, 2], [7, 7, 7, 8],
  [8, 8, 9, 8], [8, 12, 9, 12], [9, 2, 9, 3], [12, 11, 12, 12],
  [13, 12, 13, 13], [14, 2, 14, 3], [14, 3, 14, 4], [14, 8, 15, 8],
  [14, 11, 15, 11],
];
const GOLDENBERRIES = [
  [4, 2, 5, 2], [6, 3, 7, 3], [11, 12, 11, 13],
];

// 5 purple chevron one-way doors (#730dc5): [fromR, fromC, toR, toC]
// (arrow points from larger digit to smaller digit and legal travel direction).
const ONE_WAY_DOORS = [
  [6, 1, 5, 1], [8, 9, 7, 9], [11, 13, 11, 14], [11, 15, 11, 14], [12, 8, 12, 9],
];

// 8 blue-bordered illuminated floor panels (#21c3ff) inside the maze.
const ILLUMINATED_PANELS = [
  [1, 7], [1, 12], [5, 10], [7, 13], [13, 9], [13, 11], [13, 15], [15, 7],
];

// Endpoints from text overlays: rat at canvas R3C16 -> (2, 15); cupcake at R2C16 -> (1, 15).
const START = cid(2, 15);
const END = cid(1, 15);

const hWallSet = new Set(H_WALLS.map(([r, c]) => `${r},${c}`));
const vWallSet = new Set(V_WALLS.map(([r, c]) => `${r},${c}`));
const spotOnlySet = new Set(SPOT_ONLY_CORNERS.map(([r, c]) => `${r},${c}`));
const blockedDirEdges = new Set(
  ONE_WAY_DOORS.map(([fr, fc, tr, tc]) => `${cid(tr, tc)}->${cid(fr, fc)}`)
);

const hasWall = (r1, c1, r2, c2) => (
  r1 === r2
    ? vWallSet.has(`${r1},${Math.min(c1, c2)}`)
    : hWallSet.has(`${Math.min(r1, r2)},${c1}`)
);

const isOpenCorner = (r, c) => (
  !vWallSet.has(`${r},${c}`) && !vWallSet.has(`${r + 1},${c}`) &&
  !hWallSet.has(`${r},${c}`) && !hWallSet.has(`${r},${c + 1}`) &&
  !spotOnlySet.has(`${r},${c}`)
);

// 8 Moore directions encoded on the path successor overlay VP:
// 0 = unvisited, 1..8 = step to neighbour, 9 = END (cupcake only).
const DIRS = [
  { id: 1, dr: -1, dc: 0, opp: 5 },  // N
  { id: 2, dr: -1, dc: 1, opp: 6 },  // NE
  { id: 3, dr: 0, dc: 1, opp: 7 },   // E
  { id: 4, dr: 1, dc: 1, opp: 8 },   // SE
  { id: 5, dr: 1, dc: 0, opp: 1 },   // S
  { id: 6, dr: 1, dc: -1, opp: 2 },  // SW
  { id: 7, dr: 0, dc: -1, opp: 3 },  // W
  { id: 8, dr: -1, dc: -1, opp: 4 }, // NW
];

const canStep = (r, c, d) => {
  const nr = r + d.dr;
  const nc = c + d.dc;
  if (nr < 1 || nr > N || nc < 1 || nc > N) return false;
  if (d.dr === 0 || d.dc === 0) {
    if (hasWall(r, c, nr, nc)) return false;
  } else {
    if (!isOpenCorner(Math.min(r, nr), Math.min(c, nc))) return false;
  }
  return !blockedDirEdges.has(`${cid(r, c)}->${cid(nr, nc)}`);
};

// Legal directed moves and undirected move adjacency for each maze cell.
const outMoves = new Map();
const inMoves = new Map();
const undirAdj = new Map();
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    const u = cid(r, c);
    outMoves.set(u, []);
    inMoves.set(u, []);
    undirAdj.set(u, new Set());
  }
}
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    const u = cid(r, c);
    for (const d of DIRS) {
      if (!canStep(r, c, d)) continue;
      const v = cid(r + d.dr, c + d.dc);
      outMoves.get(u).push({ to: v, dir: d.id, opp: d.opp });
      inMoves.get(v).push({ from: u, dir: d.id });
      undirAdj.get(u).add(v);
      undirAdj.get(v).add(u);
    }
  }
}

// --- Var layers (936 total search cells <= 1000) ---
// 1) Board R1C1..RfCf: 225 cells, restricted to 0..9.
// 2) VP (15x15 = 225): path successor pointer (0=off, 1..8=dir, 9=END).
// 3) VS (112): free pentomino shape (0..11) on checkerboard-white cells (r+c odd).
//    Every pentomino has >= 1 white cell; touching pentominoes share a white-black
//    edge whose black cell has a same-pentomino white neighbour, so 112 cells
//    fully carry inter-region shape inequality.
// 4) VM (mod 16) and VN (mod 15) on V \ S (163 cells each): modular path position
//    counters. S is an independent set of low-degree (<= 3) cells excluding START
//    and END; every cycle alternates out of S at least every 2 steps, so lcm(16, 15)
//    = 240 > 225 eliminates every subtour while fitting inside the 1000-cell cap.
// 5) VC (48): path-visited cell count (0..5) in the pentomino on each side of
//    the 24 purple probes.
const vp = graph.makeOverlay('VP');

const whiteCells = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    if ((r + c) % 2 === 1) whiteCells.push(cid(r, c));
  }
}
const vsVar = new Var('S', 'shape', whiteCells.length);
const vsMap = new Map(whiteCells.map((cell, i) => [cell, vsVar.cell(i + 1)]));

// Greedy independent set S of cells with undirected move-degree <= 3.
const skipSet = new Set();
const allMazeCells = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) allMazeCells.push(cid(r, c));
}
for (const u of [...allMazeCells]
  .filter((c) => c !== START && c !== END && undirAdj.get(c).size <= 3)
  .sort((a, b) => undirAdj.get(a).size - undirAdj.get(b).size)) {
  if ([...undirAdj.get(u)].every((v) => !skipSet.has(v))) skipSet.add(u);
}

const counterCells = allMazeCells.filter((c) => !skipSet.has(c));
const vmVar = new Var('M', 'pos16', counterCells.length);
const vnVar = new Var('N', 'pos15', counterCells.length);
const vmMap = new Map(counterCells.map((c, i) => [c, vmVar.cell(i + 1)]));
const vnMap = new Map(counterCells.map((c, i) => [c, vnVar.cell(i + 1)]));

const probeSides = PROBES.flatMap(([r1, c1, r2, c2]) => [cid(r1, c1), cid(r2, c2)]);
const vcVar = new Var('C', 'probe', probeSides.length);
const vcMap = new Map(probeSides.map((c, i) => [c, vcVar.cell(i + 1)]));

const varGeom = cellGeometry(shape);
varGeom.addVarCellsForConstraints([vsVar, vmVar, vnVar, vcVar]);
const replicateVar = (constraint, cells, origin = cells[0]) => new Replicate(
  [constraint],
  Replicate.encodeTargetCells(cells, origin, varGeom),
  origin
);

// --- Generate all 63 fixed pentominoes & 12 free shape indices (0..11) ---
const normPoly = (pts) => {
  const minR = Math.min(...pts.map((p) => p[0]));
  const minC = Math.min(...pts.map((p) => p[1]));
  return pts.map(([r, c]) => [r - minR, c - minC]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};
const polyKey = (pts) => pts.map(([r, c]) => `${r},${c}`).join(';');
const freePolyKey = (pts) => {
  const forms = [];
  for (const flip of [false, true]) {
    let cur = pts.map(([r, c]) => (flip ? [r, -c] : [r, c]));
    for (let rot = 0; rot < 4; rot++) {
      forms.push(polyKey(normPoly(cur)));
      cur = cur.map(([r, c]) => [c, -r]);
    }
  }
  return forms.sort()[0];
};
let polys = new Map([['0,0', [[0, 0]]]]);
for (let sz = 2; sz <= 5; sz++) {
  const next = new Map();
  for (const pts of polys.values()) {
    const s = new Set(pts.map(([r, c]) => `${r},${c}`));
    for (const [r, c] of pts) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (!s.has(`${r + dr},${c + dc}`)) {
          const grown = normPoly([...pts, [r + dr, c + dc]]);
          next.set(polyKey(grown), grown);
        }
      }
    }
  }
  polys = next;
}
const freeIndex = new Map(
  [...new Set([...polys.values()].map(freePolyKey))].sort().map((k, i) => [k, i])
);

// Valid pentomino placements on the 15x15 walled maze (no internal thick walls).
const localTLPlacements = new Map(allMazeCells.map((c) => [c, []]));
const probePlacements = new Map(probeSides.map((c) => [c, []]));
const probeSideSet = new Set(probeSides);

for (const pts of polys.values()) {
  const shapeId = freeIndex.get(freePolyKey(pts));
  const maxR = Math.max(...pts.map((p) => p[0]));
  const maxC = Math.max(...pts.map((p) => p[1]));
  for (let r0 = 1; r0 <= N - maxR; r0++) {
    for (let c0 = 1; c0 <= N - maxC; c0++) {
      const coords = pts.map(([dr, dc]) => [r0 + dr, c0 + dc]);
      const coordSet = new Set(coords.map(([r, c]) => `${r},${c}`));
      let crossesWall = false;
      for (const [r, c] of coords) {
        if (coordSet.has(`${r},${c + 1}`) && vWallSet.has(`${r},${c}`)) {
          crossesWall = true;
          break;
        }
        if (coordSet.has(`${r + 1},${c}`) && hWallSet.has(`${r},${c}`)) {
          crossesWall = true;
          break;
        }
      }
      if (crossesWall) continue;

      const cells = coords.map(([r, c]) => cid(r, c));
      const whites = cells.filter((c) => vsMap.has(c));
      // Wall-free boundary cells outside P (walled neighbours already differ).
      const boundarySet = new Set();
      for (const [r, c] of coords) {
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 1 || nr > N || nc < 1 || nc > N) continue;
          if (coordSet.has(`${nr},${nc}`) || hasWall(r, c, nr, nc)) continue;
          boundarySet.add(cid(nr, nc));
        }
      }
      const placement = { cells, whites, boundary: [...boundarySet], shapeId };
      for (const [r, c] of coords) {
        const cell = cid(r, c);
        // Every equal-digit component's reading-order root has no up/left member.
        if (!coordSet.has(`${r - 1},${c}`) && !coordSet.has(`${r},${c - 1}`)) {
          localTLPlacements.get(cell).push(placement);
        }
        if (probeSideSet.has(cell)) probePlacements.get(cell).push(placement);
      }
    }
  }
}

// --- Pentominous constraints ---
// 1) Thick maze walls separate different pentominoes (and thus different digits).
const wallConstraints = [
  ...H_WALLS.map(([r, c]) => new AllDifferent(cid(r, c), cid(r + 1, c))),
  ...V_WALLS.map(([r, c]) => new AllDifferent(cid(r, c), cid(r, c + 1))),
];

// 2) Exact 5-cell pentomino partition + white-cell shape assignment.
//    At every cell c: either c matches an un-walled up/left neighbour (not a
//    local top-left root), or c anchors a valid pentomino P whose 5 cells share
//    c's digit, whose wall-free boundary cells differ from c, and whose white
//    cells carry P's free shape id.
const pentominoOrs = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    const cell = cid(r, c);
    const branches = [];
    if (r > 1 && !hWallSet.has(`${r - 1},${c}`)) {
      branches.push(new SameValues(2, cell, cid(r - 1, c)));
    }
    if (c > 1 && !vWallSet.has(`${r},${c - 1}`)) {
      branches.push(new SameValues(2, cell, cid(r, c - 1)));
    }
    for (const p of localTLPlacements.get(cell)) {
      branches.push(new And([
        new SameValues(5, ...p.cells),
        ...p.boundary.map((b) => new AllDifferent(cell, b)),
        ...p.whites.map((w) => new Given(vsMap.get(w), p.shapeId)),
      ]));
    }
    pentominoOrs.push(new Or(branches));
  }
}

// 3) Touching pentominoes (even across walls) have different free shapes.
//    On [digit(w), digit(b), digit(w'), VS(w), VS(w')] where (w, b) is any
//    orthogonal edge and (b, w') is a wall-free edge with w' != w:
//    if b and w' share a pentomino (same digit), require VS(w) == VS(w') when
//    w also matches b, and VS(w) != VS(w') when w differs from b.
const shapeAdjNfa = NFA.encodeSpec({
  startState: { step: 0, dw: 0, rel: 0, db: 0, sw: 0 },
  transition: (s, v) => {
    if (s.step === 0) return v <= 9 ? { step: 1, dw: v, rel: 0, db: 0, sw: 0 } : undefined;
    if (s.step === 1) {
      if (v > 9) return undefined;
      return { step: 2, dw: 0, rel: v === s.dw ? 1 : 2, db: v, sw: 0 };
    }
    if (s.step === 2) {
      if (v > 9) return undefined;
      if (v !== s.db) return { step: 3, dw: 0, rel: 0, db: 0, sw: 0 };
      return { step: 3, dw: 0, rel: s.rel, db: 0, sw: 0 };
    }
    if (s.step === 3) {
      if (v > 11) return undefined;
      if (s.rel === 0) return { step: 4, dw: 0, rel: 0, db: 0, sw: 0 };
      return { step: 4, dw: 0, rel: s.rel, db: 0, sw: v };
    }
    if (s.step === 4) {
      if (v > 11) return undefined;
      if (s.rel === 0) return { step: 5, dw: 0, rel: 0, db: 0, sw: 0 };
      if (s.rel === 1 && v === s.sw) return { step: 5, dw: 0, rel: 0, db: 0, sw: 0 };
      if (s.rel === 2 && v !== s.sw) return { step: 5, dw: 0, rel: 0, db: 0, sw: 0 };
    }
    return undefined;
  },
  accept: (s) => s.step === 5,
  maxDepth: 5,
}, shape);

// Walled variant on [digit(b), digit(w'), VS(w), VS(w')]: digit(w) != digit(b)
// is already enforced by wallConstraints, so digit(b) == digit(w') => VS(w) != VS(w').
const shapeWallNfa = NFA.encodeSpec({
  startState: { step: 0, db: 0, active: 0, sw: 0 },
  transition: (s, v) => {
    if (s.step === 0) return v <= 9 ? { step: 1, db: v, active: 0, sw: 0 } : undefined;
    if (s.step === 1) {
      if (v > 9) return undefined;
      return { step: 2, db: 0, active: v === s.db ? 1 : 0, sw: 0 };
    }
    if (s.step === 2) {
      if (v > 11) return undefined;
      return { step: 3, db: 0, active: s.active, sw: s.active ? v : 0 };
    }
    if (s.step === 3) {
      if (v > 11) return undefined;
      if (!s.active || v !== s.sw) return { step: 4, db: 0, active: 0, sw: 0 };
    }
    return undefined;
  },
  accept: (s) => s.step === 4,
  maxDepth: 4,
}, shape);

const shapeTouchConstraints = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    if ((r + c) % 2 !== 0) continue; // iterate over black cells b
    const b = cid(r, c);
    const orthoWhites = [];
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 1 || nr > N || nc < 1 || nc > N) continue;
      orthoWhites.push({ cell: cid(nr, nc), walled: hasWall(r, c, nr, nc) });
    }
    for (const w of orthoWhites) {
      for (const w2 of orthoWhites) {
        if (w2.cell === w.cell || w2.walled) continue;
        // For two wall-free white neighbours, the relation is symmetric in (w, w2).
        if (!w.walled && w.cell > w2.cell) continue;
        if (w.walled) {
          shapeTouchConstraints.push(
            new NFA(shapeWallNfa, 'shw', b, w2.cell, vsMap.get(w.cell), vsMap.get(w2.cell))
          );
        } else {
          shapeTouchConstraints.push(
            new NFA(shapeAdjNfa, 'sha', w.cell, b, w2.cell, vsMap.get(w.cell), vsMap.get(w2.cell))
          );
        }
      }
    }
  }
}

// --- Rat Run path constraints ---
const panelSet = new Set(ILLUMINATED_PANELS.map(([r, c]) => cid(r, c)));

// Per-cell VP domains: encode walls, corner wall-spots, one-way arrows, endpoints,
// and mandatory visits on the 8 illuminated panels.
const vpDomains = allMazeCells.map((cell) => {
  if (cell === END) return new Given(vp.at(cell), 9);
  const dirs = outMoves.get(cell).map((m) => m.dir);
  if (cell === START || panelSet.has(cell)) return new Given(vp.at(cell), ...dirs);
  return new Given(vp.at(cell), 0, ...dirs);
});

// Forbid 2-cycles (u -> v and v -> u) on every bidirectional legal move,
// grouped by step direction so Replicate stamps each directional template.
const noTwoCycleTargets = new Map();
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    const u = cid(r, c);
    for (const m of outMoves.get(u)) {
      if (u < m.to && outMoves.get(m.to).some((m2) => m2.to === u)) {
        const d = DIRS[m.dir - 1];
        const k = `${m.dir},${m.opp}`;
        if (!noTwoCycleTargets.has(k)) noTwoCycleTargets.set(k, { d, targets: [] });
        noTwoCycleTargets.get(k).targets.push(vp.at(u));
      }
    }
  }
}
const noTwoCycleConstraints = [...noTwoCycleTargets.values()].map(({ d, targets }) => {
  const key = Pair.fnToKey((a, b) => !(a === d.id && b === d.opp), shape);
  // Anchor template at (2, 2) so all 8 directions stay in bounds when shifted.
  const baseR = d.dr < 0 ? 2 : 1;
  const baseC = d.dc < 0 ? 2 : 1;
  const origin = vp.at(cid(baseR, baseC));
  const partner = vp.at(cid(baseR + d.dr, baseC + d.dc));
  const tmpl = new Pair(key, 'no2c', origin, partner);
  return new Replicate(
    [tmpl],
    Replicate.encodeTargetCells(targets, origin, vp),
    origin
  );
});

// Forbid diagonal path crossing at the 44 open 2x2 corners:
// [VP(nw), VP(ne), VP(sw), VP(se)] cannot use both nw<->se and ne<->sw.
const noCrossNfa = NFA.encodeSpec({
  startState: { step: 0, d1: 0, d2: 0 },
  transition: (s, v) => {
    if (s.step === 0) return { step: 1, d1: v === 4 ? 1 : 0, d2: 0 };
    if (s.step === 1) return { step: 2, d1: s.d1, d2: v === 6 ? 1 : 0 };
    if (s.step === 2) return { step: 3, d1: s.d1, d2: s.d2 || v === 2 ? 1 : 0 };
    if (s.step === 3) {
      const d1 = s.d1 || v === 8 ? 1 : 0;
      return (d1 && s.d2) ? undefined : { step: 4, d1: 0, d2: 0 };
    }
    return undefined;
  },
  accept: (s) => s.step === 4,
  maxDepth: 4,
}, shape);

const noCrossConstraints = [];
for (let r = 1; r < N; r++) {
  for (let c = 1; c < N; c++) {
    if (!isOpenCorner(r, c)) continue;
    noCrossConstraints.push(new NFA(
      noCrossNfa, 'nox',
      vp.at(cid(r, c)), vp.at(cid(r, c + 1)),
      vp.at(cid(r + 1, c)), vp.at(cid(r + 1, c + 1))
    ));
  }
}

// Per-cell in-degree NFAs on [VP(cell), ...VP(incoming neighbours)]:
// START needs 0 incoming; END needs 1; normal cell needs 0 if off else 1.
const inDegNfaCache = new Map();
const getInDegNfa = (kind, dirs) => {
  const k = `${kind}:${dirs.join(',')}`;
  if (!inDegNfaCache.has(k)) {
    inDegNfaCache.set(k, NFA.encodeSpec({
      startState: { step: 0, need: 0, got: 0 },
      transition: (s, v) => {
        if (s.step === 0) {
          if (kind === 'start') return v >= 1 && v <= 8 ? { step: 1, need: 0, got: 0 } : undefined;
          if (kind === 'end') return v === 9 ? { step: 1, need: 1, got: 0 } : undefined;
          return v <= 8 ? { step: 1, need: v === 0 ? 0 : 1, got: 0 } : undefined;
        }
        const i = s.step - 1;
        if (i >= dirs.length) return undefined;
        const got = s.got + (v === dirs[i] ? 1 : 0);
        if (got > s.need) return undefined;
        return { step: s.step + 1, need: s.need, got };
      },
      accept: (s) => s.step === dirs.length + 1 && s.got === s.need,
      maxDepth: dirs.length + 1,
    }, shape));
  }
  return inDegNfaCache.get(k);
};

const inDegPairCache = new Map();
const getInDegPairKey = (kind, dir) => {
  const k = `${kind}:${dir}`;
  if (!inDegPairCache.has(k)) {
    inDegPairCache.set(k, Pair.fnToKey((selfVal, inVal) => {
      const got = inVal === dir ? 1 : 0;
      if (kind === 'start') return selfVal >= 1 && selfVal <= 8 && got === 0;
      if (kind === 'end') return selfVal === 9 && got === 1;
      return selfVal <= 8 && got === (selfVal === 0 ? 0 : 1);
    }, shape));
  }
  return inDegPairCache.get(k);
};

const inDegConstraints = allMazeCells.map((cell) => {
  const kind = cell === START ? 'start' : (cell === END ? 'end' : 'norm');
  const inc = inMoves.get(cell);
  const dirs = inc.map((m) => m.dir);
  if (inc.length === 1) {
    return new Pair(getInDegPairKey(kind, dirs[0]), 'indeg', vp.at(cell), vp.at(inc[0].from));
  }
  return new NFA(
    getInDegNfa(kind, dirs), 'indeg',
    vp.at(cell), ...inc.map((m) => vp.at(m.from))
  );
});

// --- Modular position counters on V \ S (subtour elimination) ---
// Unused counter cells (VP == 0) are pinned to 0 so auxiliary state is unique.
const offPinKey = Pair.fnToKey((vpVal, cntVal) => vpVal !== 0 || cntVal === 0, shape);
const nonStartCounterCells = counterCells.filter((c) => c !== START);
const counterDomainConstraints = [
  new Given(vmMap.get(START), 0),
  new Given(vnMap.get(START), 0),
  replicateVar(
    new Given(vnVar.cell(1), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14),
    vnVar.cells()
  ),
  ...nonStartCounterCells.flatMap((c) => [
    new Pair(offPinKey, 'mpin', vp.at(c), vmMap.get(c)),
    new Pair(offPinKey, 'npin', vp.at(c), vnMap.get(c)),
  ]),
];

// 1-step transition on [VP(a), C(a), C(b)]: if VP(a) == dir, C(b) == (C(a) + 1) % mod.
const step1NfaCache = new Map();
const getStep1Nfa = (mod, dir) => {
  const k = `${mod}:${dir}`;
  if (!step1NfaCache.has(k)) {
    step1NfaCache.set(k, NFA.encodeSpec({
      startState: { step: 0, active: 0, want: 0 },
      transition: (s, v) => {
        if (s.step === 0) return { step: 1, active: v === dir ? 1 : 0, want: 0 };
        if (s.step === 1) {
          if (v >= mod) return undefined;
          return { step: 2, active: s.active, want: s.active ? (v + 1) % mod : 0 };
        }
        if (s.step === 2) {
          if (v >= mod) return undefined;
          if (!s.active || v === s.want) return { step: 3, active: 0, want: 0 };
        }
        return undefined;
      },
      accept: (s) => s.step === 3,
      maxDepth: 3,
    }, shape));
  }
  return step1NfaCache.get(k);
};

// 2-step transition through u in S on [VP(a), VP(u), C(a), C(b)]:
// if VP(a) == d1 and VP(u) == d2, C(b) == (C(a) + 2) % mod.
const step2NfaCache = new Map();
const getStep2Nfa = (mod, d1, d2) => {
  const k = `${mod}:${d1}:${d2}`;
  if (!step2NfaCache.has(k)) {
    step2NfaCache.set(k, NFA.encodeSpec({
      startState: { step: 0, active: 0, want: 0 },
      transition: (s, v) => {
        if (s.step === 0) return { step: 1, active: v === d1 ? 1 : 0, want: 0 };
        if (s.step === 1) return { step: 2, active: s.active && v === d2 ? 1 : 0, want: 0 };
        if (s.step === 2) {
          if (v >= mod) return undefined;
          return { step: 3, active: s.active, want: s.active ? (v + 2) % mod : 0 };
        }
        if (s.step === 3) {
          if (v >= mod) return undefined;
          if (!s.active || v === s.want) return { step: 4, active: 0, want: 0 };
        }
        return undefined;
      },
      accept: (s) => s.step === 4,
      maxDepth: 4,
    }, shape));
  }
  return step2NfaCache.get(k);
};

const counterStepConstraints = [];
for (const a of counterCells) {
  for (const m of outMoves.get(a)) {
    if (skipSet.has(m.to)) continue;
    counterStepConstraints.push(
      new NFA(getStep1Nfa(16, m.dir), 'm16s1', vp.at(a), vmMap.get(a), vmMap.get(m.to)),
      new NFA(getStep1Nfa(15, m.dir), 'm15s1', vp.at(a), vnMap.get(a), vnMap.get(m.to)),
    );
  }
}
for (const u of skipSet) {
  for (const inc of inMoves.get(u)) {
    for (const out of outMoves.get(u)) {
      if (inc.from === out.to) continue; // 2-cycles already forbidden
      counterStepConstraints.push(
        new NFA(
          getStep2Nfa(16, inc.dir, out.dir), 'm16s2',
          vp.at(inc.from), vp.at(u), vmMap.get(inc.from), vmMap.get(out.to)
        ),
        new NFA(
          getStep2Nfa(15, inc.dir, out.dir), 'm15s2',
          vp.at(inc.from), vp.at(u), vnMap.get(inc.from), vnMap.get(out.to)
        ),
      );
    }
  }
}

// --- Test constraint: no adjacent path cells sum to a prime ---
const PRIMES = new Set([2, 3, 5, 7, 11, 13, 17]);
// On [VP(u), digit(u), digit(v)]: if VP(u) == dir, reject prime digit(u)+digit(v).
const noPrimeNfaCache = new Map();
const getNoPrimeNfa = (dir) => {
  if (!noPrimeNfaCache.has(dir)) {
    noPrimeNfaCache.set(dir, NFA.encodeSpec({
      startState: { step: 0, active: 0, du: 0 },
      transition: (s, v) => {
        if (s.step === 0) return { step: 1, active: v === dir ? 1 : 0, du: 0 };
        if (s.step === 1) {
          if (v > 9) return undefined;
          return { step: 2, active: s.active, du: s.active ? v : 0 };
        }
        if (s.step === 2) {
          if (v > 9) return undefined;
          if (!s.active || !PRIMES.has(s.du + v)) return { step: 3, active: 0, du: 0 };
        }
        return undefined;
      },
      accept: (s) => s.step === 3,
      maxDepth: 3,
    }, shape));
  }
  return noPrimeNfaCache.get(dir);
};
const noPrimeConstraints = allMazeCells.flatMap((u) =>
  outMoves.get(u).map((m) => new NFA(getNoPrimeNfa(m.dir), 'nopr', vp.at(u), u, m.to))
);

// --- Purple probes ---
// On [VC, VP(p1)..VP(p5)]: VC equals the number of visited cells (VP > 0) in P.
const visitCountNfa = NFA.encodeSpec({
  startState: { step: 0, target: 0, count: 0 },
  transition: (s, v) => {
    if (s.step === 0) return v <= 5 ? { step: 1, target: v, count: 0 } : undefined;
    const count = s.count + (v > 0 ? 1 : 0);
    if (count > s.target || count + (5 - s.step) < s.target) return undefined;
    return { step: s.step + 1, target: s.target, count };
  },
  accept: (s) => s.step === 6 && s.count === s.target,
  maxDepth: 6,
}, shape);

const probeConstraints = [
  replicateVar(new Given(vcVar.cell(1), 0, 1, 2, 3, 4, 5), vcVar.cells()),
  // Since every equal-digit component has size 5, SameValues(5, ...P) uniquely
  // identifies the pentomino containing u.
  ...probeSides.map((u) => new Or(
    probePlacements.get(u).map((p) => new And([
      new SameValues(5, ...p.cells),
      new NFA(visitCountNfa, 'pcnt', vcMap.get(u), ...vp.at(p.cells)),
    ]))
  )),
  ...PROBES.map(([r1, c1, r2, c2, cr, cc]) =>
    new EqualSum([cid(cr, cc)], [vcMap.get(cid(r1, c1)), vcMap.get(cid(r2, c2))])
  ),
];

// --- Berries and one-way door digit inequalities ---
const goldenKey = Pair.fnToKey((a, b) => Math.abs(a - b) >= 2, shape);
const edgeDigitConstraints = [
  ...BLACKCURRANTS.map(([r1, c1, r2, c2]) => new BlackDot(cid(r1, c1), cid(r2, c2))),
  ...REDCURRANTS.map(([r1, c1, r2, c2]) => new Modular(2, cid(r1, c1), cid(r2, c2))),
  ...GRAPES.map(([r1, c1, r2, c2]) => new Whisper(5, cid(r1, c1), cid(r2, c2))),
  ...GOLDENBERRIES.map(([r1, c1, r2, c2]) => new Pair(goldenKey, 'gold', cid(r1, c1), cid(r2, c2))),
  ...ONE_WAY_DOORS.map(([fr, fc, tr, tc]) => new GreaterThan(cid(fr, fc), cid(tr, tc))),
];

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  vp.toVar('path'),
  vsVar,
  vmVar,
  vnVar,
  vcVar,
  replicateVar(new Given(vsVar.cell(1), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11), vsVar.cells()),
  ...wallConstraints,
  ...pentominoOrs,
  ...shapeTouchConstraints,
  ...vpDomains,
  ...noTwoCycleConstraints,
  ...noCrossConstraints,
  ...inDegConstraints,
  ...counterDomainConstraints,
  ...counterStepConstraints,
  ...noPrimeConstraints,
  ...probeConstraints,
  ...edgeDigitConstraints,
];
