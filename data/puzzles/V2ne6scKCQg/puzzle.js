// Title: A new type of puzzle from the DASH Mystery Hunt
// Author: Unknown
// Video: https://www.youtube.com/watch?v=V2ne6scKCQg
// Source: https://cracking-the-cryptic.web.app/sudoku/QDnJ2QhNm2

// Rules (Stostone on a 10x10 grid; 0 = unshaded, 1 = shaded):
// 1. Each of the 19 thick-bordered regions contains one stone (a non-empty
//    orthogonally connected set of shaded cells).
// 2. Stones from different sectors (the 19 drawn regions) may not share
//    orthogonal edges, though they may touch diagonally at corners.
// 3. If a region contains a number, exactly that many cells in it are shaded.
// 4. Exactly half the cells (5 of 10) in each column are shaded.
// 5. Dropped straight down without rotating, stones remain intact and stack to
//    completely fill the bottom half (rows 6-10).
//
// Encoding notes:
// - The value range 0-15 carries 15 distinct stone labels (1..15) on a full
//   10x10 overlay VC (0 = unshaded or size-1/2 region) so ConnectedValues
//   enforces connectivity and exact size for all 15 regions of size >= 3.
//   The 4 remaining regions have size 1 or 2, where every non-empty subset is
//   already connected.
// - Drop distances live in VD1..VD19 (one per region, values 0..5). Because
//   every column has 5 shaded cells that keep their top-to-bottom order and
//   fill rows 6-10, a shaded cell's rigid drop distance equals the count of
//   unshaded cells below it in its column. A 17-state bottom-to-top NFA per
//   column enforces both Rule 4 (exactly 5 unshaded cells) and Rule 5 (every
//   shaded cell's region drop distance matches its unshaded-below count).

const shape = new Shape('10x10', '0-15', 'Raw');
const graph = cellGraph(shape);
const stoneLayer = graph.makeOverlay('VC');

// Drawn thick-bordered region partition (15 listed regions A-O plus 4 enclosed
// complement regions P-S bounded completely by their neighbours' borders).
const layout = [
  'AAANNLBBBB',
  'AAANLLBBDD',
  'ACCEFPPPDD',
  'AECEFPFMDD',
  'EEEEFFFMDJ',
  'EEEEEHHHQJ',
  'EEEERHHHQJ',
  'GGSSHHHHHJ',
  'GGSSSKKOJJ',
  'IIIKKKKOJJ',
];

// Drawn corner numbers per region (Rule 3).
const regionClues = {
  A: 2,
  C: 3,
  D: 4,
  F: 4,
  G: 3,
  I: 2,
  K: 2,
  L: 2,
  N: 2,
};

const regionKeys = [...'ABCDEFGHIJKLMNOPQRS'];
const regionIndex = new Map(regionKeys.map((k, i) => [k, i]));
const regionCells = new Map(regionKeys.map(k => [k, []]));
const cellRegion = new Map();

for (let r = 1; r <= 10; r++) {
  for (let c = 1; c <= 10; c++) {
    const id = makeCellId(r, c);
    const key = layout[r - 1][c - 1];
    regionCells.get(key).push(id);
    cellRegion.set(id, key);
  }
}

const dropVar = new Var('D', 'dropDistance', regionKeys.length);

// Binary board values: 0 = unshaded, 1 = shaded.
const boardDomain = graph.makeReplicate(new Given('R1C1', 0, 1));

// Drop distances lie in 0..5 (at most 5 unshaded cells below any shaded cell).
const dropDomains = dropVar.cells().map(v => new Given(v, 0, 1, 2, 3, 4, 5));

// Rules 1 & 3: single connected stone per region, matching any corner clue.
const largeRegions = regionKeys.filter(k => regionCells.get(k).length >= 3);
const smallRegions = regionKeys.filter(k => regionCells.get(k).length < 3);

// Tie each board cell in a size >= 3 region to its unique label on VC.
const stoneTies = largeRegions.flatMap((k, idx) => {
  const label = idx + 1;
  const tieKey = Pair.fnToKey((b, vc) => (b === 1 ? vc === label : vc === 0), shape);
  return regionCells.get(k).map(
    cell => new Pair(tieKey, `stone${k}`, cell, stoneLayer.at(cell)));
});

const largeConnectivity = largeRegions.map((k, idx) => {
  const label = idx + 1;
  const clue = regionClues[k];
  return clue
    ? new ConnectedValues('VC', label, clue)
    : new ConnectedValues('VC', label);
});

// Size-1 and size-2 regions: pin VC to 0 and require at least one shaded cell.
const smallConnectivity = smallRegions.flatMap(k => {
  const cells = regionCells.get(k);
  const vcPins = cells.map(cell => new Given(stoneLayer.at(cell), 0));
  const nonEmpty = cells.length === 1
    ? new Given(cells[0], 1)
    : new ContainAtLeast('1', ...cells);
  return [...vcPins, nonEmpty];
});

// Rule 2: stones in different regions may not share an orthogonal edge.
const noTouchKey = Pair.fnToKey((a, b) => !(a === 1 && b === 1), shape);
const horizCrossEdges = graph.cells().filter(cell => {
  const right = graph.step(cell, 0, 1);
  return right && cellRegion.get(cell) !== cellRegion.get(right);
});
const vertCrossEdges = graph.cells().filter(cell => {
  const down = graph.step(cell, 1, 0);
  return down && cellRegion.get(cell) !== cellRegion.get(down);
});
const noTouch = [
  graph.makeReplicate(new Pair(noTouchKey, 'noTouch', 'R1C1', 'R1C2'), horizCrossEdges),
  graph.makeReplicate(new Pair(noTouchKey, 'noTouch', 'R1C1', 'R2C1'), vertCrossEdges),
];

// Rules 4 & 5: bottom-to-top column NFA scanning [cell, regionDropVar, ...].
// States track { phase, unshaded }:
// - 'cell': reads board cell (0 increments unshaded up to 5 -> 'skip';
//   1 keeps unshaded -> 'check').
// - 'skip': ignores an unshaded cell's region drop Var (any value 0..5).
// - 'check': requires a shaded cell's region drop Var to equal unshaded.
// Accepts iff all 10 cells are read with exactly 5 unshaded (and 5 shaded).
const gravitySpec = NFA.encodeSpec({
  startState: { phase: 'cell', unshaded: 0 },
  transition: ({ phase, unshaded }, v) => {
    if (phase === 'cell') {
      if (v === 0) return unshaded < 5 ? { phase: 'skip', unshaded: unshaded + 1 } : undefined;
      if (v === 1) return { phase: 'check', unshaded };
      return undefined;
    }
    if (phase === 'skip') return v <= 5 ? { phase: 'cell', unshaded } : undefined;
    if (phase === 'check') return v === unshaded ? { phase: 'cell', unshaded } : undefined;
    return undefined;
  },
  accept: ({ phase, unshaded }) => phase === 'cell' && unshaded === 5,
}, shape);

const columnGravity = graph.columns().map((col, idx) => {
  const seq = [...col].reverse().flatMap(cell => {
    const regIdx = regionIndex.get(cellRegion.get(cell));
    return [cell, dropVar.cell(regIdx + 1)];
  });
  return new NFA(gravitySpec, `gravityC${idx + 1}`, seq);
});

return [
  shape,
  stoneLayer.toVar('regionStone'),
  dropVar,
  boardDomain,
  ...dropDomains,
  ...stoneTies,
  ...largeConnectivity,
  ...smallConnectivity,
  ...noTouch,
  ...columnGravity,
];
