// Title: Loop Nurikabe
// Author: Jakhob and wooferzfg
// Video: https://www.youtube.com/watch?v=iYFKw2QuDgo
// Source: https://sudokupad.app/ay00mqlwli

// Partial encoding of Loop Nurikabe on an 18x18 grid with 4 cutout holes
// (56 non-playable cells, 268 playable cells) and 42 clues (20 numbered, 22 '?').
//
// Encoded rules:
// - Every playable cell is either water or land.
// - All water cells are orthogonally connected, and no 2x2 playable block is
//   entirely water.
// - Orthogonally connected land cells form islands that do not touch
//   orthogonally; every island contains exactly one clue, with size equal to
//   its clue number (or >= 1 for '?').
// - Exactly 21 clues are land (islands) and 21 are water (entailed by the loop
//   alternating between one-visit islands and one-clue water sections).
// - Undirected non-intersecting degree-2 loop shapes through playable cell
//   centres: every water clue lies on the loop, no loop edge connects two land
//   cells, and every island has exactly one cell on the loop.
//
// Omitted rules (blocked by MAX_SEARCH_CELLS = 1000 and MAX_NUM_VALUES = 16;
// 916/1000 search cells are already used by the 18x18 board, 18x18 VA island
// overlay, and 268-cell VL loop layer):
// - Single-loop connectivity (forbidding disjoint cycles / subtours).
// - Water-section clue rules along the loop (each water section visits exactly
//   one clue, and a numbered water clue gives the length of its water section).

const shape = new Shape('18x18', 16, 'Raw');
const graph = cellGraph(shape);
const va = graph.makeOverlay('VA');

// Board (L0) value codes:
// 1 = cutout hole, 2 = water, 3 = land belonging to a VA-layer clue,
// 4 = land belonging to a shape-enumerated small clue, 5..16 = 12 L0 '?' clues.
const HOLE = 1;
const WATER = 2;
const L1_LAND = 3;
const SMALL_LAND = 4;
const VA_OTHER = 1;

// Loop (VL) undirected shape codes: 1 = off-loop, 2..7 = the 6 degree-2 shapes.
const LOOP_OFF = 1;
const DIR_U = 1;
const DIR_R = 2;
const DIR_D = 4;
const DIR_L = 8;
const SHAPE_MASK = [
  0,
  0,               // 1: OFF
  DIR_L | DIR_R,   // 2: H
  DIR_U | DIR_D,   // 3: V
  DIR_U | DIR_R,   // 4: UR
  DIR_U | DIR_L,   // 5: UL
  DIR_D | DIR_R,   // 6: DR
  DIR_D | DIR_L,   // 7: DL
];

// Four cutout holes from the thick-bordered white-filled interior polygons.
const HOLE_COORDS = [
  // Top hole (16 cells)
  [3, 9], [3, 10],
  [4, 8], [4, 9], [4, 10], [4, 11],
  [5, 8], [5, 9], [5, 10], [5, 11],
  [6, 7], [6, 8], [6, 9], [6, 10], [6, 11],
  [7, 8],
  // Left hole (12 cells)
  [8, 4], [8, 5],
  [9, 3], [9, 4], [9, 5], [9, 6],
  [10, 3], [10, 4], [10, 5], [10, 6],
  [11, 4], [11, 5],
  // Right hole (12 cells)
  [8, 14], [8, 15],
  [9, 13], [9, 14], [9, 15], [9, 16],
  [10, 13], [10, 14], [10, 15], [10, 16],
  [11, 14], [11, 15],
  // Bottom hole (16 cells)
  [12, 11],
  [13, 8], [13, 9], [13, 10], [13, 11], [13, 12],
  [14, 8], [14, 9], [14, 10], [14, 11],
  [15, 8], [15, 9], [15, 10], [15, 11],
  [16, 9], [16, 10],
];

