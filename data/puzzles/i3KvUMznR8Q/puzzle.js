// Title: Intarsia #1 (Bodyguards)
// Author: Phistomefel
// Video: https://www.youtube.com/watch?v=i3KvUMznR8Q
// Source: https://sudokupad.app/00998c9squ

// Rules encoded:
// - Playable board is the 12x19 grid minus the two cells outside the drawn
//   black outline (R1C19 and R12C14).
// - Partition the 226 playable cells into 18 orthogonally connected regions,
//   each containing exactly one of the 18 clued cells.
// - Two-colourability: regions can be coloured with two colours so no two
//   orthogonally adjacent regions share a colour. Because the playable grid is
//   connected, the region adjacency graph is connected, so pinning region 0's
//   colour breaks the global colour-swap symmetry without losing solutions.
// - Degree clues: each clued cell's digit equals the number of distinct
//   regions orthogonally adjacent to its region.
// - Solution-checking grid: each playable board cell holds its region's clue
//   digit (excluded cells are pinned to 0).

const shape = new Shape('12x19', '0-9', 'Raw');
const graph = cellGraph(shape);

// Drawn black border excludes R1C19 and R12C14 from the 12x19 canvas.
const EXCLUDED = new Set([makeCellId(1, 19), makeCellId(12, 14)]);

// Drawn given clues as [row, col, value] in reading order (18 regions).
const CLUES = [
  [1, 4, 1], [1, 7, 1],
  [2, 3, 2], [2, 8, 2],
  [3, 4, 1], [3, 7, 1], [3, 10, 1],
  [4, 11, 5], [4, 16, 1],
  [5, 6, 3],
  [6, 7, 1], [6, 15, 3],
  [7, 6, 1], [7, 11, 3], [7, 13, 5], [7, 17, 2],
  [9, 16, 2],
  [10, 11, 1],
];

const numRegions = CLUES.length;
const splitIdx = 9; // Regions 0..8 live on VA (values 1..9); 9..17 on VB (values 1..9).
const playableCells = graph.cells().filter(c => !EXCLUDED.has(c));

// Two region-label overlays (0 = not on this layer, 1..9 = region index).
const va = graph.makeOverlay('VA');
const vb = graph.makeOverlay('VB');

// Region colours (0 or 1) and pairwise region-adjacency indicators (0 or 1).
const vc = new Var('C', 'region colours', numRegions);
const vcLocator = cellGraph('2x9').makeOverlay('VC');

const pairs = [];
const pairIndex = new Map();
for (let i = 0; i < numRegions; i++) {
  for (let j = i + 1; j < numRegions; j++) {
    const idx = pairs.length + 1;
    pairs.push([i, j, idx]);
    pairIndex.set(`${i},${j}`, idx);
  }
}
const ve = new Var('E', 'region adjacencies', pairs.length);
const veLocator = cellGraph('9x17').makeOverlay('VE');

// Maximal contiguous horizontal and vertical segments of playable cells, so
// every orthogonal edge within the playable board appears as a consecutive
// pair in exactly one segment.
const splitLine = (cells) => {
  const segs = [];
  let cur = [];
  for (const c of cells) {
    if (EXCLUDED.has(c)) {
      if (cur.length > 1) segs.push(cur);
      cur = [];
    } else {
      cur.push(c);
    }
  }
  if (cur.length > 1) segs.push(cur);
  return segs;
};
const lineSegments = [
  ...graph.rows().flatMap(splitLine),
  ...graph.columns().flatMap(splitLine),
];
const vaSegments = Array.from(lineSegments, seg => va.at(seg));
const vbSegments = Array.from(lineSegments, seg => vb.at(seg));
const abSegments = lineSegments.map(seg => seg.flatMap(c => [va.at(c), vb.at(c)]));

