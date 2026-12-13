// Title: Japanese Sum
// Author: Phistomefel
// Video: https://www.youtube.com/watch?v=J-98ld8iXa0
// Source: https://app.crackingthecryptic.com/sudoku/Hb2bQ4F77T

// Playable 12x12 grid (canvas R5C5..R16C16), values 0-9 where 0 = shaded and
// 1-9 = unshaded digit. Rules encoded:
// - No digit 1-9 repeats in any row or column; shaded cells (0) may repeat
//   and lines need not contain all digits 1-9.
// - Nine orthogonally-connected regions of unshaded cells (size 9 each), each
//   containing 1-9 once; every unshaded cell belongs to a region; regions may
//   not touch orthogonally (may touch diagonally).
// - Outside Japanese Sum clues for all 12 rows and 12 columns in order:
//   exact totals, '?' (1-9), '1?'/'2?'/'3?' (10..19 / 20..29 / 30..39),
//   '??' (> 9), '*' (zero or more runs of any sum). Row 8's lone '*' permits
//   any shading/sums and adds no constraint.

const shape = new Shape('12x12', '0-9', 'Raw');
const graph = cellGraph(shape);

// VR holds 0 for shaded cells and 1-9 for the nine unshaded regions.
const vr = graph.makeOverlay('VR');

// VL (12x9) records, for each playable row r (1..12) and digit d (1..9), the
// VR region label (1..9) of the unique cell in row r holding d, or 0 if d is
// absent from row r. Each column of VL then holds the multiset 0,0,0,1..9 iff
// every region 1..9 contains digit d exactly once.
const vl = cellGraph(12, 9).makeOverlay('VL');

// Column clues read top-to-bottom from canvas R1..R4, C5..C16 (margin givens + text overlays).
const colClues = [
  ['5', '?', '?'],
  ['?', '?', '8', '9'],
  ['?', '10', '1?', '*'],
  ['13', '13', '9'],
  ['10', '?', '??'],
  ['*', '??', '?'],
  ['*', '??'],
  ['*', '?', '?', '?'],
  ['*', '11', '?'],
  ['11', '*'],
  ['11', '2?', '*'],
  ['7', '*'],
];

// Row clues read left-to-right from canvas R5..R16, C1..C4 (margin givens + text overlays).
const rowClues = [
  ['5', '29'],
  ['4', '*', '34', '*'],
  ['*', '7', '*'],
  ['??', '5', '?'],
  ['?', '?', '3?'],
  ['6', '*', '3'],
  ['??', '*', '16'],
  ['*'],
  ['*', '?', '??'],
  ['*', '?', '?'],
  ['?', '?', '*'],
  ['?', '*'],
];

// No digit 1-9 repeats within a row or column; shaded cells (0) may repeat.
const noNonZeroRepeatKey = PairX.fnToKey((a, b) => a === 0 || b === 0 || a !== b, shape);
const lineNoRepeats = [
  ...graph.rows().map(cells => new PairX(noNonZeroRepeatKey, 'no repeat 1-9', ...cells)),
  ...graph.columns().map(cells => new PairX(noNonZeroRepeatKey, 'no repeat 1-9', ...cells)),
];

// Shaded/unshaded tie between board digits and VR region labels: 0 iff shaded.
const shadeTieKey = Pair.fnToKey((digit, region) => (digit === 0) === (region === 0), shape);
const shadeTies = graph.cells().map(cell => new Pair(shadeTieKey, 'shade tie', cell, vr.at(cell)));

// Regions may not touch orthogonally: adjacent VR cells cannot hold two distinct non-zero labels.
const noTouchKey = Pair.fnToKey((a, b) => a === 0 || b === 0 || a === b, shape);
const hTargets = vr.at(graph.cells().filter(c => parseCellId(c).col < 12));
const vTargets = vr.at(graph.cells().filter(c => parseCellId(c).row < 12));
const regionNoTouch = [
  vr.makeReplicate(new Pair(noTouchKey, 'no orthogonal region touch', vr.at('R1C1'), vr.at('R1C2')), hTargets),
  vr.makeReplicate(new Pair(noTouchKey, 'no orthogonal region touch', vr.at('R1C1'), vr.at('R2C1')), vTargets),
];

// Each of the 9 regions is a single orthogonally-connected set of 9 unshaded cells.
const regionConnectivity = Array.from({ length: 9 }, (_, i) => new ConnectedValues('VR', i + 1, 9));

// Canonical reading-order numbering of VR labels 1..9 to remove the 9! label symmetry.
// State is the highest region label seen so far (0..9); a new non-zero label must be maxSeen + 1.
const canonicalOrderSpec = NFA.encodeSpec({
  startState: 0,
  transition: (maxSeen, v) => {
    if (v === 0 || v <= maxSeen) return maxSeen;
    if (v === maxSeen + 1) return v;
    return undefined;
  },
  accept: maxSeen => maxSeen === 9,
}, shape);
const canonicalRegionOrder = new NFA(canonicalOrderSpec, 'canonical region labels', ...vr.cells());

