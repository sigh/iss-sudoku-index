// Title: A Killer Skyscraper
// Author: Laura Soler
// Video: https://www.youtube.com/watch?v=qp37pnVMpNw
// Source: https://cracking-the-cryptic.web.app/sudoku/LjD3JbHLTF

// Normal 9x9 sudoku (rows, columns, 3x3 boxes) with 4 interior givens.
// Digits in the 9x9 grid are skyscraper heights. The 25 dotted cages partition
// the 81 grid cells plus 25 cells in the 1-cell border ring outside the grid;
// each cage sums to its printed total with no repeated digits (including any
// outside cells). Each active border cell holds the skyscraper visibility count
// looking into its row or column from that side (taller buildings hide shorter
// buildings behind them). Underlay colours distinguish adjacent cages and are
// decorative.

// Provenance: 4 given digits from the source grid (shifted from 11x11 canvas
// to the interior 9x9 play grid).
const givens = [
  new Given('R3C3', 9),
  new Given('R3C7', 8),
  new Given('R7C3', 1),
  new Given('R7C7', 7),
];

// Active outside skyscraper positions by side (ascending grid column/row index),
// derived from the 13 cages that extend into the 1-cell border ring.
const topCols = [1, 2, 3, 5, 6, 7, 8, 9];
const bottomCols = [2, 3, 5, 6, 7];
const leftRows = [1, 2, 3, 4, 5, 6, 7];
const rightRows = [2, 6, 7, 8, 9];

const topVar = new Var('T', 'top skyscraper clues', topCols.length);
const bottomVar = new Var('B', 'bottom skyscraper clues', bottomCols.length);
const leftVar = new Var('L', 'left skyscraper clues', leftRows.length);
const rightVar = new Var('R', 'right skyscraper clues', rightRows.length);
const outsideVars = [topVar, bottomVar, leftVar, rightVar];

const topCell = c => topVar.cell(topCols.indexOf(c) + 1);
const bottomCell = c => bottomVar.cell(bottomCols.indexOf(c) + 1);
const leftCell = r => leftVar.cell(leftRows.indexOf(r) + 1);
const rightCell = r => rightVar.cell(rightRows.indexOf(r) + 1);

// Skyscraper visibility NFA over [clue, ...lineFromClue]:
// - target: the first symbol read (the outside clue cell's digit, 1..9).
// - tallest: highest skyscraper seen so far along the line (0 before line).
// - visible: count of skyscrapers strictly taller than all earlier ones.
// Prunes branches once visible exceeds target; accepts when visible === target.
const skySpec = NFA.encodeSpec({
  startState: { target: null, tallest: 0, visible: 0 },
  transition: ({ target, tallest, visible }, value) => {
    if (target === null) return { target: value, tallest: 0, visible: 0 };
    const nextVisible = visible + (value > tallest ? 1 : 0);
    if (nextVisible > target) return undefined;
    return {
      target,
      tallest: Math.max(tallest, value),
      visible: nextVisible,
    };
  },
  accept: ({ target, visible }) => target !== null && visible === target,
  maxDepth: 10,
}, 9);

const colCells = c => Array.from({ length: 9 }, (_, i) => makeCellId(i + 1, c));
const rowCells = r => Array.from({ length: 9 }, (_, i) => makeCellId(r, i + 1));

const skyscraperClues = [
  ...topCols.map(c => new NFA(skySpec, 'sky', topCell(c), ...colCells(c))),
  ...bottomCols.map(c => new NFA(skySpec, 'sky', bottomCell(c), ...colCells(c).reverse())),
  ...leftRows.map(r => new NFA(skySpec, 'sky', leftCell(r), ...rowCells(r))),
  ...rightRows.map(r => new NFA(skySpec, 'sky', rightCell(r), ...rowCells(r).reverse())),
];

// Provenance: 25 killer cages from the source cages list (canvas cells mapped
// to 9x9 grid ids or outside border Var ids).
const cages = [
  new Cage(27, leftCell(1), 'R1C1', topCell(1), topCell(2), 'R1C2', 'R2C2'),
  new Cage(17, topCell(3), 'R1C3', 'R1C4'),
  new Cage(16, topCell(5), topCell(6), 'R1C6'),
  new Cage(24, topCell(7), 'R1C7', 'R2C7', 'R2C8', 'R2C9', rightCell(2)),
  new Cage(18, topCell(8), 'R1C8', 'R1C9', topCell(9)),
  new Cage(15, leftCell(2), leftCell(3), 'R2C1', 'R3C1', 'R3C2'),
  new Cage(30, 'R2C3', 'R3C3', 'R3C4', 'R2C4'),
  new Cage(15, 'R1C5', 'R2C5', 'R3C5', 'R3C6', 'R2C6'),
  new Cage(31, 'R3C7', 'R4C7', 'R4C8', 'R3C8', 'R3C9', 'R4C9'),
  new Cage(28, 'R4C6', 'R5C6', 'R5C7', 'R6C7'),
  new Cage(14, 'R5C8', 'R6C8'),
  new Cage(15, 'R5C9', 'R6C9', 'R7C9', rightCell(7), rightCell(6)),
  new Cage(20, 'R9C9', 'R8C9', rightCell(8), rightCell(9)),
  new Cage(13, 'R7C8', 'R8C8', 'R8C7', 'R7C7'),
  new Cage(13, 'R9C7', bottomCell(7), 'R9C8'),
  new Cage(10, leftCell(4), leftCell(5), 'R5C1'),
  new Cage(15, 'R4C1', 'R4C2'),
  new Cage(18, 'R4C3', 'R4C4', 'R4C5', 'R5C5', 'R5C4'),
  new Cage(32, 'R6C5', 'R7C5', 'R8C5', 'R6C6', 'R7C6'),
  new Cage(21, 'R8C6', 'R9C6', bottomCell(6), 'R9C5', bottomCell(5), 'R9C4'),
  new Cage(21, 'R6C4', 'R7C4', 'R8C4', 'R8C3'),
  new Cage(22, 'R5C2', 'R6C2', 'R7C2', 'R7C3', 'R6C3', 'R5C3'),
  new Cage(20, leftCell(6), leftCell(7), 'R7C1', 'R6C1'),
  new Cage(25, 'R8C1', 'R9C1', 'R9C2', 'R8C2'),
  new Cage(9, 'R9C3', bottomCell(3), bottomCell(2)),
];

return [
  new Shape('9x9'),
  ...givens,
  ...outsideVars,
  ...skyscraperClues,
  ...cages,
];
