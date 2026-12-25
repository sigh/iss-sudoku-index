// Title: Peel Apart
// Author: DJ
// Video: https://www.youtube.com/watch?v=i6fbIOgjClA
// Source: https://sudokupad.app/6c14k3o7r2

// Rules encoded (no omissions):
// - Chaos Construction: 9 orthogonally connected 9-cell regions, digits 1-9
//   once per row, column, and region (no default 3x3 boxes).
// - Chocolate Banana: shade some cells (VS: 1=banana/unshaded, 2=chocolate/shaded)
//   so chocolate bars are square/rectangular and bananas are not.
// - Containment: every chocolate bar or banana lies wholly inside one region.
// - Circles (central 3x3): extra 1-9 region; each digit equals the cell count
//   of its chocolate bar or banana.
// - Non-Consecutive Bananas: orthogonally adjacent banana digits differ by != 1.
// - Arrows: arm digits sum to the attached circle digit.
// - White Kropki Dots: adjacent digits are consecutive (not exhaustive).
//
// Auxiliary Var layers (every layer is a deterministic function of CC and VS):
// - VS: 1=unshaded (banana), 2=shaded (chocolate).
// - VR, VC: row/col (1..9) of the component's first cell in reading order.
// - VD: BFS distance + 1 (1..9) from that root within the component.
//   Every component lies inside a 9-cell region, so size <= 9 and depth <= 8.
// - VP: canonical parent direction in order [U, D, L, R] (1=root, 2=U, 3=D,
//   4=L, 5=R) to the first adjacent same-shade cell at depth - 1.
// - VT: subtree size (1..9) accumulated bottom-up along VP edges.
// - VZ: total component size (1..9) broadcast from root (VT) down VP edges.
// - VL: 1=no L-corner in subtree, 2=at least one L-corner in subtree (an
//   unshaded cell sitting at the bend of an L-tromino inside a 2x2 block
//   whose fourth cell is shaded).

const shape = new Shape('9x9');
const graph = cellGraph('9x9');
const cells = graph.cells();

const cc = graph.makeOverlay('CC');
const vs = graph.makeOverlay('VS');
const vr = graph.makeOverlay('VR');
const vc = graph.makeOverlay('VC');
const vd = graph.makeOverlay('VD');
const vp = graph.makeOverlay('VP');
const vt = graph.makeOverlay('VT');
const vz = graph.makeOverlay('VZ');
const vl = graph.makeOverlay('VL');

const DIRS = [
  { code: 2, opp: 3, dr: -1, dc: 0 },
  { code: 3, opp: 2, dr: 1, dc: 0 },
  { code: 4, opp: 5, dr: 0, dc: -1 },
  { code: 5, opp: 4, dr: 0, dc: 1 },
];
const ALL_VP_CODES = [1, 2, 3, 4, 5];
const NON_ROOT_DEPTHS = [2, 3, 4, 5, 6, 7, 8, 9];
const QUAD_OFFSETS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

// Central 3x3 white-filled, grey-bordered circle overlays (centers [3.5..5.5, 3.5..5.5]).
const CIRCLE_CELLS = graph.block('R4C4', 3, 3);

// 5 grey arrows rooted at central circles.
const ARROWS = [
  ['R4C6', 'R3C7', 'R3C8', 'R3C9'],
  ['R4C4', 'R3C4', 'R2C5'],
  ['R6C6', 'R7C6', 'R7C7'],
  ['R6C4', 'R7C3'],
  ['R5C4', 'R4C3'],
];

// 3 white Kropki dots on edges.
const WHITE_DOTS = [
  ['R2C1', 'R3C1'],
  ['R4C1', 'R4C2'],
  ['R9C1', 'R9C2'],
];

const inDirsOf = (cell) => DIRS
  .map(d => ({ ...d, cell: graph.step(cell, d.dr, d.dc) }))
  .filter(d => d.cell !== null);

const edges = cells.flatMap(u =>
  [[0, 1], [1, 0]]
    .map(([dr, dc]) => graph.step(u, dr, dc))
    .filter(v => v !== null)
    .map(v => [u, v])
);

const blocks2x2TopLefts = [];
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 8; c++) {
    blocks2x2TopLefts.push(makeCellId(r, c));
  }
}

const quadsOf = (cell) => QUAD_OFFSETS
  .map(([dr, dc]) => [
    graph.step(cell, dr, 0),
    graph.step(cell, 0, dc),
    graph.step(cell, dr, dc),
  ])
  .filter(q => q.every(c => c !== null));

// Chocolate rectangle check: a 2x2 block cannot have 3 shaded (2) and 1 unshaded (1).
const notThreeShadedSpec = NFA.encodeSpec({
  startState: 0,
  transition: (count, val) => {
    if (val !== 1 && val !== 2) return undefined;
    return Math.min(count + (val === 2 ? 1 : 0), 4);
  },
  accept: count => count !== 3,
}, shape);

