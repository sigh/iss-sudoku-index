// Title: Rashomon
// Author: Jorava
// Video: https://www.youtube.com/watch?v=i9vcEk867zo
// Source: https://sudokupad.app/k1t3ryn6l2

// Rules encoded (no omissions):
//   - Normal 9x9 sudoku (digits 1-9 in each row, column, and 3x3 box).
//   - Two Truths and a Lie: every 3x3 box contains 3 clues of 3 distinct
//     types; exactly one clue per box is a liar (its specific restriction is
//     broken at least once), and all 9 liars are of different clue types.
//   - X (sum 10) and V (sum 5), treated as distinct clue types; no negative.
//   - Killer cages: digits sum to the corner total (all 3 cages lie inside
//     one row or column, so repeats are already forbidden by sudoku).
//   - German Whispers (green): adjacent digits differ by at least 5.
//   - Arrows (orange): arm digits sum to the digit in the goldenrod circle.
//   - Kropki black dots: 1:2 ratio; no negative.
//   - Quadruples (white corner circles): all 4 listed digits appear in the
//     surrounding 2x2 cells.
//   - Modular-3 lines (thick teal): every 3 consecutive cells hold one digit
//     from each of {1,4,7}, {2,5,8}, {3,6,9}.
//   - Between lines (thin purple): interior digits lie strictly between the
//     values in the two purple endpoint circles (strict and inclusive agree
//     because each line stays inside one 3x3 box).

const shape = new Shape('9x9');

// One Var per 3x3 box (VL1..VL9, reading order) holds the liar clue type.
const TYPES = {
  X: 1,
  V: 2,
  CAGE: 3,
  WHISPER: 4,
  ARROW: 5,
  BLACK_DOT: 6,
  QUAD: 7,
  MODULAR3: 8,
  BETWEEN: 9,
};

// Hand-transcribed from the drawn SudokuPad cages, lines, arrows, and overlays.
const clues = [
  // X marks (edge overlays labelled "X")
  { type: TYPES.X, cells: ['R2C8', 'R3C8'] },
  { type: TYPES.X, cells: ['R5C2', 'R5C3'] },
  { type: TYPES.X, cells: ['R9C4', 'R9C5'] },

  // V marks (edge overlays labelled "V")
  { type: TYPES.V, cells: ['R1C8', 'R2C8'] },
  { type: TYPES.V, cells: ['R5C5', 'R6C5'] },
  { type: TYPES.V, cells: ['R8C1', 'R8C2'] },

  // Killer cages (total, cells)
  { type: TYPES.CAGE, total: 8, cells: ['R2C4', 'R2C5'] },
  { type: TYPES.CAGE, total: 24, cells: ['R4C8', 'R5C8', 'R6C8'] },
  { type: TYPES.CAGE, total: 10, cells: ['R8C1', 'R8C2'] },

  // German Whispers (green lines)
  { type: TYPES.WHISPER, cells: ['R5C2', 'R4C2', 'R4C1', 'R5C1', 'R6C1', 'R6C2', 'R6C3', 'R5C3'] },
  { type: TYPES.WHISPER, cells: ['R8C1', 'R8C2'] },
  { type: TYPES.WHISPER, cells: ['R9C8', 'R8C8', 'R8C9'] },

  // Arrows (orange shafts with goldenrod circles; bulb first, then arm cells)
  { type: TYPES.ARROW, cells: ['R2C3', 'R1C3', 'R1C2'] },
  { type: TYPES.ARROW, cells: ['R2C6', 'R2C5', 'R2C4'] },
  { type: TYPES.ARROW, cells: ['R4C4', 'R5C5', 'R4C5'] },

  // Kropki black dots (solid black edge overlays)
  { type: TYPES.BLACK_DOT, cells: ['R1C3', 'R2C3'] },
  { type: TYPES.BLACK_DOT, cells: ['R2C4', 'R2C5'] },
  { type: TYPES.BLACK_DOT, cells: ['R8C8', 'R8C9'] },

  // Quadruples (white corner circles with 4 stacked digits; anchored top-left)
  { type: TYPES.QUAD, topLeft: 'R4C2', digits: [3, 4, 5, 6] },
  { type: TYPES.QUAD, topLeft: 'R4C8', digits: [2, 4, 7, 8] },
  { type: TYPES.QUAD, topLeft: 'R8C4', digits: [1, 2, 8, 9] },

  // Modular-3 lines (thick teal lines)
  { type: TYPES.MODULAR3, cells: ['R1C2', 'R2C1', 'R2C2', 'R2C3', 'R3C3', 'R3C2'] },
  { type: TYPES.MODULAR3, cells: ['R3C8', 'R2C7', 'R2C8', 'R2C9', 'R1C8'] },
  { type: TYPES.MODULAR3, cells: ['R8C5', 'R8C4', 'R9C4', 'R9C5'] },

  // Between lines (thin purple lines with purple endpoint circles)
  { type: TYPES.BETWEEN, cells: ['R4C6', 'R4C5', 'R4C4', 'R5C4', 'R6C4'] },
  { type: TYPES.BETWEEN, cells: ['R4C7', 'R5C7', 'R5C8', 'R5C9', 'R6C9'] },
  { type: TYPES.BETWEEN, cells: ['R7C7', 'R8C8', 'R9C8', 'R9C9'] },
];

