// Title: Read between the cages
// Author: shady moon
// Video: https://www.youtube.com/watch?v=sDeR9rmjEj8
// Source: https://sudokupad.app/xyrh6tfdyq

// Rules encoded:
// - Normal 9x9 Sudoku rules apply.
// - Digits must not repeat in cages (four 3x3 no-total cages).
// - Digits on thermometers increase from the bulb end (two directed thermometers).
// - Digits on between lines must lie strictly between the digits in the circles on
//   each end and strictly increase from the "low" circle to the "high" circle.
//   Unlike the two bulbed thermometers, all nine between lines have two identical
//   endpoint circles and no visual low/high marker; "low" and "high" refer to
//   whichever endpoint holds the smaller and larger digit, so each line of length
//   >= 3 is strictly increasing in either its forward or reverse orientation.

// Four 3x3 no-total cages drawn in the Windoku window positions.
const cageCells = [
  ['R2C2', 'R2C3', 'R2C4', 'R3C2', 'R3C3', 'R3C4', 'R4C2', 'R4C3', 'R4C4'],
  ['R2C6', 'R2C7', 'R2C8', 'R3C6', 'R3C7', 'R3C8', 'R4C6', 'R4C7', 'R4C8'],
  ['R6C2', 'R6C3', 'R6C4', 'R7C2', 'R7C3', 'R7C4', 'R8C2', 'R8C3', 'R8C4'],
  ['R6C6', 'R6C7', 'R6C8', 'R7C6', 'R7C7', 'R7C8', 'R8C6', 'R8C7', 'R8C8'],
];

// Two directed thermometers drawn bulb-first.
const thermoPaths = [
  ['R3C7', 'R4C7', 'R5C7', 'R6C7', 'R7C7'],
  ['R8C1', 'R7C1', 'R6C1', 'R5C1'],
];

// Nine between lines drawn with symmetric endpoint circles.
const betweenLinePaths = [
  ['R1C1', 'R1C2', 'R1C3', 'R1C4'],
  ['R1C6', 'R1C7', 'R1C8', 'R1C9'],
  ['R1C6', 'R1C5', 'R1C4'],
  ['R6C9', 'R7C9', 'R8C9', 'R9C9', 'R9C8'],
  ['R5C5', 'R5C6', 'R5C7', 'R5C8', 'R5C9', 'R6C9'],
  ['R4C9', 'R3C9', 'R2C9', 'R1C9'],
  ['R5C1', 'R4C1', 'R3C1', 'R2C1', 'R1C1'],
  ['R9C8', 'R9C7', 'R9C6', 'R9C5', 'R9C4', 'R9C3', 'R9C2'],
  ['R5C1', 'R5C2', 'R5C3', 'R5C4', 'R5C5'],
];

const cages = cageCells.map((cells) => new Cage(0, ...cells));
const thermos = thermoPaths.map((cells) => new Thermo(...cells));

// On a line of length >= 3, strictly increasing from whichever endpoint is smaller
// implies every interior digit lies strictly between the two endpoints.
const betweenThermos = betweenLinePaths.map((cells) => new Or([
  new Thermo(...cells),
  new Thermo(...[...cells].reverse()),
]));

return [
  new Shape('9x9'),
  ...cages,
  ...thermos,
  ...betweenThermos,
];
