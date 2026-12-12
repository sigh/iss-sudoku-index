// Title: Foggy Banana Split
// Author: SamuPiano
// Video: https://www.youtube.com/watch?v=hCEi6T73KhM
// Source: https://sudokupad.app/23phi9d5m7

// Rules encoded (no omissions; fog is UI-only):
// - Normal 9x9 sudoku rules (digits 1-9 in every row, column, and 3x3 box).
// - Choco Banana: shade every cell chocolate (1) or banana (2) so every
//   orthogonally connected chocolate area is rectangular and no orthogonally
//   connected banana area is rectangular.
// - Circles (shading): each of the 14 circled cells equals the size of the
//   orthogonally connected same-shade area containing it.
// - Circles (count): each circled cell with a line attached also equals the
//   number of cells of its own shading along that attached line, including both
//   endpoints. Per the video solve, the three-circle green stroke from R4C2 to
//   R1C8 splits at R1C3 into two independent circle-to-circle stretches
//   (R4C2..R1C3 and R1C3..R1C8), and R1C3 applies its count rule to both.
// - Split Peas: digits strictly between the two bounding circles of each of the
//   six stretches sum to the two-digit number formed by those two circles in
//   either order (strictly between per the setter's Split Peas definition).
// - XV: cells separated by X sum to 10; cells separated by V sum to 5.

// Shape widened to 10 values solely so VZ can represent component size capped
// at 10 (1..9 exact, 10 meaning >= 10); main grid cells are restricted to 1..9.
const shape = new Shape('9x9', 10);
const graph = cellGraph(shape);
const gridCells = graph.cells();
const digits19 = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const CHOC = 1;
const BANANA = 2;

// Overlays defining the shading and its deterministic component decomposition:
// VS: shade (1=chocolate, 2=banana).
// VR, VC: canonical component root coordinates (first cell in reading order).
// VD, VL: BFS distance from root encoded base-9 as 9*(VD-1)+(VL-1) in 0..80.
// VK: banana concave-elbow flag (2 iff banana cell is the elbow of a 3-banana
//     1-chocolate 2x2 block, else 1).
// VZ: component size capped at 10 (1..9 exact, 10 meaning >= 10).
const shade = graph.makeOverlay('VS');
const rootRow = graph.makeOverlay('VR');
const rootCol = graph.makeOverlay('VC');
const depthHi = graph.makeOverlay('VD');
const depthLo = graph.makeOverlay('VL');
const elbow = graph.makeOverlay('VK');
const compSize = graph.makeOverlay('VZ');

// Drawn green-bordered circles (14 overlays).
const CIRCLES = [
  'R3C1', 'R1C2', 'R1C3', 'R4C2', 'R5C1', 'R3C4', 'R5C5',
  'R7C2', 'R7C3', 'R6C4', 'R1C8', 'R6C7', 'R7C5', 'R8C7',
];

// Six circle-to-circle stretches from the five drawn green lines (stroke #1
// from R4C2 to R1C8 splits at its intermediate circle R1C3 per video solve).
const STRETCHES = [
  ['R3C1', 'R2C1', 'R1C1', 'R1C2'],
  ['R4C2', 'R3C2', 'R3C3', 'R2C3', 'R1C3'],
  ['R1C3', 'R1C4', 'R1C5', 'R1C6', 'R1C7', 'R2C7', 'R2C8', 'R1C8'],
  ['R3C4', 'R3C5', 'R2C5', 'R2C6', 'R3C6', 'R4C6', 'R4C5', 'R5C5'],
  [
    'R6C4', 'R7C4', 'R8C4', 'R8C5', 'R9C5', 'R9C4',
    'R9C3', 'R9C2', 'R8C2', 'R8C3', 'R7C3',
  ],
  [
    'R6C7', 'R5C7', 'R4C7', 'R3C7', 'R3C8', 'R4C8', 'R5C8',
    'R6C8', 'R7C8', 'R7C9', 'R8C9', 'R8C8', 'R8C7',
  ],
];

// Drawn X and V border marks (5 X, 1 V; each drawn as layered white/colored text).
const X_PAIRS = [
  ['R5C1', 'R6C1'],
  ['R5C2', 'R6C2'],
  ['R3C3', 'R3C4'],
  ['R2C5', 'R2C6'],
  ['R8C8', 'R8C9'],
];
const V_PAIRS = [
  ['R4C3', 'R4C4'],
];

