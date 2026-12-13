// Title: The Hardest Sudoku Ever
// Author: Matyas Martinka
// Video: https://www.youtube.com/watch?v=u9XWZfwWGUs
// Source: https://cracking-the-cryptic.web.app/sudoku/H9Jr7gQHtm

// Rules encoded (from the video description; no omissions):
// 1. Normal 9x9 sudoku (digits 1-9 in each row, column, and 3x3 box).
// 2. Each cell is water (blue) or land (green).
// 3. Arrow cells: the digit counts how many cells in the pointed direction
//    (excluding the arrow cell itself, not necessarily contiguous) share the
//    arrow cell's colour. Not all arrows are given.
// 4. Water forms a single orthogonally connected region with no 2x2 all-water
//    block.
// 5. Land forms orthogonally connected islands of size >= 3 (may touch
//    diagonally), and all land cells within any single island have distinct
//    digits (hence every island has size 3..9 and BFS diameter <= 8).
//
// Encoding: widen the alphabet to 0-9 (restricting grid digits back to 1-9) so
// three full-grid Var overlays identify islands deterministically:
// - VD (depth): 0 = water, 1 = island root (reading-order-first cell),
//   2..9 = 1 + BFS distance from the island's root within the island.
// - VR, VC (rootRow, rootCol): 0 on water, else 1-based (row, col) of the
//   island's root.

const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);
const depth = graph.makeOverlay('VD');
const rootRow = graph.makeOverlay('VR');
const rootCol = graph.makeOverlay('VC');
const cells = graph.cells();

// Drawn arrows (33) from the puzzle grid: [cell, dRow, dCol].
const ARROWS = [
  ['R1C1', 1, 0], ['R1C2', 0, 1], ['R1C4', 1, 0], ['R1C6', 1, 0], ['R1C8', 1, 0], ['R1C9', 1, 0],
  ['R2C1', 0, 1], ['R2C2', 1, 0], ['R2C8', 1, 0], ['R2C9', 0, -1],
  ['R3C6', 0, 1],
  ['R4C1', 1, 0], ['R4C2', 1, 0], ['R4C5', -1, 0], ['R4C8', 1, 0], ['R4C9', -1, 0],
  ['R5C6', 0, -1],
  ['R6C1', 0, 1], ['R6C2', 0, 1], ['R6C5', 1, 0], ['R6C8', 0, -1], ['R6C9', 0, -1],
  ['R7C4', -1, 0], ['R7C6', 0, 1],
  ['R8C1', 0, 1], ['R8C7', -1, 0], ['R8C9', 0, -1],
  ['R9C1', -1, 0], ['R9C2', -1, 0], ['R9C4', -1, 0], ['R9C6', -1, 0], ['R9C8', 0, -1], ['R9C9', -1, 0],
];

// Reads [digit(cell), VD(cell), ...VD(ray)]: counts ray cells with the same
// water/land polarity as the arrow cell and requires count === digit(cell).
const arrowSpec = NFA.encodeSpec({
  startState: { phase: 'digit', target: 0, isLand: false, count: 0 },
  transition: (s, v) => {
    if (s.phase === 'digit') {
      if (v === 0) return undefined;
      return { phase: 'self', target: v, isLand: false, count: 0 };
    }
    if (s.phase === 'self') {
      return { phase: 'ray', target: s.target, isLand: v > 0, count: 0 };
    }
    const nextCount = s.count + ((v > 0) === s.isLand ? 1 : 0);
    if (nextCount > s.target) return undefined;
    return { phase: 'ray', target: s.target, isLand: s.isLand, count: nextCount };
  },
  accept: (s) => s.phase === 'ray' && s.count === s.target,
}, shape);

const arrows = ARROWS.map(([cell, dr, dc]) => {
  const ray = graph.ray(cell, dr, dc).slice(1);
  return new NFA(arrowSpec, 'arrow', cell, depth.at(cell), ...depth.at(ray));
});

// Reads a 2x2 block on VD; accepts iff at least one cell is land (VD > 0).
const no2x2WaterSpec = NFA.encodeSpec({
  startState: 'allWater',
  transition: (s, v) => (s === 'hasLand' || v > 0) ? 'hasLand' : 'allWater',
  accept: (s) => s === 'hasLand',
}, shape);

