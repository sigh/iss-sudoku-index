// Title: unknown
// Author: Unknown
// Video: https://www.youtube.com/watch?v=kxcFKeyER0o
// Source: https://cracking-the-cryptic.web.app/sudoku/pdbPTjmPBj

// Normal 6x6 sudoku rules apply (digits 1 to 6 in each row, column, and 2x3
// box). Four thermometers are drawn: two are real (digits strictly increase
// away from the bulb) and two are broken (digits strictly decrease away from
// the bulb), per the spoken rules in the video (2:32-3:45). Which two are real
// and which two are broken is not stated, so each thermometer gets a
// solver-chosen polarity flag and only the 2-real / 2-broken split is imposed.
// Because of that equal split and the absence of givens, the board is an
// intentional 2-solution demonstration puzzle whose two solutions are digit
// complements (d <-> 7 - d).

// Four grey thermometer strokes, bulb cell first, transcribed from the grey
// lines and solid grey bulb circles in the source (lines 2-4 are drawn
// tip-first in the source and reversed here so the bulb comes first).
const THERMOS = [
  ['R5C6', 'R4C6', 'R3C6', 'R2C6', 'R1C6', 'R1C5'],
  ['R2C1', 'R3C1', 'R4C1', 'R5C1', 'R6C1', 'R6C2'],
  ['R2C2', 'R1C2', 'R1C3', 'R1C4'],
  ['R6C4', 'R5C4', 'R5C3', 'R5C2'],
];

const NORMAL_COUNT = 2;

// One polarity flag per thermometer restricted to {1, 2}: 1 = real/normal
// (increasing from bulb), 2 = broken (decreasing from bulb).
const flags = new Var('M', 'thermometer polarity flags', THERMOS.length);
const flagCells = flags.cells();

return [
  new Shape('6x6'),

  flags,
  ...flagCells.map((cell) => new Given(cell, 1, 2)),
  // Exactly two flags are 1 (real); the other two must be 2 (broken).
  new ContainExact(Array(NORMAL_COUNT).fill(1).join('_'), ...flagCells),

  // A broken thermometer decreasing from its bulb is a standard Thermo read
  // from tip back to bulb.
  ...THERMOS.map((cells, i) => new Or([
    new And([
      new Given(flagCells[i], 1),
      new Thermo(...cells),
    ]),
    new And([
      new Given(flagCells[i], 2),
      new Thermo(...[...cells].reverse()),
    ]),
  ])),
];
