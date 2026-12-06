// Title: Kurotto (Aqre)
// Author: KNT
// Video: https://www.youtube.com/watch?v=DaF0fTnmftg
// Source: https://sudokupad.app/en96i1su3o?setting-conflictchecker=0

// Kurotto (Aqre) on an 18x15 pure-shading grid (no Sudoku rules).
// Rules encoded below:
//   R1. Shade some cells (0 = unshaded / 'A', 1 = shaded / 'B').
//   R2. All unshaded cells form a single orthogonally connected region.
//   R3. No run of 4 or more consecutive shaded or unshaded cells horizontally
//       or vertically anywhere in the grid.
//   R4. Every cell containing a number, '?', or '??' is unshaded.
//   R5. Each clue's value equals the total count of shaded cells in all
//       orthogonally connected shaded groups sharing an edge with that clue.
//       '?' is a single-digit number (0-9); '??' is a double-digit number (10-99).
// Nothing is omitted.
//
// Encoding strategy for R5 within the 1000-cell search budget:
// For any clue c, let S(c) = {c} union all shaded groups touching c. Then S(c)
// is a single orthogonally connected region of size count(c) + 1, closed under
// shaded adjacency. Two clues c1, c2 can only share a shaded cell if their
// Manhattan distance is at most min(maxK1, maxK2) + 1. Partitioning the 21
// clues across two whole-grid 16-value Var layers (VA, VB) plus one 4x5 patch
// (VC for R17C13=2) yields at most 16 simultaneously-reachable clue subsets per
// layer (830 search cells total). Each layer cell holds the unique code of the
// subset of its layer's clues whose S(c) contains that cell (0 = none), so
// every Var value is uniquely determined by the shading.

const shape = new Shape('18x15', '0-15', 'Raw');
const graph = cellGraph(shape);
const gridCells = graph.cells();

const UNSHADED = 0;
const SHADED = 1;

// The 21 Kurotto clues from the drawn grid: 16 numbered givens, 3 '?' givens
// (0-9), and 2 '??' text overlays at R1C11 and R7C2 (10-99).
const CLUES = [
  { r: 1,  c: 7,  minK: 4,  maxK: 4  }, // 0:  R1C7 = 4
  { r: 2,  c: 5,  minK: 7,  maxK: 7  }, // 1:  R2C5 = 7
  { r: 6,  c: 3,  minK: 2,  maxK: 2  }, // 2:  R6C3 = 2
  { r: 8,  c: 9,  minK: 5,  maxK: 5  }, // 3:  R8C9 = 5
  { r: 8,  c: 14, minK: 3,  maxK: 3  }, // 4:  R8C14 = 3
  { r: 9,  c: 11, minK: 8,  maxK: 8  }, // 5:  R9C11 = 8
  { r: 10, c: 12, minK: 8,  maxK: 8  }, // 6:  R10C12 = 8
  { r: 13, c: 3,  minK: 2,  maxK: 2  }, // 7:  R13C3 = 2
  { r: 13, c: 5,  minK: 3,  maxK: 3  }, // 8:  R13C5 = 3
  { r: 13, c: 11, minK: 1,  maxK: 1  }, // 9:  R13C11 = 1
  { r: 14, c: 13, minK: 5,  maxK: 5  }, // 10: R14C13 = 5
  { r: 15, c: 3,  minK: 5,  maxK: 5  }, // 11: R15C3 = 5
  { r: 15, c: 5,  minK: 8,  maxK: 8  }, // 12: R15C5 = 8
  { r: 17, c: 13, minK: 2,  maxK: 2  }, // 13: R17C13 = 2
  { r: 18, c: 7,  minK: 4,  maxK: 4  }, // 14: R18C7 = 4
  { r: 18, c: 14, minK: 6,  maxK: 6  }, // 15: R18C14 = 6
  { r: 2,  c: 10, minK: 0,  maxK: 9  }, // 16: R2C10 = ?
  { r: 7,  c: 12, minK: 0,  maxK: 9  }, // 17: R7C12 = ?
  { r: 16, c: 10, minK: 0,  maxK: 9  }, // 18: R16C10 = ?
  { r: 1,  c: 11, minK: 10, maxK: 99 }, // 19: R1C11 = ??
  { r: 7,  c: 2,  minK: 10, maxK: 99 }, // 20: R7C2 = ??
].map(cl => ({ ...cl, cell: makeCellId(cl.r, cl.c) }));

const clueSet = new Set(CLUES.map(cl => cl.cell));
const dist = (r1, c1, r2, c2) => Math.abs(r1 - r2) + Math.abs(c1 - c2);

