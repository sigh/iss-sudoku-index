// Title: Think Outside the Box
// Author: Frippe
// Video: https://www.youtube.com/watch?v=L7JlTO588xM
// Source: https://sudokupad.app/kjlvev0m76

// Rules encoded:
// - Normal 9x9 Sudoku (digits 1-9 in rows, columns, and 3x3 boxes).
// - Row indexers across the entire 9x9 grid: digit V in (R, C) places R in (V, C).
// - The drawn 3x3 clue patch lies at an unknown offset (VR, VC) within the 9x9 grid.
//   Every drawn side exits into adjacent grid cells, bounding VR and VC to 2..6.
// - Four partial killer cages in the patch (no repeated digits; total in top-left-most
//   cell; all cages carry a total): Cage A (total 24 at (0,2)), Cage B (total 45 at
//   (1,2)), Cage C (total 45 at (2,1), reflex corner excluding (3,3)), and Cage D
//   (unlabelled inside the patch, so it must reach a cell before (0,1) in reading order).
//   Cell (0,0) has no cage border inside it.
// - Two partial arrows in the patch (digits on shaft sum to circle opposite the tip;
//   cell-disjoint simple non-branching king-move paths that do not cross):
//   Arrow 1 covers (-1,2)-(0,1)-(0,0)-(1,-1)-(2,0)-(2,1)-(3,1) in either orientation;
//   Arrow 2 ends at tip (1,2) from (0,2) and (0,3). Cells (1,0), (1,1), (2,2) have no arrow.

// Shape widened to 1-11 so arrow overlays hold shaft positions 1..9, circle=10, off=11.
const shape = new Shape('9x9', '1-11');
const graph = cellGraph(shape);
const cells = graph.cells();
const cellAt = (r, c) => makeCellId(r, c);

const cage = graph.makeOverlay('VK'); // 1=Cage A(24), 2=Cage B(45), 3=Cage C(45), 4=Cage D, 5=none
const arr1 = graph.makeOverlay('VA'); // 1..9=shaft pos from tip, 10=circle, 11=off
const arr2 = graph.makeOverlay('VB'); // 1..9=shaft pos from tip, 10=circle, 11=off

const boardDomains = graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9));
const cageDomains = cage.makeReplicate(new Given(cage.at('R1C1'), 1, 2, 3, 4, 5));

// Interleaved [overlay, digit] pairs for whole-board cage/arrow NFAs.
const cagePairs = cells.flatMap(c => [cage.at(c), c]);
const arr1Pairs = cells.flatMap(c => [arr1.at(c), c]);
const arr2Pairs = cells.flatMap(c => [arr2.at(c), c]);

// NFA over interleaved [VK, digit]: sum of digits in `label` equals `target`.
const cageSumSpec = (label, target) => NFA.encodeSpec({
  startState: { phase: 'k', sum: 0 },
  transition: (st, v) => {
    if (st.phase === 'k') return { phase: v === label ? 'in' : 'out', sum: st.sum };
    if (st.phase === 'out') return { phase: 'k', sum: st.sum };
    if (v > 9) return undefined;
    const ns = st.sum + v;
    return ns <= target ? { phase: 'k', sum: ns } : undefined;
  },
  accept: st => st.phase === 'k' && st.sum === target,
}, shape);

// NFA over interleaved [VK, digit]: digit `d` appears at most once (or exactly once) in `label`.
const cageDigitSpec = (label, digit, exact) => NFA.encodeSpec({
  startState: { phase: 'k', seen: 0 },
  transition: (st, v) => {
    if (st.phase === 'k') return { phase: v === label ? 'in' : 'out', seen: st.seen };
    if (st.phase === 'out') return { phase: 'k', seen: st.seen };
    if (v !== digit) return { phase: 'k', seen: st.seen };
    return st.seen === 0 ? { phase: 'k', seen: 1 } : undefined;
  },
  accept: st => st.phase === 'k' && (exact ? st.seen === 1 : true),
}, shape);

const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const cageConstraints = [
  cage.toVar('cage membership'),
  cageDomains,
  new ConnectedValues('VK', 1),
  new ConnectedValues('VK', 2, 9),
  new ConnectedValues('VK', 3, 9),
  new ConnectedValues('VK', 4),
  new NFA(cageSumSpec(1, 24), 'cage A sum 24', cagePairs),
  ...digits.map(d => new NFA(cageDigitSpec(1, d, false), `cage A no repeat ${d}`, cagePairs)),
  ...digits.map(d => new NFA(cageDigitSpec(2, d, true), `cage B has ${d}`, cagePairs)),
  ...digits.map(d => new NFA(cageDigitSpec(3, d, true), `cage C has ${d}`, cagePairs)),
  ...digits.map(d => new NFA(cageDigitSpec(4, d, false), `cage D no repeat ${d}`, cagePairs)),
];

