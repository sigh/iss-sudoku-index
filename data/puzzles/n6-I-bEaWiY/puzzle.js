// Title: Foggy Expeadition
// Author: SamuPiano
// Video: https://www.youtube.com/watch?v=n6-I-bEaWiY
// Source: https://sudokupad.app/r38cxr9nhu

// Normal 9x9 sudoku (digits 1-9, standard 3x3 boxes; fog is UI-only).
// Cave: shade cells so all unshaded cells form one orthogonally connected
// region and every shaded component touches the grid border. Each circle digit
// equals either the size of the shaded component containing it (if shaded) or
// the count of unshaded cells seen orthogonally in all four directions
// including itself, blocked by shaded cells (if unshaded).
// Line Count: each circle attached to a drawn line equals the count of cells
// along that line (including both endpoints) matching the circle's shading.
// Split Peas: digits strictly between a line's two endpoint circles sum to the
// two-digit number formed by the two endpoint digits in either order.
// XV: X pairs sum to 10, V pairs sum to 5; not all X or V are given.

// Widen the value alphabet to 15 so the shaded-component label overlay VL can
// hold 14 circle indices (1..14) plus NO_LABEL (15); grid cells stay in 1..9.
const shape = new Shape('9x9', 15);
const graph = cellGraph(shape);

const UNSHADED = 1;
const SHADED = 2;
const NO_DEPTH = 10;
const NO_LABEL = 15;

// 14 circles (white fill, light-green border) from the drawn overlays.
const CIRCLES = [
  'R1C2', 'R3C1', 'R1C3', 'R4C1', 'R4C3', 'R7C1', 'R8C2',
  'R7C5', 'R8C6', 'R9C8', 'R5C7', 'R3C9', 'R2C6', 'R2C5',
];
const CIRCLE_INDEX = new Map(CIRCLES.map((cell, i) => [cell, i + 1]));

// 5 light-green orthogonal polylines from the drawn lines (endpoints included).
const LINES = [
  ['R3C1', 'R2C1', 'R1C1', 'R1C2'],
  ['R4C1', 'R4C2', 'R3C2', 'R3C3', 'R2C3', 'R1C3'],
  [
    'R4C3', 'R5C3', 'R5C4', 'R4C4', 'R4C5', 'R5C5',
    'R6C5', 'R6C4', 'R6C3', 'R7C3', 'R7C2', 'R7C1',
  ],
  ['R8C2', 'R8C1', 'R9C1', 'R9C2', 'R9C3', 'R9C4', 'R8C4', 'R8C5', 'R7C5'],
  ['R9C8', 'R8C8', 'R7C8', 'R6C8', 'R6C7', 'R5C7'],
];

// 7 XV edge marks from the drawn text overlays.
const V_PAIRS = [
  ['R2C3', 'R2C4'],
  ['R4C1', 'R5C1'],
  ['R6C4', 'R7C4'],
];
const X_PAIRS = [
  ['R3C3', 'R4C3'],
  ['R4C7', 'R4C8'],
  ['R6C5', 'R6C6'],
  ['R9C6', 'R9C7'],
];

const manhattan = (a, b) => {
  const pa = parseCellId(a);
  const pb = parseCellId(b);
  return Math.abs(pa.row - pb.row) + Math.abs(pa.col - pb.col);
};

// VS: 11x11 shading overlay (grid cells sit at rows/cols 2..10). Pinning the
// outer ring to SHADED makes ConnectedValues('VS', SHADED) equivalent to every
// 9x9 shaded component touching the 9x9 grid edge, while
// ConnectedValues('VS', UNSHADED) keeps all unshaded cells one region.
const shadeLayer = cellGraph(11, 11).makeOverlay('VS');
const shadeVar = shadeLayer.toVar('shade');
const vs = (cell) => {
  const { row, col } = parseCellId(cell);
  return shadeVar.cell(row + 1, col + 1);
};
const ringCells = Array.from({ length: 11 }, (_, r) => r + 1).flatMap((r) =>
  Array.from({ length: 11 }, (_, c) => c + 1)
    .filter((c) => r === 1 || r === 11 || c === 1 || c === 11)
    .map((c) => shadeVar.cell(r, c)));

// VL: 9x9 shaded-component label overlay. Every shaded component containing at
// least one circle is labeled by the minimum index k in 1..14 of its circles;
// unshaded cells and uncircled shaded components hold NO_LABEL (15).
// Because a circled shaded component's size equals a digit (1..9), every cell
// in component k lies within Manhattan distance 8 of circle k.
const labelLayer = graph.makeOverlay('VL');
const labelVar = labelLayer.toVar('shaded-comp');
const vl = (cell) => labelLayer.at(cell);

