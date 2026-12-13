// Title: Cave / Stations
// Author: KNT
// Video: https://www.youtube.com/watch?v=9lPqs0Yn-6k
// Source: https://sudokupad.app/9yzwo16hpj

// Rules: 14x14 non-Sudoku grid (Raw, values 0-12).
// - Draw a single closed loop through cell centers visiting the digits 1 to 9
//   in order (wrapping 9 -> 1), visiting each digit 1..9 exactly once and
//   leaving all other given digits unvisited.
// - The loop may not turn on visited digits, and crosses itself (straight
//   horizontally and vertically) at and only at the 12 given intersections.
// - Shade some cells so all unshaded cells form one orthogonally connected
//   region and every orthogonally connected shaded group touches the perimeter.
// - Unvisited given digits are unshaded and equal the count of unshaded cells
//   seen orthogonally in all four directions (including self); visited digits
//   and intersections are shaded.
// - Along the loop, no three shaded or three unshaded cells appear sequentially.
// - Board values: given digits stay 1..9; unfilled loop turns = 1; other
//   unfilled loop cells (straight and intersections) = 2; off-loop empty = 0.

const N = 14;
const shape = new Shape('14x14', '0-12', 'Raw');

const UNSHADED = 0;
const SHADED = 1;

// Givens transcribed from the 14x14 puzzle cells.
const GIVENS = [
  [1, 9, 6], [1, 12, 3],
  [2, 5, 3], [2, 8, 8],
  [3, 9, 7], [3, 14, 3],
  [4, 2, 7], [4, 12, 5],
  [5, 4, 4],
  [6, 10, 9],
  [7, 11, 9], [7, 14, 9],
  [8, 1, 4], [8, 6, 5],
  [9, 10, 4],
  [10, 8, 4],
  [11, 7, 4], [11, 10, 2], [11, 12, 1],
  [12, 1, 8], [12, 14, 3],
  [13, 6, 3], [13, 13, 2],
  [14, 2, 6], [14, 5, 3], [14, 14, 3],
];

// Intersections transcribed from the 12 '+' overlay crosses.
const INTERSECTIONS = [
  [2, 2], [3, 4], [4, 8], [5, 6],
  [6, 2], [7, 8], [8, 3], [8, 12],
  [11, 2], [11, 5], [12, 9], [13, 11],
];

const givenMap = new Map(GIVENS.map(([r, c, d]) => [`${r},${c}`, d]));
const crossSet = new Set(INTERSECTIONS.map(([r, c]) => `${r},${c}`));
const isCross = (r, c) => crossSet.has(`${r},${c}`);

// Ring-padded 16x16 shading layer: outer ring pinned SHADED so
// ConnectedValues('VS', SHADED) forces every shaded group to touch the border.
const vsLayer = cellGraph('16x16~2~Raw').makeOverlay('VS');
const vsVar = vsLayer.toVar('shade');
const vsAt = (r, c) => vsVar.cell(r + 1, c + 1);

// Directed loop shape layer (14x14):
// Non-intersections: 0=OFF, 1=N->S, 2=S->N, 3=W->E, 4=E->W,
//   5=N->E, 6=E->N, 7=N->W, 8=W->N, 9=S->E, 10=E->S, 11=S->W, 12=W->S.
// Intersections (always both straight passes):
//   1=(W->E,N->S), 2=(W->E,S->N), 3=(E->W,N->S), 4=(E->W,S->N).
const vdLayer = cellGraph(shape).makeOverlay('VD');
const vdVar = vdLayer.toVar('dir');
const vdAt = (r, c) => vdVar.cell(r, c);

const SHAPES = [
  null,
  ['N', 'S'], ['S', 'N'], ['W', 'E'], ['E', 'W'],
  ['N', 'E'], ['E', 'N'], ['N', 'W'], ['W', 'N'],
  ['S', 'E'], ['E', 'S'], ['S', 'W'], ['W', 'S'],
];

// Even-parity loop visits (98 cells with (r+c)%2==0, plus 6 vertical passes
// for even-parity intersections = 104 slots). Because the grid is bipartite,
// every odd-parity cell connects two even-parity visits; tracking leg (VL) and
// coprime mod-11/mod-10 step counters (VP, VQ, lcm=110 > 104) on even visits
// enforces the 1..9 order and forbids disjoint subtours within 960 search cells.
const evenSlots = new Map();
let slotCount = 0;
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    if ((r + c) % 2 === 0) {
      slotCount++;
      evenSlots.set(`${r},${c},H`, slotCount);
      if (isCross(r, c)) {
        slotCount++;
        evenSlots.set(`${r},${c},V`, slotCount);
      } else {
        evenSlots.set(`${r},${c},V`, slotCount);
      }
    }
  }
}
const slotVar = (prefix, r, c, axis) =>
  `${prefix}${evenSlots.get(`${r},${c},${axis}`)}`;

