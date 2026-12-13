// Title: Terran V Zerg Sudoku
// Author: Matt Iverson
// Video: https://www.youtube.com/watch?v=-2huF9FMi2I
// Source: https://cracking-the-cryptic.web.app/sudoku/M3DN73JQf4

// Rules (from the video rules panel and presentation):
// 1. Normal 9x9 Sudoku rules apply (digits 1-9 in every row, column, and 3x3 box).
// 2. Zerg creep: all odd digits (purple) form one orthogonally connected region.
//    Pre-shaded empty purple cells must therefore contain odd digits (1, 3, 5, 7, 9).
//    Pre-shaded orange cells are even; all 13 already hold even givens.
// 3. Terran path: starting at R1C9 (given 8) and ending at R9C1 (given 9), move N cells
//    orthogonally in one direction (where N is the digit in the current landing cell),
//    turn 90 degrees, and repeat until landing on R9C1, with no parity restriction on
//    landing cells. Outside green/red squares visually frame R1C9 and R9C1.
//
// Omissions: none.

// Widen the value alphabet to 1..14 to encode exact shortest-path distances in base 13:
// values 1..13 represent base-13 digits 0..12, covering distances 0..168 (strictly above
// the 162 states (cell, nextAxis) of a 9x9 board); (hi=14, lo=1) encodes unreachable (INF).
const BASE = 13;
const INF_HI = 14;
const shape = new Shape('9x9', INF_HI);
const graph = cellGraph(shape);

// 24 givens from the puzzle grid (11 odd/purple, 13 even/orange).
const givenEntries = [
  ['R1C1', 6], ['R1C3', 9], ['R1C6', 7], ['R1C9', 8],
  ['R2C2', 8], ['R2C5', 6], ['R2C8', 9],
  ['R3C1', 7], ['R3C4', 4], ['R3C7', 5],
  ['R4C3', 7], ['R4C6', 8], ['R4C9', 5],
  ['R5C2', 6], ['R5C5', 4],
  ['R6C4', 6], ['R6C7', 4],
  ['R7C3', 4], ['R7C9', 6],
  ['R8C5', 5], ['R8C8', 7],
  ['R9C1', 9], ['R9C4', 7], ['R9C7', 8],
];
const givenMap = new Map(givenEntries);

// 4 empty purple-shaded cells (Zerg creep = odd digits).
const oddCells = ['R5C8', 'R6C1', 'R7C6', 'R8C2'];

// Four 9x9 distance overlays encoding exact shortest-path distance to R9C1 from each
// state (cell, nextAxis):
//   VHH/VHL: high/low base-13 digits for state (cell, next move horizontal)
//   VVH/VVL: high/low base-13 digits for state (cell, next move vertical)
// Shortest distance to R9C1 is uniquely determined by the grid digits, avoiding
// multiple auxiliary completions when a grid admits more than one valid path.
const hh = graph.makeOverlay('VHH');
const hl = graph.makeOverlay('VHL');
const vh = graph.makeOverlay('VVH');
const vl = graph.makeOverlay('VVL');

// NFA for D(u) = 1 + D(v) over [hi_u, hi_v, lo_u, lo_v], with INF = (14, 1).
// Rejects non-canonical INF (lo != 1) and lo > BASE.
const step1Spec = NFA.encodeSpec({
  startState: { p: 'hu' },
  transition: (s, v) => {
    switch (s.p) {
      case 'hu':
        return v === INF_HI ? { p: 'hv_inf' } : { p: 'hv', hu: v };
      case 'hv_inf':
        return v === INF_HI ? { p: 'lu_inf' } : undefined;
      case 'hv':
        if (v === s.hu) return { p: 'lu_same' };
        if (v === s.hu - 1) return { p: 'lu_carry' };
        return undefined;
      case 'lu_inf':
        return v === 1 ? { p: 'lv_inf' } : undefined;
      case 'lu_same':
        return (v >= 2 && v <= BASE) ? { p: 'lv_eq', need: v - 1 } : undefined;
      case 'lu_carry':
        return v === 1 ? { p: 'lv_eq', need: BASE } : undefined;
      case 'lv_inf':
        return v === 1 ? { p: 'ok' } : undefined;
      case 'lv_eq':
        return v === s.need ? { p: 'ok' } : undefined;
      default:
        return undefined;
    }
  },
  accept: s => s.p === 'ok',
}, shape);