// NFA over an arrow overlay: value `val` appears at most once.
const atMostOneSpec = val => NFA.encodeSpec({
  startState: { seen: 0 },
  transition: ({ seen }, v) => (v !== val ? { seen } : (seen === 0 ? { seen: 1 } : undefined)),
  accept: () => true,
}, shape);

// NFA over [VL, arr(u), ...arr(kingNeighbors(u))]:
// off(11) unconstrained; tip(1) touches 2 (or 10 if len=1); interior p<=len touches p-1 and next;
// circle(10) touches len; shaft values > len rejected.
const arrowStepSpec = NFA.encodeSpec({
  startState: { phase: 'len', len: 0, a: 0, b: 0 },
  transition: (st, v) => {
    if (st.phase === 'len') {
      return v >= 1 && v <= 9 ? { phase: 'self', len: v, a: 0, b: 0 } : undefined;
    }
    if (st.phase === 'self') {
      if (v === 11) return { phase: 'done', len: 0, a: 0, b: 0 };
      if (v === 10) return { phase: 'nbr', len: 0, a: st.len, b: 0 };
      if (v > st.len) return undefined;
      const prev = v > 1 ? v - 1 : 0;
      const next = v === st.len ? 10 : v + 1;
      return { phase: 'nbr', len: 0, a: prev, b: next };
    }
    if (st.phase === 'done') return st;
    return { phase: 'nbr', len: 0, a: v === st.a ? 0 : st.a, b: v === st.b ? 0 : st.b };
  },
  accept: st => st.phase === 'done' || (st.phase === 'nbr' && st.a === 0 && st.b === 0),
}, shape);

const isConsec = (len, x, y) => (
  (x <= 9 && y <= 9 && Math.abs(x - y) === 1)
  || (x === len && y === 10)
  || (y === len && x === 10)
);

// NFA over [VL, arr(tl), arr(br), arr(tr), arr(bl)]: forbid diagonal self-crossing.
const selfCrossSpec = NFA.encodeSpec({
  startState: { phase: 'len', len: 0, x: 0 },
  transition: (st, v) => {
    if (st.phase === 'len') return v >= 1 && v <= 9 ? { phase: 'a1', len: v, x: 0 } : undefined;
    if (st.phase === 'a1') return { phase: 'a2', len: st.len, x: v };
    if (st.phase === 'a2') {
      return isConsec(st.len, st.x, v)
        ? { phase: 'b1', len: st.len, x: 0 }
        : { phase: 'ok', len: 0, x: 0 };
    }
    if (st.phase === 'b1') return { phase: 'b2', len: st.len, x: v };
    if (st.phase === 'b2') return isConsec(st.len, st.x, v) ? undefined : { phase: 'ok', len: 0, x: 0 };
    return st;
  },
  accept: st => st.phase === 'ok',
}, shape);

// NFA over [VL1, VA(a), VA(d), VL2, VB(b), VB(c)]: forbid diagonal crossing between Arrow 1 and Arrow 2.
const crossArrowSpec = NFA.encodeSpec({
  startState: { phase: 'l1', len: 0, x: 0 },
  transition: (st, v) => {
    if (st.phase === 'l1') return v >= 1 && v <= 9 ? { phase: 'a1', len: v, x: 0 } : undefined;
    if (st.phase === 'a1') return { phase: 'a2', len: st.len, x: v };
    if (st.phase === 'a2') {
      return isConsec(st.len, st.x, v)
        ? { phase: 'l2', len: 0, x: 0 }
        : { phase: 'ok', len: 0, x: 0 };
    }
    if (st.phase === 'l2') return v >= 1 && v <= 9 ? { phase: 'b1', len: v, x: 0 } : undefined;
    if (st.phase === 'b1') return { phase: 'b2', len: st.len, x: v };
    if (st.phase === 'b2') return isConsec(st.len, st.x, v) ? undefined : { phase: 'ok', len: 0, x: 0 };
    return st;
  },
  accept: st => st.phase === 'ok',
}, shape);

