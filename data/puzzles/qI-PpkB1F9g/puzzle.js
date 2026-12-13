// Title: Magic Clones?
// Author: Botaku
// Video: https://www.youtube.com/watch?v=qI-PpkB1F9g
// Source: https://app.crackingthecryptic.com/webapp/P4fBQGPP64

// Rules encoded here:
//   1. Normal sudoku rules apply.
//   2. Little killer clues outside the grid give the sum of the cells along the
//      indicated diagonal; digits may repeat along these diagonals.
//   3. Two sets of clones (translation-only, same shape and corresponding digits):
//      - 8 little clones, all identical, each an orthogonally connected 3-cell shape.
//      - 3 big clones, all identical, each an orthogonally connected 5-cell shape.
//      No two clones overlap.
//   4. Digits on little clones cannot be the same if separated by a knight's move.
//   5. The big clones do not touch one another orthogonally.
//   6. Each big clone touches a different number of little clones orthogonally.
//   7. The grey cell (R8C2) belongs to one of the clones.
// Nothing is omitted.

const shape = new Shape('9x9');
const geometry = cellGeometry(shape);
const graph = cellGraph(shape);
const cells = graph.cells();

// Givens (from the 9x9 grid).
const GIVENS = [
  ['R1C1', 6], ['R1C9', 8],
  ['R5C1', 7], ['R5C5', 5],
  ['R9C1', 2], ['R9C5', 9], ['R9C9', 4],
];

// Outside diagonal sums (from the two off-grid arrows and text overlays).
const LITTLE_KILLERS = [
  [13, ['R1C5', 'R2C6', 'R3C7', 'R4C8', 'R5C9']],
  [16, ['R7C9', 'R8C8', 'R9C7']],
];

// Grey underlay cell.
const GREY_CELL = 'R8C2';

// Role overlay VR (1..9):
//   1 = not on any clone (NONE)
//   2..4 = positions 1..3 of a little clone (L1..L3)
//   5..9 = positions 1..5 of a big clone (B1..B5)
// A single role per cell ensures no two clones overlap.
const NONE = 1;
const LITTLE_ROLES = [2, 3, 4];
const BIG_ROLES = [5, 6, 7, 8, 9];
const ALL_ROLES = [NONE, ...LITTLE_ROLES, ...BIG_ROLES];

const role = graph.makeOverlay('VR');
// Little-clone identity overlay VL: 1..8 = little clones in reading order of
// their L1 anchor, 9 = not on a little clone.
const VL_NONE = 9;
const littleId = graph.makeOverlay('VL');
// Big-clone identity overlay VB: 1..3 = big clones in reading order of their
// B1 anchor, 4 = not on a big clone.
const VB_NONE = 4;
const bigId = graph.makeOverlay('VB');

// Scalar Var groups:
//   VD1..VD3  : digits of the 3 little-clone positions (L1..L3)
//   VE1..VE5  : digits of the 5 big-clone positions (B1..B5)
//   VS1..VS2  : little-clone canonical spanning-tree step choices
//   VP1..VP4  : big-clone canonical spanning-tree step choices
//   VT1..VT24 : orthogonal touch flags between big clone b (1..3) and little clone l (1..8)
//               (1 = do not touch, 2 = touch)
//   VC1..VC3  : 1 + count of distinct little clones touched orthogonally by big clone b (1..9)
const littleDigitVar = new Var('D', 'little clone digits', 3);
const bigDigitVar = new Var('E', 'big clone digits', 5);
const littleShapeVar = new Var('S', 'little clone shape selector', 2);
const bigShapeVar = new Var('P', 'big clone shape selector', 4);
const touchLocator = cellGraph('3x8').makeOverlay('VT');
const touchVar = touchLocator.toVar('big-little orthogonal touch flags');
const touchCountVar = new Var('C', 'big clone touch counts (+1)', 3);

const LITTLE_DIGITS = littleDigitVar.cells();
const BIG_DIGITS = bigDigitVar.cells();
const touchCell = (b, l) => touchVar.cell(b, l);

