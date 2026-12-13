// Title: Nala's Toy Battle
// Author: Panthera
// Video: https://www.youtube.com/watch?v=UZY2TNxBWxQ
// Source: https://sudokupad.app/9ecadg11io

// Rules:
// - Normal 9x9 sudoku (no given digits; fog of war is UI-only).
// - Japanese sums inside the 7x7 red cage (R3-R9, C3-C9), clued by pink cells
//   in C1-C2 (rows) and R1-R2 (columns). A pink cell with a cage gives a run
//   sum of (corner digit * 10 + cell digit), where a cage without a corner
//   digit has tens = 0. A pink cell without a cage marks a shaded run of
//   unknown sum. Unclued rows/columns (C3, C9) have no shading.
// - V marks two adjacent cells summing to 5 (no negative constraint).
// - Four colored dot types (Blue, Red, Green, Yellow) each represent a distinct
//   ratio from 1:2 through 1:9.
// - Three pink lines are each individually either Renban or German Whisper (5).
// - Circle in R7C6 is odd.

const shape = new Shape('9x9');

// Drawn single-cell V clues.
const vPairs = [
  ['R1C4', 'R2C4'],
  ['R1C5', 'R2C5'],
];

// Drawn pink lines (each individually Renban or German Whisper).
const pinkLines = [
  ['R7C4', 'R7C5', 'R6C4'],
  ['R6C8', 'R7C7', 'R7C8'],
  ['R6C3', 'R6C2', 'R6C1'],
];

// Auxiliary variables: 7x5 shading flags (R3-R9 x C4-C8; C3 and C9 are unclued,
// hence unshaded by rule) and 4 dot ratio types.
const shadeVar = new Var('S', 'japanese sums shading', '7x5');
const ratioVar = new Var('R', 'dot ratio types', 4);

// Drawn colored ratio dots, grouped by color (Blue, Red, Green, Yellow).
const dotGroups = [
  {
    varCell: ratioVar.cell(1), // Blue
    pairs: [
      ['R1C1', 'R1C2'], ['R1C3', 'R1C4'], ['R1C4', 'R1C5'],
      ['R1C3', 'R2C3'], ['R2C3', 'R3C3'], ['R3C2', 'R3C3'],
      ['R3C2', 'R4C2'], ['R5C1', 'R5C2'], ['R3C8', 'R3C9'],
      ['R6C5', 'R6C6'], ['R6C6', 'R6C7'],
    ],
  },
  {
    varCell: ratioVar.cell(2), // Red
    pairs: [
      ['R2C4', 'R2C5'], ['R2C5', 'R3C5'], ['R3C3', 'R3C4'],
      ['R2C7', 'R2C8'],
    ],
  },
  {
    varCell: ratioVar.cell(3), // Green
    pairs: [
      ['R4C2', 'R5C2'], ['R2C6', 'R2C7'],
    ],
  },
  {
    varCell: ratioVar.cell(4), // Yellow
    pairs: [
      ['R1C9', 'R2C9'],
    ],
  },
];

// 3-cell NFA over [ratioVar k, a, b]: accepts iff a = k*b or b = k*a (k in 2..9).
// States track step (0: read k, 1: read a, 2: read b, 3: done).
const ratioSpec = NFA.encodeSpec({
  startState: { step: 0, k: 0, a: 0 },
  transition: ({ step, k, a }, value) => {
    if (step === 0) return value >= 2 ? { step: 1, k: value, a: 0 } : undefined;
    if (step === 1) {
      return (value * k <= 9 || value % k === 0)
        ? { step: 2, k, a: value }
        : undefined;
    }
    if (step === 2) {
      return (value === a * k || a === value * k)
        ? { step: 3, k: 0, a: 0 }
        : undefined;
    }
    return undefined;
  },
  accept: ({ step }) => step === 3,
}, shape);

// Shading overlay values: 1 = unshaded, 2 = shaded.
const shadeRows = [3, 4, 5, 6, 7, 8, 9];
const shadeCols = [4, 5, 6, 7, 8];
const shadeAt = (r, c) => shadeVar.cell(r - 2, c - 3);
const allShadeVars = shadeVar.cells();

