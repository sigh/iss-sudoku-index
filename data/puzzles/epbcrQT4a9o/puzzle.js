// Title: FEEDING FRIENDSy: It's Not Pea-sy Being Green
// Author: sujoyku
// Video: https://www.youtube.com/watch?v=epbcrQT4a9o
// Source: https://sudokupad.app/pdywima58n

// Rules:
// - Normal 9x9 Sudoku (digits 1-9 in each row, column, and 3x3 box).
// - Self-avoiding, non-crossing path from Croakz (R7C2) to the fly (R3C9),
//   moving orthogonally across open edges or diagonally across open 2x2 corners
//   (no sharp rock walls on any of the corner's 4 unit edges, and no rounded
//   rock on the corner).
// - All 9 water lilies lie on the path in solver-chosen order (ending at the
//   fly on R3C9) and hold distinct digits 1-9.
// - Twigs: adjacent digits sum to 5. Leaves: adjacent digits differ by >= 5.
//   Frog egg: adjacent digits have a 1:2 ratio.
// - Split-pea segments: the initial segment from R7C2 (inclusive) to the 1st
//   water lily (exclusive) sums to that lily's digit; each segment strictly
//   between consecutive water lilies sums to a two-digit number formed by
//   those two lilies' digits in either order.
// - Omissions: none.

// Widen values to 0-9 so Var overlays carry 0 sentinels and base-10 sum digits;
// board cells are restricted back to 1-9 below.
const shape = new Shape('9x9', '0-9');
const graph = cellGraph(shape);

// Drawn frog start, fly destination (on its water lily), and 9 water lilies.
const START = 'R7C2';
const END = 'R3C9';
const LILIES = [
  'R2C5', 'R3C9', 'R4C6', 'R5C3', 'R5C6', 'R6C1', 'R6C9', 'R9C6', 'R9C9',
];
const LILY_SET = new Set(LILIES);

// Drawn edge clues: brown leafy twigs (V), green leaves (diff >= 5), frog egg (1:2).
const TWIGS = [['R3C3', 'R3C4'], ['R8C1', 'R8C2']];
const LEAVES = [['R5C3', 'R5C4'], ['R9C3', 'R9C4']];
const FROG_EGG = ['R6C4', 'R6C5'];

// Drawn thick grey sharp rock walls: [r, c] marks the unit edge separating
// (r, c)|(r+1, c) for horizontal walls and (r, c)|(r, c+1) for vertical walls.
const H_WALLS = new Set([
  '1,3', '1,8', '2,2', '2,5', '2,6', '3,8', '3,9', '5,2', '5,6',
  '5,7', '5,8', '6,2', '6,7', '6,8', '7,7', '8,5', '8,8',
]);
const V_WALLS = new Set([
  '2,1', '2,3', '2,7', '3,4', '3,6', '4,1', '4,2', '4,4', '4,7',
  '5,1', '5,4', '5,6', '5,8', '7,1', '7,2', '8,5', '8,8',
]);

// Drawn rounded rock corner circles: [r, c] is the top-left cell of the blocked 2x2.
const ROUND_ROCKS = new Set(['6,5', '7,3']);

// Build legal move edges from walls and rounded rocks. Direct lily-to-lily
// edges (here only R4C6-R5C6) cannot be traversed because an empty segment has
// sum 0 whereas every split-pea target between two distinct digits is >= 12.
// Every lily-incident edge is oriented with u = non-lily, v = lily so edge code
// 1 always enters the lily and 2 always leaves it.
const rawEdges = [
  ...Array.from({ length: 9 }, (_, r0) => r0 + 1).flatMap(r =>
    Array.from({ length: 8 }, (_, c0) => c0 + 1)
      .filter(c => !V_WALLS.has(`${r},${c}`))
      .map(c => ({ u: makeCellId(r, c), v: makeCellId(r, c + 1), diag: null }))
  ),
  ...Array.from({ length: 8 }, (_, r0) => r0 + 1).flatMap(r =>
    Array.from({ length: 9 }, (_, c0) => c0 + 1)
      .filter(c => !H_WALLS.has(`${r},${c}`))
      .map(c => ({ u: makeCellId(r, c), v: makeCellId(r + 1, c), diag: null }))
  ),
  ...Array.from({ length: 8 }, (_, r0) => r0 + 1).flatMap(r =>
    Array.from({ length: 8 }, (_, c0) => c0 + 1)
      .filter(c =>
        !ROUND_ROCKS.has(`${r},${c}`) &&
        !V_WALLS.has(`${r},${c}`) &&
        !V_WALLS.has(`${r + 1},${c}`) &&
        !H_WALLS.has(`${r},${c}`) &&
        !H_WALLS.has(`${r},${c + 1}`)
      )
      .flatMap(c => [
        { u: makeCellId(r, c), v: makeCellId(r + 1, c + 1), diag: `${r},${c}` },
        { u: makeCellId(r, c + 1), v: makeCellId(r + 1, c), diag: `${r},${c}` },
      ])
  ),
];

