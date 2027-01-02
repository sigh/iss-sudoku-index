// Title: Music Box
// Author: Vitray
// Video: https://www.youtube.com/watch?v=AgQ25A6Wv0M
// Source: https://sudokupad.app/o0kus1y2ci

// Rules: normal 9x9 sudoku (standard 3x3 boxes), anti-knight, anti-king,
// non-consecutive (orthogonally adjacent), two pink renban lines, one X and
// one V edge mark (no negative constraint on XV).
// Renban paths and XV marks transcribed from the drawn lines and overlays.

return [
  new Shape('9x9'),
  new AntiKnight(),
  new AntiKing(),
  new AntiConsecutive(),
  new Renban('R4C6', 'R5C5'),
  new Renban('R4C5', 'R4C4', 'R5C4', 'R6C4', 'R6C5', 'R6C6', 'R5C6'),
  new X('R4C4', 'R4C5'),
  new V('R5C4', 'R6C4'),
];
