// Title: Six-pack Linked Sudokus
// Author: Genomico
// Video: https://www.youtube.com/watch?v=l32JZFKFEsE
// Source: https://cracking-the-cryptic.web.app/sudoku/Rpq6Nrrj8T

// Rules encoded (all clauses):
// - Six 6x6 Sudokus arranged in a 2x3 grid on a 13x20 canvas, separated by
//   single-cell corridors at R7, C7, and C14. Each 6x6 sub-grid has 1-6 in
//   every row, column, and 3x2 box (3 rows tall by 2 columns wide).
// - The 42 corridor circles act as shared outside clues for both adjacent
//   sub-grids, read inward into each sub-grid. Every circle touches at least
//   one variant whose clue lies in 1-6, so all circles take values in 1-6.
// - Two unused corridor intersection cells (R7C7, R7C14) are pinned to 0.
// - Variant outside clues:
//   1. Difference (TL): absolute difference of the first two digits.
//   2. Outside-2 (TM): digit appears in one of the first two cells.
//   3. Next-to-6 sum (TR): sum of all direct neighbours of 6 in the line.
//   4. Skyscraper (BL): count of visible digits (strict running maxima).
//   5. MaxAscending (BM): length of the longest contiguous strictly ascending
//      run of digits (e.g. 1-3-6 has length 3).
//   6. First seen odd/even (BR): if odd, the first odd digit seen; if even,
//      the first even digit seen.

const shape = new Shape('13x20', '0-6', 'Raw');

// Top-left [row, col] of each 6x6 sub-grid: TL, TM, TR, BL, BM, BR.
const SUBGRIDS = [
  [1, 1], [1, 8], [1, 15],
  [8, 1], [8, 8], [8, 15],
];

const rowLine = (r0, c0, dr, rev = false) => {
  const cells = Array.from({ length: 6 }, (_, i) => makeCellId(r0 + dr, c0 + i));
  return rev ? cells.reverse() : cells;
};

const colLine = (r0, c0, dc, rev = false) => {
  const cells = Array.from({ length: 6 }, (_, i) => makeCellId(r0 + i, c0 + dc));
  return rev ? cells.reverse() : cells;
};

// Every row, column, and 3x2 box of each 6x6 sub-grid contains 1-6 once each,
// which also excludes the padding value 0 from all 216 Sudoku cells.
const houses = SUBGRIDS.flatMap(([r0, c0]) => {
  const rows = Array.from({ length: 6 }, (_, r) => rowLine(r0, c0, r));
  const cols = Array.from({ length: 6 }, (_, c) => colLine(r0, c0, c));
  const boxes = [0, 3].flatMap(br =>
    [0, 2, 4].map(bc =>
      [0, 1, 2].flatMap(dr =>
        [0, 1].map(dc => makeCellId(r0 + br + dr, c0 + bc + dc))
      )
    )
  );
  return [...rows, ...cols, ...boxes].map(
    cells => new ContainExact('1_2_3_4_5_6', ...cells)
  );
});

// Two unused corridor intersection cells outside all sub-grids and circles.
const emptyCorridors = [
  new Given(makeCellId(7, 7), 0),
  new Given(makeCellId(7, 14), 0),
];

// Printed givens from the 13x20 grid: [row, col, digit].
const givens = [
  [1, 18, 6], [3, 16, 6], [5, 6, 3], [5, 10, 5], [5, 12, 4], [5, 19, 6],
  [6, 10, 4], [6, 12, 5], [6, 17, 6], [9, 18, 4], [9, 19, 5],
  [10, 5, 4], [11, 4, 2], [12, 6, 4],
].map(([r, c, v]) => new Given(makeCellId(r, c), v));

// --- 1. Difference (TL: R1-R6, C1-C6) ---

// Pair predicate for fixed difference d between two 1-6 digits.
const diffKey = d => Pair.fnToKey(
  (a, b) => a >= 1 && b >= 1 && Math.abs(a - b) === d,
  shape
);

