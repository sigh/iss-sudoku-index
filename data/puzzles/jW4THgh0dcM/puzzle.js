// Title: Grundriss
// Author: Myxo
// Video: https://www.youtube.com/watch?v=jW4THgh0dcM
// Source: https://sudokupad.app/3dr1ufz01v

// Rules:
// - Latin Square Jam: partition the 12x18 grid into square-shaped regions;
//   fill each NxN region with 1-N so no number repeats in any row or column
//   of the region. (Max square side on 12x18 is 12, so grid values are 1-12.)
// - Same numbers cannot touch orthogonally, even across region borders.
// - Arrows: digits along an arrow sum to the digit in the attached circle.
// - Thermometers: digits along grey thermometers strictly increase from the bulb.
// - Renban: digits along pink lines form a non-repeating consecutive set.

const ROWS = 12;
const COLS = 18;
const MAX_SIDE = Math.min(ROWS, COLS);

const shape = new Shape('12x18', '1-12', 'Raw');
const graph = cellGraph(shape);
const rows = graph.rows();
const cols = graph.columns();

// Square-partition overlays: for each cell in an s x s square,
// VS holds side length s (1..12), VX holds 1-indexed column offset (1..s),
// and VY holds 1-indexed row offset (1..s).
const side = graph.makeOverlay('VS');
const colPos = graph.makeOverlay('VX');
const rowPos = graph.makeOverlay('VY');

// Edge transition NFA over [posA, sideA, posB, sideB, otherPosA, otherPosB]:
// enforces posA <= sideA; if posA === sideA (region boundary), posB === 1;
// if posA < sideA (same square), posB === posA + 1, sideB === sideA, and
// otherPosB === otherPosA. Combined with border conditions, this uniquely
// encodes a partition into s x s squares with no overlapping pinwheels.
const squareEdgeSpec = NFA.encodeSpec({
  startState: { step: 0 },
  transition: (state, v) => {
    if (state.step === 0) return { step: 1, pa: v };
    if (state.step === 1) {
      if (state.pa > v) return undefined;
      if (state.pa === v) return { step: 2, same: false };
      return { step: 2, same: true, nextP: state.pa + 1, side: v };
    }
    if (state.step === 2) {
      if (!state.same) return v === 1 ? { step: 3, same: false } : undefined;
      return v === state.nextP ? { step: 3, same: true, side: state.side } : undefined;
    }
    if (state.step === 3) {
      if (!state.same) return { step: 4, same: false };
      return v === state.side ? { step: 4, same: true } : undefined;
    }
    if (state.step === 4) {
      if (!state.same) return { step: 5, same: false };
      return { step: 5, same: true, oa: v };
    }
    if (state.step === 5) {
      if (!state.same) return { step: 6 };
      return v === state.oa ? { step: 6 } : undefined;
    }
    return undefined;
  },
  accept: (state) => state.step === 6,
}, shape);

// Per-digit Latin-line NFA scanning interleaved [pos, digit, pos, digit, ...]:
// pos === 1 starts a new square segment; `needed` becomes true once pos reaches
// `target` (meaning the segment has length >= target), and `seen` tracks whether
// `target` has appeared in the current segment (rejecting duplicates). At each
// segment boundary and end of line, `seen === needed` requires target to appear
// once iff segment length >= target.
const latinSpecs = Array.from({ length: MAX_SIDE }, (_, i) => {
  const target = i + 1;
  return NFA.encodeSpec({
    startState: { phase: 'pos', seen: false, needed: false },
    transition: ({ phase, seen, needed }, v) => {
      if (phase === 'pos') {
        if (v === 1) {
          if (seen !== needed) return undefined;
          return { phase: 'digit', seen: false, needed: target === 1 };
        }
        return { phase: 'digit', seen, needed: needed || v >= target };
      }
      if (v === target) {
        if (seen) return undefined;
        return { phase: 'pos', seen: true, needed };
      }
      return { phase: 'pos', seen, needed };
    },
    accept: ({ phase, seen, needed }) => phase === 'pos' && seen === needed,
  }, shape);
});

