// Title: Sashigane Whispers
// Author: yttrio
// Video: https://www.youtube.com/watch?v=Z2BOSmPf8Ws
// Source: https://sudokupad.app/tl5phvto7f

// Rules encoded (complete, no omissions):
// - Normal 9x9 Sudoku rules apply (rows, columns, 3x3 boxes hold 1-9).
// - Sashigane: partition the grid into orthogonally connected 1-cell-wide
//   L-shaped regions (each has one bend and two perpendicular legs of length
//   at least 2 cells including the bend).
// - Digits cannot repeat within any Sashigane region.
// - Arrows lie at one end of an L, point toward the bend, and their digit
//   equals the number of cells along that leg (including arrow and bend).
// - Circles lie at the bend of an L, and their digit equals the total number
//   of cells in the region (including the circled cell).
// - Every Sashigane region containing a circle or arrow clue acts as a German
//   Whispers line (adjacent digits within the region differ by at least 5);
//   unclued regions have no Whispers restriction.

const shape = new Shape('9x9');
const graph = cellGraph(shape);
const vp = graph.makeOverlay('VP');
const vw = graph.makeOverlay('VW');

// Drawn single given digit from the grid.
const GIVENS = [
  ['R8C8', 6],
];

// Drawn white black-bordered underlay circles (Sashigane bend size clues).
const CIRCLES = ['R1C1', 'R2C2', 'R5C5'];

// Drawn in-cell black directional arrows (Sashigane leg-end length clues).
const ARROWS = [
  { cell: 'R4C9', dir: 'U' },
  { cell: 'R5C7', dir: 'R' },
  { cell: 'R6C6', dir: 'U' },
  { cell: 'R8C4', dir: 'L' },
  { cell: 'R9C7', dir: 'R' },
];

// VP overlay codes (1..8): 4 bend orientations (naming the two open leg
// directions) and 4 leg-cell pointers directed toward the region's bend.
const B_UL = 1;
const B_UR = 2;
const B_DL = 3;
const B_DR = 4;
const P_U = 5;
const P_D = 6;
const P_L = 7;
const P_R = 8;
const ALL_VP = [B_UL, B_UR, B_DL, B_DR, P_U, P_D, P_L, P_R];
const BENDS = [B_UL, B_UR, B_DL, B_DR];

// VW overlay codes (1..2): whether a cell's Sashigane region holds a clue.
const OFF = 1;
const ON = 2;

const DIR_INFO = {
  U: { dr: -1, dc: 0, ptr: P_U, bends: [B_DL, B_DR] },
  D: { dr: 1, dc: 0, ptr: P_D, bends: [B_UL, B_UR] },
  L: { dr: 0, dc: -1, ptr: P_L, bends: [B_UR, B_DR] },
  R: { dr: 0, dc: 1, ptr: P_R, bends: [B_UL, B_DL] },
};

const circleSet = new Set(CIRCLES);
const arrowByCell = new Map(ARROWS.map(a => [a.cell, a]));

// Cells immediately behind an arrow cannot continue its leg, because an arrow
// must sit at the end of its L-leg.
const blockedPtrByCell = new Map();
for (const { cell, dir } of ARROWS) {
  const { dr, dc, ptr } = DIR_INFO[dir];
  const behind = graph.step(cell, -dr, -dc);
  if (behind) {
    const set = blockedPtrByCell.get(behind) || new Set();
    set.add(ptr);
    blockedPtrByCell.set(behind, set);
  }
}

// Per-cell VP domains: grid borders forbid bends/pointers opening off-grid,
// circles are bends, arrows point in their drawn direction, and the cell
// behind an arrow cannot point into it.
const vpDomains = graph.cells().map((cell) => {
  const { row, col } = parseCellId(cell);
  const arrow = arrowByCell.get(cell);
  if (arrow) return new Given(vp.at(cell), DIR_INFO[arrow.dir].ptr);

  const blocked = blockedPtrByCell.get(cell);
  const allowed = (circleSet.has(cell) ? BENDS : ALL_VP).filter((code) => {
    if (row === 1 && (code === B_UL || code === B_UR || code === P_U)) return false;
    if (row === 9 && (code === B_DL || code === B_DR || code === P_D)) return false;
    if (col === 1 && (code === B_UL || code === B_DL || code === P_L)) return false;
    if (col === 9 && (code === B_UR || code === B_DR || code === P_R)) return false;
    if (blocked && blocked.has(code)) return false;
    return true;
  });
  return new Given(vp.at(cell), ...allowed);
});