// Orthogonal grid edges [u, v] with u before v in reading order.
const edges = gridCells.flatMap(u => {
  const right = graph.step(u, 0, 1);
  const down = graph.step(u, 1, 0);
  return [
    ...(right ? [[u, right]] : []),
    ...(down ? [[u, down]] : []),
  ];
});

// Connected chocolate components are rectangles iff no 2x2 has 3 chocolate cells.
// State tracks chocolate count (0..4) across the 4 cells of a 2x2 block.
const chocRectSpec = NFA.encodeSpec({
  startState: { phase: 'scan', choc: 0 },
  transition: ({ choc }, v) => {
    if (v !== CHOC && v !== BANANA) return undefined;
    return { phase: 'scan', choc: Math.min(choc + (v === CHOC ? 1 : 0), 4) };
  },
  accept: ({ choc }) => choc !== 3,
}, shape);

const blockTopLefts = shade.at(
  gridCells.filter(c => graph.block(c, 2, 2) !== null),
);

// Root/depth validity for cell (r, c) over [VR, VC, VD, VL]:
// root <= (r, c) in reading order, and depth = 0 iff root == (r, c).
// Phases: rr -> rc -> dh -> dl -> done.
const makeRootDepthSpec = (r, c) => NFA.encodeSpec({
  startState: { phase: 'rr' },
  transition: (s, v) => {
    if (v < 1 || v > 9) return undefined;
    if (s.phase === 'rr') {
      if (v > r) return undefined;
      return { phase: 'rc', sameRow: v === r };
    }
    if (s.phase === 'rc') {
      if (s.sameRow && v > c) return undefined;
      return { phase: 'dh', isSelf: s.sameRow && v === c };
    }
    if (s.phase === 'dh') {
      if (s.isSelf) {
        return v === 1 ? { phase: 'dl', isSelf: true, dhOne: true } : undefined;
      }
      return { phase: 'dl', isSelf: false, dhOne: v === 1 };
    }
    if (s.phase === 'dl') {
      if (s.isSelf) return v === 1 ? { phase: 'done' } : undefined;
      return (s.dhOne && v === 1) ? undefined : { phase: 'done' };
    }
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Edge root agreement over [VS(u), VS(v), VR(u), VR(v), VC(u), VC(v)]:
// same shade iff same (rootRow, rootCol).
// Phases: s1 -> s2 -> r1 -> r2 -> c1 -> c2 -> done.
const edgeRootSpec = NFA.encodeSpec({
  startState: { phase: 's1' },
  transition: (s, v) => {
    if (s.phase === 's1') {
      return (v === CHOC || v === BANANA) ? { phase: 's2', s1: v } : undefined;
    }
    if (s.phase === 's2') {
      if (v !== CHOC && v !== BANANA) return undefined;
      return { phase: 'r1', same: v === s.s1 };
    }
    if (v < 1 || v > 9) return undefined;
    if (s.phase === 'r1') return { phase: 'r2', same: s.same, r1: v };
    if (s.phase === 'r2') {
      if (s.same) return v === s.r1 ? { phase: 'c1', mode: 'eq' } : undefined;
      return { phase: 'c1', mode: v === s.r1 ? 'ne' : 'any' };
    }
    if (s.phase === 'c1') {
      return { phase: 'c2', mode: s.mode, c1: s.mode === 'any' ? 0 : v };
    }
    if (s.phase === 'c2') {
      if (s.mode === 'any') return { phase: 'done' };
      if (s.mode === 'eq') return v === s.c1 ? { phase: 'done' } : undefined;
      return v !== s.c1 ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Edge BFS distance bound over [VS(u), VS(v), VD(u), VL(u), VD(v), VL(v)]:
// same shade implies |depth(u) - depth(v)| <= 1 in base-9 (VD, VL).
// Phases: s1 -> s2 -> (skip | dh1 -> dl1 -> dh2 -> dl2) -> done.
const edgeDistSpec = NFA.encodeSpec({
  startState: { phase: 's1' },
  transition: (s, v) => {
    if (s.phase === 's1') {
      return (v === CHOC || v === BANANA) ? { phase: 's2', s1: v } : undefined;
    }
    if (s.phase === 's2') {
      if (v !== CHOC && v !== BANANA) return undefined;
      return v === s.s1 ? { phase: 'dh1' } : { phase: 'skip', rem: 4 };
    }
    if (v < 1 || v > 9) return undefined;
    if (s.phase === 'skip') {
      return s.rem > 1 ? { phase: 'skip', rem: s.rem - 1 } : { phase: 'done' };
    }
    if (s.phase === 'dh1') return { phase: 'dl1', dh1: v };
    if (s.phase === 'dl1') return { phase: 'dh2', dh1: s.dh1, dl1: v };
    if (s.phase === 'dh2') {
      if (v === s.dh1) return { phase: 'dl2', mode: 'near', dl1: s.dl1 };
      if (v === s.dh1 + 1 && s.dl1 === 9) {
        return { phase: 'dl2', mode: 'one', dl1: 0 };
      }
      if (v === s.dh1 - 1 && s.dl1 === 1) {
        return { phase: 'dl2', mode: 'nine', dl1: 0 };
      }
      return undefined;
    }
    if (s.phase === 'dl2') {
      if (s.mode === 'near') {
        return Math.abs(v - s.dl1) <= 1 ? { phase: 'done' } : undefined;
      }
      if (s.mode === 'one') return v === 1 ? { phase: 'done' } : undefined;
      return v === 9 ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Edge size agreement over [VS(u), VS(v), VZ(u), VZ(v)]:
// same shade implies VZ(u) === VZ(v).
// Phases: s1 -> s2 -> (skip | z1 -> z2) -> done.
const edgeSizeSpec = NFA.encodeSpec({
  startState: { phase: 's1' },
  transition: (s, v) => {
    if (s.phase === 's1') {
      return (v === CHOC || v === BANANA) ? { phase: 's2', s1: v } : undefined;
    }
    if (s.phase === 's2') {
      if (v !== CHOC && v !== BANANA) return undefined;
      return v === s.s1 ? { phase: 'z1' } : { phase: 'skip', rem: 2 };
    }
    if (s.phase === 'skip') {
      return s.rem > 1 ? { phase: 'skip', rem: s.rem - 1 } : { phase: 'done' };
    }
    if (s.phase === 'z1') return { phase: 'z2', z1: v };
    if (s.phase === 'z2') return v === s.z1 ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// BFS descent step over [VS(u), VS(v), VD(u), VL(u), VD(v), VL(v)]:
// VS(u) === VS(v) and depth(u) === depth(v) + 1 (rejects depth(u) === 0).
// Phases: s1 -> s2 -> dh1 -> dl1 -> dh2 -> dl2 -> done.
const parentStepSpec = NFA.encodeSpec({
  startState: { phase: 's1' },
  transition: (s, v) => {
    if (s.phase === 's1') {
      return (v === CHOC || v === BANANA) ? { phase: 's2', s1: v } : undefined;
    }
    if (s.phase === 's2') return v === s.s1 ? { phase: 'dh1' } : undefined;
    if (v < 1 || v > 9) return undefined;
    if (s.phase === 'dh1') return { phase: 'dl1', dh1: v };
    if (s.phase === 'dl1') {
      if (s.dh1 === 1 && v === 1) return undefined;
      return { phase: 'dh2', dh1: s.dh1, dl1: v };
    }
    if (s.phase === 'dh2') {
      if (s.dl1 > 1) {
        return v === s.dh1 ? { phase: 'dl2', need: s.dl1 - 1 } : undefined;
      }
      return v === s.dh1 - 1 ? { phase: 'dl2', need: 9 } : undefined;
    }
    if (s.phase === 'dl2') return v === s.need ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Concave-elbow detector over [VK(u), VS(u), ...orthVS, ...diagVS]:
// VK(u) = 2 iff VS(u) = BANANA and at least one incident 2x2 quadrant has
// both orthogonal neighbours BANANA and the diagonal neighbour CHOC.
// Phases: want -> self -> orth (builds orthMask) -> diag -> (pass | done).
const elbowSpecCache = new Map();
const getElbowSpec = (orthCount, diagPairs) => {
  const key = `${orthCount}:${diagPairs.map(p => p.join(',')).join(';')}`;
  if (!elbowSpecCache.has(key)) {
    elbowSpecCache.set(key, NFA.encodeSpec({
      startState: { phase: 'want' },
      transition: (s, v) => {
        if (v !== 1 && v !== 2) return undefined;
        if (s.phase === 'want') return { phase: 'self', want: v };
        if (s.phase === 'self') {
          if (v === CHOC) return s.want === 1 ? { phase: 'pass' } : undefined;
          return { phase: 'orth', want: s.want, idx: 0, mask: 0 };
        }
        if (s.phase === 'orth') {
          const nextMask = s.mask | (v === BANANA ? (1 << s.idx) : 0);
          if (s.idx + 1 < orthCount) {
            return {
              phase: 'orth',
              want: s.want,
              idx: s.idx + 1,
              mask: nextMask,
            };
          }
          return { phase: 'diag', want: s.want, idx: 0, mask: nextMask };
        }
        if (s.phase === 'diag') {
          const [b1, b2] = diagPairs[s.idx];
          const hit = v === CHOC
            && ((s.mask & (1 << b1)) !== 0)
            && ((s.mask & (1 << b2)) !== 0);
          if (hit) return s.want === 2 ? { phase: 'pass' } : undefined;
          if (s.idx + 1 < diagPairs.length) {
            return {
              phase: 'diag',
              want: s.want,
              idx: s.idx + 1,
              mask: s.mask,
            };
          }
          return s.want === 1 ? { phase: 'done' } : undefined;
        }
        if (s.phase === 'pass') return { phase: 'pass' };
        return undefined;
      },
      accept: s => s.phase === 'pass' || s.phase === 'done',
    }, shape));
  }
  return elbowSpecCache.get(key);
};

// Per-root banana non-rectangularity scan for candidate root (r, c):
// reads [VS(r,c), VR(r,c), VC(r,c), VK(r,c)] then [VR(u), VC(u), VK(u)] for all
// cells u after (r, c) in reading order. If (r, c) is a banana root, requires
// at least one cell in its component to have VK = 2 (a concave 2x2 elbow).
const makeBananaNonRectSpec = (r, c) => NFA.encodeSpec({
  startState: { phase: 's' },
  transition: (s, v) => {
    if (s.phase === 's') {
      if (v === BANANA) return { phase: 'rr' };
      return v === CHOC ? { phase: 'pass' } : undefined;
    }
    if (s.phase === 'rr') {
      if (v < 1 || v > 9) return undefined;
      return v === r ? { phase: 'rc' } : { phase: 'pass' };
    }
    if (s.phase === 'rc') {
      if (v < 1 || v > 9) return undefined;
      return v === c ? { phase: 'rk' } : { phase: 'pass' };
    }
    if (s.phase === 'rk') {
      if (v === 2) return { phase: 'pass' };
      return v === 1 ? { phase: 'scanR' } : undefined;
    }
    if (s.phase === 'scanR') {
      if (v < 1 || v > 9) return undefined;
      return { phase: v === r ? 'scanC_hit' : 'scanC_skip' };
    }
    if (s.phase === 'scanC_hit') {
      if (v < 1 || v > 9) return undefined;
      return { phase: v === c ? 'scanK_hit' : 'scanK_skip' };
    }
    if (s.phase === 'scanC_skip') {
      return (v >= 1 && v <= 9) ? { phase: 'scanK_skip' } : undefined;
    }
    if (s.phase === 'scanK_hit') {
      if (v === 2) return { phase: 'pass' };
      return v === 1 ? { phase: 'scanR' } : undefined;
    }
    if (s.phase === 'scanK_skip') {
      return (v === 1 || v === 2) ? { phase: 'scanR' } : undefined;
    }
    if (s.phase === 'pass') {
      return (v >= 1 && v <= 9) ? { phase: 'pass' } : undefined;
    }
    return undefined;
  },
  accept: s => s.phase === 'pass',
}, shape);

// Per-root component size scan for candidate root (r, c):
// reads [VR(r,c), VC(r,c), VZ(r,c)] then [VR(u), VC(u)] for all later cells u.
// If (r, c) is a root, requires VZ(r,c) = min(componentSize, 10).
const makeCompSizeSpec = (r, c) => NFA.encodeSpec({
  startState: { phase: 'rr' },
  transition: (s, v) => {
    if (s.phase === 'rr') {
      if (v < 1 || v > 9) return undefined;
      return v === r ? { phase: 'rc' } : { phase: 'pass' };
    }
    if (s.phase === 'rc') {
      if (v < 1 || v > 9) return undefined;
      return v === c ? { phase: 'rz' } : { phase: 'pass' };
    }
    if (s.phase === 'rz') {
      return { phase: 'scanR', target: v, count: 1 };
    }
    if (s.phase === 'scanR') {
      if (v < 1 || v > 9) return undefined;
      return {
        phase: v === r ? 'scanC_hit' : 'scanC_skip',
        target: s.target,
        count: s.count,
      };
    }
    if (s.phase === 'scanC_skip') {
      if (v < 1 || v > 9) return undefined;
      return { phase: 'scanR', target: s.target, count: s.count };
    }
    if (s.phase === 'scanC_hit') {
      if (v < 1 || v > 9) return undefined;
      if (v !== c) return { phase: 'scanR', target: s.target, count: s.count };
      const next = Math.min(s.count + 1, 10);
      if (s.target < 10 && next > s.target) return undefined;
      return { phase: 'scanR', target: s.target, count: next };
    }
    if (s.phase === 'pass') return { phase: 'pass' };
    return undefined;
  },
  accept: s => s.phase === 'pass'
    || (s.phase === 'scanR' && s.count === s.target),
}, shape);

// Endpoint line-shade count over [endpointDigit, VS(endpoint), ...otherVS]:
// counts cells along the stretch matching VS(endpoint), including endpoint.
const lineCountSpec = NFA.encodeSpec({
  startState: { phase: 'target' },
  transition: (s, v) => {
    if (s.phase === 'target') {
      return (v >= 1 && v <= 9) ? { phase: 'myShade', target: v } : undefined;
    }
    if (s.phase === 'myShade') {
      if (v !== CHOC && v !== BANANA) return undefined;
      return { phase: 'scan', target: s.target, myShade: v, count: 1 };
    }
    if (s.phase === 'scan') {
      if (v !== CHOC && v !== BANANA) return undefined;
      const next = s.count + (v === s.myShade ? 1 : 0);
      if (next > s.target) return undefined;
      return { phase: 'scan', target: s.target, myShade: s.myShade, count: next };
    }
    return undefined;
  },
  accept: s => s.phase === 'scan' && s.count === s.target,
}, shape);

const rootDepthConstraints = gridCells.map(cell => {
  const { row, col } = parseCellId(cell);
  return new NFA(
    makeRootDepthSpec(row, col),
    `rootDepth_${cell}`,
    rootRow.at(cell),
    rootCol.at(cell),
    depthHi.at(cell),
    depthLo.at(cell),
  );
});

const edgeConstraints = edges.flatMap(([u, v]) => [
  new NFA(
    edgeRootSpec,
    'edgeRoot',
    shade.at(u), shade.at(v),
    rootRow.at(u), rootRow.at(v),
    rootCol.at(u), rootCol.at(v),
  ),
  new NFA(
    edgeDistSpec,
    'edgeDist',
    shade.at(u), shade.at(v),
    depthHi.at(u), depthLo.at(u),
    depthHi.at(v), depthLo.at(v),
  ),
  new NFA(
    edgeSizeSpec,
    'edgeSize',
    shade.at(u), shade.at(v),
    compSize.at(u), compSize.at(v),
  ),
]);

const descentConstraints = gridCells.map(u => new Or([
  new And([new Given(depthHi.at(u), 1), new Given(depthLo.at(u), 1)]),
  ...graph.neighbours(u).map(v => new NFA(
    parentStepSpec,
    'parentStep',
    shade.at(u), shade.at(v),
    depthHi.at(u), depthLo.at(u),
    depthHi.at(v), depthLo.at(v),
  )),
]));

const ORTH_OFFSETS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
const DIAG_OFFSETS = [
  [-1, 1, 0, 1],
  [1, 1, 2, 1],
  [1, -1, 2, 3],
  [-1, -1, 0, 3],
];

const elbowConstraints = gridCells.map(u => {
  const orthCells = [];
  const dirToIdx = new Map();
  ORTH_OFFSETS.forEach(([dr, dc], dirIdx) => {
    const nb = graph.step(u, dr, dc);
    if (nb) {
      dirToIdx.set(dirIdx, orthCells.length);
      orthCells.push(shade.at(nb));
    }
  });
  const diagCells = [];
  const diagPairs = [];
  DIAG_OFFSETS.forEach(([dr, dc, d1, d2]) => {
    const nb = graph.step(u, dr, dc);
    if (nb) {
      diagCells.push(shade.at(nb));
      diagPairs.push([dirToIdx.get(d1), dirToIdx.get(d2)]);
    }
  });
  return new NFA(
    getElbowSpec(orthCells.length, diagPairs),
    'elbow',
    elbow.at(u),
    shade.at(u),
    ...orthCells,
    ...diagCells,
  );
});

const bananaNonRectConstraints = gridCells.map((cell, idx) => {
  const { row, col } = parseCellId(cell);
  const later = gridCells.slice(idx + 1).flatMap(
    u => [rootRow.at(u), rootCol.at(u), elbow.at(u)],
  );
  return new NFA(
    makeBananaNonRectSpec(row, col),
    `bananaNonRect_${cell}`,
    shade.at(cell), rootRow.at(cell), rootCol.at(cell), elbow.at(cell),
    ...later,
  );
});

const compSizeConstraints = gridCells.map((cell, idx) => {
  const { row, col } = parseCellId(cell);
  const later = gridCells.slice(idx + 1).flatMap(
    u => [rootRow.at(u), rootCol.at(u)],
  );
  return new NFA(
    makeCompSizeSpec(row, col),
    `compSize_${cell}`,
    rootRow.at(cell), rootCol.at(cell), compSize.at(cell),
    ...later,
  );
});

const circleSizeConstraints = CIRCLES.map(
  c => new SameValues(2, c, compSize.at(c)),
);

const lineCountConstraints = STRETCHES.flatMap(stretch => {
  const endpoints = [stretch[0], stretch[stretch.length - 1]];
  return endpoints.map(ep => new NFA(
    lineCountSpec,
    'lineCount',
    ep,
    shade.at(ep),
    ...shade.at(stretch.filter(c => c !== ep)),
  ));
});

const splitPeasConstraints = STRETCHES.map(stretch => {
  const e1 = stretch[0];
  const e2 = stretch[stretch.length - 1];
  const shaft = stretch.slice(1, -1);
  return new Or([
    new Sum(0, ...shaft, [e1, -10], [e2, -1]),
    new Sum(0, ...shaft, [e2, -10], [e1, -1]),
  ]);
});

const xvConstraints = [
  ...X_PAIRS.map(([a, b]) => new X(a, b)),
  ...V_PAIRS.map(([a, b]) => new V(a, b)),
];

return [
  shape,
  // Main grid restricted to digits 1..9.
  graph.makeReplicate(new Given('R1C1', ...digits19)),
  // Auxiliary overlays and their exact value domains.
  shade.toVar('shade'),
  rootRow.toVar('rootRow'),
  rootCol.toVar('rootCol'),
  depthHi.toVar('depthHi'),
  depthLo.toVar('depthLo'),
  elbow.toVar('elbow'),
  compSize.toVar('compSize'),
  shade.makeReplicate(new Given(shade.at('R1C1'), CHOC, BANANA)),
  rootRow.makeReplicate(new Given(rootRow.at('R1C1'), ...digits19)),
  rootCol.makeReplicate(new Given(rootCol.at('R1C1'), ...digits19)),
  depthHi.makeReplicate(new Given(depthHi.at('R1C1'), ...digits19)),
  depthLo.makeReplicate(new Given(depthLo.at('R1C1'), ...digits19)),
  elbow.makeReplicate(new Given(elbow.at('R1C1'), 1, 2)),
  // Chocolate areas are rectangular (no 3-chocolate 1-banana 2x2 block).
  shade.makeReplicate(
    new NFA(chocRectSpec, 'chocRect', ...shade.block(shade.at('R1C1'), 2, 2)),
    blockTopLefts,
  ),
  // Canonical component roots, BFS depths, non-rectangular banana, and sizes.
  ...rootDepthConstraints,
  ...edgeConstraints,
  ...descentConstraints,
  ...elbowConstraints,
  ...bananaNonRectConstraints,
  ...compSizeConstraints,
  // Circle area sizes, line shade counts, Split Peas sums, and XV marks.
  ...circleSizeConstraints,
  ...lineCountConstraints,
  ...splitPeasConstraints,
  ...xvConstraints,
];