const no2x2Water = depth.makeReplicate(
  new NFA(no2x2WaterSpec, 'no2x2Water', ...depth.block(depth.at('R1C1'), 2, 2)),
  depth.at(cells.filter((c) => graph.block(c, 2, 2))),
);

// Helper: group overlay constraints sharing identical relative cell offsets
// from their anchor cell into Replicate constraints.
const replicateByPattern = (overlay, items) => {
  const groups = new Map();
  for (const { anchor, makeConstraint, signature } of items) {
    if (!groups.has(signature)) groups.set(signature, []);
    groups.get(signature).push({ anchor, makeConstraint });
  }
  return [...groups.values()].map((entries) => {
    const origin = overlay.at(entries[0].anchor);
    const template = entries[0].makeConstraint();
    if (entries.length === 1) return template;
    const targets = entries.map((e) => overlay.at(e.anchor));
    return new Replicate(
      [template],
      Replicate.encodeTargetCells(targets, origin, overlay),
      origin,
    );
  });
};

// Reads [VD(u), ...VD(neighbours(u))]:
// - water (0) accepts immediately;
// - root (1) requires a depth-2 neighbour (forbids size-1 islands);
// - non-root land (d >= 2) requires a neighbour at depth d - 1 (BFS descent).
const descentSpec = NFA.encodeSpec({
  startState: { phase: 'self', want: 0 },
  transition: (s, v) => {
    if (s.phase === 'self') {
      if (v === 0) return { phase: 'ok', want: 0 };
      return { phase: 'need', want: v === 1 ? 2 : v - 1 };
    }
    if (s.phase === 'ok') return s;
    return v === s.want ? { phase: 'ok', want: 0 } : s;
  },
  accept: (s) => s.phase === 'ok',
}, shape);

const descent = replicateByPattern(depth, cells.map((cell) => {
  const { row, col } = parseCellId(cell);
  const nbrs = graph.neighbours(cell);
  const signature = nbrs.map((n) => {
    const p = parseCellId(n);
    return `${p.row - row},${p.col - col}`;
  }).join(';');
  return {
    anchor: cell,
    signature,
    makeConstraint: () => new NFA(
      descentSpec,
      'descent',
      depth.at(cell),
      ...depth.at(nbrs),
    ),
  };
}));

// Reads [VD(u), VD(v), ...VD(other orthogonal neighbours of u or v)]:
// if both u and v are land, at least one other neighbour must be land
// (forbids size-2 islands; combined with descent, forces every island size >= 3).
const noSize2Spec = NFA.encodeSpec({
  startState: 'first',
  transition: (s, v) => {
    if (s === 'first') return v === 0 ? 'ok' : 'second';
    if (s === 'second') return v === 0 ? 'ok' : 'need';
    if (s === 'need') return v > 0 ? 'ok' : 'need';
    return 'ok';
  },
  accept: (s) => s === 'ok',
}, shape);

const hEdges = cells.filter((c) => graph.step(c, 0, 1)).map((c) => [c, graph.step(c, 0, 1)]);
const vEdges = cells.filter((c) => graph.step(c, 1, 0)).map((c) => [c, graph.step(c, 1, 0)]);

const noSize2 = replicateByPattern(depth, [...hEdges, ...vEdges].map(([u, v]) => {
  const pu = parseCellId(u);
  const pv = parseCellId(v);
  const others = [...new Set([...graph.neighbours(u), ...graph.neighbours(v)])]
    .filter((x) => x !== u && x !== v);
  const signature = [
    `${pv.row - pu.row},${pv.col - pu.col}`,
    ...others.map((x) => {
      const px = parseCellId(x);
      return `${px.row - pu.row},${px.col - pu.col}`;
    }),
  ].join(';');
  return {
    anchor: u,
    signature,
    makeConstraint: () => new NFA(
      noSize2Spec,
      'noSize2',
      depth.at(u),
      depth.at(v),
      ...depth.at(others),
    ),
  };
}));