const squareBoundaries = [
  ...cols[0].map(c => new Given(colPos.at(c), 1)),
  ...cols[COLS - 1].map(c => new SameValues(2, colPos.at(c), side.at(c))),
  ...rows[0].map(c => new Given(rowPos.at(c), 1)),
  ...rows[ROWS - 1].map(c => new SameValues(2, rowPos.at(c), side.at(c))),
];

const horizontalSquareEdges = rows.flatMap(row =>
  row.slice(0, -1).map((a, i) => {
    const b = row[i + 1];
    return new NFA(squareEdgeSpec, 'sqH', [
      colPos.at(a), side.at(a), colPos.at(b), side.at(b), rowPos.at(a), rowPos.at(b),
    ]);
  })
);

const verticalSquareEdges = cols.flatMap(col =>
  col.slice(0, -1).map((a, i) => {
    const b = col[i + 1];
    return new NFA(squareEdgeSpec, 'sqV', [
      rowPos.at(a), side.at(a), rowPos.at(b), side.at(b), colPos.at(a), colPos.at(b),
    ]);
  })
);

// Cell digit must lie in 1..N where N is the containing square's side length.
const digitLeSideKey = Pair.fnToKey((d, s) => d <= s, shape);
const digitBounds = graph.cells().map(c => new Pair(digitLeSideKey, 'digit<=side', c, side.at(c)));

const latinRows = rows.flatMap(row => {
  const seq = row.flatMap(c => [colPos.at(c), c]);
  return latinSpecs.map((spec, i) => new NFA(spec, `latinR${i + 1}`, seq));
});

const latinCols = cols.flatMap(col => {
  const seq = col.flatMap(c => [rowPos.at(c), c]);
  return latinSpecs.map((spec, i) => new NFA(spec, `latinC${i + 1}`, seq));
});

// Anti-orthogonal touch: equal digits cannot be orthogonally adjacent anywhere.
const noTouch = [
  graph.makeReplicate(
    new AllDifferent(makeCellId(1, 1), makeCellId(1, 2)),
    rows.flatMap(row => row.slice(0, -1)),
  ),
  graph.makeReplicate(
    new AllDifferent(makeCellId(1, 1), makeCellId(2, 1)),
    cols.flatMap(col => col.slice(0, -1)),
  ),
];

const cells = coords => coords.map(([r, c]) => makeCellId(r, c));

// Arrows: drawn white-filled circle overlays and attached arrow paths (circle first).
const arrows = [
  [[2, 2], [2, 1], [1, 1]],
  [[2, 2], [3, 2], [3, 1]],
  [[5, 1], [6, 2]],
  [[2, 5], [1, 6]],
  [[2, 5], [3, 6]],
  [[2, 8], [3, 7], [4, 6]],
  [[3, 11], [2, 12], [2, 13], [2, 14]],
  [[10, 6], [9, 5], [8, 4], [7, 3], [6, 4], [7, 5], [6, 6]],
].map(coords => new Arrow(...cells(coords)));

// Thermometers: drawn grey lines oriented from solid grey bulb underlay to tip.
const thermos = [
  [[10, 18], [11, 17], [12, 18]],
  [[6, 16], [5, 17]],
  [[5, 14], [4, 13]],
  [[5, 13], [4, 12]],
  [[5, 11], [4, 10]],
  [[5, 10], [5, 9], [6, 8], [7, 8], [8, 8]],
].map(coords => new Thermo(...cells(coords)));

// Renbans: drawn pink lines.
const renbans = [
  [[5, 3], [5, 4], [6, 5], [7, 6], [8, 7]],
  [[5, 6], [5, 7], [4, 8], [3, 8]],
  [[3, 15], [2, 16], [1, 17]],
  [[9, 6], [10, 7], [11, 6], [10, 5]],
  [[11, 11], [10, 12], [9, 13]],
  [[10, 14], [9, 15], [8, 16]],
].map(coords => new Renban(...cells(coords)));

return [
  shape,
  side.toVar('square side'),
  colPos.toVar('square col offset'),
  rowPos.toVar('square row offset'),
  ...squareBoundaries,
  ...horizontalSquareEdges,
  ...verticalSquareEdges,
  ...digitBounds,
  ...latinRows,
  ...latinCols,
  ...noTouch,
  ...arrows,
  ...thermos,
  ...renbans,
];