const NON_LILIES = graph.cells().filter(c => !LILY_SET.has(c));

const varEdges = new Var('E', 'edges', rawEdges.filter(e => !(LILY_SET.has(e.u) && LILY_SET.has(e.v))).length);
const varSeg = new Var('S', 'seg', NON_LILIES.length);
const varHi = new Var('H', 'sum-tens', NON_LILIES.length);
const varLo = new Var('L', 'sum-ones', NON_LILIES.length);
const varOrd = new Var('O', 'lily-order', LILIES.length);
const varPrev = new Var('P', 'prev-lily', LILIES.length);
const varWd = new Var('W', 'order-digit', LILIES.length);

const edgeCells = varEdges.cells();
const EDGES = rawEdges
  .filter(e => !(LILY_SET.has(e.u) && LILY_SET.has(e.v)))
  .map((e, i) => {
    const orient = LILY_SET.has(e.u) ? { u: e.v, v: e.u } : { u: e.u, v: e.v };
    return {
      id: edgeCells[i],
      u: orient.u,
      v: orient.v,
      diag: e.diag,
      touchesLily: LILY_SET.has(orient.v),
    };
  });

const segCells = varSeg.cells();
const hiCells = varHi.cells();
const loCells = varLo.cells();
const ordCells = varOrd.cells();
const prevCells = varPrev.cells();
const WD_VARS = varWd.cells();

const SEG_VAR = new Map(NON_LILIES.map((c, i) => [c, segCells[i]]));
const HI_VAR = new Map(NON_LILIES.map((c, i) => [c, hiCells[i]]));
const LO_VAR = new Map(NON_LILIES.map((c, i) => [c, loCells[i]]));
const ORD_VAR = new Map(LILIES.map((c, i) => [c, ordCells[i]]));
const PREV_VAR = new Map(LILIES.map((c, i) => [c, prevCells[i]]));

// Diagonal crossing pairs sharing an open 2x2 corner.
const diagByCorner = new Map();
for (const e of EDGES) {
  if (!e.diag) continue;
  const list = diagByCorner.get(e.diag) || [];
  diagByCorner.set(e.diag, [...list, e.id]);
}
const CROSSING_PAIRS = [...diagByCorner.values()].filter(p => p.length === 2);

// Pair predicate: at most one of two crossing diagonals is active (0 = unused).
const noCrossKey = Pair.fnToKey((a, b) => a === 0 || b === 0, shape);

// Degree NFAs:
// - Lilies: every lily-incident edge is oriented u=non-lily, v=lily, so 1=in, 2=out.
// - Non-lilies: multi-segment NFA with segment 0 = edges where cell is u (1=out,
//   2=in), segment 1 = edges where cell is v (1=in, 2=out), segment 2 = [VS[c]]
//   (0 iff degree is 0/0, 1..9 iff 1/1).
function makeLilyDegreeSpec(needOut) {
  return NFA.encodeSpec({
    startState: { phase: 'edges', inc: 0, out: 0 },
    transition: (s, v) => {
      if (v === 0) return s;
      if (v === 1) return s.inc < 1 ? { phase: 'edges', inc: s.inc + 1, out: s.out } : undefined;
      if (v === 2) return s.out < needOut ? { phase: 'edges', inc: s.inc, out: s.out + 1 } : undefined;
      return undefined;
    },
    accept: s => s.inc === 1 && s.out === needOut,
  }, shape);
}

const endDegSpec = makeLilyDegreeSpec(0);
const lilyDegSpec = makeLilyDegreeSpec(1);