// Canonical parent spec per in-grid neighbour signature (up to 9 shapes).
// Sequence: [VP(u), VS(u), VD(u), ...inDirs.flatMap(d => [VS(d.cell), VD(d.cell)])].
// When VP=1, VD(u) must be 1. When VP=d.code, VD(u)>=2, d is same-shade at VD-1,
// and every earlier neighbour in [U, D, L, R] fails that test.
const parentSpecCache = new Map();
const getParentSpec = (inDirs) => {
  const key = inDirs.map(d => d.code).join(',');
  if (!parentSpecCache.has(key)) {
    const codeToIdx = new Map(inDirs.map((d, i) => [d.code, i]));
    parentSpecCache.set(key, NFA.encodeSpec({
      startState: { p: 'vp' },
      transition: (st, val) => {
        if (st.p === 'vp') {
          if (val === 1) return { p: 'root_s' };
          const target = codeToIdx.get(val);
          return target === undefined ? undefined : { p: 's0', target };
        }
        if (st.p === 'root_s') return (val === 1 || val === 2) ? { p: 'root_d' } : undefined;
        if (st.p === 'root_d') return val === 1 ? { p: 'done' } : undefined;
        if (st.p === 's0') return (val === 1 || val === 2) ? { p: 'd0', target: st.target, s0: val } : undefined;
        if (st.p === 'd0') {
          return (val >= 2 && val <= 9)
            ? { p: 'ns', target: st.target, s0: st.s0, d0: val, idx: 0 }
            : undefined;
        }
        if (st.p === 'ns') {
          return (val === 1 || val === 2)
            ? { p: 'nd', target: st.target, s0: st.s0, d0: st.d0, idx: st.idx, matchS: val === st.s0 }
            : undefined;
        }
        if (st.p === 'nd') {
          const eligible = st.matchS && val === st.d0 - 1;
          if (st.idx < st.target) {
            return eligible
              ? undefined
              : { p: 'ns', target: st.target, s0: st.s0, d0: st.d0, idx: st.idx + 1 };
          }
          return eligible ? { p: 'done' } : undefined;
        }
        // Ignore neighbours after the chosen parent.
        return st;
      },
      accept: st => st.p === 'done',
    }, shape));
  }
  return parentSpecCache.get(key);
};

// Subtree size spec per in-grid neighbour signature.
// Sequence: [VT(u), ...inDirs.flatMap(d => [VP(d.cell), VT(d.cell)])].
// A neighbour d is a child of u iff VP(d.cell) === d.opp; VT(u) = 1 + sum(children).
const subtreeSpecCache = new Map();
const getSubtreeSpec = (inDirs) => {
  const key = inDirs.map(d => d.code).join(',');
  if (!subtreeSpecCache.has(key)) {
    subtreeSpecCache.set(key, NFA.encodeSpec({
      startState: { p: 't' },
      transition: (st, val) => {
        if (st.p === 't') return { p: 'vp', target: val, sum: 1, idx: 0 };
        if (st.p === 'vp') {
          return { p: 'vt', target: st.target, sum: st.sum, idx: st.idx, isChild: val === inDirs[st.idx].opp };
        }
        if (st.p === 'vt') {
          const sum = st.isChild ? st.sum + val : st.sum;
          if (sum > st.target) return undefined;
          const idx = st.idx + 1;
          if (idx === inDirs.length) return sum === st.target ? { p: 'done' } : undefined;
          return { p: 'vp', target: st.target, sum, idx };
        }
        return undefined;
      },
      accept: st => st.p === 'done',
    }, shape));
  }
  return subtreeSpecCache.get(key);
};

const diffAtMost1Key = Pair.fnToKey((a, b) => Math.abs(a - b) <= 1, shape);
const nonConsecKey = Pair.fnToKey((a, b) => Math.abs(a - b) !== 1, shape);

// Variable domains.
const domains = [
  vs.makeReplicate(new Given(vs.at('R1C1'), 1, 2)),
  vl.makeReplicate(new Given(vl.at('R1C1'), 1, 2)),
  ...cells.map(u => new Given(vp.at(u), 1, ...inDirsOf(u).map(d => d.code))),
];

// A connected component of shaded cells is rectangular iff no 2x2 has 3 shaded cells.
const chocolateRectangles = [
  vs.makeReplicate(
    new NFA(notThreeShadedSpec, 'NotThreeShaded', ...vs.at(graph.block('R1C1', 2, 2))),
    vs.at(blocks2x2TopLefts)
  ),
];

// Same shading across an edge forces the same Chaos Construction region.
const regionContainment = edges.map(([u, v]) =>
  new Or([
    new SameValues(2, cc.at(u), cc.at(v)),
    new AllDifferent(vs.at(u), vs.at(v)),
  ])
);

