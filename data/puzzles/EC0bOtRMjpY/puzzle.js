// Title: Crimson Cut through the Green
// Author: NB
// Video: https://www.youtube.com/watch?v=EC0bOtRMjpY
// Source: https://sudokupad.app/hva096ojxs

// Rules: normal 9x9 sudoku; killer cages (distinct digits summing to total);
// green lines are German Whispers (diff >= 5); grey line has equal differences
// between all adjacent digits; arrow digits sum to the arrow's circle; X sums
// to 10; white dots are consecutive; black dots are 1:2 ratio; inequality signs
// point to the lower digit; red line is a Region Sum Line (revealed in R6C4
// under fog).
// Omitted: the fog-revealed extremal clause "lowest possible value" on the red
// Region Sum Line's common total, which quantifies over the full solution set.

// Drawn killer cages (distinct digits summing to the corner total).
const cages = [
  new Cage(18, 'R1C2', 'R2C2', 'R3C2'),
  new Cage(18, 'R1C8', 'R2C8', 'R3C8'),
  new Cage(9, 'R7C2', 'R8C2'),
  new Cage(9, 'R7C8', 'R8C8'),
  new Cage(8, 'R9C5', 'R9C6'),
];

// Drawn green lines (#67f067).
const greenWhispers = [
  new Whisper(5, 'R6C8', 'R7C8', 'R8C8'),
  new Whisper(5, 'R6C2', 'R7C2', 'R8C2', 'R8C3', 'R9C3'),
  new Whisper(5, 'R4C2', 'R3C2', 'R3C3'),
  new Whisper(5, 'R3C7', 'R3C8', 'R4C8'),
  new Whisper(5, 'R1C4', 'R1C3', 'R2C3'),
];

// Drawn grey line R5C6-R6C6-R7C6 (#aaaf). Adjacent differences |a-b| == |b-c|;
// because R5C6 and R7C6 share column 6 (a != c), this reduces to a + c - 2*b = 0.
const greyLine = new Sum(0, 'R5C6', 'R7C6', ['R6C6', -2]);

// Drawn red line (#ff2e2e); box borders divide it into equal-sum segments.
const redRegionSumLine = new RegionSumLine(
  'R8C1', 'R8C2', 'R7C3',
  'R7C4', 'R7C5',
  'R6C5', 'R5C5', 'R4C4',
  'R3C4', 'R2C5', 'R1C6',
);

// Drawn arrow: bulb at R6C6, single-cell shaft at R7C7.
const arrow = new Arrow('R6C6', 'R7C7');

// Drawn X edge overlays.
const xs = [
  new X('R5C3', 'R5C4'),
  new X('R1C9', 'R2C9'),
];

// Drawn white dot edge overlays.
const whiteDots = [
  new WhiteDot('R9C4', 'R9C5'),
  new WhiteDot('R2C5', 'R3C5'),
];

// Drawn black dot edge overlays.
const blackDots = [
  new BlackDot('R4C4', 'R4C5'),
  new BlackDot('R4C5', 'R4C6'),
  new BlackDot('R2C2', 'R3C2'),
  new BlackDot('R2C8', 'R3C8'),
];

// Drawn inequality chevrons inside R1C2 and R1C8 pointing outward to lower neighbours.
const inequalities = [
  new GreaterThan('R1C2', 'R1C1'),
  new GreaterThan('R1C2', 'R1C3'),
  new GreaterThan('R1C2', 'R2C2'),
  new GreaterThan('R1C8', 'R1C7'),
  new GreaterThan('R1C8', 'R1C9'),
  new GreaterThan('R1C8', 'R2C8'),
];

return [
  new Shape('9x9'),
  new Given('R5C5', 1),
  ...cages,
  ...greenWhispers,
  greyLine,
  redRegionSumLine,
  arrow,
  ...xs,
  ...whiteDots,
  ...blackDots,
  ...inequalities,
];