const ALL_DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const boxOf = cell => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3) + 1;
};

const quadCells = topLeft => {
  const { row, col } = parseCellId(topLeft);
  return [
    makeCellId(row, col),
    makeCellId(row, col + 1),
    makeCellId(row + 1, col),
    makeCellId(row + 1, col + 1),
  ];
};

const clueCells = c => (c.type === TYPES.QUAD ? quadCells(c.topLeft) : c.cells);

const boxTypes = Array.from({ length: 10 }, () => []);
for (const c of clues) {
  const boxes = new Set(clueCells(c).map(boxOf));
  if (boxes.size !== 1) throw new Error(`Clue spans multiple boxes: ${JSON.stringify(c)}`);
  c.box = [...boxes][0];
  boxTypes[c.box].push(c.type);
}

// Custom Pair keys for negated clues.
const notXKey = Pair.fnToKey((a, b) => a + b !== 10, shape);
const notVKey = Pair.fnToKey((a, b) => a + b !== 5, shape);
const notWhisperKey = Pair.fnToKey((a, b) => Math.abs(a - b) < 5, shape);
const notBlackDotKey = Pair.fnToKey((a, b) => a !== 2 * b && b !== 2 * a, shape);
const sameMod3Key = Pair.fnToKey((a, b) => a % 3 === b % 3, shape);
const leKey = Pair.fnToKey((a, b) => a <= b, shape);
const geKey = Pair.fnToKey((a, b) => a >= b, shape);

// State is the running sum clamped at total + 1 (sink meaning "already exceeded").
const notSumSpec = total => NFA.encodeSpec({
  startState: 0,
  transition: (sum, v) => Math.min(sum + v, total + 1),
  accept: sum => sum !== total,
}, shape);

// First symbol sets the arrow bulb target; remaining symbols accumulate the arm
// sum clamped at target + 1 so the state stays bounded.
const notArrowSpec = NFA.encodeSpec({
  startState: { target: null, sum: 0 },
  transition: ({ target, sum }, v) => {
    if (target === null) return { target: v, sum: 0 };
    return { target, sum: Math.min(sum + v, target + 1) };
  },
  accept: ({ target, sum }) => target !== null && sum !== target,
}, shape);

const truthOf = c => {
  switch (c.type) {
    case TYPES.X: return new X(...c.cells);
    case TYPES.V: return new V(...c.cells);
    case TYPES.CAGE: return new Cage(c.total, ...c.cells);
    case TYPES.WHISPER: return new Whisper(5, ...c.cells);
    case TYPES.ARROW: return new Arrow(...c.cells);
    case TYPES.BLACK_DOT: return new BlackDot(...c.cells);
    case TYPES.QUAD: return new Quad(c.topLeft, ...c.digits);
    case TYPES.MODULAR3: return new Modular(3, ...c.cells);
    case TYPES.BETWEEN: return new Between(...c.cells);
  }
};

