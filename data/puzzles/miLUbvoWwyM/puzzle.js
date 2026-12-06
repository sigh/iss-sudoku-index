// Title: Skirmish In The Horsehead Nebula
// Author: Oyvind Thorsby
// Video: https://www.youtube.com/watch?v=miLUbvoWwyM
// Source: https://app.crackingthecryptic.com/sudoku/Dqn8J6fnp8

// 18x18 3-Star Battle (Raw 0/1 grid: 0 = empty, 1 = star):
// - Exactly three stars in each row, each column, and each of the 18 irregular regions.
// - No two stars touch orthogonally or diagonally.
// - The two outer-edge black lines on R1C1-R1C10 and R18C1-R18C10 are decorative.

const shape = new Shape('18x18', '0-1', 'Raw');
const graph = cellGraph(shape);

// 18 irregular regions from the drawn region borders (A-O and Q outlined;
// P and R are the two interior components enclosed by those borders).
const REGION_MAP = [
  'AAAAAAAAAAFFFFFFFF',
  'ABBBDDDDDDDEEEEEEF',
  'ABCCCCBBBBDEEEGGGF',
  'ABBBBCCCCBDDDDBGHF',
  'ABBBBCBBBBBDBBBGHF',
  'AKKBBBBKBBBBBBBGHF',
  'AKKKKKKKKKJJJBJGHF',
  'ALKKKKKKKKJJJJJGHF',
  'ALOOOOOJJJJJJJMGHF',
  'ALOOOONNNNNNNMMGHI',
  'ALOOOONMMNMMMMLGHI',
  'ALLLLLNMMMMLLLLGHI',
  'APPPPLNLLLLLLHHHHI',
  'APQQQLLLPPLRLRRRRI',
  'APQQQQPLLPLRLLLRRI',
  'APQQPQPPPPLRLLLRRI',
  'APPPPPPPPLLRRRRRRI',
  'AAAAAAAAAAAIIIIIII',
];

const regionMap = new Map();
for (let r = 0; r < REGION_MAP.length; r++) {
  for (let c = 0; c < REGION_MAP[r].length; c++) {
    const label = REGION_MAP[r][c];
    if (!regionMap.has(label)) regionMap.set(label, []);
    regionMap.get(label).push(makeCellId(r + 1, c + 1));
  }
}

const THREE_STARS = '1_1_1';
const starCounts = [
  ...graph.rows(),
  ...graph.columns(),
  ...regionMap.values(),
].map(cells => new ContainExact(THREE_STARS, ...cells));

// Predicate: forbid two adjacent stars (1, 1); all other 0/1 pairs are allowed.
const noAdjacentStars = Pair.fnToKey((a, b) => !(a === 1 && b === 1), shape);
const noTouch = [
  graph.makeReplicate(
    new Pair(noAdjacentStars, 'NoTouch', 'R1C1', 'R1C2'),
    graph.block('R1C1', 18, 17)),
  graph.makeReplicate(
    new Pair(noAdjacentStars, 'NoTouch', 'R1C1', 'R2C1'),
    graph.block('R1C1', 17, 18)),
  graph.makeReplicate(
    new Pair(noAdjacentStars, 'NoTouch', 'R1C1', 'R2C2'),
    graph.block('R1C1', 17, 17)),
  // Anti-diagonal template needs explicit R1C2 origin so R2C1 stays on-board when shifted.
  new Replicate(
    [new Pair(noAdjacentStars, 'NoTouch', 'R1C2', 'R2C1')],
    Replicate.encodeTargetCells(graph.block('R1C2', 17, 17), 'R1C2', graph),
    'R1C2'),
];

return [
  shape,
  ...starCounts,
  ...noTouch,
];
