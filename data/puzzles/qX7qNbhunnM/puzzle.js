// Title: HohlenSTIL
// Author: Phistomefel
// Video: https://www.youtube.com/watch?v=qX7qNbhunnM
// Source: https://sudokupad.app/l0ffcltlz4

// Cave + LITS on a 10x10 grid (no Sudoku row/column/box rules):
// 1. Every cell is unshaded (cave) or shaded (wall). Unshaded cells form one
//    orthogonally connected cave; all shaded cells are orthogonally connected
//    to the grid edge.
// 2. Clue cells are unshaded and equal the count of visible unshaded cells in
//    the four orthogonal directions including themselves (shaded cells block).
// 3. The cave and each connected wall section are separate LITS regions, each
//    containing exactly one L/I/T/S tetromino.
// 4. No two tetrominoes of the same shape (up to rotation/reflection) share an
//    orthogonal edge; all tetromino cells form one orthogonally connected area;
//    no 2x2 area is completely covered in tetrominoes.
// 5. Answer entry: 3 in tetromino cells, 2 in non-tetromino shaded cells, 1 in
//    non-tetromino unshaded cells (clue cells keep their given clue digits).

const N = 10;
const shape = new Shape('10x10', 14, 'Raw');
const graph = cellGraph(shape);
const shadeGraph = cellGraph('12x12');

// Value codes (1..14).
const UNSHADED = 1;
const SHADED = 2;

const TET_NONE = 1;
const SHAPE_L = 2;
const SHAPE_I = 3;
const SHAPE_T = 4;
const SHAPE_S = 5;

const OFF_NONE = 1;
const OFF_ANCHOR = 2;

const INERT = 1;
const DIST_ZERO = 2;
const MOD1 = 10;
const MOD2 = 11;

// Givens: 13 numbered cave clues on the 10x10 board.
const CLUES = [
  [1, 7, 3], [1, 9, 3],
  [2, 2, 3], [2, 5, 7],
  [3, 6, 5],
  [4, 3, 5],
  [5, 1, 4],
  [6, 10, 3],
  [8, 1, 4], [8, 3, 8], [8, 10, 3],
  [10, 4, 5], [10, 9, 6],
];
const clueMap = new Map(CLUES.map(([r, c, v]) => [makeCellId(r, c), v]));

// Auxiliary overlays (100 board + 144 VS + 6x100 overlays = 844 search cells).
// VS is 12x12 with a pinned SHADED outer ring so wall edge-connectivity is a
// single ConnectedValues constraint alongside cave connectivity.
const vs = shadeGraph.makeOverlay('VS');
const vsVar = vs.toVar('cave/wall shading with border ring');
const vt = graph.makeOverlay('VT');
const vo = graph.makeOverlay('VO');
const vr = graph.makeOverlay('VR');
const vc = graph.makeOverlay('VC');
const vd1 = graph.makeOverlay('VD');
const vd2 = graph.makeOverlay('VE');

const vsAt = (r, c) => vsVar.cell(r + 1, c + 1);
const boardCell = (r, c) => makeCellId(r, c);
const allCoords = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) allCoords.push([r, c]);
}

// Enumerate all 18 oriented L/I/T/S tetrominoes normalized to reading-order
// anchor (0, 0), and collect the 12 non-anchor relative offsets (codes 3..14).
const BASE_TETROMINOES = [
  [SHAPE_L, [[0, 0], [1, 0], [2, 0], [2, 1]]],
  [SHAPE_I, [[0, 0], [0, 1], [0, 2], [0, 3]]],
  [SHAPE_T, [[0, 0], [0, 1], [0, 2], [1, 1]]],
  [SHAPE_S, [[0, 0], [0, 1], [1, 1], [1, 2]]],
];

const orientedShapes = [];
const seenShapeKeys = new Set();
for (const [type, cells] of BASE_TETROMINOES) {
  for (const flip of [1, -1]) {
    for (let rot = 0; rot < 4; rot++) {
      let pts = cells.map(([r, c]) => [r, c * flip]);
      for (let i = 0; i < rot; i++) pts = pts.map(([r, c]) => [c, -r]);
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const [r0, c0] = pts[0];
      const norm = pts.map(([r, c]) => [r - r0, c - c0]);
      const key = norm.map(([r, c]) => `${r},${c}`).join(';');
      if (!seenShapeKeys.has(key)) {
        seenShapeKeys.add(key);
        orientedShapes.push({ type, cells: norm });
      }
    }
  }
}

