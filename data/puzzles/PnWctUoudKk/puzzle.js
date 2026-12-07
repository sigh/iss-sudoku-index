// Title: And Then There Were None
// Author: fjam
// Video: https://www.youtube.com/watch?v=PnWctUoudKk
// Source: https://app.crackingthecryptic.com/sudoku/mJ84P77h6g

// Normal sudoku rules apply, but the alphabet is the ten digits 0-9 and the
// grid is filled "with the nine victims, leaving out the murderer": one digit
// is absent from the whole grid, so every row, column and box holds the same
// nine-digit subset of 0-9.
//
// The rhyme's ten verses each kill one digit, and "each line of the rhyme
// refers only to the remaining digits", so the ten victims are ten distinct
// digits, i.e. all of 0-9. Verse-to-clue mapping, as stated in the setter's
// rules/solution guide (georgethetoad.co.uk/ctcHunts/AndThenThereWereNone.pdf):
//   v1  sandwich filling R1C4, even (grey square)
//   v2  R8C9, the caged cell on the white-dot chain ("white" "stones")
//   v3  R2C2, where the two green whisper lines cross
//   v4  R8C2, the caged cell on the purple renban line, a digit that is
//       mirror-symmetric about the line: 0 or 8
//   v5  R6C6, the caged tip of the arrow
//   v6  no cell; "shot for different parity": its parity differs from that of
//       the four digits remaining after it (v7-v10), which share one parity
//   v7  no cell; the red fish is a red herring and carries no rule
//   v8  R2C8, the middle of the between line; "squashed between the others":
//       the two remaining digits (v9, v10) sit in its circles R1C9 and R3C7
//   v9  R8C6, the thermometer's tip ("peak temperature")
//   v10 R4C8, caged, odd (grey circle, "oddly")
// The murderer, absent from the grid, is then one of the two unplaced victims.
const shape = new Shape('9x9', '0-9');

// Off-grid cells for the two victims no cell identifies: VS (verse 6) and
// VH (verse 7, the herring's victim).
const v6 = new Var('S', 'Verse 6 victim', 1);
const v7 = new Var('H', 'Verse 7 victim', 1);

// Sandwich, verse 1: thin rectangles drawn in R1C3 and R1C5 are the crusts,
// holding the grid's highest and lowest digits (either order). Row 1 holds
// the grid's whole digit set, so every other row-1 cell lies between them.
const sandwich = new Between(
  'R1C3', 'R1C1', 'R1C2', 'R1C4', 'R1C6', 'R1C7', 'R1C8', 'R1C9', 'R1C5');

// Parity shadings: grey square on R1C4 (even), grey circle on R4C8 (odd).
const evenCell = new Given('R1C4', 0, 2, 4, 6, 8);
const oddCell = new Given('R4C8', 1, 3, 5, 7, 9);

// Whispers, verse 3: the two green lines.
const whispers = [
  new Whisper(5, 'R1C2', 'R2C2', 'R3C2', 'R4C2'),
  new Whisper(5, 'R2C1', 'R2C2', 'R2C3'),
];

// Renban, verse 4: the purple line, and its victim "chopped itself
// symmetrically".
const renban = new Renban('R7C2', 'R8C2', 'R9C2');
const symmetricDigit = new Given('R8C2', 0, 8);

// Arrow, verse 5: hollow bulb on R6C2, arm along row 6.
const arrow = new Arrow('R6C2', 'R6C3', 'R6C4', 'R6C5', 'R6C6');

// White dots on the column 9 edges R4C9..R8C9, verse 2.
const dotChain = new WhiteDot('R4C9', 'R5C9', 'R6C9', 'R7C9', 'R8C9');

// Between line, verse 8: hollow circles R3C7 and R1C9 joined through R2C8.
const betweenLine = new Between('R3C7', 'R2C8', 'R1C9');
// "The others" squashing v8 are the two digits left (v9 R8C6, v10 R4C8):
// the circles hold that pair, in either order.
const circlesHoldLastTwo = new SameValues(2, 'R1C9', 'R3C7', 'R8C6', 'R4C8');

// Thermometer, verse 9: filled bulb on R9C6.
const thermo = new Thermo('R9C6', 'R9C5', 'R8C4', 'R7C4', 'R8C5', 'R8C6');

// Verse 6: [v6, v7, v8, v9, v10] is one parity followed by four of the other.
const parity = new Regex(
  '[02468][13579]{4}|[13579][02468]{4}',
  ...v6.cells(), ...v7.cells(), 'R2C8', 'R8C6', 'R4C8');

// The ten victims, v1..v10, are ten distinct digits.
const victims = new AllDifferent(
  'R1C4', 'R8C9', 'R2C2', 'R8C2', 'R6C6',
  ...v6.cells(), ...v7.cells(), 'R2C8', 'R8C6', 'R4C8');

return [
  shape,
  new RegionSameValues(),
  v6,
  v7,
  sandwich,
  evenCell,
  oddCell,
  ...whispers,
  renban,
  symmetricDigit,
  arrow,
  dotChain,
  betweenLine,
  circlesHoldLastTwo,
  thermo,
  parity,
  victims,
];