// 20 numbered givens from the grid cells.
const NUMBERED_CLUES = [
  [1, 15, 4], [4, 7, 3], [5, 3, 3], [5, 14, 3], [6, 2, 3],
  [6, 6, 2], [7, 9, 9], [7, 10, 1], [8, 11, 4], [9, 7, 6],
  [9, 9, 3], [10, 7, 4], [11, 2, 4], [12, 17, 10], [13, 17, 1],
  [15, 3, 13], [16, 17, 5], [17, 8, 4], [17, 13, 4], [18, 18, 5],
];

// 22 '?' clues from the text overlays.
const Q_CLUES = [
  [1, 5], [1, 9], [2, 4], [2, 14], [2, 18], [3, 5], [3, 12], [4, 16],
  [7, 17], [10, 8], [11, 13], [12, 2], [12, 4], [13, 3], [14, 7], [14, 13],
  [14, 18], [15, 2], [15, 16], [16, 6], [17, 4], [17, 14],
];

const coordKey = (r, c) => `${r},${c}`;
const idOf = (r, c) => makeCellId(r, c);
const holeSet = new Set(HOLE_COORDS.map(([r, c]) => coordKey(r, c)));

const playableCoords = [];
for (let r = 1; r <= 18; r++) {
  for (let c = 1; c <= 18; c++) {
    if (!holeSet.has(coordKey(r, c))) playableCoords.push([r, c]);
  }
}

const vlVar = new Var('L', 'loop', playableCoords.length);
const vlLocator = { parseCellId: id => ({ cellIndex: +id.slice(2) - 1 }) };
const playableIndex = new Map(
  playableCoords.map(([r, c], i) => [idOf(r, c), i])
);
const vlOf = (cellId) => vlVar.cell(playableIndex.get(cellId) + 1);

const cellOrder = id => {
  const { row, col } = parseCellId(id);
  return (row - 1) * 18 + (col - 1);
};
const sortByBoard = ids => [...ids].sort((a, b) => cellOrder(a) - cellOrder(b));
const replicateOn = (template, targets, origin, locator) => new Replicate(
  [template],
  Replicate.encodeTargetCells(targets, origin, locator),
  origin
);

const orthPlayableCoords = (r, c) => [
  [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1],
].filter(([nr, nc]) =>
  nr >= 1 && nr <= 18 && nc >= 1 && nc <= 18 && !holeSet.has(coordKey(nr, nc))
);

const allClues = [
  ...NUMBERED_CLUES.map(([r, c, v]) => ({ r, c, id: idOf(r, c), val: v })),
  ...Q_CLUES.map(([r, c]) => ({ r, c, id: idOf(r, c), val: null })),
];
const clueIdSet = new Set(allClues.map(cl => cl.id));
const nonCluePlayableIds = playableCoords
  .map(([r, c]) => idOf(r, c))
  .filter(id => !clueIdSet.has(id));

// Partition the 42 clues across three groups:
// - 15 small clues (all 14 of size <= 4, plus corner R18C18=5): shape-enumerated.
// - 15 VA-layer clues (5 remaining numbered clues + first 10 '?' clues): VA 2..16.
// - 12 L0-layer clues (remaining 12 '?' clues): L0 5..16 with interior hole parking.
const smallClues = allClues.filter(
  cl => cl.val !== null && (cl.val <= 4 || (cl.r === 18 && cl.c === 18))
);
const vaNumberedClues = allClues.filter(
  cl => cl.val !== null && !(cl.val <= 4 || (cl.r === 18 && cl.c === 18))
);
const qClueObjs = allClues.filter(cl => cl.val === null);
const vaClues = [...vaNumberedClues, ...qClueObjs.slice(0, 10)].map(
  (cl, i) => ({ ...cl, label: i + 2 })
);
const l0Clues = qClueObjs.slice(10).map(
  (cl, i) => ({ ...cl, label: i + 5 })
);

