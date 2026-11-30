// Title: Minigandr
// Author: Berdy
// Video: https://www.youtube.com/watch?v=YKvoxEX8f0I
// Source: https://sudokupad.app/0y1i01qaay
//
// Rules encoded: the 6x6 grid is divided into four orthogonally connected
// regions of nine cells (ChaosConstruction, region size 9), each holding 1-9
// once; rows and columns do not repeat digits (no boxes). One blue-orange line
// visits every cell; it is a "region sum entropic line":
//   - Region sum: region borders cut the line into segments (maximal runs of
//     consecutive line cells in one region); every segment has the same sum.
//   - Entropic: in the line's direction digits cycle high (7-9) -> medium (4-6)
//     -> low (1-3) -> high. The line may start with any digit.
// Nothing omitted.

const shape = new Shape('6x6', 9);
const graph = cellGraph('6x6');

// Line cells in drawing order from R1C1 (the rules' example direction
// r1c1 -> r2c2 is the pointed-band direction). Diagonal steps are part of the line.
const line = [
  'R1C1', 'R2C2', 'R2C3', 'R2C4', 'R2C5', 'R2C6',
  'R1C6', 'R1C5', 'R1C4', 'R1C3', 'R1C2',
  'R2C1', 'R3C1', 'R3C2', 'R4C2', 'R5C2', 'R5C3', 'R4C3', 'R3C3',
  'R3C4', 'R3C5', 'R3C6', 'R4C6', 'R5C5', 'R6C5', 'R6C6', 'R5C6',
  'R4C5', 'R4C4', 'R5C4', 'R6C4', 'R6C3', 'R6C2', 'R6C1', 'R5C1', 'R4C1',
];

// Region label per cell (solver-deduced) and a border flag per cell:
// flag of line[i] is 1 when line[i] and line[i + 1] share a region, 2 when a
// region border lies between them. The flag of the last line cell is unused.
const cc = graph.makeOverlay('CC');
const flag = graph.makeOverlay('VF');
const SAME = 1;
const BORDER = 2;

// Entropic: band(d) = 0 low (1-3), 1 medium (4-6), 2 high (7-9); the next cell's
// band is one lower, wrapping low -> high.
const band = d => Math.floor((d - 1) / 3);
const entropicKey = Pair.fnToKey((a, b) => band(b) === (band(a) + 2) % 3, shape);

// Reads [label(a), flag, label(b)]: flag is SAME iff the labels are equal.
const borderMachine = NFA.encodeSpec({
  startState: { step: 0 },
  transition: ({ step, a, f }, v) => {
    if (step === 0) return { step: 1, a: v };
    if (step === 1) return (v === SAME || v === BORDER) ? { step: 2, a, f: v } : undefined;
    return ((v === a) === (f === SAME)) ? { step: 3 } : undefined;
  },
  accept: ({ step }) => step === 3,
}, shape);

// Reads [digit, flag, digit, flag, ..., digit] along the line. Start states
// choose the common segment sum t (a segment holds distinct digits, so t <= 45).
// State: t, run (sum of the current segment), next (what is read next).
// A border flag requires the finished segment to sum to t; the end of the line
// does likewise.
const segmentSumMachine = NFA.encodeSpec({
  startState: Array.from({ length: 45 }, (_, i) => ({ t: i + 1, run: 0, next: 'digit' })),
  transition: ({ t, run, next }, v) => {
    if (next === 'digit') {
      return run + v > t ? undefined : { t, run: run + v, next: 'flag' };
    }
    if (v === SAME) return { t, run, next: 'digit' };
    return run === t ? { t, run: 0, next: 'digit' } : undefined;
  },
  accept: ({ t, run, next }) => next === 'flag' && run === t,
}, shape);

const lineCells = line.flatMap((cell, i) => i < line.length - 1 ? [cell, flag.at(cell)] : [cell]);

return [
  shape,
  new NoBoxes(),
  new RegionSize(9),
  new ChaosConstruction(),
  flag.toVar('border'),
  ...line.map(cell => new Given(flag.at(cell), SAME, BORDER)),
  new Given(flag.at(line[line.length - 1]), SAME),
  new Pair(entropicKey, 'entropic', ...line),
  ...line.slice(0, -1).map((cell, i) =>
    new NFA(borderMachine, 'border', cc.at(cell), flag.at(cell), cc.at(line[i + 1]))),
  new NFA(segmentSumMachine, 'region-sum', ...lineCells),
];
