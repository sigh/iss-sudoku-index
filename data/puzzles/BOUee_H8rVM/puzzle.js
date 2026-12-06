// Title: Denver
// Author: zetamath
// Video: https://www.youtube.com/watch?v=BOUee_H8rVM
// Source: https://app.crackingthecryptic.com/sudoku/9rb36pr87q

// Rules encoded (no omissions):
// 1. 10x10 non-Sudoku grid partitioned into orthogonally connected ominos; every
//    cell holds a digit (1-9) equal to its omino's cell count, and two ominos
//    of the same size may not touch orthogonally.
// 2. A single simple orthogonal loop passes through the centres of some cells,
//    visiting every omino in exactly one contiguous run of 1..size cells.
// 3. No omino border may separate two orthogonally adjacent unvisited cells.
// 4. Each of the 29 drawn in-cell arrows marks an omino border on the side it
//    points to, and the target cell's digit equals the count of loop-visited
//    cells in the arrow cell's omino.
//
// Encoding (900 search cells on Shape 10x10, 1-14, Raw):
// - Board cells (1-9): omino size digit.
// - VR (1-10), VC (1-10), VD (1-9): canonical reading-order root row/col and
//   BFS distance + 1 (root has VD = 1), uniquely determined by the partition.
// - VL (1-13): directed loop state (1 = unvisited; 2..13 = ordered (inDir, outDir)
//   pairs). First visited cell in reading order is pinned as the seam with
//   inDir = D, outDir = R to fix loop orientation.
// - VA (1-12), VB (1-14): loop position mod 11 and mod 13 (1 = unvisited;
//   2..mod+1 = residue 0..mod-1). Since lcm(11, 13) = 143 > 100, only the seam
//   carries (2, 2), preventing disjoint subtours.
// - VE (1-3): loop entry status (1 = unvisited; 2 = visited whose loop
//   predecessor shares its digit/omino; 3 = visited whose loop predecessor lies
//   in a different omino).
// - VN (1-9): count of loop-visited cells in the cell's omino, verified at each
//   root and broadcast across same-digit orthogonal edges.

const N = 10;
const shape = new Shape('10x10', '1-14', 'Raw');
const graph = cellGraph(shape);
const cells = graph.cells();
const coords = cells.map((id) => ({ id, ...parseCellId(id) }));

const VR = graph.makeOverlay('VR');
const VC = graph.makeOverlay('VC');
const VD = graph.makeOverlay('VD');
const VL = graph.makeOverlay('VL');
const VA = graph.makeOverlay('VA');
const VB = graph.makeOverlay('VB');
const VE = graph.makeOverlay('VE');
const VN = graph.makeOverlay('VN');

const DIRS = [
  { dr: -1, dc: 0, opp: 2 }, // 0: up
  { dr: 0, dc: 1, opp: 3 },  // 1: right
  { dr: 1, dc: 0, opp: 0 },  // 2: down
  { dr: 0, dc: -1, opp: 1 }, // 3: left
];
const LOOP_OFF = 1;
const CODE_INFO = [null, null];
for (let inD = 0; inD < 4; inD++) {
  for (let outD = 0; outD < 4; outD++) {
    if (inD !== outD) CODE_INFO.push({ inD, outD });
  }
}
const SEAM_CODE = CODE_INFO.findIndex(
  (info) => info && info.inD === 2 && info.outD === 1,
);
const nextMod = (v, mod) => 2 + ((v - 2 + 1) % mod);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const orthoEdges = coords.flatMap(({ id, row, col }) => [
  ...(col < N ? [{ u: id, v: makeCellId(row, col + 1), dir: 1, opp: 3 }] : []),
  ...(row < N ? [{ u: id, v: makeCellId(row + 1, col), dir: 2, opp: 0 }] : []),
]);

