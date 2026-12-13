// Title: Thermo Fillomino Puzzle
// Author: PulverizingPancake
// Video: https://www.youtube.com/watch?v=W6knJOTyebI
// Source: https://app.crackingthecryptic.com/sudoku/T63Gh3Rp9T

// 6x20 grid, no givens. Not a Sudoku: no row, column or box rules apply, so
// the grid is Raw.
//
// Rules encoded, in full:
//  * Fillomino: divide the grid into orthogonally connected regions of N cells
//    (N >= 1); every cell holds the size of its region, and regions of the
//    same size may touch diagonally but not orthogonally.
//  * Thermometers: cells along each thermometer are in regions of strictly
//    increasing size, starting from the bulb end. The E-shaped thermometer at
//    columns 17-18 branches at R3C17 from the single bulb at R2C18 into two
//    tips (R4C18 and R3C18).
//
// Nothing is omitted. A region can hold up to all 120 cells, past the 16-value
// cell alphabet, so each cell's region size is split base 10: the tens digit
// (0..12) lives on overlay VT and the units digit (0..9) is the board value.

const ROWS = 6;
const COLS = 20;
const MAX_AREA = ROWS * COLS;                // 120
const MAX_TENS = Math.floor(MAX_AREA / 10);  // 12
const ROOT_BASE = 10;                        // 12 x 10 = 120 reading-order ids
const MAX_ROOT_HI = Math.floor((MAX_AREA - 1) / ROOT_BASE); // 11

const shape = new Shape(`${ROWS}x${COLS}`, '0-15', 'Raw');
const graph = cellGraph(shape);
const cells = graph.cells();

// Each region is identified by its first cell in reading order (index
// idx = (row - 1) * COLS + (col - 1) in 0..119, split base 10 because COLS = 20
// exceeds the 16-value alphabet). Five overlays carry the partition:
//   tens   (VT) - tens digit of the cell's region size (board holds units);
//   rootHi (VH) - floor(rootIdx / 10), in 0..11;
//   rootLo (VL) - rootIdx % 10, in 0..9;
//   dA     (VA) - BFS distance from root mod 11;
//   dB     (VB) - BFS distance from root mod 12 (lcm 132 > 120, so the residue
//                 pair uniquely determines distance 0..119 with no cycles).
const tens = graph.makeOverlay('VT');
const rootHi = graph.makeOverlay('VH');
const rootLo = graph.makeOverlay('VL');
const dA = graph.makeOverlay('VA');
const dB = graph.makeOverlay('VB');
const MOD_A = 11;
const MOD_B = 12;

const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const restrict = (overlay, values) =>
  overlay.makeReplicate(new Given(overlay.cells()[0], ...values));

const domains = [
  graph.makeReplicate(new Given(cells[0], ...range(0, 9))),
  restrict(tens, range(0, MAX_TENS)),
  restrict(rootHi, range(0, MAX_ROOT_HI)),
  restrict(rootLo, range(0, ROOT_BASE - 1)),
  restrict(dA, range(0, MOD_A - 1)),
  restrict(dB, range(0, MOD_B - 1)),
];

// Every cell's region size 10*tens + units lies in 1..MAX_AREA.
const validSizeKey = Pair.fnToKey((t, u) => {
  const n = 10 * t + u;
  return n >= 1 && n <= MAX_AREA;
}, shape);
const validSizes = cells.map(
  cell => new Pair(validSizeKey, 'size in 1..120', tens.at(cell), cell));

// Reads [rootHi, rootLo, dA, dB] for one cell at reading-order (hi, lo).
// The named root cannot come after this cell in reading order, and distance is
// (0, 0) iff the cell names itself.
const rootSpecs = new Map();
const rootSpec = (hi, lo) => {
  const key = `${hi}_${lo}`;
  if (!rootSpecs.has(key)) {
    rootSpecs.set(key, NFA.encodeSpec({
      startState: { phase: 0 },
      transition: (state, value) => {
        if (state.phase === 0) {
          return value <= hi ? { phase: 1, hiEq: value === hi } : undefined;
        }
        if (state.phase === 1) {
          if (state.hiEq && value > lo) return undefined;
          return { phase: 2, self: state.hiEq && value === lo };
        }
        if (state.phase === 2) {
          return { phase: 3, self: state.self, zero: value === 0 };
        }
        if (state.phase === 3) {
          const zero = state.zero && value === 0;
          return zero === state.self ? { phase: 4 } : undefined;
        }
        return undefined;
      },
      accept: state => state.phase === 4,
    }, shape));
  }
  return rootSpecs.get(key);
};

const roots = cells.map((cell, idx) => {
  const hi = Math.floor(idx / ROOT_BASE);
  const lo = idx % ROOT_BASE;
  return new NFA(rootSpec(hi, lo), 'root is first in reading order',
    rootHi.at(cell), rootLo.at(cell), dA.at(cell), dB.at(cell));
});

