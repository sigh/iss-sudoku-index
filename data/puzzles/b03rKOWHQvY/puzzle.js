// Title: NYE 2027
// Author: James Kopp
// Video: https://www.youtube.com/watch?v=b03rKOWHQvY
// Source: https://sudokupad.app/8yvxnpsnfc

// Rules encoded:
// - Normal 9x9 sudoku rules (rows, columns, 3x3 boxes).
// - Adjacent digits along a green line differ by at least 5 (German Whispers).
// - Numbered outside arrows give the sum of digits along that diagonal
//   (repeats allowed where other rules permit).
// Omissions: none.

// Givens from drawn grid cells.
const givens = [
  new Given('R1C8', 2),
  new Given('R2C9', 7),
  new Given('R8C5', 2),
  new Given('R9C6', 7),
];

// Seven green lines (#67f067) from drawn stroke waypoints.
// Lines 4 & 5 share R4C6 and lines 6 & 7 share R6C6; kept separate so no
// adjacency is added across branches.
const whispers = [
  new Whisper(5, 'R3C1', 'R2C2', 'R1C3', 'R2C3', 'R3C3', 'R4C3', 'R3C4', 'R2C5'),
  new Whisper(5, 'R1C7', 'R2C8', 'R3C9'),
  new Whisper(5, 'R5C2', 'R6C3', 'R7C4', 'R8C5'),
  new Whisper(5, 'R2C6', 'R3C6', 'R4C6', 'R4C7', 'R4C8'),
  new Whisper(5, 'R4C6', 'R5C5', 'R6C4'),
  new Whisper(5, 'R7C9', 'R6C8', 'R5C7', 'R6C6', 'R7C5', 'R8C6', 'R9C7'),
  new Whisper(5, 'R6C6', 'R7C7', 'R8C8'),
];

// Four outside numbered arrows paired by position and ray direction.
const geometry = cellGeometry('9x9');
const graph = cellGraph('9x9');
const littleKillers = [
  LittleKiller.fromCells(20, graph.ray('R3C1', 1, 1), geometry),
  LittleKiller.fromCells(27, graph.ray('R4C1', 1, 1), geometry),
  LittleKiller.fromCells(20, graph.ray('R6C9', 1, -1), geometry),
  LittleKiller.fromCells(27, graph.ray('R5C9', -1, -1), geometry),
];

return [
  new Shape('9x9'),
  ...givens,
  ...whispers,
  ...littleKillers,
];