// Drawn black in-cell arrows (29 entries; four cells carry two arrows).
// Each entry is [row, col, dr, dc] from source cell across border to target cell.
const ARROW_SPECS = [
  [1, 1, 0, 1],
  [1, 2, 1, 0],
  [1, 5, 0, 1],
  [1, 7, 0, 1],
  [2, 3, 0, 1],
  [2, 7, 1, 0],
  [2, 8, 1, 0],
  [2, 10, -1, 0],
  [3, 1, 0, 1],
  [3, 3, 0, 1],
  [3, 6, 0, -1],
  [3, 8, 1, 0],
  [3, 10, 0, -1],
  [4, 2, -1, 0],
  [4, 2, 1, 0],
  [4, 7, 1, 0],
  [5, 5, 0, 1],
  [6, 2, 1, 0],
  [6, 4, 1, 0],
  [6, 5, 0, 1],
  [6, 5, 1, 0],
  [6, 10, 0, -1],
  [6, 10, 1, 0],
  [7, 5, 0, 1],
  [7, 5, 1, 0],
  [9, 6, 0, 1],
  [9, 9, -1, 0],
  [10, 6, 0, 1],
  [10, 7, 0, 1],
];

// Per-cell domain restrictions (restricting board cells back to 1-9 and each
// Var overlay to its active state alphabet; VL boundary Givens forbid exiting the grid).
const boundaryVlDomains = coords
  .filter(({ row, col }) => row === 1 || row === N || col === 1 || col === N)
  .map(({ id, row, col }) => {
    const allowed = [LOOP_OFF];
    for (let code = 2; code <= 13; code++) {
      const { inD, outD } = CODE_INFO[code];
      const inBounds = [inD, outD].every((d) => {
        const nr = row + DIRS[d].dr;
        const nc = col + DIRS[d].dc;
        return nr >= 1 && nr <= N && nc >= 1 && nc <= N;
      });
      if (inBounds) allowed.push(code);
    }
    return new Given(VL.at(id), ...allowed);
  });

const domains = [
  graph.makeReplicate(new Given('R1C1', ...range(1, 9))),
  VR.makeReplicate(new Given(VR.at('R1C1'), ...range(1, N))),
  VC.makeReplicate(new Given(VC.at('R1C1'), ...range(1, N))),
  VD.makeReplicate(new Given(VD.at('R1C1'), ...range(1, 9))),
  VL.makeReplicate(new Given(VL.at('R1C1'), ...range(1, 13))),
  ...boundaryVlDomains,
  VA.makeReplicate(new Given(VA.at('R1C1'), ...range(1, 12))),
  VE.makeReplicate(new Given(VE.at('R1C1'), ...range(1, 3))),
  VN.makeReplicate(new Given(VN.at('R1C1'), ...range(1, 9))),
];

// Canonical root NFA per cell over [VR, VC, VD]:
// - p='r': checks rootRow <= row; eq=1 iff rootRow === row.
// - p='c': if eq=1 checks rootCol <= col; root=1 iff (VR, VC) === (row, col).
// - p='d': root cell requires VD = 1; non-root requires VD >= 2.
const rootNfas = coords.map(({ id, row, col }) => {
  const spec = NFA.encodeSpec({
    startState: { p: 'r' },
    transition: (s, v) => {
      if (s.p === 'r') return v <= row ? { p: 'c', eq: v === row ? 1 : 0 } : undefined;
      if (s.p === 'c') {
        if (v > N) return undefined;
        if (s.eq === 1) return v <= col ? { p: 'd', root: v === col ? 1 : 0 } : undefined;
        return { p: 'd', root: 0 };
      }
      if (s.p === 'd') {
        if (v > 9) return undefined;
        return s.root === 1
          ? (v === 1 ? { p: 'ok' } : undefined)
          : (v >= 2 ? { p: 'ok' } : undefined);
      }
      return undefined;
    },
    accept: (s) => s.p === 'ok',
  }, shape);
  return new NFA(spec, 'root', VR.at(id), VC.at(id), VD.at(id));
});