// Per-cell VW domains: every cell takes OFF or ON, and clued cells
// (circles and arrows) force VW = ON.
const cluedCells = graph.cells().filter(c => circleSet.has(c) || arrowByCell.has(c));
const vwDomains = [
  vw.makeReplicate(new Given(vw.at('R1C1'), OFF, ON)),
  ...cluedCells.map(cell => new Given(vw.at(cell), ON)),
];

// Structural Sashigane edge Pairs on VP: every bend opens into a matching
// leg pointer on both legs, and every leg pointer continues straight until
// hitting a matching bend. Since pointers move strictly in one direction,
// every pointer chain terminates at a unique bend and every region is an L.
const hEdgeKey = Pair.fnToKey((a, b) => {
  if (a === B_UR || a === B_DR) return b === P_L;
  if (b === P_L) return a === P_L;
  if (b === B_UL || b === B_DL) return a === P_R;
  if (a === P_R) return b === P_R;
  return true;
}, shape);

const vEdgeKey = Pair.fnToKey((a, b) => {
  if (a === B_DL || a === B_DR) return b === P_U;
  if (b === P_U) return a === P_U;
  if (b === B_UL || b === B_UR) return a === P_D;
  if (a === P_D) return b === P_D;
  return true;
}, shape);

const hOriginCells = vp.at(graph.cells().filter(c => parseCellId(c).col < 9));
const vOriginCells = vp.at(graph.cells().filter(c => parseCellId(c).row < 9));

const structureEdges = [
  vp.makeReplicate(
    new Pair(hEdgeKey, 'sashigane-h', vp.at('R1C1'), vp.at('R1C2')),
    hOriginCells,
  ),
  vp.makeReplicate(
    new Pair(vEdgeKey, 'sashigane-v', vp.at('R1C1'), vp.at('R2C1')),
    vOriginCells,
  ),
];

// Edge propagation of VW and conditional German Whispers along linked edges.
// Reads [VP(u), VP(v), VW(u), VW(v), u, v]. States:
// - 'start' -> 'linked_vp2' (u points to v) or 'check_vp2' (test if v points to u)
// - 'vw1' -> 'req_off' / 'req_on' (linked cells share VW)
// - 'd1' -> 'd2_<d>' -> 'done' (when VW=ON, |u - v| >= 5)
// - 'skip': sink accept for unlinked edges or linked VW=OFF edges.
const makeEdgeWhisperSpec = (ptrFromFirst, ptrFromSecond) => NFA.encodeSpec({
  startState: 'start',
  transition: (state, value) => {
    if (state === 'skip') return 'skip';
    if (state === 'start') {
      return value === ptrFromFirst ? 'linked_vp2' : 'check_vp2';
    }
    if (state === 'linked_vp2') return 'vw1';
    if (state === 'check_vp2') {
      return value === ptrFromSecond ? 'vw1' : 'skip';
    }
    if (state === 'vw1') {
      if (value === OFF) return 'req_off';
      if (value === ON) return 'req_on';
      return undefined;
    }
    if (state === 'req_off') return value === OFF ? 'skip' : undefined;
    if (state === 'req_on') return value === ON ? 'd1' : undefined;
    if (state === 'd1') return `d2_${value}`;
    if (state.startsWith('d2_')) {
      const prev = Number(state.slice(3));
      return Math.abs(prev - value) >= 5 ? 'done' : undefined;
    }
    return undefined;
  },
  accept: state => state === 'skip' || state === 'done',
}, shape);

const hWhisperSpec = makeEdgeWhisperSpec(P_R, P_L);
const vWhisperSpec = makeEdgeWhisperSpec(P_D, P_U);

const edgeWhispers = [
  ...graph.cells().flatMap((u) => {
    const v = graph.step(u, 0, 1);
    return v
      ? [new NFA(hWhisperSpec, 'whisper-h', vp.at(u), vp.at(v), vw.at(u), vw.at(v), u, v)]
      : [];
  }),
  ...graph.cells().flatMap((u) => {
    const v = graph.step(u, 1, 0);
    return v
      ? [new NFA(vWhisperSpec, 'whisper-v', vp.at(u), vp.at(v), vw.at(u), vw.at(v), u, v)]
      : [];
  }),
];