// Pair predicates:
// - exclusiveLayerKey: each playable cell belongs to exactly one of VA or VB.
// - vaToBoardKey / vbToBoardKey: a cell's board digit matches its region clue.
const exclusiveLayerKey = Pair.fnToKey((a, b) => (a === 0) !== (b === 0), shape);
const vaToBoardKey = Pair.fnToKey((a, d) => a === 0 || d === CLUES[a - 1][2], shape);
const vbToBoardKey = Pair.fnToKey((b, d) => b === 0 || d === CLUES[b + splitIdx - 1][2], shape);

// Multi-segment NFA over [veCell], then all playable row/column segments of one
// label layer (VA or VB). State {phase, target, seen, prev}:
// - phase 've' reads veCell (0 or 1) into target; 'afterVe' awaits the first break;
// - phase 'scan' scans cells, tracking prev in {0: other, 1: a, 2: b}.
// Accepts iff target === 1 and {a, b} appeared adjacent in some segment, or
// target === 0 and {a, b} never appeared adjacent.
const sameLayerSpecCache = new Map();
const getSameLayerSpec = (a, b) => {
  const key = `${a},${b}`;
  if (sameLayerSpecCache.has(key)) return sameLayerSpecCache.get(key);
  const spec = NFA.encodeSpec({
    startState: { phase: 've', target: 0, seen: 0, prev: 0 },
    transition: ({ phase, target, seen, prev }, value) => {
      if (value === SEGMENT_BREAK) {
        if (phase === 'afterVe' || phase === 'scan') {
          return { phase: 'scan', target, seen, prev: 0 };
        }
        return undefined;
      }
      if (phase === 've') {
        if (value !== 0 && value !== 1) return undefined;
        return { phase: 'afterVe', target: value, seen: 0, prev: 0 };
      }
      if (phase === 'afterVe') return undefined;
      if (target === 1 && seen === 1) {
        return { phase: 'scan', target: 1, seen: 1, prev: 0 };
      }
      const cur = value === a ? 1 : (value === b ? 2 : 0);
      const hit = (prev === 1 && cur === 2) || (prev === 2 && cur === 1);
      if (hit) {
        if (target === 0) return undefined;
        return { phase: 'scan', target: 1, seen: 1, prev: 0 };
      }
      return { phase: 'scan', target, seen: 0, prev: cur };
    },
    accept: ({ phase, target, seen }) => phase === 'scan' && (target === 0 || seen === 1),
  }, shape, { multiSegment: true });
  sameLayerSpecCache.set(key, spec);
  return spec;
};

// Multi-segment NFA over [veCell], then all playable row/column segments with
// interleaved [VA(cell), VB(cell)] pairs. State {phase, target, seen, prev, curA}:
// - phase 'readA' reads VA(cell) and checks prev === 2 (VB=b) against VA=a;
// - phase 'readB' reads VB(cell) and checks prev === 1 (VA=a) against VB=b,
//   then updates prev for the next cell in {0: other, 1: VA=a, 2: VB=b}.
const makeCrossLayerSpec = (a, b) => NFA.encodeSpec({
  startState: { phase: 've', target: 0, seen: 0, prev: 0, curA: 0 },
  transition: ({ phase, target, seen, prev, curA }, value) => {
    if (value === SEGMENT_BREAK) {
      if (phase === 'afterVe' || phase === 'readA') {
        return { phase: 'readA', target, seen, prev: 0, curA: 0 };
      }
      return undefined;
    }
    if (phase === 've') {
      if (value !== 0 && value !== 1) return undefined;
      return { phase: 'afterVe', target: value, seen: 0, prev: 0, curA: 0 };
    }
    if (phase === 'afterVe') return undefined;
    if (phase === 'readA') {
      if (target === 1 && seen === 1) {
        return { phase: 'readB', target: 1, seen: 1, prev: 0, curA: 0 };
      }
      const isA = value === a ? 1 : 0;
      if (prev === 2 && isA === 1) {
        if (target === 0) return undefined;
        return { phase: 'readB', target: 1, seen: 1, prev: 0, curA: 0 };
      }
      return { phase: 'readB', target, seen: 0, prev: prev === 1 ? 1 : 0, curA: isA };
    }
    if (target === 1 && seen === 1) {
      return { phase: 'readA', target: 1, seen: 1, prev: 0, curA: 0 };
    }
    const isB = value === b ? 1 : 0;
    if (prev === 1 && isB === 1) {
      if (target === 0) return undefined;
      return { phase: 'readA', target: 1, seen: 1, prev: 0, curA: 0 };
    }
    const nextPrev = curA === 1 ? 1 : (isB === 1 ? 2 : 0);
    return { phase: 'readA', target, seen: 0, prev: nextPrev, curA: 0 };
  },
  accept: ({ phase, target, seen }) => phase === 'readA' && (target === 0 || seen === 1),
}, shape, { multiSegment: true });

