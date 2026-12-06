// Title: TDF: The Route
// Author: palpot
// Video: https://www.youtube.com/watch?v=00lxcgSGLBg
// Source: https://sudokupad.app/7d9f9mb2y3

// Standard 9x9 sudoku with an orthogonal, non-branching, non-revisiting path
// from the rider (R1C9) to the medal (R3C5); non-consecutive path cells may
// touch orthogonally. Every three consecutive digits along the path contain
// one low (1-3), one medium (4-6), and one high (7-9) digit. Each mountain
// cell lies on a straight vertical section of length N (its digit) where the
// digit sums above and below it differ by N. Each flat road cell lies on a
// straight horizontal section of length N where the sums left and right of it
// differ by N. Each chequered flag is a path turn where both meeting straight
// stages have length N (including the flag) and their non-flag sums differ by
// N. Soigneur cells are off the path and equal the count of path cells among
// their (up to 8) surrounding cells. All rules are encoded.

const gridShape = new Shape('9x9');
const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();
const gridCells = graph.cells();

// Clues from the drawn grid: given digit and themed cell icons.
const START = 'R1C9';
const FINISH = 'R3C5';
const ENDPOINTS = new Set([START, FINISH]);
const MOUNTAINS = ['R8C6', 'R8C9'];
const FLATS = ['R1C6', 'R4C7', 'R5C6', 'R9C7'];
const FLAGS = ['R2C2', 'R3C4', 'R7C8'];
const SOIGNEURS = ['R5C1', 'R7C5'];

// Shape codes in overlay VS. OFF = 1 on every cell. Non-endpoint cells use
// degree-2 shapes (2..7); the two fixed endpoints (START, FINISH) use degree-1
// exit codes (2..5) so every cell stays within the 1-9 value range.
const OFF = 1;
const HORIZ = 2, VERT = 3, UL = 4, UR = 5, DL = 6, DR = 7;
const NORMAL_SHAPES = [OFF, HORIZ, VERT, UL, UR, DL, DR];
const END_CODE = { U: 2, D: 3, L: 4, R: 5 };
const END_SHAPES = [END_CODE.U, END_CODE.D, END_CODE.L, END_CODE.R];

const DIRS = [
  ['U', -1, 0],
  ['D', 1, 0],
  ['L', 0, -1],
  ['R', 0, 1],
];
const NORMAL_USES = {
  U: s => s === VERT || s === UL || s === UR,
  D: s => s === VERT || s === DL || s === DR,
  L: s => s === HORIZ || s === UL || s === DL,
  R: s => s === HORIZ || s === UR || s === DR,
};
const usesDir = (cell, dir, s) =>
  ENDPOINTS.has(cell) ? s === END_CODE[dir] : NORMAL_USES[dir](s);

// Overlays: VS = path shape; VA/VB = base-9 digits of 0-indexed path position
// pos = 9 * (VA - 1) + (VB - 1) in 0..79 (80 = (9,9) is the OFF sentinel).
// Fixing pos(START) = 0, |pos(u) - pos(v)| = 1 on used edges, and distinct
// neighbor positions at every degree-2 cell forces strict monotonicity along
// edges, ruling out cycles (no cycle can have a maximum pos) and fixing every
// auxiliary value uniquely from the path.
const shape = graph.makeOverlay('VS');
const posHi = graph.makeOverlay('VA');
const posLo = graph.makeOverlay('VB');

const legalShapes = cell => {
  const { row, col } = parseCellId(cell);
  const pool = ENDPOINTS.has(cell) ? END_SHAPES : NORMAL_SHAPES;
  return pool.filter(s =>
    !(row === 1 && usesDir(cell, 'U', s)) &&
    !(row === geometry.numRows && usesDir(cell, 'D', s)) &&
    !(col === 1 && usesDir(cell, 'L', s)) &&
    !(col === geometry.numCols && usesDir(cell, 'R', s)));
};

const shapeDomains = gridCells.map(cell =>
  new Given(shape.at(cell), ...legalShapes(cell)));

const memo = fn => {
  const cache = new Map();
  return key => {
    if (!cache.has(key)) cache.set(key, fn(key));
    return cache.get(key);
  };
};