// Orthogonal step directions (1-indexed: 1=U, 2=D, 3=L, 4=R).
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// Enumerate all fixed connected n-ominoes normalized so cell 0 is reading-order
// first, and extract each shape's unique canonical spanning tree:
//   node 1 = reading-order-first cell;
//   for i = 2..n: node i = reading-order-first remaining cell adjacent to {1..i-1},
//   attached to the smallest j < i adjacent to it.
// Because every shape has a unique canonical tree and node 1 is always its
// reading-order-first cell, role assignments have no internal labelling symmetry.
const canonicalPolyominoTrees = (n) => {
  const keyOf = (pts) => pts.map(([r, c]) => `${r},${c}`).join('|');
  const norm = (pts) => {
    const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const [r0, c0] = sorted[0];
    return sorted.map(([r, c]) => [r - r0, c - c0]);
  };
  let shapes = new Map([['0,0', [[0, 0]]]]);
  for (let k = 1; k < n; k++) {
    const next = new Map();
    for (const pts of shapes.values()) {
      const occ = new Set(pts.map(([r, c]) => `${r},${c}`));
      for (const [r, c] of pts) {
        for (const [dR, dC] of DIRS) {
          const nr = r + dR;
          const nc = c + dC;
          if (!occ.has(`${nr},${nc}`)) {
            const grown = norm([...pts, [nr, nc]]);
            next.set(keyOf(grown), grown);
          }
        }
      }
    }
    shapes = next;
  }
  const trees = [];
  for (const pts of shapes.values()) {
    const ordered = [pts[0]];
    const remaining = new Set(pts.slice(1).map(([r, c]) => `${r},${c}`));
    const edges = [];
    for (let i = 2; i <= n; i++) {
      let chosen = null;
      let parent = -1;
      let dirIdx = -1;
      for (const [r, c] of pts) {
        if (!remaining.has(`${r},${c}`)) continue;
        for (let j = 0; j < ordered.length; j++) {
          const [pr, pc] = ordered[j];
          const d = DIRS.findIndex(([dR, dC]) => pr + dR === r && pc + dC === c);
          if (d !== -1) {
            chosen = [r, c];
            parent = j + 1;
            dirIdx = d;
            break;
          }
        }
        if (chosen) break;
      }
      remaining.delete(`${chosen[0]},${chosen[1]}`);
      ordered.push(chosen);
      edges.push([parent, dirIdx]);
    }
    trees.push(edges);
  }
  // Collect distinct (parent, dirIdx) options per step, sorted deterministically.
  const stepOptions = Array.from({ length: n - 1 }, (_, stepIdx) => {
    const seen = new Map();
    for (const edges of trees) {
      const [p, d] = edges[stepIdx];
      seen.set(`${p},${d}`, [p, d]);
    }
    return [...seen.keys()].sort().map(k => seen.get(k));
  });
  const encodedTrees = trees.map(edges =>
    edges.map(([p, d], stepIdx) =>
      stepOptions[stepIdx].findIndex(([op, od]) => op === p && od === d) + 1));
  return { stepOptions, encodedTrees };
};

const littleCatalog = canonicalPolyominoTrees(3);
const bigCatalog = canonicalPolyominoTrees(5);

// Role biconditional along a fixed translation offset: VR(u) == from <=> VR(v) == to.
// Sharing one offset across the entire grid enforces translation-only congruence.
const roleStepKey = (from, to) =>
  Pair.fnToKey((a, b) => (a === from) === (b === to), shape);

// Build a single Replicate plus boundary exclusions for a role step (from -> to)
// along offset (dR, dC).
const roleStepConstraints = (from, to, dR, dC, name) => {
  const validStarts = cells.filter(c => graph.step(c, dR, dC) !== null);
  const origin = role.at(validStarts[0]);
  const originPartner = role.at(graph.step(validStarts[0], dR, dC));
  const noFrom = ALL_ROLES.filter(v => v !== from);
  const noTo = ALL_ROLES.filter(v => v !== to);
  const missingNext = cells.filter(c => graph.step(c, dR, dC) === null);
  const missingPrev = cells.filter(c => graph.step(c, -dR, -dC) === null);
  return [
    new Replicate(
      [new Pair(roleStepKey(from, to), name, origin, originPartner)],
      Replicate.encodeTargetCells(role.at(validStarts), origin, role),
      origin),
    ...missingNext.map(c => new Given(role.at(c), ...noFrom)),
    ...missingPrev.map(c => new Given(role.at(c), ...noTo)),
  ];
};