// Partition of the 21 clues into 3 layers so each layer needs <= 16 subset codes
// and total search cells = 270 (board) + 270 (VA) + 270 (VB) + 20 (VC) = 830.
const LAYER_DEFS = [
  { id: 'A', rMin: 1, rMax: 18, cMin: 1, cMax: 15, clueIds: [0, 1, 2, 5, 8, 9, 10, 11, 14, 15, 17] },
  { id: 'B', rMin: 1, rMax: 18, cMin: 1, cMax: 15, clueIds: [3, 4, 6, 7, 12, 16, 18, 19, 20] },
  { id: 'C', rMin: 15, rMax: 18, cMin: 11, cMax: 15, clueIds: [13] },
];

// R3: Reject any run of 4 consecutive equal shading values along a line.
// States track { val: last value (-1 at start), run: current run length 0..3 }.
const noFourRunSpec = NFA.encodeSpec({
  startState: { val: -1, run: 0 },
  transition: ({ val, run }, v) => {
    if (v !== UNSHADED && v !== SHADED) return undefined;
    const nextRun = v === val ? run + 1 : 1;
    return nextRun >= 4 ? undefined : { val: v, run: nextRun };
  },
  accept: () => true,
}, shape);

// Non-clue edge sync over [shade(u), layer(u), shade(v), layer(v)]:
// unshaded cells carry layer code 0, and two adjacent shaded cells carry equal
// layer codes (closure of S(c) under shaded adjacency).
// States track { step: 0..4, req: carried code (-1 means v unconstrained) }.
const edgeSyncSpec = NFA.encodeSpec({
  startState: { step: 0, req: 0 },
  transition: ({ step, req }, v) => {
    if (step === 0) {
      if (v !== UNSHADED && v !== SHADED) return undefined;
      return { step: 1, req: v };
    }
    if (step === 1) {
      if (req === UNSHADED) return v === 0 ? { step: 2, req: -1 } : undefined;
      return { step: 2, req: v };
    }
    if (step === 2) {
      if (v !== UNSHADED && v !== SHADED) return undefined;
      return { step: 3, req: v === UNSHADED ? 0 : req };
    }
    if (step === 3) {
      return (req === -1 || v === req) ? { step: 4, req: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ step }) => step === 4,
}, shape);

// Non-zero layer code implies the grid cell is shaded (non-clue cells).
const zeroOrShadedKey = Pair.fnToKey((lv, sv) => lv === 0 || sv === SHADED, shape);
// Patch-boundary guard: a cell inside a sub-rectangle patch with non-zero code
// cannot touch a shaded grid cell outside the patch.
const zeroOrUnshadedKey = Pair.fnToKey((lv, sq) => lv === 0 || sq === UNSHADED, shape);

// Counting NFA for '?' (0-9) and '??' (10-99): state is the count of scanned
// non-clue layer cells whose code belongs to valueSet, rejected once > maxCount.
const makeCountSpec = (valueSet, minCount, maxCount) => NFA.encodeSpec({
  startState: 0,
  transition: (count, v) => {
    const next = valueSet.has(v) ? count + 1 : count;
    return next > maxCount ? undefined : next;
  },
  accept: (count) => count >= minCount && count <= maxCount,
}, shape);

const buildLayer = ({ id, rMin, rMax, cMin, cMax, clueIds }) => {
  const h = rMax - rMin + 1;
  const w = cMax - cMin + 1;
  const groupPrefix = 'V' + id;
  const layerClues = clueIds.map(idx => CLUES[idx]);
  const layerClueIndex = new Map(layerClues.map((cl, i) => [cl.cell, i]));

  const varAt = (r, c) => groupPrefix + ((r - rMin) * w + (c - cMin) + 1);
  const rectCoords = Array.from({ length: h * w }, (_, k) => ({
    r: rMin + Math.floor(k / w),
    c: cMin + (k % w),
  })).map(pos => ({ ...pos, cell: makeCellId(pos.r, pos.c), vc: varAt(pos.r, pos.c) }));

  // Build the layer's reachable-subset code table (code 0 = empty subset).
  const subsetMap = new Map([['', 0]]);
  const subsetLists = [[]];
  const register = (arr) => {
    const key = arr.join(',');
    if (!subsetMap.has(key)) {
      subsetMap.set(key, subsetLists.length);
      subsetLists.push(arr);
    }
    return subsetMap.get(key);
  };
  layerClues.forEach((_, i) => register([i]));

  const canCoOccur = (u, v) =>
    dist(layerClues[u].r, layerClues[u].c, layerClues[v].r, layerClues[v].c)
      <= Math.min(layerClues[u].maxK, layerClues[v].maxK) + 1;

  const cellAllowed = new Map(rectCoords
    .filter(({ cell }) => !clueSet.has(cell))
    .map(({ r, c, cell }) => {
      const cand = layerClues
        .map((cl, i) => (dist(r, c, cl.r, cl.c) <= cl.maxK ? i : -1))
        .filter(i => i >= 0);
      const subsets = (start, cur) => [
        ...(cur.length ? [register(cur)] : []),
        ...cand.slice(start).flatMap((u, offset) =>
          cur.every(v => canCoOccur(u, v)) ? subsets(start + offset + 1, [...cur, u]) : []),
      ];
      return [cell, [0, ...subsets(0, [])]];
    }));

  const clueValues = layerClues.map((_, i) =>
    subsetLists.map((arr, code) => (arr.includes(i) ? code : -1)).filter(code => code >= 0));

  const overlay = cellGraph(new Shape(h + 'x' + w, '0-15', 'Raw')).makeOverlay(groupPrefix);

  // Group per-cell domains by value set so repeated domains collapse into Replicate.
  // Include any cell whose exact domain is a subset of `vals` in the Replicate target
  // (intersection leaves the narrower domain intact and avoids skipping clue cells).
  const cellDomainVals = new Map(rectCoords.map(({ cell, vc }) => [
    vc,
    layerClueIndex.has(cell)
      ? [subsetMap.get(String(layerClueIndex.get(cell)))]
      : (clueSet.has(cell) ? [0] : cellAllowed.get(cell)),
  ]));
  const domainGroups = new Map();
  cellDomainVals.forEach((vals, vc) => {
    const key = vals.join(',');
    if (!domainGroups.has(key)) domainGroups.set(key, { vals, cells: [] });
    domainGroups.get(key).cells.push(vc);
  });
  const allLayerCells = rectCoords.map(({ vc }) => vc);
  const domains = [...domainGroups.values()].flatMap(({ vals, cells }) => {
    if (cells.length < 2) return [new Given(cells[0], ...vals)];
    const valSet = new Set(vals);
    const targets = allLayerCells.filter(vc => cellDomainVals.get(vc).every(v => valSet.has(v)));
    return [new Replicate(
      [new Given(targets[0], ...vals)],
      Replicate.encodeTargetCells(targets, targets[0], overlay),
      targets[0])];
  });

  const shadeTies = rectCoords
    .filter(({ cell }) => !clueSet.has(cell) && cellAllowed.get(cell).length > 1)
    .map(({ cell, vc }) => new Pair(zeroOrShadedKey, 'shade', vc, cell));

  const rectCellMap = new Map(rectCoords.map(entry => [entry.cell, entry]));

  const patchBoundary = rectCoords
    .filter(({ cell }) => !clueSet.has(cell) && cellAllowed.get(cell).length > 1)
    .flatMap(({ cell, vc }) => graph.neighbours(cell)
      .filter(nCell => !rectCellMap.has(nCell) && !clueSet.has(nCell))
      .map(nCell => new Pair(zeroOrUnshadedKey, 'boundary', vc, nCell)));

  const clueNeighbors = layerClues.flatMap((cl, idx) => {
    const valSet = new Set(clueValues[idx]);
    const adjKey = Pair.fnToKey((sv, lv) => sv === UNSHADED || valSet.has(lv), shape);
    return graph.neighbours(cl.cell)
      .filter(nCell => !clueSet.has(nCell))
      .map(nCell => new Pair(adjKey, 'adj-clue', nCell, rectCellMap.get(nCell).vc));
  });

  const nonClueEdges = rectCoords
    .filter(({ cell }) => !clueSet.has(cell))
    .flatMap(({ cell, vc }) => [graph.step(cell, 0, 1), graph.step(cell, 1, 0)]
      .filter(nCell => nCell !== null && rectCellMap.has(nCell) && !clueSet.has(nCell))
      .filter(nCell => cellAllowed.get(cell).length > 1 || cellAllowed.get(nCell).length > 1)
      .map(nCell => new NFA(edgeSyncSpec, 'edge', cell, vc, nCell, rectCellMap.get(nCell).vc)));

  const clueConnectivity = layerClues.flatMap((cl, idx) => {
    const vals = clueValues[idx];
    if (cl.minK === cl.maxK) {
      return [new ConnectedValues(groupPrefix, vals, cl.maxK + 1)];
    }
    const valSet = new Set(vals);
    const scanCells = rectCoords
      .filter(({ cell }) => !clueSet.has(cell) && cellAllowed.get(cell).some(code => valSet.has(code)))
      .map(({ vc }) => vc);
    return [
      new ConnectedValues(groupPrefix, vals),
      new NFA(makeCountSpec(valSet, cl.minK, cl.maxK), 'range', ...scanCells),
    ];
  });

  return [
    new Var(id, 'kurotto ' + id, h + 'x' + w),
    ...domains,
    ...shadeTies,
    ...patchBoundary,
    ...clueNeighbors,
    ...nonClueEdges,
    ...clueConnectivity,
  ];
};

return [
  shape,
  graph.makeReplicate(new Given(gridCells[0], UNSHADED, SHADED)), // R1
  ...CLUES.map(cl => new Given(cl.cell, UNSHADED)),               // R4
  new ConnectedValues('', UNSHADED),                              // R2
  ...graph.rows().map(row => new NFA(noFourRunSpec, 'no-4', ...row)),    // R3
  ...graph.columns().map(col => new NFA(noFourRunSpec, 'no-4', ...col)), // R3
  ...LAYER_DEFS.flatMap(buildLayer),                              // R5
];