// Pin VW deterministically at every non-circle bend so unclued regions cannot
// freely choose VW = ON even if their digits happen to satisfy Whispers.
// Map each grid cell to any arrow whose ahead-ray passes through it.
const reachingArrowsByCell = new Map();
for (const arrow of ARROWS) {
  const { dr, dc } = DIR_INFO[arrow.dir];
  const ray = graph.ray(arrow.cell, dr, dc).slice(1);
  ray.forEach((cell, idx) => {
    const list = reachingArrowsByCell.get(cell) || [];
    list.push({ arrow, between: ray.slice(0, idx) });
    reachingArrowsByCell.set(cell, list);
  });
}

// For a bend cell unreachable by any clue: being a bend forces VW = OFF.
const uncluedBendKey = Pair.fnToKey((vpVal, vwVal) => (
  BENDS.includes(vpVal) ? vwVal === OFF : true
), shape);

// For a cell b strictly ahead of one arrow a: reads [VP(b), VW(b), ...VP(between)].
// If VP(b) is not a bend, accept ('accept'). If VP(b) is a bend not opening
// toward a, require VW(b) = OFF ('must_off'). If VP(b) opens toward a ('cand'),
// VW(b) = ON iff every cell strictly between a and b carries a's pointer
// ('all_ptr'), and VW(b) = OFF iff at least one cell breaks the pointer run
// ('need_break' -> 'accept').
const makeBendCluedSpec = (ptr, bends) => NFA.encodeSpec({
  startState: 'start',
  transition: (state, value) => {
    if (state === 'accept') return 'accept';
    if (state === 'start') {
      if (!BENDS.includes(value)) return 'accept';
      return bends.includes(value) ? 'cand' : 'must_off';
    }
    if (state === 'must_off') return value === OFF ? 'accept' : undefined;
    if (state === 'cand') {
      if (value === ON) return 'all_ptr';
      if (value === OFF) return 'need_break';
      return undefined;
    }
    if (state === 'all_ptr') return value === ptr ? 'all_ptr' : undefined;
    if (state === 'need_break') return value === ptr ? 'need_break' : 'accept';
    return undefined;
  },
  accept: state => state === 'accept' || state === 'all_ptr',
}, shape);

const bendCluedSpecByDir = Object.fromEntries(
  Object.entries(DIR_INFO).map(([d, info]) => [d, makeBendCluedSpec(info.ptr, info.bends)]),
);

const bendCluePins = graph.cells().flatMap((cell) => {
  if (circleSet.has(cell) || arrowByCell.has(cell)) return [];
  const reaching = reachingArrowsByCell.get(cell) || [];
  if (reaching.length === 0) {
    return [new Pair(uncluedBendKey, 'unclued-bend', vp.at(cell), vw.at(cell))];
  }
  if (reaching.length > 1) {
    throw new Error(`Multiple arrows can reach bend ${cell}`);
  }
  const { arrow, between } = reaching[0];
  return [
    new NFA(
      bendCluedSpecByDir[arrow.dir],
      `bend-clue-${cell}`,
      vp.at(cell),
      vw.at(cell),
      ...vp.at(between),
    ),
  ];
});

// Arrow leg-length clues: reads [arrowDigit, ...VP(ahead)].
// State 'rem_k' means k cells remain along the leg: k - 1 pointer cells
// followed by 1 matching bend cell ('done' accepts any trailing cells).
const makeArrowLenSpec = (ptr, bends) => NFA.encodeSpec({
  startState: 'start',
  transition: (state, value) => {
    if (state === 'done') return 'done';
    if (state === 'start') {
      return value >= 2 ? `rem_${value - 1}` : undefined;
    }
    if (state.startsWith('rem_')) {
      const rem = Number(state.slice(4));
      if (rem === 1) return bends.includes(value) ? 'done' : undefined;
      return value === ptr ? `rem_${rem - 1}` : undefined;
    }
    return undefined;
  },
  accept: state => state === 'done',
}, shape);

const arrowLenSpecByDir = Object.fromEntries(
  Object.entries(DIR_INFO).map(([d, info]) => [d, makeArrowLenSpec(info.ptr, info.bends)]),
);

const arrowLengthClues = ARROWS.map(({ cell, dir }) => {
  const { dr, dc } = DIR_INFO[dir];
  const ahead = graph.ray(cell, dr, dc).slice(1);
  return new NFA(arrowLenSpecByDir[dir], `arrow-${cell}`, cell, ...vp.at(ahead));
});