// 3-cell NFA over [VR(u), VL(u), VL(v)]: when VR(u) == fromRole, require VL(u) == VL(v).
// Used inside the 6 little-clone step branches so every little clone's 3 cells share one VL id
// even when two little clones touch orthogonally.
const littleIdPropagateSpec = (fromRole) => NFA.encodeSpec({
  startState: { phase: 'role' },
  transition: (state, value) => {
    if (state.phase === 'role') {
      return value === fromRole ? { phase: 'eq1' } : { phase: 'any1' };
    }
    if (state.phase === 'any1') return { phase: 'any2' };
    if (state.phase === 'any2') return { phase: 'done' };
    if (state.phase === 'eq1') return value < VL_NONE ? { phase: 'eq2', id: value } : undefined;
    if (state.phase === 'eq2') return value === state.id ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

// Little-clone shape step Or constraints (2 branches for L2, 4 branches for L3),
// coupled to VS1..VS2 and propagating VL ids along each clone's tree edges.
const littleShapeConstraints = [
  ...littleCatalog.stepOptions.map((opts, stepIdx) => {
    const toRole = LITTLE_ROLES[stepIdx + 1];
    const selector = littleShapeVar.cell(stepIdx + 1);
    return new Or(opts.map(([parent, dirIdx], optIdx) => {
      const fromRole = LITTLE_ROLES[parent - 1];
      const [dR, dC] = DIRS[dirIdx];
      const idSpec = littleIdPropagateSpec(fromRole);
      const idLinks = cells.flatMap(c => {
        const next = graph.step(c, dR, dC);
        return next
          ? [new NFA(idSpec, `LittleIdStep${stepIdx + 2}`,
            [role.at(c), littleId.at(c), littleId.at(next)])]
          : [];
      });
      return new And([
        new Given(selector, optIdx + 1),
        ...roleStepConstraints(fromRole, toRole, dR, dC, `LittleStep${stepIdx + 2}`),
        ...idLinks,
      ]);
    }));
  }),
  // Restrict (VS1, VS2) to the 6 canonical fixed tromino trees.
  new Pair(
    Pair.fnToKey((a, b) => littleCatalog.encodedTrees.some(([t1, t2]) => t1 === a && t2 === b), shape),
    'LittleShapeValid', littleShapeVar.cell(1), littleShapeVar.cell(2)),
];

// Big-clone shape step Or constraints (2 + 4 + 6 + 9 = 21 branches), coupled to VP1..VP4.
// Because big clones cannot touch orthogonally, uniform VB ids within each connected big clone
// follow directly from the global VB no-touch edge constraint and do not need per-branch links.
const bigTreeSet = new Set(bigCatalog.encodedTrees.map(t => t.join(',')));
const bigShapeNfaSpec = NFA.encodeSpec({
  startState: { prefix: '' },
  transition: ({ prefix }, value) => {
    const next = prefix ? `${prefix},${value}` : `${value}`;
    // Accept only prefixes of the 63 canonical pentomino tree codes.
    const depth = next.split(',').length;
    if (depth > 4) return undefined;
    for (const code of bigTreeSet) {
      if (code === next || code.startsWith(`${next},`)) return { prefix: next };
    }
    return undefined;
  },
  accept: ({ prefix }) => bigTreeSet.has(prefix),
}, shape);

const bigShapeConstraints = [
  ...bigCatalog.stepOptions.map((opts, stepIdx) => {
    const toRole = BIG_ROLES[stepIdx + 1];
    const selector = bigShapeVar.cell(stepIdx + 1);
    return new Or(opts.map(([parent, dirIdx], optIdx) => {
      const fromRole = BIG_ROLES[parent - 1];
      const [dR, dC] = DIRS[dirIdx];
      return new And([
        new Given(selector, optIdx + 1),
        ...roleStepConstraints(fromRole, toRole, dR, dC, `BigStep${stepIdx + 2}`),
      ]);
    }));
  }),
  new NFA(bigShapeNfaSpec, 'BigShapeValid', bigShapeVar.cells()),
];

// Canonical reading-order NFA for an identity overlay with labels 1..maxId and noneVal:
// label k may first appear only after label k-1, and all labels 1..maxId must occur.
// Because each clone's anchor (L1 / B1) is its first cell in reading order, this pins
// the clone ids uniquely with no permutation symmetry.
const canonicalOrderSpec = (maxId, noneVal) => NFA.encodeSpec({
  startState: 0,
  transition: (maxSeen, value) => {
    if (value === noneVal) return maxSeen;
    if (value <= maxSeen) return maxSeen;
    if (value === maxSeen + 1 && value <= maxId) return value;
    return undefined;
  },
  accept: (maxSeen) => maxSeen === maxId,
}, shape);

// Coupling between VR roles and VL/VB identity overlays.
const littleRoleKey = Pair.fnToKey((r, id) => (r >= 2 && r <= 4) === (id < VL_NONE), shape);
const bigRoleKey = Pair.fnToKey((r, id) => (r >= 5 && r <= 9) === (id < VB_NONE), shape);

// Big clones do not touch orthogonally: across every orthogonal edge, VB values
// cannot be two distinct big-clone ids. Since each 5-cell big clone is orthogonally
// connected and ContainExact forces 5 cells per id (1..3), this also ensures all 5
// cells of each big clone carry the same VB id.
const bigNoTouchKey = Pair.fnToKey(
  (a, b) => a === VB_NONE || b === VB_NONE || a === b, shape);

const bigNoTouchConstraints = [[0, 1], [1, 0]].map(([dR, dC]) => {
  const starts = cells.filter(c => graph.step(c, dR, dC) !== null);
  const origin = bigId.at(starts[0]);
  const partner = bigId.at(graph.step(starts[0], dR, dC));
  return new Replicate(
    [new Pair(bigNoTouchKey, 'BigNoTouch', origin, partner)],
    Replicate.encodeTargetCells(bigId.at(starts), origin, bigId),
    origin);
});

// Knight's-move distinctness on little clones. Because 8 identical 3-cell little clones
// force their 3 digits to be distinct (8 * 2 > 9), two little-clone cells hold the same
// digit iff they share the same little-clone role (2, 3, or 4).
const littleKnightKey = Pair.fnToKey(
  (a, b) => !(a === b && a >= 2 && a <= 4), shape);
const KNIGHT_STEPS = [[1, 2], [2, 1], [1, -2], [2, -1]];
const littleKnightConstraints = KNIGHT_STEPS.map(([dR, dC]) => {
  const starts = cells.filter(c => graph.step(c, dR, dC) !== null);
  const origin = role.at(starts[0]);
  const partner = role.at(graph.step(starts[0], dR, dC));
  return new Replicate(
    [new Pair(littleKnightKey, 'LittleCloneKnight', origin, partner)],
    Replicate.encodeTargetCells(role.at(starts), origin, role),
    origin);
});

// Orthogonal adjacency detector between big clone b (1..3) and little clone l (1..8).
// Multi-segment NFA over [VT(b, l)], then 9 row segments and 9 column segments of
// interleaved [VB(c), VL(c)]. State tracks:
//   target : 0 if VT(b, l) == 1 (no touch), 1 if VT(b, l) == 2 (touch)
//   hit    : 1 once any adjacent pair in a row/col has VB=b and VL=l (either order)
//   prevB / prevL : whether the preceding cell in the current row/col has VB=b / VL=l
//   curB   : VB=b flag for the current cell between reading VB(c) and VL(c)
// SEGMENT_BREAK clears prevB and prevL between rows/columns so edges never wrap.
const touchDetectSpec = (b, l) => NFA.encodeSpec({
  startState: { phase: 'target' },
  transition: (state, value) => {
    if (value === SEGMENT_BREAK) {
      if (state.phase === 'afterTarget' || state.phase === 'B') {
        return { phase: 'B', target: state.target, hit: state.hit, prevB: 0, prevL: 0 };
      }
      return undefined;
    }
    if (state.phase === 'target') {
      if (value !== 1 && value !== 2) return undefined;
      return { phase: 'afterTarget', target: value === 2 ? 1 : 0, hit: 0 };
    }
    if (state.phase === 'B') {
      const curB = value === b ? 1 : 0;
      const nextHit = state.hit || (state.prevL && curB) ? 1 : 0;
      if (state.target === 0 && nextHit) return undefined;
      return { phase: 'L', target: state.target, hit: nextHit, prevB: state.prevB, curB };
    }
    if (state.phase === 'L') {
      const curL = value === l ? 1 : 0;
      const nextHit = state.hit || (state.prevB && curL) ? 1 : 0;
      if (state.target === 0 && nextHit) return undefined;
      return { phase: 'B', target: state.target, hit: nextHit, prevB: state.curB, prevL: curL };
    }
    return undefined;
  },
  accept: ({ phase, target, hit }) => phase === 'B' && hit === target,
}, shape, { multiSegment: true });

const rowSegments = graph.rows().map(row => row.flatMap(c => [bigId.at(c), littleId.at(c)]));
const colSegments = graph.columns().map(col => col.flatMap(c => [bigId.at(c), littleId.at(c)]));

const touchFlagConstraints = [1, 2, 3].flatMap(b =>
  [1, 2, 3, 4, 5, 6, 7, 8].map(l => new NFA(
    touchDetectSpec(b, l), `TouchB${b}L${l}`,
    [touchCell(b, l)], ...rowSegments, ...colSegments)));

// Each big clone's touch count VC_b = 1 + sum_l (VT(b, l) - 1) in 1..9, so
// sum_l VT(b, l) - VC_b = 7. AllDifferent(VC1, VC2, VC3) requires distinct counts.
const touchCountConstraints = [
  ...[1, 2, 3].map(b => new Sum(
    7,
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(l => touchCell(b, l)),
    [touchCountVar.cell(b), -1])),
  new AllDifferent(...touchCountVar.cells()),
];

// Link each cell's grid digit to the shared clone digit Var when VR places it on a clone.
const digitLinkConstraints = cells.map(cell => new Or([
  new Given(role.at(cell), NONE),
  ...LITTLE_ROLES.map((r, i) => new And([
    new Given(role.at(cell), r),
    new SameValues(2, cell, LITTLE_DIGITS[i]),
  ])),
  ...BIG_ROLES.map((r, i) => new And([
    new Given(role.at(cell), r),
    new SameValues(2, cell, BIG_DIGITS[i]),
  ])),
]));

return [
  shape,
  role.toVar('clone role'),
  littleId.toVar('little clone id'),
  bigId.toVar('big clone id'),
  littleDigitVar,
  bigDigitVar,
  littleShapeVar,
  bigShapeVar,
  touchVar,
  touchCountVar,

  // Givens and Little Killers.
  ...GIVENS.map(([cell, val]) => new Given(cell, val)),
  ...LITTLE_KILLERS.map(([sum, diagCells]) => LittleKiller.fromCells(sum, diagCells, geometry)),

  // Grey cell belongs to one of the clones.
  new Given(role.at(GREY_CELL), ...LITTLE_ROLES, ...BIG_ROLES),

  // Domains for VB (1..4) and VT (1..2).
  bigId.makeReplicate(new Given(bigId.at(cells[0]), 1, 2, 3, VB_NONE)),
  touchLocator.makeReplicate(new Given(touchCell(1, 1), 1, 2)),

  // Exact role counts: 8 little clones (3 cells each) and 3 big clones (5 cells each).
  new ContainExact(
    [
      ...LITTLE_ROLES.flatMap(r => Array(8).fill(r)),
      ...BIG_ROLES.flatMap(r => Array(3).fill(r)),
    ].join('_'),
    ...role.cells()),

  // Exact identity counts and reading-order canonicalization.
  new ContainExact(
    [1, 2, 3, 4, 5, 6, 7, 8].flatMap(l => Array(3).fill(l)).join('_'),
    ...littleId.cells()),
  new ContainExact(
    [1, 2, 3].flatMap(b => Array(5).fill(b)).join('_'),
    ...bigId.cells()),
  new NFA(canonicalOrderSpec(8, VL_NONE), 'LittleIdOrder', littleId.cells()),
  new NFA(canonicalOrderSpec(3, VB_NONE), 'BigIdOrder', bigId.cells()),

  // Couple role overlay VR to identity overlays VL and VB.
  ...cells.map(c => new Pair(littleRoleKey, 'LittleRoleId', role.at(c), littleId.at(c))),
  ...cells.map(c => new Pair(bigRoleKey, 'BigRoleId', role.at(c), bigId.at(c))),

  // Translation-only shapes for little clones (6 fixed trominoes) and big clones (63 fixed pentominoes).
  ...littleShapeConstraints,
  ...bigShapeConstraints,

  // Clone digits (little-clone digits are necessarily distinct: 8 * 2 > 9;
  // big-clone digits may repeat).
  ...digitLinkConstraints,
  new AllDifferent(...LITTLE_DIGITS),

  // Knight's-move distinctness on little clones.
  ...littleKnightConstraints,

  // Big clones do not touch orthogonally, and touch distinct counts of little clones.
  ...bigNoTouchConstraints,
  ...touchFlagConstraints,
  ...touchCountConstraints,
];
