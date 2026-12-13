// Title: Chiaroscuro-doku
// Author: yttrio
// Video: https://www.youtube.com/watch?v=2gt2RxiYCig
// Source: https://sudokupad.app/ozvhz71rzq

// Rules encoded:
// - Normal 9x9 Sudoku rules.
// - Chiaroscuro shading: every maximal orthogonally connected unshaded group has
//   odd size and every maximal orthogonally connected shaded group has even size.
// - Digits do not repeat within a Chiaroscuro group (bounding group size to 1..9).
// - Circled cell digit equals the size of its Chiaroscuro group.
// - Upper-left corner number equals the sum of digits in its Chiaroscuro group.
// - Per-size free-polyomino count caps (exact shape uniqueness for sizes 1 and 2;
//   at most P(s) groups of size s for s = 3, 4, 5).
// Omitted:
// - Pairwise free-polyomino shape distinctness (up to rotation/reflection) for
//   Chiaroscuro groups of size 3..9.

const shape = new Shape('9x9');
const graph = cellGraph(shape);
const cells = graph.cells();

// Drawn white-filled, black-bordered circle underlays.
const CIRCLES = [
  'R1C1', 'R3C4', 'R3C6', 'R4C5',
  'R5C4', 'R5C5', 'R5C6',
  'R6C4', 'R6C5', 'R6C6', 'R6C8',
  'R8C4',
];

// Drawn borderless single-cell cages carrying upper-left corner group sums.
const SUM_CLUES = [
  ['R1C9', 43],
  ['R2C3', 32],
  ['R3C5', 10],
  ['R4C2', 33],
  ['R6C2', 9],
  ['R7C5', 10],
  ['R8C2', 33],
  ['R8C8', 44],
];

// Per-cell component-identity stack (8 overlays, 729 search cells total).
// Because unshaded groups have odd size and shaded groups have even size (1..9),
// the parity of VZ (component size) encodes the Chiaroscuro shading directly.
const size = graph.makeOverlay('VZ');     // 1..9: component size (odd = unshaded, even = shaded)
const rootRow = graph.makeOverlay('VR');  // 1..9: row of component's reading-order root
const rootCol = graph.makeOverlay('VC');  // 1..9: col of component's reading-order root
const depth = graph.makeOverlay('VD');    // 1..9: BFS distance from root + 1
const parent = graph.makeOverlay('VP');   // 1 = root, 2 = N, 3 = W, 4 = E, 5 = S
// Subtree digit-set bitmasks split into three 3-bit bands (value = mask + 1 in 1..8).
const band1 = graph.makeOverlay('VB');    // digits {1, 2, 3}
const band2 = graph.makeOverlay('VM');    // digits {4, 5, 6}
const band3 = graph.makeOverlay('VH');    // digits {7, 8, 9}
const bands = [band1, band2, band3];

// Canonical parent direction codes and their opposites (child -> parent).
const DIRS = [
  { code: 2, opp: 5, dr: -1, dc: 0 },  // N
  { code: 3, opp: 4, dr: 0, dc: -1 },  // W
  { code: 4, opp: 3, dr: 0, dc: 1 },   // E
  { code: 5, opp: 2, dr: 1, dc: 0 },   // S
];

const POPCOUNT = [0, 1, 1, 2, 1, 2, 2, 3];

// Restrict parent pointers to root (1) plus in-grid neighbour directions, and
// digit-set bands to valid 3-bit mask codes (1..8).
const domainGivens = [
  ...cells.map((cell) => {
    const allowed = [1];
    for (const d of DIRS) {
      if (graph.step(cell, d.dr, d.dc)) allowed.push(d.code);
    }
    return new Given(parent.at(cell), ...allowed);
  }),
  ...bands.map((band) =>
    band.makeReplicate(new Given(band.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8))),
];

// Orthogonal edges (right and down from each cell, each edge once).
const edges = cells.flatMap((u) => [
  graph.step(u, 0, 1),
  graph.step(u, 1, 0),
].filter(Boolean).map((v) => [u, v]));

