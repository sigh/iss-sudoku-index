// Title: A Hard Day's Knight
// Author: Michael Lefkowitz
// Video: https://www.youtube.com/watch?v=raW-A8-bAbk
// Source: https://sudokupad.app/ntlj2pjvpn

// Rules encoded: normal sudoku; cells a knight's move apart differ; the red
// line (R6C6-R7C5) holds one even and one odd digit; each cage's digits sum
// to the 3-digit number in its pill. Each pill is drawn over three grid cells
// and its number is read from them left to right as hundreds, tens, units.
// Cage cells repeat digits, so both cages are plain sums, not all-different.
const shape = new Shape('9x9');
const oneEvenOneOdd = Pair.fnToKey((a, b) => (a + b) % 2 === 1, shape);

// Black cage: R2C2-R8C8 (drawn 7x7 block). Blue cage: 19 drawn cells, listed by row.
const range = (a, b) => Array.from({length: b - a + 1}, (_, i) => a + i);
const cells = (rows, c0, c1) => rows.flatMap(r => range(c0, c1).map(c => makeCellId(r, c)));
const blackCells = cells(range(2, 8), 2, 8);
const blueCells = [...cells([4, 5, 6], 3, 7), ...cells([7], 4, 7)];

// Cage sum minus the pill number (100a + 10b + c) equals 0.
const pillSum = (cage, [h, t, u]) =>
  new Sum(0, ...cage, [h, -100], [t, -10], [u, -1]);

return [
  shape,
  new AntiKnight(),
  new Pair(oneEvenOneOdd, 'red line', 'R6C6', 'R7C5'),
  pillSum(blackCells, ['R1C7', 'R1C8', 'R1C9']),
  pillSum(blueCells, ['R3C3', 'R3C4', 'R3C5']),
];