// Edge agreement: adjacent cells agree on whether their shared edge is used.
const pairKeyCache = new Map();
const edgeAgreeKey = (aEnd, dirA, bEnd, dirB) => {
  const key = `${aEnd ? 1 : 0}:${dirA}:${bEnd ? 1 : 0}:${dirB}`;
  if (!pairKeyCache.has(key)) {
    const pA = aEnd ? (s => s === END_CODE[dirA]) : NORMAL_USES[dirA];
    const pB = bEnd ? (s => s === END_CODE[dirB]) : NORMAL_USES[dirB];
    pairKeyCache.set(key, Pair.fnToKey((a, b) => pA(a) === pB(b), gridShape));
  }
  return pairKeyCache.get(key);
};

// Position domain NFA over [shape, hi, lo]: OFF iff (hi, lo) = (9, 9).
const posDomainSpec = NFA.encodeSpec({
  startState: { phase: 'shape' },
  transition: (st, v) => {
    if (st.phase === 'shape') return { phase: 'hi', isOff: v === OFF };
    if (st.phase === 'hi') {
      if (st.isOff) return v === 9 ? { phase: 'loOff' } : undefined;
      return { phase: 'loOn', hiIs9: v === 9 };
    }
    if (st.phase === 'loOff') return v === 9 ? { phase: 'done' } : undefined;
    if (st.phase === 'loOn') return (st.hiIs9 && v === 9) ? undefined : { phase: 'done' };
    return undefined;
  },
  accept: st => st.phase === 'done',
}, geometry.numValues);

// Used-edge step NFA over [shapeU, hiU, loU, hiV, loV]: if edge u->v is used,
// |pos(u) - pos(v)| = 1; otherwise unconstrained.
const posStepSpec = memo(key => {
  const [isEnd, dir] = key.split(':');
  const uses = isEnd === '1' ? (s => s === END_CODE[dir]) : NORMAL_USES[dir];
  return NFA.encodeSpec({
    startState: { phase: 'shape' },
    transition: (st, v) => {
      if (st.phase === 'pass') return { phase: 'pass' };
      if (st.phase === 'shape') return uses(v) ? { phase: 'hiU' } : { phase: 'pass' };
      if (st.phase === 'hiU') return { phase: 'loU', hiU: v };
      if (st.phase === 'loU') {
        if (st.hiU === 9 && v === 9) return undefined;
        return { phase: 'hiV', hiU: st.hiU, loU: v };
      }
      if (st.phase === 'hiV') {
        const pU = 9 * (st.hiU - 1) + (st.loU - 1);
        let mask = 0;
        for (let loV = 1; loV <= 9; loV++) {
          if (v === 9 && loV === 9) continue;
          const pV = 9 * (v - 1) + (loV - 1);
          if (Math.abs(pV - pU) === 1) mask |= (1 << loV);
        }
        return mask ? { phase: 'loV', mask } : undefined;
      }
      if (st.phase === 'loV') {
        return (st.mask & (1 << v)) ? { phase: 'pass' } : undefined;
      }
      return undefined;
    },
    accept: st => st.phase === 'pass',
  }, geometry.numValues);
});

const hEdges = gridCells
  .map(c => [c, graph.step(c, 0, 1)])
  .filter(([, n]) => n !== null);
const vEdges = gridCells
  .map(c => [c, graph.step(c, 1, 0)])
  .filter(([, n]) => n !== null);

const replicateNormalEdges = (edges, dirA, dirB, label) => {
  const normal = edges.filter(([a, b]) => !ENDPOINTS.has(a) && !ENDPOINTS.has(b));
  const endpoint = edges.filter(([a, b]) => ENDPOINTS.has(a) || ENDPOINTS.has(b));
  const [originA, originB] = normal[0];
  const originVar = shape.at(originA);
  const targets = normal.map(([a]) => shape.at(a));
  return [
    new Replicate(
      [new Pair(edgeAgreeKey(false, dirA, false, dirB), label,
        originVar, shape.at(originB))],
      Replicate.encodeTargetCells(targets, originVar, shape),
      originVar,
    ),
    ...endpoint.map(([a, b]) =>
      new Pair(edgeAgreeKey(ENDPOINTS.has(a), dirA, ENDPOINTS.has(b), dirB), label,
        shape.at(a), shape.at(b))),
  ];
};

