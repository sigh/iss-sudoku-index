// Title: Modular Masyu
// Author: yttrio
// Video: https://www.youtube.com/watch?v=VCPmKKtMbTc
// Source: https://sudokupad.app/6me9411h8m

// Rules encoded:
// - Normal 9x9 Sudoku (digits 1-9 in each row, column, and 3x3 box).
// - Masyu: a single non-intersecting orthogonal loop through cell centers
//   passing through every circle clue; turns on black circles and goes straight
//   through both adjacent loop cells; goes straight through white circles and
//   turns in at least one of the two adjacent loop cells.
// - Modular loop: every three consecutive digits along the loop contain one
//   digit each from {1,4,7}, {2,5,8}, and {3,6,9}.
// - Circle counts: the digit in each circle equals the total number of loop
//   cells in all straight loop segments coming off that cell (including the
//   turn cells ending each segment, and counting the circle cell once).
//
// Encoding overview:
// - Shape is widened to 13 values (grid cells restricted back to 1-9) so one
//   overlay VS stores all 13 directed cell-loop shapes (OFF + 12 ordered
//   (prev, next) direction pairs) and two overlays VP (mod 9) and VQ (mod 10)
//   carry coprime loop-position counters (lcm = 90 > 80 max cycle length) to
//   eliminate disjoint subtours.
// - R1C6 is a white circle on the top edge, so the rules force the loop to pass
//   horizontally through it. Pinning VS(R1C6) = LR and VP(R1C6) = VQ(R1C6) = 1
//   breaks the 2-fold orientation symmetry and sets the unique seam where the
//   counters reset (edge R1C5 -> R1C6).

const shape = new Shape('9x9', 13);
const graph = cellGraph(shape);
const geometry = graph.gridGeometry();
const gridCells = graph.cells();

// Drawn circle clues from the puzzle grid.
const WHITE_CIRCLES = ['R1C6', 'R2C2', 'R2C9', 'R3C2', 'R8C3'];
const BLACK_CIRCLES = ['R2C5', 'R3C1', 'R6C6', 'R6C9'];
const ALL_CIRCLES = [...WHITE_CIRCLES, ...BLACK_CIRCLES];
const WHITE_SET = new Set(WHITE_CIRCLES);
const BLACK_SET = new Set(BLACK_CIRCLES);

// Directed shape codes stored in VS (1 = off-loop, 2..13 = (prevDir, nextDir)).
const OFF = 1;
const LR = 2, RL = 3, UD = 4, DU = 5;
const UL = 6, LU = 7, UR = 8, RU = 9, DL = 10, LD = 11, DR = 12, RD = 13;
const ALL_SHAPES = [OFF, LR, RL, UD, DU, UL, LU, UR, RU, DL, LD, DR, RD];

const SHAPE_INFO = {
  [OFF]: null,
  [LR]: { prev: 'L', next: 'R', kind: 'H' },
  [RL]: { prev: 'R', next: 'L', kind: 'H' },
  [UD]: { prev: 'U', next: 'D', kind: 'V' },
  [DU]: { prev: 'D', next: 'U', kind: 'V' },
  [UL]: { prev: 'U', next: 'L', kind: 'T' },
  [LU]: { prev: 'L', next: 'U', kind: 'T' },
  [UR]: { prev: 'U', next: 'R', kind: 'T' },
  [RU]: { prev: 'R', next: 'U', kind: 'T' },
  [DL]: { prev: 'D', next: 'L', kind: 'T' },
  [LD]: { prev: 'L', next: 'D', kind: 'T' },
  [DR]: { prev: 'D', next: 'R', kind: 'T' },
  [RD]: { prev: 'R', next: 'D', kind: 'T' },
};

const DIR_VEC = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
const DIR_BIT = { U: 1, D: 2, L: 4, R: 8 };
const OPP_DIR = { U: 'D', D: 'U', L: 'R', R: 'L' };
const ALL_DIRS = ['U', 'D', 'L', 'R'];

const prevDir = s => SHAPE_INFO[s]?.prev ?? null;
const nextDir = s => SHAPE_INFO[s]?.next ?? null;
const usesDir = (s, d) => {
  const info = SHAPE_INFO[s];
  return info !== null && (info.prev === d || info.next === d);
};
const usedMask = s => {
  const info = SHAPE_INFO[s];
  return info ? (DIR_BIT[info.prev] | DIR_BIT[info.next]) : 0;
};
const isHoriz = s => SHAPE_INFO[s]?.kind === 'H';
const isVert = s => SHAPE_INFO[s]?.kind === 'V';
const isTurn = s => SHAPE_INFO[s]?.kind === 'T';
const isStraightDir = (s, d) => (d === 'U' || d === 'D') ? isVert(s) : isHoriz(s);

