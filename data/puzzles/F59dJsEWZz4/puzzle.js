// Title: Pentomino Yajilin
// Author: KNT
// Video: https://www.youtube.com/watch?v=F59dJsEWZz4
// Source: https://sudokupad.app/QMQdFfF9Fg

// Rules: On a 15x15 grid (no Sudoku uniqueness rules), draw a single orthogonal
// non-branching, non-intersecting loop. Clue cells are not visited by the loop.
// Every other unvisited cell belongs to a pentomino (5 orthogonally connected
// cells). Pentomino shapes may not repeat (including rotations and reflections),
// may not touch each other even diagonally, and not all 12 shapes need be used.
// Each clue specifies the number of pentomino cells strictly in the indicated
// direction. Pentomino cells hold 8 on the board; clue cells hold their given
// digits (0..6); loop cells hold directed loop-shape codes.
//
// Encoding (936 search cells on 0-15 Raw):
// - Board (15x15): 8 = pentomino; 12 codes {0..7, 9..12} = directed loop shapes
//   (inDir -> outDir); clue cells pinned to their printed digit.
// - VP (15x15): pentomino id 1..12 (0 = clue or loop cell), tied to board === 8
//   and forbidding king-adjacent distinct nonzero ids.
// - VR, VC, VO (12 each): bounding-box top row, left col, and orientation index
//   for each free pentomino (0,0,0 if unused); linked to VP by one NFA per
//   (pentomino, row).
// - VM (mod 15, off=15) and VN (mod 14, off=14): coprime modular position
//   counters along the directed loop (lcm(15, 14) = 210 > 209 max subtour length
//   among 210 non-clue cells). The first loop cell in reading order is pinned to
//   D -> R with (VM, VN) = (0, 0), uniquely fixing the seam and orientation.

const SIZE = 15;
const PENT = 8;
const MOD_M = 15;
const OFF_M = 15;
const MOD_N = 14;
const OFF_N = 14;
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const shape = new Shape('15x15', '0-15', 'Raw');
const graph = cellGraph(shape);
const gridCells = graph.cells();

// 15 arrow clues transcribed from the puzzle's given digits and in-cell arrows:
// [row, col, direction, count].
const CLUES = [
  [2, 12, 'L', 3],
  [3, 8, 'R', 4],
  [4, 6, 'R', 6],
  [4, 9, 'L', 5],
  [5, 6, 'D', 2],
  [5, 14, 'U', 2],
  [6, 2, 'D', 3],
  [7, 11, 'R', 1],
  [8, 7, 'L', 3],
  [9, 3, 'U', 2],
  [9, 15, 'L', 2],
  [10, 10, 'U', 4],
  [10, 12, 'U', 3],
  [12, 1, 'D', 0],
  [13, 12, 'R', 1],
];

const clueMap = new Map(
  CLUES.map(([r, c, dir, count]) => [makeCellId(r, c), { r, c, dir, count }]));
const nonClueCells = gridCells.filter(cell => !clueMap.has(cell));

// Directed loop shapes on non-clue board cells (12 codes avoiding PENT = 8).
const LOOP_SPECS = [
  { code: 0, inDir: 'U', outDir: 'D' },
  { code: 1, inDir: 'D', outDir: 'U' },
  { code: 2, inDir: 'L', outDir: 'R' },
  { code: 3, inDir: 'R', outDir: 'L' },
  { code: 4, inDir: 'U', outDir: 'L' },
  { code: 5, inDir: 'L', outDir: 'U' },
  { code: 6, inDir: 'U', outDir: 'R' },
  { code: 7, inDir: 'R', outDir: 'U' },
  { code: 9, inDir: 'D', outDir: 'L' },
  { code: 10, inDir: 'L', outDir: 'D' },
  { code: 11, inDir: 'D', outDir: 'R' },
  { code: 12, inDir: 'R', outDir: 'D' },
];
const SEAM_SHAPE = 11; // D -> R: unique reading-order top-left corner orientation.
const SPEC_BY_CODE = Object.fromEntries(LOOP_SPECS.map(s => [s.code, s]));
const inDirOf = v => (SPEC_BY_CODE[v] ? SPEC_BY_CODE[v].inDir : null);
const outDirOf = v => (SPEC_BY_CODE[v] ? SPEC_BY_CODE[v].outDir : null);
const usesDir = (v, d) => inDirOf(v) === d || outDirOf(v) === d;