const edgeAndStepRules = [
  ...replicateNormalEdges(hEdges, 'R', 'L', 'edge-h'),
  ...replicateNormalEdges(vEdges, 'D', 'U', 'edge-v'),
  ...hEdges.map(([a, b]) =>
    new NFA(posStepSpec(`${ENDPOINTS.has(a) ? 1 : 0}:R`), 'step-h',
      shape.at(a), posHi.at(a), posLo.at(a), posHi.at(b), posLo.at(b))),
  ...vEdges.map(([a, b]) =>
    new NFA(posStepSpec(`${ENDPOINTS.has(a) ? 1 : 0}:D`), 'step-v',
      shape.at(a), posHi.at(a), posLo.at(a), posHi.at(b), posLo.at(b))),
];

// Degree-2 monotonicity NFA over [shape, ...lo(inBoundsNbrs)]: for any ON
// non-endpoint cell, its two path neighbors have distinct lo digits (since
// both differ from pos(c) by 1, distinct lo forces {pos-1, pos+1}).
const monoSpec = memo(dirStr => {
  const dirs = [...dirStr];
  return NFA.encodeSpec({
    startState: { phase: 'shape' },
    transition: (st, v) => {
      if (st.phase === 'pass') return { phase: 'pass' };
      if (st.phase === 'shape') {
        if (v === OFF) return { phase: 'pass' };
        const used = [];
        for (let i = 0; i < dirs.length; i++) {
          if (NORMAL_USES[dirs[i]](v)) used.push(i);
        }
        if (used.length !== 2) return undefined;
        return { phase: 'wait1', idx: 0, i1: used[0], i2: used[1] };
      }
      if (st.phase === 'wait1') {
        if (st.idx === st.i1) return { phase: 'wait2', idx: st.idx + 1, i2: st.i2, first: v };
        return { phase: 'wait1', idx: st.idx + 1, i1: st.i1, i2: st.i2 };
      }
      if (st.phase === 'wait2') {
        if (st.idx === st.i2) return v !== st.first ? { phase: 'pass' } : undefined;
        return { phase: 'wait2', idx: st.idx + 1, i2: st.i2, first: st.first };
      }
      return undefined;
    },
    accept: st => st.phase === 'pass',
  }, geometry.numValues);
});

// Entropy path NFA over [shape, digit, ...digit(inBoundsNbrs)]: every internal
// path cell together with its two path neighbors must cover all three bands
// {1,2,3}, {4,5,6}, {7,8,9}.
const bandOf = d => Math.floor((d - 1) / 3);
const ALL_BANDS = 0b111;
const entropySpec = memo(dirStr => {
  const dirs = [...dirStr];
  return NFA.encodeSpec({
    startState: { phase: 'shape' },
    transition: (st, v) => {
      if (st.phase === 'pass') return { phase: 'pass' };
      if (st.phase === 'shape') {
        if (v === OFF) return { phase: 'pass' };
        let dirMask = 0, count = 0;
        for (let i = 0; i < dirs.length; i++) {
          if (NORMAL_USES[dirs[i]](v)) {
            dirMask |= (1 << i);
            count++;
          }
        }
        return count === 2 ? { phase: 'own', dirMask } : undefined;
      }
      if (st.phase === 'own') {
        return { phase: 'nbr', idx: 0, dirMask: st.dirMask, bands: 1 << bandOf(v) };
      }
      if (st.phase === 'nbr') {
        const used = (st.dirMask & (1 << st.idx)) !== 0;
        const bit = 1 << bandOf(v);
        if (used && (st.bands & bit) !== 0) return undefined;
        const bands = used ? (st.bands | bit) : st.bands;
        if (st.idx + 1 === dirs.length) {
          return bands === ALL_BANDS ? { phase: 'pass' } : undefined;
        }
        return { phase: 'nbr', idx: st.idx + 1, dirMask: st.dirMask, bands };
      }
      return undefined;
    },
    accept: st => st.phase === 'pass',
  }, geometry.numValues);
});

