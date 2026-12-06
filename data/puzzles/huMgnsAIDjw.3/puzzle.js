// Title: Akari (Viewer Requested)
// Author: Unknown
// Video: https://www.youtube.com/watch?v=huMgnsAIDjw
// Source: http://pzv.jp/p.html?akari/18/10/.j.h6.i.harblahagbgah.jbbgai..bhbnbh1..kagbbh.jagbgah.n.tc.i.gaah./

// Standard Akari (Light Up) on a 10x18 Raw 0-1 grid (0 = no bulb, 1 = bulb):
// - Black wall cells cannot hold a light bulb (fixed to 0).
// - Each numbered black cell (0-4) has that exact number of orthogonally
//   adjacent light bulbs.
// - No two light bulbs illuminate each other along any maximal contiguous
//   horizontal or vertical run of white cells (at most one 1 per run).
// - Every white cell is illuminated by at least one light bulb in its
//   horizontal or vertical line of sight (at least one 1 in the union of its
//   horizontal and vertical white runs).

const shape = new Shape('10x18', '0-1', 'Raw');
const graph = cellGraph(shape);

// 10x18 Akari board from the pzv.jp puzzle link:
// '-' = white cell, '.' = unnumbered black wall, '0'-'4' = numbered black wall.
const board = [
  '.----.--1-.---.--0',
  '--------------1---',
  '-----0----0---1---',
  '0----.----1--1---0',
  '-----..1----1-----',
  '-----1----1..-----',
  '0---1--1----.----0',
  '---1---0----.-----',
  '---.--------------',
  '2--.---.-0--0----.',
];

const symbolAt = (cell) => {
  const { row, col } = parseCellId(cell);
  return board[row - 1][col - 1];
};
const isWhite = (cell) => symbolAt(cell) === '-';

const splitWhiteRuns = (line) => {
  const runs = [];
  let current = [];
  for (const cell of line) {
    if (isWhite(cell)) {
      current.push(cell);
    } else if (current.length) {
      runs.push(current);
      current = [];
    }
  }
  if (current.length) runs.push(current);
  return runs;
};

const rowRuns = graph.rows().flatMap(splitWhiteRuns);
const colRuns = graph.columns().flatMap(splitWhiteRuns);
const rowRunOf = new Map(rowRuns.flatMap((run) => run.map((c) => [c, run])));
const colRunOf = new Map(colRuns.flatMap((run) => run.map((c) => [c, run])));

const wallGivens = graph.cells()
  .filter((c) => !isWhite(c))
  .map((c) => new Given(c, 0));

const numberedWalls = graph.cells()
  .filter((c) => symbolAt(c) >= '0' && symbolAt(c) <= '4')
  .map((c) => {
    const target = Number(symbolAt(c));
    const whiteNeighbors = graph.neighbours(c).filter(isWhite);
    return new Sum(target, ...whiteNeighbors);
  });

const noMutualIllumination = [...rowRuns, ...colRuns]
  .filter((run) => run.length >= 2)
  .map((run) => new Regex('0*1?0*', ...run));

const illumination = graph.cells()
  .filter(isWhite)
  .map((c) => {
    const visible = [...new Set([...rowRunOf.get(c), ...colRunOf.get(c)])];
    return new ContainAtLeast('1', ...visible);
  });

return [
  shape,
  ...wallGivens,
  ...numberedWalls,
  ...noMutualIllumination,
  ...illumination,
];