const DIRS = {
  N: [-1, 0],
  S: [1, 0],
  W: [0, -1],
  E: [0, 1],
};
const inBounds = (r, c) => r >= 1 && r <= N && c >= 1 && c <= N;
const prevDigit = (d) => (d === 1 ? 9 : d - 1);

// Port helper returning 'IN', 'OUT', or 'NONE' on a cell's border dir.
const normalPort = (v, dir) => {
  if (v === 0 || !SHAPES[v]) return 'NONE';
  const [inD, outD] = SHAPES[v];
  if (inD === dir) return 'IN';
  if (outD === dir) return 'OUT';
  return 'NONE';
};
const crossPort = (v, dir) => {
  if (v < 1 || v > 4) return 'NONE';
  const hEast = v === 1 || v === 2;
  const vSouth = v === 1 || v === 3;
  if (dir === 'W') return hEast ? 'IN' : 'OUT';
  if (dir === 'E') return hEast ? 'OUT' : 'IN';
  if (dir === 'N') return vSouth ? 'IN' : 'OUT';
  return vSouth ? 'OUT' : 'IN';
};

const edgeKey = (crossA, dirA, crossB, dirB) => {
  const portA = crossA ? crossPort : normalPort;
  const portB = crossB ? crossPort : normalPort;
  return Pair.fnToKey((a, b) => {
    const pA = portA(a, dirA);
    const pB = portB(b, dirB);
    return (pA === 'NONE' && pB === 'NONE') ||
      (pA === 'OUT' && pB === 'IN') ||
      (pA === 'IN' && pB === 'OUT');
  }, shape);
};

// Edge-agreement Pair keys by endpoint type (normal vs intersection).
const H_KEYS = {
  NN: edgeKey(false, 'E', false, 'W'),
  IN: edgeKey(true, 'E', false, 'W'),
  NI: edgeKey(false, 'E', true, 'W'),
};
const V_KEYS = {
  NN: edgeKey(false, 'S', false, 'N'),
  IN: edgeKey(true, 'S', false, 'N'),
  NI: edgeKey(false, 'S', true, 'N'),
};

// Board value link for empty non-intersection cells: 0=off, 1=turn, 2=straight.
const VD_BOARD_KEY = Pair.fnToKey(
  (d, b) => (d === 0 ? b === 0 : d <= 4 ? b === 2 : b === 1),
  shape,
);
// Given digit shading link: visited iff shaded.
const GIVEN_SHADE_KEY = Pair.fnToKey(
  (d, s) => (d === 0 ? s === UNSHADED : s === SHADED),
  shape,
);
// Intersection straight-strand shading: flanking cells cannot both be shaded.
const NOT_BOTH_SHADED_KEY = Pair.fnToKey(
  (a, b) => a <= 1 && b <= 1 && !(a === SHADED && b === SHADED),
  shape,
);
// Even-visit ON/OFF links for leg (1..9), mod-11 counter (1..11), mod-10 (1..10).
const onOffKey = (maxVal) => Pair.fnToKey(
  (d, v) => (d === 0 ? v === 0 : v >= 1 && v <= maxVal),
  shape,
);
const ON_OFF_LEG_KEY = onOffKey(9);
const ON_OFF_P11_KEY = onOffKey(11);
const ON_OFF_P10_KEY = onOffKey(10);
const givenLegKey = (digit) => Pair.fnToKey(
  (d, v) => (d === 0 ? v === 0 : v === digit),
  shape,
);

// Modular +1 step relations on even-parity loop counters.
const NEXT_MOD11_KEY = Pair.fnToKey(
  (a, b) => a >= 1 && a <= 11 && b === (a % 11) + 1,
  shape,
);
const NEXT_MOD10_KEY = Pair.fnToKey(
  (a, b) => a >= 1 && a <= 10 && b === (a % 10) + 1,
  shape,
);