// Helper classifying hi_v relative to finite hi_u:
//   -1: borrow/carry (hi_v === hi_u - 1, valid only when lo_u = 1 and lo_v = BASE)
//    0: same high digit (hi_v === hi_u, valid when lo_v >= lo_u - 1)
//    1: strictly larger finite high digit (hi_u < hi_v < INF_HI)
//    2: unreachable INF (hi_v === INF_HI, requires lo_v = 1)
const classifyHi = (hu, hv) => {
  if (hv === INF_HI) return 2;
  if (hv === hu - 1) return -1;
  if (hv === hu) return 0;
  if (hv > hu) return 1;
  return null;
};

// NFA for D(u) = 1 + min(D(v1), D(v2)) over [hi_u, hi_v1, hi_v2, lo_u, lo_v1, lo_v2].
// Reads high digits first to discard hi_u and keep only the bounded relations (r1, r2),
// then checks low digits and requires at least one neighbor to attain the minimum.
const step2Spec = NFA.encodeSpec({
  startState: { p: 'hu' },
  transition: (s, v) => {
    switch (s.p) {
      case 'hu':
        return v === INF_HI ? { p: 'h1_inf' } : { p: 'h1', hu: v };
      case 'h1_inf':
        return v === INF_HI ? { p: 'h2_inf' } : undefined;
      case 'h2_inf':
        return v === INF_HI ? { p: 'lu_inf' } : undefined;
      case 'lu_inf':
        return v === 1 ? { p: 'l1_inf' } : undefined;
      case 'l1_inf':
        return v === 1 ? { p: 'l2_inf' } : undefined;
      case 'l2_inf':
        return v === 1 ? { p: 'ok' } : undefined;
      case 'h1': {
        const r1 = classifyHi(s.hu, v);
        return r1 === null ? undefined : { p: 'h2', hu: s.hu, r1 };
      }
      case 'h2': {
        const r2 = classifyHi(s.hu, v);
        if (r2 === null) return undefined;
        if (s.r1 >= 1 && r2 >= 1) return undefined;
        return { p: 'lu', r1: s.r1, r2 };
      }
      case 'lu': {
        if (v > BASE) return undefined;
        if ((s.r1 === -1 || s.r2 === -1) && v !== 1) return undefined;
        return { p: 'l1', r1: s.r1, r2: s.r2, lu: v };
      }
      case 'l1': {
        if (v > BASE) return undefined;
        let hit1 = false;
        if (s.r1 === -1) {
          if (v !== BASE) return undefined;
          hit1 = true;
        } else if (s.r1 === 0) {
          if (v < s.lu - 1) return undefined;
          hit1 = (v === s.lu - 1);
        } else if (s.r1 === 2) {
          if (v !== 1) return undefined;
        }
        if (!hit1 && s.r2 >= 1) return undefined;
        return { p: 'l2', r2: s.r2, lu: s.lu, hit1 };
      }
      case 'l2': {
        if (v > BASE) return undefined;
        let hit2 = false;
        if (s.r2 === -1) {
          if (v !== BASE) return undefined;
          hit2 = true;
        } else if (s.r2 === 0) {
          if (v < s.lu - 1) return undefined;
          hit2 = (v === s.lu - 1);
        } else if (s.r2 === 2) {
          if (v !== 1) return undefined;
        }
        return (s.hit1 || hit2) ? { p: 'ok' } : undefined;
      }
      default:
        return undefined;
    }
  },
  accept: s => s.p === 'ok',
}, shape);

// Canonical (hi, lo) domain invariant: lo in 1..BASE, and hi === INF_HI implies lo === 1.
const validPairKey = Pair.fnToKey((hi, lo) => (hi === INF_HI ? lo === 1 : lo <= BASE), shape);
// Start R1C9 must reach R9C1 via at least one initial move direction (horizontal or vertical).
const startReachKey = Pair.fnToKey((a, b) => a < INF_HI || b < INF_HI, shape);

