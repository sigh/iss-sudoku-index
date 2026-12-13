// Title: The Wall
// Author: Michael Lefkowitz
// Video: https://www.youtube.com/watch?v=v_uoAIwOFpI
// Source: https://sudokupad.app/g13eyoghwx?setting-nogrid=1

// Rules encoded (active 9x9 grid = source R2C2-R10C10; outer note-taking ring
// is UI-only and omitted):
// - Digits 1-9 appear once each in every row and column (no 3x3 boxes).
// - Wall polylines partition the 9x9 grid into 45 horizontal running-bond
//   bricks: 9 one-cell bricks and 36 two-cell bricks.
// - INDIVIDUALITY: No two bricks hold the same multiset of digits. The 9
//   one-cell bricks form one AllDifferent. Each 2-cell brick lies in one row
//   (so its two digits differ), and there are C(9,2) = 36 unordered pairs of
//   distinct digits from 1..9; by pigeonhole, no two 2-cell bricks share an
//   unordered pair iff each unordered pair {a, b} (1 <= a < b <= 9) occurs in
//   exactly one 2-cell brick.
// - COMMONALITY: A brick's commonality is the count of bricks sharing its sum
//   (including itself). Because Latin rows + INDIVIDUALITY fix the multiset of
//   all 45 bricks to all 9 singletons and all 36 distinct pairs, a brick with
//   sum s in 1..17 always has commonality 5 - ceil(|s - 9| / 2).
//   - Each of the 8 circled cells shows its brick's commonality.
//   - Each of the 12 wall inequality symbols points to the less common brick.

const shape = new Shape('9x9');

// Running-bond brick partition from the 45 wall polylines (active R1C1-R9C9).
const bricks = [];
const cellToBrick = new Map();
for (let r = 1; r <= 9; r++) {
  const runs = r % 2 === 1
    ? [[1], [2, 3], [4, 5], [6, 7], [8, 9]]
    : [[1, 2], [3, 4], [5, 6], [7, 8], [9]];
  for (const cols of runs) {
    const id = bricks.length;
    const cells = cols.map((c) => makeCellId(r, c));
    bricks.push(cells);
    for (const cell of cells) cellToBrick.set(cell, id);
  }
}

const oneCellBricks = bricks.filter((b) => b.length === 1).map((b) => b[0]);
const twoCellBricks = bricks.filter((b) => b.length === 2);
const twoCellStream = twoCellBricks.flat();

// Commonality as a function of brick sum s in 1..17, fixed by INDIVIDUALITY.
const commonality = (sum) => 5 - Math.ceil(Math.abs(sum - 9) / 2);

// INDIVIDUALITY over 2-cell bricks: one 8-state NFA per unordered pair {a, b}
// scanning the 36 two-cell bricks in pairs [c0, c1, ...].
// State {seen, first}:
//   first === null: between bricks (even step); seen in {0, 1} tracks whether
//     {a, b} has already appeared.
//   first in {'a', 'b', 'o'}: after reading a brick's first cell, recording
//     whether it matched a, b, or neither.
// Rejects on a second occurrence of {a, b}; accepts iff seen === 1 at end.
const pairIndividualityNfas = [];
for (let a = 1; a <= 9; a++) {
  for (let b = a + 1; b <= 9; b++) {
    const spec = NFA.encodeSpec({
      startState: { seen: 0, first: null },
      transition: ({ seen, first }, v) => {
        if (first === null) {
          const tag = v === a ? 'a' : (v === b ? 'b' : 'o');
          return { seen, first: tag };
        }
        const hit = (first === 'a' && v === b) || (first === 'b' && v === a);
        if (hit) {
          if (seen === 1) return undefined;
          return { seen: 1, first: null };
        }
        return { seen, first: null };
      },
      accept: ({ seen, first }) => first === null && seen === 1,
    }, shape);
    pairIndividualityNfas.push(new NFA(spec, `pair_${a}_${b}`, twoCellStream));
  }
}

// 8 circled cells from the background artwork (spray-painted rings).
const circledCells = [
  'R1C1', 'R1C2', 'R2C3', 'R3C2', 'R5C2', 'R8C2', 'R9C3', 'R9C8',
];

// For a circled cell u on a 2-cell brick (u, v): u equals commonality(u + v).
const circledTwoCellKey = Pair.fnToKey(
  (u, v) => u !== v && u === commonality(u + v),
  shape,
);
const validSingleCircled = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(
  (d) => d === commonality(d),
);

const circledConstraints = circledCells.map((cell) => {
  const brick = bricks[cellToBrick.get(cell)];
  if (brick.length === 1) {
    return new Given(cell, ...validSingleCircled);
  }
  const partner = brick[0] === cell ? brick[1] : brick[0];
  return new Pair(circledTwoCellKey, 'circled-comm', cell, partner);
});

// 12 inequality wall teeth as [smallerCell, largerCell], where the tooth apex
// points into smallerCell (the less common brick).
const inequalityBorders = [
  ['R2C1', 'R3C1'],
  ['R3C4', 'R3C3'],
  ['R4C3', 'R3C3'],
  ['R4C7', 'R4C6'],
  ['R5C1', 'R6C1'],
  ['R6C2', 'R7C2'],
  ['R6C7', 'R7C7'],
  ['R7C9', 'R6C9'],
  ['R7C3', 'R8C3'],
  ['R7C7', 'R8C7'],
  ['R8C4', 'R9C4'],
  ['R8C7', 'R9C7'],
];

// Auxiliary Var group holds the commonality of each brick participating in an
// inequality, uniquely determined by that brick's grid digits.
const ineqBrickIds = [...new Set(
  inequalityBorders.flatMap(([s, l]) => [cellToBrick.get(s), cellToBrick.get(l)]),
)].sort((x, y) => x - y);
const commVar = new Var('C', 'brick-commonality', ineqBrickIds.length);
const commVarCells = commVar.cells();
const brickToVar = new Map(
  ineqBrickIds.map((id, i) => [id, commVarCells[i]]),
);

// Bind 1-cell brick digit d to its commonality Var c = commonality(d).
const singleCommKey = Pair.fnToKey((d, c) => c === commonality(d), shape);

// Bind 2-cell brick [x, y] to its commonality Var c = commonality(x + y).
// State phases: 'start' -> {phase: 'first', x} -> {phase: 'comm', c} -> 'done'.
const twoCellCommSpec = NFA.encodeSpec({
  startState: { phase: 'start', val: 0 },
  transition: ({ phase, val }, v) => {
    if (phase === 'start') return { phase: 'first', val: v };
    if (phase === 'first') {
      if (v === val) return undefined;
      return { phase: 'comm', val: commonality(val + v) };
    }
    if (phase === 'comm') {
      return v === val ? { phase: 'done', val: 0 } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const commVarBindings = ineqBrickIds.map((id) => {
  const brick = bricks[id];
  const vc = brickToVar.get(id);
  if (brick.length === 1) {
    return new Pair(singleCommKey, 'brick-comm-1', brick[0], vc);
  }
  return new NFA(twoCellCommSpec, 'brick-comm-2', [brick[0], brick[1], vc]);
});

const inequalityConstraints = inequalityBorders.map(([smallCell, largeCell]) => (
  new Thermo(
    brickToVar.get(cellToBrick.get(smallCell)),
    brickToVar.get(cellToBrick.get(largeCell)),
  )
));

return [
  shape,
  new NoBoxes(),
  commVar,
  new AllDifferent(...oneCellBricks),
  ...pairIndividualityNfas,
  ...circledConstraints,
  ...commVarBindings,
  ...inequalityConstraints,
];