const offsetList = [];
const offsetIndex = new Map();
for (const sh of orientedShapes) {
  for (const [dr, dc] of sh.cells) {
    if (dr === 0 && dc === 0) continue;
    const key = `${dr},${dc}`;
    if (!offsetIndex.has(key)) {
      offsetIndex.set(key, -1);
      offsetList.push([dr, dc]);
    }
  }
}
offsetList.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const OFFSETS = offsetList.map(([dr, dc], idx) => {
  const obj = { dr, dc, idx, code: idx + 3 };
  offsetIndex.set(`${dr},${dc}`, obj);
  return obj;
});
const CODE_TO_DELTA = new Map([[OFF_ANCHOR, [0, 0]]]);
for (const o of OFFSETS) CODE_TO_DELTA.set(o.code, [o.dr, o.dc]);

for (const sh of orientedShapes) {
  let mask = 0;
  for (const [dr, dc] of sh.cells) {
    if (dr === 0 && dc === 0) continue;
    mask |= (1 << offsetIndex.get(`${dr},${dc}`).idx);
  }
  sh.offsetMask = mask;
}

const NON_ANCHOR_CODES = [OFF_NONE, ...OFFSETS.map(o => o.code)];

// Domains for main grid and all overlays.
// Stamp 1..3 over all non-clue cells (plus clue cells whose value is in 1..3)
// and pin each clue cell to its given digit.
const boardNonClueOrInRange = allCoords
  .filter(([r, c]) => !clueMap.has(boardCell(r, c)) || clueMap.get(boardCell(r, c)) <= 3)
  .map(([r, c]) => boardCell(r, c));
const boardGivens = [
  graph.makeReplicate(new Given('R1C1', 1, 2, 3), boardNonClueOrInRange),
  ...CLUES.map(([r, c, v]) => new Given(boardCell(r, c), v)),
];

const ringCells = [];
for (let r = 1; r <= N + 2; r++) {
  for (let c = 1; c <= N + 2; c++) {
    if (r === 1 || r === N + 2 || c === 1 || c === N + 2) {
      ringCells.push(vsVar.cell(r, c));
    }
  }
}
const innerClueVs = CLUES.map(([r, c]) => vsAt(r, c));

const vsDomains = [
  vs.makeReplicate(new Given(vsVar.cell(1, 1), UNSHADED, SHADED)),
  vs.makeReplicate(new Given(vsVar.cell(1, 1), SHADED), ringCells),
  vs.makeReplicate(new Given(vsVar.cell(1, 1), UNSHADED), innerClueVs),
];

const overlayDomains = [
  vt.makeReplicate(new Given(vt.at('R1C1'), TET_NONE, SHAPE_L, SHAPE_I, SHAPE_T, SHAPE_S)),
  vr.makeReplicate(new Given(vr.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11)),
  vc.makeReplicate(new Given(vc.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11)),
  vd1.makeReplicate(new Given(vd1.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11)),
  vd2.makeReplicate(new Given(vd2.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12)),
];

// Restrict VO(r, c) to OFF_NONE plus offsets whose anchor (r - dr, c - dc)
// lies inside the 10x10 board (and allow OFF_ANCHOR only where a tetromino fits).
const validOffsetsAt = (r, c) => OFFSETS.filter(o => {
  const rr = r + o.dr;
  const cc = c + o.dc;
  return rr >= 1 && rr <= N && cc >= 1 && cc <= N;
});
const canBeAnchorAt = (r, c) => {
  let availMask = 0;
  for (const o of validOffsetsAt(r, c)) availMask |= (1 << o.idx);
  return orientedShapes.some(sh => (sh.offsetMask & availMask) === sh.offsetMask);
};