// Cave sightline NFA for a fixed clue total D:
// Segment 0 is the clue cell's VS value: SHADED -> SKIP (visited digit);
// UNSHADED -> count starts at 1, scanning each orthogonal ray until SHADED.
const caveSpecs = new Map();
const getCaveSpec = (total) => {
  if (!caveSpecs.has(total)) {
    caveSpecs.set(total, NFA.encodeSpec({
      startState: 'INIT',
      transition: (state, v) => {
        if (v === SEGMENT_BREAK) {
          if (state === 'INIT') return undefined;
          if (state === 'SKIP') return 'SKIP';
          return { c: state.c, b: false };
        }
        if (state === 'INIT') {
          if (v === SHADED) return 'SKIP';
          if (v === UNSHADED) return { c: 1, b: false };
          return undefined;
        }
        if (state === 'SKIP') {
          return (v === SHADED || v === UNSHADED) ? 'SKIP' : undefined;
        }
        if (v !== SHADED && v !== UNSHADED) return undefined;
        if (state.b) return state;
        if (v === SHADED) return { c: state.c, b: true };
        return state.c < total ? { c: state.c + 1, b: false } : undefined;
      },
      accept: (state) => state === 'SKIP' ||
        (typeof state === 'object' && state.c === total),
    }, shape, { multiSegment: true }));
  }
  return caveSpecs.get(total);
};

// No-3-consecutive-same-shade NFA centered at a non-intersection cell.
// Input order: [vd(cell), vs(cell), ...dirs.map(d => vs(neighbor(d)))].
// Rejects iff the cell is on the loop and both of its loop neighbors share
// its shading value.
const runSpecs = new Map();
const getRunSpec = (dirs) => {
  const key = dirs.join('');
  if (!runSpecs.has(key)) {
    runSpecs.set(key, NFA.encodeSpec({
      startState: 'INIT',
      transition: (state, v) => {
        if (state === 'INIT') {
          if (v === 0) return 'OK';
          const ends = SHAPES[v];
          if (!ends) return undefined;
          const [d1, d2] = ends[0] < ends[1] ? ends : [ends[1], ends[0]];
          if (!dirs.includes(d1) || !dirs.includes(d2)) return undefined;
          return { i: -1, d1, d2, s: -1, m: 0 };
        }
        if (v !== UNSHADED && v !== SHADED) return undefined;
        if (state === 'OK') return 'OK';
        if (state.i === -1) {
          return { i: 0, d1: state.d1, d2: state.d2, s: v, m: 0 };
        }
        const dir = dirs[state.i];
        const hit = (dir === state.d1 || dir === state.d2) && v === state.s ? 1 : 0;
        const m = state.m + hit;
        if (m >= 2) return undefined;
        if (state.i + 1 === dirs.length) return 'OK';
        return { i: state.i + 1, d1: state.d1, d2: state.d2, s: state.s, m };
      },
      accept: (state) => state === 'OK',
    }, shape));
  }
  return runSpecs.get(key);
};

// Allowed VD values at a cell from grid boundaries, givens, and intersections.
const allowedVd = (r, c) => {
  if (isCross(r, c)) return [1, 2, 3, 4];
  const isGiven = givenMap.has(`${r},${c}`);
  const maxCode = isGiven ? 4 : 12;
  const vals = [0];
  for (let code = 1; code <= maxCode; code++) {
    const [d1, d2] = SHAPES[code];
    const [dr1, dc1] = DIRS[d1];
    const [dr2, dc2] = DIRS[d2];
    if (inBounds(r + dr1, c + dc1) && inBounds(r + dr2, c + dc2)) {
      vals.push(code);
    }
  }
  return vals;
};

// Ring-padded shading domains: all 256 cells in {0, 1}; ring + intersections
// pinned SHADED via Replicate.
const shadedVsCells = [];
for (let r = 1; r <= N + 2; r++) {
  for (let c = 1; c <= N + 2; c++) {
    if (r === 1 || r === N + 2 || c === 1 || c === N + 2) {
      shadedVsCells.push(vsVar.cell(r, c));
    }
  }
}
for (const [r, c] of INTERSECTIONS) shadedVsCells.push(vsAt(r, c));
const shadeDomains = [
  vsLayer.makeReplicate(new Given(vsVar.cell(1, 1), UNSHADED, SHADED)),
  vsLayer.makeReplicate(new Given(vsVar.cell(1, 1), SHADED), shadedVsCells),
];

// Board givens, intersection board values (= 2), and VD/board links.
const boardAndShapeDomains = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    const cell = makeCellId(r, c);
    const vdc = vdAt(r, c);
    const allowed = allowedVd(r, c);
    if (allowed.length < 13) {
      boardAndShapeDomains.push(new Given(vdc, ...allowed));
    }
    if (givenMap.has(`${r},${c}`)) {
      boardAndShapeDomains.push(
        new Given(cell, givenMap.get(`${r},${c}`)),
        new Pair(GIVEN_SHADE_KEY, 'givenShade', vdc, vsAt(r, c)),
      );
    } else if (isCross(r, c)) {
      boardAndShapeDomains.push(new Given(cell, 2));
    } else {
      boardAndShapeDomains.push(new Pair(VD_BOARD_KEY, 'loopDigit', vdc, cell));
    }
  }
}

