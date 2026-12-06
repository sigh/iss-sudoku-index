// Title: Xhaos
// Author: Scott Strosahl
// Video: https://www.youtube.com/watch?v=AemjX6uC-SQ
// Source: https://sudokupad.app/miv3ga5wzf

// Rules encoded:
// - Chaos Construction: nine orthogonally connected 9-cell regions, found by the solver;
//   rows, columns and regions are all-different (the standard boxes are dropped).
// - Drawn region boundaries: each listed cell pair lies in different regions.
// - X-Sums on every outside clue: N is the digit in the cell nearest the clue; the first N
//   cells share a region and cell N+1 (if any) is in a different region.
// - Clues with the same letter have the same sum (A: R1 left and C1 bottom; B: C5 bottom,
//   R9 left and R8 right). Asterisk clues have an unconstrained sum, so only the region
//   rule is encoded for them.
// - Givens: R5C3=1, R5C7=2.

const cc = cellGraph('9x9').makeOverlay('CC');

// Drawn region borders (cell pairs separated by a thick line).
const BORDERS = [
  ['R6C4', 'R7C4'], ['R7C3', 'R7C4'], ['R8C3', 'R8C4'],
  ['R2C6', 'R2C7'], ['R3C6', 'R3C7'], ['R3C6', 'R4C6'],
];

// Lettered clue sums are not bounded by 9, so each letter is two Var cells (hi, lo)
// holding the sum 9*(hi-1)+lo.
const letterVars = { A: new Var('A', 'sum A', 2), B: new Var('B', 'sum B', 2) };

// Cells in reading order starting next to the clue.
const line = (side, k) => Array.from({ length: 9 }, (_, i) => {
  if (side === 'top') return makeCellId(i + 1, k);
  if (side === 'bottom') return makeCellId(9 - i, k);
  if (side === 'left') return makeCellId(k, i + 1);
  return makeCellId(k, 9 - i);
});

// side, line index, letter ('*' = free sum)
const CLUES = [
  ['top', 1, '*'], ['top', 2, '*'], ['top', 5, '*'],
  ['bottom', 1, 'A'], ['bottom', 5, 'B'], ['bottom', 7, '*'], ['bottom', 8, '*'], ['bottom', 9, '*'],
  ['left', 1, 'A'], ['left', 3, '*'], ['left', 7, '*'], ['left', 8, '*'], ['left', 9, 'B'],
  ['right', 4, '*'], ['right', 6, '*'], ['right', 7, '*'], ['right', 8, 'B'], ['right', 9, '*'],
];

// Region NFA over [d1, label(c1)..label(c9)]. State: [k, L] where k counts the further cells
// that must share label L, and k = 0 means the next cell must differ from L; 'free' is
// after that differing cell. Starting from d1 = N, N-1 cells follow the first.
const regionSpec = {
  startState: 'start',
  transition(state, v) {
    if (state === 'start') return { phase: 'first', k: v - 1 };  // v = N
    if (state === 'free') return 'free';
    if (state.phase === 'first') return { phase: 'run', k: state.k, L: v };
    if (state.k > 0) return v === state.L ? { phase: 'run', k: state.k - 1, L: state.L } : undefined;
    return v !== state.L ? 'free' : undefined;
  },
  // Ending with k = 0 pending means N = 9: the whole line is one region.
  accept: state => state === 'free' || (state.phase === 'run' && state.k === 0),
};
const regionNFA = NFA.encodeSpec(regionSpec, 9);

// Sum NFA over [hi, lo, d1..d9]: the target is 9*(hi-1)+lo; d1 = N, then the first N digits
// must add up to it. 'rem' is the target still to be covered; 'ok' absorbs the later digits.
const sumSpec = {
  startState: 'start',
  transition(state, v) {
    if (state === 'start') return { phase: 'hi', hi: v };
    if (state === 'ok') return 'ok';
    if (state.phase === 'hi') {
      const target = 9 * (state.hi - 1) + v;
      return target <= 45 ? { phase: 'target', rem: target } : undefined;
    }
    let rem = state.rem - v;
    let k;
    if (state.phase === 'target') k = v - 1;  // v = N
    else k = state.k - 1;
    if (k === 0) return rem === 0 ? 'ok' : undefined;
    return rem >= k ? { phase: 'digits', rem, k } : undefined;
  },
  accept: state => state === 'ok',
};
const sumNFA = NFA.encodeSpec(sumSpec, 9);

const regionRules = CLUES.map(([side, k]) => {
  const cells = line(side, k);
  return new NFA(regionNFA, 'XSumRegion', cells[0], ...cc.at(cells));
});

const sumRules = CLUES.filter(([, , letter]) => letter !== '*').map(([side, k, letter]) =>
  new NFA(sumNFA, 'XSumTotal', letterVars[letter].cell(1), letterVars[letter].cell(2), ...line(side, k)));

return [
  new Shape('9x9'),
  new ChaosConstruction(),
  new NoBoxes(),
  new Given('R5C3', 1),
  new Given('R5C7', 2),
  ...BORDERS.map(([a, b]) => new AllDifferent(...cc.at([a, b]))),
  letterVars.A,
  letterVars.B,
  ...regionRules,
  ...sumRules,
];
