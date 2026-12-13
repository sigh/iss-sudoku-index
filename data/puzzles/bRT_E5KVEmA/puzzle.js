// Title: 3 in 1
// Author: PjotrV
// Video: https://www.youtube.com/watch?v=bRT_E5KVEmA
// Source: https://sudokupad.app/ox3v11xvil

// Rules encoded:
// - 9x9 Raw grid (no Sudoku rows/columns/boxes); main board holds Star Battle
//   stars (1 = star, 0 = no star), matching the source answer convention.
// - Part 1 (Fillomino): partition the 9x9 grid into orthogonally connected
//   regions whose sizes equal the numbers in their cells, with no two
//   orthogonally adjacent regions sharing the same size, matching the 28
//   printed Fillomino clues.
//   Every Fillomino region contains a 4-cell LITS tetromino (size >= 4).
//   Disjoint clued regions of sizes 14 (R6C1), 13 (R3C3), 12 (R2C1), 6 (R2C9),
//   three 5s at pairwise Manhattan distance >= 6 > 4 (R3C1, R3C7, R7C5), and
//   two 4s at Manhattan distance 9 > 3 (R1C9, R7C6) consume at least 68 of 81
//   cells, leaving at most 13 cells for any other region; thus every Fillomino
//   size lies in 4..14 and BFS depth lies in 0..13.
// - Part 2 (LITS): place one tetromino (L, I, T, or S) in each Fillomino
//   region; no two tetrominoes of the same shape (up to rotation/reflection)
//   share an edge; all tetrominoes form one orthogonally connected area; no
//   2x2 area is completely covered in tetrominoes.
// - Part 3 (Star Battle): place 1 star in each row, column, and LITS unshaded
//   connected component, with no two stars touching even diagonally.
//   Since there are 9 rows (1 star each) and 1 star per unshaded component,
//   there are 9 unshaded components, canonically labelled 1..9 by the row of
//   their unique star.
//
// Overlays (0..15 alphabet):
// - VU (1..13): 1..9 = unshaded Star Battle region (star's row);
//               10 = L, 11 = I, 12 = T, 13 = S (shaded LITS tetromino shape).
// - VT (0..4):  0 = unshaded; in-region shaded degree/turn role:
//               1 = END (deg 1), 2 = STRAIGHT (deg 2 opposite),
//               3 = BENT (deg 2 perpendicular), 4 = BRANCH (deg 3).
// - VR (1..9):  Fillomino region root row (first cell in reading order).
// - VC (1..9):  Fillomino region root col.
// - VD (0..13): Fillomino BFS shortest-path distance from (VR, VC).
// - VN (4..14): Fillomino region size.

const shape = new Shape('9x9', '0-15', 'Raw');
const graph = cellGraph(shape);
const cells = graph.cells();
const coords = cells.map(c => parseCellId(c));

const VU = graph.makeOverlay('VU');
const VT = graph.makeOverlay('VT');
const VR = graph.makeOverlay('VR');
const VC = graph.makeOverlay('VC');
const VD = graph.makeOverlay('VD');
const VN = graph.makeOverlay('VN');

// 28 Fillomino number clues transcribed from the drawn text layer.
const FILLOMINO_CLUES = new Map([
  ['R1C7', 12], ['R1C9', 4],
  ['R2C1', 12], ['R2C2', 5], ['R2C3', 12], ['R2C9', 6],
  ['R3C1', 5], ['R3C3', 13], ['R3C5', 13], ['R3C7', 5], ['R3C8', 6],
  ['R4C2', 5], ['R4C5', 5], ['R4C9', 13],
  ['R5C4', 5], ['R5C5', 13], ['R5C7', 13],
  ['R6C1', 14], ['R6C6', 13],
  ['R7C5', 5], ['R7C6', 4], ['R7C7', 13],
  ['R8C2', 14], ['R8C3', 14], ['R8C4', 13], ['R8C5', 4], ['R8C9', 13],
  ['R9C9', 14],
]);

const RANGE = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

// Orthogonal edges (each unordered adjacent pair listed once).
const orthoEdges = cells.flatMap((c) => {
  const right = graph.step(c, 0, 1);
  const down = graph.step(c, 1, 0);
  return [...(right ? [[c, right]] : []), ...(down ? [[c, down]] : [])];
});