const memo = fn => {
  const cache = new Map();
  return key => {
    if (!cache.has(key)) cache.set(key, fn(key));
    return cache.get(key);
  };
};

// Overlays: directed loop shape (VS) and coprime mod-9 (VP) / mod-10 (VQ) counters.
const vs = graph.makeOverlay('VS');
const vp = graph.makeOverlay('VP');
const vq = graph.makeOverlay('VQ');

const MOD_P = 9, OFF_P = MOD_P + 1;   // VP: 1..9 = residue 0..8, 10 = off-loop
const MOD_Q = 10, OFF_Q = MOD_Q + 1;  // VQ: 1..10 = residue 0..9, 11 = off-loop
const SEAM = 'R1C6';
const SEAM_PREV = 'R1C5';

// --- Grid digit domains (1-9) and drawn given ---
const gridDomains = [
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  // Given digit from the puzzle grid.
  new Given('R4C2', 9),
];

// --- VS shape domains (respecting borders, white/black circles, and seam orientation) ---
const shapeDomains = gridCells.map(cell => {
  const { row, col } = parseCellId(cell);
  const allowed = ALL_SHAPES.filter(s => {
    if (row === 1 && usesDir(s, 'U')) return false;
    if (row === geometry.numRows && usesDir(s, 'D')) return false;
    if (col === 1 && usesDir(s, 'L')) return false;
    if (col === geometry.numCols && usesDir(s, 'R')) return false;
    if (cell === SEAM) return s === LR;
    if (WHITE_SET.has(cell)) return isHoriz(s) || isVert(s);
    if (BLACK_SET.has(cell)) return isTurn(s);
    return true;
  });
  return new Given(vs.at(cell), ...allowed);
});

// --- Directed edge agreement on VS ---
// Neighbours a, b along direction d must match outgoing-to-incoming in both directions.
const edgeAgreeKey = dir => Pair.fnToKey(
  (sa, sb) => (nextDir(sa) === dir) === (prevDir(sb) === OPP_DIR[dir]) &&
              (prevDir(sa) === dir) === (nextDir(sb) === OPP_DIR[dir]),
  shape);

const hTargets = vs.at(gridCells.filter(c => graph.step(c, 0, 1)));
const vTargets = vs.at(gridCells.filter(c => graph.step(c, 1, 0)));

const edgeAgreement = [
  vs.makeReplicate(new Pair(edgeAgreeKey('R'), 'edge-h', vs.at('R1C1'), vs.at('R1C2')), hTargets),
  vs.makeReplicate(new Pair(edgeAgreeKey('D'), 'edge-v', vs.at('R1C1'), vs.at('R2C1')), vTargets),
];

// --- Subtour elimination via coprime modular counters (VP mod 9, VQ mod 10) ---
// Off-loop sentinel on each counter matches VS === OFF.
const offPairKey = offVal => Pair.fnToKey((s, c) => (s === OFF) === (c === offVal), shape);
const offPKey = offPairKey(OFF_P);
const offQKey = offPairKey(OFF_Q);

const counterDomainsAndTies = [
  vp.makeReplicate(new Given(vp.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, OFF_P)),
  vq.makeReplicate(new Given(vq.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, OFF_Q)),
  new Given(vp.at(SEAM), 1),
  new Given(vq.at(SEAM), 1),
  ...gridCells.flatMap(cell => [
    new Pair(offPKey, 'off-p', vs.at(cell), vp.at(cell)),
    new Pair(offQKey, 'off-q', vs.at(cell), vq.at(cell)),
  ]),
];

