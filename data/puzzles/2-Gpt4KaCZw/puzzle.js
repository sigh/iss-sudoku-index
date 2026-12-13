// Title: Region Sum Cages
// Author: Abed Hawila
// Video: https://www.youtube.com/watch?v=2-Gpt4KaCZw
// Source: https://app.crackingthecryptic.com/sudoku/FB378fm267

// Normal 9x9 sudoku rules apply. Some cells are shaded grey (walls) so that
// every wall is orthogonally connected to the grid edge and all unshaded
// (green) cells form one orthogonally connected cave. Grey cells may not form
// 2x2 blocks. Each top-left corner clue is a cave cell whose value (or strict
// inequality) is the sum of digits seen orthogonally (N, S, E, W) from that
// cell, counting itself once, with walls blocking sight and no repeated digits
// in its field of vision. Each grey wall (maximal connected component of grey
// cells) must visit at least two 3x3 boxes and have the same digit sum in every
// box it visits.

const MAX_WALLS = 14;
const CAVE = 1;
const WALL = 2;
const WALL_CAVE = 15;

// Widened 1-15 alphabet holds 14 wall labels + CAVE (15) while leaving the
// 16th NFA symbol free for SEGMENT_BREAK. Grid digits are restricted back to
// 1-9 below.
//
// Provable wall-count bound (MAX_WALLS = 14): every wall touches the 32-cell
// outer border and distinct walls cannot touch orthogonally. Partitioning the
// 32 border cells into 5 cave clue cells (R3C1, R7C1, R9C1, R7C9, R9C9 -> 0),
// {R2C1, R1C1, R1C2} (<=1: R1C1 cannot be an isolated cave corner),
// {R1C3..R1C7} (<=3), {R1C8, R1C9, R2C9} (<=1: corner R1C9),
// {R3C9..R6C9} (<=2), {R4C1..R6C1} (<=2), {R8C1, R9C2} (<=1: cave corner R9C1
// needs a cave neighbour), {R9C3..R9C7} (<=3), and {R9C8, R8C9} (<=1: cave
// corner R9C9) bounds the number of walls at 1+3+1+2+2+1+3+1 = 14.
const shape = new Shape('9x9', WALL_CAVE);
const board = cellGraph('9x9');
const boxes = board.boxes();
const boardCells = board.cells();

// 14 top-left corner sightline clues from the puzzle's text overlays.
const sightlineClues = [
  { cell: 'R2C3', op: '=', val: 26 },
  { cell: 'R3C1', op: '<', val: 15 },
  { cell: 'R3C8', op: '=', val: 32 },
  { cell: 'R4C3', op: '=', val: 9 },
  { cell: 'R4C7', op: '=', val: 27 },
  { cell: 'R5C2', op: '=', val: 33 },
  { cell: 'R5C4', op: '=', val: 34 },
  { cell: 'R5C6', op: '=', val: 36 },
  { cell: 'R6C3', op: '=', val: 10 },
  { cell: 'R7C1', op: '>', val: 30 },
  { cell: 'R7C7', op: '=', val: 26 },
  { cell: 'R7C9', op: '=', val: 11 },
  { cell: 'R9C1', op: '>', val: 35 },
  { cell: 'R9C9', op: '=', val: 20 },
];

// Restrict main 9x9 Sudoku cells back to digits 1-9.
const digitDomain = board.makeReplicate(
  new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9),
);

// 11x11 binary shading overlay VS (1 = cave, 2 = wall): outer ring is pinned to
// WALL so ConnectedValues('VS', WALL) forces every wall component to reach the
// 9x9 grid edge, and ConnectedValues('VS', CAVE) forces one connected cave.
const shadeGraph = cellGraph('11x11');
const vs = shadeGraph.makeOverlay('VS');
const vsVar = vs.toVar('cave-wall shading');
const vsAt = (cell) => {
  const { row, col } = parseCellId(cell);
  return vsVar.cell(row + 1, col + 1);
};
const shadeRingCells = vs.at(
  shadeGraph.cells().filter((c) => {
    const { row, col } = parseCellId(c);
    return row === 1 || row === 11 || col === 1 || col === 11;
  }),
);

const shadeAllDomains = vs.makeReplicate(
  new Given(vsVar.cell(1, 1), CAVE, WALL),
);
const shadeRingPins = new Replicate(
  [new Given(shadeRingCells[0], WALL)],
  Replicate.encodeTargetCells(shadeRingCells, shadeRingCells[0], vs),
  shadeRingCells[0],
);
const clueCavePins = sightlineClues.map(({ cell }) => new Given(vsAt(cell), CAVE));