// Domain restrictions on main board and auxiliary overlays.
const boardDomains = [graph.makeReplicate(new Given('R1C1', 0, 1))];
const vuDomains = [VU.makeReplicate(new Given(VU.at('R1C1'), ...RANGE(1, 13)))];
const vtDomains = [VT.makeReplicate(new Given(VT.at('R1C1'), ...RANGE(0, 4)))];
const vcDomains = [VC.makeReplicate(new Given(VC.at('R1C1'), ...RANGE(1, 9)))];
// Root row is at or before the cell's own row.
const vrDomains = cells.map((c, i) => new Given(VR.at(c), ...RANGE(1, coords[i].row)));
// Cells at index >= 78 have < 4 cells at or after them, so they cannot be a region root (VD >= 1).
const vdDomains = [
  VD.makeReplicate(new Given(VD.at('R1C1'), ...RANGE(0, 13)), VD.at(cells.slice(0, 78))),
  VD.makeReplicate(new Given(VD.at('R1C1'), ...RANGE(1, 13)), VD.at(cells.slice(78))),
];
const vnDomains = [
  ...Array.from(FILLOMINO_CLUES, ([c, val]) => new Given(VN.at(c), val)),
  VN.makeReplicate(new Given(VN.at('R1C1'), ...RANGE(4, 14))),
];

// --- Part 1: Fillomino (canonical root + BFS depth + size scan) ---

// Root validity NFA over [VR(c), VC(c), VD(c)]:
// root <= (r, c) in reading order, and VD === 0 iff root === (r, c).
// States: { step: 'r'|'c'|'d'|'done', flag } where flag is -1/0 (row cmp) then 0/1 (isSelf).
const makeRootSpec = (r, c) => NFA.encodeSpec({
  startState: { step: 'r', flag: 0 },
  transition: (s, v) => {
    if (s.step === 'r') {
      if (v < 1 || v > r) return undefined;
      return { step: 'c', flag: v < r ? -1 : 0 };
    }
    if (s.step === 'c') {
      if (v < 1 || v > 9) return undefined;
      if (s.flag === 0 && v > c) return undefined;
      return { step: 'd', flag: (s.flag === 0 && v === c) ? 1 : 0 };
    }
    if (s.step === 'd') {
      if (v < 0 || v > 13) return undefined;
      if (s.flag === 1 ? v !== 0 : v === 0) return undefined;
      return { step: 'done', flag: 0 };
    }
    return undefined;
  },
  accept: s => s.step === 'done',
}, shape);

const fillominoRoots = cells.map((c, i) => new NFA(
  makeRootSpec(coords[i].row, coords[i].col),
  `root_${c}`,
  [VR.at(c), VC.at(c), VD.at(c)],
));

// Descent: every non-root cell has an orthogonal neighbour with the same root and VD - 1.
const depthStepKey = Pair.fnToKey((nbD, curD) => nbD + 1 === curD, shape);
const fillominoDescent = cells.slice(1).map(c => new Or([
  new Given(VD.at(c), 0),
  ...graph.neighbours(c).map(nb => new And([
    new SameValues(2, VR.at(nb), VR.at(c)),
    new SameValues(2, VC.at(nb), VC.at(c)),
    new Pair(depthStepKey, 'depthStep', VD.at(nb), VD.at(c)),
  ])),
]));

