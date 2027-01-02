// Title: On Reflection
// Author: IcyFruit
// Video: https://www.youtube.com/watch?v=s5qHiAi-fBk
// Source: https://sudokupad.app/m0qaxn4sqn

// Rules:
// - Normal 9x9 sudoku rules apply.
// - A cell's value swaps its row number and column number in its digit:
//   if digit == row, value is col; if digit == col, value is row; otherwise
//   value is digit.
// - Each arrowed cell has a value equal to the value of exactly one cell
//   strictly seen in the arrow's direction (comparing value-to-value follows
//   from the single-cell diagonal arrows R2C2 left -> R2C1 and R8C8 right ->
//   R8C9, which cannot match their neighbor's raw digit under normal sudoku).

const shape = new Shape('9x9');
const graph = cellGraph('9x9');

// Drawn short directional arrows: [originCell, dRow, dCol].
const arrows = [
  ['R2C2',  0, -1],
  ['R4C4',  0, -1],
  ['R8C4',  0, -1],
  ['R6C2',  0, -1],
  ['R6C6',  0,  1],
  ['R8C8',  0,  1],
  ['R4C6',  0,  1],
  ['R2C8',  0,  1],
  ['R4C1',  0,  1],
  ['R9C6', -1,  0],
  ['R5C5',  1,  0],
  ['R9C5', -1, -1],
  ['R4C8',  1, -1],
  ['R2C6',  1, -1],
  ['R5C4',  1, -1],
  ['R6C5',  1, -1],
  ['R7C7', -1,  1],
  ['R3C3',  1,  1],
  ['R8C2', -1,  1],
  ['R5C1',  0,  1],
];

function seenCells(origin, dr, dc) {
  const { row, col } = parseCellId(origin);
  const out = [];
  for (let r = row + dr, c = col + dc; r >= 1 && r <= 9 && c >= 1 && c <= 9; r += dr, c += dc) {
    out.push(makeCellId(r, c));
  }
  return out;
}

const arrowRays = arrows.map(([origin, dr, dc]) => ({
  origin,
  seen: seenCells(origin, dr, dc),
}));

// Main-diagonal cells always satisfy value === digit, so only off-diagonal
// cells appearing in an arrow or ray need an overlay Var cell.
const valueCells = [...new Set(
  arrowRays.flatMap(({ origin, seen }) => [origin, ...seen])
)].filter(cell => {
  const { row, col } = parseCellId(cell);
  return row !== col;
});

const val = graph.makeOverlay('VV', valueCells);
const valOf = cell => {
  const { row, col } = parseCellId(cell);
  return row === col ? cell : val.at(cell);
};

// Reflection is symmetric in (row, col), so cache each unordered pair key.
const reflectionKeys = new Map();
function reflectionPair(cell) {
  const { row, col } = parseCellId(cell);
  const lo = Math.min(row, col);
  const hi = Math.max(row, col);
  const id = `${lo}_${hi}`;
  if (!reflectionKeys.has(id)) {
    reflectionKeys.set(
      id,
      Pair.fnToKey((d, v) => v === (d === lo ? hi : d === hi ? lo : d), shape)
    );
  }
  return new Pair(reflectionKeys.get(id), `Refl${lo}${hi}`, cell, val.at(cell));
}

// First symbol sets target (the arrow cell's value); remaining symbols count
// matches capped at 1, rejecting on a second match and accepting only count 1.
const exactlyOneMatch = NFA.encodeSpec({
  startState: { target: null, count: 0 },
  transition: ({ target, count }, value) => {
    if (target === null) return { target: value, count: 0 };
    if (value !== target) return { target, count };
    return count === 0 ? { target, count: 1 } : undefined;
  },
  accept: ({ target, count }) => target !== null && count === 1,
}, shape);

return [
  shape,
  val.toVar('Values'),
  ...valueCells.map(reflectionPair),
  ...arrowRays.map(({ origin, seen }) =>
    new NFA(exactlyOneMatch, `Arr${origin}`, valOf(origin), ...seen.map(valOf))
  ),
];