// NFA over interleaved [arr, digit]: shaft digits sum to the unique circle digit.
const arrowSumSpec = NFA.encodeSpec({
  startState: { phase: 'v', circle: 0, sum: 0 },
  transition: (st, v) => {
    if (st.phase === 'v') {
      if (v === 11) return { phase: 'skip', circle: st.circle, sum: st.sum };
      if (v === 10) return st.circle === 0 ? { phase: 'circ', circle: 0, sum: st.sum } : undefined;
      return { phase: 'shaft', circle: st.circle, sum: st.sum };
    }
    if (st.phase === 'skip') return { phase: 'v', circle: st.circle, sum: st.sum };
    if (v > 9) return undefined;
    if (st.phase === 'circ') {
      return st.sum <= v ? { phase: 'v', circle: v, sum: st.sum } : undefined;
    }
    const ns = st.sum + v;
    if (ns > 9 || (st.circle > 0 && ns > st.circle)) return undefined;
    return { phase: 'v', circle: st.circle, sum: ns };
  },
  accept: st => st.phase === 'v' && st.circle > 0 && st.sum === st.circle,
}, shape);

const blocks2x2 = [];
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 8; c++) {
    blocks2x2.push([cellAt(r, c), cellAt(r, c + 1), cellAt(r + 1, c), cellAt(r + 1, c + 1)]);
  }
}

const disjointArrowsKey = Pair.fnToKey((a, b) => a === 11 || b === 11, shape);

const buildArrowGroup = (overlay, lenVar, pairs, label) => [
  new ContainExact('1', ...overlay.cells()),
  new ContainExact('10', ...overlay.cells()),
  ...[2, 3, 4, 5, 6, 7, 8, 9].map(p => new NFA(atMostOneSpec(p), `${label} unique pos ${p}`, overlay.cells())),
  ...cells.map(c => new NFA(arrowStepSpec, `${label} step`, [lenVar, overlay.at(c), ...graph.kingNeighbours(c).map(n => overlay.at(n))])),
  ...blocks2x2.map(([tl, tr, bl, br]) => new NFA(selfCrossSpec, `${label} no cross`, [lenVar, overlay.at(tl), overlay.at(br), overlay.at(tr), overlay.at(bl)])),
  new NFA(arrowSumSpec, `${label} sum`, pairs),
];