// Orthogonal edge NFA over [VR(a), VR(b), VC(a), VC(b), VN(a), VN(b)]:
// Fillomino numbers match iff the two cells share the same root.
// States: { step: 'ra'|'rb'|'ca'|'cb'|'na'|'nb'|'done', val, same }.
const edgeRootSizeSpec = NFA.encodeSpec({
  startState: { step: 'ra', val: 0, same: 0 },
  transition: (s, v) => {
    if (s.step === 'ra') {
      if (v < 1 || v > 9) return undefined;
      return { step: 'rb', val: v, same: 0 };
    }
    if (s.step === 'rb') {
      if (v < 1 || v > 9) return undefined;
      return { step: 'ca', val: 0, same: v === s.val ? 1 : 0 };
    }
    if (s.step === 'ca') {
      if (v < 1 || v > 9) return undefined;
      return { step: 'cb', val: v, same: s.same };
    }
    if (s.step === 'cb') {
      if (v < 1 || v > 9) return undefined;
      return { step: 'na', val: 0, same: (s.same === 1 && v === s.val) ? 1 : 0 };
    }
    if (s.step === 'na') {
      if (v < 4 || v > 14) return undefined;
      return { step: 'nb', val: v, same: s.same };
    }
    if (s.step === 'nb') {
      if (v < 4 || v > 14) return undefined;
      if ((v === s.val) !== (s.same === 1)) return undefined;
      return { step: 'done', val: 0, same: 0 };
    }
    return undefined;
  },
  accept: s => s.step === 'done',
}, shape);

const fillominoEdgeRootSize = orthoEdges.map(([a, b]) => new NFA(
  edgeRootSizeSpec,
  'fillEdge',
  [VR.at(a), VR.at(b), VC.at(a), VC.at(b), VN.at(a), VN.at(b)],
));

// Orthogonal edge NFA over [VN(a), VN(b), VD(a), VD(b)]:
// since adjacent regions have distinct sizes, VN(a) === VN(b) iff same region,
// in which case BFS depths differ by at most 1 (pinning VD uniquely).
// States: { step: 'na'|'nb'|'da'|'db'|'skip1'|'skip2'|'done', val }.
const edgeDepthSpec = NFA.encodeSpec({
  startState: { step: 'na', val: 0 },
  transition: (s, v) => {
    if (s.step === 'na') {
      if (v < 4 || v > 14) return undefined;
      return { step: 'nb', val: v };
    }
    if (s.step === 'nb') {
      if (v < 4 || v > 14) return undefined;
      return v === s.val ? { step: 'da', val: 0 } : { step: 'skip1', val: 0 };
    }
    if (s.step === 'skip1') {
      if (v < 0 || v > 13) return undefined;
      return { step: 'skip2', val: 0 };
    }
    if (s.step === 'skip2') {
      if (v < 0 || v > 13) return undefined;
      return { step: 'done', val: 0 };
    }
    if (s.step === 'da') {
      if (v < 0 || v > 13) return undefined;
      return { step: 'db', val: v };
    }
    if (s.step === 'db') {
      if (v < 0 || v > 13) return undefined;
      if (Math.abs(v - s.val) > 1) return undefined;
      return { step: 'done', val: 0 };
    }
    return undefined;
  },
  accept: s => s.step === 'done',
}, shape);

const fillominoEdgeDepth = orthoEdges.map(([a, b]) => new NFA(
  edgeDepthSpec,
  'bfsEdge',
  [VN.at(a), VN.at(b), VD.at(a), VD.at(b)],
));

// Fillomino size scan per candidate root i = 0..77 over
// [VD(i), VN(i), VR(i+1), VC(i+1), ..., VR(80), VC(80)]:
// if VD(i) === 0, exactly VN(i) - 1 later cells have (VR, VC) === (r, c).
// States: { step: 'd'|'skip'|'sz'|'r'|'cMatch'|'cSkip', rem } where 'skip' is the non-root sink.
const makeSizeSpec = (r, c, maxRem) => NFA.encodeSpec({
  startState: { step: 'd', rem: 0 },
  transition: (s, v) => {
    if (s.step === 'skip') return s;
    if (s.step === 'd') {
      if (v === 0) return { step: 'sz', rem: 0 };
      if (v >= 1 && v <= 13) return { step: 'skip', rem: 0 };
      return undefined;
    }
    if (s.step === 'sz') {
      if (v < 4 || v > 14 || v - 1 > maxRem) return undefined;
      return { step: 'r', rem: v - 1 };
    }
    if (s.step === 'r') {
      if (v < 1 || v > 9) return undefined;
      return { step: v === r ? 'cMatch' : 'cSkip', rem: s.rem };
    }
    if (s.step === 'cSkip') {
      if (v < 1 || v > 9) return undefined;
      return { step: 'r', rem: s.rem };
    }
    if (s.step === 'cMatch') {
      if (v < 1 || v > 9) return undefined;
      if (v === c) {
        if (s.rem === 0) return undefined;
        return { step: 'r', rem: s.rem - 1 };
      }
      return { step: 'r', rem: s.rem };
    }
    return undefined;
  },
  accept: s => s.step === 'skip' || (s.step === 'r' && s.rem === 0),
}, shape);

