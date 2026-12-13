// Title: Myriapods: New Batch
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=CTslw8YRccw
// Source: https://sudokupad.app/8opgiv0h40?setting-disableemoji=1

// Rules (normal 9x9 sudoku plus myriapod rules established in linked Studies 1-8):
// - Study 1 (blue forked tongue + seams): segments separated by stitched seams
//   on a myriapod have equal sums.
// - Study 2 (large light-purple circle): the circled cell holds the total cell
//   length of its myriapod.
// - Study 3 (solid stripes on head): solid yellow stripes = all odd digits on
//   that myriapod; solid cyan stripes = all even digits on that myriapod.
// - Study 4 (purple tail arrow): digits strictly increase from head to tail.
// - Study 5 (two heads): digits along the myriapod form a palindrome.
// - Study 6 (alternating yellow/cyan head stripes): digits along the myriapod
//   alternate in parity (odd/even).
// - Study 7 (antennae + head diamond): dark-purple diamond head equals the sum
//   of the two cells touched by its antennae; light-purple diamond head equals
//   the absolute difference of the two cells touched by its antennae.
// - Study 8 (orange-framed tile icons): each tile holds the total count of
//   myriapods in the grid bearing the pictured feature.
// - Studies 1-8 tabs -> eggs: each of the 8 eggs carries a 3-dot yellow/purple
//   triangle matching one study's row/column tabs and takes that study's
//   intersection digit (Study 1's YYP R1C2=3 matches the printed given R6C4=3).
// Fog of war is UI reveal only.

const shape = new Shape('9x9');

// Printed given (R6C4=3) plus the 7 other eggs hatched from Studies 1-8 tabs.
const eggs = [
  ['R1C1', 1], // PPP -> Study 8 R4C2=1
  ['R1C9', 3], // PYP -> Study 7 R5C3=3
  ['R4C4', 2], // YYY -> Study 6 R1C2=2
  ['R4C6', 1], // YPY -> Study 4 R3C3=1
  ['R6C4', 3], // YYP -> Study 1 R1C2=3 (also printed given)
  ['R6C6', 5], // YPP -> Study 5 R4C2=5
  ['R9C1', 2], // PPY -> Study 3 R4C1=2
  ['R9C9', 6], // PYY -> Study 2 R6C6=6
].map(([cell, val]) => new Given(cell, val));

// Large light-purple circles on myriapods (drawn overlays at R2C9, R3C4, R7C5, R8C3)
// equal the cell count of their host myriapod.
const lengthCircles = [
  ['R2C9', 4], // M2: R1C7-R1C8-R2C8-R2C9 (len 4)
  ['R3C4', 5], // M5: R3C6-R2C6-R2C5-R3C5-R3C4 (len 5)
  ['R7C5', 6], // M13: R9C5-R8C5-R7C5-R7C6-R7C7-R7C8 (len 6)
  ['R8C3', 3], // M15: R9C3-R8C3-R8C4 (len 3)
].map(([cell, len]) => new Given(cell, len));

// Orange-framed tile icons (drawn underlays at R1C2, R4C1, R5C2) count myriapods
// in the grid with the pictured feature.
const orangeTiles = [
  ['R1C2', 7], // striped head: M1, M3, M5, M6, M12, M14, M17
  ['R4C1', 3], // two-headed: M8, M15, M16
  ['R5C2', 4], // tail arrow: M6, M9, M10, M11
].map(([cell, count]) => new Given(cell, count));

// Blue-tongued myriapods split by stitched seams (M4 and M13).
const seamEqualSums = [
  new EqualSum(['R6C3', 'R5C3', 'R4C3'], ['R3C3', 'R3C2', 'R2C2'], ['R2C3']),
  new EqualSum(['R9C5', 'R8C5'], ['R7C5'], ['R7C6', 'R7C7', 'R7C8']),
];

// Solid yellow-striped myriapods (M6, M17): all odd digits.
const oddMyriapods = [
  'R3C7', 'R2C7',
  'R8C9', 'R8C8', 'R9C8',
].map((cell) => new Given(cell, 1, 3, 5, 7, 9));

// Solid cyan-striped myriapod (M3): all even digits.
const evenMyriapods = [
  'R2C1', 'R3C1',
].map((cell) => new Given(cell, 2, 4, 6, 8));

// Alternating yellow/cyan-striped myriapods (M1, M5, M12, M14): alternating parity.
const alternatingParity = [
  new Modular(2, 'R1C3', 'R1C4', 'R1C5', 'R1C6'),
  new Modular(2, 'R3C6', 'R2C6', 'R2C5', 'R3C5', 'R3C4'),
  new Modular(2, 'R7C1', 'R7C2'),
  new Modular(2, 'R9C2', 'R8C2', 'R8C1'),
];

// Tail-arrow myriapods (M6, M9, M10, M11): strictly increasing from head to tail.
const tailArrows = [
  new Thermo('R3C7', 'R2C7'),
  new Thermo('R5C1', 'R6C1', 'R6C2'),
  new Thermo('R5C9', 'R6C9', 'R7C9'),
  new Thermo('R6C7', 'R6C8'),
];

// Two-headed myriapods (M8, M15, M16): palindromes.
const twoHeaded = [
  new Palindrome('R4C7', 'R5C7', 'R5C6'),
  new Palindrome('R9C3', 'R8C3', 'R8C4'),
  new Palindrome('R8C6', 'R8C7', 'R9C7'),
];

// Antennae + diamond heads (M7 dark diamond = sum; M10 light diamond = |diff|).
const antennae = [
  // M7 head R5C5 (dark diamond): both antennae end in R6C5, so R5C5 = R6C5 + R6C5.
  new Arrow('R5C5', 'R6C5', 'R6C5'),
  // M10 head R5C9 (light diamond): antennae end in R4C8 and R4C9, so R5C9 = |R4C8 - R4C9|.
  new Or([
    new Arrow('R4C8', 'R4C9', 'R5C9'),
    new Arrow('R4C9', 'R4C8', 'R5C9'),
  ]),
];

return [
  shape,
  ...eggs,
  ...lengthCircles,
  ...orangeTiles,
  ...seamEqualSums,
  ...oddMyriapods,
  ...evenMyriapods,
  ...alternatingParity,
  ...tailArrows,
  ...twoHeaded,
  ...antennae,
];
