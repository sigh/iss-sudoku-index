// Title: U-Turns
// Author: Eric Fox
// Video: https://www.youtube.com/watch?v=XAn4PzLRauM
// Source: https://tinyurl.com/48wx9su7

// Rules: Draw a non-intersecting orthogonal path through the centers of some
// cells of the 8x8 grid passing through every white circle and no black
// circles, with the two grey circles (R1C1, R8C8) as the path ends. Between
// each pair of circles the path uses, the path must turn exactly twice, and
// both turns must be in the same direction.
//
// Reading of "between each pair of circles": turns are counted strictly at
// non-circle cells between consecutive circles on the path; a turn at a white
// circle itself belongs to neither adjoining segment (symmetric under path
// reversal, and white R2C1 cannot connect directly to grey R1C1 so it must
// turn between R2C2 and R3C1).
//
// Representation:
// - The 8x8 Raw board holds a directed path code (values 1..13) oriented from
//   R1C1 to R8C8: 1 = off-path, and 2..13 = the 12 ordered (inSide, outSide)
//   pairs with inSide !== outSide. Giving R1C1 a phantom off-grid incoming
//   side (L) and R8C8 a phantom off-grid outgoing side (R) keeps every on-path
//   cell in the same 12-code alphabet while fixing orientation without loss of
//   generality.
// - Overlay VT (8x8, values 1..6) carries the cumulative turn state after each
//   cell since the previous circle (off, 0 turns, 1/2 left turns, 1/2 right
//   turns), reset to 0 at every grey/white circle.
// - Expanded overlay VL (15x15, values 1..2) places board cells at odd
//   (2r-1, 2c-1) nodes, orthogonal edges at mixed-parity nodes, and unused
//   corners at even (2r, 2c) nodes; ConnectedValues('VL', ON) forbids disjoint
//   cycles while allowing the path to run orthogonally alongside itself.

const U = 0, R = 1, D = 2, L = 3;
const OFF = 1;
const CODE_DIRS = [
  null, null,
  [U, R], [U, D], [U, L],
  [R, U], [R, D], [R, L],
  [D, U], [D, R], [D, L],
  [L, U], [L, R], [L, D],
];
const ALL_CODES = Array.from({ length: 13 }, (_, i) => i + 1);
const ON_CODES = ALL_CODES.slice(1);
const inSide = c => (c === OFF ? -1 : CODE_DIRS[c][0]);
const outSide = c => (c === OFF ? -1 : CODE_DIRS[c][1]);
const usesSide = (c, dir) => c !== OFF && (CODE_DIRS[c][0] === dir || CODE_DIRS[c][1] === dir);
// Travel enters moving opposite inSide and leaves moving toward outSide:
// delta 0 = straight ('S'), 1 = clockwise/right ('R'), 3 = counterclockwise/left ('L').
const turnOf = c => {
  const delta = (outSide(c) - ((inSide(c) + 2) % 4) + 4) % 4;
  return delta === 0 ? 'S' : delta === 1 ? 'R' : 'L';
};

// Drawn circle clues (16 cell-centred circle_L symbols by fill style).
const START = 'R1C1';
const END = 'R8C8';
const WHITE_CIRCLES = new Set(['R2C1', 'R2C3', 'R2C7', 'R5C3', 'R5C6', 'R5C7', 'R6C5']);
const BLACK_CIRCLES = new Set(['R3C4', 'R4C2', 'R4C3', 'R4C6', 'R7C2', 'R7C6', 'R7C8']);
const PATH_CIRCLES = new Set([START, END, ...WHITE_CIRCLES]);

const T_OFF = 1, T_0 = 2, T_L1 = 3, T_L2 = 4, T_R1 = 5, T_R2 = 6;
const advanceTurn = (t, turn) => {
  if (t === T_OFF) return undefined;
  if (turn === 'S') return t;
  if (turn === 'L') return t === T_0 ? T_L1 : t === T_L1 ? T_L2 : undefined;
  return t === T_0 ? T_R1 : t === T_R1 ? T_R2 : undefined;
};
const isCompleteSegment = t => t === T_L2 || t === T_R2;

const shape = new Shape('8x8', '1-13', 'Raw');
const graph = cellGraph(shape);
const gridCells = graph.cells();
const vt = graph.makeOverlay('VT');

// --- Board cell domains: endpoints, circle membership, and grid borders.
const boardDomains = gridCells.map(cell => {
  if (cell === START) {
    return new Given(cell, ...ON_CODES.filter(c => inSide(c) === L && (outSide(c) === R || outSide(c) === D)));
  }
  if (cell === END) {
    return new Given(cell, ...ON_CODES.filter(c => (inSide(c) === U || inSide(c) === L) && outSide(c) === R));
  }
  if (BLACK_CIRCLES.has(cell)) return new Given(cell, OFF);
  const { row, col } = parseCellId(cell);
  const pool = WHITE_CIRCLES.has(cell) ? ON_CODES : ALL_CODES;
  const allowed = pool.filter(c =>
    !(row === 1 && usesSide(c, U)) && !(row === 8 && usesSide(c, D)) &&
    !(col === 1 && usesSide(c, L)) && !(col === 8 && usesSide(c, R)));
  return new Given(cell, ...allowed);
});

// --- Turn-state domains and off-path coupling.
// Every circle on the path starts a fresh segment (VT = T_0); off-path cells
// hold T_OFF iff their board code is OFF.
const vtDomain = vt.makeReplicate(new Given(vt.at('R1C1'), T_OFF, T_0, T_L1, T_L2, T_R1, T_R2));
const vtCirclePins = Array.from(PATH_CIRCLES, c => new Given(vt.at(c), T_0));
const vtOffKey = Pair.fnToKey((b, t) => (b === OFF) === (t === T_OFF), shape);
const vtOffPairs = gridCells.map(c => new Pair(vtOffKey, 'vt-off', c, vt.at(c)));