// Circle total-size clues: multi-segment NFA over [circleDigit, VP(circle)],
// VP(rayU), VP(rayD), VP(rayL), VP(rayR).
// State { p, v, h, r }: phase p tracks which ray is active/skipped, v/h record
// the bend's vertical and horizontal leg directions, and r counts down the
// remaining non-bend cells (starting at circleDigit - 1, >= 2).
const circleSizeSpec = NFA.encodeSpec({
  startState: { p: 'digit', v: '', h: '', r: 0 },
  transition: (s, value) => {
    if (value === SEGMENT_BREAK) {
      if (s.p === 'preU') {
        return { p: s.v === 'U' ? 'scanU' : 'skipU', v: '', h: s.h, r: s.r };
      }
      if (s.p === 'scanU' || s.p === 'doneU') return { p: 'skipD', v: '', h: s.h, r: s.r };
      if (s.p === 'skipU') return { p: 'scanD', v: '', h: s.h, r: s.r };
      if (s.p === 'scanD' || s.p === 'doneD' || s.p === 'skipD') {
        return { p: s.h === 'L' ? 'scanL' : 'skipL', v: '', h: '', r: s.r };
      }
      if (s.p === 'scanL' || s.p === 'doneL') return { p: 'skipR', v: '', h: '', r: s.r };
      if (s.p === 'skipL') return { p: 'scanR', v: '', h: '', r: s.r };
      return undefined;
    }
    if (s.p === 'digit') {
      return value >= 3 ? { p: 'bend', v: '', h: '', r: value - 1 } : undefined;
    }
    if (s.p === 'bend') {
      if (value === B_UL) return { p: 'preU', v: 'U', h: 'L', r: s.r };
      if (value === B_UR) return { p: 'preU', v: 'U', h: 'R', r: s.r };
      if (value === B_DL) return { p: 'preU', v: 'D', h: 'L', r: s.r };
      if (value === B_DR) return { p: 'preU', v: 'D', h: 'R', r: s.r };
      return undefined;
    }
    if (s.p === 'scanU') {
      if (value === P_D) return s.r > 0 ? { p: 'scanU', v: '', h: s.h, r: s.r - 1 } : undefined;
      return { p: 'doneU', v: '', h: s.h, r: s.r };
    }
    if (s.p === 'scanD') {
      if (value === P_U) return s.r > 0 ? { p: 'scanD', v: '', h: s.h, r: s.r - 1 } : undefined;
      return { p: 'doneD', v: '', h: s.h, r: s.r };
    }
    if (s.p === 'scanL') {
      if (value === P_R) return s.r > 0 ? { p: 'scanL', v: '', h: '', r: s.r - 1 } : undefined;
      return { p: 'doneL', v: '', h: '', r: s.r };
    }
    if (s.p === 'scanR') {
      if (value === P_L) return s.r > 0 ? { p: 'scanR', v: '', h: '', r: s.r - 1 } : undefined;
      return { p: 'doneR', v: '', h: '', r: s.r };
    }
    if (
      s.p === 'skipU' || s.p === 'doneU'
      || s.p === 'skipD' || s.p === 'doneD'
      || s.p === 'skipL' || s.p === 'doneL'
      || s.p === 'skipR' || s.p === 'doneR'
    ) {
      return s;
    }
    return undefined;
  },
  accept: s => (s.p === 'scanR' || s.p === 'doneR' || s.p === 'skipR') && s.r === 0,
}, shape, { multiSegment: true });

const circleSizeClues = CIRCLES.map((cell) => {
  const rayU = vp.at(graph.ray(cell, -1, 0).slice(1));
  const rayD = vp.at(graph.ray(cell, 1, 0).slice(1));
  const rayL = vp.at(graph.ray(cell, 0, -1).slice(1));
  const rayR = vp.at(graph.ray(cell, 0, 1).slice(1));
  return new NFA(circleSizeSpec, `circle-${cell}`, [cell, vp.at(cell)], rayU, rayD, rayL, rayR);
});