// No 2x2 block of grey wall cells: every 2x2 block on the 9x9 board contains
// at least one CAVE cell.
const blockTopLefts = [];
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 8; c++) {
    blockTopLefts.push(vsVar.cell(r + 1, c + 1));
  }
}
const no2x2Wall = new Replicate(
  [
    new ContainAtLeast(
      CAVE,
      vsVar.cell(2, 2),
      vsVar.cell(2, 3),
      vsVar.cell(3, 2),
      vsVar.cell(3, 3),
    ),
  ],
  Replicate.encodeTargetCells(blockTopLefts, blockTopLefts[0], vs),
  blockTopLefts[0],
);

// Sightline NFAs: each clue scans [clueDigit] followed by its non-empty rays
// interleaved as [VS(c), digit(c), ...]. State { mask, phase } carries the
// 9-bit set of seen digits (rejecting repeats directly and determining the sum)
// and ray phase: CLUE -> S (expect shade) -> D (expect digit) / B (blocked
// until SEGMENT_BREAK).
const maskSum = (mask) => {
  let s = 0;
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << (d - 1))) s += d;
  }
  return s;
};

const sightlineSpecCache = new Map();
const getSightlineSpec = (op, val) => {
  const key = `${op}${val}`;
  if (sightlineSpecCache.has(key)) return sightlineSpecCache.get(key);
  const maxSum = op === '=' ? val : op === '<' ? val - 1 : 45;
  const matches = (s) => (op === '=' ? s === val : op === '<' ? s < val : s > val);
  const spec = NFA.encodeSpec(
    {
      startState: { mask: 0, phase: 'CLUE' },
      transition: ({ mask, phase }, value) => {
        if (value === SEGMENT_BREAK) {
          return phase === 'S' || phase === 'B' ? { mask, phase: 'S' } : undefined;
        }
        if (phase === 'CLUE') {
          if (value < 1 || value > 9 || value > maxSum) return undefined;
          return { mask: 1 << (value - 1), phase: 'S' };
        }
        if (phase === 'B') return { mask, phase: 'B' };
        if (phase === 'S') {
          if (value === CAVE) return { mask, phase: 'D' };
          if (value === WALL) return { mask, phase: 'B' };
          return undefined;
        }
        // phase === 'D'
        if (value < 1 || value > 9) return undefined;
        const bit = 1 << (value - 1);
        if (mask & bit) return undefined;
        const nextMask = mask | bit;
        if (maskSum(nextMask) > maxSum) return undefined;
        return { mask: nextMask, phase: 'S' };
      },
      accept: ({ mask, phase }) => (phase === 'S' || phase === 'B') && matches(maskSum(mask)),
    },
    shape,
    { multiSegment: true },
  );
  sightlineSpecCache.set(key, spec);
  return spec;
};

const sightlineRays = (cell) => {
  const { row, col } = parseCellId(cell);
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const rays = [];
  for (const [dr, dc] of dirs) {
    const seg = [];
    for (let r = row + dr, c = col + dc; r >= 1 && r <= 9 && c >= 1 && c <= 9; r += dr, c += dc) {
      const id = makeCellId(r, c);
      seg.push(vsVar.cell(r + 1, c + 1), id);
    }
    if (seg.length > 0) rays.push(seg);
  }
  return rays;
};

const sightlines = sightlineClues.map(({ cell, op, val }) => new NFA(
  getSightlineSpec(op, val),
  `sightline ${op === '=' ? '' : op}${val}`,
  [cell],
  ...sightlineRays(cell),
));

// 12x9 wall-component overlay VW:
// - Rows 1-9 mirror the 9x9 board (1..14 = wall id, 15 = cave).
// - Row 10 is pinned to 15 (cave separator) so dummy cells never touch the grid.
// - Rows 11-12 hold one dummy cell per wall id w in 1..14 with domain {w, 15},
//   plus 4 padding cells pinned to 15. With ConnectedValues('VW', w) for each w,
//   an unused label sits solely on its dummy cell (dummy = w), while a used
//   label has dummy = 15 and forms exactly one connected component on the board.
const wallGraph = cellGraph('12x9');
const vw = wallGraph.makeOverlay('VW');
const vwVar = vw.toVar('wall component labels');
const wallDummyCell = (w) => (
  w <= 9 ? vwVar.cell(11, w) : vwVar.cell(12, w - 9)
);
const wallSeparatorAndPadCells = [
  ...Array.from({ length: 9 }, (_, i) => vwVar.cell(10, i + 1)),
  ...Array.from({ length: 4 }, (_, i) => vwVar.cell(12, 6 + i)),
];
const wallSeparatorPins = new Replicate(
  [new Given(wallSeparatorAndPadCells[0], WALL_CAVE)],
  Replicate.encodeTargetCells(wallSeparatorAndPadCells, wallSeparatorAndPadCells[0], vw),
  wallSeparatorAndPadCells[0],
);
const wallDummyDomains = Array.from(
  { length: MAX_WALLS },
  (_, i) => new Given(wallDummyCell(i + 1), i + 1, WALL_CAVE),
);

