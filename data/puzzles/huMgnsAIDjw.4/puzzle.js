// Title: Akari
// Author: Unknown
// Video: https://www.youtube.com/watch?v=huMgnsAIDjw
// Source: http://pzv.jp/p.html?akari/18/10/w6cvbibjbi1.hbcxclcx.hb1.kbj.kcv7bu

// Standard Akari (Light Up) on a 10x18 grid (Raw, values 0-1: 0 = no bulb or
// wall, 1 = light bulb). No Sudoku row/column/box rules apply.
// Rules encoded:
// - Black wall cells cannot hold a bulb (fixed to 0).
// - Each numbered black cell has exactly that many bulbs in its orthogonally
//   adjacent white cells.
// - No two bulbs share an unbroken horizontal or vertical run of white cells.
// - Every white cell is illuminated by at least one bulb in its horizontal or
//   vertical white run (including itself).

const shape = new Shape('10x18', '0-1', 'Raw');
const graph = cellGraph(shape);

// Black wall cells [row, col, clue] transcribed from the 18x10 Akari source
// board (null = unnumbered wall).
const wallSpecs = [
  [1, 18, 1],
  [2, 2, 2],
  [3, 3, 1],
  [3, 9, 1],
  [3, 16, 1],
  [4, 4, 1],
  [4, 5, null],
  [4, 8, 1],
  [4, 11, 2],
  [5, 14, 2],
  [6, 5, 2],
  [7, 8, null],
  [7, 11, 1],
  [7, 14, 1],
  [7, 15, null],
  [8, 3, 1],
  [8, 10, null],
  [8, 16, 2],
  [9, 17, 2],
  [10, 1, 1],
];

const walls = wallSpecs.map(([r, c, clue]) => ({ cell: makeCellId(r, c), clue }));
const wallSet = new Set(walls.map(w => w.cell));

// Split each row and column at black walls into maximal contiguous white runs.
const splitRuns = line => line.reduce((runs, cell) => {
  if (wallSet.has(cell)) {
    return runs.length && runs[runs.length - 1].length ? [...runs, []] : runs;
  }
  const current = runs.length ? runs[runs.length - 1] : [];
  return runs.length
    ? [...runs.slice(0, -1), [...current, cell]]
    : [[cell]];
}, []).filter(run => run.length > 0);

const hRuns = graph.rows().flatMap(splitRuns);
const vRuns = graph.columns().flatMap(splitRuns);

// Index each white cell to its maximal horizontal and vertical runs.
const hRunOf = new Map(hRuns.flatMap(run => run.map(cell => [cell, run])));
const vRunOf = new Map(vRuns.flatMap(run => run.map(cell => [cell, run])));

const wallGivens = walls.map(({ cell }) => new Given(cell, 0));

const clueSums = walls
  .filter(({ clue }) => clue !== null)
  .map(({ cell, clue }) => new Sum(
    clue,
    ...graph.neighbours(cell).filter(nb => !wallSet.has(nb)),
  ));

// At most one bulb (1) per maximal white run of length >= 2.
const noMutualIllumination = [...hRuns, ...vRuns]
  .filter(run => run.length >= 2)
  .map(run => new Regex('0*1?0*', ...run));

// Every white cell sees at least one bulb along its horizontal or vertical run.
const illumination = graph.cells()
  .filter(cell => !wallSet.has(cell))
  .map(cell => new ContainAtLeast(
    '1',
    ...hRunOf.get(cell),
    ...vRunOf.get(cell).filter(c => c !== cell),
  ));

return [
  shape,
  ...wallGivens,
  ...clueSums,
  ...noMutualIllumination,
  ...illumination,
];