// VD: 9x9 BFS-depth overlay certifying that every VL=k cell connects inside
// shaded cells to circle k. Value is 1 + BFS distance from circle k (1..9 for
// components of size <= 9), or NO_DEPTH (10) when VL is NO_LABEL.
const depthLayer = graph.makeOverlay('VD');
const depthVar = depthLayer.toVar('comp-depth');
const vd = (cell) => depthLayer.at(cell);

const gridCells = graph.cells();
const orthEdges = gridCells.flatMap((cell) => {
  const { row, col } = parseCellId(cell);
  const next = [];
  if (col < 9) next.push([cell, makeCellId(row, col + 1)]);
  if (row < 9) next.push([cell, makeCellId(row + 1, col)]);
  return next;
});

// VL domain: only circle indices within Manhattan distance 8 plus NO_LABEL.
const labelDomains = gridCells.map((cell) => {
  const allowed = CIRCLES
    .map((circle, i) => (manhattan(cell, circle) <= 8 ? i + 1 : null))
    .filter((k) => k !== null);
  return new Given(vl(cell), ...allowed, NO_LABEL);
});

// Shade-to-label consistency: unshaded cells have NO_LABEL; a shaded circle k
// holds a label in 1..k (the minimum circle index in its shaded component).
const nonCircleShadeLabelKey = Pair.fnToKey(
  (s, l) => s === SHADED || l === NO_LABEL, shape);
const circleShadeLabelKeys = CIRCLES.map((_, i) => {
  const k = i + 1;
  return Pair.fnToKey(
    (s, l) => (s === UNSHADED ? l === NO_LABEL : l <= k), shape);
});
const shadeLabelPairs = gridCells.map((cell) => {
  const k = CIRCLE_INDEX.get(cell);
  return k === undefined
    ? new Pair(nonCircleShadeLabelKey, 'shade-label', vs(cell), vl(cell))
    : new Pair(circleShadeLabelKeys[k - 1], `circle-label-${k}`, vs(cell), vl(cell));
});