// Canonical definitions of the 12 free pentominoes (ids 1..12).
const BASE_PENTOMINOES = [
  ['F', [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]]],
  ['I', [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]],
  ['L', [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]]],
  ['N', [[0, 1], [1, 1], [2, 0], [2, 1], [3, 0]]],
  ['P', [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]]],
  ['T', [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]]],
  ['U', [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]]],
  ['V', [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]]],
  ['W', [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]]],
  ['X', [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]]],
  ['Y', [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]]],
  ['Z', [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]]],
];

// Generate all distinct normalized orientations (rotations and reflections)
// for a pentomino; each orientation has min row = 0, min col = 0.
const generateOrientations = (coords) => {
  const seen = new Set();
  const out = [];
  for (let flip = 0; flip < 2; flip++) {
    for (let rot = 0; rot < 4; rot++) {
      const transformed = coords.map(([r, c]) => {
        let nr = r;
        let nc = flip ? -c : c;
        for (let k = 0; k < rot; k++) {
          const tmp = nr;
          nr = nc;
          nc = -tmp;
        }
        return [nr, nc];
      });
      const minR = Math.min(...transformed.map(([r]) => r));
      const minC = Math.min(...transformed.map(([, c]) => c));
      const norm = transformed
        .map(([r, c]) => [r - minR, c - minC])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const key = norm.map(([r, c]) => `${r},${c}`).join(';');
      if (!seen.has(key)) {
        seen.add(key);
        const h = Math.max(...norm.map(([r]) => r)) + 1;
        const w = Math.max(...norm.map(([, c]) => c)) + 1;
        const rowMasks = Array(h).fill(0);
        for (const [r, c] of norm) rowMasks[r] |= (1 << c);
        out.push({ h, w, rowMasks });
      }
    }
  }
  return out;
};

const PENTOMINOES = BASE_PENTOMINOES.map(([name, coords], idx) => {
  const orients = generateOrientations(coords);
  return {
    id: idx + 1,
    name,
    orients,
    maxH: Math.max(...orients.map(o => o.h)),
    minH: Math.min(...orients.map(o => o.h)),
    minW: Math.min(...orients.map(o => o.w)),
  };
});

// Overlays and placement Vars.
const pentId = graph.makeOverlay('VP');
const modM = graph.makeOverlay('VM');
const modN = graph.makeOverlay('VN');
const pentRow = new Var('R', 'pent-row', 12);
const pentCol = new Var('C', 'pent-col', 12);
const pentOri = new Var('O', 'pent-orient', 12);

// Clue cell pins on board and overlays.
const cluePins = CLUES.flatMap(([r, c, , count]) => {
  const cell = makeCellId(r, c);
  return [
    new Given(cell, count),
    new Given(pentId.at(cell), 0),
    new Given(modM.at(cell), OFF_M),
    new Given(modN.at(cell), OFF_N),
  ];
});

// Base board domain 0..12 (PENT plus all 12 loop shapes; also contains every
// printed clue digit 0..6) stamped over the whole board, plus per-cell
// restrictions wherever a cell borders the grid edge or a clue cell.
const isBlocked = (cell, dr, dc) => {
  const nbr = graph.step(cell, dr, dc);
  return !nbr || clueMap.has(nbr);
};
const boardDomains = [
  graph.makeReplicate(new Given('R1C1', ...range(0, 12))),
  ...nonClueCells.flatMap(cell => {
    const blockedU = isBlocked(cell, -1, 0);
    const blockedD = isBlocked(cell, 1, 0);
    const blockedL = isBlocked(cell, 0, -1);
    const blockedR = isBlocked(cell, 0, 1);
    if (!blockedU && !blockedD && !blockedL && !blockedR) return [];
    const allowed = [
      PENT,
      ...LOOP_SPECS
        .map(s => s.code)
        .filter(code =>
          !(blockedU && usesDir(code, 'U')) &&
          !(blockedD && usesDir(code, 'D')) &&
          !(blockedL && usesDir(code, 'L')) &&
          !(blockedR && usesDir(code, 'R'))),
    ];
    return [new Given(cell, ...allowed)];
  }),
];

// Tie board pentomino/loop status to VP, VM, and VN on every non-clue cell.
// Also restricts VP to 0..12 and VN to 0..14.
const boardPentKey = Pair.fnToKey(
  (b, p) => (b === PENT ? p >= 1 && p <= 12 : p === 0), shape);
const boardModMKey = Pair.fnToKey(
  (b, m) => (b === PENT ? m === OFF_M : m < OFF_M), shape);
const boardModNKey = Pair.fnToKey(
  (b, n) => (b === PENT ? n === OFF_N : n < OFF_N), shape);