// Tie binary shade VS to wall label VW: cave iff VW === 15.
const shadeToWallKey = Pair.fnToKey(
  (vsVal, vwVal) => (vsVal === CAVE) === (vwVal === WALL_CAVE),
  shape,
);
const shadeToWallPairs = boardCells.map(
  (cell) => new Pair(shadeToWallKey, 'shade-wall tie', vsAt(cell), vw.at(cell)),
);

// Orthogonally adjacent wall cells on the 9x9 board must share the same label
// so each label is a maximal connected wall component.
const sameWallAdjKey = Pair.fnToKey(
  (a, b) => a === WALL_CAVE || b === WALL_CAVE || a === b,
  shape,
);
const wallHorizStarts = [];
const wallVertStarts = [];
for (let r = 1; r <= 9; r++) {
  for (let c = 1; c <= 8; c++) wallHorizStarts.push(vwVar.cell(r, c));
}
for (let r = 1; r <= 8; r++) {
  for (let c = 1; c <= 9; c++) wallVertStarts.push(vwVar.cell(r, c));
}
const wallSameLabelHoriz = new Replicate(
  [new Pair(sameWallAdjKey, 'same wall label', vwVar.cell(1, 1), vwVar.cell(1, 2))],
  Replicate.encodeTargetCells(wallHorizStarts, wallHorizStarts[0], vw),
  wallHorizStarts[0],
);
const wallSameLabelVert = new Replicate(
  [new Pair(sameWallAdjKey, 'same wall label', vwVar.cell(1, 1), vwVar.cell(2, 1))],
  Replicate.encodeTargetCells(wallVertStarts, wallVertStarts[0], vw),
  wallVertStarts[0],
);

const wallConnectivity = Array.from(
  { length: MAX_WALLS },
  (_, i) => new ConnectedValues('VW', i + 1),
);

// Canonical reading-order wall numbering breaks label-permutation symmetry and
// enforces "some of the cells must be coloured grey" (at least one wall).
// State { maxUsed } tracks the highest wall id seen so far (0..14).
const canonicalOrderSpec = NFA.encodeSpec(
  {
    startState: { maxUsed: 0 },
    transition: ({ maxUsed }, value) => {
      if (value === WALL_CAVE) return { maxUsed };
      if (value <= maxUsed) return { maxUsed };
      if (value === maxUsed + 1 && value <= MAX_WALLS) return { maxUsed: value };
      return undefined;
    },
    accept: ({ maxUsed }) => maxUsed >= 1,
  },
  shape,
);
const wallCanonicalOrder = new NFA(
  canonicalOrderSpec,
  'canonical wall order',
  vw.at(boardCells),
);

// Per-wall region sum target encoded in base 15 across VH (1..3 -> 0..2) and
// VL (1..15 -> 0..14): S_w = 15*(VH_w - 1) + (VL_w - 1) in 0..44 (a 3x3 box
// with no 2x2 wall block contains at most 8 wall cells, max sum 44).
// Unused walls (dummy = w) are pinned to VH = 1, VL = 1 (S_w = 0).
const targetHiVar = new Var('H', 'wall box sum high', MAX_WALLS);
const targetLoVar = new Var('L', 'wall box sum low', MAX_WALLS);
const targetHiGraph = cellGraph(`1x${MAX_WALLS}`).makeOverlay('VH');
const targetHiDomains = targetHiGraph.makeReplicate(
  new Given(targetHiVar.cell(1), 1, 2, 3),
);
const unusedTargetPins = Array.from({ length: MAX_WALLS }, (_, i) => {
  const w = i + 1;
  const key = Pair.fnToKey((dummyVal, targetDigit) => dummyVal !== w || targetDigit === 1, shape);
  return [
    new Pair(key, 'unused wall target hi', wallDummyCell(w), targetHiVar.cell(w)),
    new Pair(key, 'unused wall target lo', wallDummyCell(w), targetLoVar.cell(w)),
  ];
}).flat();