const voDomains = allCoords.flatMap(([r, c]) => {
  const allowed = [OFF_NONE];
  if (canBeAnchorAt(r, c)) allowed.push(OFF_ANCHOR);
  for (const o of OFFSETS) {
    const ar = r - o.dr;
    const ac = c - o.dc;
    if (ar >= 1 && ar <= N && ac >= 1 && ac <= N && canBeAnchorAt(ar, ac)) {
      allowed.push(o.code);
    }
  }
  return allowed.length < 14 ? [new Given(vo.at(boardCell(r, c)), ...allowed)] : [];
});

// Rule 1: Cave connectivity and wall edge-connectivity on 12x12 VS.
const caveConnectivity = [
  new ConnectedValues('VS', UNSHADED),
  new ConnectedValues('VS', SHADED),
];

// Rule 2: Cave sightline counts via multi-segment NFA over non-empty rays of VS.
// State {count, blocked}: counts unshaded cells before the first shaded cell
// on each ray; SEGMENT_BREAK resets blocked for the next ray.
const sightlineSpecs = new Map();
const getSightlineSpec = (need) => {
  if (!sightlineSpecs.has(need)) {
    sightlineSpecs.set(need, NFA.encodeSpec({
      startState: { count: 0, blocked: false },
      transition: ({ count, blocked }, val) => {
        if (val === SEGMENT_BREAK) return { count, blocked: false };
        if (val === SHADED) return { count, blocked: true };
        if (val === UNSHADED) {
          if (blocked) return { count, blocked: true };
          if (count + 1 > need) return undefined;
          return { count: count + 1, blocked: false };
        }
        return undefined;
      },
      accept: ({ count }) => count === need,
    }, shape, { multiSegment: true }));
  }
  return sightlineSpecs.get(need);
};

const caveSightlines = CLUES.map(([r, c, target]) => {
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const rays = dirs.map(([dr, dc]) => {
    const ray = [];
    for (let rr = r + dr, cc = c + dc; rr >= 1 && rr <= N && cc >= 1 && cc <= N; rr += dr, cc += dc) {
      ray.push(vsAt(rr, cc));
    }
    return ray;
  }).filter(ray => ray.length > 0);
  return new NFA(getSightlineSpec(target - 1), `cave ${target}`, ...rays);
});

// Rule 3 & 4: Tetromino placement, exact shape, and no same-shape edge contact.
// Tie VT === TET_NONE iff VO === OFF_NONE per cell.
const vtVoTieKey = Pair.fnToKey((t, o) => (t === TET_NONE) === (o === OFF_NONE), shape);
const vtVoTies = allCoords.map(([r, c]) => {
  const id = boardCell(r, c);
  return new Pair(vtVoTieKey, 'tetromino membership tie', vt.at(id), vo.at(id));
});

// Per-cell anchor NFA over [VO(a), VT(a), ...inBoundsOffsets.map(o => VO(a + o))].
// If VO(a) === OFF_ANCHOR, the subset of neighbour offsets pointing to a must
// match one of the 18 L/I/T/S shapes with VT(a) equal to its shape class;
// otherwise no offset cell may point to a.
const anchorSpecCache = new Map();
const getAnchorSpec = (inBoundsOffsets) => {
  const sig = inBoundsOffsets.map(o => o.idx).join(',');
  if (!anchorSpecCache.has(sig)) {
    let availMask = 0;
    for (const o of inBoundsOffsets) availMask |= (1 << o.idx);
    const validShapes = orientedShapes.filter(sh => (sh.offsetMask & availMask) === sh.offsetMask);
    const spec = NFA.encodeSpec({
      startState: { phase: 'vo0' },
      transition: (state, val) => {
        if (state.phase === 'vo0') {
          if (val === OFF_ANCHOR) {
            if (validShapes.length === 0) return undefined;
            return { phase: 'vt' };
          }
          return { phase: 'not_vt' };
        }
        if (state.phase === 'not_vt') {
          return (val >= TET_NONE && val <= SHAPE_S) ? { phase: 'not', step: 0 } : undefined;
        }
        if (state.phase === 'vt') {
          if (val < SHAPE_L || val > SHAPE_S) return undefined;
          let mask = 0;
          for (let k = 0; k < validShapes.length; k++) {
            if (validShapes[k].type === val) mask |= (1 << k);
          }
          return mask !== 0 ? { phase: 'anc', step: 0, mask } : undefined;
        }
        if (state.phase === 'not') {
          if (state.step >= inBoundsOffsets.length) return undefined;
          if (val === inBoundsOffsets[state.step].code) return undefined;
          return { phase: 'not', step: state.step + 1 };
        }
        if (state.phase === 'anc') {
          if (state.step >= inBoundsOffsets.length) return undefined;
          const off = inBoundsOffsets[state.step];
          const hit = (val === off.code);
          let nextMask = 0;
          for (let k = 0; k < validShapes.length; k++) {
            if (!(state.mask & (1 << k))) continue;
            const inShape = (validShapes[k].offsetMask & (1 << off.idx)) !== 0;
            if (inShape === hit) nextMask |= (1 << k);
          }
          return nextMask !== 0 ? { phase: 'anc', step: state.step + 1, mask: nextMask } : undefined;
        }
        return undefined;
      },
      accept: (state) => (state.phase === 'not' || state.phase === 'anc') && state.step === inBoundsOffsets.length,
    }, shape);
    anchorSpecCache.set(sig, spec);
  }
  return anchorSpecCache.get(sig);
};