const arrowConstraints = [
  arr1.toVar('arrow 1 positions'),
  arr2.toVar('arrow 2 positions'),
  new Var('L', 'arrow shaft lengths', 2),
  new Given('VL1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
  new Given('VL2', 1, 2, 3, 4, 5, 6, 7, 8, 9),
  ...cells.map(c => new Pair(disjointArrowsKey, 'arrows cell-disjoint', arr1.at(c), arr2.at(c))),
  ...buildArrowGroup(arr1, 'VL1', arr1Pairs, 'arrow 1'),
  ...buildArrowGroup(arr2, 'VL2', arr2Pairs, 'arrow 2'),
  ...blocks2x2.flatMap(([tl, tr, bl, br]) => [
    new NFA(crossArrowSpec, 'arrows no cross A', ['VL1', arr1.at(tl), arr1.at(br), 'VL2', arr2.at(tr), arr2.at(bl)]),
    new NFA(crossArrowSpec, 'arrows no cross B', ['VL1', arr1.at(tr), arr1.at(bl), 'VL2', arr2.at(tl), arr2.at(br)]),
  ]),
];

// Drawn Arrow 1 path from background image: (-1,2)-(0,1)-(0,0)-(1,-1)-(2,0)-(2,1)-(3,1).
// NFA over [VL1, VA(P0)..VA(P6)] allowing either orientation and any further extension.
const arrow1DrawnSpec = NFA.encodeSpec({
  startState: { phase: 'len', dir: '', len: 0, step: 0, exp: 0 },
  transition: (st, v) => {
    if (st.phase === 'len') {
      return v >= 6 && v <= 9 ? { phase: 'p0', dir: '', len: v, step: 0, exp: 0 } : undefined;
    }
    if (st.phase === 'p0') {
      if (v >= 1 && v + 5 <= st.len) {
        return { phase: 'mid', dir: 'F', len: st.len, step: 1, exp: v + 1 };
      }
      if (v === 10) {
        return { phase: 'mid', dir: 'R', len: st.len, step: 1, exp: st.len };
      }
      if (v >= 7 && v <= st.len) {
        return { phase: 'mid', dir: 'R', len: st.len, step: 1, exp: v - 1 };
      }
      return undefined;
    }
    if (st.phase === 'mid') {
      if (v !== st.exp) return undefined;
      if (st.step < 5) {
        return {
          phase: 'mid',
          dir: st.dir,
          len: st.len,
          step: st.step + 1,
          exp: st.dir === 'F' ? st.exp + 1 : st.exp - 1,
        };
      }
      const lastExp = st.dir === 'F'
        ? (st.exp === st.len ? 10 : st.exp + 1)
        : st.exp - 1;
      return { phase: 'last', dir: '', len: 0, step: 0, exp: lastExp };
    }
    if (st.phase === 'last') {
      return v === st.exp ? { phase: 'ok', dir: '', len: 0, step: 0, exp: 0 } : undefined;
    }
    return undefined;
  },
  accept: st => st.phase === 'ok',
}, shape);

// Drawn Arrow 2 step leaving (0,2) into (0,3): circle(10) if VL2=2, else shaft pos 3.
const arr2NextKey = Pair.fnToKey(
  (len, v) => (len === 2 ? v === 10 : (len >= 3 && len <= 9 && v === 3)),
  shape,
);

// Drawn relative geometry in the 3x3 patch (from dashed cage lines, totals, and background strokes).
const arrow1RelPath = [[-1, 2], [0, 1], [0, 0], [1, -1], [2, 0], [2, 1], [3, 1]];
const emptyArrowRel = [[1, 0], [1, 1], [2, 2]];

const buildPlacementBranch = (r0, c0) => {
  const rel = (dr, dc) => cellAt(r0 + dr, c0 + dc);
  const idx = (r, c) => (r - 1) * 9 + (c - 1);

  // Per-cell allowed VK values from drawn cage interiors, walls, and top-left-most totals.
  const fixedCage = new Map([
    [rel(0, 0), 5],
    [rel(0, 2), 1], [rel(0, 3), 1],
    [rel(1, 2), 2], [rel(1, 3), 2],
    [rel(2, 1), 3], [rel(2, 2), 3], [rel(2, 3), 3], [rel(3, 1), 3], [rel(3, 2), 3],
    [rel(0, 1), 4], [rel(1, 0), 4], [rel(1, 1), 4], [rel(2, 0), 4], [rel(2, -1), 4],
  ]);

  const forbiddenCage = new Map();
  const forbid = (c, k) => {
    if (!forbiddenCage.has(c)) forbiddenCage.set(c, new Set());
    forbiddenCage.get(c).add(k);
  };
  // Drawn walls exiting the patch: reflex corner excludes (3,3) from C; D's walls exclude (-1,1), (1,-1), (3,0).
  forbid(rel(3, 3), 3);
  forbid(rel(-1, 1), 4);
  forbid(rel(1, -1), 4);
  forbid(rel(3, 0), 4);

  const aStart = idx(r0, c0 + 2);
  const bStart = idx(r0 + 1, c0 + 2);
  const cStart = idx(r0 + 2, c0 + 1);
  const dBeforeCells = [];
  const dAnchor = idx(r0, c0 + 1);

  for (let r = 1; r <= 9; r++) {
    for (let c = 1; c <= 9; c++) {
      const cell = cellAt(r, c);
      const pos = idx(r, c);
      if (pos < aStart) forbid(cell, 1);
      if (pos < bStart) forbid(cell, 2);
      if (pos < cStart) forbid(cell, 3);
      if (pos < dAnchor) dBeforeCells.push(cage.at(cell));
    }
  }

  const cagePins = [];
  for (const cell of cells) {
    if (fixedCage.has(cell)) {
      cagePins.push(new Given(cage.at(cell), fixedCage.get(cell)));
    } else if (forbiddenCage.has(cell)) {
      const bad = forbiddenCage.get(cell);
      const allowed = [1, 2, 3, 4, 5].filter(v => !bad.has(v));
      cagePins.push(new Given(cage.at(cell), ...allowed));
    }
  }

  return new And([
    new Given('VR', r0),
    new Given('VC', c0),
    ...cagePins,
    new ContainAtLeast(4, ...dBeforeCells),
    new NFA(arrow1DrawnSpec, 'arrow 1 drawn', ['VL1', ...arrow1RelPath.map(([dr, dc]) => arr1.at(rel(dr, dc)))]),
    new Given(arr2.at(rel(1, 2)), 1),
    new Given(arr2.at(rel(0, 2)), 2),
    new Pair(arr2NextKey, 'arrow 2 step from (0,2)', 'VL2', arr2.at(rel(0, 3))),
    ...emptyArrowRel.flatMap(([dr, dc]) => [
      new Given(arr1.at(rel(dr, dc)), 11),
      new Given(arr2.at(rel(dr, dc)), 11),
    ]),
  ]);
};

const placements = [];
for (let r0 = 2; r0 <= 6; r0++) {
  for (let c0 = 2; c0 <= 6; c0++) {
    placements.push(buildPlacementBranch(r0, c0));
  }
}

return [
  shape,
  boardDomains,
  new Indexing('R', ...cells),
  new Var('R', 'patch top row', 1),
  new Var('C', 'patch left col', 1),
  new Given('VR', 2, 3, 4, 5, 6),
  new Given('VC', 2, 3, 4, 5, 6),
  ...cageConstraints,
  ...arrowConstraints,
  new Or(placements),
];