// Same-parity neighbours share a Chiaroscuro shade and therefore belong to the
// same component, so they must share size, root, and differ in BFS depth by <= 1.
const sizeEdgeKey = Pair.fnToKey((a, b) => a === b || (a % 2) !== (b % 2), shape);
const sizeEdgeConstraints = [
  size.makeReplicate(
    new Pair(sizeEdgeKey, 'same-shade-size', size.at('R1C1'), size.at('R1C2')),
    size.at(cells.filter((c) => graph.step(c, 0, 1))),
  ),
  size.makeReplicate(
    new Pair(sizeEdgeKey, 'same-shade-size', size.at('R1C1'), size.at('R2C1')),
    size.at(cells.filter((c) => graph.step(c, 1, 0))),
  ),
];

// [size(u), size(v), x(u), x(v)]: same parity of size implies x(u) === x(v).
const sameRootCoordSpec = NFA.encodeSpec({
  startState: { phase: 'z1' },
  transition: (state, value) => {
    if (state.phase === 'z1') return { phase: 'z2', p1: value % 2 };
    if (state.phase === 'z2') {
      return value % 2 === state.p1 ? { phase: 'x1' } : { phase: 'any' };
    }
    if (state.phase === 'x1') return { phase: 'x2', x1: value };
    if (state.phase === 'x2') return value === state.x1 ? { phase: 'done' } : undefined;
    if (state.phase === 'any') return { phase: 'any' };
    return undefined;
  },
  accept: (state) => state.phase === 'done' || state.phase === 'any',
  maxDepth: 4,
}, shape);

// [size(u), size(v), depth(u), depth(v)]: same parity of size implies |d1 - d2| <= 1.
const bfsEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'z1' },
  transition: (state, value) => {
    if (state.phase === 'z1') return { phase: 'z2', p1: value % 2 };
    if (state.phase === 'z2') {
      return value % 2 === state.p1 ? { phase: 'd1' } : { phase: 'any' };
    }
    if (state.phase === 'd1') return { phase: 'd2', d1: value };
    if (state.phase === 'd2') {
      return Math.abs(value - state.d1) <= 1 ? { phase: 'done' } : undefined;
    }
    if (state.phase === 'any') return { phase: 'any' };
    return undefined;
  },
  accept: (state) => state.phase === 'done' || state.phase === 'any',
  maxDepth: 4,
}, shape);

const edgeConstraints = edges.flatMap(([u, v]) => [
  new NFA(sameRootCoordSpec, 'same-root-row', size.at(u), size.at(v), rootRow.at(u), rootRow.at(v)),
  new NFA(sameRootCoordSpec, 'same-root-col', size.at(u), size.at(v), rootCol.at(u), rootCol.at(v)),
  new NFA(bfsEdgeSpec, 'bfs-edge', size.at(u), size.at(v), depth.at(u), depth.at(v)),
]);

// Per-cell root/depth consistency: [parent(u), depth(u), rootRow(u), rootCol(u)].
// Root (parent = 1) has depth = 1 and names itself; non-roots have depth >= 2
// and name a root strictly earlier in reading order.
const rootCheckConstraints = cells.map((cell) => {
  const { row, col } = parseCellId(cell);
  const spec = NFA.encodeSpec({
    startState: { phase: 'vp' },
    transition: (state, value) => {
      if (state.phase === 'vp') return { phase: 'd', isRoot: value === 1 };
      if (state.phase === 'd') {
        if (state.isRoot) return value === 1 ? { phase: 'rr_root' } : undefined;
        return value >= 2 ? { phase: 'rr_nonroot' } : undefined;
      }
      if (state.phase === 'rr_root') return value === row ? { phase: 'rc_root' } : undefined;
      if (state.phase === 'rc_root') return value === col ? { phase: 'done' } : undefined;
      if (state.phase === 'rr_nonroot') {
        if (value < row) return { phase: 'rc_any' };
        if (value === row) return { phase: 'rc_lt' };
        return undefined;
      }
      if (state.phase === 'rc_any') return { phase: 'done' };
      if (state.phase === 'rc_lt') return value < col ? { phase: 'done' } : undefined;
      return undefined;
    },
    accept: (state) => state.phase === 'done',
    maxDepth: 4,
  }, shape);
  return new NFA(spec, 'root-order', parent.at(cell), depth.at(cell), rootRow.at(cell), rootCol.at(cell));
});