const internalCellRules = gridCells
  .filter(cell => !ENDPOINTS.has(cell))
  .flatMap(cell => {
    const entries = DIRS
      .map(([d, dr, dc]) => [d, graph.step(cell, dr, dc)])
      .filter(([, n]) => n !== null);
    const dirStr = entries.map(([d]) => d).join('');
    const nbrs = entries.map(([, n]) => n);
    return [
      new NFA(monoSpec(dirStr), 'mono', shape.at(cell), ...posLo.at(nbrs)),
      new NFA(entropySpec(dirStr), 'entropy', shape.at(cell), cell, ...nbrs),
    ];
  });

const posRules = [
  new Given(posHi.at(START), 1),
  new Given(posLo.at(START), 1),
  ...gridCells.map(cell =>
    new NFA(posDomainSpec, 'pos-domain', shape.at(cell), posHi.at(cell), posLo.at(cell))),
];

// Helper: |sum(groupA) - sum(groupB)| = diff.
const sumDiffEquals = (diff, groupA, groupB) => new Or([
  new Sum(diff, ...groupA, ...groupB.map(c => [c, -1])),
  new Sum(diff, ...groupB, ...groupA.map(c => [c, -1])),
]);

// Mountain Stages: disjoin over maximal vertical straight sections [rTop..rBot]
// passing strictly through the mountain cell.
const mountainRules = MOUNTAINS.map(cell => {
  const { row, col } = parseCellId(cell);
  const branches = [];
  for (let rTop = 1; rTop < row; rTop++) {
    for (let rBot = row + 1; rBot <= geometry.numRows; rBot++) {
      const topCell = makeCellId(rTop, col);
      const botCell = makeCellId(rBot, col);
      const midCells = [];
      for (let r = rTop + 1; r < rBot; r++) midCells.push(makeCellId(r, col));
      if (midCells.some(c => ENDPOINTS.has(c))) continue;
      const topAllowed = legalShapes(topCell).filter(s =>
        usesDir(topCell, 'D', s) && !usesDir(topCell, 'U', s));
      const botAllowed = legalShapes(botCell).filter(s =>
        usesDir(botCell, 'U', s) && !usesDir(botCell, 'D', s));
      if (!topAllowed.length || !botAllowed.length) continue;
      const len = rBot - rTop + 1;
      const above = [];
      for (let r = rTop; r < row; r++) above.push(makeCellId(r, col));
      const below = [];
      for (let r = row + 1; r <= rBot; r++) below.push(makeCellId(r, col));
      branches.push(new And([
        new Given(cell, len),
        new Given(shape.at(topCell), ...topAllowed),
        ...midCells.map(c => new Given(shape.at(c), VERT)),
        new Given(shape.at(botCell), ...botAllowed),
        sumDiffEquals(len, above, below),
      ]));
    }
  }
  return new Or(branches);
});

// Flat Stages: disjoin over maximal horizontal straight sections [cLeft..cRight]
// passing strictly through the flat road cell.
const flatRules = FLATS.map(cell => {
  const { row, col } = parseCellId(cell);
  const branches = [];
  for (let cLeft = 1; cLeft < col; cLeft++) {
    for (let cRight = col + 1; cRight <= geometry.numCols; cRight++) {
      const leftCell = makeCellId(row, cLeft);
      const rightCell = makeCellId(row, cRight);
      const midCells = [];
      for (let c = cLeft + 1; c < cRight; c++) midCells.push(makeCellId(row, c));
      if (midCells.some(c => ENDPOINTS.has(c))) continue;
      const leftAllowed = legalShapes(leftCell).filter(s =>
        usesDir(leftCell, 'R', s) && !usesDir(leftCell, 'L', s));
      const rightAllowed = legalShapes(rightCell).filter(s =>
        usesDir(rightCell, 'L', s) && !usesDir(rightCell, 'R', s));
      if (!leftAllowed.length || !rightAllowed.length) continue;
      const len = cRight - cLeft + 1;
      const left = [];
      for (let c = cLeft; c < col; c++) left.push(makeCellId(row, c));
      const right = [];
      for (let c = col + 1; c <= cRight; c++) right.push(makeCellId(row, c));
      branches.push(new And([
        new Given(cell, len),
        new Given(shape.at(leftCell), ...leftAllowed),
        ...midCells.map(c => new Given(shape.at(c), HORIZ)),
        new Given(shape.at(rightCell), ...rightAllowed),
        sumDiffEquals(len, left, right),
      ]));
    }
  }
  return new Or(branches);
});