const cellLinks = nonClueCells.flatMap(cell => [
  new Pair(boardPentKey, 'board-pent', cell, pentId.at(cell)),
  new Pair(boardModMKey, 'board-mod-m', cell, modM.at(cell)),
  new Pair(boardModNKey, 'board-mod-n', cell, modN.at(cell)),
]);

// Directed loop edge agreement between adjacent non-clue cells: outgoing edge
// from A to B iff incoming edge to B from A (and vice versa).
const edgeAgreeHKey = Pair.fnToKey(
  (a, b) =>
    (outDirOf(a) === 'R') === (inDirOf(b) === 'L') &&
    (inDirOf(a) === 'R') === (outDirOf(b) === 'L'),
  shape);
const edgeAgreeVKey = Pair.fnToKey(
  (a, b) =>
    (outDirOf(a) === 'D') === (inDirOf(b) === 'U') &&
    (inDirOf(a) === 'D') === (outDirOf(b) === 'U'),
  shape);

// Modular counter step along directed loop edges. Because the seam is pinned
// to D -> R, it is entered only from below (stepUp); R, L, and D edges never
// enter the seam, so their mod-15 and mod-14 increments decouple into 3-cell NFAs.
const makeStepModSpec = (dir, mod) => NFA.encodeSpec({
  startState: { phase: 'b' },
  transition: (state, v) => {
    if (state.phase === 'b') {
      return outDirOf(v) === dir ? { phase: 's' } : { phase: 'skip1' };
    }
    if (state.phase === 'skip1') return { phase: 'skip0' };
    if (state.phase === 'skip0') return { phase: 'done' };
    if (state.phase === 's') {
      return v < mod ? { phase: 'd', expect: (v + 1) % mod } : undefined;
    }
    if (state.phase === 'd') {
      return v === state.expect ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape);

// Upward directed edge (src -> dst above): increments both residues, or resets
// both to (0, 0) when dst is the seam.
const stepUpSpec = NFA.encodeSpec({
  startState: { phase: 'b' },
  transition: (state, v) => {
    if (state.phase === 'b') {
      return outDirOf(v) === 'U' ? { phase: 'ms' } : { phase: 'skip', rem: 4 };
    }
    if (state.phase === 'skip') {
      return state.rem > 1 ? { phase: 'skip', rem: state.rem - 1 } : { phase: 'done' };
    }
    if (state.phase === 'ms') {
      return v < MOD_M ? { phase: 'ns', em: (v + 1) % MOD_M } : undefined;
    }
    if (state.phase === 'ns') {
      return v < MOD_N ? { phase: 'md', em: state.em, en: (v + 1) % MOD_N } : undefined;
    }
    if (state.phase === 'md') {
      const matchNext = v === state.em;
      const matchSeam = v === 0;
      if (matchNext && matchSeam) return { phase: 'nd', mode: 'both', en: state.en };
      if (matchNext) return { phase: 'nd', mode: 'next', en: state.en };
      if (matchSeam) return { phase: 'nd', mode: 'seam' };
      return undefined;
    }
    if (state.phase === 'nd') {
      if (state.mode === 'seam') return v === 0 ? { phase: 'done' } : undefined;
      if (state.mode === 'next') return v === state.en ? { phase: 'done' } : undefined;
      return (v === 0 || v === state.en) ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape);

const stepRM = makeStepModSpec('R', MOD_M);
const stepRN = makeStepModSpec('R', MOD_N);
const stepLM = makeStepModSpec('L', MOD_M);
const stepLN = makeStepModSpec('L', MOD_N);
const stepDM = makeStepModSpec('D', MOD_M);
const stepDN = makeStepModSpec('D', MOD_N);

const hLoopOrigins = nonClueCells.filter(cell => {
  const right = graph.step(cell, 0, 1);
  return right && !clueMap.has(right);
});
const vLoopOrigins = nonClueCells.filter(cell => {
  const down = graph.step(cell, 1, 0);
  return down && !clueMap.has(down);
});
const loopAgreeConstraints = [
  new Replicate(
    [new Pair(edgeAgreeHKey, 'loop-agree-h', hLoopOrigins[0], graph.step(hLoopOrigins[0], 0, 1))],
    Replicate.encodeTargetCells(hLoopOrigins, hLoopOrigins[0], graph),
    hLoopOrigins[0]),
  new Replicate(
    [new Pair(edgeAgreeVKey, 'loop-agree-v', vLoopOrigins[0], graph.step(vLoopOrigins[0], 1, 0))],
    Replicate.encodeTargetCells(vLoopOrigins, vLoopOrigins[0], graph),
    vLoopOrigins[0]),
];

const loopStepConstraints = [
  ...hLoopOrigins.flatMap(cell => {
    const right = graph.step(cell, 0, 1);
    return [
      new NFA(stepRM, 'step-r-m', cell, modM.at(cell), modM.at(right)),
      new NFA(stepRN, 'step-r-n', cell, modN.at(cell), modN.at(right)),
      new NFA(stepLM, 'step-l-m', right, modM.at(right), modM.at(cell)),
      new NFA(stepLN, 'step-l-n', right, modN.at(right), modN.at(cell)),
    ];
  }),
  ...vLoopOrigins.flatMap(cell => {
    const down = graph.step(cell, 1, 0);
    return [
      new NFA(stepDM, 'step-d-m', cell, modM.at(cell), modM.at(down)),
      new NFA(stepDN, 'step-d-n', cell, modN.at(cell), modN.at(down)),
      new NFA(stepUpSpec, 'step-u', down, modM.at(down), modN.at(down), modM.at(cell), modN.at(cell)),
    ];
  }),
];
const loopEdgeConstraints = [...loopAgreeConstraints, ...loopStepConstraints];

// Reading-order seam NFA over [board, VM, VN] for all non-clue cells:
// requires at least one loop cell, pins the first loop cell in reading order
// to SEAM_SHAPE (D -> R) with (VM, VN) = (0, 0), and forbids (0, 0) thereafter.
const seamSpec = NFA.encodeSpec({
  startState: { phase: 'b', seen: false },
  transition: (state, v) => {
    if (state.phase === 'b') {
      if (!state.seen) {
        if (v === PENT) return { phase: 'm', seen: false, isPent: true };
        if (v === SEAM_SHAPE) return { phase: 'm', seen: false, isPent: false };
        return undefined;
      }
      return { phase: 'm', seen: true };
    }
    if (state.phase === 'm') {
      if (!state.seen) {
        if (state.isPent) return v === OFF_M ? { phase: 'n', seen: false, isPent: true } : undefined;
        return v === 0 ? { phase: 'n', seen: false, isPent: false } : undefined;
      }
      return { phase: 'n', seen: true, mZero: v === 0 };
    }
    if (!state.seen) {
      if (state.isPent) return v === OFF_N ? { phase: 'b', seen: false } : undefined;
      return v === 0 ? { phase: 'b', seen: true } : undefined;
    }
    return (state.mZero && v === 0) ? undefined : { phase: 'b', seen: true };
  },
  accept: state => state.phase === 'b' && state.seen === true,
}, shape);

const seamConstraint = new NFA(
  seamSpec, 'loop-seam',
  ...nonClueCells.flatMap(cell => [cell, modM.at(cell), modN.at(cell)]));

// Pentomino no-touch rule: distinct pentominoes cannot touch orthogonally or
// diagonally (every king-adjacent pair of VP cells agrees or has 0; clue cells
// have VP = 0 so stamping across all valid edge origins is exact).
const noTouchKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a === b, shape);
const makePentEdgeReplicate = (label, dr, dc) => {
  const origins = gridCells.filter(cell => graph.step(cell, dr, dc));
  const anchor = origins[0];
  const anchorNbr = graph.step(anchor, dr, dc);
  return new Replicate(
    [new Pair(noTouchKey, label, pentId.at(anchor), pentId.at(anchorNbr))],
    Replicate.encodeTargetCells(pentId.at(origins), pentId.at(anchor), pentId),
    pentId.at(anchor));
};
const pentNoTouch = [
  makePentEdgeReplicate('pent-no-touch-h', 0, 1),
  makePentEdgeReplicate('pent-no-touch-v', 1, 0),
  makePentEdgeReplicate('pent-no-touch-dr', 1, 1),
  makePentEdgeReplicate('pent-no-touch-dl', 1, -1),
];

// Pentomino placement domains and bounding-box validity: (0,0,0) = unused,
// else anchor (VR, VC) and orientation VO keep the 5 cells inside 1..15.
const pentVarConstraints = PENTOMINOES.flatMap(p => {
  const vr = pentRow.cell(p.id);
  const vc = pentCol.cell(p.id);
  const vo = pentOri.cell(p.id);
  const rowOriKey = Pair.fnToKey(
    (r, o) => (r === 0 && o === 0) ||
      (r >= 1 && o >= 1 && o <= p.orients.length && r + p.orients[o - 1].h - 1 <= SIZE),
    shape);
  const colOriKey = Pair.fnToKey(
    (c, o) => (c === 0 && o === 0) ||
      (c >= 1 && o >= 1 && o <= p.orients.length && c + p.orients[o - 1].w - 1 <= SIZE),
    shape);
  return [
    new Given(vr, ...range(0, SIZE - p.minH + 1)),
    new Given(vc, ...range(0, SIZE - p.minW + 1)),
    new Given(vo, ...range(0, p.orients.length)),
    new Pair(rowOriKey, `pent-row-bound-${p.name}`, vr, vo),
    new Pair(colOriKey, `pent-col-bound-${p.name}`, vc, vo),
  ];
});

// Row-level NFA linking (VR[p], VC[p], VO[p]) to row r of VP (15 cells):
// reads [VR, VC, VO, VP(r,1)..VP(r,15)]. Computes row offset dr = r - vr;
// if row r intersects the oriented pentomino, scans VP(r, 1..15) requiring
// VP === p on exactly the bitmask cells shifted by vc; otherwise forbids p.
const makePentRowSpec = (p, row) => NFA.encodeSpec({
  startState: { phase: 'r' },
  transition: (state, v) => {
    if (state.phase === 'r') {
      if (v === 0) return { phase: 'skip2' };
      const dr = row - v;
      if (dr < 0 || dr >= p.maxH) return { phase: 'skip2' };
      return { phase: 'c', dr };
    }
    if (state.phase === 'skip2') return { phase: 'skip1' };
    if (state.phase === 'skip1') return { phase: 'done' };
    if (state.phase === 'c') {
      if (v === 0 || v > SIZE - p.minW + 1) return undefined;
      return { phase: 'o', dr: state.dr, vc: v };
    }
    if (state.phase === 'o') {
      if (v < 1 || v > p.orients.length) return undefined;
      const ori = p.orients[v - 1];
      if (row - state.dr + ori.h - 1 > SIZE || state.vc + ori.w - 1 > SIZE) return undefined;
      const mask = state.dr < ori.h ? ori.rowMasks[state.dr] : 0;
      if (mask === 0) return { phase: 'done' };
      let shift = 0;
      while (((mask >> shift) & 1) === 0) shift++;
      return { phase: 'scan', wait: state.vc + shift - 1, bits: mask >> shift };
    }
    if (state.phase === 'done') {
      return v !== p.id ? { phase: 'done' } : undefined;
    }
    if (state.phase === 'scan') {
      if (state.wait > 0) {
        return v !== p.id ? { phase: 'scan', wait: state.wait - 1, bits: state.bits } : undefined;
      }
      const expectP = (state.bits & 1) === 1;
      if ((v === p.id) !== expectP) return undefined;
      const nextBits = state.bits >> 1;
      return nextBits === 0 ? { phase: 'done' } : { phase: 'scan', wait: 0, bits: nextBits };
    }
    return undefined;
  },
  accept: state => state.phase === 'done',
}, shape);

const pentRowConstraints = PENTOMINOES.flatMap(p => {
  const vr = pentRow.cell(p.id);
  const vc = pentCol.cell(p.id);
  const vo = pentOri.cell(p.id);
  return range(1, SIZE).map(row => {
    const rowCells = pentId.at(graph.row(row));
    return new NFA(makePentRowSpec(p, row), `pent-${p.name}-r${row}`, vr, vc, vo, ...rowCells);
  });
});

// Arrow clues: count of pentomino cells (value 8 on board) strictly in the
// indicated direction up to the grid edge (excluding other clue cells).
const DIR_DELTA = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
const arrowClues = CLUES.map(([r, c, dir, count]) => {
  const [dr, dc] = DIR_DELTA[dir];
  const ray = [];
  let cur = graph.step(makeCellId(r, c), dr, dc);
  while (cur) {
    if (!clueMap.has(cur)) ray.push(cur);
    cur = graph.step(cur, dr, dc);
  }
  return count === 0
    ? new LookAndSay('08', ...ray)
    : new ContainExact(Array(count).fill(String(PENT)).join('_'), ...ray);
});

return [
  shape,
  pentId.toVar('pent-id'),
  modM.toVar('loop-mod-15'),
  modN.toVar('loop-mod-14'),
  pentRow,
  pentCol,
  pentOri,
  ...cluePins,
  ...boardDomains,
  ...cellLinks,
  ...loopEdgeConstraints,
  seamConstraint,
  ...pentNoTouch,
  ...pentVarConstraints,
  ...pentRowConstraints,
  ...arrowClues,
];