// Strictly interior hole cells (all 4 orthogonal neighbours are also holes)
// act as isolated water-mode parking cells for L0 clues' ConnectedValues labels.
const interiorHoleCoords = HOLE_COORDS.filter(([r, c]) =>
  [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
    .every(([nr, nc]) => holeSet.has(coordKey(nr, nc)))
);
const l0ParkingMap = new Map(
  l0Clues.map((cl, i) => [cl.id, idOf(interiorHoleCoords[i][0], interiorHoleCoords[i][1])])
);
const parkingHoleIdSet = new Set(l0ParkingMap.values());

// Enumerate all connected size-N playable shapes containing a small clue and
// avoiding every other clue cell.
const enumSmallShapes = (clue) => {
  const results = [];
  const seen = new Set();
  const dfs = (compIds, compSet, frontier) => {
    if (compIds.length === clue.val) {
      const key = [...compIds].sort().join(',');
      if (!seen.has(key)) {
        seen.add(key);
        results.push([...compIds]);
      }
      return;
    }
    const flist = [...frontier];
    for (let i = 0; i < flist.length; i++) {
      const nxtId = flist[i];
      const { row: nr, col: nc } = parseCellId(nxtId);
      const nextCompSet = new Set(compSet);
      nextCompSet.add(nxtId);
      const nextFrontier = new Set(flist.slice(i + 1));
      for (const [ar, ac] of orthPlayableCoords(nr, nc)) {
        const aid = idOf(ar, ac);
        if (!nextCompSet.has(aid) && !frontier.has(aid) && !clueIdSet.has(aid)) {
          nextFrontier.add(aid);
        }
      }
      dfs([...compIds, nxtId], nextCompSet, nextFrontier);
    }
  };
  const initFront = new Set();
  for (const [ar, ac] of orthPlayableCoords(clue.r, clue.c)) {
    const aid = idOf(ar, ac);
    if (!clueIdSet.has(aid)) initFront.add(aid);
  }
  dfs([clue.id], new Set([clue.id]), initFront);
  return results;
};

const smallClueShapes = smallClues.map(cl => ({
  clue: cl,
  shapes: enumSmallShapes(cl),
}));
const smallReachableNonClueSet = new Set(
  smallClueShapes.flatMap(({ shapes }) =>
    shapes.flat().filter(id => !clueIdSet.has(id))
  )
);
const smallReachableNonClueIds = nonCluePlayableIds.filter(
  id => smallReachableNonClueSet.has(id)
);

// BFS reachability within (val - 1) non-clue steps for the 5 numbered VA clues.
const bfsReachableNonClue = (clue) => {
  const dist = new Map([[clue.id, 0]]);
  const queue = [[clue.r, clue.c, 0]];
  const out = [];
  for (let qi = 0; qi < queue.length; qi++) {
    const [r, c, d] = queue[qi];
    if (d === clue.val - 1) continue;
    for (const [nr, nc] of orthPlayableCoords(r, c)) {
      const nid = idOf(nr, nc);
      if (dist.has(nid) || clueIdSet.has(nid)) continue;
      dist.set(nid, d + 1);
      out.push(nid);
      queue.push([nr, nc, d + 1]);
    }
  }
  return out;
};

const vaReachMap = new Map(
  vaClues.map(cl => [
    cl.id,
    cl.val !== null ? bfsReachableNonClue(cl) : nonCluePlayableIds,
  ])
);
const vaReachSetMap = new Map(
  vaClues.map(cl => [cl.id, new Set(vaReachMap.get(cl.id))])
);

// --- Shared NFA specs and Pair keys ---

// Accepts any 4-cell 2x2 block not wholly WATER; state tracks allWaterSoFar.
const noAllWaterSpec = NFA.encodeSpec({
  startState: { allWater: true },
  transition: ({ allWater }, v) => ({ allWater: allWater && v === WATER }),
  accept: ({ allWater }) => !allWater,
}, shape);

// Orthogonal land separation on L0: adjacent playable land cells share L0 value.
const sameL0LandKey = Pair.fnToKey(
  (a, b) => a === WATER || b === WATER || a === b,
  shape
);

// Orthogonal land separation on VA: on [u, va(u), v, va(v)], if L0(u)=L0(v)=L1_LAND
// then VA(u)=VA(v). Phase tracks step 0..3 and records u's L0/VA when L1_LAND.
const sameVaLandSpec = NFA.encodeSpec({
  startState: { step: 0, label: 0 },
  transition: ({ step, label }, v) => {
    if (step === 0) return { step: 1, label: v === L1_LAND ? -1 : 0 };
    if (step === 1) return { step: 2, label: label === -1 ? v : 0 };
    if (step === 2) return { step: 3, label: (label > 0 && v === L1_LAND) ? label : 0 };
    if (step === 3) {
      if (label > 0 && v !== label) return undefined;
      return { step: 4, label: 0 };
    }
    return undefined;
  },
  accept: ({ step }) => step === 4,
}, shape);

// Accepts a list of VL cells iff exactly one cell is on-loop (> LOOP_OFF).
const oneLoopCellSpec = NFA.encodeSpec({
  startState: { hits: 0 },
  transition: ({ hits }, v) => {
    const next = hits + (v > LOOP_OFF ? 1 : 0);
    return next <= 1 ? { hits: next } : undefined;
  },
  accept: ({ hits }) => hits === 1,
}, shape);

// Counts land clues among the 42 clues; accepts iff exactly 21 are land (>= 3).
const exactly21IslandsSpec = NFA.encodeSpec({
  startState: { count: 0 },
  transition: ({ count }, v) => {
    const next = count + (v >= L1_LAND ? 1 : 0);
    return next <= 21 ? { count: next } : undefined;
  },
  accept: ({ count }) => count === 21,
}, shape);

// Ensures zero unclaimed SMALL_LAND cells: reads the 13 small clues with val >= 2
// to accumulate budget = sum(val - 1 for active land clues), then decrements
// once per SMALL_LAND non-clue reachable cell and accepts iff budget === 0.
const smallBudgetClues = smallClues.filter(cl => cl.val >= 2);
const smallBudgetExtras = smallBudgetClues.map(cl => cl.val - 1);
const smallLandBudgetSpec = NFA.encodeSpec({
  startState: { phase: 'clue', idx: 0, budget: 0 },
  transition: ({ phase, idx, budget }, v) => {
    if (phase === 'clue') {
      const nextBudget = budget + (v === SMALL_LAND ? smallBudgetExtras[idx] : 0);
      if (idx + 1 < smallBudgetExtras.length) {
        return { phase: 'clue', idx: idx + 1, budget: nextBudget };
      }
      return { phase: 'scan', idx: 0, budget: nextBudget };
    }
    if (v === SMALL_LAND) {
      return budget > 0 ? { phase: 'scan', idx: 0, budget: budget - 1 } : undefined;
    }
    return { phase: 'scan', idx: 0, budget };
  },
  accept: ({ phase, budget }) => phase === 'scan' && budget === 0,
}, shape);

// Numbered VA clue exact size: reads [L0(clue), VA(r1), VA(r2), ...];
// target is 0 when WATER, (val - 1) when L1_LAND, decremented on VA === label.
const makeVaSizeSpec = (val, label) => NFA.encodeSpec({
  startState: { phase: 'head', rem: 0 },
  transition: ({ phase, rem }, v) => {
    if (phase === 'head') {
      if (v === WATER) return { phase: 'scan', rem: 0 };
      if (v === L1_LAND) return { phase: 'scan', rem: val - 1 };
      return undefined;
    }
    if (v === label) {
      return rem > 0 ? { phase: 'scan', rem: rem - 1 } : undefined;
    }
    return { phase: 'scan', rem };
  },
  accept: ({ phase, rem }) => phase === 'scan' && rem === 0,
}, shape);

// Island single-visit loop scan: reads [L0(clue), VL(clue), label(x1), VL(x1), ...].
// Skips when clue is WATER; when clue holds landCode, counts cells matching
// targetLabel whose VL > LOOP_OFF and accepts iff count === 1.
const makeIslandVisitSpec = (landCode, targetLabel) => NFA.encodeSpec({
  startState: { phase: 'head', hits: 0 },
  transition: ({ phase, hits }, v) => {
    if (phase === 'head') {
      if (v === WATER) return { phase: 'skip', hits: 0 };
      if (v === landCode) return { phase: 'vl_head', hits: 0 };
      return undefined;
    }
    if (phase === 'skip') return { phase: 'skip', hits: 0 };
    if (phase === 'vl_head') {
      return { phase: 'read_lbl', hits: v > LOOP_OFF ? 1 : 0 };
    }
    if (phase === 'read_lbl') {
      return { phase: v === targetLabel ? 'vl_hit' : 'vl_miss', hits };
    }
    if (phase === 'vl_hit') {
      const next = hits + (v > LOOP_OFF ? 1 : 0);
      return next <= 1 ? { phase: 'read_lbl', hits: next } : undefined;
    }
    if (phase === 'vl_miss') {
      return { phase: 'read_lbl', hits };
    }
    return undefined;
  },
  accept: ({ phase, hits }) =>
    phase === 'skip' || (phase === 'read_lbl' && hits === 1),
}, shape);

// Loop edge agreement across horizontal (u left of v) and vertical (u above v) edges.
const loopAgreeHKey = Pair.fnToKey(
  (a, b) => a <= 7 && b <= 7 &&
    Boolean(SHAPE_MASK[a] & DIR_R) === Boolean(SHAPE_MASK[b] & DIR_L),
  shape
);
const loopAgreeVKey = Pair.fnToKey(
  (a, b) => a <= 7 && b <= 7 &&
    Boolean(SHAPE_MASK[a] & DIR_D) === Boolean(SHAPE_MASK[b] & DIR_U),
  shape
);

// Forbids a loop edge connecting two land cells on [L0(u), VL(u), L0(v)].
const makeNoLandLandEdgeSpec = (dirBit) => NFA.encodeSpec({
  startState: { step: 0, landU: 0, edge: 0 },
  transition: ({ step, landU, edge }, v) => {
    if (step === 0) return { step: 1, landU: v >= L1_LAND ? 1 : 0, edge: 0 };
    if (step === 1) {
      const usesEdge = (v <= 7 && Boolean(SHAPE_MASK[v] & dirBit)) ? 1 : 0;
      return { step: 2, landU, edge: usesEdge };
    }
    if (step === 2) {
      if (landU && edge && v >= L1_LAND) return undefined;
      return { step: 3, landU: 0, edge: 0 };
    }
    return undefined;
  },
  accept: ({ step }) => step === 3,
}, shape);
const noLandLandHSpec = makeNoLandLandEdgeSpec(DIR_R);
const noLandLandVSpec = makeNoLandLandEdgeSpec(DIR_D);

// --- Constraint groups ---

// 1. Cutout holes, VA_OTHER pins (holes + L0 clues + small clues), and L0 parking pairs.
const fixedHoleIds = sortByBoard(
  HOLE_COORDS.map(([r, c]) => idOf(r, c)).filter(id => !parkingHoleIdSet.has(id))
);
const vaOtherIds = sortByBoard([
  ...HOLE_COORDS.map(([r, c]) => idOf(r, c)),
  ...l0Clues.map(cl => cl.id),
  ...smallClues.map(cl => cl.id),
]);
const vaOtherCells = va.at(vaOtherIds);

const holeConstraints = [
  replicateOn(new Given(fixedHoleIds[0], HOLE), fixedHoleIds, fixedHoleIds[0], graph),
  replicateOn(new Given(vaOtherCells[0], VA_OTHER), vaOtherCells, vaOtherCells[0], va),
];

const l0ParkingConstraints = l0Clues.map(cl => {
  const parkId = l0ParkingMap.get(cl.id);
  const key = Pair.fnToKey(
    (b, h) => (b === cl.label && h === HOLE) || (b === WATER && h === cl.label),
    shape
  );
  return new Pair(key, `L0 clue ${cl.id} park`, cl.id, parkId);
});

// 2. VA clue pins and neighbour water-blockers (forbidding label leak when water).
const vaClueConstraints = vaClues.flatMap(cl => {
  const blockerKey = Pair.fnToKey(
    (b, a) => (b === WATER || b === L1_LAND) && (b !== WATER || a !== cl.label),
    shape
  );
  const nbBlockers = orthPlayableCoords(cl.r, cl.c)
    .map(([nr, nc]) => idOf(nr, nc))
    .filter(nid => !clueIdSet.has(nid))
    .map(nid => new Pair(blockerKey, `VA clue ${cl.id} water block`, cl.id, va.at(nid)));
  return [
    new Given(va.at(cl.id), cl.label),
    ...nbBlockers,
  ];
});

// 3. Non-clue playable cell L0<->VA coupling & reachability domain restrictions.
const nonCluePairKeyCache = new Map();
const nonClueLinkConstraints = nonCluePlayableIds.map(id => {
  const canSmall = smallReachableNonClueSet.has(id);
  const forbiddenVa = vaNumberedClues
    .filter(cl => !vaReachSetMap.get(cl.id).has(id))
    .map(cl => vaClues.find(vc => vc.id === cl.id).label);
  const cacheKey = `${canSmall ? 1 : 0}:${forbiddenVa.join(',')}`;
  if (!nonCluePairKeyCache.has(cacheKey)) {
    const forbSet = new Set(forbiddenVa);
    nonCluePairKeyCache.set(
      cacheKey,
      Pair.fnToKey(
        (b, a) => b >= WATER &&
          (canSmall || b !== SMALL_LAND) &&
          ((b === L1_LAND) === (a >= 2)) &&
          !forbSet.has(a),
        shape
      )
    );
  }
  return new Pair(nonCluePairKeyCache.get(cacheKey), 'non-clue L0-VA link', id, va.at(id));
});

// 4. Water connectivity & no 2x2 water.
const waterConnected = new ConnectedValues('', [WATER]);
const no2x2Origins = [];
for (let r = 1; r <= 17; r++) {
  for (let c = 1; c <= 17; c++) {
    const sq = [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]];
    if (sq.every(([sr, sc]) => !holeSet.has(coordKey(sr, sc)))) {
      no2x2Origins.push(idOf(r, c));
    }
  }
}
const { row: sqR0, col: sqC0 } = parseCellId(no2x2Origins[0]);
const no2x2WaterConstraints = [
  replicateOn(
    new NFA(
      noAllWaterSpec,
      'no 2x2 water',
      [idOf(sqR0, sqC0), idOf(sqR0, sqC0 + 1), idOf(sqR0 + 1, sqC0), idOf(sqR0 + 1, sqC0 + 1)]
    ),
    no2x2Origins,
    no2x2Origins[0],
    graph
  ),
];