// Every non-root has an orthogonal neighbour with the same root at distance
// one smaller in both residues; since lcm(11, 12) = 132 > 120, descent cannot
// cycle and must reach the root, proving connectivity.
const stepA = Pair.fnToKey((mine, other) => other === (mine + MOD_A - 1) % MOD_A, shape);
const stepB = Pair.fnToKey((mine, other) => other === (mine + MOD_B - 1) % MOD_B, shape);
const descents = cells.map(cell => new Or([
  new And([new Given(dA.at(cell), 0), new Given(dB.at(cell), 0)]),
  ...graph.neighbours(cell).map(other => new And([
    new SameValues(2, rootHi.at(cell), rootHi.at(other)),
    new SameValues(2, rootLo.at(cell), rootLo.at(other)),
    new Pair(stepA, 'one step nearer the root', dA.at(cell), dA.at(other)),
    new Pair(stepB, 'one step nearer the root', dB.at(cell), dB.at(other)),
  ])),
]));

// Reads [dA(cell), dB(cell), tens(cell), units(cell), then rootHi and rootLo
// of this cell and every later cell in reading order]. A root (dA=dB=0) must
// be named by exactly 10*tens + units cells; a non-root must be named by none.
const sizeSpecs = new Map();
const sizeSpec = (hi, lo, maxArea) => {
  const key = `${hi}_${lo}`;
  if (!sizeSpecs.has(key)) {
    sizeSpecs.set(key, NFA.encodeSpec({
      startState: { phase: 'dA' },
      transition: (state, value) => {
        if (state.phase === 'dA') return { phase: 'dB', zero: value === 0 };
        if (state.phase === 'dB') {
          return state.zero && value === 0
            ? { phase: 'tens' } : { phase: 'skip', left: 2 };
        }
        if (state.phase === 'skip') {
          return state.left > 1
            ? { phase: 'skip', left: 1 } : { phase: 'hi', rem: 0 };
        }
        if (state.phase === 'tens') {
          return value <= MAX_TENS && 10 * value <= maxArea
            ? { phase: 'units', rem: 10 * value } : undefined;
        }
        if (state.phase === 'units') {
          if (value > 9) return undefined;
          const rem = state.rem + value;
          return rem >= 1 && rem <= maxArea ? { phase: 'hi', rem } : undefined;
        }
        if (state.phase === 'hi') {
          return { phase: 'lo', rem: state.rem, hiEq: value === hi };
        }
        if (state.hiEq && value === lo) {
          return state.rem > 0 ? { phase: 'hi', rem: state.rem - 1 } : undefined;
        }
        return { phase: 'hi', rem: state.rem };
      },
      accept: state => state.phase === 'hi' && state.rem === 0,
    }, shape));
  }
  return sizeSpecs.get(key);
};

const sizes = cells.map((cell, idx) => {
  const hi = Math.floor(idx / ROOT_BASE);
  const lo = idx % ROOT_BASE;
  const later = cells.slice(idx);
  return new NFA(sizeSpec(hi, lo, later.length), 'region size equals its number',
    dA.at(cell), dB.at(cell), tens.at(cell), cell,
    ...later.flatMap(other => [rootHi.at(other), rootLo.at(other)]));
});

const readSameRegion = (state, value) => {
  if (state.phase === 0) return { phase: 1, mine: value };
  if (state.phase === 1) return { phase: 2, same: value === state.mine };
  if (state.phase === 2) return { phase: 3, same: state.same, mine: value };
  return { phase: 4, same: state.same && value === state.mine };
};

