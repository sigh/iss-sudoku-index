// Title: Crack the Cages
// Author: RockyRoer
// Video: https://www.youtube.com/watch?v=YGlH2Ddznc0
// Source: https://app.crackingthecryptic.com/sudoku/fjrpMdgLr6

// Rules:
// - Normal 9x9 sudoku rules apply.
// - Digits do not repeat in cages.
// - Cages can be split into two sections, in one of which the digits sum to the
//   cage number, and in the other of which the digits multiply to the cage
//   number. Each section is a non-empty orthogonally connected sub-region of
//   the cage ("split into two sections").

const shape = new Shape('9x9');
const graph = cellGraph(shape);

// 13 drawn cages from the source grid.
const CAGES = [
  { name: 'A30', total: 30, cells: ['R1C1', 'R1C2', 'R1C3', 'R1C4', 'R1C5', 'R1C6', 'R1C7', 'R1C8'] },
  { name: 'B20', total: 20, cells: ['R3C1', 'R2C1', 'R2C2', 'R2C3', 'R3C3'] },
  { name: 'C10', total: 10, cells: ['R2C4', 'R2C5', 'R2C6', 'R2C7', 'R2C8'] },
  { name: 'D30', total: 30, cells: ['R1C9', 'R2C9', 'R3C9', 'R4C9', 'R5C9', 'R6C9', 'R7C9', 'R8C9'] },
  { name: 'E20', total: 20, cells: ['R3C2', 'R4C1', 'R4C2', 'R4C3', 'R5C1', 'R5C2'] },
  { name: 'F21', total: 21, cells: ['R3C4', 'R3C5', 'R4C4', 'R4C5', 'R5C5', 'R6C5'] },
  { name: 'G16', total: 16, cells: ['R3C7', 'R3C8', 'R4C8', 'R5C8'] },
  { name: 'H15', total: 15, cells: ['R5C3', 'R6C2', 'R6C3', 'R7C2', 'R7C3'] },
  { name: 'I18', total: 18, cells: ['R5C4', 'R6C4', 'R7C4', 'R8C2', 'R8C3', 'R8C4'] },
  { name: 'J14', total: 14, cells: ['R6C1', 'R7C1', 'R8C1', 'R9C1'] },
  { name: 'K18', total: 18, cells: ['R6C6', 'R6C7', 'R7C6', 'R7C7', 'R7C8'] },
  { name: 'L12', total: 12, cells: ['R8C5', 'R8C6', 'R8C7', 'R8C8'] },
  { name: 'M28', total: 28, cells: ['R9C2', 'R9C3', 'R9C4', 'R9C5', 'R9C6', 'R9C7', 'R9C8', 'R9C9'] },
];

// Build one NFA per cage over its cells in order.
// State { split, pos, sum, prod } tracks:
// - split: index into all ordered bipartitions (sumCells, prodCells) of the
//   cage where both sections are non-empty and orthogonally connected.
// - pos: next cell index to consume (0..cells.length).
// - sum / prod: running sum of sumCells and running product of prodCells.
// Branches are pruned whenever the remaining sum cells cannot reach total
// (each digit is 1..9) or the running product no longer divides total.
function splitCageNFA({ name, total, cells }) {
  const n = cells.length;
  const splits = [];
  for (let mask = 1; mask < (1 << n) - 1; mask++) {
    const sumCells = [];
    const prodCells = [];
    for (let i = 0; i < n; i++) {
      if ((mask >> i) & 1) sumCells.push(cells[i]);
      else prodCells.push(cells[i]);
    }
    if (!graph.connected(sumCells) || !graph.connected(prodCells)) continue;
    const steps = [];
    let remSum = sumCells.length;
    let remProd = prodCells.length;
    for (let i = 0; i < n; i++) {
      const isSum = ((mask >> i) & 1) === 1;
      if (isSum) remSum--;
      else remProd--;
      steps.push({ isSum, remSum, remProd });
    }
    splits.push(steps);
  }
  const spec = NFA.encodeSpec({
    startState: splits.map((_, split) => ({ split, pos: 0, sum: 0, prod: 1 })),
    transition: ({ split, pos, sum, prod }, v) => {
      if (pos >= n) return undefined;
      const { isSum, remSum, remProd } = splits[split][pos];
      if (isSum) {
        const nextSum = sum + v;
        if (nextSum + remSum > total || nextSum + remSum * 9 < total) return undefined;
        return { split, pos: pos + 1, sum: nextSum, prod };
      }
      const nextProd = prod * v;
      if (total % nextProd !== 0) return undefined;
      if (remProd === 0 && nextProd !== total) return undefined;
      return { split, pos: pos + 1, sum, prod: nextProd };
    },
    accept: ({ pos, sum, prod }) => pos === n && sum === total && prod === total,
  }, shape);
  return new NFA(spec, name, ...cells);
}

const cageDistinct = CAGES.map(({ cells }) => new AllDifferent(...cells));
const splitCages = CAGES.map(splitCageNFA);

return [
  shape,
  ...cageDistinct,
  ...splitCages,
];
