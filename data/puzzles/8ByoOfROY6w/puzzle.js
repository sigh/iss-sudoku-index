// Title: Chocolate Banana Sandwiches
// Author: Scojo
// Video: https://www.youtube.com/watch?v=8ByoOfROY6w
// Source: https://sudokupad.app/f2DNr9b4tb

// Rules encoded (all clauses; no omissions):
// - Normal 9x9 sudoku rules (rows, columns, 3x3 boxes hold 1-9).
// - Shade some cells so every orthogonally connected shaded group is a
//   rectangle (including squares) and every orthogonally connected unshaded
//   group is non-rectangular.
// - Each circled cell's digit equals the size of its orthogonally connected
//   shaded or unshaded group.
// - Clues above columns give the sum of shaded digits strictly between 1 and 9
//   in that column; clues left of rows give the sum of unshaded digits strictly
//   between 1 and 9 in that row.
//
// Shape uses 16 values so four 9x9 Var overlays fit without widening past
// MAX_NUM_VALUES:
// - VS (1=unshaded, 2=shaded): binary shading.
// - VD (1..16): 1 on shaded cells and unshaded L-corners (the corner cell of a
//   2x2 with 3 unshaded and 1 shaded cell); otherwise 1 + BFS distance inside
//   the unshaded group to the nearest L-corner. A connected group is
//   non-rectangular iff it contains an L-corner, and any shortest path to the
//   nearest L-corner is Manhattan-monotone, capping BFS distance at 15 on 9x9.
// - VL (1=uncircled group, 2..15=canonical smallest circle index + 2 in group):
//   component label for every group containing at least one of the 14 circles.
// - VP (1..9): 1 on uncircled cells and each circled group's canonical circle
//   root; otherwise 1 + BFS distance inside the group from that root (at most
//   8, since a circled group's size equals its sudoku digit <= 9).

const UNSHADED = 1;
const SHADED = 2;
const NO_CIRCLE = 1;

const shape = new Shape('9x9', 16);
const graph = cellGraph(shape);
const allCells = graph.cells();

const shade = graph.makeOverlay('VS');
const uDist = graph.makeOverlay('VD');
const label = graph.makeOverlay('VL');
const cDist = graph.makeOverlay('VP');

const range = (lo, hi) =>
  Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

// 14 white circles drawn in the puzzle grid (all of C5 plus 5 other cells).
const circles = [
  'R1C1', 'R1C5', 'R1C8',
  'R2C5',
  'R3C5', 'R3C7',
  'R4C5',
  'R5C5', 'R5C8',
  'R6C5',
  'R7C5',
  'R8C5',
  'R9C3', 'R9C5',
];
const circleIndex = new Map(circles.map((cell, i) => [cell, i]));

// Outside column clues drawn above C2, C5, C8 (shaded sandwich sums).
const colClues = [
  [2, 13],
  [5, 15],
  [8, 14],
];

// Outside row clues drawn left of R2, R5, R8 (unshaded sandwich sums).
const rowClues = [
  [2, 30],
  [5, 15],
  [8, 18],
];

// All undirected orthogonal edges of the 9x9 grid.
const edges = allCells.flatMap(cell =>
  [[0, 1], [1, 0]]
    .map(([dr, dc]) => graph.step(cell, dr, dc))
    .filter(Boolean)
    .map(nbr => [cell, nbr]));

// Domain restrictions back from the 16-value shape.
const domainRules = [
  graph.makeReplicate(new Given('R1C1', ...range(1, 9))),
  shade.makeReplicate(new Given(shade.at('R1C1'), UNSHADED, SHADED)),
  label.makeReplicate(new Given(label.at('R1C1'), ...range(1, 15))),
  cDist.makeReplicate(new Given(cDist.at('R1C1'), ...range(1, 9))),
  // Each circle belongs to its own group, so its canonical label is in 2..i+2.
  ...circles.map((cell, i) =>
    new Given(label.at(cell), ...range(2, i + 2))),
];