// Chequered Flags: disjoin over turn orientation and equal stage length N >= 2,
// pinning maximality at both far stage ends and |sum(vStage) - sum(hStage)| = N.
const FLAG_TURNS = [
  [-1, -1, UL],
  [-1, 1, UR],
  [1, -1, DL],
  [1, 1, DR],
];
const flagRules = FLAGS.map(cell => {
  const { row, col } = parseCellId(cell);
  const branches = [];
  for (const [dr, dc, turnCode] of FLAG_TURNS) {
    const maxV = dr < 0 ? row : geometry.numRows - row + 1;
    const maxH = dc < 0 ? col : geometry.numCols - col + 1;
    const maxLen = Math.min(maxV, maxH);
    for (let len = 2; len <= maxLen; len++) {
      const vMid = [], hMid = [];
      for (let k = 1; k < len - 1; k++) {
        vMid.push(makeCellId(row + k * dr, col));
        hMid.push(makeCellId(row, col + k * dc));
      }
      if (vMid.some(c => ENDPOINTS.has(c)) || hMid.some(c => ENDPOINTS.has(c))) continue;
      const vEnd = makeCellId(row + (len - 1) * dr, col);
      const hEnd = makeCellId(row, col + (len - 1) * dc);
      const vBack = dr < 0 ? 'D' : 'U', vFwd = dr < 0 ? 'U' : 'D';
      const hBack = dc < 0 ? 'R' : 'L', hFwd = dc < 0 ? 'L' : 'R';
      const vEndAllowed = legalShapes(vEnd).filter(s =>
        usesDir(vEnd, vBack, s) && !usesDir(vEnd, vFwd, s));
      const hEndAllowed = legalShapes(hEnd).filter(s =>
        usesDir(hEnd, hBack, s) && !usesDir(hEnd, hFwd, s));
      if (!vEndAllowed.length || !hEndAllowed.length) continue;
      branches.push(new And([
        new Given(cell, len),
        new Given(shape.at(cell), turnCode),
        ...vMid.map(c => new Given(shape.at(c), VERT)),
        new Given(shape.at(vEnd), ...vEndAllowed),
        ...hMid.map(c => new Given(shape.at(c), HORIZ)),
        new Given(shape.at(hEnd), ...hEndAllowed),
        sumDiffEquals(len, [...vMid, vEnd], [...hMid, hEnd]),
      ]));
    }
  }
  return new Or(branches);
});

// Soigneurs: off the path, digit equals count of ON cells among surrounding 8.
const soigneurSpec = NFA.encodeSpec({
  startState: { phase: 'target' },
  transition: (st, v) => {
    if (st.phase === 'target') return { phase: 'count', target: v, count: 0 };
    const next = st.count + (v !== OFF ? 1 : 0);
    return next > st.target ? undefined : { phase: 'count', target: st.target, count: next };
  },
  accept: st => st.phase === 'count' && st.count === st.target,
}, geometry.numValues);

const kingOffsets = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];
const soigneurRules = SOIGNEURS.flatMap(cell => {
  const nbrs = kingOffsets
    .map(([dr, dc]) => graph.step(cell, dr, dc))
    .filter(Boolean);
  return [
    new Given(shape.at(cell), OFF),
    new NFA(soigneurSpec, 'soigneur', cell, ...shape.at(nbrs)),
  ];
});

return [
  gridShape,
  new Given('R1C2', 5),
  shape.toVar('shape'),
  posHi.toVar('posHi'),
  posLo.toVar('posLo'),
  ...shapeDomains,
  ...posRules,
  ...edgeAndStepRules,
  ...internalCellRules,
  ...mountainRules,
  ...flatRules,
  ...flagRules,
  ...soigneurRules,
];