// --- Directed edge agreement and U-turn state transitions.
// Reads [boardA, boardB, vtA, vtB] across an orthogonal pair (A, B) where side
// toB of A meets side toA of B. Phases:
// - 'a' -> 'b_ab' (A exits to B), 'b_ba' (A enters from B), or 'b_no' (unused)
// - 'b_*' checks B's matching side, then branches to 'ta_ab' / 'ta_ba' / 'sk1'
// - 'ta_*' / 'tb_*' verify that stepping into a circle requires vt in {L2, R2}
//   and resets to T_0, while stepping into a non-circle advances vt by that
//   cell's turn (S keeps state, L/R increments matching turn up to 2).
const buildEdgeSpec = (toB, toA, circleA, circleB) => NFA.encodeSpec({
  startState: { p: 'a' },
  transition: (s, v) => {
    if (s.p === 'a') {
      if (outSide(v) === toB) return { p: 'b_ab' };
      if (inSide(v) === toB) return { p: 'b_ba', tA: circleA ? 'C' : turnOf(v) };
      return { p: 'b_no' };
    }
    if (s.p === 'b_ab') {
      if (inSide(v) !== toA) return undefined;
      return { p: 'ta_ab', tB: circleB ? 'C' : turnOf(v) };
    }
    if (s.p === 'b_ba') {
      if (outSide(v) !== toA) return undefined;
      return { p: 'ta_ba', tA: s.tA };
    }
    if (s.p === 'b_no') {
      if (usesSide(v, toA)) return undefined;
      return { p: 'sk1' };
    }
    if (s.p === 'sk1') return v <= T_R2 ? { p: 'sk2' } : undefined;
    if (s.p === 'sk2') return v <= T_R2 ? { p: 'ok' } : undefined;
    if (s.p === 'ta_ab') {
      if (s.tB === 'C') return isCompleteSegment(v) ? { p: 'tb_eq', need: T_0 } : undefined;
      const next = advanceTurn(v, s.tB);
      return next !== undefined ? { p: 'tb_eq', need: next } : undefined;
    }
    if (s.p === 'ta_ba') {
      if (s.tA === 'C') return v === T_0 ? { p: 'tb_done' } : undefined;
      return v !== T_OFF && v <= T_R2 ? { p: 'tb_ba', vtA: v, tA: s.tA } : undefined;
    }
    if (s.p === 'tb_eq') return v === s.need ? { p: 'ok' } : undefined;
    if (s.p === 'tb_done') return isCompleteSegment(v) ? { p: 'ok' } : undefined;
    if (s.p === 'tb_ba') return advanceTurn(v, s.tA) === s.vtA ? { p: 'ok' } : undefined;
    return undefined;
  },
  accept: ({ p }) => p === 'ok',
}, shape);

const specCache = new Map();
const getEdgeSpec = (toB, toA, cA, cB) => {
  const key = `${toB}_${toA}_${cA ? 1 : 0}_${cB ? 1 : 0}`;
  if (!specCache.has(key)) specCache.set(key, buildEdgeSpec(toB, toA, cA, cB));
  return specCache.get(key);
};

const edgeTransitions = gridCells.flatMap(cell => {
  const right = graph.step(cell, 0, 1);
  const down = graph.step(cell, 1, 0);
  return [
    ...(right ? [new NFA(
      getEdgeSpec(R, L, PATH_CIRCLES.has(cell), PATH_CIRCLES.has(right)),
      'edge-h', cell, right, vt.at(cell), vt.at(right))] : []),
    ...(down ? [new NFA(
      getEdgeSpec(D, U, PATH_CIRCLES.has(cell), PATH_CIRCLES.has(down)),
      'edge-v', cell, down, vt.at(cell), vt.at(down))] : []),
  ];
});

// --- Single-path connectivity on the 15x15 expanded cell-and-edge layer VL.
const VL_OFF = 1, VL_ON = 2;
const expanded = cellGraph('15x15~2~Raw').makeOverlay('VL');
const vlVar = expanded.toVar('path');
const vlNode = (r, c) => vlVar.cell(r, c);
const vlDomain = expanded.makeReplicate(new Given(vlNode(1, 1), VL_OFF, VL_ON));
const vlCellKey = Pair.fnToKey((b, v) => (b !== OFF) === (v === VL_ON), shape);
const vlRightKey = Pair.fnToKey((b, v) => usesSide(b, R) === (v === VL_ON), shape);
const vlDownKey = Pair.fnToKey((b, v) => usesSide(b, D) === (v === VL_ON), shape);

const vlLinks = gridCells.flatMap(cell => {
  const { row, col } = parseCellId(cell);
  return [
    new Pair(vlCellKey, 'vl-cell', cell, vlNode(2 * row - 1, 2 * col - 1)),
    ...(col < 8 ? [new Pair(vlRightKey, 'vl-h', cell, vlNode(2 * row - 1, 2 * col))] : []),
    ...(row < 8 ? [new Pair(vlDownKey, 'vl-v', cell, vlNode(2 * row, 2 * col - 1))] : []),
  ];
});
const vlCorners = Array.from({ length: 7 }, (_, r) =>
  Array.from({ length: 7 }, (_, c) => new Given(vlNode(2 * r + 2, 2 * c + 2), VL_OFF))).flat();

return [
  shape,
  vt.toVar('turns'),
  vlVar,
  ...boardDomains,
  vtDomain,
  ...vtCirclePins,
  ...vtOffPairs,
  ...edgeTransitions,
  vlDomain,
  ...vlLinks,
  ...vlCorners,
  new ConnectedValues('VL', VL_ON),
];