// 5. Island connectivity (ConnectedValues) & orthogonal separation.
const islandConnectedConstraints = [
  ...l0Clues.map(cl => new ConnectedValues('', [cl.label])),
  ...vaClues.map(cl => new ConnectedValues('VA', [cl.label])),
];

const orthogonalEdgesH = [];
const orthogonalEdgesV = [];
for (const [r, c] of playableCoords) {
  if (c < 18 && !holeSet.has(coordKey(r, c + 1))) {
    orthogonalEdgesH.push([idOf(r, c), idOf(r, c + 1)]);
  }
  if (r < 18 && !holeSet.has(coordKey(r + 1, c))) {
    orthogonalEdgesV.push([idOf(r, c), idOf(r + 1, c)]);
  }
}
const allOrthogonalEdges = [...orthogonalEdgesH, ...orthogonalEdgesV];

const islandSeparationConstraints = [
  replicateOn(
    new Pair(sameL0LandKey, 'same L0 island', orthogonalEdgesH[0][0], orthogonalEdgesH[0][1]),
    orthogonalEdgesH.map(([u]) => u),
    orthogonalEdgesH[0][0],
    graph
  ),
  replicateOn(
    new Pair(sameL0LandKey, 'same L0 island', orthogonalEdgesV[0][0], orthogonalEdgesV[0][1]),
    orthogonalEdgesV.map(([u]) => u),
    orthogonalEdgesV[0][0],
    graph
  ),
  ...allOrthogonalEdges.map(([u, v]) =>
    new NFA(sameVaLandSpec, 'same VA island', [u, va.at(u), v, va.at(v)])
  ),
];