const tetrominoAnchors = allCoords.flatMap(([r, c]) => {
  const inBoundsOffsets = validOffsetsAt(r, c);
  if (inBoundsOffsets.length === 0) return [];
  const id = boardCell(r, c);
  const cells = [
    vo.at(id),
    vt.at(id),
    ...inBoundsOffsets.map(o => vo.at(boardCell(r + o.dr, c + o.dc))),
  ];
  return [new NFA(getAnchorSpec(inBoundsOffsets), 'tetromino anchor', cells)];
});

// Per-edge tetromino agreement NFA over [VO(u), VO(v), VS(u), VS(v), VT(u), VT(v)].
// When both endpoints are in tetrominoes:
// - same anchor => same shading (wholly inside one region) and same VT shape;
// - different anchors => different shading (different regions) and different VT shape.
const makeEdgeTetSpec = (dr, dc) => {
  const isSameAnchor = (voU, voV) => {
    const dU = CODE_TO_DELTA.get(voU);
    const dV = CODE_TO_DELTA.get(voV);
    return dU !== undefined && dV !== undefined &&
      dV[0] - dU[0] === dr && dV[1] - dU[1] === dc;
  };
  return NFA.encodeSpec({
    startState: { phase: 'voU' },
    transition: (state, val) => {
      if (state.phase === 'pass') {
        return state.rem > 0 ? { phase: 'pass', rem: state.rem - 1 } : undefined;
      }
      if (state.phase === 'voU') {
        if (val === OFF_NONE) return { phase: 'pass', rem: 5 };
        return val >= OFF_ANCHOR ? { phase: 'voV', voU: val } : undefined;
      }
      if (state.phase === 'voV') {
        if (val === OFF_NONE) return { phase: 'pass', rem: 4 };
        if (val < OFF_ANCHOR) return undefined;
        return { phase: 'vsU', same: isSameAnchor(state.voU, val) };
      }
      if (state.phase === 'vsU') {
        return (val === UNSHADED || val === SHADED)
          ? { phase: 'vsV', same: state.same, vsU: val }
          : undefined;
      }
      if (state.phase === 'vsV') {
        if (val !== UNSHADED && val !== SHADED) return undefined;
        return (val === state.vsU) === state.same
          ? { phase: 'vtU', same: state.same }
          : undefined;
      }
      if (state.phase === 'vtU') {
        return (val >= SHAPE_L && val <= SHAPE_S)
          ? { phase: 'vtV', same: state.same, vtU: val }
          : undefined;
      }
      if (state.phase === 'vtV') {
        if (val < SHAPE_L || val > SHAPE_S) return undefined;
        return (val === state.vtU) === state.same ? { phase: 'done' } : undefined;
      }
      return undefined;
    },
    accept: (state) => state.phase === 'done' || (state.phase === 'pass' && state.rem === 0),
  }, shape);
};

const horizTetSpec = makeEdgeTetSpec(0, 1);
const vertTetSpec = makeEdgeTetSpec(1, 0);