// Directed edge agreement across all internal orthogonal borders.
const hNnTargets = [];
const vNnTargets = [];
const crossEdges = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    if (c < N) {
      if (isCross(r, c)) {
        crossEdges.push(new Pair(H_KEYS.IN, 'edgeH', vdAt(r, c), vdAt(r, c + 1)));
      } else if (isCross(r, c + 1)) {
        crossEdges.push(new Pair(H_KEYS.NI, 'edgeH', vdAt(r, c), vdAt(r, c + 1)));
      } else {
        hNnTargets.push(vdAt(r, c));
      }
    }
    if (r < N) {
      if (isCross(r, c)) {
        crossEdges.push(new Pair(V_KEYS.IN, 'edgeV', vdAt(r, c), vdAt(r + 1, c)));
      } else if (isCross(r + 1, c)) {
        crossEdges.push(new Pair(V_KEYS.NI, 'edgeV', vdAt(r, c), vdAt(r + 1, c)));
      } else {
        vNnTargets.push(vdAt(r, c));
      }
    }
  }
}
const edgeAgreements = [
  vdLayer.makeReplicate(
    new Pair(H_KEYS.NN, 'edgeH', vdAt(1, 1), vdAt(1, 2)),
    hNnTargets,
  ),
  vdLayer.makeReplicate(
    new Pair(V_KEYS.NN, 'edgeV', vdAt(1, 1), vdAt(2, 1)),
    vNnTargets,
  ),
  ...crossEdges,
];

// Each digit 1..9 is visited (shaded) exactly once.
const digitsByValue = new Map();
for (const [r, c, d] of GIVENS) {
  if (!digitsByValue.has(d)) digitsByValue.set(d, []);
  digitsByValue.get(d).push(vsAt(r, c));
}
const visitOncePerDigit = [...digitsByValue.entries()].map(([, cells]) =>
  cells.length === 1
    ? new Given(cells[0], SHADED)
    : new ContainExact(String(SHADED), ...cells),
);

// Cave sightline clues for all 26 given digits (active when unshaded).
const caveClues = GIVENS.map(([r, c, d]) => {
  const rays = Object.values(DIRS).map(([dr, dc]) => {
    const ray = [];
    for (let nr = r + dr, nc = c + dc; inBounds(nr, nc); nr += dr, nc += dc) {
      ray.push(vsAt(nr, nc));
    }
    return ray;
  }).filter((ray) => ray.length > 0);
  return new NFA(getCaveSpec(d), `cave${d}`, [vsAt(r, c)], ...rays);
});

// No three consecutive shaded or unshaded cells along the loop.
const noThreeShadeRun = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    if (isCross(r, c)) {
      noThreeShadeRun.push(
        new Pair(NOT_BOTH_SHADED_KEY, 'crossRunH', vsAt(r, c - 1), vsAt(r, c + 1)),
        new Pair(NOT_BOTH_SHADED_KEY, 'crossRunV', vsAt(r - 1, c), vsAt(r + 1, c)),
      );
    } else {
      const dirs = Object.keys(DIRS).filter((dir) => {
        const [dr, dc] = DIRS[dir];
        return inBounds(r + dr, c + dc);
      });
      const nbs = dirs.map((dir) => {
        const [dr, dc] = DIRS[dir];
        return vsAt(r + dr, c + dc);
      });
      noThreeShadeRun.push(
        new NFA(getRunSpec(dirs), 'no3Shade', vdAt(r, c), vsAt(r, c), ...nbs),
      );
    }
  }
}

// Even-parity visit domains and ON/OFF links for VL (leg), VP (mod 11), VQ (mod 10).
const leg1To9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const mod11Vals = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const mod10Vals = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const evenVisitLinks = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    if ((r + c) % 2 !== 0) continue;
    if (isCross(r, c)) {
      for (const axis of ['H', 'V']) {
        evenVisitLinks.push(
          new Given(slotVar('VL', r, c, axis), ...leg1To9),
          new Given(slotVar('VP', r, c, axis), ...mod11Vals),
          new Given(slotVar('VQ', r, c, axis), ...mod10Vals),
        );
      }
    } else {
      const vdc = vdAt(r, c);
      const digit = givenMap.get(`${r},${c}`);
      const legKey = digit ? givenLegKey(digit) : ON_OFF_LEG_KEY;
      evenVisitLinks.push(
        new Pair(legKey, 'evenLeg', vdc, slotVar('VL', r, c, 'H')),
        new Pair(ON_OFF_P11_KEY, 'evenP11', vdc, slotVar('VP', r, c, 'H')),
        new Pair(ON_OFF_P10_KEY, 'evenP10', vdc, slotVar('VQ', r, c, 'H')),
      );
    }
  }
}

