// Title: Exclusive Lines
// Author: Nurator
// Video: https://www.youtube.com/watch?v=nRUk80-7SvA
// Source: https://sudokupad.app/iovwq0jc5n

// Rules:
// - Normal 9x9 sudoku rules apply.
// - White dots separate consecutive digits; black dots separate 1:2 ratio digits.
//   Not all dots are given.
// - Dynamic fog with 3 checkpoints (R7C2, R7C9, R3C6): filling the highest visible
//   checkpoint reveals the next fog stage; whenever a new checkpoint is revealed
//   (after R7C2 reveals R7C9, and after R7C9 reveals R3C6), all entered digits
//   except checkpoints and all line-type assignments are cleared, and one new line
//   type is unlocked. R3C6 reveals the remaining 45 cells with no new checkpoint.
// - Each grey line follows one unlocked constraint type, and each line type may
//   contain no repeated digits anywhere in the puzzle:
//   - Stage 0 (initial): Region Sum Lines only (lines 0-1).
//   - Stage 1 (after R7C2): Region Sum Lines or German Whispers (lines 0-3).
//   - Final grid (after R7C9): Region Sum Lines, German Whispers, or Parity lines (lines 0-5).

const shape = new Shape('9x9');

// Six grey lines from the drawn line paths.
const lines = [
  ['R7C1', 'R6C1', 'R5C1', 'R4C1'],
  ['R4C2', 'R3C2', 'R2C2'],
  ['R7C3', 'R8C3', 'R8C4', 'R7C4', 'R7C5'],
  ['R8C6', 'R7C6', 'R7C7', 'R8C8'],
  ['R3C9', 'R4C9', 'R5C8', 'R5C9', 'R6C9'],
  ['R3C8', 'R3C7', 'R4C7', 'R4C6', 'R4C5'],
];

// Ten white dots and one black dot from the drawn edge overlays.
const whiteDots = [
  ['R4C1', 'R4C2'],
  ['R7C1', 'R7C2'],
  ['R7C3', 'R7C4'],
  ['R7C9', 'R8C9'],
  ['R8C8', 'R8C9'],
  ['R4C9', 'R5C9'],
  ['R3C6', 'R4C6'],
  ['R1C7', 'R2C7'],
  ['R2C4', 'R2C5'],
  ['R1C5', 'R1C6'],
];
const blackDots = [
  ['R2C9', 'R3C9'],
];

// Fog reveal stages from initial foglight and trigger effects (R7C2 -> Stage 1, R7C9 -> Stage 2).
const stage0Cells = ['R7C2', 'R7C1', 'R6C1', 'R5C1', 'R4C1', 'R4C2', 'R3C2', 'R2C2'];
// R8C5 and R8C7 are also lit in Stage 1, but touch no line, dot, or checkpoint, and have
// <= 8 and <= 7 Stage-1 house peers respectively, so they always admit a valid completion.
const stage1Cells = [
  ...stage0Cells,
  'R7C3', 'R7C4', 'R7C5', 'R7C6', 'R7C7', 'R7C9',
  'R8C3', 'R8C4', 'R8C6', 'R8C8', 'R8C9',
];

const boxOf = (cell) => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};

const sameHouse = (cells) => {
  const parsed = cells.map(parseCellId);
  return parsed.every((p) => p.row === parsed[0].row) ||
    parsed.every((p) => p.col === parsed[0].col) ||
    cells.every((c) => boxOf(c) === boxOf(cells[0]));
};

const boxSegments = (cells) => cells.reduce((segs, cell) => {
  const last = segs[segs.length - 1];
  if (last && boxOf(last[0]) === boxOf(cell)) {
    return [...segs.slice(0, -1), [...last, cell]];
  }
  return [...segs, [cell]];
}, []);

// Consecutive-digit predicate for white dots on non-adjacent Var stage layers.
const consecutiveKey = Pair.fnToKey((a, b) => Math.abs(a - b) === 1, shape);

const stage0Lines = lines.slice(0, 2);
const stage0LineAllDiff = stage0Lines.flat();
const stage1Lines = lines.slice(0, 4);

const varS0 = new Var('A', 'Stage 0 cells', stage0Cells.length);
const varS1 = new Var('B', 'Stage 1 cells', stage1Cells.length);
const varT1 = new Var('TA', 'Stage 1 line types', stage1Lines.length);
const varT2 = new Var('TB', 'Final line types', lines.length);

const stageVarMap = (varGroup, cells) =>
  Object.fromEntries(cells.map((c, i) => [c, varGroup.cell(i + 1)]));

const s0 = stageVarMap(varS0, stage0Cells);
const s1 = stageVarMap(varS1, stage1Cells);
const s1Types = varT1.cells();
const finalTypes = varT2.cells();