// Reading-order root (VR, VC) and BFS depth + 1 (VD): root iff VD = 1.
const rootOrder = cells.map(u => {
  const { row, col } = parseCellId(u);
  if (row === 1 && col === 1) {
    return new And([new Given(vr.at(u), 1), new Given(vc.at(u), 1), new Given(vd.at(u), 1)]);
  }
  const earlier = [];
  if (row > 1) earlier.push(new Given(vr.at(u), ...range(1, row - 1)));
  if (col > 1) earlier.push(new And([new Given(vr.at(u), row), new Given(vc.at(u), ...range(1, col - 1))]));
  return new Or([
    new And([new Given(vr.at(u), row), new Given(vc.at(u), col), new Given(vd.at(u), 1)]),
    new And([earlier.length === 1 ? earlier[0] : new Or(earlier), new Given(vd.at(u), ...NON_ROOT_DEPTHS)]),
  ]);
});

// Adjacent same-shade cells share (VR, VC) and differ in VD by at most 1.
const componentEdges = edges.map(([u, v]) =>
  new Or([
    new AllDifferent(vs.at(u), vs.at(v)),
    new And([
      new SameValues(2, vr.at(u), vr.at(v)),
      new SameValues(2, vc.at(u), vc.at(v)),
      new Pair(diffAtMost1Key, 'DiffAtMost1', vd.at(u), vd.at(v)),
    ]),
  ])
);

// Canonical parent pointer, subtree size, and root-to-cell component size broadcast.
const treeAndSizes = cells.flatMap(u => {
  const inDirs = inDirsOf(u);
  return [
    new NFA(
      getParentSpec(inDirs),
      'ParentDir',
      vp.at(u),
      vs.at(u),
      vd.at(u),
      ...inDirs.flatMap(d => [vs.at(d.cell), vd.at(d.cell)])
    ),
    new NFA(
      getSubtreeSpec(inDirs),
      'SubtreeSize',
      vt.at(u),
      ...inDirs.flatMap(d => [vp.at(d.cell), vt.at(d.cell)])
    ),
    new Or([
      new And([new Given(vp.at(u), 1), new SameValues(2, vz.at(u), vt.at(u))]),
      ...inDirs.map(d => new And([new Given(vp.at(u), d.code), new SameValues(2, vz.at(u), vz.at(d.cell))])),
    ]),
  ];
});

// A finite connected unshaded component is non-rectangular iff it contains at least
// one L-corner: an unshaded cell u in an in-grid 2x2 block whose two orthogonal
// neighbours in the block are unshaded and whose diagonal neighbour is shaded.
const bananaNonRectangles = cells.flatMap(u => {
  const inDirs = inDirsOf(u);
  const quads = quadsOf(u);
  const isSelfL = new And([
    new Given(vs.at(u), 1),
    new Or(quads.map(([o1, o2, dg]) => new And([
      new Given(vs.at(o1), 1),
      new Given(vs.at(o2), 1),
      new Given(vs.at(dg), 2),
    ]))),
  ]);
  const notSelfL = new Or([
    new Given(vs.at(u), 2),
    new And(quads.map(([o1, o2, dg]) => new Or([
      new Given(vs.at(o1), 2),
      new Given(vs.at(o2), 2),
      new Given(vs.at(dg), 1),
    ]))),
  ]);
  const isChildL = new Or(inDirs.map(d => new And([
    new Given(vp.at(d.cell), d.opp),
    new Given(vl.at(d.cell), 2),
  ])));
  const notChildL = new And(inDirs.map(d => new Or([
    new Given(vp.at(d.cell), ...ALL_VP_CODES.filter(c => c !== d.opp)),
    new Given(vl.at(d.cell), 1),
  ])));
  return [
    new Or([
      new And([new Given(vl.at(u), 2), new Or([isSelfL, isChildL])]),
      new And([new Given(vl.at(u), 1), notSelfL, notChildL]),
    ]),
    // Every unshaded root (banana) must contain at least one L-corner.
    new Or([
      new Given(vs.at(u), 2),
      new Given(vd.at(u), ...NON_ROOT_DEPTHS),
      new Given(vl.at(u), 2),
    ]),
  ];
});

// Orthogonally adjacent cells both in bananas cannot hold consecutive digits.
const nonConsecutiveBananas = edges.map(([u, v]) =>
  new Or([
    new Given(vs.at(u), 2),
    new Given(vs.at(v), 2),
    new Pair(nonConsecKey, 'NonConsec', u, v),
  ])
);

const circles = [
  new AllDifferent(...CIRCLE_CELLS),
  ...CIRCLE_CELLS.map(c => new SameValues(2, c, vz.at(c))),
];

const arrows = ARROWS.map(a => new Arrow(...a));
const whiteDots = WHITE_DOTS.map(([a, b]) => new WhiteDot(a, b));

return [
  shape,
  new ChaosConstruction(),
  new NoBoxes(),
  vs.toVar('shade'),
  vr.toVar('rootRow'),
  vc.toVar('rootCol'),
  vd.toVar('depth'),
  vp.toVar('parent'),
  vt.toVar('subtreeSize'),
  vz.toVar('compSize'),
  vl.toVar('subtreeL'),
  ...domains,
  ...chocolateRectangles,
  ...regionContainment,
  ...rootOrder,
  ...componentEdges,
  ...treeAndSizes,
  ...bananaNonRectangles,
  ...nonConsecutiveBananas,
  ...circles,
  ...arrows,
  ...whiteDots,
];