// NFA over [circle, c0, c1]: circle in 1-5 equals |c0 - c1|.
// Phases: clue -> first (stores diff) -> second (stores diff, first) -> done.
const diffCircleSpec = NFA.encodeSpec({
  startState: { phase: 'clue' },
  transition: (s, v) => {
    if (v === 0) return undefined;
    if (s.phase === 'clue') return v <= 5 ? { phase: 'first', diff: v } : undefined;
    if (s.phase === 'first') return { phase: 'second', diff: s.diff, first: v };
    if (s.phase === 'second') {
      return Math.abs(s.first - v) === s.diff ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Printed top [col, diff] and left [row, diff] outside clues for Difference.
const diffFixed = [
  ...[[1, 3], [2, 1], [3, 2], [4, 3], [5, 2], [6, 5]].map(
    ([c, v]) => new Pair(diffKey(v), `diff${v}`, makeCellId(1, c), makeCellId(2, c))
  ),
  ...[[1, 1], [2, 1], [3, 1], [4, 2], [5, 1], [6, 4]].map(
    ([r, v]) => new Pair(diffKey(v), `diff${v}`, makeCellId(r, 1), makeCellId(r, 2))
  ),
];

// Right circles (R1C7-R6C7) reading left, bottom circles (R7C1-R7C6) reading up.
const diffCircles = [
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(diffCircleSpec, 'diffCircle', makeCellId(i + 1, 7), makeCellId(i + 1, 6), makeCellId(i + 1, 5))
  ),
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(diffCircleSpec, 'diffCircle', makeCellId(7, i + 1), makeCellId(6, i + 1), makeCellId(5, i + 1))
  ),
];

// --- 2. Outside-2 (TM: R1-R6, C8-C13) ---

// NFA over [circle, c0, c1]: circle in 1-6 matches c0 or c1.
// Phases: clue -> first (stores target) -> second (stores target, matched) -> done.
const outside2CircleSpec = NFA.encodeSpec({
  startState: { phase: 'clue' },
  transition: (s, v) => {
    if (v === 0) return undefined;
    if (s.phase === 'clue') return { phase: 'first', target: v };
    if (s.phase === 'first') return { phase: 'second', target: s.target, matched: v === s.target };
    if (s.phase === 'second') return (s.matched || v === s.target) ? { phase: 'done' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Printed top [col, digit] outside clues for Outside-2.
const outside2Fixed = [[8, 5], [9, 4], [10, 2], [11, 6], [12, 6], [13, 5]].map(
  ([c, v]) => new ContainAtLeast(String(v), makeCellId(1, c), makeCellId(2, c))
);

// Left (R1C7-R6C7), right (R1C14-R6C14), and bottom (R7C8-R7C13) circles.
const outside2Circles = [
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(outside2CircleSpec, 'out2Circle', makeCellId(i + 1, 7), makeCellId(i + 1, 8), makeCellId(i + 1, 9))
  ),
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(outside2CircleSpec, 'out2Circle', makeCellId(i + 1, 14), makeCellId(i + 1, 13), makeCellId(i + 1, 12))
  ),
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(outside2CircleSpec, 'out2Circle', makeCellId(7, 8 + i), makeCellId(6, 8 + i), makeCellId(5, 8 + i))
  ),
];

// --- 3. Next-to-6 sum (TR: R1-R6, C15-C20) ---

// NFA over [c0..c5]: sum of direct neighbours of 6 equals target.
// Phases: before (prev = preceding digit or 0 at start), just6 (stores left
// neighbour prev; accepts at end of line if prev === target when 6 is last),
// after (6 had a right neighbour and prev + right === target).
const nextTo6FixedSpec = target => NFA.encodeSpec({
  startState: { phase: 'before', prev: 0 },
  transition: (s, v) => {
    if (v === 0) return undefined;
    if (s.phase === 'before') {
      return v === 6 ? { phase: 'just6', prev: s.prev } : { phase: 'before', prev: v };
    }
    if (s.phase === 'just6') {
      return (v !== 6 && s.prev + v === target) ? { phase: 'after' } : undefined;
    }
    if (s.phase === 'after') return v !== 6 ? { phase: 'after' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'after' || (s.phase === 'just6' && s.prev === target),
}, shape);

// NFA over [circle, c0..c5]: same scan with target read from circle first.
const nextTo6CircleSpec = NFA.encodeSpec({
  startState: { phase: 'clue' },
  transition: (s, v) => {
    if (v === 0) return undefined;
    if (s.phase === 'clue') return { phase: 'before', target: v, prev: 0 };
    if (s.phase === 'before') {
      return v === 6
        ? { phase: 'just6', target: s.target, prev: s.prev }
        : { phase: 'before', target: s.target, prev: v };
    }
    if (s.phase === 'just6') {
      return (v !== 6 && s.prev + v === s.target) ? { phase: 'after' } : undefined;
    }
    if (s.phase === 'after') return v !== 6 ? { phase: 'after' } : undefined;
    return undefined;
  },
  accept: s => s.phase === 'after' || (s.phase === 'just6' && s.prev === s.target),
}, shape);

// Printed outside clues for Next-to-6 sum: top C16=5, right R2=3.
const nextTo6Fixed = [
  new NFA(nextTo6FixedSpec(5), 'nextTo6_5', ...colLine(1, 15, 1)),
  new NFA(nextTo6FixedSpec(3), 'nextTo6_3', ...rowLine(1, 15, 1)),
];

// Left (R1C14-R6C14) and bottom (R7C15-R7C20) circles; rule is line-symmetric.
const nextTo6Circles = [
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(nextTo6CircleSpec, 'nextTo6Circle', makeCellId(i + 1, 14), ...rowLine(1, 15, i))
  ),
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(nextTo6CircleSpec, 'nextTo6Circle', makeCellId(7, 15 + i), ...colLine(1, 15, i))
  ),
];

// --- 4. Skyscraper (BL: R8-R13, C1-C6) ---
// Built-in Skyscraper requires a Sudoku grid and rejects Raw, so encoded as NFA.

// NFA over [c0..c5]: counts strict running maxima up to target.
// Phases: scan (tracks max seen and count), done (after seeing 6 with count === target).
const skyFixedSpec = target => NFA.encodeSpec({
  startState: { phase: 'scan', max: 0, count: 0 },
  transition: (s, v) => {
    if (v === 0) return undefined;
    if (s.phase === 'done') return v < 6 ? { phase: 'done' } : undefined;
    const count = s.count + (v > s.max ? 1 : 0);
    if (count > target) return undefined;
    if (v === 6) return count === target ? { phase: 'done' } : undefined;
    return { phase: 'scan', max: Math.max(s.max, v), count };
  },
  accept: s => s.phase === 'done' || (s.phase === 'scan' && s.count === target),
}, shape);

// NFA over [circle, c0..c5]: same visibility count with target read from circle.
const skyCircleSpec = NFA.encodeSpec({
  startState: { phase: 'clue' },
  transition: (s, v) => {
    if (v === 0) return undefined;
    if (s.phase === 'clue') return { phase: 'scan', target: v, max: 0, count: 0 };
    if (s.phase === 'done') return v < 6 ? { phase: 'done' } : undefined;
    const count = s.count + (v > s.max ? 1 : 0);
    if (count > s.target) return undefined;
    if (v === 6) return count === s.target ? { phase: 'done' } : undefined;
    return { phase: 'scan', target: s.target, max: Math.max(s.max, v), count };
  },
  accept: s => s.phase === 'done' || (s.phase === 'scan' && s.count === s.target),
}, shape);

// Printed left [row offset, clue] and bottom [col offset, clue] Skyscraper clues.
const skyFixed = [
  ...[[0, 3], [1, 3], [2, 1], [3, 4], [4, 2], [5, 2]].map(
    ([dr, v]) => new NFA(skyFixedSpec(v), `sky${v}`, ...rowLine(8, 1, dr))
  ),
  ...[[0, 3], [1, 1], [2, 3], [3, 2], [4, 2], [5, 2]].map(
    ([dc, v]) => new NFA(skyFixedSpec(v), `sky${v}`, ...colLine(8, 1, dc, true))
  ),
];

// Top circles (R7C1-R7C6) reading down, right circles (R8C7-R13C7) reading left.
const skyCircles = [
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(skyCircleSpec, 'skyCircle', makeCellId(7, i + 1), ...colLine(8, 1, i))
  ),
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(skyCircleSpec, 'skyCircle', makeCellId(8 + i, 7), ...rowLine(8, 1, i, true))
  ),
];

// --- 5. MaxAscending (BM: R8-R13, C8-C13) ---
// Rules specify "the longest series of ascending digits ... (E.g. the length of
// a 1-3-6 series is 3.)" -- a contiguous strictly ascending run.

// NFA over [circle, c0..c5]: tracks previous digit, current ascending run cur,
// and maximum run best seen so far; rejects if best exceeds target.
const maxAscRunSpec = NFA.encodeSpec({
  startState: { phase: 'clue' },
  transition: (s, v) => {
    if (v === 0) return undefined;
    if (s.phase === 'clue') return { phase: 'scan', target: v, prev: 0, cur: 0, best: 0 };
    const cur = (s.prev > 0 && v > s.prev) ? s.cur + 1 : 1;
    const best = Math.max(s.best, cur);
    if (best > s.target) return undefined;
    return { phase: 'scan', target: s.target, prev: v, cur, best };
  },
  accept: s => s.phase === 'scan' && s.best === s.target,
}, shape);

// Top (R7C8-R7C13, down), left (R8C7-R13C7, right), and right (R8C14-R13C14, left) circles.
const maxAscCircles = [
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(maxAscRunSpec, 'maxAsc', makeCellId(7, 8 + i), ...colLine(8, 8, i))
  ),
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(maxAscRunSpec, 'maxAsc', makeCellId(8 + i, 7), ...rowLine(8, 8, i))
  ),
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(maxAscRunSpec, 'maxAsc', makeCellId(8 + i, 14), ...rowLine(8, 8, i, true))
  ),
];