const nonLilyDegSpec = NFA.encodeSpec({
  startState: { phase: 'edgesU', inc: 0, out: 0 },
  transition: (s, v) => {
    if (v === SEGMENT_BREAK) {
      if (s.phase === 'edgesU') return { phase: 'edgesV', inc: s.inc, out: s.out };
      if (s.phase === 'edgesV') return { phase: 'seg', inc: s.inc, out: s.out };
      return undefined;
    }
    if (s.phase === 'edgesU') {
      if (v === 0) return s;
      if (v === 1) return s.out < 1 ? { phase: 'edgesU', inc: s.inc, out: s.out + 1 } : undefined;
      if (v === 2) return s.inc < 1 ? { phase: 'edgesU', inc: s.inc + 1, out: s.out } : undefined;
      return undefined;
    }
    if (s.phase === 'edgesV') {
      if (v === 0) return s;
      if (v === 1) return s.inc < 1 ? { phase: 'edgesV', inc: s.inc + 1, out: s.out } : undefined;
      if (v === 2) return s.out < 1 ? { phase: 'edgesV', inc: s.inc, out: s.out + 1 } : undefined;
      return undefined;
    }
    if (s.phase === 'seg') {
      if (s.inc === 0 && s.out === 0 && v === 0) return { phase: 'done' };
      if (s.inc === 1 && s.out === 1 && v >= 1) return { phase: 'done' };
      return undefined;
    }
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape, { multiSegment: true });

// Non-lily running sum off-path pin on [VS, VH, VL]:
// VS === 0 iff VH === 0 and VL === 0 (keeps unused sum Vars deterministic).
const offZeroSpec = NFA.encodeSpec({
  startState: { phase: 'seg' },
  transition: (s, v) => {
    if (s.phase === 'seg') return { phase: v === 0 ? 'offHi' : 'onHi' };
    if (s.phase === 'offHi') return v === 0 ? { phase: 'offLo' } : undefined;
    if (s.phase === 'offLo') return v === 0 ? { phase: 'done' } : undefined;
    if (s.phase === 'onHi') return { phase: v === 0 ? 'onLoPos' : 'onLoAny' };
    if (s.phase === 'onLoPos') return v >= 1 ? { phase: 'done' } : undefined;
    if (s.phase === 'onLoAny') return { phase: 'done' };
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Non-lily edge segment agreement on [edge, VS[u], VS[v]]:
// edge === 0 skips; active edge (1 or 2) forces VS[u] === VS[v] >= 1.
const segEqSpec = NFA.encodeSpec({
  startState: { phase: 'edge' },
  transition: (s, v) => {
    if (s.phase === 'edge') {
      if (v === 0) return { phase: 'skip1' };
      if (v === 1 || v === 2) return { phase: 'segU' };
      return undefined;
    }
    if (s.phase === 'skip1') return { phase: 'skip2' };
    if (s.phase === 'skip2') return { phase: 'done' };
    if (s.phase === 'segU') return v >= 1 ? { phase: 'segV', seg: v } : undefined;
    if (s.phase === 'segV') return v === s.seg ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Directed running-sum step on [edge, VH[src], VH[dst], VL[src], VL[dst], dst]:
// active when edge === activeDir; enforces 10*VH[dst] + VL[dst] = 10*VH[src] +
// VL[src] + digit(dst) with 10*VH[src] + VL[src] >= 1. Because digit(dst) >= 1,
// strict monotonicity along active edges also eliminates non-lily subtours.
function makeRunningSumStepSpec(activeDir) {
  return NFA.encodeSpec({
    startState: { phase: 'edge' },
    transition: (s, v) => {
      if (s.phase === 'edge') {
        return v === activeDir ? { phase: 'hiSrc' } : { phase: 'skip', rem: 5 };
      }
      if (s.phase === 'skip') {
        return s.rem > 1 ? { phase: 'skip', rem: s.rem - 1 } : { phase: 'done' };
      }
      if (s.phase === 'hiSrc') return { phase: 'hiDst', hiSrc: v };
      if (s.phase === 'hiDst') {
        const carry = v - s.hiSrc;
        if (carry !== 0 && carry !== 1) return undefined;
        return { phase: 'loSrc', carry, srcZeroHi: s.hiSrc === 0 };
      }
      if (s.phase === 'loSrc') {
        if (s.srcZeroHi && v === 0) return undefined;
        return { phase: 'loDst', carry: s.carry, loSrc: v };
      }
      if (s.phase === 'loDst') {
        const need = 10 * s.carry + v - s.loSrc;
        if (need < 1 || need > 9) return undefined;
        return { phase: 'digitDst', need };
      }
      if (s.phase === 'digitDst') {
        return v === s.need ? { phase: 'done' } : undefined;
      }
      return undefined;
    },
    accept: s => s.phase === 'done',
  }, shape);
}

const rsStepFwdSpec = makeRunningSumStepSpec(1);
const rsStepBwdSpec = makeRunningSumStepSpec(2);

// Lily entry NFA on [edge, VS[u], VO[w], VH[u], VL[u], digit(w), VP[w]]:
// active when edge === 1 (u -> w); enforces VS[u] === VO[w] and the split-pea
// target: when VH[u] === 0 (segment 1), VL[u] === digit(w) and VP[w] === 0;
// when VH[u] >= 1 (segments 2..9), {VH[u], VL[u]} === {digit(w), VP[w]}.
const lilyEnterSpec = NFA.encodeSpec({
  startState: { phase: 'edge' },
  transition: (s, v) => {
    if (s.phase === 'edge') {
      return v === 1 ? { phase: 'seg' } : { phase: 'skip', rem: 6 };
    }
    if (s.phase === 'skip') {
      return s.rem > 1 ? { phase: 'skip', rem: s.rem - 1 } : { phase: 'done' };
    }
    if (s.phase === 'seg') return v >= 1 ? { phase: 'ord', seg: v } : undefined;
    if (s.phase === 'ord') return v === s.seg ? { phase: 'hi' } : undefined;
    if (s.phase === 'hi') return { phase: 'lo', hi: v };
    if (s.phase === 'lo') {
      if (v === 0) return undefined;
      if (s.hi > 0 && s.hi === v) return undefined;
      return { phase: 'lilyDigit', hi: s.hi, lo: v };
    }
    if (s.phase === 'lilyDigit') {
      if (s.hi === 0) return v === s.lo ? { phase: 'prevDigit', need: 0 } : undefined;
      if (v === s.hi) return { phase: 'prevDigit', need: s.lo };
      if (v === s.lo) return { phase: 'prevDigit', need: s.hi };
      return undefined;
    }
    if (s.phase === 'prevDigit') {
      return v === s.need ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Lily exit NFA on [edge, VS[u], VO[w], VH[u], VL[u], digit(u)]:
// active when edge === 2 (w -> u); enforces VS[u] === VO[w] + 1 (also forcing
// VO[w] strictly increasing across lilies, preventing lily-containing cycles)
// and initializes the new segment's running sum to VH[u] = 0, VL[u] = digit(u).
const lilyLeaveSpec = NFA.encodeSpec({
  startState: { phase: 'edge' },
  transition: (s, v) => {
    if (s.phase === 'edge') {
      return v === 2 ? { phase: 'seg' } : { phase: 'skip', rem: 5 };
    }
    if (s.phase === 'skip') {
      return s.rem > 1 ? { phase: 'skip', rem: s.rem - 1 } : { phase: 'done' };
    }
    if (s.phase === 'seg') return v >= 2 ? { phase: 'ord', seg: v } : undefined;
    if (s.phase === 'ord') return v + 1 === s.seg ? { phase: 'hi' } : undefined;
    if (s.phase === 'hi') return v === 0 ? { phase: 'lo' } : undefined;
    if (s.phase === 'lo') return v >= 1 ? { phase: 'digit', lo: v } : undefined;
    if (s.phase === 'digit') return v === s.lo ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

const incU = new Map(graph.cells().map(c => [c, []]));
const incV = new Map(graph.cells().map(c => [c, []]));
for (const e of EDGES) {
  incU.get(e.u).push(e.id);
  incV.get(e.v).push(e.id);
}

// Start cell R7C2 has a single legal neighbour (R8C2), so its outgoing edge is fixed.
const startEdge = EDGES.find(e => e.u === START || e.v === START);
const startEdgeDir = startEdge.u === START ? 1 : 2;

const gridDomain = graph.makeReplicate(
  [new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)],
  graph.cells()
);

// Edge domains (0, 1, 2) are enforced directly by the per-cell degree NFAs
// (which reject values >= 3) and the fixed start edge Given.
const lilyOrderDomains = [
  ...LILIES.map(c => new Given(ORD_VAR.get(c), 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  ...WD_VARS.map(v => new Given(v, 1, 2, 3, 4, 5, 6, 7, 8, 9)),
];

const noCrossings = CROSSING_PAIRS.map(
  ([e1, e2]) => new Pair(noCrossKey, 'no-cross', e1, e2)
);

const degreeConstraints = graph.cells().map(c => {
  if (c === START) return new Given(startEdge.id, startEdgeDir);
  if (c === END) return new NFA(endDegSpec, 'end-deg', ...incV.get(c));
  if (LILY_SET.has(c)) return new NFA(lilyDegSpec, 'lily-deg', ...incV.get(c));
  return new NFA(nonLilyDegSpec, 'cell-deg', incU.get(c), incV.get(c), [SEG_VAR.get(c)]);
});

const startInit = [
  new Given(SEG_VAR.get(START), 1),
  new Given(HI_VAR.get(START), 0),
  new SameValues(2, START, LO_VAR.get(START)),
];

const offPathPins = NON_LILIES
  .filter(c => c !== START)
  .map(c => new NFA(offZeroSpec, 'off-zero', SEG_VAR.get(c), HI_VAR.get(c), LO_VAR.get(c)));

// Tie each water lily's visit order VO[w] to ordered lily digits VW[1..9] and
// previous-lily digit VP[w] (0 for the 1st lily, VW[k-1] for the k-th).
const lilyOrderTies = [
  new AllDifferent(...LILIES.map(c => ORD_VAR.get(c))),
  new AllDifferent(...WD_VARS),
  new Given(ORD_VAR.get(END), 9),
  new SameValues(2, END, WD_VARS[8]),
  new SameValues(2, PREV_VAR.get(END), WD_VARS[7]),
  ...LILIES.filter(c => c !== END).map(c =>
    new Or(
      Array.from({ length: 8 }, (_, i) => i + 1).map(k =>
        new And([
          new Given(ORD_VAR.get(c), k),
          new SameValues(2, c, WD_VARS[k - 1]),
          k === 1
            ? new Given(PREV_VAR.get(c), 0)
            : new SameValues(2, PREV_VAR.get(c), WD_VARS[k - 2]),
        ])
      )
    )
  ),
];

const nonLilyEdgeConstraints = EDGES.filter(e => !e.touchesLily).flatMap(e => [
  new NFA(segEqSpec, 'seg-eq', e.id, SEG_VAR.get(e.u), SEG_VAR.get(e.v)),
  new NFA(rsStepFwdSpec, 'sum-fwd', e.id, HI_VAR.get(e.u), HI_VAR.get(e.v), LO_VAR.get(e.u), LO_VAR.get(e.v), e.v),
  new NFA(rsStepBwdSpec, 'sum-bwd', e.id, HI_VAR.get(e.v), HI_VAR.get(e.u), LO_VAR.get(e.v), LO_VAR.get(e.u), e.u),
]);

const lilyEdgeConstraints = EDGES.filter(e => e.touchesLily).flatMap(e => [
  new NFA(lilyEnterSpec, 'lily-enter', e.id, SEG_VAR.get(e.u), ORD_VAR.get(e.v), HI_VAR.get(e.u), LO_VAR.get(e.u), e.v, PREV_VAR.get(e.v)),
  new NFA(lilyLeaveSpec, 'lily-leave', e.id, SEG_VAR.get(e.u), ORD_VAR.get(e.v), HI_VAR.get(e.u), LO_VAR.get(e.u), e.u),
]);

return [
  shape,
  gridDomain,
  varEdges,
  varSeg,
  varHi,
  varLo,
  varOrd,
  varPrev,
  varWd,
  new AllDifferent(...LILIES),
  ...TWIGS.map(([a, b]) => new V(a, b)),
  ...LEAVES.map(([a, b]) => new Whisper(5, a, b)),
  new BlackDot(...FROG_EGG),
  ...lilyOrderDomains,
  ...noCrossings,
  ...degreeConstraints,
  ...startInit,
  ...offPathPins,
  ...lilyOrderTies,
  ...nonLilyEdgeConstraints,
  ...lilyEdgeConstraints,
];