// Canonical BFS parent selection: parent(u) is the first neighbour in N, W, E, S
// order with the same shade parity and depth = depth(u) - 1.
// Reads [parent(u), size(u), depth(u), size(n1), depth(n1), ...].
const parentSpecCache = new Map();
function getParentSpec(dirCodes) {
  const key = dirCodes.join(',');
  if (parentSpecCache.has(key)) return parentSpecCache.get(key);
  const spec = NFA.encodeSpec({
    startState: { phase: 'vp' },
    transition: (state, value) => {
      if (state.phase === 'accept') return state;
      if (state.phase === 'vp') {
        if (value === 1) return { phase: 'root_z' };
        if (!dirCodes.includes(value)) return undefined;
        return { phase: 'zu', vp: value };
      }
      if (state.phase === 'root_z') return { phase: 'root_d' };
      if (state.phase === 'root_d') return value === 1 ? { phase: 'accept' } : undefined;
      if (state.phase === 'zu') return { phase: 'du', vp: state.vp, pu: value % 2 };
      if (state.phase === 'du') {
        if (value < 2) return undefined;
        return { phase: 'nz', vp: state.vp, pu: state.pu, targetD: value - 1, idx: 0 };
      }
      if (state.phase === 'nz') {
        const dir = dirCodes[state.idx];
        const sameShade = value % 2 === state.pu;
        if (dir === state.vp) {
          if (!sameShade) return undefined;
          return { phase: 'nd_need', targetD: state.targetD };
        }
        // Earlier direction must not be an eligible shallower neighbour.
        return {
          phase: sameShade ? 'nd_forbid' : 'nd_skip',
          vp: state.vp,
          pu: state.pu,
          targetD: state.targetD,
          idx: state.idx,
        };
      }
      if (state.phase === 'nd_need') {
        return value === state.targetD ? { phase: 'accept' } : undefined;
      }
      if (state.phase === 'nd_forbid') {
        if (value === state.targetD) return undefined;
        return { phase: 'nz', vp: state.vp, pu: state.pu, targetD: state.targetD, idx: state.idx + 1 };
      }
      if (state.phase === 'nd_skip') {
        return { phase: 'nz', vp: state.vp, pu: state.pu, targetD: state.targetD, idx: state.idx + 1 };
      }
      return undefined;
    },
    accept: (state) => state.phase === 'accept',
    maxDepth: 3 + 2 * dirCodes.length,
  }, shape);
  parentSpecCache.set(key, spec);
  return spec;
}

const parentConstraints = cells.map((cell) => {
  const nbPairs = [];
  const dirCodes = [];
  for (const d of DIRS) {
    const nb = graph.step(cell, d.dr, d.dc);
    if (nb) {
      dirCodes.push(d.code);
      nbPairs.push(size.at(nb), depth.at(nb));
    }
  }
  return new NFA(
    getParentSpec(dirCodes),
    'canonical-parent',
    parent.at(cell),
    size.at(cell),
    depth.at(cell),
    ...nbPairs,
  );
});