// --- 6. First seen odd/even (BR: R8-R13, C15-C20) ---

// NFA over [circle, c0..c5]: skips digits of opposite parity to circle, then
// requires the first matching-parity digit to equal circle.
// Phases: clue -> seek (stores target) -> done.
const firstOECircleSpec = NFA.encodeSpec({
  startState: { phase: 'clue' },
  transition: (s, v) => {
    if (v === 0) return undefined;
    if (s.phase === 'clue') return { phase: 'seek', target: v };
    if (s.phase === 'done') return { phase: 'done' };
    if ((v % 2) !== (s.target % 2)) return s;
    return v === s.target ? { phase: 'done' } : undefined;
  },
  accept: s => s.phase === 'done',
}, shape);

// Printed right [row offset, clue] and bottom [col offset, clue] outside clues.
const firstOEFixed = [
  ...[[3, 3], [4, 2], [5, 1]].map(
    ([dr, v]) => new Regex((v % 2 === 1 ? '[246]*' : '[135]*') + v + '[1-6]*', ...rowLine(8, 15, dr, true))
  ),
  ...[[2, 6], [3, 6], [4, 4], [5, 4]].map(
    ([dc, v]) => new Regex((v % 2 === 1 ? '[246]*' : '[135]*') + v + '[1-6]*', ...colLine(8, 15, dc, true))
  ),
];

// Top circles (R7C15-R7C20) reading down, left circles (R8C14-R13C14) reading right.
const firstOECircles = [
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(firstOECircleSpec, 'firstOE', makeCellId(7, 15 + i), ...colLine(8, 15, i))
  ),
  ...Array.from({ length: 6 }, (_, i) =>
    new NFA(firstOECircleSpec, 'firstOE', makeCellId(8 + i, 14), ...rowLine(8, 15, i))
  ),
];

return [
  shape,
  ...houses,
  ...emptyCorridors,
  ...givens,
  ...diffFixed, ...diffCircles,
  ...outside2Fixed, ...outside2Circles,
  ...nextTo6Fixed, ...nextTo6Circles,
  ...skyFixed, ...skyCircles,
  ...maxAscCircles,
  ...firstOEFixed, ...firstOECircles,
];