const fillominoSizes = cells.slice(0, 78).map((c, i) => {
  const later = cells.slice(i + 1).flatMap(nc => [VR.at(nc), VC.at(nc)]);
  return new NFA(
    makeSizeSpec(coords[i].row, coords[i].col, Math.min(13, 80 - i)),
    `size_${c}`,
    [VD.at(c), VN.at(c), ...later],
  );
});

// --- Part 2: LITS ---

// All tetrominoes form a single orthogonally connected area.
const litsConnectivity = [new ConnectedValues('VU', [10, 11, 12, 13])];

// No 2x2 area is completely covered in tetrominoes.
// States: { step: 'seen', ok: 0|1 } where ok=1 once any unshaded cell (VU <= 9) is seen.
const no2x2ShadedSpec = NFA.encodeSpec({
  startState: { step: 'seen', ok: 0 },
  transition: (s, v) => {
    if (v < 1 || v > 13) return undefined;
    return { step: 'seen', ok: (s.ok === 1 || v <= 9) ? 1 : 0 };
  },
  accept: s => s.ok === 1,
}, shape);

const topLeft2x2 = cells.filter((_, i) => coords[i].row < 9 && coords[i].col < 9);
const litsNo2x2 = [
  VU.makeReplicate(
    new NFA(no2x2ShadedSpec, 'no2x2', [
      VU.at('R1C1'), VU.at('R1C2'), VU.at('R2C1'), VU.at('R2C2'),
    ]),
    VU.at(topLeft2x2),
  ),
];

// Orthogonal edge NFA over [VN(a), VN(b), VU(a), VU(b)]:
// if both cells are shaded (VU >= 10), they carry the same shape iff in the
// same Fillomino region (VN(a) === VN(b)), enforcing both uniform shape within
// each tetromino and no edge-touching same-shape tetrominoes across regions.
// States: { step: 'na'|'nb'|'ua'|'ubAny'|'ubSh'|'done', val, same }.
const litsEdgeShapeSpec = NFA.encodeSpec({
  startState: { step: 'na', val: 0, same: 0 },
  transition: (s, v) => {
    if (s.step === 'na') {
      if (v < 4 || v > 14) return undefined;
      return { step: 'nb', val: v, same: 0 };
    }
    if (s.step === 'nb') {
      if (v < 4 || v > 14) return undefined;
      return { step: 'ua', val: 0, same: v === s.val ? 1 : 0 };
    }
    if (s.step === 'ua') {
      if (v < 1 || v > 13) return undefined;
      return v <= 9
        ? { step: 'ubAny', val: 0, same: 0 }
        : { step: 'ubSh', val: v, same: s.same };
    }
    if (s.step === 'ubAny') {
      if (v < 1 || v > 13) return undefined;
      return { step: 'done', val: 0, same: 0 };
    }
    if (s.step === 'ubSh') {
      if (v < 1 || v > 13) return undefined;
      if (v >= 10 && (v === s.val) !== (s.same === 1)) return undefined;
      return { step: 'done', val: 0, same: 0 };
    }
    return undefined;
  },
  accept: s => s.step === 'done',
}, shape);

const litsEdgeShapes = orthoEdges.map(([a, b]) => new NFA(
  litsEdgeShapeSpec,
  'litsEdge',
  [VN.at(a), VN.at(b), VU.at(a), VU.at(b)],
));