// Odd-parity transitions propagate leg 1..9 and mod-11/mod-10 loop counters
// from even-parity predecessor p to even-parity successor q.
// The unique '1' at R11C12 (odd parity) is the counter seam: VP(q)=1, VQ(q)=1.
const stepConstraints = (r, c, inDir, outDir) => {
  const [drP, dcP] = DIRS[inDir];
  const [drQ, dcQ] = DIRS[outDir];
  const pr = r + drP;
  const pc = c + dcP;
  const qr = r + drQ;
  const qc = c + dcQ;
  const pAxis = (inDir === 'E' || inDir === 'W') ? 'H' : 'V';
  const qAxis = (outDir === 'E' || outDir === 'W') ? 'H' : 'V';
  const vlP = slotVar('VL', pr, pc, pAxis);
  const vlQ = slotVar('VL', qr, qc, qAxis);
  const vpP = slotVar('VP', pr, pc, pAxis);
  const vpQ = slotVar('VP', qr, qc, qAxis);
  const vqP = slotVar('VQ', pr, pc, pAxis);
  const vqQ = slotVar('VQ', qr, qc, qAxis);

  const ku = givenMap.get(`${r},${c}`) || null;
  const kq = givenMap.get(`${qr},${qc}`) || null;
  let legCs;
  if (ku === null && kq === null) {
    legCs = [new SameValues(2, vlP, vlQ)];
  } else if (ku !== null && kq === null) {
    legCs = [new Given(vlP, prevDigit(ku)), new Given(vlQ, ku)];
  } else if (ku === null && kq !== null) {
    legCs = [new Given(vlP, prevDigit(kq))];
  } else if (ku === prevDigit(kq)) {
    legCs = [new Given(vlP, prevDigit(ku))];
  } else {
    return null;
  }

  const posCs = ku === 1
    ? [new Given(vpQ, 1), new Given(vqQ, 1)]
    : [
      new Pair(NEXT_MOD11_KEY, 'mod11', vpP, vpQ),
      new Pair(NEXT_MOD10_KEY, 'mod10', vqP, vqQ),
    ];
  return [...legCs, ...posCs];
};

const oddTransitions = [];
for (let r = 1; r <= N; r++) {
  for (let c = 1; c <= N; c++) {
    if ((r + c) % 2 !== 1) continue;
    const vdc = vdAt(r, c);
    const branches = [];
    if (isCross(r, c)) {
      const crossOpts = [
        [1, 'W', 'E', 'N', 'S'],
        [2, 'W', 'E', 'S', 'N'],
        [3, 'E', 'W', 'N', 'S'],
        [4, 'E', 'W', 'S', 'N'],
      ];
      for (const [code, hIn, hOut, vIn, vOut] of crossOpts) {
        const hCs = stepConstraints(r, c, hIn, hOut);
        const vCs = stepConstraints(r, c, vIn, vOut);
        if (hCs && vCs) {
          branches.push(new And([new Given(vdc, code), ...hCs, ...vCs]));
        }
      }
    } else {
      for (const code of allowedVd(r, c)) {
        if (code === 0) {
          branches.push(new Given(vdc, 0));
        } else {
          const [inDir, outDir] = SHAPES[code];
          const cs = stepConstraints(r, c, inDir, outDir);
          if (cs) branches.push(new And([new Given(vdc, code), ...cs]));
        }
      }
    }
    oddTransitions.push(branches.length === 1 ? branches[0] : new Or(branches));
  }
}

return [
  shape,
  vsVar,
  vdVar,
  new Var('L', 'leg', slotCount),
  new Var('P', 'p11', slotCount),
  new Var('Q', 'p10', slotCount),
  new ConnectedValues('VS', UNSHADED),
  new ConnectedValues('VS', SHADED),
  ...shadeDomains,
  ...boardAndShapeDomains,
  ...edgeAgreements,
  ...visitOncePerDigit,
  ...caveClues,
  ...noThreeShadeRun,
  ...evenVisitLinks,
  ...oddTransitions,
];