// BFS descent: every cell either is its root (VD = 1) or has an orthogonal
// neighbour sharing (VR, VC) with VD one smaller.
const depthStepKey = Pair.fnToKey((du, dv) => du <= 9 && dv <= 9 && du === dv + 1, shape);
const descentConstraints = cells.map((u) => new Or([
  new Given(VD.at(u), 1),
  ...graph.neighbours(u).map((v) => new And([
    new SameValues(2, VR.at(u), VR.at(v)),
    new SameValues(2, VC.at(u), VC.at(v)),
    new Pair(depthStepKey, 'depthStep', VD.at(u), VD.at(v)),
  ])),
]));

// Fillomino edge NFA over [G(u), G(v), VR(u), VR(v), VC(u), VC(v), VD(u), VD(v)]:
// Enforces equal digits iff equal (VR, VC) roots, and |VD(u) - VD(v)| <= 1 on
// same-root edges so VD equals exact BFS distance + 1.
// States: gu/gv compare digits -> same; ru/rv/cu/cv enforce root equality or
// inequality (mode 1 = same root, mode 2 = same row so col must differ, mode 0
// = rows already differ); du/dv check |du - dv| <= 1 when check = 1.
const fillominoEdgeSpec = NFA.encodeSpec({
  startState: { p: 'gu' },
  transition: (s, v) => {
    if (s.p === 'gu') return v <= 9 ? { p: 'gv', gu: v } : undefined;
    if (s.p === 'gv') return v <= 9 ? { p: 'ru', same: v === s.gu ? 1 : 0 } : undefined;
    if (s.p === 'ru') return v <= N ? { p: 'rv', same: s.same, ru: v } : undefined;
    if (s.p === 'rv') {
      if (v > N) return undefined;
      if (s.same === 1) return v === s.ru ? { p: 'cu', mode: 1 } : undefined;
      return { p: 'cu', mode: v === s.ru ? 2 : 0 };
    }
    if (s.p === 'cu') return v <= N ? { p: 'cv', mode: s.mode, cu: v } : undefined;
    if (s.p === 'cv') {
      if (v > N) return undefined;
      if (s.mode === 1) return v === s.cu ? { p: 'du', check: 1 } : undefined;
      if (s.mode === 2) return v !== s.cu ? { p: 'du', check: 0 } : undefined;
      return { p: 'du', check: 0 };
    }
    if (s.p === 'du') {
      if (v > 9) return undefined;
      return s.check === 1 ? { p: 'dv', check: 1, du: v } : { p: 'dv', check: 0, du: 0 };
    }
    if (s.p === 'dv') {
      if (v > 9) return undefined;
      return s.check === 1 ? (Math.abs(v - s.du) <= 1 ? { p: 'ok' } : undefined) : { p: 'ok' };
    }
    return undefined;
  },
  accept: (s) => s.p === 'ok',
}, shape);
const fillominoEdgeNfas = orthoEdges.map(({ u, v }) => new NFA(
  fillominoEdgeSpec, 'ominoEdge',
  u, v, VR.at(u), VR.at(v), VC.at(u), VC.at(v), VD.at(u), VD.at(v),
));