// 6. Small clue shape disjunctions (water OR connected size-N shape + moat + 1 loop cell)
// and unclaimed SMALL_LAND elimination.
const smallClueOrConstraints = smallClueShapes.map(({ clue, shapes }) => {
  const shapeBranches = shapes.map(compIds => {
    const compSet = new Set(compIds);
    const moatSet = new Set();
    for (const cid of compIds) {
      const { row, col } = parseCellId(cid);
      for (const [nr, nc] of orthPlayableCoords(row, col)) {
        const nid = idOf(nr, nc);
        if (!compSet.has(nid)) moatSet.add(nid);
      }
    }
    return new And([
      ...compIds.map(cid => new Given(cid, SMALL_LAND)),
      ...[...moatSet].map(mid => new Given(mid, WATER)),
      new NFA(oneLoopCellSpec, 'small island 1 loop cell', compIds.map(vlOf)),
    ]);
  });
  return new Or([new Given(clue.id, WATER), ...shapeBranches]);
});

const smallLandBudgetConstraint = new NFA(
  smallLandBudgetSpec,
  'no unclaimed small land',
  [...smallBudgetClues.map(cl => cl.id), ...smallReachableNonClueIds]
);

// 7. Exact island sizes for the 5 numbered VA clues & exact 21-island count.
const vaSizeConstraints = vaClues
  .filter(cl => cl.val !== null)
  .map(cl => new NFA(
    makeVaSizeSpec(cl.val, cl.label),
    `VA clue ${cl.id} size ${cl.val}`,
    [cl.id, ...va.at(vaReachMap.get(cl.id))]
  ));