const edgeTetConstraints = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    const u = boardCell(r, c);
    if (c < N) {
      const v = boardCell(r, c + 1);
      edgeTetConstraints.push(new NFA(
        horizTetSpec, 'tetromino edge H',
        [vo.at(u), vo.at(v), vsAt(r, c), vsAt(r, c + 1), vt.at(u), vt.at(v)],
      ));
    }
    if (r < N) {
      const v = boardCell(r + 1, c);
      edgeTetConstraints.push(new NFA(
        vertTetSpec, 'tetromino edge V',
        [vo.at(u), vo.at(v), vsAt(r, c), vsAt(r + 1, c), vt.at(u), vt.at(v)],
      ));
    }
  }
}

// Rule 4: All tetrominoes form one connected area; no 2x2 fully covered.
const tetrominoGlobal = [
  new ConnectedValues('VT', [SHAPE_L, SHAPE_I, SHAPE_T, SHAPE_S]),
  vt.makeReplicate(
    new ContainAtLeast(TET_NONE, vt.at('R1C1'), vt.at('R1C2'), vt.at('R2C1'), vt.at('R2C2')),
    vt.at(allCoords.filter(([r, c]) => r < N && c < N).map(([r, c]) => boardCell(r, c))),
  ),
];

// Rule 3: Exactly one tetromino in the cave (exactly one unshaded anchor).
// Scans interleaved [VS(u), VO(u)] across all 100 cells, counting anchors in cave.
const caveAnchorSpec = NFA.encodeSpec({
  startState: { phase: 'vs', count: 0 },
  transition: (state, val) => {
    if (state.phase === 'vs') {
      return (val === UNSHADED || val === SHADED)
        ? { phase: 'vo', vs: val, count: state.count }
        : undefined;
    }
    const hit = (state.vs === UNSHADED && val === OFF_ANCHOR) ? 1 : 0;
    if (state.count + hit > 1) return undefined;
    return { phase: 'vs', count: state.count + hit };
  },
  accept: (state) => state.phase === 'vs' && state.count === 1,
}, shape);

const caveOneTetromino = [
  new NFA(
    caveAnchorSpec, 'one cave tetromino',
    allCoords.flatMap(([r, c]) => [vsAt(r, c), vo.at(boardCell(r, c))]),
  ),
];

// Rule 3: Exactly one tetromino in each wall section via canonical component
// identity (VR, VC = anchor coords) and modular BFS distance (VD1 mod 10, VD2 mod 11;
// lcm 110 > 100 cells, so distance never wraps and uniquely pins BFS distance).
const inertIffUnshadedKey = Pair.fnToKey((s, x) => (s === UNSHADED) === (x === INERT), shape);
const wallInertTies = allCoords.flatMap(([r, c]) => {
  const id = boardCell(r, c);
  const s = vsAt(r, c);
  return [
    new Pair(inertIffUnshadedKey, 'VR inert iff unshaded', s, vr.at(id)),
    new Pair(inertIffUnshadedKey, 'VC inert iff unshaded', s, vc.at(id)),
    new Pair(inertIffUnshadedKey, 'VD1 inert iff unshaded', s, vd1.at(id)),
    new Pair(inertIffUnshadedKey, 'VD2 inert iff unshaded', s, vd2.at(id)),
  ];
});

// Zero distance (VD1 === 2 && VD2 === 2) iff shaded tetromino anchor.
// Reads [VS(u), VO(u), VD1(u), VD2(u)].
const wallZeroSpec = NFA.encodeSpec({
  startState: { phase: 'vs' },
  transition: (state, val) => {
    if (state.phase === 'vs') {
      if (val === UNSHADED) return { phase: 'unshaded_vo' };
      if (val === SHADED) return { phase: 'shaded_vo' };
      return undefined;
    }
    if (state.phase === 'unshaded_vo') return { phase: 'unshaded_d1' };
    if (state.phase === 'unshaded_d1') return val === INERT ? { phase: 'unshaded_d2' } : undefined;
    if (state.phase === 'unshaded_d2') return val === INERT ? { phase: 'done' } : undefined;
    if (state.phase === 'shaded_vo') {
      return { phase: 'd1', isAnc: val === OFF_ANCHOR };
    }
    if (state.phase === 'd1') {
      if (val < DIST_ZERO || val >= DIST_ZERO + MOD1) return undefined;
      if (state.isAnc) return val === DIST_ZERO ? { phase: 'd2_anc' } : undefined;
      return { phase: 'd2_non', d1Zero: val === DIST_ZERO };
    }
    if (state.phase === 'd2_anc') return val === DIST_ZERO ? { phase: 'done' } : undefined;
    if (state.phase === 'd2_non') {
      if (val < DIST_ZERO || val >= DIST_ZERO + MOD2) return undefined;
      if (state.d1Zero && val === DIST_ZERO) return undefined;
      return { phase: 'done' };
    }
    return undefined;
  },
  accept: (state) => state.phase === 'done',
}, shape);

