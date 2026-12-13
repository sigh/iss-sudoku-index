// Title: The Puzzle of Chromosomes
// Author: Philipp Blume
// Video: https://www.youtube.com/watch?v=wi7Lz0aw32U
// Source: https://cracking-the-cryptic.web.app/sudoku/Hrf77bnJtN

// Rules:
// - Normal 9x9 sudoku rules apply (standard 3x3 boxes).
// - Each outside clue (all 23) gives the sum of the first X digits from that
//   direction, where the X-th digit is the first to change parity (odd/even).
// - Each of the 5 drawn orange lines sums to 23 and has unique digit content
//   (no two lines share the same digit multiset/set).
//   Arithmetic settles that intra-line no-repeats is impossible (the 11-cell
//   line exceeds 9 digits and holds two given 3s), inter-line disjointness is
//   impossible (the Box-8 line with given 6 is {6,8,9}, leaving max 3-cell sum
//   21), and distinct multisets vs distinct sets are identical on these 5 lines:
//   the 11-cell line has min sum 22 (excess 1) so its digits lie in {1..4};
//   the 4-cell Box-7 line has 4 distinct digits summing to 23 != 10; and the
//   four 3-cell multisets summing to 23 ({5,9,9}, {6,8,9}, {7,7,9}, {7,8,8})
//   have four distinct underlying sets.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// 8 givens from the puzzle grid.
const givens = [
  ['R1C5', 2], ['R1C6', 3],
  ['R4C4', 2], ['R4C5', 3],
  ['R5C7', 2],
  ['R6C5', 4], ['R6C7', 3],
  ['R7C5', 6],
].map(([cell, value]) => new Given(cell, value));

// Outside parity-change sum 23:
// State { phase, parity, sum }:
//   'start': before reading the first cell.
//   'run':   same parity (0 = even, 1 = odd) as the first cell, running sum < 23.
//   'done':  first parity change reached sum === 23; remaining cells are free.
const parityChangeSum23 = NFA.encodeSpec({
  startState: { phase: 'start', parity: 0, sum: 0 },
  transition: (state, value) => {
    if (state.phase === 'done') return state;
    const parity = value % 2;
    if (state.phase === 'start') {
      return { phase: 'run', parity, sum: value };
    }
    const sum = state.sum + value;
    if (parity === state.parity) {
      return sum < 23 ? { phase: 'run', parity, sum } : undefined;
    }
    return sum === 23 ? { phase: 'done', parity: 0, sum: 0 } : undefined;
  },
  accept: (state) => state.phase === 'done',
}, shape);

// 8 outside clues (all 23) from the drawn outside text overlays.
const outsideLines = [
  graph.column(1),
  graph.column(3),
  graph.column(8),
  graph.row(4),
  graph.row(5),
  [...graph.row(7)].reverse(),
  [...graph.column(4)].reverse(),
  [...graph.column(6)].reverse(),
];
const outsideClues = outsideLines.map(
  (cells) => new NFA(parityChangeSum23, 'Parity-change sum 23', ...cells),
);

// 5 drawn orange lines; the 11-cell line interpolates its two straight diagonal
// segments (R2C3->R5C6 through R3C4, R4C5; R6C7->R8C9 through R7C8).
const lines = [
  ['R3C7', 'R3C8', 'R4C9'],
  ['R2C1', 'R3C2', 'R2C3', 'R3C4', 'R4C5', 'R5C6', 'R5C7', 'R6C7', 'R7C8', 'R8C9', 'R9C8'],
  ['R7C6', 'R7C5', 'R8C5'],
  ['R7C3', 'R8C4', 'R9C3'],
  ['R8C3', 'R9C2', 'R8C1', 'R7C1'],
];
const lineSums = lines.map((cells) => new Sum(23, ...cells));

// Pairwise distinct digit multisets across the three 3-cell sum-23 lines
// (the 11-cell and 4-cell lines cannot match any other line's multiset or set).
// State { seen, cur, sum }:
//   seen: sorted array of completed 3-cell multiset keys ("a,b,c").
//   cur:  sorted digits read so far in the current 3-cell segment.
//   sum:  running sum of cur, pruned to values that can still reach 23.
const distinctThreeCellSum23 = NFA.encodeSpec({
  startState: { seen: [], cur: [], sum: 0 },
  transition: ({ seen, cur, sum }, value) => {
    if (value === SEGMENT_BREAK) {
      if (cur.length !== 3 || sum !== 23) return undefined;
      const key = cur.join(',');
      if (seen.includes(key)) return undefined;
      return { seen: [...seen, key].sort(), cur: [], sum: 0 };
    }
    if (cur.length >= 3) return undefined;
    const nextSum = sum + value;
    const rem = 2 - cur.length;
    if (nextSum + rem > 23 || nextSum + rem * 9 < 23) return undefined;
    const nextCur = [...cur, value].sort((a, b) => a - b);
    if (rem === 0 && seen.includes(nextCur.join(','))) return undefined;
    return { seen, cur: nextCur, sum: nextSum };
  },
  accept: ({ seen, cur, sum }) => (
    cur.length === 3 && sum === 23 && !seen.includes(cur.join(','))
  ),
  maxDepth: 11, // 3 segments x 3 cells + 2 SEGMENT_BREAKs
}, shape, { multiSegment: true });

const threeCellLines = lines.filter((cells) => cells.length === 3);
const uniqueLineContent = new NFA(
  distinctThreeCellSum23,
  'Unique line content',
  ...threeCellLines,
);

return [
  shape,
  ...givens,
  ...outsideClues,
  ...lineSums,
  uniqueLineContent,
];