// Wall visits >= 2 boxes (when used) or 0 boxes (when unused).
// Multi-segment NFA scans [dummy(w)] then each 3x3 box's 9 VW cells.
// State { phase, unused, boxes, inBox } counts distinct boxes containing w,
// clamped at 2.
const makeWallMinBoxesSpec = (w) => NFA.encodeSpec(
  {
    startState: { phase: 'DUMMY', unused: false, boxes: 0, inBox: false },
    transition: ({ phase, unused, boxes, inBox }, value) => {
      if (value === SEGMENT_BREAK) {
        if (phase !== 'SCAN') return undefined;
        return {
          phase: 'SCAN',
          unused,
          boxes: inBox ? Math.min(boxes + 1, 2) : boxes,
          inBox: false,
        };
      }
      if (phase === 'DUMMY') {
        if (value === w) return { phase: 'SCAN', unused: true, boxes: 0, inBox: false };
        if (value === WALL_CAVE) return { phase: 'SCAN', unused: false, boxes: 0, inBox: false };
        return undefined;
      }
      if (value === w) {
        if (unused) return undefined;
        return { phase: 'SCAN', unused: false, boxes, inBox: true };
      }
      return { phase: 'SCAN', unused, boxes, inBox };
    },
    accept: ({ phase, unused, boxes, inBox }) => {
      if (phase !== 'SCAN') return false;
      const total = inBox ? Math.min(boxes + 1, 2) : boxes;
      return unused ? total === 0 : total >= 2;
    },
  },
  shape,
  { multiSegment: true },
);

const wallBoxesVW = [];
for (const box of boxes) wallBoxesVW.push(vw.at(box));
const wallMinBoxes = Array.from({ length: MAX_WALLS }, (_, i) => {
  const w = i + 1;
  return new NFA(
    makeWallMinBoxesSpec(w),
    `wall ${w} min 2 boxes`,
    [wallDummyCell(w)],
    ...wallBoxesVW,
  );
});

// Equal box sum per wall: scans [VH_w, VL_w, VW(c1), D(c1), ..., VW(c9), D(c9)]
// for one box. State { phase, rem, used } decodes S_w into rem (0..44) and
// counts down by D(c) on every cell with VW(c) === w; accepts iff wall w does
// not visit the box (!used) or its box sum equals S_w (rem === 0).
const makeWallBoxSumSpec = (w) => NFA.encodeSpec(
  {
    startState: { phase: 'HI', rem: 0, used: false },
    transition: ({ phase, rem, used }, value) => {
      if (phase === 'HI') {
        if (value > 3) return undefined;
        return { phase: 'LO', rem: (value - 1) * 15, used: false };
      }
      if (phase === 'LO') {
        return { phase: 'V', rem: rem + (value - 1), used: false };
      }
      if (phase === 'V') {
        if (value === w) {
          if (rem === 0) return undefined;
          return { phase: 'SUB', rem, used: true };
        }
        return { phase: 'SKIP', rem, used };
      }
      if (phase === 'SKIP') {
        if (value > 9) return undefined;
        return { phase: 'V', rem, used };
      }
      // phase === 'SUB'
      if (value > 9 || value > rem) return undefined;
      return { phase: 'V', rem: rem - value, used: true };
    },
    accept: ({ phase, rem, used }) => phase === 'V' && (!used || rem === 0),
  },
  shape,
);

const wallBoxPairs = boxes.map((box) => box.flatMap((c) => [vw.at(c), c]));
const wallBoxSums = Array.from({ length: MAX_WALLS }, (_, i) => {
  const w = i + 1;
  const spec = makeWallBoxSumSpec(w);
  return wallBoxPairs.map((pairCells, bIdx) => new NFA(
    spec,
    `wall ${w} box ${bIdx + 1} sum`,
    [targetHiVar.cell(w), targetLoVar.cell(w), ...pairCells],
  ));
}).flat();

return [
  shape,
  digitDomain,
  vsVar,
  shadeAllDomains,
  shadeRingPins,
  ...clueCavePins,
  new ConnectedValues('VS', CAVE),
  new ConnectedValues('VS', WALL),
  no2x2Wall,
  ...sightlines,
  vwVar,
  wallSeparatorPins,
  ...wallDummyDomains,
  ...shadeToWallPairs,
  wallSameLabelHoriz,
  wallSameLabelVert,
  ...wallConnectivity,
  wallCanonicalOrder,
  targetHiVar,
  targetLoVar,
  targetHiDomains,
  ...unusedTargetPins,
  ...wallMinBoxes,
  ...wallBoxSums,
];