const excludedPins = [...EXCLUDED].flatMap(c => [
  new Given(c, 0),
  new Given(va.at(c), 0),
  new Given(vb.at(c), 0),
]);

const cluePins = CLUES.flatMap(([r, c, val], i) => {
  const cell = makeCellId(r, c);
  return i < splitIdx
    ? [new Given(cell, val), new Given(va.at(cell), i + 1), new Given(vb.at(cell), 0)]
    : [new Given(cell, val), new Given(va.at(cell), 0), new Given(vb.at(cell), i - splitIdx + 1)];
});

const cellBindings = playableCells.flatMap(c => [
  new Pair(exclusiveLayerKey, 'one region layer', va.at(c), vb.at(c)),
  new Pair(vaToBoardKey, 'region A clue value', va.at(c), c),
  new Pair(vbToBoardKey, 'region B clue value', vb.at(c), c),
]);

const regionConnectivity = [
  ...Array.from({ length: splitIdx }, (_, k) => new ConnectedValues('VA', k + 1)),
  ...Array.from({ length: numRegions - splitIdx }, (_, k) => new ConnectedValues('VB', k + 1)),
];

const adjacencyLinks = pairs.map(([i, j, idx]) => {
  const veCell = ve.cell(idx);
  if (i < splitIdx && j < splitIdx) {
    return new NFA(getSameLayerSpec(i + 1, j + 1), `adj_${i}_${j}`, [veCell], ...vaSegments);
  }
  if (i >= splitIdx && j >= splitIdx) {
    return new NFA(getSameLayerSpec(i - splitIdx + 1, j - splitIdx + 1), `adj_${i}_${j}`, [veCell], ...vbSegments);
  }
  return new NFA(makeCrossLayerSpec(i + 1, j - splitIdx + 1), `adj_${i}_${j}`, [veCell], ...abSegments);
});

const twoColoring = [
  vcLocator.makeReplicate(new Given(vc.cell(1), 0, 1)),
  // Break global colour-swap symmetry on the connected region graph.
  new Given(vc.cell(1), 0),
  ...pairs.map(([i, j, idx]) => new Or([
    new Given(ve.cell(idx), 0),
    new AllDifferent(vc.cell(i + 1), vc.cell(j + 1)),
  ])),
];

const degreeClues = CLUES.map(([, , val], i) => {
  const incident = [];
  for (let j = 0; j < numRegions; j++) {
    if (j === i) continue;
    const a = Math.min(i, j);
    const b = Math.max(i, j);
    incident.push(ve.cell(pairIndex.get(`${a},${b}`)));
  }
  return new Sum(val, ...incident);
});

return [
  shape,
  va.toVar('regions 1-9'),
  vb.toVar('regions 10-18'),
  vc,
  ve,
  veLocator.makeReplicate(new Given(ve.cell(1), 0, 1)),
  ...excludedPins,
  ...cluePins,
  ...cellBindings,
  ...regionConnectivity,
  ...adjacencyLinks,
  ...twoColoring,
  ...degreeClues,
];