// Counter-advance NFA over [VS(a), counter(a), counter(b)] for a -> b along `dir`.
// If the directed edge runs a -> b, counter(b) = (counter(a) mod M) + 1;
// if b -> a, counter(a) = (counter(b) mod M) + 1; otherwise unconstrained.
// Omitted only on the incoming seam edge (R1C5 -> R1C6) where counters wrap to 1.
const advanceSpec = (mod, dir) => NFA.encodeSpec({
  startState: { phase: 'shape' },
  transition: (state, value) => {
    if (state.phase === 'shape') {
      if (nextDir(value) === dir) return { phase: 'a', mode: 'fwd' };
      if (prevDir(value) === dir) return { phase: 'a', mode: 'bwd' };
      return { phase: 'skip', left: 2 };
    }
    if (state.phase === 'skip') {
      return state.left > 1 ? { phase: 'skip', left: state.left - 1 } : { phase: 'done' };
    }
    if (state.phase === 'a') {
      if (value < 1 || value > mod) return undefined;
      return { phase: 'b', mode: state.mode, va: value };
    }
    if (state.phase === 'b') {
      if (value < 1 || value > mod) return undefined;
      const ok = state.mode === 'fwd'
        ? value === (state.va % mod) + 1
        : state.va === (value % mod) + 1;
      return ok ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const advPR = advanceSpec(MOD_P, 'R'), advPD = advanceSpec(MOD_P, 'D');
const advQR = advanceSpec(MOD_Q, 'R'), advQD = advanceSpec(MOD_Q, 'D');

const counterAdvances = gridCells.flatMap(cell => {
  const right = graph.step(cell, 0, 1);
  const down = graph.step(cell, 1, 0);
  return [
    ...(right && !(cell === SEAM_PREV && right === SEAM) ? [
      new NFA(advPR, 'adv-ph', vs.at(cell), vp.at(cell), vp.at(right)),
      new NFA(advQR, 'adv-qh', vs.at(cell), vq.at(cell), vq.at(right)),
    ] : []),
    ...(down ? [
      new NFA(advPD, 'adv-pv', vs.at(cell), vp.at(cell), vp.at(down)),
      new NFA(advQD, 'adv-qv', vs.at(cell), vq.at(cell), vq.at(down)),
    ] : []),
  ];
});

// --- Masyu black circles: both cells on either side along the loop are straight ---
const blackStraightKey = memo(dir => Pair.fnToKey(
  (sc, sn) => !usesDir(sc, dir) || isStraightDir(sn, dir),
  shape));

const blackCircleRules = BLACK_CIRCLES.flatMap(cell => ALL_DIRS.flatMap(dir => {
  const [dR, dC] = DIR_VEC[dir];
  const nbr = graph.step(cell, dR, dC);
  return nbr ? [new Pair(blackStraightKey(dir), `blk-${dir}`, vs.at(cell), vs.at(nbr))] : [];
}));

// --- Masyu white circles: at least one of the two cells on either side turns ---
// Reads [VS(circle), VS(sideA), VS(sideB)]; enforces a turn on sideA or sideB when
// the circle runs along that axis.
const whiteAxisSpec = isAxis => NFA.encodeSpec({
  startState: { phase: 'center' },
  transition: (state, value) => {
    if (state.phase === 'center') {
      return isAxis(value) ? { phase: 'n1' } : { phase: 'skip', left: 2 };
    }
    if (state.phase === 'n1') {
      return isTurn(value) ? { phase: 'skip', left: 1 } : { phase: 'n2' };
    }
    if (state.phase === 'n2') {
      return isTurn(value) ? { phase: 'done' } : undefined;
    }
    if (state.phase === 'skip') {
      return state.left > 1 ? { phase: 'skip', left: state.left - 1 } : { phase: 'done' };
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'done',
}, shape);

const whiteHorizSpec = whiteAxisSpec(isHoriz);
const whiteVertSpec = whiteAxisSpec(isVert);

const whiteCircleRules = WHITE_CIRCLES.flatMap(cell => {
  const left = graph.step(cell, 0, -1), right = graph.step(cell, 0, 1);
  const up = graph.step(cell, -1, 0), down = graph.step(cell, 1, 0);
  return [
    ...(left && right ? [new NFA(whiteHorizSpec, 'wht-h', vs.at(cell), vs.at(left), vs.at(right))] : []),
    ...(up && down ? [new NFA(whiteVertSpec, 'wht-v', vs.at(cell), vs.at(up), vs.at(down))] : []),
  ];
});

// --- Modular loop: every 3 consecutive loop digits cover {147}, {258}, {369} ---
// Every consecutive triple on a cycle is uniquely centered at its middle cell.
// Reads [VS(cell), digit(cell), ...existingNeighbourDigits]; when on-loop, checks
// that cell and its two connected neighbours cover all 3 mod-3 residue classes.
const modularSpec = memo(dirKey => {
  const dirs = [...dirKey];
  const dirBits = dirs.reduce((acc, d) => acc | DIR_BIT[d], 0);
  return NFA.encodeSpec({
    startState: { phase: 'shape' },
    transition: (state, value) => {
      if (state.phase === 'shape') {
        if (value === OFF) return { phase: 'off' };
        const used = usedMask(value);
        if ((used & ~dirBits) !== 0) return undefined;
        return { phase: 'self', used };
      }
      if (state.phase === 'off') return { phase: 'off' };
      if (state.phase === 'self') {
        if (value < 1 || value > 9) return undefined;
        return { phase: 'nbr', idx: 0, used: state.used, mods: 1 << (value % 3) };
      }
      if (state.phase === 'nbr') {
        if (value < 1 || value > 9) return undefined;
        const d = dirs[state.idx];
        let nextMods = state.mods;
        if (state.used & DIR_BIT[d]) {
          const bit = 1 << (value % 3);
          if (nextMods & bit) return undefined;
          nextMods |= bit;
        }
        if (state.idx + 1 === dirs.length) {
          return nextMods === 0b111 ? { phase: 'done' } : undefined;
        }
        return { phase: 'nbr', idx: state.idx + 1, used: state.used, mods: nextMods };
      }
      return undefined;
    },
    accept: ({ phase }) => phase === 'off' || phase === 'done',
  }, shape);
});

const modularRules = gridCells.map(cell => {
  const existing = ALL_DIRS
    .map(d => [d, graph.step(cell, ...DIR_VEC[d])])
    .filter(([, nbr]) => nbr);
  const dirKey = existing.map(([d]) => d).join('');
  return new NFA(modularSpec(dirKey), 'mod3',
    vs.at(cell), cell, ...existing.map(([, nbr]) => nbr));
});

// --- Circle segment counts ---
// Multi-segment NFA per circle: segment 0 is [VS(circle), digit(circle)], followed
// by one segment per non-empty orthogonal ray of VS cells outward from the circle.
// Along each of the circle's 2 used directions, counts consecutive straight cells
// plus the first turn cell (connected back along the ray), totalling digit - 1.
const circleCountSpec = memo(dirKey => {
  const dirs = [...dirKey];
  const dirBits = dirs.reduce((acc, d) => acc | DIR_BIT[d], 0);
  return NFA.encodeSpec({
    startState: { phase: 'shape' },
    transition: (state, value) => {
      if (value === SEGMENT_BREAK) {
        if (state.phase === 'ready') {
          return {
            phase: 'ray',
            used: state.used,
            rem: state.rem,
            dirIdx: 0,
            active: Boolean(state.used & DIR_BIT[dirs[0]]),
          };
        }
        if (state.phase === 'ray' && !state.active) {
          const nextIdx = state.dirIdx + 1;
          if (nextIdx >= dirs.length) return undefined;
          return {
            phase: 'ray',
            used: state.used,
            rem: state.rem,
            dirIdx: nextIdx,
            active: Boolean(state.used & DIR_BIT[dirs[nextIdx]]),
          };
        }
        return undefined;
      }
      if (state.phase === 'shape') {
        if (value === OFF) return undefined;
        const used = usedMask(value);
        if ((used & ~dirBits) !== 0) return undefined;
        return { phase: 'digit', used };
      }
      if (state.phase === 'digit') {
        if (value < 1 || value > 9) return undefined;
        return { phase: 'ready', used: state.used, rem: value - 1 };
      }
      if (state.phase === 'ray') {
        if (!state.active) return state;
        const nextRem = state.rem - 1;
        if (nextRem < 0) return undefined;
        const d = dirs[state.dirIdx];
        if (isStraightDir(value, d)) {
          return { phase: 'ray', used: state.used, rem: nextRem, dirIdx: state.dirIdx, active: true };
        }
        if (isTurn(value) && usesDir(value, OPP_DIR[d])) {
          return { phase: 'ray', used: state.used, rem: nextRem, dirIdx: state.dirIdx, active: false };
        }
        return undefined;
      }
      return undefined;
    },
    accept: ({ phase, dirIdx, active, rem }) =>
      phase === 'ray' && dirIdx === dirs.length - 1 && !active && rem === 0,
  }, shape, { multiSegment: true });
});

const circleCountRules = ALL_CIRCLES.map(cell => {
  const rays = ALL_DIRS
    .map(d => [d, graph.ray(cell, ...DIR_VEC[d]).slice(1)])
    .filter(([, cells]) => cells.length > 0);
  const dirKey = rays.map(([d]) => d).join('');
  return new NFA(
    circleCountSpec(dirKey),
    'circ-len',
    [vs.at(cell), cell],
    ...rays.map(([, cells]) => vs.at(cells)),
  );
});

return [
  shape,
  vs.toVar('shape'),
  vp.toVar('pos9'),
  vq.toVar('pos10'),
  ...gridDomains,
  ...shapeDomains,
  ...edgeAgreement,
  ...counterDomainsAndTies,
  ...counterAdvances,
  ...blackCircleRules,
  ...whiteCircleRules,
  ...modularRules,
  ...circleCountRules,
];