// Omino size NFA per candidate root r0 = (R0, C0) over [VD(r0), G(r0), ...]:
// Because VD <= 9, every cell with root r0 follows r0 in reading order and lies
// within Manhattan distance 8 of r0. If VD(r0) !== 1, enters sink 'skip'; else
// counts down rem = G(r0) - 1 on each later cell matching (R0, C0). For the
// bottom-right cell (no later cells), VD = 1 directly forces G = 1 via a Pair.
const lastRootSizeKey = Pair.fnToKey((vd, g) => vd <= 9 && g <= 9 && (vd !== 1 || g === 1), shape);
const sizeNfas = coords.map(({ id: r0, row: R0, col: C0 }, idx) => {
  const later = coords.slice(idx + 1).filter(
    ({ row, col }) => Math.abs(row - R0) + Math.abs(col - C0) <= 8,
  );
  if (later.length === 0) return new Pair(lastRootSizeKey, 'ominoSizeLast', VD.at(r0), r0);
  const spec = NFA.encodeSpec({
    startState: { p: 'vd' },
    transition: (s, v) => {
      if (s.p === 'vd') return v <= 9 ? (v === 1 ? { p: 'g' } : { p: 'skip' }) : undefined;
      if (s.p === 'skip') return { p: 'skip' };
      if (s.p === 'g') return v <= 9 ? { p: 'r', rem: v - 1 } : undefined;
      if (s.p === 'r') return v <= N ? { p: 'c', rem: s.rem, mr: v === R0 ? 1 : 0 } : undefined;
      if (s.p === 'c') {
        if (v > N) return undefined;
        if (s.mr === 1 && v === C0) return s.rem > 0 ? { p: 'r', rem: s.rem - 1 } : undefined;
        return { p: 'r', rem: s.rem };
      }
      return undefined;
    },
    accept: (s) => s.p === 'skip' || (s.p === 'r' && s.rem === 0),
  }, shape);
  return new NFA(
    spec, 'ominoSize',
    VD.at(r0), r0, ...later.flatMap(({ id }) => [VR.at(id), VC.at(id)]),
  );
});

// Global seam and non-empty loop NFA over [VL(c), VA(c), VB(c)] in reading order:
// - b_* phases (before seam): requires OFF (1, 1, 1) until first visited cell,
//   which must hold SEAM_CODE and counter origin (2, 2).
// - a_* phases (after seam): ties OFF across VL/VA/VB and forbids (2, 2) on any
//   later visited cell (a_on_bz requires VB >= 3 when VA = 2).
const seamSpec = NFA.encodeSpec({
  startState: { p: 'b_l' },
  transition: (s, v) => {
    if (s.p === 'b_l') {
      if (v === LOOP_OFF) return { p: 'b_off_a' };
      return v === SEAM_CODE ? { p: 'b_seam_a' } : undefined;
    }
    if (s.p === 'b_off_a') return v === 1 ? { p: 'b_off_b' } : undefined;
    if (s.p === 'b_off_b') return v === 1 ? { p: 'b_l' } : undefined;
    if (s.p === 'b_seam_a') return v === 2 ? { p: 'b_seam_b' } : undefined;
    if (s.p === 'b_seam_b') return v === 2 ? { p: 'a_l' } : undefined;
    if (s.p === 'a_l') {
      if (v === LOOP_OFF) return { p: 'a_off_a' };
      return v >= 2 && v <= 13 ? { p: 'a_on_a' } : undefined;
    }
    if (s.p === 'a_off_a') return v === 1 ? { p: 'a_off_b' } : undefined;
    if (s.p === 'a_off_b') return v === 1 ? { p: 'a_l' } : undefined;
    if (s.p === 'a_on_a') {
      if (v === 2) return { p: 'a_on_bz' };
      return v >= 3 && v <= 12 ? { p: 'a_on_bn' } : undefined;
    }
    if (s.p === 'a_on_bz') return v >= 3 && v <= 14 ? { p: 'a_l' } : undefined;
    if (s.p === 'a_on_bn') return v >= 2 && v <= 14 ? { p: 'a_l' } : undefined;
    return undefined;
  },
  accept: (s) => s.p === 'a_l',
}, shape);
const seamNfa = new NFA(
  seamSpec, 'loopSeam',
  ...cells.flatMap((c) => [VL.at(c), VA.at(c), VB.at(c)]),
);