// Edge label agreement: over [vs(a), vl(a), vs(b), vl(b)], if both cells are
// shaded they must share the same VL value (including NO_LABEL).
// States track step 0..4, sa (shade of a), and match (required vl(b) or 0).
const edgeShadeLabelSpec = NFA.encodeSpec({
  startState: { step: 0 },
  transition: (state, value) => {
    if (state.step === 0) {
      if (value !== UNSHADED && value !== SHADED) return undefined;
      return { step: 1, sa: value };
    }
    if (state.step === 1) {
      if (state.sa === UNSHADED) {
        return value === NO_LABEL ? { step: 2, match: 0 } : undefined;
      }
      return { step: 2, match: value };
    }
    if (state.step === 2) {
      if (value !== UNSHADED && value !== SHADED) return undefined;
      return { step: 3, match: value === SHADED ? state.match : 0 };
    }
    if (state.step === 3) {
      return state.match === 0 || value === state.match ? { step: 4 } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.step === 4,
}, shape);
const edgeShadeLabels = orthEdges.map(([a, b]) =>
  new NFA(edgeShadeLabelSpec, 'edge-shade-label', vs(a), vl(a), vs(b), vl(b)));

// Label-to-depth sync: VL=NO_LABEL iff VD=NO_DEPTH; VD=1 (root) iff the cell
// is circle k and holds label k; all other active cells have VD in 2..9.
const nonCircleLabelDepthKey = Pair.fnToKey(
  (l, d) => (l === NO_LABEL ? d === NO_DEPTH : d >= 2 && d <= 9), shape);
const circleLabelDepthKeys = CIRCLES.map((_, i) => {
  const k = i + 1;
  return Pair.fnToKey(
    (l, d) => (l === NO_LABEL ? d === NO_DEPTH : (l === k ? d === 1 : d >= 2 && d <= 9)),
    shape);
});
const labelDepthPairs = gridCells.map((cell) => {
  const k = CIRCLE_INDEX.get(cell);
  return k === undefined
    ? new Pair(nonCircleLabelDepthKey, 'label-depth', vl(cell), vd(cell))
    : new Pair(circleLabelDepthKeys[k - 1], `circle-depth-${k}`, vl(cell), vd(cell));
});

// BFS descent over [vd(c), ...neighbor depths]: every non-root active cell
// (VD in 2..9) has an orthogonal neighbor with VD = VD(c) - 1. Because active
// neighbors are both shaded, edgeShadeLabels forces them into the same VL.
const descentSpec = NFA.encodeSpec({
  startState: { phase: 'self' },
  transition: (state, value) => {
    if (state.phase === 'self') {
      if (value === NO_DEPTH || value === 1) return { phase: 'ok' };
      if (value >= 2 && value <= 9) return { phase: 'need', target: value - 1 };
      return undefined;
    }
    if (value < 1 || value > NO_DEPTH) return undefined;
    if (state.phase === 'ok') return { phase: 'ok' };
    return value === state.target ? { phase: 'ok' } : state;
  },
  accept: (state) => state.phase === 'ok',
}, shape);
const depthDescents = gridCells.map((cell) => {
  const nbrs = depthLayer.at(graph.neighbours(cell));
  return new NFA(descentSpec, 'depth-descent', vd(cell), ...nbrs);
});

// BFS distance bound: adjacent active cells differ in VD by at most 1,
// pinning VD uniquely to 1 + exact BFS distance from the component's root.
const depthDiffKey = Pair.fnToKey(
  (a, b) => a === NO_DEPTH || b === NO_DEPTH || Math.abs(a - b) <= 1, shape);
const depthHorizTargets = depthLayer.at(
  gridCells.filter((cell) => parseCellId(cell).col < 9));
const depthVertTargets = depthLayer.at(
  gridCells.filter((cell) => parseCellId(cell).row < 9));
const depthDiffs = [
  depthLayer.makeReplicate(
    new Pair(depthDiffKey, 'depth-diff', depthVar.cell(1, 1), depthVar.cell(1, 2)),
    depthHorizTargets),
  depthLayer.makeReplicate(
    new Pair(depthDiffKey, 'depth-diff', depthVar.cell(1, 1), depthVar.cell(2, 1)),
    depthVertTargets),
];

// Cave (shaded circles): if VL(C_k) === k, count VL === k across all grid cells
// within Manhattan distance 8 of C_k and require count === digit(C_k).
// States: digit -> check (read vl(C_k)) -> count(target, count) or skip.
const makeCompSizeSpec = (k) => NFA.encodeSpec({
  startState: { phase: 'digit' },
  transition: (state, value) => {
    if (state.phase === 'digit') {
      return value >= 1 && value <= 9 ? { phase: 'check', target: value } : undefined;
    }
    if (state.phase === 'check') {
      return value === k
        ? { phase: 'count', target: state.target, count: 1 }
        : { phase: 'skip' };
    }
    if (state.phase === 'skip') return { phase: 'skip' };
    if (value !== k) return state;
    return state.count + 1 <= state.target
      ? { phase: 'count', target: state.target, count: state.count + 1 }
      : undefined;
  },
  accept: (state) =>
    state.phase === 'skip' || (state.phase === 'count' && state.count === state.target),
}, shape);
const caveShadedSizes = CIRCLES.map((circle, i) => {
  const k = i + 1;
  const others = labelLayer.at(
    gridCells.filter((cell) => cell !== circle && manhattan(cell, circle) <= 8));
  return new NFA(makeCompSizeSpec(k), `cave-shaded-size-${k}`, circle, vl(circle), ...others);
});

// Cave (shared shaded component): if circle k lies in earlier circle j's shaded
// component (VL(C_k) === j, j < k), both circles give the same component size.
const makeSameCompDigitSpec = (j) => NFA.encodeSpec({
  startState: { phase: 'label' },
  transition: (state, value) => {
    if (state.phase === 'label') {
      return value === j ? { phase: 'first' } : { phase: 'skip' };
    }
    if (state.phase === 'skip') return { phase: 'skip' };
    if (state.phase === 'first') {
      return value >= 1 && value <= 9 ? { phase: 'match', digit: value } : undefined;
    }
    if (state.phase === 'match') {
      return value === state.digit ? { phase: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.phase === 'skip' || state.phase === 'ok',
}, shape);
const sameCompDigitSpecs = CIRCLES.slice(0, -1).map((_, i) => makeSameCompDigitSpec(i + 1));
const caveSharedShadedSizes = CIRCLES.flatMap((circleK, ki) =>
  CIRCLES.slice(0, ki)
    .map((circleJ, ji) => ({ circleJ, ji }))
    .filter(({ circleJ }) => manhattan(circleJ, circleK) <= 8)
    .map(({ circleJ, ji }) =>
      new NFA(sameCompDigitSpecs[ji], 'cave-shared-size', vl(circleK), circleK, circleJ)));

// Cave (unshaded circles): multi-segment NFA over [circle, vs(circle)] and each
// non-empty orthogonal ray of VS cells outward from the circle. If unshaded,
// counts visible unshaded cells (including itself) before a SHADED blocker.
// States: digit -> shade -> scan(target, count, blocked) or skip; SEGMENT_BREAK
// resets blocked to false for the next ray.
const caveVisionSpec = NFA.encodeSpec({
  startState: { phase: 'digit' },
  transition: (state, value) => {
    if (value === SEGMENT_BREAK) {
      if (state.phase === 'skip') return { phase: 'skip' };
      if (state.phase === 'scan') {
        return { phase: 'scan', target: state.target, count: state.count, blocked: false };
      }
      return undefined;
    }
    if (state.phase === 'skip') return { phase: 'skip' };
    if (state.phase === 'digit') {
      return value >= 1 && value <= 9 ? { phase: 'shade', target: value } : undefined;
    }
    if (state.phase === 'shade') {
      if (value === SHADED) return { phase: 'skip' };
      if (value === UNSHADED) {
        return { phase: 'scan', target: state.target, count: 1, blocked: false };
      }
      return undefined;
    }
    if (value === SHADED) {
      return { phase: 'scan', target: state.target, count: state.count, blocked: true };
    }
    if (value === UNSHADED) {
      if (state.blocked) return state;
      return state.count + 1 <= state.target
        ? { phase: 'scan', target: state.target, count: state.count + 1, blocked: false }
        : undefined;
    }
    return undefined;
  },
  accept: (state) =>
    state.phase === 'skip' || (state.phase === 'scan' && state.count === state.target),
}, shape, { multiSegment: true });

const raysFrom = (cell) => {
  const { row, col } = parseCellId(cell);
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  return dirs.map(([dr, dc]) => {
    const ray = [];
    for (let r = row + dr, c = col + dc; r >= 1 && r <= 9 && c >= 1 && c <= 9; r += dr, c += dc) {
      ray.push(vs(makeCellId(r, c)));
    }
    return ray;
  }).filter((ray) => ray.length > 0);
};
const caveVisions = CIRCLES.map((circle) =>
  new NFA(caveVisionSpec, 'cave-vision', [circle, vs(circle)], ...raysFrom(circle)));

// Line Count: over [endpoint, vs(endpoint), ...other line cells' VS], counts
// line cells (including both endpoints) with the same shading as the endpoint.
// States: digit -> shade -> count(target, shade, count).
const lineCountSpec = NFA.encodeSpec({
  startState: { phase: 'digit' },
  transition: (state, value) => {
    if (state.phase === 'digit') {
      return value >= 1 && value <= 9 ? { phase: 'shade', target: value } : undefined;
    }
    if (state.phase === 'shade') {
      return value === UNSHADED || value === SHADED
        ? { phase: 'count', target: state.target, shade: value, count: 1 }
        : undefined;
    }
    if (value !== UNSHADED && value !== SHADED) return undefined;
    if (value !== state.shade) return state;
    return state.count + 1 <= state.target
      ? { phase: 'count', target: state.target, shade: state.shade, count: state.count + 1 }
      : undefined;
  },
  accept: (state) => state.phase === 'count' && state.count === state.target,
}, shape);
const lineCounts = LINES.flatMap((line) => {
  const endpoints = [line[0], line[line.length - 1]];
  return endpoints.map((ep) => {
    const others = line.filter((c) => c !== ep).map(vs);
    return new NFA(lineCountSpec, 'line-count', ep, vs(ep), ...others);
  });
});

// Split Peas: interior cells of each line sum to 10*e1 + e2 or 10*e2 + e1.
const splitPeas = LINES.map((line) => {
  const e1 = line[0];
  const e2 = line[line.length - 1];
  const interior = line.slice(1, -1);
  return new Or([
    new Sum(0, ...interior, [e1, -10], [e2, -1]),
    new Sum(0, ...interior, [e2, -10], [e1, -1]),
  ]);
});

const xvClues = [
  ...V_PAIRS.map(([a, b]) => new V(a, b)),
  ...X_PAIRS.map(([a, b]) => new X(a, b)),
];

return [
  shape,
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  shadeVar,
  labelVar,
  depthVar,
  shadeLayer.makeReplicate(new Given(shadeVar.cell(1, 1), UNSHADED, SHADED)),
  shadeLayer.makeReplicate(new Given(shadeVar.cell(1, 1), SHADED), ringCells),
  new ConnectedValues('VS', UNSHADED),
  new ConnectedValues('VS', SHADED),
  ...labelDomains,
  ...shadeLabelPairs,
  ...edgeShadeLabels,
  depthLayer.makeReplicate(new Given(depthVar.cell(1, 1), 1, 2, 3, 4, 5, 6, 7, 8, 9, NO_DEPTH)),
  ...labelDepthPairs,
  ...depthDescents,
  ...depthDiffs,
  ...caveShadedSizes,
  ...caveSharedShadedSizes,
  ...caveVisions,
  ...lineCounts,
  ...splitPeas,
  ...xvClues,
];
