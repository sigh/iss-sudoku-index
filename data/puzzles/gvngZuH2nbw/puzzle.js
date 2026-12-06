// Title: Right Back at You
// Author: Calvinball
// Video: https://www.youtube.com/watch?v=gvngZuH2nbw
// Source: https://sudokupad.app/w512atk14p

// Rules encoded:
// - Parity mirror: r,c and c,r share parity, for every cell above the diagonal.
// - Tentropy lines: no 5; the digits of every window of 4 on a line (the whole line when
//   shorter) fall in different pair-subsets {1,9} {2,8} {3,7} {4,6}. Lines have
//   length 3 or 4, so "every window of 4" is the whole line and different
//   subsets means pairwise different.
// - Arrows: arm digits sum to the bulb digit.

// Peach line cells, from the drawn peach strokes.
const tentropyLines = [
  ['R3C5', 'R3C6', 'R2C7'],
  ['R9C7', 'R9C6', 'R8C6', 'R7C6'],
  ['R1C6', 'R1C7', 'R1C8', 'R1C9'],
  ['R8C2', 'R9C2', 'R9C3', 'R8C3'],
];

// Arrows, bulb first, from the drawn circles and arrow strokes.
const arrows = [
  ['R1C2', 'R1C3', 'R1C4', 'R1C5'],
  ['R5C1', 'R4C1', 'R3C1'],
  ['R2C4', 'R2C3', 'R3C2', 'R4C3', 'R3C4'],
  ['R3C8', 'R3C9', 'R2C9', 'R2C8'],
  ['R6C5', 'R6C4', 'R5C4'],
  ['R5C6', 'R4C6', 'R4C5'],
  ['R7C9', 'R6C9', 'R6C8', 'R6C7'],
];

const shape = new Shape('9x9');

// Pair-subset id of a digit: {1,9}->1, {2,8}->2, {3,7}->3, {4,6}->4, 5->5.
const subset = d => Math.min(d, 10 - d);

const sameParity = Pair.fnToKey((a, b) => a % 2 === b % 2, shape);
// Different subsets and neither digit is 5.
const tentropyPair = Pair.fnToKey((a, b) => a !== 5 && b !== 5 && subset(a) !== subset(b), shape);

const mirror = [];
for (let r = 1; r <= 9; r++) {
  for (let c = r + 1; c <= 9; c++) {
    mirror.push(new Pair(sameParity, 'same parity', makeCellId(r, c), makeCellId(c, r)));
  }
}

// One Pair per pair of cells on the same line.
const tentropy = tentropyLines.flatMap(line =>
  line.flatMap((a, i) => line.slice(i + 1).map(b => new Pair(tentropyPair, 'tentropy', a, b))));

return [
  shape,
  ...mirror,
  ...tentropy,
  ...arrows.map(([bulb, ...arm]) => new Arrow(bulb, ...arm)),
];