// Row, column, and 3x3 box AllDifferent constraints restricted to a stage's Var cells,
// dropping subsets already contained in another emitted AllDifferent.
const stageHouseConstraints = (cells, varMap, extraAllDiffs = []) => {
  const groups = [
    ...Object.values(Object.groupBy(cells, (c) => parseCellId(c).row)),
    ...Object.values(Object.groupBy(cells, (c) => parseCellId(c).col)),
    ...Object.values(Object.groupBy(cells, boxOf)),
  ].filter((g) => g.length >= 2);
  const allSets = [
    ...extraAllDiffs.map((g) => new Set(g)),
    ...groups.map((g) => new Set(g)),
  ];
  const kept = groups.reduce((acc, g, idx) => {
    const s = new Set(g);
    const coveredByOther = allSets.some((other, j) =>
      j !== extraAllDiffs.length + idx &&
      other.size >= s.size &&
      (other.size > s.size || j < extraAllDiffs.length + idx) &&
      [...s].every((c) => other.has(c))
    );
    return coveredByOther ? acc : [...acc, g];
  }, []);
  return kept.map((g) => new AllDifferent(...g.map((c) => varMap[c])));
};

// No-repeat within each line constraint type: each line has distinct digits, and any two
// lines sharing the same type Var are jointly AllDifferent (or forbidden if length sum > 9).
const noRepeatByType = (mappedLines, typeVars, skipSingleHouse = false) => [
  ...mappedLines
    .filter((_, i) => !skipSingleHouse || !sameHouse(lines[i]))
    .map((cells) => new AllDifferent(...cells)),
  ...mappedLines.flatMap((cellsA, i) =>
    mappedLines.slice(i + 1).map((cellsB, offset) => {
      const j = i + 1 + offset;
      return cellsA.length + cellsB.length > shape.numValues
        ? new AllDifferent(typeVars[i], typeVars[j])
        : new Or([
            new AllDifferent(typeVars[i], typeVars[j]),
            new AllDifferent(...cellsA, ...cellsB),
          ]);
    })
  ),
];

const stage0Dots = whiteDots.filter(([a, b]) => s0[a] && s0[b]);
const stage1MappedLines = stage1Lines.map((l) => l.map((c) => s1[c]));
const stage1Dots = whiteDots.filter(([a, b]) => s1[a] && s1[b]);

return [
  shape,
  varS0,
  varS1,
  varT1,
  varT2,

  // Stage 0: all visible lines (0-1) are Region Sum Lines with no repeated digits.
  ...stage0Lines.map((l) => new EqualSum(...boxSegments(l).map((seg) => seg.map((c) => s0[c])))),
  new AllDifferent(...stage0LineAllDiff.map((c) => s0[c])),
  ...stage0Dots.map(([a, b]) => new Pair(consecutiveKey, 'white-dot', s0[a], s0[b])),
  ...stageHouseConstraints(stage0Cells, s0, [stage0LineAllDiff]),
  // Checkpoint 1 (R7C2) persists from Stage 0 to Stage 1 and the final grid.
  new SameValues(2, 'R7C2', s0.R7C2),

  // Stage 1: lines 0-3 are each Region Sum (1) or German Whisper (2), no repeats per type.
  ...s1Types.map((t) => new Given(t, 1, 2)),
  ...stage1Lines.map((l, i) => new Or([
    new And([
      new Given(s1Types[i], 1),
      new EqualSum(...boxSegments(l).map((seg) => seg.map((c) => s1[c]))),
    ]),
    new And([
      new Given(s1Types[i], 2),
      new Whisper(5, ...stage1MappedLines[i]),
    ]),
  ])),
  ...noRepeatByType(stage1MappedLines, s1Types, false),
  ...stage1Dots.map(([a, b]) => new Pair(consecutiveKey, 'white-dot', s1[a], s1[b])),
  ...stageHouseConstraints(stage1Cells, s1, stage1Lines),
  // Checkpoints 1 (R7C2) and 2 (R7C9) persist from Stage 1 to the final grid.
  new SameValues(2, 'R7C2', s1.R7C2),
  new SameValues(2, 'R7C9', s1.R7C9),

  // Final grid: all 6 lines are Region Sum (1), German Whisper (2), or Parity (3).
  ...finalTypes.map((t) => new Given(t, 1, 2, 3)),
  ...lines.map((l, i) => new Or([
    new And([new Given(finalTypes[i], 1), new RegionSumLine(...l)]),
    new And([new Given(finalTypes[i], 2), new Whisper(5, ...l)]),
    new And([new Given(finalTypes[i], 3), new Modular(2, ...l)]),
  ])),
  ...noRepeatByType(lines, finalTypes, true),
  ...whiteDots.map(([a, b]) => new WhiteDot(a, b)),
  ...blackDots.map(([a, b]) => new BlackDot(a, b)),
];
