// Title: Sufuku
// Author: Crossnum Games
// Video: https://www.youtube.com/watch?v=5m4iOnRR7-E
// Source: https://sudokupad.app/jasvszn9k6

// Rules: each cell holds 2, 3 or 4. Every row, column and region holds
// four 4s, three 3s and two 2s (repeats allowed, so no all-different).
// The 9x9 grid has 9 irregular regions; the 22 printed givens are listed below.
// Values run 1-4 because ranges cannot start at 2; the house counts below leave no
// room for a 1 (nine cells, all taken by 2s, 3s and 4s).
const shape = new Shape('9x9', 4, 'Raw');
const graph = cellGraph(shape);

// Region map as drawn in the puzzle (one letter per cell, row by row).
const regionMap = [
  'AABBBBBCC',
  'AAABBBCCC',
  'DAAABCCCE',
  'DDAFFFCEE',
  'DDDFFFEEE',
  'DDGFFFHEE',
  'DGGGIHHHE',
  'GGGIIIHHH',
  'GGIIIIIHH',
];
const regions = {};
regionMap.forEach((line, r) => [...line].forEach((ch, c) => {
  (regions[ch] = regions[ch] || []).push(makeCellId(r + 1, c + 1));
}));

// Each house contains exactly 4 fours, 3 threes and 2 twos.
const houses = [...graph.rows(), ...graph.columns(), ...Object.values(regions)];
const counts = houses.map(house => new ContainExact('2_2_3_3_3_4_4_4_4', ...house));

// Printed givens, row by row ('.' = empty).
const givenMap = [
  '.2.....4.',
  '4.....44.',
  '.2....4..',
  '4.4....4.',
  '.....2...',
  '4...42.4.',
  '.....33..',
  '....3....',
  '..2..3...',
];
const givens = [];
givenMap.forEach((line, r) => [...line].forEach((ch, c) => {
  if (ch !== '.') givens.push(new Given(makeCellId(r + 1, c + 1), Number(ch)));
}));

return [shape, ...givens, ...counts];