const boardCells = graph.cells();
const digits1to9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// Build the Bellman-Ford shortest-distance recurrence for one non-goal state (cell, axis).
const stateRecurrence = (cell, axis) => {
  const { row, col } = parseCellId(cell);
  const srcHi = axis === 'H' ? hh.at(cell) : vh.at(cell);
  const srcLo = axis === 'H' ? hl.at(cell) : vl.at(cell);
  const dstHiOv = axis === 'H' ? vh : hh;
  const dstLoOv = axis === 'H' ? vl : hl;

  const allowedDigits = givenMap.has(cell) ? [givenMap.get(cell)] : digits1to9;
  const deadDigits = [];
  const liveBranches = [];

  for (const d of allowedDigits) {
    const targets = [];
    if (axis === 'H') {
      if (col - d >= 1) targets.push(makeCellId(row, col - d));
      if (col + d <= 9) targets.push(makeCellId(row, col + d));
    } else {
      if (row - d >= 1) targets.push(makeCellId(row - d, col));
      if (row + d <= 9) targets.push(makeCellId(row + d, col));
    }
    if (targets.length === 0) {
      deadDigits.push(d);
    } else if (targets.length === 1) {
      const [t] = targets;
      const step = new NFA(step1Spec, 'terran_step1', srcHi, dstHiOv.at(t), srcLo, dstLoOv.at(t));
      liveBranches.push(givenMap.has(cell) ? step : new And([new Given(cell, d), step]));
    } else {
      const [t1, t2] = targets;
      const step = new NFA(
        step2Spec, 'terran_step2',
        srcHi, dstHiOv.at(t1), dstHiOv.at(t2),
        srcLo, dstLoOv.at(t1), dstLoOv.at(t2),
      );
      liveBranches.push(givenMap.has(cell) ? step : new And([new Given(cell, d), step]));
    }
  }

  const branches = [...liveBranches];
  if (deadDigits.length > 0) {
    const setInf = [new Given(srcHi, INF_HI), new Given(srcLo, 1)];
    branches.push(
      givenMap.has(cell)
        ? new And(setInf)
        : new And([new Given(cell, ...deadDigits), ...setInf]),
    );
  }
  return branches.length === 1 ? branches[0] : new Or(branches);
};

const nonGoalCells = boardCells.filter(c => c !== 'R9C1');

return [
  shape,
  // Restrict main-grid cells back to standard Sudoku digits 1..9.
  graph.makeReplicate(new Given('R1C1', ...digits1to9)),
  // Givens and pre-shaded odd (purple) cells.
  ...givenEntries.map(([cell, digit]) => new Given(cell, digit)),
  ...oddCells.map(cell => new Given(cell, 1, 3, 5, 7, 9)),
  // Rule 2: Zerg creep (odd digits) forms one orthogonally connected region.
  new ConnectedValues('', [1, 3, 5, 7, 9]),
  // Rule 3: Terran shortest-distance-to-goal overlays and recurrences.
  hh.toVar('terran_dist_h_hi'),
  hl.toVar('terran_dist_h_lo'),
  vh.toVar('terran_dist_v_hi'),
  vl.toVar('terran_dist_v_lo'),
  ...boardCells.map(c => new Pair(validPairKey, 'valid_dist_h', hh.at(c), hl.at(c))),
  ...boardCells.map(c => new Pair(validPairKey, 'valid_dist_v', vh.at(c), vl.at(c))),
  // Goal R9C1 has distance 0 (hi=1, lo=1) regardless of arrival axis.
  new Given(hh.at('R9C1'), 1),
  new Given(hl.at('R9C1'), 1),
  new Given(vh.at('R9C1'), 1),
  new Given(vl.at('R9C1'), 1),
  // Recurrence for every non-goal (cell, axis) state.
  ...nonGoalCells.map(c => stateRecurrence(c, 'H')),
  ...nonGoalCells.map(c => stateRecurrence(c, 'V')),
  // Start R1C9 must reach R9C1.
  new Pair(startReachKey, 'terran_start_reaches_goal', hh.at('R1C9'), vh.at('R1C9')),
];