// Cross-leg digit distinctness: Sudoku rows and columns already forbid repeats
// within each leg (including the bend), so no-repeat-in-region reduces to: for
// every bend b and every digit k in 1..9, k cannot appear in both the vertical
// leg of b and the horizontal leg of b.
// Multi-segment NFA over [VP(b)], rayU, rayD, rayL, rayR where each ray
// interleaves [VP(c), c]. 25 states per digit:
// - non-bend VP(b) or vertical leg ending without k jumps immediately to 'accept';
// - seeing k in the active vertical leg jumps to 'seenU_*'/'skipD_*' to skip
//   remaining vertical cells, then rejects if k appears in the active horizontal leg.
const makeCrossLegSpec = (digit) => NFA.encodeSpec({
  startState: 'start',
  transition: (state, value) => {
    if (state === 'accept') return 'accept';
    if (value === SEGMENT_BREAK) {
      if (state === 'preU_UL') return 'u_vp_L';
      if (state === 'preU_UR') return 'u_vp_R';
      if (state === 'preU_DL') return 'skipU_L';
      if (state === 'preU_DR') return 'skipU_R';
      if (state === 'skipU_L') return 'd_vp_L';
      if (state === 'skipU_R') return 'd_vp_R';
      if (state === 'u_vp_L' || state === 'u_vp_R') return 'accept';
      if (state === 'seenU_L') return 'skipD_L';
      if (state === 'seenU_R') return 'skipD_R';
      if (state === 'skipD_L') return 'l_vp';
      if (state === 'skipD_R') return 'skipL';
      if (state === 'd_vp_L' || state === 'd_vp_R') return 'accept';
      if (state === 'skipL') return 'r_vp';
      if (state === 'l_vp') return 'accept';
      return undefined;
    }
    if (state === 'start') {
      if (value === B_UL) return 'preU_UL';
      if (value === B_UR) return 'preU_UR';
      if (value === B_DL) return 'preU_DL';
      if (value === B_DR) return 'preU_DR';
      return 'accept';
    }
    if (
      state === 'skipU_L' || state === 'skipU_R'
      || state === 'seenU_L' || state === 'seenU_R'
      || state === 'skipD_L' || state === 'skipD_R'
      || state === 'skipL'
    ) {
      return state;
    }
    if (state === 'u_vp_L') return value === P_D ? 'u_d_L' : 'accept';
    if (state === 'u_vp_R') return value === P_D ? 'u_d_R' : 'accept';
    if (state === 'u_d_L') return value === digit ? 'seenU_L' : 'u_vp_L';
    if (state === 'u_d_R') return value === digit ? 'seenU_R' : 'u_vp_R';
    if (state === 'd_vp_L') return value === P_U ? 'd_d_L' : 'accept';
    if (state === 'd_vp_R') return value === P_U ? 'd_d_R' : 'accept';
    if (state === 'd_d_L') return value === digit ? 'skipD_L' : 'd_vp_L';
    if (state === 'd_d_R') return value === digit ? 'skipD_R' : 'd_vp_R';
    if (state === 'l_vp') return value === P_R ? 'l_d' : 'accept';
    if (state === 'l_d') return value === digit ? undefined : 'l_vp';
    if (state === 'r_vp') return value === P_L ? 'r_d' : 'accept';
    if (state === 'r_d') return value === digit ? undefined : 'r_vp';
    return undefined;
  },
  accept: state => state === 'accept' || state === 'r_vp',
}, shape, { multiSegment: true });

const crossLegSpecs = Array.from({ length: 9 }, (_, i) => makeCrossLegSpec(i + 1));

const interleaveVpDigit = (cells) => cells.flatMap(c => [vp.at(c), c]);

// Every non-arrow cell can be a bend; instantiate all 9 digit checks per bend.
const crossLegDistinct = graph.cells()
  .filter(cell => !arrowByCell.has(cell))
  .flatMap((cell) => {
    const rayU = interleaveVpDigit(graph.ray(cell, -1, 0).slice(1));
    const rayD = interleaveVpDigit(graph.ray(cell, 1, 0).slice(1));
    const rayL = interleaveVpDigit(graph.ray(cell, 0, -1).slice(1));
    const rayR = interleaveVpDigit(graph.ray(cell, 0, 1).slice(1));
    return crossLegSpecs.map((spec, idx) => (
      new NFA(spec, `distinct-${idx + 1}`, [vp.at(cell)], rayU, rayD, rayL, rayR)
    ));
  });

return [
  shape,
  vp.toVar('sashigane'),
  vw.toVar('whispers'),
  ...GIVENS.map(([cell, value]) => new Given(cell, value)),
  ...vpDomains,
  ...vwDomains,
  ...structureEdges,
  ...edgeWhispers,
  ...bendCluePins,
  ...arrowLengthClues,
  ...circleSizeClues,
  ...crossLegDistinct,
];
