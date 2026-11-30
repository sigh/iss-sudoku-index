// Title: Going Up?
// Author: FullDeck and Missing a Few Cards
// Video: https://www.youtube.com/watch?v=Unf4a23zaTQ
// Source: https://sudokupad.app/mdp/going-up

// Rules encoded:
// - Standard sudoku.
// - Elevators (grey rectangles): the digit in an elevator cell equals the number of
//   skyscraper-visible digits in its whole column, viewed from the bottom (row 9) upward.
//   Digits do not repeat among elevator cells.
// - Numbered Rooms: each clue k left of row r says the cell at position N of that row
//   (reading left to right) holds k, where N is the digit in the row's first cell.
//   The clues 9..1 sit beside rows 1..9.

const geometry = cellGeometry('9x9');
const graph = cellGraph('9x9');

// Elevator cells, from the seven grey rectangles drawn in the grid.
const elevators = ['R3C5', 'R8C3', 'R2C1', 'R1C4', 'R6C2', 'R4C8', 'R5C7'];

// Per elevator: a disjunction over the digit k it shows, tying it to the visible count.
const elevatorClues = elevators.map(cell => {
  const column = graph.column(cell).slice().reverse();  // bottom to top
  const options = [];
  for (let k = 1; k <= 9; k++) {
    options.push(new And([new Given(cell, k), Skyscraper.fromCells(k, column, geometry)]));
  }
  return new Or(options);
});

// Left-edge clue digits as drawn beside rows 1..9.
const roomClues = [9, 8, 7, 6, 5, 4, 3, 2, 1].map((k, i) => NumberedRoom.fromCells(k, graph.row(i + 1), geometry));

return [
  new Shape('9x9'),
  new Given('R1C2', 7),
  new Given('R3C7', 5),
  new Given('R6C8', 7),
  new Given('R8C4', 6),
  new AllDifferent(...elevators),
  ...elevatorClues,
  ...roomClues,
];