const islandCountConstraint = new NFA(
  exactly21IslandsSpec,
  '21 land clues',
  allClues.map(cl => cl.id)
);

// 8. Loop cell domains (respecting outer border and holes), water clues on loop,
// edge agreement, no land-land loop edges, and 1 loop cell per L0/VA island.
const cellLoopKeyCache = new Map();
const cellLoopDomainConstraints = playableCoords.map(([r, c]) => {
  const id = idOf(r, c);
  let avail = 0;
  if (r > 1 && !holeSet.has(coordKey(r - 1, c))) avail |= DIR_U;
  if (c < 18 && !holeSet.has(coordKey(r, c + 1))) avail |= DIR_R;
  if (r < 18 && !holeSet.has(coordKey(r + 1, c))) avail |= DIR_D;
  if (c > 1 && !holeSet.has(coordKey(r, c - 1))) avail |= DIR_L;

  const clueObj = allClues.find(cl => cl.id === id);
  let role = 'plain';
  let landAllowed = null;
  if (clueObj) {
    if (smallClues.some(s => s.id === id)) {
      role = 'small';
      landAllowed = SMALL_LAND;
    } else if (vaClues.some(v => v.id === id)) {
      role = 'va';
      landAllowed = L1_LAND;
    } else {
      const l0Obj = l0Clues.find(x => x.id === id);
      role = `l0_${l0Obj.label}`;
      landAllowed = l0Obj.label;
    }
  }
  const cacheKey = `${avail}:${role}`;
  if (!cellLoopKeyCache.has(cacheKey)) {
    cellLoopKeyCache.set(
      cacheKey,
      Pair.fnToKey((b, l) => {
        if (l > 7 || (SHAPE_MASK[l] & ~avail) !== 0) return false;
        if (landAllowed !== null) {
          if (b !== WATER && b !== landAllowed) return false;
          if (b === WATER && l === LOOP_OFF) return false;
        }
        return true;
      }, shape)
    );
  }
  return new Pair(cellLoopKeyCache.get(cacheKey), 'cell loop domain', id, vlOf(id));
});