// Local tetromino role NFA per cell over
// [VU(c), VT(c), VN(c), VU(nb0), VN(nb0), ...]:
// pins VT(c) to 0 when unshaded, or to the exact in-region shaded neighbour
// geometry (1=END, 2=STRAIGHT, 3=BENT, 4=BRANCH), restricted to roles compatible
// with VU(c)'s tetromino shape (L:1/2/3, I:1/2, T:1/4, S:1/3).
// Direction bits: N=1, S=2, E=4, W=8.
const DIRS = [
  { bit: 1, dr: -1, dc: 0 },
  { bit: 2, dr: 1, dc: 0 },
  { bit: 4, dr: 0, dc: 1 },
  { bit: 8, dr: 0, dc: -1 },
];
const SHAPE_ROLES = {
  10: new Set([1, 2, 3]), // L: END, STRAIGHT, BENT
  11: new Set([1, 2]),    // I: END, STRAIGHT
  12: new Set([1, 4]),    // T: END, BRANCH
  13: new Set([1, 3]),    // S: END, BENT
};
const VALID_ROLE_MASKS = {
  1: [1, 2, 4, 8],          // END: deg 1
  2: [3, 12],               // STRAIGHT: N|S or E|W
  3: [5, 9, 6, 10],         // BENT: perpendicular deg 2
  4: [7, 11, 13, 14],       // BRANCH: deg 3
};
const canExtendMask = (role, mask, remMask) => VALID_ROLE_MASKS[role].some(
  target => (target & mask) === mask && (target & ~(mask | remMask)) === 0,
);

const roleSpecCache = new Map();
const getRoleSpec = (dirBits) => {
  const key = dirBits.join(',');
  if (roleSpecCache.has(key)) return roleSpecCache.get(key);
  const k = dirBits.length;
  const allMask = dirBits.reduce((a, b) => a | b, 0);
  const remAfter = dirBits.map((_, idx) =>
    dirBits.slice(idx + 1).reduce((a, b) => a | b, 0),
  );
  // States: { step: 'u'|'tOff'|'tOn'|'sz'|'nbU'|'nbSkip'|'nbChk'|'skip'|'done', role, sz, idx, mask }.
  const spec = NFA.encodeSpec({
    startState: { step: 'u', role: 0, sz: 0, idx: 0, mask: 0 },
    transition: (s, v) => {
      if (s.step === 'skip') return s;
      if (s.step === 'u') {
        if (v < 1 || v > 13) return undefined;
        return v <= 9
          ? { step: 'tOff', role: 0, sz: 0, idx: 0, mask: 0 }
          : { step: 'tOn', role: v, sz: 0, idx: 0, mask: 0 };
      }
      if (s.step === 'tOff') {
        return v === 0 ? { step: 'skip', role: 0, sz: 0, idx: 0, mask: 0 } : undefined;
      }
      if (s.step === 'tOn') {
        if (!SHAPE_ROLES[s.role].has(v)) return undefined;
        if (!canExtendMask(v, 0, allMask)) return undefined;
        return { step: 'sz', role: v, sz: 0, idx: 0, mask: 0 };
      }
      if (s.step === 'sz') {
        if (v < 4 || v > 14) return undefined;
        return { step: 'nbU', role: s.role, sz: v, idx: 0, mask: 0 };
      }
      if (s.step === 'nbU') {
        if (v < 1 || v > 13) return undefined;
        if (v <= 9) {
          if (!canExtendMask(s.role, s.mask, remAfter[s.idx])) return undefined;
          return { step: 'nbSkip', role: s.role, sz: s.sz, idx: s.idx, mask: s.mask };
        }
        return { step: 'nbChk', role: s.role, sz: s.sz, idx: s.idx, mask: s.mask };
      }
      if (s.step === 'nbSkip') {
        if (v < 4 || v > 14) return undefined;
        const nextIdx = s.idx + 1;
        return nextIdx === k
          ? { step: 'done', role: 0, sz: 0, idx: 0, mask: 0 }
          : { step: 'nbU', role: s.role, sz: s.sz, idx: nextIdx, mask: s.mask };
      }
      if (s.step === 'nbChk') {
        if (v < 4 || v > 14) return undefined;
        const nextMask = v === s.sz ? (s.mask | dirBits[s.idx]) : s.mask;
        if (!canExtendMask(s.role, nextMask, remAfter[s.idx])) return undefined;
        const nextIdx = s.idx + 1;
        return nextIdx === k
          ? { step: 'done', role: 0, sz: 0, idx: 0, mask: 0 }
          : { step: 'nbU', role: s.role, sz: s.sz, idx: nextIdx, mask: nextMask };
      }
      return undefined;
    },
    accept: s => s.step === 'skip' || s.step === 'done',
  }, shape);
  roleSpecCache.set(key, spec);
  return spec;
};