const interleave = (cells) => cells.flatMap(([r, c]) => [shadeAt(r, c), makeCellId(r, c)]);

// 1-run Japanese sums NFA over [clueCell, S1, D1, ..., Sm, Dm].
// Reads clue digit first to initialize countdown rem = 10*tens + clue, then
// scans (shade, digit) pairs requiring one non-empty shaded run summing to rem.
const makeOneRunSpec = (tens) => NFA.encodeSpec({
  startState: { phase: 'clue', rem: 0 },
  transition: ({ phase, rem }, value) => {
    if (phase === 'clue') return { phase: 'pre_s', rem: 10 * tens + value };
    if (phase === 'pre_s') {
      if (value === 1) return { phase: 'pre_d', rem };
      if (value === 2) return { phase: 'in_d', rem };
      return undefined;
    }
    if (phase === 'pre_d') return { phase: 'pre_s', rem };
    if (phase === 'in_d') {
      const nr = rem - value;
      return nr >= 0 ? { phase: 'in_s', rem: nr } : undefined;
    }
    if (phase === 'in_s') {
      if (value === 2) return rem > 0 ? { phase: 'in_d', rem } : undefined;
      if (value === 1) return rem === 0 ? { phase: 'post_d', rem: 0 } : undefined;
      return undefined;
    }
    if (phase === 'post_d') return { phase: 'post_s', rem: 0 };
    if (phase === 'post_s') return value === 1 ? { phase: 'post_d', rem: 0 } : undefined;
    return undefined;
  },
  accept: ({ phase, rem }) => (phase === 'in_s' || phase === 'post_s') && rem === 0,
}, shape);

// 2-run Japanese sums NFA (multi-segment) over [clue1], [S1, D1, ..., Sm, Dm], [clue2].
// Counts down run 1 from 10*tens1 + clue1 to 0, requires >=1 unshaded cell gap,
// accumulates run 2 sum within [10*tens2+1, 10*tens2+9], and matches clue2 after break.
const makeTwoRunSpec = (tens1, tens2) => {
  const minSum2 = 10 * tens2 + 1;
  const maxSum2 = 10 * tens2 + 9;
  return NFA.encodeSpec({
    startState: { phase: 'clue1', v: 0 },
    transition: ({ phase, v }, value) => {
      if (value === SEGMENT_BREAK) {
        if (phase === 'wait_seg2') return { phase: 'pre1_s', v };
        if ((phase === 'run2_s' || phase === 'post2_s') && v >= minSum2) {
          return { phase: 'clue2', v };
        }
        return undefined;
      }
      if (phase === 'clue1') return { phase: 'wait_seg2', v: 10 * tens1 + value };
      if (phase === 'pre1_s') {
        if (value === 1) return { phase: 'pre1_d', v };
        if (value === 2) return { phase: 'run1_d', v };
        return undefined;
      }
      if (phase === 'pre1_d') return { phase: 'pre1_s', v };
      if (phase === 'run1_d') {
        const nr = v - value;
        return nr >= 0 ? { phase: 'run1_s', v: nr } : undefined;
      }
      if (phase === 'run1_s') {
        if (value === 2) return v > 0 ? { phase: 'run1_d', v } : undefined;
        if (value === 1) return v === 0 ? { phase: 'gap_d', v: 0 } : undefined;
        return undefined;
      }
      if (phase === 'gap_d') return { phase: 'gap_s', v: 0 };
      if (phase === 'gap_s') {
        if (value === 1) return { phase: 'gap_d', v: 0 };
        if (value === 2) return { phase: 'run2_d', v: 0 };
        return undefined;
      }
      if (phase === 'run2_d') {
        const ns = v + value;
        return ns <= maxSum2 ? { phase: 'run2_s', v: ns } : undefined;
      }
      if (phase === 'run2_s') {
        if (value === 2) return v < maxSum2 ? { phase: 'run2_d', v } : undefined;
        if (value === 1) return v >= minSum2 ? { phase: 'post2_d', v } : undefined;
        return undefined;
      }
      if (phase === 'post2_d') return { phase: 'post2_s', v };
      if (phase === 'post2_s') return value === 1 ? { phase: 'post2_d', v } : undefined;
      if (phase === 'clue2') {
        return v === 10 * tens2 + value ? { phase: 'done', v: 0 } : undefined;
      }
      return undefined;
    },
    accept: ({ phase }) => phase === 'done',
  }, shape, { multiSegment: true });
};

