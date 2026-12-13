// Title: Carnivorous Pansy
// Author: Peter Veenis; Garford
// Video: https://www.youtube.com/watch?v=evggob8Z5s0
// Source: https://app.crackingthecryptic.com/sudoku/MNN7LtLL3G

// Rules:
// - Normal 9x9 sudoku rules.
// - Grey thermos: digits strictly increase from each grey bulb to R1C9.
// - Green thermos: starting from the 2-cell red root pill (R9C4, R9C5), each
//   consecutive pair of cells along every branch forms a 2-digit number (tens
//   digit first in path order) that strictly increases away from the root.
// - Arrows: 5 separate orange arrows emerge from the 3-cell red central pill
//   (R5C4, R5C5, R5C6, read left to right). Following standard multi-arrow pill
//   convention, the 5 separate drawn arrows, and the parallel wording across
//   grey thermos, green thermos, and arrows, each arrow's two 2-digit numbers
//   (tens digit first outward from the pill, matching the purple/blue shading)
//   sum independently to the 3-digit number in the central pill.
// - Cell background shading (57 cells) is a visual aid / flower illustration
//   (an uncoloured version of the puzzle exists) and adds no separate rule.

const shape = new Shape('9x9');

// Drawn grey lines (#CFCFCF) with circular grey bulbs at R1C8, R2C8, R2C9.
const greyThermos = [
  ['R1C8', 'R1C9'],
  ['R2C8', 'R1C9'],
  ['R2C9', 'R1C9'],
];

// NFA accepting an even-length sequence [t0, u0, t1, u1, ...] where each
// 2-digit number 10*t + u is strictly greater than the previous one.
// States:
// - first_tens: awaiting the first tens digit.
// - any_ones (tens): tens digit already strictly beat the previous tens (or is
//   the first pair), so any ones digit is accepted.
// - next_tens (tens, ones): completed a pair; accepting state.
// - gt_ones (tens, minOnes): current tens equals previous tens, so the ones
//   digit must strictly exceed minOnes.
const doubleDigitThermo = NFA.encodeSpec({
  startState: { phase: 'first_tens' },
  transition: (state, value) => {
    switch (state.phase) {
      case 'first_tens':
        return { phase: 'any_ones', tens: value };
      case 'any_ones':
        return { phase: 'next_tens', tens: state.tens, ones: value };
      case 'next_tens':
        if (value > state.tens) return { phase: 'any_ones', tens: value };
        if (value === state.tens && state.ones < 9) {
          return { phase: 'gt_ones', tens: value, minOnes: state.ones };
        }
        return undefined;
      case 'gt_ones':
        if (value > state.minOnes) {
          return { phase: 'next_tens', tens: state.tens, ones: value };
        }
        return undefined;
    }
  },
  accept: (state) => state.phase === 'next_tens',
}, shape);

// 6 root-to-leaf branches of the drawn green line tree (#A3E048) starting from
// the 2-cell red root pill (R9C4, R9C5); every branch point is a ones digit.
const greenThermoBranches = [
  ['R9C4', 'R9C5', 'R8C6', 'R7C6', 'R7C5', 'R8C4', 'R7C4', 'R6C4', 'R7C3', 'R6C3', 'R5C2', 'R4C2', 'R4C1', 'R3C1'],
  ['R9C4', 'R9C5', 'R8C6', 'R7C6', 'R7C5', 'R8C4', 'R7C4', 'R6C4', 'R7C3', 'R6C3', 'R7C2', 'R7C1', 'R6C2', 'R6C1'],
  ['R9C4', 'R9C5', 'R8C6', 'R7C6', 'R7C5', 'R8C4', 'R9C3', 'R8C2'],
  ['R9C4', 'R9C5', 'R9C6', 'R8C7', 'R7C8', 'R6C7', 'R6C8', 'R6C9'],
  ['R9C4', 'R9C5', 'R9C6', 'R8C7', 'R7C7', 'R6C6', 'R5C5', 'R5C4'],
  ['R9C4', 'R9C5', 'R9C6', 'R8C7', 'R8C8', 'R7C9', 'R8C9', 'R9C8'],
];

// Drawn 3-cell red central pill (R5C4-R5C6) and 5 orange arrows (#EB7532),
// each listing its 4 arm cells [t1, u1, t2, u2] outward from the pill.
const centralPill = ['R5C4', 'R5C5', 'R5C6'];
const arrows = [
  ['R4C3', 'R3C2', 'R4C1', 'R5C1'],
  ['R4C4', 'R3C3', 'R2C4', 'R1C5'],
  ['R4C5', 'R3C5', 'R3C4', 'R2C3'],
  ['R4C6', 'R3C6', 'R2C7', 'R1C7'],
  ['R4C7', 'R5C8', 'R5C7', 'R6C6'],
];

return [
  shape,
  ...greyThermos.map((cells) => new Thermo(...cells)),
  ...greenThermoBranches.map((cells) => new NFA(doubleDigitThermo, 'DoubleDigitThermo', ...cells)),
  ...arrows.map(([t1, u1, t2, u2]) => new Sum(
    0,
    [centralPill[0], -100],
    [centralPill[1], -10],
    [centralPill[2], -1],
    [t1, 10],
    u1,
    [t2, 10],
    u2,
  )),
];