// Per-cell consistency on [VD(u), VR(u), VC(u)]:
// - VD = 0 <=> VR = 0 and VC = 0 (water);
// - VD = 1 <=> (VR, VC) = (r, c) (island root);
// - VD >= 2 => 1 <= VR, VC and (VR, VC) strictly precedes (r, c) in reading order.
const rootCellConsistency = cells.map((cell) => {
  const { row: r, col: c } = parseCellId(cell);
  const spec = NFA.encodeSpec({
    startState: 'depth',
    transition: (s, v) => {
      if (s === 'depth') return v === 0 ? 'waterR' : v === 1 ? 'rootR' : 'childR';
      if (s === 'waterR') return v === 0 ? 'waterC' : undefined;
      if (s === 'waterC') return v === 0 ? 'ok' : undefined;
      if (s === 'rootR') return v === r ? 'rootC' : undefined;
      if (s === 'rootC') return v === c ? 'ok' : undefined;
      if (s === 'childR') {
        if (v >= 1 && v < r) return 'anyPosC';
        if (v === r) return 'ltC';
        return undefined;
      }
      if (s === 'anyPosC') return v >= 1 ? 'ok' : undefined;
      if (s === 'ltC') return (v >= 1 && v < c) ? 'ok' : undefined;
      return undefined;
    },
    accept: (s) => s === 'ok',
  }, shape);
  return new NFA(spec, `root_${cell}`, depth.at(cell), rootRow.at(cell), rootCol.at(cell));
});

// Adjacent land cells share the same root and differ in BFS depth by at most 1.
const depthStepKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || Math.abs(a - b) <= 1, shape);
const sameIfLandKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a === b, shape);
const hAnchors = hEdges.map(([u]) => u);
const vAnchors = vEdges.map(([u]) => u);

const edgeAgreement = [
  depth.makeReplicate(new Pair(depthStepKey, 'depthStep', depth.at('R1C1'), depth.at('R1C2')), depth.at(hAnchors)),
  depth.makeReplicate(new Pair(depthStepKey, 'depthStep', depth.at('R1C1'), depth.at('R2C1')), depth.at(vAnchors)),
  rootRow.makeReplicate(new Pair(sameIfLandKey, 'sameRootR', rootRow.at('R1C1'), rootRow.at('R1C2')), rootRow.at(hAnchors)),
  rootRow.makeReplicate(new Pair(sameIfLandKey, 'sameRootR', rootRow.at('R1C1'), rootRow.at('R2C1')), rootRow.at(vAnchors)),
  rootCol.makeReplicate(new Pair(sameIfLandKey, 'sameRootC', rootCol.at('R1C1'), rootCol.at('R1C2')), rootCol.at(hAnchors)),
  rootCol.makeReplicate(new Pair(sameIfLandKey, 'sameRootC', rootCol.at('R1C1'), rootCol.at('R2C1')), rootCol.at(vAnchors)),
];

// Land cells sharing an island (same non-zero VR and VC) must hold different
// digits. Sudoku peers already differ, so constrain all 2430 non-peer pairs.
const diffOrWaterKey = Pair.fnToKey((a, b) => a === 0 || a !== b, shape);
const boxOf = (cell) => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};
const islandDistinct = cells.flatMap((u, i) => {
  const pu = parseCellId(u);
  const bu = boxOf(u);
  return cells.slice(i + 1).flatMap((v) => {
    const pv = parseCellId(v);
    if (pu.row === pv.row || pu.col === pv.col || bu === boxOf(v)) return [];
    return [new Or([
      new Pair(diffOrWaterKey, 'diffOrWater', rootRow.at(u), rootRow.at(v)),
      new AllDifferent(rootCol.at(u), rootCol.at(v)),
      new AllDifferent(u, v),
    ])];
  });
});

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  depth.toVar('depth'),
  rootRow.toVar('rootRow'),
  rootCol.toVar('rootCol'),
  new ConnectedValues('VD', 0),
  no2x2Water,
  ...descent,
  ...noSize2,
  ...rootCellConsistency,
  ...edgeAgreement,
  ...islandDistinct,
  ...arrows,
];
