// Title: Hook, Line & Sinker
// Author: PhyDraLey
// Video: https://www.youtube.com/watch?v=mzDTsw8AK3c
// Source: https://sudokupad.app/1dvit5g49k

// Rules: standard 9x9 sudoku (no givens). Arrows: arm digits sum to the
// attached circle. Thermometers: digits increase strictly from bulb to tip.
// Kropki dots: white dots connect consecutive digits, black dots connect a
// 1:2 ratio (no negative constraint stated). Grey squares hold even digits.
// No omissions.

// Grey square underlays (#0003).
const evens = ['R2C4', 'R4C6'].map((c) => new Given(c, 2, 4, 6, 8));

// Grey lines (#cccf), ordered from bulb underlay (#cccf circle) to tip.
// R8C8->R7C9 and R2C8->R1C7 are stored tip-first in the drawn line strokes.
const thermos = [
  new Thermo('R2C2', 'R3C1'),
  new Thermo('R8C8', 'R7C9'),
  new Thermo('R2C8', 'R1C7'),
  new Thermo('R3C3', 'R4C4', 'R4C5', 'R5C6', 'R6C6', 'R6C5', 'R5C4'),
];

// Grey arrows (#aaaf), circle overlay first followed by arm cells to the tip.
const arrows = [
  new Arrow('R1C7', 'R2C6', 'R2C5', 'R2C4', 'R3C3'),
  new Arrow('R7C9', 'R6C8', 'R5C8', 'R4C8', 'R3C7'),
  new Arrow('R9C3', 'R8C4', 'R8C5', 'R8C6'),
  new Arrow('R3C1', 'R4C2', 'R5C2', 'R6C2', 'R7C3'),
];

// White circular edge overlays (fill #FFFFFF, border #000000).
const whiteDots = [
  new WhiteDot('R6C1', 'R6C2'),
  new WhiteDot('R6C5', 'R7C5'),
  new WhiteDot('R9C5', 'R9C6'),
  new WhiteDot('R5C6', 'R5C7'),
  new WhiteDot('R7C9', 'R8C9'),
];

// Black circular edge overlay (fill #000000).
const blackDots = [
  new BlackDot('R7C3', 'R8C3'),
];

return [
  new Shape('9x9'),
  ...evens,
  ...thermos,
  ...arrows,
  ...whiteDots,
  ...blackDots,
];
