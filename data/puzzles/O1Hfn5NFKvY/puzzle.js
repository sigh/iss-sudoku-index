// Title: The Graveyard Of Totality
// Author: fjam
// Video: https://www.youtube.com/watch?v=O1Hfn5NFKvY
// Source: https://sudokupad.app/xxltzfdah0

// Rules:
// - Normal 9x9 Sudoku.
// - Graves (20 cages): digits do not repeat within a grave, and sum to the
//   total of at least two of the day, month, and year of the printed date.
// - Escape path: an orthogonally connected path between the green cell (R1C1)
//   and the red cell (R9C9) that does not cross the highest or lowest digit
//   in any grave.

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// 20 date-labelled cages from the drawn puzzle.
const GRAVES = [
  ['05/01/12', ['R1C6', 'R1C7']],
  ['18/04/06', ['R1C4', 'R1C5', 'R2C4', 'R2C5']],
  ['14/12/04', ['R2C6', 'R3C4', 'R3C5', 'R3C6']],
  ['04/06/12', ['R1C8', 'R1C9', 'R2C9']],
  ['14/10/06', ['R2C7', 'R2C8', 'R3C7', 'R3C8', 'R3C9']],
  ['01/03/07', ['R1C2', 'R1C3', 'R2C2']],
  ['17/02/07', ['R2C1', 'R3C1', 'R4C1']],
  ['05/07/21', ['R2C3', 'R3C2', 'R3C3', 'R4C2']],
  ['06/12/04', ['R5C1', 'R6C1', 'R7C1']],
  ['11/02/10', ['R5C2', 'R5C3', 'R6C2', 'R6C3']],
  ['03/09/07', ['R4C3', 'R4C4', 'R5C4', 'R5C5']],
  ['21/04/14', ['R4C5', 'R4C6', 'R4C7', 'R5C6', 'R6C6']],
  ['03/12/15', ['R4C8', 'R4C9', 'R5C9', 'R6C9']],
  ['05/03/14', ['R5C7', 'R5C8', 'R6C7', 'R6C8']],
  ['13/11/06', ['R7C9', 'R8C8', 'R8C9', 'R9C8']],
  ['19/05/03', ['R7C7', 'R7C8', 'R8C7']],
  ['09/08/08', ['R8C5', 'R8C6', 'R9C6', 'R9C7']],
  ['14/08/07', ['R6C4', 'R6C5', 'R7C5', 'R7C6']],
  ['13/09/14', ['R7C4', 'R8C4', 'R9C2', 'R9C3', 'R9C4', 'R9C5']],
  ['16/06/15', ['R7C2', 'R7C3', 'R8C1', 'R8C2', 'R8C3', 'R9C1']],
];

// Reachability overlay VC over the 9x9 grid. Because the path carries no
// per-step digit rules, a valid path between R1C1 and R9C9 exists iff both
// endpoints lie in the same orthogonally connected component of passable cells.
// Value codes (uniquely determined by the Sudoku digits):
//   1 = impassable (the minimum or maximum digit of its grave)
//   2 = passable, outside the R1C1 connected component
//   3 = passable, inside the R1C1 connected component
const vc = graph.makeOverlay('VC');

// NFA over interleaved [digit_1, vc_1, ..., digit_k, vc_k] for one grave.
// Non-deterministically chooses the grave's (min, max) pair at start;
// requires both min and max to appear exactly once, every digit to lie in
// [min, max], min/max cells to have vc = 1, and interior digits to have
// vc in {2, 3}.
const passStartStates = [];
for (let min = 1; min <= 8; min++) {
  for (let max = min + 1; max <= 9; max++) {
    passStartStates.push({ min, max, seenMin: false, seenMax: false, expect: 'digit' });
  }
}

const gravePassSpec = NFA.encodeSpec({
  startState: passStartStates,
  transition: ({ min, max, seenMin, seenMax, expect }, value) => {
    if (expect === 'digit') {
      if (value < min || value > max) return undefined;
      if (value === min) {
        if (seenMin) return undefined;
        return { min, max, seenMin: true, seenMax, expect: 'blocked' };
      }
      if (value === max) {
        if (seenMax) return undefined;
        return { min, max, seenMin, seenMax: true, expect: 'blocked' };
      }
      return { min, max, seenMin, seenMax, expect: 'open' };
    }
    if (expect === 'blocked') {
      return value === 1
        ? { min, max, seenMin, seenMax, expect: 'digit' }
        : undefined;
    }
    return value === 2 || value === 3
      ? { min, max, seenMin, seenMax, expect: 'digit' }
      : undefined;
  },
  accept: ({ seenMin, seenMax, expect }) => expect === 'digit' && seenMin && seenMax,
}, shape);

// Maximality across every orthogonal edge: no reachable passable cell (3)
// may be orthogonally adjacent to an unreachable passable cell (2), fixing
// {vc = 3} to the full connected component of R1C1 among passable cells.
const noReachLeak = Pair.fnToKey(
  (a, b) => !((a === 2 && b === 3) || (a === 3 && b === 2)),
  shape,
);

const graveTotals = (dateStr, len) => {
  const [d, m, y] = dateStr.split('/').map(Number);
  const minSum = (len * (len + 1)) / 2;
  const maxSum = (len * (19 - len)) / 2;
  return [...new Set([d + m, d + y, m + y, d + m + y])]
    .filter(s => s >= minSum && s <= maxSum)
    .sort((a, b) => a - b);
};

const graveConstraints = GRAVES.flatMap(([dateStr, cells]) => {
  const totals = graveTotals(dateStr, cells.length);
  const interleaved = cells.flatMap(c => [c, vc.at(c)]);
  return [
    new AllDifferent(...cells),
    new Or(totals.map(t => new Sum(t, ...cells))),
    new NFA(gravePassSpec, 'grave-passable', ...interleaved),
  ];
});

const reachabilityConstraints = [
  vc.toVar('reach'),
  // Green (R1C1) and red (R9C9) endpoints belong to the reachable component.
  new Given(vc.at('R1C1'), 3),
  new Given(vc.at('R9C9'), 3),
  new ConnectedValues('VC', 3),
  ...vc.rows().map(row => new Pair(noReachLeak, 'no-reach-leak', ...row)),
  ...vc.columns().map(col => new Pair(noReachLeak, 'no-reach-leak', ...col)),
];

return [
  shape,
  ...graveConstraints,
  ...reachabilityConstraints,
];