const lieOf = c => {
  switch (c.type) {
    case TYPES.X:
      return new Pair(notXKey, 'not X', ...c.cells);
    case TYPES.V:
      return new Pair(notVKey, 'not V', ...c.cells);
    case TYPES.CAGE: {
      if (c.cells.length === 2) {
        const key = Pair.fnToKey((a, b) => a + b !== c.total, shape);
        return new Pair(key, `sum != ${c.total}`, ...c.cells);
      }
      return new NFA(notSumSpec(c.total), `sum != ${c.total}`, c.cells);
    }
    case TYPES.WHISPER: {
      const pairs = [];
      for (let i = 0; i + 1 < c.cells.length; i++) {
        pairs.push(new Pair(notWhisperKey, 'diff < 5', c.cells[i], c.cells[i + 1]));
      }
      return pairs.length === 1 ? pairs[0] : new Or(pairs);
    }
    case TYPES.ARROW:
      return new NFA(notArrowSpec, 'arrow sum mismatch', c.cells);
    case TYPES.BLACK_DOT:
      return new Pair(notBlackDotKey, 'not 1:2', ...c.cells);
    case TYPES.QUAD: {
      const cells = quadCells(c.topLeft);
      // Fails iff at least one listed digit is absent from all four surrounding cells.
      return new Or(c.digits.map(d => {
        const others = ALL_DIGITS.filter(v => v !== d);
        return new And(cells.map(cell => new Given(cell, ...others)));
      }));
    }
    case TYPES.MODULAR3: {
      // Three digits miss one residue class mod 3 iff some pair among them matches mod 3.
      const pairs = [];
      for (let i = 0; i < c.cells.length; i++) {
        for (let j = i + 1; j <= i + 2 && j < c.cells.length; j++) {
          pairs.push(new Pair(sameMod3Key, 'same mod 3', c.cells[i], c.cells[j]));
        }
      }
      return new Or(pairs);
    }
    case TYPES.BETWEEN: {
      const e1 = c.cells[0];
      const e2 = c.cells[c.cells.length - 1];
      const branches = [];
      // Interior cell m fails strict betweenness iff m <= min(e1,e2) or m >= max(e1,e2).
      for (let i = 1; i + 1 < c.cells.length; i++) {
        const m = c.cells[i];
        branches.push(
          new And([new Pair(leKey, '<=', m, e1), new Pair(leKey, '<=', m, e2)]),
          new And([new Pair(geKey, '>=', m, e1), new Pair(geKey, '>=', m, e2)]),
        );
      }
      return branches.length === 1 ? branches[0] : new Or(branches);
    }
  }
};

const boxLiar = new Var('L', 'box liar clue type (1=X 2=V 3=Cage 4=Whisper 5=Arrow 6=Dot 7=Quad 8=Mod3 9=Between)', 9);
const boxVars = ALL_DIGITS.map(b => boxLiar.cell(b));

// Restrict each box Var to the 3 clue types present in that box.
const boxDomains = ALL_DIGITS.map(b => new Given(boxLiar.cell(b), ...boxTypes[b]));

// Each liar is of a different clue type; with 9 boxes and 9 types this also
// gives exactly one liar per clue type.
const distinctLiars = new AllDifferent(...boxVars);

// For each clue: the box's liar equals its type iff the clue is broken.
const clueConstraints = clues.map(c => {
  const others = boxTypes[c.box].filter(t => t !== c.type);
  return new Or([
    new And([new Given(boxLiar.cell(c.box), c.type), lieOf(c)]),
    new And([new Given(boxLiar.cell(c.box), ...others), truthOf(c)]),
  ]);
});

return [
  shape,
  boxLiar,
  ...boxDomains,
  distinctLiars,
  ...clueConstraints,
];