const litsLocalRoles = cells.map((c) => {
  const present = DIRS
    .map(d => ({ bit: d.bit, nb: graph.step(c, d.dr, d.dc) }))
    .filter(x => x.nb !== null);
  const spec = getRoleSpec(present.map(x => x.bit));
  return new NFA(
    spec,
    'tetroRole',
    [VU.at(c), VT.at(c), VN.at(c), ...present.flatMap(x => [VU.at(x.nb), VN.at(x.nb)])],
  );
});

// Per-Fillomino-region tetromino count and role-multiset scan over
// [VD(i), VU(i), VT(i), VR(i+1), VC(i+1), VU(i+1), VT(i+1), ...].
// With no 2x2 shaded block, a 4-cell shaded subgraph with role multiset
//   L: 1 STRAIGHT + 1 BENT + 2 END
//   I: 2 STRAIGHT + 2 END
//   T: 1 BRANCH + 3 END
//   S: 2 BENT + 2 END
// is necessarily a single connected tetromino of that exact shape.
// States: { step: 'd'|'skip'|'uM'|'tM'|'r'|'cM'|'s3'|'s2'|'s1', sh, cnt, a, b }
// where a tracks STRAIGHT (L/I), BRANCH (T), or BENT (S), and b tracks BENT (L).
const makeTetroSpec = (r, c) => NFA.encodeSpec({
  startState: { step: 'd', sh: 0, cnt: 0, a: 0, b: 0 },
  transition: (s, v) => {
    if (s.step === 'skip') return s;
    if (s.step === 'd') {
      if (v === 0) return { step: 'uM', sh: 0, cnt: 0, a: 0, b: 0 };
      if (v >= 1 && v <= 13) return { step: 'skip', sh: 0, cnt: 0, a: 0, b: 0 };
      return undefined;
    }
    if (s.step === 'uM') {
      if (v < 1 || v > 13) return undefined;
      if (v <= 9) return { step: 's1', sh: s.sh, cnt: s.cnt, a: s.a, b: s.b };
      if (s.sh !== 0 && s.sh !== v) return undefined;
      if (s.cnt >= 4) return undefined;
      return { step: 'tM', sh: v, cnt: s.cnt + 1, a: s.a, b: s.b };
    }
    if (s.step === 'tM') {
      let { a, b } = s;
      if (s.sh === 10) {
        if (v === 2) a += 1;
        else if (v === 3) b += 1;
        else if (v !== 1) return undefined;
        if (a > 1 || b > 1 || s.cnt - a - b > 2) return undefined;
      } else if (s.sh === 11) {
        if (v === 2) a += 1;
        else if (v !== 1) return undefined;
        if (a > 2 || s.cnt - a > 2) return undefined;
      } else if (s.sh === 12) {
        if (v === 4) a += 1;
        else if (v !== 1) return undefined;
        if (a > 1 || s.cnt - a > 3) return undefined;
      } else {
        if (v === 3) a += 1;
        else if (v !== 1) return undefined;
        if (a > 2 || s.cnt - a > 2) return undefined;
      }
      return { step: 'r', sh: s.sh, cnt: s.cnt, a, b };
    }
    if (s.step === 'r') {
      if (v < 1 || v > 9) return undefined;
      return { step: v === r ? 'cM' : 's3', sh: s.sh, cnt: s.cnt, a: s.a, b: s.b };
    }
    if (s.step === 'cM') {
      if (v < 1 || v > 9) return undefined;
      return { step: v === c ? 'uM' : 's2', sh: s.sh, cnt: s.cnt, a: s.a, b: s.b };
    }
    if (s.step === 's3') return { step: 's2', sh: s.sh, cnt: s.cnt, a: s.a, b: s.b };
    if (s.step === 's2') return { step: 's1', sh: s.sh, cnt: s.cnt, a: s.a, b: s.b };
    if (s.step === 's1') return { step: 'r', sh: s.sh, cnt: s.cnt, a: s.a, b: s.b };
    return undefined;
  },
  accept: s => s.step === 'skip' || (
    s.step === 'r' && s.cnt === 4 && (
      (s.sh === 10 && s.a === 1 && s.b === 1) ||
      (s.sh === 11 && s.a === 2) ||
      (s.sh === 12 && s.a === 1) ||
      (s.sh === 13 && s.a === 2)
    )
  ),
}, shape);