// Subtree digit-set accumulation per 3-digit band (disjoint union over children
// plus cell's own digit). Enforces no repeated digits within every component.
// Reads [digit(u), parent(n1), band(n1), ..., parent(nk), band(nk), band(u)].
const bandSpecCache = new Map();
function getBandSpec(bandIdx, childDirCodes) {
  const key = `${bandIdx}:${childDirCodes.join(',')}`;
  if (bandSpecCache.has(key)) return bandSpecCache.get(key);
  const lo = bandIdx * 3 + 1;
  const hi = lo + 2;
  const n = childDirCodes.length;
  const spec = NFA.encodeSpec({
    startState: { phase: 'digit' },
    transition: (state, value) => {
      if (state.phase === 'digit') {
        const mask = (value >= lo && value <= hi) ? (1 << (value - lo)) : 0;
        return { phase: 'vp', idx: 0, mask };
      }
      if (state.phase === 'vp') {
        const isChild = value === childDirCodes[state.idx];
        return { phase: isChild ? 'child_b' : 'skip_b', idx: state.idx, mask: state.mask };
      }
      if (state.phase === 'child_b') {
        if (value > 8) return undefined;
        const cm = value - 1;
        if ((state.mask & cm) !== 0) return undefined;
        const nextMask = state.mask | cm;
        return state.idx + 1 < n
          ? { phase: 'vp', idx: state.idx + 1, mask: nextMask }
          : { phase: 'final', mask: nextMask };
      }
      if (state.phase === 'skip_b') {
        if (value > 8) return undefined;
        return state.idx + 1 < n
          ? { phase: 'vp', idx: state.idx + 1, mask: state.mask }
          : { phase: 'final', mask: state.mask };
      }
      if (state.phase === 'final') {
        return value - 1 === state.mask ? { phase: 'done' } : undefined;
      }
      return undefined;
    },
    accept: (state) => state.phase === 'done',
    maxDepth: 2 + 2 * n,
  }, shape);
  bandSpecCache.set(key, spec);
  return spec;
}

const bandConstraints = cells.flatMap((cell) => {
  const nbs = [];
  const childDirCodes = [];
  for (const d of DIRS) {
    const nb = graph.step(cell, d.dr, d.dc);
    if (nb) {
      nbs.push(nb);
      childDirCodes.push(d.opp);
    }
  }
  return bands.map((band, bandIdx) => new NFA(
    getBandSpec(bandIdx, childDirCodes),
    `subtree-band-${bandIdx + 1}`,
    cell,
    ...nbs.flatMap((nb) => [parent.at(nb), band.at(nb)]),
    band.at(cell),
  ));
});