// Group VL loop-agreement edges by their 2D (dr, dc) offset in the 18-column
// VL layout so every constant-offset group can use Replicate safely.
const replicateVlPairs = (edges, key, name) => {
  const byDelta = new Map();
  for (const [u, v] of edges) {
    const iu = playableIndex.get(u);
    const iv = playableIndex.get(v);
    const dr = Math.floor(iv / 18) - Math.floor(iu / 18);
    const dc = (iv % 18) - (iu % 18);
    const dKey = `${dr},${dc}`;
    if (!byDelta.has(dKey)) byDelta.set(dKey, []);
    byDelta.get(dKey).push([u, v]);
  }
  return [...byDelta.values()].flatMap(group => {
    const [u0, v0] = group[0];
    const dr = Math.floor(playableIndex.get(v0) / 18) - Math.floor(playableIndex.get(u0) / 18);
    const dc = (playableIndex.get(v0) % 18) - (playableIndex.get(u0) % 18);
    // Avoid Replicate across negative column shifts or onto the partial final row
    // where graph.traverse(target, dr, dc) steps through out-of-bounds intermediate cells.
    const safeForReplicate = group.length >= 4 && dc >= 0 && group.every(([u]) => {
      const iu = playableIndex.get(u);
      const r = Math.floor(iu / 18);
      const c = iu % 18;
      return (r + dr) * 18 + c < playableCoords.length && (r + dr) * 18 + (c + dc) < playableCoords.length;
    });
    if (safeForReplicate) {
      return [replicateOn(
        new Pair(key, name, vlOf(u0), vlOf(v0)),
        group.map(([u]) => vlOf(u)),
        vlOf(u0),
        vlLocator
      )];
    }
    return group.map(([u, v]) => new Pair(key, name, vlOf(u), vlOf(v)));
  });
};

