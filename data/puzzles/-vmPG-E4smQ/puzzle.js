// Title: Calculation Sudoku
// Author: primarina P
// Video: https://www.youtube.com/watch?v=-vmPG-E4smQ
// Source: https://sudokupad.app/1m4lgxhmaq

// Rules: Normal 9x9 sudoku rules apply. Each number between two orthogonally
// adjacent cells is the result of one of addition, subtraction, multiplication,
// or division on those two digits. Every 3x3 box contains addition, subtraction,
// multiplication, and division once each (4 clues per box, no cross-box clues).
// Subtraction and division are read as unordered operations (|a - b| = k and
// exact quotient a = b*k or b = a*k) because clues carry no direction markers
// and source cell-pair order varies arbitrarily.

const shape = new Shape('9x9');

const OPS = [
  { name: 'add', pred: k => (a, b) => a + b === k },
  { name: 'sub', pred: k => (a, b) => Math.abs(a - b) === k },
  { name: 'mul', pred: k => (a, b) => a * b === k },
  { name: 'div', pred: k => (a, b) => a === b * k || b === a * k },
];

// Each clue pair sits inside one 3x3 box, so its two digits are distinct;
// drop bijections assigning an operation with no distinct 1-9 solution.
const hasDistinctPair = (pred) => {
  for (let a = 1; a <= 9; a++) {
    for (let b = 1; b <= 9; b++) {
      if (a !== b && pred(a, b)) return true;
    }
  }
  return false;
};

const permutations = (items) => {
  if (items.length <= 1) return [items];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)])
      .map(rest => [item, ...rest])
  );
};

const OP_PERMS = permutations([0, 1, 2, 3]);

const pairCache = new Map();
const opPair = (opIdx, c1, c2, value) => {
  const op = OPS[opIdx];
  const cacheKey = `${op.name}:${value}`;
  if (!pairCache.has(cacheKey)) {
    const pred = op.pred(value);
    pairCache.set(cacheKey, hasDistinctPair(pred)
      ? Pair.fnToKey(pred, shape)
      : null);
  }
  const key = pairCache.get(cacheKey);
  return key === null ? null : new Pair(key, cacheKey, c1, c2);
};

// 36 black border numeric clues from the SudokuPad text layer, grouped by 3x3 box.
const BOX_CLUES = [
  // Box 1 (R1-R3, C1-C3)
  [['R1C1', 'R1C2', 2], ['R1C3', 'R2C3', 5], ['R2C1', 'R3C1', 9], ['R3C1', 'R3C2', 4]],
  // Box 2 (R1-R3, C4-C6)
  [['R1C4', 'R1C5', 4], ['R2C4', 'R2C5', 9], ['R2C6', 'R3C6', 7], ['R3C5', 'R3C6', 1]],
  // Box 3 (R1-R3, C7-C9)
  [['R1C7', 'R1C8', 3], ['R1C8', 'R1C9', 9], ['R1C7', 'R2C7', 3], ['R2C7', 'R3C7', 3]],
  // Box 4 (R4-R6, C1-C3)
  [['R4C1', 'R4C2', 1], ['R4C2', 'R4C3', 2], ['R5C2', 'R5C3', 5], ['R6C2', 'R6C3', 5]],
  // Box 5 (R4-R6, C4-C6)
  [['R4C5', 'R4C6', 1], ['R5C5', 'R5C6', 5], ['R5C6', 'R6C6', 8], ['R6C4', 'R6C5', 7]],
  // Box 6 (R4-R6, C7-C9)
  [['R4C8', 'R4C9', 4], ['R4C8', 'R5C8', 2], ['R4C9', 'R5C9', 4], ['R5C8', 'R5C9', 2]],
  // Box 7 (R7-R9, C1-C3)
  [['R7C1', 'R7C2', 6], ['R8C1', 'R8C2', 5], ['R8C2', 'R8C3', 9], ['R9C2', 'R9C3', 2]],
  // Box 8 (R7-R9, C4-C6)
  [['R7C4', 'R8C4', 4], ['R7C6', 'R8C6', 5], ['R8C5', 'R8C6', 3], ['R9C4', 'R9C5', 8]],
  // Box 9 (R7-R9, C7-C9)
  [['R7C7', 'R7C8', 9], ['R8C7', 'R9C7', 2], ['R8C8', 'R9C8', 2], ['R9C8', 'R9C9', 3]],
];

// Each box's Or ranges over feasible bijections from its 4 clues to {+, -, *, /};
// using Or directly avoids auxiliary label Vars and their duplicate witnesses on
// ambiguous pairs ({2, 4} -> 2 for - or /, {a, 1} -> a for * or /).
const boxConstraints = BOX_CLUES.map(clues => new Or(
  OP_PERMS
    .map(perm => perm.map((opIdx, i) => opPair(opIdx, ...clues[i])))
    .filter(pairs => pairs.every(p => p !== null))
    .map(pairs => new And(pairs))
));

return [
  shape,
  ...boxConstraints,
];