const wallZeroConstraints = allCoords.map(([r, c]) => {
  const id = boardCell(r, c);
  return new NFA(wallZeroSpec, 'wall anchor zero dist', [vsAt(r, c), vo.at(id), vd1.at(id), vd2.at(id)]);
});

// Every shaded anchor pins (VR, VC) to its own (row + 1, col + 1).
const wallAnchorRoots = allCoords.map(([r, c]) => {
  const id = boardCell(r, c);
  return new Or([
    new Given(vsAt(r, c), UNSHADED),
    new Given(vo.at(id), ...NON_ANCHOR_CODES),
    new And([new Given(vr.at(id), r + 1), new Given(vc.at(id), c + 1)]),
  ]);
});

// Adjacent shaded cells share the same root (VR, VC).
const sameIfActiveKey = Pair.fnToKey((a, b) => a === INERT || b === INERT || a === b, shape);
const horizOriginCells = allCoords.filter(([, c]) => c < N).map(([r, c]) => boardCell(r, c));
const vertOriginCells = allCoords.filter(([r]) => r < N).map(([r, c]) => boardCell(r, c));

const wallRootAgreement = [
  vr.makeReplicate(new Pair(sameIfActiveKey, 'same VR', vr.at('R1C1'), vr.at('R1C2')), vr.at(horizOriginCells)),
  vr.makeReplicate(new Pair(sameIfActiveKey, 'same VR', vr.at('R1C1'), vr.at('R2C1')), vr.at(vertOriginCells)),
  vc.makeReplicate(new Pair(sameIfActiveKey, 'same VC', vc.at('R1C1'), vc.at('R1C2')), vc.at(horizOriginCells)),
  vc.makeReplicate(new Pair(sameIfActiveKey, 'same VC', vc.at('R1C1'), vc.at('R2C1')), vc.at(vertOriginCells)),
];