// At each component root (parent = 1), VZ equals the total popcount of the
// component's three digit-set bands. Reads [parent, size, band1, band2, band3].
const rootSizeSpec = NFA.encodeSpec({
  startState: { phase: 'vp' },
  transition: (state, value) => {
    if (state.phase === 'any') return state;
    if (state.phase === 'vp') return value === 1 ? { phase: 'z' } : { phase: 'any' };
    if (state.phase === 'z') return { phase: 'b1', rem: value };
    if (state.phase === 'b1') {
      if (value > 8) return undefined;
      const rem = state.rem - POPCOUNT[value - 1];
      return rem >= 0 && rem <= 6 ? { phase: 'b2', rem } : undefined;
    }
    if (state.phase === 'b2') {
      if (value > 8) return undefined;
      const rem = state.rem - POPCOUNT[value - 1];
      return rem >= 0 && rem <= 3 ? { phase: 'b3', rem } : undefined;
    }
    if (state.phase === 'b3') {
      if (value > 8) return undefined;
      return state.rem === POPCOUNT[value - 1] ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'done' || state.phase === 'any',
  maxDepth: 5,
}, shape);

const rootSizeConstraints = cells.map((cell) => new NFA(
  rootSizeSpec,
  'root-size',
  parent.at(cell),
  size.at(cell),
  band1.at(cell),
  band2.at(cell),
  band3.at(cell),
));

// Circled cells: digit equals the size of the Chiaroscuro group containing it.
const circleConstraints = CIRCLES.map((cell) => new SameValues(2, cell, size.at(cell)));

// Upper-left corner sum clues: at the component's root (VR(u), VC(u)), the three
// digit-set bands must sum to the clue total.
const BAND_SUMS = [
  [0, 1, 2, 3, 3, 4, 5, 6],      // {1, 2, 3}
  [0, 4, 5, 9, 6, 10, 11, 15],   // {4, 5, 6}
  [0, 7, 8, 15, 9, 16, 17, 24],  // {7, 8, 9}
];

function maxSubsetSizeForSum(target) {
  let best = 0;
  for (let m1 = 0; m1 < 8; m1++) {
    for (let m2 = 0; m2 < 8; m2++) {
      for (let m3 = 0; m3 < 8; m3++) {
        if (BAND_SUMS[0][m1] + BAND_SUMS[1][m2] + BAND_SUMS[2][m3] === target) {
          const sz = POPCOUNT[m1] + POPCOUNT[m2] + POPCOUNT[m3];
          if (sz > best) best = sz;
        }
      }
    }
  }
  return best;
}

const sumSpecCache = new Map();
function getSumSpec(target) {
  if (sumSpecCache.has(target)) return sumSpecCache.get(target);
  const spec = NFA.encodeSpec({
    startState: { phase: 'b1', sum: 0 },
    transition: (state, value) => {
      if (value > 8) return undefined;
      const m = value - 1;
      if (state.phase === 'b1') {
        const s = BAND_SUMS[0][m];
        return s <= target ? { phase: 'b2', sum: s } : undefined;
      }
      if (state.phase === 'b2') {
        const s = state.sum + BAND_SUMS[1][m];
        return s <= target && s + 24 >= target ? { phase: 'b3', sum: s } : undefined;
      }
      if (state.phase === 'b3') {
        return state.sum + BAND_SUMS[2][m] === target ? { phase: 'done' } : undefined;
      }
      return undefined;
    },
    accept: (state) => state.phase === 'done',
    maxDepth: 3,
  }, shape);
  sumSpecCache.set(target, spec);
  return spec;
}

// A component of size <= maxSz containing u has its reading-order root at or
// before u and within Manhattan distance <= maxSz - 1.
const sumClueConstraints = SUM_CLUES.map(([cell, target]) => {
  const { row: ur, col: uc } = parseCellId(cell);
  const maxDist = maxSubsetSizeForSum(target) - 1;
  const spec = getSumSpec(target);
  const branches = cells.filter((r) => {
    const { row: rr, col: rc } = parseCellId(r);
    const beforeOrEq = rr < ur || (rr === ur && rc <= uc);
    const dist = Math.abs(rr - ur) + Math.abs(rc - uc);
    return beforeOrEq && dist <= maxDist;
  }).map((r) => {
    const { row: rr, col: rc } = parseCellId(r);
    return new And([
      new Given(rootRow.at(cell), rr),
      new Given(rootCol.at(cell), rc),
      new NFA(spec, `sum-${target}`, band1.at(r), band2.at(r), band3.at(r)),
    ]);
  });
  return new Or(branches);
});

// Sound cardinality shadow of free-polyomino distinctness: at most P(s) groups
// of size s, so at most s * P(s) cells with VZ === s.
// Free polyomino counts: P(1)=1, P(2)=1, P(3)=2, P(4)=5, P(5)=12 (s >= 6 exceeds 81).
const FREE_POLYOMINO_CELL_CAPS = [
  [1, 1],
  [2, 2],
  [3, 6],
  [4, 20],
  [5, 60],
];

const polyominoCapConstraints = FREE_POLYOMINO_CELL_CAPS.map(([s, maxCells]) => {
  const spec = NFA.encodeSpec({
    startState: 0,
    transition: (count, value) => {
      const next = count + (value === s ? 1 : 0);
      return next <= maxCells ? next : undefined;
    },
    accept: () => true,
  }, shape);
  return new NFA(spec, `max-size-${s}-cells`, ...size.cells());
});

return [
  shape,
  size.toVar('group size'),
  rootRow.toVar('root row'),
  rootCol.toVar('root col'),
  depth.toVar('bfs depth'),
  parent.toVar('bfs parent'),
  band1.toVar('digits 1-3'),
  band2.toVar('digits 4-6'),
  band3.toVar('digits 7-9'),
  ...domainGivens,
  ...sizeEdgeConstraints,
  ...edgeConstraints,
  ...rootCheckConstraints,
  ...parentConstraints,
  ...bandConstraints,
  ...rootSizeConstraints,
  ...circleConstraints,
  ...sumClueConstraints,
  ...polyominoCapConstraints,
];
