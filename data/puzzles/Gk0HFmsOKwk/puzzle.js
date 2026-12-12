// Title: Kilroy Was Here
// Author: Michael Lefkowitz
// Video: https://www.youtube.com/watch?v=Gk0HFmsOKwk
// Source: https://sudokupad.app/aiedloutaf?setting-nogrid

// Rules:
// - Place a digit from 1-7 on each brick-half (42 cells in 21 horizontal 1x2
//   bricks on a 7x7 board; the remaining 7 cells are empty, encoded as 0 on a
//   Raw 0-7 board).
// - No digit repeats in any row or column (among brick-halves).
// - No two bricks have the same set of digits.
// - A digit N on Kilroy's nose must appear in the cell N steps away from his
//   head in the direction he is looking.

const shape = new Shape('7x7', '0-7', 'Raw');
const graph = cellGraph(shape);

// 21 horizontal 1x2 bricks in running-bond layout from the drawn beige
// rectangles: odd rows cover C1-C6 (C7 empty), even rows cover C2-C7 (C1 empty).
const bricks = [];
for (let r = 1; r <= 7; r++) {
  const startCol = (r % 2 === 1) ? 1 : 2;
  for (let c = startCol; c <= startCol + 4; c += 2) {
    bricks.push([makeCellId(r, c), makeCellId(r, c + 1)]);
  }
}

const brickCells = new Set(bricks.flat());
const emptyCells = graph.cells().filter(cell => !brickCells.has(cell));

// Pin empty non-brick cells to 0 and restrict brick-halves to 1-7.
const cellDomains = [
  ...emptyCells.map(cell => new Given(cell, 0)),
  ...[...brickCells].map(cell => new Given(cell, 1, 2, 3, 4, 5, 6, 7)),
];

// Row and column uniqueness over playable brick-half cells.
const rowUniqueness = graph.rows()
  .map(row => new AllDifferent(...row.filter(cell => brickCells.has(cell))));
const colUniqueness = graph.columns()
  .map(col => new AllDifferent(...col.filter(cell => brickCells.has(cell))));

// Distinct brick sets: row uniqueness makes each brick's two cells distinct in
// 1-7, giving 21 bricks for C(7, 2) = 21 unordered pairs. Injectivity (no two
// bricks share a digit set) is therefore equivalent to surjectivity (every
// unordered pair {a, b} appears on at least one brick).
const distinctBricks = [];
for (let a = 1; a <= 7; a++) {
  for (let b = a + 1; b <= 7; b++) {
    distinctBricks.push(
      new Or(bricks.map(([c1, c2]) => new ContainExact(`${a}_${b}`, c1, c2)))
    );
  }
}

// 9 Kilroy figures from the drawn heads, noses, and pupil-offset gaze vectors.
// Head coordinates use 1-indexed board coordinates (0 = outside the 7x7 grid).
const kilroys = [
  { head: [0, 3], nose: 'R1C3', dir: [1, 1] },
  { head: [1, 7], nose: 'R1C6', dir: [1, 0] },
  { head: [2, 1], nose: 'R1C1', dir: [0, 1] },
  { head: [3, 7], nose: 'R2C7', dir: [0, -1] },
  { head: [4, 5], nose: 'R3C5', dir: [0, -1] },
  { head: [5, 7], nose: 'R6C7', dir: [0, -1] },
  { head: [7, 0], nose: 'R7C1', dir: [-1, 1] },
  { head: [7, 5], nose: 'R7C4', dir: [-1, 0] },
  { head: [7, 7], nose: 'R7C6', dir: [-1, 0] },
];

// For each Kilroy, if nose = N then the cell N steps from head along dir must
// be a brick-half containing N (empty cells hold 0 and out-of-grid steps hold
// no digit).
const kilroyClues = kilroys.map(({ head: [hr, hc], nose, dir: [dr, dc] }) => {
  const branches = [];
  for (let n = 1; n <= 7; n++) {
    const tr = hr + n * dr;
    const tc = hc + n * dc;
    if (tr < 1 || tr > 7 || tc < 1 || tc > 7) continue;
    const target = makeCellId(tr, tc);
    if (!brickCells.has(target)) continue;
    branches.push(new And([new Given(nose, n), new Given(target, n)]));
  }
  return new Or(branches);
});

return [
  shape,
  ...cellDomains,
  ...rowUniqueness,
  ...colUniqueness,
  ...distinctBricks,
  ...kilroyClues,
];