// Adjacent shaded cells differ in BFS distance by -1, 0, or +1 in both moduli.
// Reads [VD1(u), VD2(u), VD1(v), VD2(v)].
const distEdgeSpec = NFA.encodeSpec({
  startState: { phase: 'd1u' },
  transition: (state, val) => {
    if (state.phase === 'd1u') {
      if (val === INERT) return { phase: 'pass', rem: 3 };
      if (val >= DIST_ZERO && val < DIST_ZERO + MOD1) return { phase: 'd2u', d1u: val - DIST_ZERO };
      return undefined;
    }
    if (state.phase === 'pass') {
      return state.rem > 0 ? { phase: 'pass', rem: state.rem - 1 } : undefined;
    }
    if (state.phase === 'd2u') {
      if (val >= DIST_ZERO && val < DIST_ZERO + MOD2) {
        return { phase: 'd1v', d1u: state.d1u, d2u: val - DIST_ZERO };
      }
      return undefined;
    }
    if (state.phase === 'd1v') {
      if (val === INERT) return { phase: 'pass', rem: 1 };
      if (val < DIST_ZERO || val >= DIST_ZERO + MOD1) return undefined;
      const diff1 = (state.d1u - (val - DIST_ZERO) + MOD1) % MOD1;
      let delta = null;
      if (diff1 === 0) delta = 0;
      else if (diff1 === 1) delta = 1;
      else if (diff1 === MOD1 - 1) delta = -1;
      else return undefined;
      return { phase: 'd2v', d2u: state.d2u, delta };
    }
    if (state.phase === 'd2v') {
      if (val < DIST_ZERO || val >= DIST_ZERO + MOD2) return undefined;
      const expected = (state.d2u - state.delta + MOD2) % MOD2;
      return (val - DIST_ZERO) === expected ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'done' || (state.phase === 'pass' && state.rem === 0),
}, shape);

const wallDistEdges = [
  ...horizOriginCells.map(u => {
    const { row, col } = parseCellId(u);
    const v = boardCell(row, col + 1);
    return new NFA(distEdgeSpec, 'wall dist edge', [vd1.at(u), vd2.at(u), vd1.at(v), vd2.at(v)]);
  }),
  ...vertOriginCells.map(u => {
    const { row, col } = parseCellId(u);
    const v = boardCell(row + 1, col);
    return new NFA(distEdgeSpec, 'wall dist edge', [vd1.at(u), vd2.at(u), vd1.at(v), vd2.at(v)]);
  }),
];

// Every non-anchor shaded cell has an orthogonal shaded neighbour at distance - 1.
const stepDown10Key = Pair.fnToKey(
  (a, b) => a >= DIST_ZERO && b >= DIST_ZERO && (b - DIST_ZERO) === (a - DIST_ZERO + MOD1 - 1) % MOD1,
  shape,
);
const stepDown11Key = Pair.fnToKey(
  (a, b) => a >= DIST_ZERO && b >= DIST_ZERO && (b - DIST_ZERO) === (a - DIST_ZERO + MOD2 - 1) % MOD2,
  shape,
);

const wallDistDescent = allCoords.map(([r, c]) => {
  const u = boardCell(r, c);
  const nbrs = [[-1, 0], [1, 0], [0, -1], [0, 1]]
    .map(([dr, dc]) => [r + dr, c + dc])
    .filter(([rr, cc]) => rr >= 1 && rr <= N && cc >= 1 && cc <= N)
    .map(([rr, cc]) => boardCell(rr, cc));
  return new Or([
    new Given(vd1.at(u), INERT),
    new And([new Given(vd1.at(u), DIST_ZERO), new Given(vd2.at(u), DIST_ZERO)]),
    ...nbrs.map(v => new And([
      new Pair(stepDown10Key, 'd1 step down', vd1.at(u), vd1.at(v)),
      new Pair(stepDown11Key, 'd2 step down', vd2.at(u), vd2.at(v)),
    ])),
  ]);
});

// Rule 5: Non-clue main-board cells encode 3 = tetromino, 2 = non-tetromino
// shaded, 1 = non-tetromino unshaded. Reads [VS(u), VT(u), u].
const boardEntrySpec = NFA.encodeSpec({
  startState: { phase: 'vs' },
  transition: (state, val) => {
    if (state.phase === 'vs') {
      return (val === UNSHADED || val === SHADED) ? { phase: 'vt', vs: val } : undefined;
    }
    if (state.phase === 'vt') {
      if (val < TET_NONE || val > SHAPE_S) return undefined;
      const expected = val !== TET_NONE ? 3 : (state.vs === SHADED ? 2 : 1);
      return { phase: 'board', expected };
    }
    if (state.phase === 'board') {
      return val === state.expected ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'done',
}, shape);

const boardEntries = allCoords
  .filter(([r, c]) => !clueMap.has(boardCell(r, c)))
  .map(([r, c]) => {
    const id = boardCell(r, c);
    return new NFA(boardEntrySpec, 'board answer entry', [vsAt(r, c), vt.at(id), id]);
  });

return [
  shape,
  vsVar,
  vt.toVar('tetromino shape'),
  vo.toVar('tetromino anchor offset'),
  vr.toVar('wall section anchor row'),
  vc.toVar('wall section anchor col'),
  vd1.toVar('wall BFS distance mod 10'),
  vd2.toVar('wall BFS distance mod 11'),
  ...boardGivens,
  ...vsDomains,
  ...overlayDomains,
  ...voDomains,
  ...caveConnectivity,
  ...caveSightlines,
  ...vtVoTies,
  ...tetrominoAnchors,
  ...edgeTetConstraints,
  ...tetrominoGlobal,
  ...caveOneTetromino,
  ...wallInertTies,
  ...wallZeroConstraints,
  ...wallAnchorRoots,
  ...wallRootAgreement,
  ...wallDistEdges,
  ...wallDistDescent,
  ...boardEntries,
];