const oneRun0 = makeOneRunSpec(0);
const oneRun1 = makeOneRunSpec(1);
const oneRun2 = makeOneRunSpec(2);
const oneRun3 = makeOneRunSpec(3);
const twoRun11 = makeTwoRunSpec(1, 1);

// Drawn Japanese sums column clues (R1C4..R1C8; C3 and C9 are unclued).
const colOneRuns = [
  { col: 4, clue: 'R1C4', spec: oneRun1, name: 'jss_c4' },
  { col: 5, clue: 'R1C5', spec: oneRun3, name: 'jss_c5' },
  { col: 6, clue: 'R1C6', spec: oneRun1, name: 'jss_c6' },
  { col: 7, clue: 'R1C7', spec: oneRun2, name: 'jss_c7' },
  { col: 8, clue: 'R1C8', spec: oneRun1, name: 'jss_c8' },
];

// Drawn Japanese sums row clues (C1-C2 for R3..R9).
const rowTwoRuns = [
  { row: 3, clue1: 'R3C1', clue2: 'R3C2', spec: twoRun11, name: 'jss_r3' },
  { row: 4, clue1: 'R4C1', clue2: 'R4C2', spec: twoRun11, name: 'jss_r4' },
];
const rowOneRuns = [
  { row: 6, clue: 'R6C1', spec: oneRun0, name: 'jss_r6' },
  { row: 7, clue: 'R7C1', spec: oneRun0, name: 'jss_r7' },
  { row: 8, clue: 'R8C1', spec: oneRun1, name: 'jss_r8' },
];

return [
  shape,

  // Auxiliary variables: 7x5 shading flags (R3-R9 x C4-C8) and 4 dot ratio types.
  shadeVar,
  ...allShadeVars.map(v => new Given(v, 1, 2)),
  ratioVar,
  ...ratioVar.cells().map(v => new Given(v, 2, 3, 4, 5, 6, 7, 8, 9)),
  new AllDifferent(...ratioVar.cells()),

  // Odd circle (R7C6).
  new Given('R7C6', 1, 3, 5, 7, 9),

  // V clues (sum to 5, no negative constraint).
  ...vPairs.map(([a, b]) => new V(a, b)),

  // Colored ratio dots.
  ...dotGroups.flatMap(({ varCell, pairs }) =>
    pairs.map(([a, b]) => new NFA(ratioSpec, 'ratio_dot', [varCell, a, b]))
  ),

  // Pink lines: each is individually Renban or German Whisper (5).
  ...pinkLines.map(cells => new Or([new Renban(...cells), new Whisper(5, ...cells)])),

  // Japanese sums: known-sum columns (C4..C8).
  ...colOneRuns.map(({ col, clue, spec, name }) =>
    new NFA(spec, name, [clue, ...interleave(shadeRows.map(r => [r, col]))])
  ),

  // Japanese sums: known-sum rows (R3, R4: 2 runs; R6, R7, R8: 1 run).
  ...rowTwoRuns.map(({ row, clue1, clue2, spec, name }) =>
    new NFA(spec, name, [clue1], interleave(shadeCols.map(c => [row, c])), [clue2])
  ),
  ...rowOneRuns.map(({ row, clue, spec, name }) =>
    new NFA(spec, name, [clue, ...interleave(shadeCols.map(c => [row, c]))])
  ),

  // Japanese sums: unknown-sum rows (R5: 2 runs; R9: 1 run).
  new Regex('1*2+1+2+1*', ...shadeCols.map(c => shadeAt(5, c))),
  new Regex('1*2+1*', ...shadeCols.map(c => shadeAt(9, c))),
];