// Tie VL(r, d) to row r's [board, VR] pairs for each digit d in 1..9.
// Input sequence: [VL(r, d), board(r, 1), VR(r, 1), ..., board(r, 12), VR(r, 12)].
// Phases: 'target' reads VL(r, d); 'digit' reads a board cell; 'region_match'
// requires the paired VR cell to equal target; 'region_skip' ignores the paired VR cell.
const buildRowDigitRegionSpec = (digit) => NFA.encodeSpec({
  startState: { phase: 'target', target: null, matched: false },
  transition: (s, v) => {
    if (s.phase === 'target') return { phase: 'digit', target: v, matched: false };
    if (s.phase === 'digit') {
      if (v === digit) {
        if (s.matched || s.target === 0) return undefined;
        return { phase: 'region_match', target: s.target, matched: true };
      }
      return { phase: 'region_skip', target: s.target, matched: s.matched };
    }
    if (s.phase === 'region_match') {
      return v === s.target ? { phase: 'digit', target: s.target, matched: true } : undefined;
    }
    return { phase: 'digit', target: s.target, matched: s.matched };
  },
  accept: s => s.phase === 'digit' && (s.target === 0 ? !s.matched : s.matched),
}, shape);

const rowDigitSpecs = Array.from({ length: 9 }, (_, i) => buildRowDigitRegionSpec(i + 1));
const boardRows = graph.rows();
const vlRows = vl.rows();
const rowDigitBindings = boardRows.flatMap((row, rIdx) => {
  const interleaved = row.flatMap(cell => [cell, vr.at(cell)]);
  return rowDigitSpecs.map((spec, dIdx) =>
    new NFA(spec, `row ${rIdx + 1} digit ${dIdx + 1} region`, vlRows[rIdx][dIdx], ...interleaved));
});

// Each digit 1..9 appears once in each of the 9 regions (and is absent from 3 of the 12 rows).
const regionAllDigits = vl.columns().map(col => new ContainExact('0_0_0_1_2_3_4_5_6_7_8_9', ...col));

// Japanese Sum NFA per clued row/column.
// Modes: 'gap' (between runs, next clue index i), 'star' (inside an arbitrary run
// absorbed by '*' at index i), 'run' (accumulating sum for clue i, clamped at 10 for '??').
const parseClue = (token) => {
  if (token === '*') return { type: 'star' };
  if (token === '?') return { type: 'run', min: 1, max: 9, clamp: false };
  if (token === '??') return { type: 'run', min: 10, max: 10, clamp: true };
  if (/^[1-9]\?$/.test(token)) {
    const tens = Number(token[0]) * 10;
    return { type: 'run', min: tens, max: tens + 9, clamp: false };
  }
  const n = Number(token);
  return { type: 'run', min: n, max: n, clamp: false };
};

const buildJapaneseSumSpec = (clues) => {
  const parsed = clues.map(parseClue);
  const m = parsed.length;
  const allStarsFrom = (idx) => {
    for (let j = idx; j < m; j++) {
      if (parsed[j].type !== 'star') return false;
    }
    return true;
  };
  const startRunFrom = (idx, v) => {
    const out = [];
    let j = idx;
    while (j < m && parsed[j].type === 'star') {
      out.push({ mode: 'star', i: j });
      j++;
    }
    if (j < m) {
      const c = parsed[j];
      if (c.clamp) out.push({ mode: 'run', i: j, sum: Math.min(v, c.max) });
      else if (v <= c.max) out.push({ mode: 'run', i: j, sum: v });
    }
    return out.length === 0 ? undefined : (out.length === 1 ? out[0] : out);
  };
  return NFA.encodeSpec({
    startState: { mode: 'gap', i: 0 },
    transition: (s, v) => {
      if (s.mode === 'gap') return v === 0 ? s : startRunFrom(s.i, v);
      if (s.mode === 'star') return v === 0 ? { mode: 'gap', i: s.i } : s;
      const c = parsed[s.i];
      if (v === 0) {
        return (s.sum >= c.min && s.sum <= c.max) ? { mode: 'gap', i: s.i + 1 } : undefined;
      }
      if (c.clamp) return { mode: 'run', i: s.i, sum: Math.min(s.sum + v, c.max) };
      return s.sum + v <= c.max ? { mode: 'run', i: s.i, sum: s.sum + v } : undefined;
    },
    accept: (s) => {
      if (s.mode === 'gap') return allStarsFrom(s.i);
      if (s.mode === 'star') return allStarsFrom(s.i + 1);
      const c = parsed[s.i];
      return s.sum >= c.min && s.sum <= c.max && allStarsFrom(s.i + 1);
    },
  }, shape);
};

const japaneseSumConstraints = [
  ...graph.rows().flatMap((cells, i) => {
    const clues = rowClues[i];
    if (clues.every(t => t === '*')) return [];
    return [new NFA(buildJapaneseSumSpec(clues), `R${i + 1} (${clues.join(' ')})`, ...cells)];
  }),
  ...graph.columns().flatMap((cells, i) => {
    const clues = colClues[i];
    if (clues.every(t => t === '*')) return [];
    return [new NFA(buildJapaneseSumSpec(clues), `C${i + 1} (${clues.join(' ')})`, ...cells)];
  }),
];

return [
  shape,
  vr.toVar('regions'),
  vl.toVar('row-digit regions'),
  ...lineNoRepeats,
  ...shadeTies,
  ...regionNoTouch,
  ...regionConnectivity,
  canonicalRegionOrder,
  ...rowDigitBindings,
  ...regionAllDigits,
  ...japaneseSumConstraints,
];