// Directed loop edge agreement and coprime counter step NFA over
// [VL(u), VL(v), VA(u), VA(v), VB(u), VB(v)].
// mode: 0 = no edge (skip counters), 1 = directed edge u->v, 2 = v->u.
// On an active edge, target either resets to seam (2, 2) (z=1) or advances
// both residues by +1 mod 11 and +1 mod 13 (st=1).
const makeLoopEdgeSpec = (dir, opp) => NFA.encodeSpec({
  startState: { p: 'lu' },
  transition: (s, v) => {
    if (s.p === 'lu') {
      if (v > 13) return undefined;
      if (v === LOOP_OFF) return { p: 'lv', mode: 0 };
      const info = CODE_INFO[v];
      const mode = info.outD === dir ? 1 : (info.inD === dir ? 2 : 0);
      return { p: 'lv', mode };
    }
    if (s.p === 'lv') {
      if (v > 13) return undefined;
      const info = v === LOOP_OFF ? null : CODE_INFO[v];
      const vIn = Boolean(info && info.inD === opp);
      const vOut = Boolean(info && info.outD === opp);
      if (s.mode === 0) return !vIn && !vOut ? { p: 'skip' } : undefined;
      if (s.mode === 1) return vIn && !vOut ? { p: 'au', mode: 1 } : undefined;
      return vOut && !vIn ? { p: 'au', mode: 2 } : undefined;
    }
    if (s.p === 'skip') return { p: 'skip' };
    if (s.p === 'au') return v >= 2 && v <= 12 ? { p: 'av', mode: s.mode, au: v } : undefined;
    if (s.p === 'av') {
      if (v < 2 || v > 12) return undefined;
      const z = (s.mode === 1 ? v : s.au) === 2 ? 1 : 0;
      const st = (s.mode === 1 ? v === nextMod(s.au, 11) : s.au === nextMod(v, 11)) ? 1 : 0;
      if (z === 0 && st === 0) return undefined;
      return { p: 'bu', mode: s.mode, z, st };
    }
    if (s.p === 'bu') {
      return v >= 2 && v <= 14
        ? { p: 'bv', mode: s.mode, z: s.z, st: s.st, bu: v }
        : undefined;
    }
    if (s.p === 'bv') {
      if (v < 2 || v > 14) return undefined;
      const ok = s.mode === 1
        ? ((s.z === 1 && v === 2) || (s.st === 1 && v === nextMod(s.bu, 13)))
        : ((s.z === 1 && s.bu === 2) || (s.st === 1 && s.bu === nextMod(v, 13)));
      return ok ? { p: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: (s) => s.p === 'skip' || s.p === 'ok',
}, shape);
const loopEdgeSpecs = { 1: makeLoopEdgeSpec(1, 3), 2: makeLoopEdgeSpec(2, 0) };
const loopEdgeNfas = orthoEdges.map(({ u, v, dir }) => new NFA(
  loopEdgeSpecs[dir], 'loopEdge',
  VL.at(u), VL.at(v), VA.at(u), VA.at(v), VB.at(u), VB.at(v),
));

// Local entry-status NFA per cell over [VL(c), G(c), ...G(nbrs), VE(c)]:
// Sets VE(c) = 1 if unvisited, 2 if visited with same-digit loop predecessor
// (same omino by Fillomino rule), 3 if visited with different-digit predecessor.
const entrySpecCache = new Map();
const getEntrySpec = (nbrDirs) => {
  const key = nbrDirs.join(',');
  if (!entrySpecCache.has(key)) {
    const k = nbrDirs.length;
    entrySpecCache.set(key, NFA.encodeSpec({
      startState: { p: 'l' },
      transition: (s, v) => {
        if (s.p === 'l') {
          if (v === LOOP_OFF) return { p: 'off', left: 1 + k };
          if (v >= 2 && v <= 13) {
            const idx = nbrDirs.indexOf(CODE_INFO[v].inD);
            return idx >= 0 ? { p: 'gc', target: idx } : undefined;
          }
          return undefined;
        }
        if (s.p === 'off') {
          if (s.left > 0) return v <= 9 ? { p: 'off', left: s.left - 1 } : undefined;
          return v === 1 ? { p: 'ok' } : undefined;
        }
        if (s.p === 'gc') return v <= 9 ? { p: 'nb', i: 0, target: s.target, gc: v } : undefined;
        if (s.p === 'nb') {
          if (v > 9) return undefined;
          if (s.i === s.target) {
            return { p: 'done', left: k - 1 - s.i, ve: v === s.gc ? 2 : 3 };
          }
          return { p: 'nb', i: s.i + 1, target: s.target, gc: s.gc };
        }
        if (s.p === 'done') {
          if (s.left > 0) return v <= 9 ? { p: 'done', left: s.left - 1, ve: s.ve } : undefined;
          return v === s.ve ? { p: 'ok' } : undefined;
        }
        return undefined;
      },
      accept: (s) => s.p === 'ok',
    }, shape));
  }
  return entrySpecCache.get(key);
};
const entryNfas = coords.map(({ id, row, col }) => {
  const nbrs = [];
  for (let d = 0; d < 4; d++) {
    const nr = row + DIRS[d].dr;
    const nc = col + DIRS[d].dc;
    if (nr >= 1 && nr <= N && nc >= 1 && nc <= N) {
      nbrs.push({ dir: d, cell: makeCellId(nr, nc) });
    }
  }
  return new NFA(
    getEntrySpec(nbrs.map((x) => x.dir)), 'entryStatus',
    VL.at(id), id, ...nbrs.map((x) => x.cell), VE.at(id),
  );
});

// Per-root single-visit and visit-count NFA over [VD(r0), VN(r0), VE(r0), ...]:
// When VD(r0) = 1, verifies that omino r0 has exactly VN(r0) (>= 1) visited
// cells (rem counts down to 0) and at most 1 entry cell (ent in {0, 1}).
// On a single connected loop, visited >= 1 with entries <= 1 holds iff the
// loop visits omino r0 in exactly one contiguous run (entries = 0 covers the
// whole-loop-inside-one-omino case; entries = 1 covers every multi-omino loop).
const visitNfas = coords.map(({ id: r0, row: R0, col: C0 }, idx) => {
  const later = coords.slice(idx + 1).filter(
    ({ row, col }) => Math.abs(row - R0) + Math.abs(col - C0) <= 8,
  );
  const spec = NFA.encodeSpec({
    startState: { p: 'vd' },
    transition: (s, v) => {
      if (s.p === 'vd') return v <= 9 ? (v === 1 ? { p: 'vn' } : { p: 'skip' }) : undefined;
      if (s.p === 'skip') return { p: 'skip' };
      if (s.p === 'vn') return v <= 9 ? { p: 'e0', rem: v } : undefined;
      if (s.p === 'e0') {
        if (v === 1) return { p: 'r', rem: s.rem, ent: 0 };
        if (v === 2) return { p: 'r', rem: s.rem - 1, ent: 0 };
        if (v === 3) return { p: 'r', rem: s.rem - 1, ent: 1 };
        return undefined;
      }
      if (s.p === 'r') {
        return v <= N ? { p: 'c', rem: s.rem, ent: s.ent, mr: v === R0 ? 1 : 0 } : undefined;
      }
      if (s.p === 'c') {
        return v <= N
          ? { p: 'e', rem: s.rem, ent: s.ent, m: (s.mr === 1 && v === C0) ? 1 : 0 }
          : undefined;
      }
      if (s.p === 'e') {
        if (v > 3) return undefined;
        if (s.m === 0 || v === 1) return { p: 'r', rem: s.rem, ent: s.ent };
        if (v === 2) return s.rem > 0 ? { p: 'r', rem: s.rem - 1, ent: s.ent } : undefined;
        return (s.rem > 0 && s.ent === 0)
          ? { p: 'r', rem: s.rem - 1, ent: 1 }
          : undefined;
      }
      return undefined;
    },
    accept: (s) => s.p === 'skip' || (s.p === 'r' && s.rem === 0),
  }, shape);
  return new NFA(
    spec, 'ominoVisit',
    VD.at(r0), VN.at(r0), VE.at(r0),
    ...later.flatMap(({ id }) => [VR.at(id), VC.at(id), VE.at(id)]),
  );
});

// Broadcast VN across same-digit orthogonal edges: G(u) === G(v) => VN(u) === VN(v).
const vnBroadcastSpec = NFA.encodeSpec({
  startState: { p: 'gu' },
  transition: (s, v) => {
    if (s.p === 'gu') return v <= 9 ? { p: 'gv', gu: v } : undefined;
    if (s.p === 'gv') return v <= 9 ? { p: 'nu', same: v === s.gu ? 1 : 0 } : undefined;
    if (s.p === 'nu') return v <= 9 ? { p: 'nv', nu: s.same === 1 ? v : 0 } : undefined;
    if (s.p === 'nv') {
      return v <= 9 ? ((s.nu === 0 || v === s.nu) ? { p: 'ok' } : undefined) : undefined;
    }
    return undefined;
  },
  accept: (s) => s.p === 'ok',
}, shape);
const vnBroadcastNfas = orthoEdges.map(({ u, v }) => new NFA(
  vnBroadcastSpec, 'vnBroadcast', u, v, VN.at(u), VN.at(v),
));

// Visited cell count within an omino is at most the omino's size (VN <= G).
const vnBoundKey = Pair.fnToKey((vn, g) => vn <= 9 && g <= 9 && vn <= g, shape);
const vnBounds = cells.map((u) => new Pair(vnBoundKey, 'vnLeSize', VN.at(u), u));

// No omino border between two orthogonally adjacent unvisited cells:
// VL(u) === OFF && VL(v) === OFF => G(u) === G(v).
const unvisitedSpec = NFA.encodeSpec({
  startState: { p: 'lu' },
  transition: (s, v) => {
    if (s.p === 'lu') return v <= 13 ? { p: 'lv', off: v === LOOP_OFF ? 1 : 0 } : undefined;
    if (s.p === 'lv') {
      return v <= 13 ? { p: 'gu', both: (s.off === 1 && v === LOOP_OFF) ? 1 : 0 } : undefined;
    }
    if (s.p === 'gu') return v <= 9 ? { p: 'gv', gu: s.both === 1 ? v : 0 } : undefined;
    if (s.p === 'gv') {
      return v <= 9 ? ((s.gu === 0 || v === s.gu) ? { p: 'ok' } : undefined) : undefined;
    }
    return undefined;
  },
  accept: (s) => s.p === 'ok',
}, shape);
const unvisitedNfas = orthoEdges.map(({ u, v }) => new NFA(
  unvisitedSpec, 'unvisitedNoBorder', VL.at(u), VL.at(v), u, v,
));

// Arrow clues: border between source and target (different digits) and target
// cell's digit equals VN(source).
const arrowConstraints = ARROW_SPECS.flatMap(([r, c, dr, dc]) => {
  const src = makeCellId(r, c);
  const tgt = makeCellId(r + dr, c + dc);
  return [
    new AllDifferent(src, tgt),
    new SameValues(2, VN.at(src), tgt),
  ];
});

return [
  shape,
  VR.toVar('rootRow'),
  VC.toVar('rootCol'),
  VD.toVar('depth'),
  VL.toVar('loopDir'),
  VA.toVar('loopMod11'),
  VB.toVar('loopMod13'),
  VE.toVar('loopEntry'),
  VN.toVar('ominoVisits'),
  ...domains,
  ...rootNfas,
  ...descentConstraints,
  ...fillominoEdgeNfas,
  ...sizeNfas,
  seamNfa,
  ...loopEdgeNfas,
  ...entryNfas,
  ...visitNfas,
  ...vnBroadcastNfas,
  ...vnBounds,
  ...unvisitedNfas,
  ...arrowConstraints,
];