// Shaded rectangles: a connected set is a rectangle iff no 2x2 block has 3
// cells in it and 1 outside. State { step, count } counts shaded cells across
// the 4 cells of a 2x2 block and rejects count === 3 at step 4.
const no3ShadedSpec = NFA.encodeSpec({
  startState: { step: 0, count: 0 },
  transition: ({ step, count }, v) => {
    if (step >= 4 || (v !== UNSHADED && v !== SHADED)) return undefined;
    const nextCount = count + (v === SHADED ? 1 : 0);
    if (step + 1 === 4 && nextCount === 3) return undefined;
    return { step: step + 1, count: nextCount };
  },
  accept: ({ step }) => step === 4,
}, shape);

const topLefts8x8 = allCells.filter(cell => {
  const { row, col } = parseCellId(cell);
  return row <= 8 && col <= 8;
});

const shadedRectangles = [
  shade.makeReplicate(
    new NFA(no3ShadedSpec, 'rect-2x2', ...shade.at(graph.block('R1C1', 2, 2))),
    shade.at(topLefts8x8)),
];

// Unshaded non-rectangularity (part 1): L-corner definition and shaded pin on
// VD. For shaded cells, pins VD=1 (p='done'). For unshaded cells, records
// z=(VD===1) and checks whether at least one adjacent 2x2 quadrant has both
// orthogonal neighbours unshaded and the diagonal neighbour shaded; accepts
// (p='ok') iff that boolean matches z. Three specs cover 1, 2, or 4 quadrants
// without repeating cells in the NFA input.
const cornerLSpec = NFA.encodeSpec({
  startState: { p: 'self' },
  transition: (s, v) => {
    if (s.p === 'done') {
      return (v === UNSHADED || v === SHADED) ? s : undefined;
    }
    if (s.p === 'self') {
      if (v === SHADED) return { p: 'sh' };
      if (v === UNSHADED) return { p: 'u' };
      return undefined;
    }
    if (s.p === 'sh') return v === 1 ? { p: 'done' } : undefined;
    if (s.p === 'u') return { p: 'o1', z: v === 1 ? 1 : 0 };
    if (v !== UNSHADED && v !== SHADED) return undefined;
    if (s.p === 'o1') return { p: 'o2', z: s.z, a: v === UNSHADED ? 1 : 0 };
    if (s.p === 'o2') {
      return { p: 'd', z: s.z, both: (s.a && v === UNSHADED) ? 1 : 0 };
    }
    if (s.p === 'd') {
      const hit = (s.both && v === SHADED) ? 1 : 0;
      return hit === s.z ? { p: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: s => s.p === 'done' || s.p === 'ok',
}, shape);

const edgeLSpec = NFA.encodeSpec({
  startState: { p: 'self' },
  transition: (s, v) => {
    if (s.p === 'done') {
      return (v === UNSHADED || v === SHADED) ? s : undefined;
    }
    if (s.p === 'self') {
      if (v === SHADED) return { p: 'sh' };
      if (v === UNSHADED) return { p: 'u' };
      return undefined;
    }
    if (s.p === 'sh') return v === 1 ? { p: 'done' } : undefined;
    if (s.p === 'u') return { p: 'shd', z: v === 1 ? 1 : 0 };
    if (v !== UNSHADED && v !== SHADED) return undefined;
    if (s.p === 'shd') return { p: 'o1', z: s.z, shd: v === UNSHADED ? 1 : 0 };
    if (s.p === 'o1') {
      return { p: 'd1', z: s.z, shd: s.shd, a: v === UNSHADED ? 1 : 0 };
    }
    if (s.p === 'd1') {
      const f = (s.shd && s.a && v === SHADED) ? 1 : 0;
      return { p: 'o2', z: s.z, shd: s.shd, f };
    }
    if (s.p === 'o2') {
      return { p: 'd2', z: s.z, shd: s.shd, f: s.f, a: v === UNSHADED ? 1 : 0 };
    }
    if (s.p === 'd2') {
      const f = (s.f || (s.shd && s.a && v === SHADED)) ? 1 : 0;
      return f === s.z ? { p: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: s => s.p === 'done' || s.p === 'ok',
}, shape);

const interiorLSpec = NFA.encodeSpec({
  startState: { p: 'self' },
  transition: (s, v) => {
    if (s.p === 'done') {
      return (v === UNSHADED || v === SHADED) ? s : undefined;
    }
    if (s.p === 'self') {
      if (v === SHADED) return { p: 'sh' };
      if (v === UNSHADED) return { p: 'u' };
      return undefined;
    }
    if (s.p === 'sh') return v === 1 ? { p: 'done' } : undefined;
    if (s.p === 'u') return { p: 'N', z: v === 1 ? 1 : 0 };
    if (v !== UNSHADED && v !== SHADED) return undefined;
    if (s.p === 'N') return { p: 'W', z: s.z, n: v === UNSHADED ? 1 : 0 };
    if (s.p === 'W') {
      return { p: 'NW', z: s.z, n: s.n, w: v === UNSHADED ? 1 : 0 };
    }
    if (s.p === 'NW') {
      const f = (s.n && s.w && v === SHADED) ? 1 : 0;
      return { p: 'E', z: s.z, f, n: s.n, w: s.w };
    }
    if (s.p === 'E') {
      return { p: 'NE', z: s.z, f: s.f, n: s.n, w: s.w, e: v === UNSHADED ? 1 : 0 };
    }
    if (s.p === 'NE') {
      const f = (s.f || (s.n && s.e && v === SHADED)) ? 1 : 0;
      return { p: 'S', z: s.z, f, w: s.w, e: s.e };
    }
    if (s.p === 'S') {
      return { p: 'SE', z: s.z, f: s.f, w: s.w, e: s.e, s: v === UNSHADED ? 1 : 0 };
    }
    if (s.p === 'SE') {
      const f = (s.f || (s.s && s.e && v === SHADED)) ? 1 : 0;
      return { p: 'SW', z: s.z, f, w: s.w, s: s.s };
    }
    if (s.p === 'SW') {
      const f = (s.f || (s.s && s.w && v === SHADED)) ? 1 : 0;
      return f === s.z ? { p: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: s => s.p === 'done' || s.p === 'ok',
}, shape);

const lCornerRules = allCells.map(cell => {
  const { row, col } = parseCellId(cell);
  const s = (dr, dc) => shade.at(graph.step(cell, dr, dc));
  const top = row === 1;
  const bot = row === 9;
  const left = col === 1;
  const right = col === 9;
  if ((top || bot) && (left || right)) {
    const dr = top ? 1 : -1;
    const dc = left ? 1 : -1;
    return new NFA(cornerLSpec, 'l-corner',
      shade.at(cell), uDist.at(cell), s(dr, 0), s(0, dc), s(dr, dc));
  }
  if (top || bot) {
    const dr = top ? 1 : -1;
    return new NFA(edgeLSpec, 'l-edge',
      shade.at(cell), uDist.at(cell),
      s(dr, 0), s(0, -1), s(dr, -1), s(0, 1), s(dr, 1));
  }
  if (left || right) {
    const dc = left ? 1 : -1;
    return new NFA(edgeLSpec, 'l-edge',
      shade.at(cell), uDist.at(cell),
      s(0, dc), s(-1, 0), s(-1, dc), s(1, 0), s(1, dc));
  }
  return new NFA(interiorLSpec, 'l-int',
    shade.at(cell), uDist.at(cell),
    s(-1, 0), s(0, -1), s(-1, -1),
    s(0, 1), s(-1, 1),
    s(1, 0), s(1, 1), s(1, -1));
});

// Unshaded non-rectangularity (part 2): VD descent. Reads [VD(c), VS(n1),
// VD(n1), ...]; if VD(c)=1 jumps to p='done', else requires some neighbour
// with VS=UNSHADED and VD=VD(c)-1 (tracked in need).
const uDistDescentSpec = NFA.encodeSpec({
  startState: { p: 'self' },
  transition: (s, v) => {
    if (s.p === 'done') return s;
    if (s.p === 'self') {
      return v === 1 ? { p: 'done' } : { p: 'ns', need: v - 1 };
    }
    if (s.p === 'ns') {
      if (v !== UNSHADED && v !== SHADED) return undefined;
      return { p: 'nd', need: s.need, u: v === UNSHADED ? 1 : 0 };
    }
    if (s.p === 'nd') {
      if (s.u === 1 && v === s.need) return { p: 'done' };
      return { p: 'ns', need: s.need };
    }
    return undefined;
  },
  accept: s => s.p === 'done',
}, shape);

const uDistDescentRules = allCells.map(cell => new NFA(
  uDistDescentSpec, 'udist-down',
  uDist.at(cell),
  ...graph.neighbours(cell).flatMap(n => [shade.at(n), uDist.at(n)])));

// Unshaded non-rectangularity (part 3): BFS distance edge bound on VD so VD is
// uniquely determined by VS. Reads [VS(u), VS(v), VD(u), VD(v)]; if both are
// UNSHADED, requires |VD(u) - VD(v)| <= 1.
const uDistEdgeSpec = NFA.encodeSpec({
  startState: { p: 'su' },
  transition: (s, v) => {
    if (s.p === 'done') return s;
    if (s.p === 'su') {
      if (v === SHADED) return { p: 'done' };
      if (v === UNSHADED) return { p: 'sv' };
      return undefined;
    }
    if (s.p === 'sv') {
      if (v === SHADED) return { p: 'done' };
      if (v === UNSHADED) return { p: 'du' };
      return undefined;
    }
    if (s.p === 'du') return { p: 'dv', a: v };
    if (s.p === 'dv') return Math.abs(s.a - v) <= 1 ? { p: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.p === 'done',
}, shape);

const uDistEdgeRules = edges.map(([u, v]) => new NFA(
  uDistEdgeSpec, 'udist-edge',
  shade.at(u), shade.at(v), uDist.at(u), uDist.at(v)));

// Circle groups (part 1): root pin between VL and VP per cell. On non-circles,
// VP=1 iff VL=NO_CIRCLE; on circle i (label i+2), VP=1 iff VL=i+2.
const nonCircleRootKey = Pair.fnToKey(
  (vl, vp) => (vl === NO_CIRCLE) === (vp === 1), shape);

const circleRootPairs = allCells.map(cell => {
  const idx = circleIndex.get(cell);
  if (idx === undefined) {
    return new Pair(nonCircleRootKey, 'vl-vp', label.at(cell), cDist.at(cell));
  }
  const ownLabel = idx + 2;
  const key = Pair.fnToKey((vl, vp) => (vl === ownLabel) === (vp === 1), shape);
  return new Pair(key, 'vl-vp-root', label.at(cell), cDist.at(cell));
});

// Circle groups (part 2): same-shade edge agreement on VL. Reads
// [VS(u), VS(v), VL(u), VL(v)]; if VS(u)===VS(v), requires VL(u)===VL(v).
const labelEdgeSpec = NFA.encodeSpec({
  startState: { p: 'su' },
  transition: (s, v) => {
    if (s.p === 'done') return s;
    if (s.p === 'su') {
      if (v !== UNSHADED && v !== SHADED) return undefined;
      return { p: 'sv', su: v };
    }
    if (s.p === 'sv') {
      if (v !== UNSHADED && v !== SHADED) return undefined;
      return v !== s.su ? { p: 'done' } : { p: 'lu' };
    }
    if (s.p === 'lu') return v <= 15 ? { p: 'lv', lu: v } : undefined;
    if (s.p === 'lv') return v === s.lu ? { p: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.p === 'done',
}, shape);

const labelEdgeRules = edges.map(([u, v]) => new NFA(
  labelEdgeSpec, 'vl-edge',
  shade.at(u), shade.at(v), label.at(u), label.at(v)));

// Circle groups (part 3): VP descent. Reads [VS(c), VP(c), VS(n1), VP(n1),
// ...]; if VP(c)=1 jumps to p='done', else requires some neighbour with the
// same shade and VP=VP(c)-1 (tracked in sc, need).
const cDistDescentSpec = NFA.encodeSpec({
  startState: { p: 'sc' },
  transition: (s, v) => {
    if (s.p === 'done') return s;
    if (s.p === 'sc') {
      if (v !== UNSHADED && v !== SHADED) return undefined;
      return { p: 'dp', sc: v };
    }
    if (s.p === 'dp') {
      if (v === 1) return { p: 'done' };
      if (v >= 2 && v <= 9) return { p: 'ns', sc: s.sc, need: v - 1 };
      return undefined;
    }
    if (s.p === 'ns') {
      if (v !== UNSHADED && v !== SHADED) return undefined;
      return { p: 'nd', sc: s.sc, need: s.need, m: v === s.sc ? 1 : 0 };
    }
    if (s.p === 'nd') {
      if (v > 9) return undefined;
      if (s.m === 1 && v === s.need) return { p: 'done' };
      return { p: 'ns', sc: s.sc, need: s.need };
    }
    return undefined;
  },
  accept: s => s.p === 'done',
}, shape);

const cDistDescentRules = allCells.map(cell => new NFA(
  cDistDescentSpec, 'vp-down',
  shade.at(cell), cDist.at(cell),
  ...graph.neighbours(cell).flatMap(n => [shade.at(n), cDist.at(n)])));

// Circle groups (part 4): BFS distance edge bound on VP so VP is uniquely
// determined by VS and VL. Reads [VS(u), VS(v), VP(u), VP(v)]; if
// VS(u)===VS(v), requires |VP(u) - VP(v)| <= 1.
const cDistEdgeSpec = NFA.encodeSpec({
  startState: { p: 'su' },
  transition: (s, v) => {
    if (s.p === 'done') return s;
    if (s.p === 'su') {
      if (v !== UNSHADED && v !== SHADED) return undefined;
      return { p: 'sv', su: v };
    }
    if (s.p === 'sv') {
      if (v !== UNSHADED && v !== SHADED) return undefined;
      return v !== s.su ? { p: 'done' } : { p: 'pu' };
    }
    if (s.p === 'pu') return v <= 9 ? { p: 'pv', a: v } : undefined;
    if (s.p === 'pv') {
      return (v <= 9 && Math.abs(s.a - v) <= 1) ? { p: 'done' } : undefined;
    }
    return undefined;
  },
  accept: s => s.p === 'done',
}, shape);

const cDistEdgeRules = edges.map(([u, v]) => new NFA(
  cDistEdgeSpec, 'vp-edge',
  shade.at(u), shade.at(v), cDist.at(u), cDist.at(v)));

// Circle groups (part 5): size count for each circle's canonical label. Reads
// [C_i, VL(C_i), ...VL(other 80 cells)]. If VL(C_i) < targetLabel, jumps to
// p='ign' (its size is counted at the earlier canonical circle); if
// VL(C_i) === targetLabel, counts occurrences of targetLabel starting from 1
// (for C_i itself) and accepts iff final count === digit(C_i).
const circleSizeRules = circles.map((cell, i) => {
  const targetLabel = i + 2;
  const spec = NFA.encodeSpec({
    startState: { p: 'd' },
    transition: (s, v) => {
      if (s.p === 'ign') return s;
      if (s.p === 'd') return v <= 9 ? { p: 'lbl', d: v } : undefined;
      if (s.p === 'lbl') {
        if (v === targetLabel) return { p: 'cnt', d: s.d, c: 1 };
        if (v >= 2 && v < targetLabel) return { p: 'ign' };
        return undefined;
      }
      if (s.p === 'cnt') {
        if (v > 15) return undefined;
        if (v === targetLabel) {
          return s.c + 1 <= s.d ? { p: 'cnt', d: s.d, c: s.c + 1 } : undefined;
        }
        return s;
      }
      return undefined;
    },
    accept: s => s.p === 'ign' || (s.p === 'cnt' && s.c === s.d),
  }, shape);
  const others = label.at(allCells.filter(c => c !== cell));
  return new NFA(spec, `csize-${i + 1}`, cell, label.at(cell), ...others);
});

// Circle groups (part 6): when a later circle C_i shares an earlier circle
// C_j's group (VL(C_i) === j+2), both circles must hold the same digit.
// Reads [VL(C_i), C_i, C_j]; skips to p='done' when VL(C_i) !== targetLabel,
// otherwise requires C_i === C_j.
const sharedCircleSpecs = circles.slice(0, -1).map((_, j) => {
  const targetLabel = j + 2;
  return NFA.encodeSpec({
    startState: { p: 'lbl' },
    transition: (s, v) => {
      if (s.p === 'done') return s;
      if (s.p === 'lbl') {
        return v === targetLabel ? { p: 'd1' } : { p: 'done' };
      }
      if (s.p === 'd1') return v <= 9 ? { p: 'd2', d: v } : undefined;
      if (s.p === 'd2') return v === s.d ? { p: 'done' } : undefined;
      return undefined;
    },
    accept: s => s.p === 'done',
  }, shape);
});

const sharedCircleDigitRules = circles.flatMap((cellI, i) =>
  circles.slice(0, i).map((cellJ, j) =>
    new NFA(sharedCircleSpecs[j], `cshare-${j + 1}-${i + 1}`,
      label.at(cellI), cellI, cellJ)));

// Shaded/unshaded sandwich sums: scans [VS(c1), c1, ..., VS(c9), c9].
// Phases: pre_s/pre_d before the first of {1,9}; in_s/in_d strictly between
// 1 and 9 accumulating sum of cells matching targetShade; done once the second
// crust is read with sum === targetSum.
const makeSandwichRule = (lineCells, targetSum, targetShade, tag) => {
  const spec = NFA.encodeSpec({
    startState: { p: 'pre_s' },
    transition: (s, v) => {
      if (s.p === 'done') return s;
      if (s.p === 'pre_s') {
        return (v === UNSHADED || v === SHADED) ? { p: 'pre_d' } : undefined;
      }
      if (s.p === 'pre_d') {
        if (v === 1 || v === 9) return { p: 'in_s', sum: 0 };
        if (v >= 2 && v <= 8) return { p: 'pre_s' };
        return undefined;
      }
      if (s.p === 'in_s') {
        if (v !== UNSHADED && v !== SHADED) return undefined;
        return { p: 'in_d', sum: s.sum, m: v === targetShade ? 1 : 0 };
      }
      if (s.p === 'in_d') {
        if (v === 1 || v === 9) {
          return s.sum === targetSum ? { p: 'done' } : undefined;
        }
        if (v >= 2 && v <= 8) {
          const next = s.sum + (s.m ? v : 0);
          return next <= targetSum ? { p: 'in_s', sum: next } : undefined;
        }
        return undefined;
      }
      return undefined;
    },
    accept: s => s.p === 'done',
  }, shape);
  return new NFA(spec, tag, ...lineCells.flatMap(c => [shade.at(c), c]));
};

const sandwichRules = [
  ...colClues.map(([col, total]) =>
    makeSandwichRule(graph.column(col), total, SHADED, `col-sand-${col}`)),
  ...rowClues.map(([row, total]) =>
    makeSandwichRule(graph.row(row), total, UNSHADED, `row-sand-${row}`)),
];

return [
  shape,
  shade.toVar('shade'),
  uDist.toVar('unshaded-L-dist'),
  label.toVar('circle-group'),
  cDist.toVar('circle-bfs-dist'),
  ...domainRules,
  ...shadedRectangles,
  ...lCornerRules,
  ...uDistDescentRules,
  ...uDistEdgeRules,
  ...circleRootPairs,
  ...labelEdgeRules,
  ...cDistDescentRules,
  ...cDistEdgeRules,
  ...circleSizeRules,
  ...sharedCircleDigitRules,
  ...sandwichRules,
];