const loopEdgeConstraints = [
  ...replicateVlPairs(orthogonalEdgesH, loopAgreeHKey, 'loop agree H'),
  ...replicateVlPairs(orthogonalEdgesV, loopAgreeVKey, 'loop agree V'),
  ...orthogonalEdgesH.map(([u, v]) =>
    new NFA(noLandLandHSpec, 'no land-land loop edge H', [u, vlOf(u), v])
  ),
  ...orthogonalEdgesV.map(([u, v]) =>
    new NFA(noLandLandVSpec, 'no land-land loop edge V', [u, vlOf(u), v])
  ),
];

const l0IslandVisitConstraints = l0Clues.map(cl => new NFA(
  makeIslandVisitSpec(cl.label, cl.label),
  `L0 island ${cl.id} 1 loop cell`,
  [cl.id, vlOf(cl.id), ...nonCluePlayableIds.flatMap(id => [id, vlOf(id)])]
));

const vaIslandVisitConstraints = vaClues.map(cl => new NFA(
  makeIslandVisitSpec(L1_LAND, cl.label),
  `VA island ${cl.id} 1 loop cell`,
  [cl.id, vlOf(cl.id), ...vaReachMap.get(cl.id).flatMap(id => [va.at(id), vlOf(id)])]
));

return [
  shape,
  va.toVar('islands'),
  vlVar,
  ...holeConstraints,
  ...l0ParkingConstraints,
  ...vaClueConstraints,
  ...nonClueLinkConstraints,
  waterConnected,
  ...no2x2WaterConstraints,
  ...islandConnectedConstraints,
  ...islandSeparationConstraints,
  ...smallClueOrConstraints,
  smallLandBudgetConstraint,
  ...vaSizeConstraints,
  islandCountConstraint,
  ...cellLoopDomainConstraints,
  ...loopEdgeConstraints,
  ...l0IslandVisitConstraints,
  ...vaIslandVisitConstraints,
];
