// Title: LITS
// Author: wormsofcan
// Video: https://www.youtube.com/watch?v=T5p8wtTZ-hg
// Source: https://app.crackingthecryptic.com/sudoku/tH3hfpP4DQ

// LITS on an 18x10 grid partitioned into 18 outlined regions (no givens):
// - Shade 4 connected cells in each region to form an L, I, T, or S tetromino.
// - (1) All shaded cells form a single orthogonally connected region.
// - (2) No 2x2 group of cells can be entirely shaded.
// - (3) Two tetrominoes in adjacent regions sharing an edge cannot have the
//   same type (L, I, T, or S), regardless of rotations or reflections.
//
// Encoding on a Raw 18x10 grid with values 0-4:
//   0 = unshaded, 1 = L, 2 = I, 3 = T, 4 = S.
// Each shaded cell carries the unique free-tetromino type of its region's
// tetromino, introducing no auxiliary freedom beyond the shading itself.

const ROWS = 18;
const COLS = 10;
const shape = new Shape(`${ROWS}x${COLS}`, '0-4', 'Raw');
const graph = cellGraph(shape);

// 18x10 region layout (A-R) from the drawn region borders.
const REGION_GRID = [
  'AAAAABCCCC',
  'AEEABBCDDC',
  'AEEEEBCCDC',
  'EEFFBBCCDC',
  'EHGFFBCDDC',
  'EHGGFBBDDD',
  'HHGGFFIIID',
  'HGGGGFIDDD',
  'HHHFFFIIII',
  'JJLLLRQQQQ',
  'KJLMLRRRPQ',
  'KJJMLLLRPQ',
  'KKJMMLRRPQ',
  'KJJMLLRRPQ',
  'KJJMMMORPP',
  'KJMMOOOOOP',
  'KJJNNNOPOP',
  'KKNNNNNPPP',
];

const canonicalTetromino = (coords) => {
  const forms = [];
  for (let flip = 0; flip < 2; flip++) {
    for (let rot = 0; rot < 4; rot++) {
      let pts = coords.map(([r, c]) => [r, flip ? -c : c]);
      for (let i = 0; i < rot; i++) pts = pts.map(([r, c]) => [c, -r]);
      const minR = Math.min(...pts.map(p => p[0]));
      const minC = Math.min(...pts.map(p => p[1]));
      pts = pts
        .map(([r, c]) => [r - minR, c - minC])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      forms.push(pts.map(p => `${p[0]},${p[1]}`).join(';'));
    }
  }
  forms.sort();
  return forms[0];
};

// Free tetromino types allowed by LITS (O tetromino excluded).
const TETROMINO_CODE = new Map([
  [canonicalTetromino([[0, 0], [1, 0], [2, 0], [2, 1]]), 1], // L
  [canonicalTetromino([[0, 0], [0, 1], [0, 2], [0, 3]]), 2], // I
  [canonicalTetromino([[0, 0], [0, 1], [0, 2], [1, 1]]), 3], // T
  [canonicalTetromino([[0, 0], [0, 1], [1, 1], [1, 2]]), 4], // S
]);

const isConnected4 = (coords) => {
  const keys = new Set(coords.map(([r, c]) => `${r},${c}`));
  const seen = new Set([`${coords[0][0]},${coords[0][1]}`]);
  const queue = [coords[0]];
  while (queue.length) {
    const [r, c] = queue.shift();
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${r + dr},${c + dc}`;
      if (keys.has(k) && !seen.has(k)) {
        seen.add(k);
        queue.push([r + dr, c + dc]);
      }
    }
  }
  return seen.size === 4;
};

// Group 1-indexed grid coordinates by region letter in row-major order.
const regionAt = (row, col) => REGION_GRID[row - 1][col - 1];
const regionCoords = new Map();
for (const id of graph.cells()) {
  const { row, col } = parseCellId(id);
  const label = regionAt(row, col);
  if (!regionCoords.has(label)) regionCoords.set(label, []);
  regionCoords.get(label).push([row, col]);
}

// Per region, one Regex accepts exactly the valid L/I/T/S tetromino placements
// (carrying code 1-4 on the 4 shaded cells and 0 on the remaining cells).
const regionTetrominoes = [...regionCoords.values()].map((coords) => {
  const n = coords.length;
  const patterns = [];
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      for (let c = b + 1; c < n; c++) {
        for (let d = c + 1; d < n; d++) {
          const quad = [coords[a], coords[b], coords[c], coords[d]];
          if (!isConnected4(quad)) continue;
          const code = TETROMINO_CODE.get(canonicalTetromino(quad));
          if (!code) continue;
          const chars = Array(n).fill('0');
          chars[a] = chars[b] = chars[c] = chars[d] = String(code);
          patterns.push(chars.join(''));
        }
      }
    }
  }
  const cellIds = coords.map(([row, col]) => makeCellId(row, col));
  return new Regex(patterns.join('|'), ...cellIds);
});

// Rule (1): All shaded cells (values 1-4) form one connected component.
const allShadedConnected = new ConnectedValues('', [1, 2, 3, 4]);

// Rule (2): Every 2x2 block contains at least one unshaded (0) cell.
const blockOrigins = graph.cells().filter((id) => {
  const { row, col } = parseCellId(id);
  return row < ROWS && col < COLS;
});
const no2x2Shaded = graph.makeReplicate(
  new Quad(makeCellId(1, 1), 0),
  blockOrigins,
);

// Rule (3): Two shaded cells sharing a cross-region edge must have different
// tetromino types (0 is unshaded and unrestricted).
const diffTypeKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a !== b, shape);

const horizCrossOrigins = graph.cells().filter((id) => {
  const { row, col } = parseCellId(id);
  return col < COLS && regionAt(row, col) !== regionAt(row, col + 1);
});
const vertCrossOrigins = graph.cells().filter((id) => {
  const { row, col } = parseCellId(id);
  return row < ROWS && regionAt(row, col) !== regionAt(row + 1, col);
});

const noSameTypeTouching = [
  graph.makeReplicate(
    new Pair(diffTypeKey, 'diffType', makeCellId(1, 1), makeCellId(1, 2)),
    horizCrossOrigins,
  ),
  graph.makeReplicate(
    new Pair(diffTypeKey, 'diffType', makeCellId(1, 1), makeCellId(2, 1)),
    vertCrossOrigins,
  ),
];

return [
  shape,
  ...regionTetrominoes,
  allShadedConnected,
  no2x2Shaded,
  ...noSameTypeTouching,
];