const litsPerRegionTetrominoes = cells.slice(0, 78).map((c, i) => {
  const later = cells.slice(i + 1).flatMap(nc => [VR.at(nc), VC.at(nc), VU.at(nc), VT.at(nc)]);
  return new NFA(
    makeTetroSpec(coords[i].row, coords[i].col),
    `tetro_${c}`,
    [VD.at(c), VU.at(c), VT.at(c), ...later],
  );
});

// --- Part 3: Star Battle on LITS unshaded regions ---

// 1 star per row and 1 star per column.
const starRowColCounts = [
  ...graph.rows().map(row => new Sum(1, ...row)),
  ...graph.columns().map(col => new Sum(1, ...col)),
];

// No two stars touch, even diagonally.
const noAdjacentStarsKey = Pair.fnToKey((a, b) => !(a === 1 && b === 1), shape);
const starNoTouch = [
  graph.makeReplicate(
    new Pair(noAdjacentStarsKey, 'noStarTouch', 'R1C1', 'R1C2'),
    cells.filter((_, i) => coords[i].col < 9),
  ),
  graph.makeReplicate(
    new Pair(noAdjacentStarsKey, 'noStarTouch', 'R1C1', 'R2C1'),
    cells.filter((_, i) => coords[i].row < 9),
  ),
  graph.makeReplicate(
    new Pair(noAdjacentStarsKey, 'noStarTouch', 'R1C1', 'R2C2'),
    topLeft2x2,
  ),
  graph.makeReplicate(
    new Pair(noAdjacentStarsKey, 'noStarTouch', 'R1C2', 'R2C1'),
    topLeft2x2,
  ),
];

// Each star in row r lies in an unshaded cell labelled r in VU.
const starRowKeys = RANGE(1, 9).map(r =>
  Pair.fnToKey((star, vu) => star === 0 || vu === r, shape),
);
const starRegionAnchors = cells.map((c, i) => new Pair(
  starRowKeys[coords[i].row - 1],
  `starRow${coords[i].row}`,
  c,
  VU.at(c),
));

// Orthogonally adjacent unshaded cells share the same Star Battle region label.
const unshadedSameKey = Pair.fnToKey((a, b) => a >= 10 || b >= 10 || a === b, shape);
const unshadedRegionEdges = [
  VU.makeReplicate(
    new Pair(unshadedSameKey, 'unshadedSame', VU.at('R1C1'), VU.at('R1C2')),
    VU.at(cells.filter((_, i) => coords[i].col < 9)),
  ),
  VU.makeReplicate(
    new Pair(unshadedSameKey, 'unshadedSame', VU.at('R1C1'), VU.at('R2C1')),
    VU.at(cells.filter((_, i) => coords[i].row < 9)),
  ),
];

// Each of the 9 unshaded region labels forms one non-empty connected component.
const unshadedRegionConnectivity = RANGE(1, 9).map(r => new ConnectedValues('VU', r));

return [
  shape,
  VU.toVar('LITS/Star'),
  VT.toVar('TetroRole'),
  VR.toVar('FillRootR'),
  VC.toVar('FillRootC'),
  VD.toVar('FillDepth'),
  VN.toVar('FillSize'),
  ...boardDomains,
  ...vuDomains,
  ...vtDomains,
  ...vcDomains,
  ...vrDomains,
  ...vdDomains,
  ...vnDomains,
  ...fillominoRoots,
  ...fillominoDescent,
  ...fillominoEdgeRootSize,
  ...fillominoEdgeDepth,
  ...fillominoSizes,
  ...litsConnectivity,
  ...litsNo2x2,
  ...litsEdgeShapes,
  ...litsLocalRoles,
  ...litsPerRegionTetrominoes,
  ...starRowColCounts,
  ...starNoTouch,
  ...starRegionAnchors,
  ...unshadedRegionEdges,
  ...unshadedRegionConnectivity,
];