// Reads [rootHi(a), rootHi(b), rootLo(a), rootLo(b), tens(a), tens(b), a, b]
// across an orthogonal edge: equal numbers iff same region (no two same-size
// regions may touch orthogonally).
const numberEdgeSpec = NFA.encodeSpec({
  startState: { phase: 0 },
  transition: (state, value) => {
    if (state.phase < 4) return readSameRegion(state, value);
    if (state.phase === 4) return { phase: 5, sameRegion: state.same, mine: value };
    if (state.phase === 5) {
      return { phase: 6, sameRegion: state.sameRegion, same: value === state.mine };
    }
    if (state.phase === 6) {
      return { phase: 7, sameRegion: state.sameRegion, same: state.same, mine: value };
    }
    if (state.phase === 7) {
      const sameNumber = state.same && value === state.mine;
      return sameNumber === state.sameRegion ? { phase: 8 } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 8,
}, shape);

// Reads [rootHi(a), rootHi(b), rootLo(a), rootLo(b), dA(a), dA(b), dB(a),
// dB(b)]: across an in-region edge, distance changes by the same -1, 0 or +1
// in both residues, pinning (dA, dB) to the exact BFS distance from the root.
const distanceEdgeSpec = NFA.encodeSpec({
  startState: { phase: 0 },
  transition: (state, value) => {
    if (state.phase < 4) return readSameRegion(state, value);
    if (!state.same) {
      return state.phase < 8 ? { phase: state.phase + 1, same: false } : undefined;
    }
    if (state.phase === 4) {
      return value < MOD_A ? { phase: 5, same: true, mine: value } : undefined;
    }
    if (state.phase === 5) {
      if (value >= MOD_A) return undefined;
      const delta = (value - state.mine + MOD_A) % MOD_A;
      if (delta !== 0 && delta !== 1 && delta !== MOD_A - 1) return undefined;
      return { phase: 6, same: true, delta: delta === MOD_A - 1 ? -1 : delta };
    }
    if (state.phase === 6) {
      return value < MOD_B
        ? { phase: 7, same: true, delta: state.delta, mine: value } : undefined;
    }
    if (state.phase === 7) {
      if (value >= MOD_B) return undefined;
      const delta = (value - state.mine + MOD_B) % MOD_B;
      const expected = (state.delta + MOD_B) % MOD_B;
      return delta === expected ? { phase: 8 } : undefined;
    }
    return undefined;
  },
  accept: state => state.phase === 8,
}, shape);

const edges = cells.flatMap(cell => [[1, 0], [0, 1]].flatMap(([dRow, dCol]) => {
  const other = graph.step(cell, dRow, dCol);
  return other ? [[cell, other]] : [];
}));

const edgeRules = edges.flatMap(([a, b]) => [
  new NFA(numberEdgeSpec, 'equal numbers exactly within a region',
    rootHi.at(a), rootHi.at(b), rootLo.at(a), rootLo.at(b),
    tens.at(a), tens.at(b), a, b),
  new NFA(distanceEdgeSpec, 'distance changes by at most one',
    rootHi.at(a), rootHi.at(b), rootLo.at(a), rootLo.at(b),
    dA.at(a), dA.at(b), dB.at(a), dB.at(b)),
]);

// Transcribed from the 13 grey circular bulbs and 14 grey thermometer lines
// (bulb first; the E-shaped thermometer at R2C18 splits at R3C17 into two
// branches ending at R4C18 and R3C18).
const THERMOS = [
  [[1, 1], [1, 2]],
  [[1, 9], [1, 8]],
  [[1, 13], [1, 14], [1, 15]],
  [[1, 20], [1, 19], [2, 19]],
  [[2, 20], [3, 20]],
  [[4, 2], [4, 1]],
  [[4, 3], [3, 3], [3, 4], [2, 4], [2, 3]],
  [[2, 5], [3, 5], [4, 5], [4, 6], [3, 6], [2, 6]],
  [[2, 7], [2, 8], [2, 9], [3, 8], [4, 7], [4, 8], [4, 9]],
  [[2, 11], [2, 12], [2, 13], [3, 12], [4, 11], [4, 12], [4, 13]],
  [[4, 16], [4, 15], [3, 15], [2, 15]],
  [[5, 19], [4, 19], [4, 20]],
  [[2, 18], [2, 17], [3, 17], [4, 17], [4, 18]],
  [[2, 18], [2, 17], [3, 17], [3, 18]],
].map(line => line.map(([r, c]) => makeCellId(r, c)));

// Reads [tens(c0), units(c0), tens(c1), units(c1), ...] along one thermometer
// from bulb to tip and enforces strictly increasing 10*tens + units in 1..120.
const thermoSpec = NFA.encodeSpec({
  startState: { phase: 't', prev: 0 },
  transition: (state, value) => {
    if (state.phase === 't') {
      if (value > MAX_TENS) return undefined;
      const prevT = Math.floor(state.prev / 10);
      if (value < prevT) return undefined;
      const minU = value === prevT ? (state.prev % 10) + 1 : 0;
      if (minU > 9) return undefined;
      return { phase: 'u', curT: value, minU };
    }
    if (value > 9 || value < state.minU) return undefined;
    const cur = 10 * state.curT + value;
    if (cur > MAX_AREA) return undefined;
    return { phase: 't', prev: cur };
  },
  accept: state => state.phase === 't' && state.prev > 0,
}, shape);

const thermos = THERMOS.map(line => new NFA(
  thermoSpec, 'thermo strictly increasing',
  ...line.flatMap(cell => [tens.at(cell), cell])));

return [
  shape,
  tens.toVar('tens digit of region size'),
  rootHi.toVar('root reading-order index tens'),
  rootLo.toVar('root reading-order index units'),
  dA.toVar('distance to root mod 11'),
  dB.toVar('distance to root mod 12'),
  ...domains,
  ...validSizes,
  ...roots,
  ...descents,
  ...sizes,
  ...edgeRules,
  ...thermos,
];
