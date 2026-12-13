// Title: The New Miracle
// Author: Aad van de Wetering
// Video: https://www.youtube.com/watch?v=Tv-48b-KuxI
// Source: https://cracking-the-cryptic.web.app/sudoku/897LqtfTQD

// Rules (spoken in video at 04:00-04:50):
// - Normal 9x9 sudoku rules apply.
// - Anti-Knight: identical digits cannot be a chess knight's move apart.
// - Anti-King: identical digits cannot be a chess king's move apart.
// - Orthogonal Non-Consecutive: orthogonally adjacent cells cannot contain consecutive digits.

return [
  new Shape('9x9'),

  // Givens from the source puzzle grid and video frame
  new Given('R3C5', 4),
  new Given('R4C3', 3),

  new AntiKnight(),
  new AntiKing(),
  new AntiConsecutive(),
];
