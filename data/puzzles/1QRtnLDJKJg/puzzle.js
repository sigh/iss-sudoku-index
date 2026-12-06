// Title: The Graveyard Of Knapp Daneben
// Author: fjam
// Video: https://www.youtube.com/watch?v=1QRtnLDJKJg
// Source: https://sudokupad.app/bofuhbwz6i

// Rules encoded (no omissions):
// - Standard 9x9 Sudoku.
// - 20 graves (cages): digits cannot repeat within a grave, and must sum to
//   the day, month, or two-digit year of the Gregorian calendar day before or
//   after the grave's printed DD/MM/YY date.
// - Escape path: there exists an orthogonally connected path between the green
//   cell (R1C1) and red cell (R9C9) that does not cross the highest or lowest
//   digit in any grave.

const boardShape = new Shape('9x9');
const graph = cellGraph(boardShape);

// 20 drawn cages with their printed DD/MM/YY date labels from the puzzle grid.
const GRAVES = [
  ['30/09/15', ['R1C5', 'R1C6', 'R2C6', 'R3C6']],
  ['19/11/30', ['R1C4', 'R2C4', 'R2C5', 'R3C5']],
  ['07/07/22', ['R2C3', 'R3C3', 'R3C4']],
  ['30/10/30', ['R1C2', 'R1C3', 'R2C1', 'R2C2']],
  ['07/11/23', ['R3C1', 'R3C2', 'R4C2']],
  ['26/10/18', ['R1C7', 'R1C8', 'R1C9', 'R2C9']],
  ['27/02/37', ['R2C7', 'R2C8', 'R3C7', 'R3C8', 'R3C9', 'R4C9']],
  ['08/06/20', ['R4C1', 'R5C1', 'R5C2']],
  ['19/04/35', ['R4C3', 'R4C4', 'R5C3', 'R6C2', 'R6C3']],
  ['01/01/33', ['R4C5', 'R4C6', 'R5C4', 'R5C5', 'R6C4']],
  ['23/11/10', ['R4C7', 'R4C8', 'R5C7']],
  ['16/11/24', ['R5C6', 'R6C6', 'R6C7', 'R7C7']],
  ['15/12/23', ['R6C5', 'R7C5', 'R8C4', 'R8C5']],
  ['31/12/23', ['R7C3', 'R7C4', 'R8C2', 'R8C3', 'R9C1', 'R9C2']],
  ['18/12/23', ['R6C1', 'R7C1', 'R7C2', 'R8C1']],
  ['12/08/18', ['R9C3', 'R9C4', 'R9C5']],
  ['23/10/18', ['R7C6', 'R8C6', 'R9C6']],
  ['22/11/22', ['R5C8', 'R5C9', 'R6C8']],
  ['21/05/23', ['R6C9', 'R7C8', 'R7C9', 'R8C9']],
  ['26/03/22', ['R8C7', 'R8C8', 'R9C7', 'R9C8']],
];

// Green and red endpoint underlays from the puzzle grid (neither is in a grave).
const GREEN_CELL = 'R1C1';
const RED_CELL = 'R9C9';

// Compute achievable distinct-digit sums from the Gregorian day before and after
// a DD/MM/YY date (none of the puzzle's dates touch a leap-day boundary).
const graveTotals = (dateStr, count) => {
  const [dd, mm, yy] = dateStr.split('/').map(Number);
  const baseMs = Date.UTC(2000 + yy, mm - 1, dd);
  const dayMs = 24 * 60 * 60 * 1000;
  const parts = [new Date(baseMs - dayMs), new Date(baseMs + dayMs)].flatMap(d => [
    d.getUTCDate(),
    d.getUTCMonth() + 1,
    d.getUTCFullYear() % 100,
  ]);
  const minSum = (count * (count + 1)) / 2;
  const maxSum = (count * (19 - count)) / 2;
  return [...new Set(parts)]
    .filter(total => total >= minSum && total <= maxSum)
    .sort((a, b) => a - b);
};

// Path existence via flood-fill reachability: an orthogonally connected path
// from R1C1 to R9C9 avoiding grave extremes exists iff R1C1 and R9C9 lie in the
// same orthogonally connected component of passable cells. Each VS cell records
// its deterministic component state:
//   1 = passable and reachable from R1C1
//   2 = passable but not reachable from R1C1
//   3 = blocked (highest or lowest digit in its grave)
// Requiring VS=1 to be connected (ConnectedValues) and forbidding 1 adjacent to
// 2 (flood closure) uniquely pins VS=1 to R1C1's exact passable component.
const REACHABLE = 1;
const UNREACHABLE = 2;
const BLOCKED = 3;

const vs = graph.makeOverlay('VS');

// Per-grave NFA over interleaved [digit_1, vs_1, ..., digit_k, vs_k].
// Nondeterministically selects the grave's (min, max) pair (max - min >= 2 since
// every grave has at least 3 distinct digits), verifies every digit lies in
// [min, max] with both endpoints seen, and forces vs_i = BLOCKED iff digit_i is
// min or max (and REACHABLE or UNREACHABLE otherwise).
const graveStartStates = [];
for (let min = 1; min <= 7; min++) {
  for (let max = min + 2; max <= 9; max++) {
    graveStartStates.push({ phase: 'digit', min, max, seenMin: false, seenMax: false });
  }
}

const graveExtremesSpec = NFA.encodeSpec({
  startState: graveStartStates,
  transition: (state, value) => {
    if (state.phase === 'digit') {
      if (value < state.min || value > state.max) return undefined;
      const isMin = value === state.min;
      const isMax = value === state.max;
      return {
        phase: 'state',
        min: state.min,
        max: state.max,
        seenMin: state.seenMin || isMin,
        seenMax: state.seenMax || isMax,
        isExtreme: isMin || isMax,
      };
    }
    if (state.isExtreme) {
      if (value !== BLOCKED) return undefined;
    } else if (value !== REACHABLE && value !== UNREACHABLE) {
      return undefined;
    }
    return {
      phase: 'digit',
      min: state.min,
      max: state.max,
      seenMin: state.seenMin,
      seenMax: state.seenMax,
    };
  },
  accept: state => state.phase === 'digit' && state.seenMin && state.seenMax,
}, boardShape);

// Flood-fill closure: a reachable passable cell (1) cannot be orthogonally
// adjacent to an unreachable passable cell (2).
const floodClosureKey = Pair.fnToKey(
  (a, b) => !((a === REACHABLE && b === UNREACHABLE) || (a === UNREACHABLE && b === REACHABLE)),
  boardShape,
);

const graveConstraints = GRAVES.flatMap(([dateStr, cells]) => [
  new AllDifferent(...cells),
  new Or(graveTotals(dateStr, cells.length).map(total => new Sum(total, ...cells))),
  new NFA(
    graveExtremesSpec,
    'grave-extremes',
    ...cells.flatMap(cell => [cell, vs.at(cell)]),
  ),
]);

const floodClosureConstraints = [
  ...graph.rows().map(row => new Pair(floodClosureKey, 'flood-h', ...vs.at(row))),
  ...graph.columns().map(col => new Pair(floodClosureKey, 'flood-v', ...vs.at(col))),
];

return [
  boardShape,
  vs.toVar('reachability'),
  new Given(vs.at(GREEN_CELL), REACHABLE),
  new Given(vs.at(RED_CELL), REACHABLE),
  new ConnectedValues('VS', REACHABLE),
  ...floodClosureConstraints,
  ...graveConstraints,
];
