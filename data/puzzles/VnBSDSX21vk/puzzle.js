// Title: Six
// Author: TidepoolSalts
// Video: https://www.youtube.com/watch?v=VnBSDSX21vk
// Source: https://app.crackingthecryptic.com/sudoku/PFr2r23jL3

// Rules encoded (all clauses):
// 1. Normal 9x9 sudoku rules apply (digits 1-9 in each row, column, and 3x3 box).
// 2. Partition the 78 white cells (all 81 cells except grey cells R4C5, R5C5, R6C5)
//    into 13 orthogonally connected 6-cell hexomino regions.
// 3. Digits cannot repeat within a hexomino.
// 4. Each of the 13 hexominoes must be different (pairwise distinct free hexomino
//    shapes, counting rotations and reflections as the same, from the 35 free hexominoes).
// 5. Small white dots: the two adjacent cells are in separate hexominoes and differ by 1.
// 6. Small black dots: the two adjacent cells are in the same hexomino and have ratio 2:1.
// 7. Large white dots: exactly 3 of the 4 surrounding cells are in the same hexomino;
//    when numbered, those digits (with multiplicity) appear in the 4 surrounding cells.
// 8. Large black dots: all 4 surrounding cells are in the same hexomino.
//
// Representation:
// - Shape('9x9', 12) supports 12-valued overlays while main-grid cells are restricted to 1-9.
// - Because all 13 hexominoes have pairwise distinct free shapes s in 0..34, the free
//   shape itself uniquely identifies each hexomino: two white cells share a hexomino iff
//   they share (VQ, VR), where s = (VQ - 1) * 12 + (VR - 1) with VQ in 1..3, VR in 1..12.
// - VO (1..numOrientations(s) <= 8) holds the fixed orientation index within free shape s,
//   and VP (1..6) holds the reading-order slot index of the cell within that fixed hexomino.
// - Grey cells R4C5, R5C5, R6C5 are pinned to (VQ=4, VR=1, VO=1, VP=1) and treated as walls.
// - Every valid partition into 13 distinct free hexominoes uniquely determines (VQ, VR, VO, VP)
//   at every cell with zero auxiliary symmetry.

const shape = new Shape('9x9', 12);
const graph = cellGraph(shape);
const shapeQ = graph.makeOverlay('VQ');
const shapeR = graph.makeOverlay('VR');
const orient = graph.makeOverlay('VO');
const pos = graph.makeOverlay('VP');

// Drawn givens from the 9x9 grid.
const GIVENS = [
  ['R2C6', 4],
  ['R3C7', 9],
  ['R5C5', 3],
  ['R6C8', 3],
  ['R8C3', 1],
  ['R9C4', 4],
];

// Drawn 1x1 grey underlays (#CFCFCF) excluded from all hexominoes.
const GREY_CELLS = ['R4C5', 'R5C5', 'R6C5'];
const greySet = new Set(GREY_CELLS);
const whiteCells = graph.cells().filter((c) => !greySet.has(c));

// Drawn small white dots (0.25x0.25 white circles on cell edges).
const SMALL_WHITE_DOTS = [
  ['R2C1', 'R2C2'],
  ['R1C7', 'R2C7'],
  ['R3C4', 'R4C4'],
  ['R4C1', 'R5C1'],
  ['R5C4', 'R6C4'],
  ['R6C3', 'R6C4'],
  ['R7C7', 'R8C7'],
];

// Drawn small black dots (0.25x0.25 black circles on cell edges).
const SMALL_BLACK_DOTS = [
  ['R1C4', 'R1C5'],
  ['R1C6', 'R1C7'],
  ['R1C8', 'R1C9'],
  ['R7C7', 'R7C8'],
];

// Drawn large black dots (0.65x0.65 black circles at 2x2 corners, given by top-left cell).
const LARGE_BLACK_DOTS = [
  'R1C2',
  'R2C2',
  'R3C6',
  'R3C8',
  'R8C5',
  'R8C8',
];

// Drawn large white dots (0.65x0.65 white circles at 2x2 corners, given by top-left cell
// and optional printed digits; R5C7 carries two borderless stacked text labels "1 4" and "6"
// centered at (4.9, 7) and (5.1, 7) inside its (5, 7) circle).
const LARGE_WHITE_DOTS = [
  ['R2C4', []],
  ['R2C8', [7]],
  ['R4C3', [8, 8]],
  ['R5C1', []],
  ['R5C2', []],
  ['R5C3', [7, 7]],
  ['R5C7', [1, 4, 6]],
  ['R5C8', []],
  ['R6C2', []],
  ['R6C6', []],
  ['R6C7', []],
  ['R6C8', []],
  ['R7C1', []],
  ['R7C3', []],
  ['R8C2', []],
  ['R8C3', []],
];

const DIRS = [
  ['U', -1, 0],
  ['D', 1, 0],
  ['L', 0, -1],
  ['R', 0, 1],
];

// Generate all 216 fixed hexominoes deterministically and group them into the 35 free
// hexomino shapes (s in 0..34), each with 1..8 fixed orientations and 6 reading-order slots.
const normalizeCoords = (coords) => {
  const minR = Math.min(...coords.map(([r]) => r));
  const minC = Math.min(...coords.map(([, c]) => c));
  return coords
    .map(([r, c]) => [r - minR, c - minC])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};

const coordsKey = (coords) => coords.map(([r, c]) => `${r},${c}`).join(';');

const canonicalFreeKey = (coords) => {
  let best = null;
  for (const swap of [false, true]) {
    for (const sr of [-1, 1]) {
      for (const sc of [-1, 1]) {
        const transformed = coords.map(([r, c]) =>
          swap ? [sr * c, sc * r] : [sr * r, sc * c]
        );
        const key = coordsKey(normalizeCoords(transformed));
        if (best === null || key < best) best = key;
      }
    }
  }
  return best;
};

let fixedMap = new Map([['0,0', [[0, 0]]]]);
for (let size = 1; size < 6; size++) {
  const next = new Map();
  for (const coords of fixedMap.values()) {
    const occupied = new Set(coords.map(([r, c]) => `${r},${c}`));
    for (const [r, c] of coords) {
      for (const [, dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        const k = `${nr},${nc}`;
        if (occupied.has(k)) continue;
        const grown = normalizeCoords([...coords, [nr, nc]]);
        const gKey = coordsKey(grown);
        if (!next.has(gKey)) next.set(gKey, grown);
      }
    }
  }
  fixedMap = next;
}

const freeGroups = new Map();
for (const [fKey, coords] of fixedMap.entries()) {
  const cKey = canonicalFreeKey(coords);
  if (!freeGroups.has(cKey)) freeGroups.set(cKey, []);
  freeGroups.get(cKey).push([fKey, coords]);
}

const orientations = [...freeGroups.keys()].sort().map((cKey) => {
  const members = freeGroups.get(cKey).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const list = [null];
  for (const [, cells] of members) {
    const cellToSlot = new Map(cells.map(([r, c], i) => [`${r},${c}`, i + 1]));
    const nbr = [null];
    for (let p = 1; p <= 6; p++) {
      const [r, c] = cells[p - 1];
      const map = {};
      for (const [name, dr, dc] of DIRS) {
        map[name] = cellToSlot.get(`${r + dr},${c + dc}`) || 0;
      }
      nbr.push(map);
    }
    list.push({ nbr });
  }
  return list;
});

const NUM_FREE_SHAPES = orientations.length; // 35

const decodeShape = (q, r) => {
  if (q < 1 || q > 3 || r < 1 || r > 12) return -1;
  const s = (q - 1) * 12 + (r - 1);
  return s < NUM_FREE_SHAPES ? s : -1;
};

// Track edges separated by a small white dot so they act as hexomino walls.
const edgeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const smallWhiteEdgeSet = new Set(SMALL_WHITE_DOTS.map(([a, b]) => edgeKey(a, b)));

// Per-cell boundary NFA over [VQ, VR, VO, VP]:
// - 'q','r','o': validate free shape s in 0..34 and orientation o in 1..numOrient(s).
// - 'p': validate slot p in 1..6 and reject if any blocked direction (grid border,
//   grey cell, or small white dot) expects an internal hexomino neighbour.
const cellSpecCache = new Map();
const getCellSpec = (blockedDirs) => {
  const key = blockedDirs.join('');
  if (!cellSpecCache.has(key)) {
    cellSpecCache.set(key, NFA.encodeSpec({
      startState: { step: 'q' },
      transition: (state, value) => {
        switch (state.step) {
          case 'q':
            return value >= 1 && value <= 3 ? { step: 'r', q: value } : undefined;
          case 'r': {
            const s = decodeShape(state.q, value);
            return s >= 0 ? { step: 'o', s } : undefined;
          }
          case 'o': {
            const maxO = orientations[state.s].length - 1;
            return value >= 1 && value <= maxO
              ? { step: 'p', s: state.s, o: value }
              : undefined;
          }
          case 'p': {
            if (value < 1 || value > 6) return undefined;
            const n = orientations[state.s][state.o].nbr[value];
            for (const d of blockedDirs) {
              if (n[d] !== 0) return undefined;
            }
            return { step: 'done' };
          }
          default:
            return undefined;
        }
      },
      accept: (state) => state.step === 'done',
    }, shape));
  }
  return cellSpecCache.get(key);
};

// Non-wall orthogonal edge NFA over [VQ_u, VR_u, VO_u, VP_u, VQ_v, VR_v, VO_v, VP_v]:
// - Reads cell u's (q, r, o, p). If slot p expects an internal neighbour slot qSlot in
//   dirFwd, forces cell v to carry (q, r, o, qSlot) (dropping q once matched to keep states
//   compact). Otherwise collapses to one 'v_q_diff' state and requires cell v to carry a
//   valid (q, r, o, p) with no internal neighbour in dirRev.
const buildEdgeSpec = (dirFwd, dirRev) => NFA.encodeSpec({
  startState: { step: 'u_q' },
  transition: (state, value) => {
    switch (state.step) {
      case 'u_q':
        return value >= 1 && value <= 3 ? { step: 'u_r', q: value } : undefined;
      case 'u_r': {
        const s = decodeShape(state.q, value);
        return s >= 0 ? { step: 'u_o', s } : undefined;
      }
      case 'u_o': {
        const maxO = orientations[state.s].length - 1;
        return value >= 1 && value <= maxO
          ? { step: 'u_p', s: state.s, o: value }
          : undefined;
      }
      case 'u_p': {
        if (value < 1 || value > 6) return undefined;
        const nextSlot = orientations[state.s][state.o].nbr[value][dirFwd];
        return nextSlot !== 0
          ? { step: 'v_q_same', s: state.s, o: state.o, nextSlot }
          : { step: 'v_q_diff' };
      }
      case 'v_q_same': {
        const expQ = Math.floor(state.s / 12) + 1;
        const expR = (state.s % 12) + 1;
        return value === expQ
          ? { step: 'v_r_same', r: expR, o: state.o, nextSlot: state.nextSlot }
          : undefined;
      }
      case 'v_r_same':
        return value === state.r
          ? { step: 'v_o_same', o: state.o, nextSlot: state.nextSlot }
          : undefined;
      case 'v_o_same':
        return value === state.o
          ? { step: 'v_p_same', nextSlot: state.nextSlot }
          : undefined;
      case 'v_p_same':
        return value === state.nextSlot ? { step: 'done' } : undefined;
      case 'v_q_diff':
        return value >= 1 && value <= 3 ? { step: 'v_r_diff', q: value } : undefined;
      case 'v_r_diff': {
        const s = decodeShape(state.q, value);
        return s >= 0 ? { step: 'v_o_diff', s } : undefined;
      }
      case 'v_o_diff': {
        const maxO = orientations[state.s].length - 1;
        return value >= 1 && value <= maxO
          ? { step: 'v_p_diff', s: state.s, o: value }
          : undefined;
      }
      case 'v_p_diff': {
        if (value < 1 || value > 6) return undefined;
        return orientations[state.s][state.o].nbr[value][dirRev] === 0
          ? { step: 'done' }
          : undefined;
      }
      default:
        return undefined;
    }
  },
  accept: (state) => state.step === 'done',
}, shape);

const horizSpec = buildEdgeSpec('R', 'L');
const vertSpec = buildEdgeSpec('D', 'U');

// Distinct-hexomino NFA over [VQ_u, VR_u, VQ_v, VR_v]:
// Accepts iff (VQ_u, VR_u) and (VQ_v, VR_v) encode two different valid free shapes.
const diffShapeSpec = NFA.encodeSpec({
  startState: { step: 'u_q' },
  transition: (state, value) => {
    switch (state.step) {
      case 'u_q':
        return value >= 1 && value <= 3 ? { step: 'u_r', q: value } : undefined;
      case 'u_r': {
        const s = decodeShape(state.q, value);
        return s >= 0 ? { step: 'v_q', q: state.q, r: value } : undefined;
      }
      case 'v_q':
        if (value < 1 || value > 3) return undefined;
        return value === state.q
          ? { step: 'v_r_same_q', q: value, forbidR: state.r }
          : { step: 'v_r_diff_q', q: value };
      case 'v_r_same_q':
        return decodeShape(state.q, value) >= 0 && value !== state.forbidR
          ? { step: 'done' }
          : undefined;
      case 'v_r_diff_q':
        return decodeShape(state.q, value) >= 0 ? { step: 'done' } : undefined;
      default:
        return undefined;
    }
  },
  accept: (state) => state.step === 'done',
}, shape);

// Same-hexomino distinct-digit NFA over [VQ_u, VR_u, VQ_v, VR_v, u, v]:
// If (VQ_u, VR_u) === (VQ_v, VR_v), requires u !== v; otherwise accepts any digits 1..9.
const sameShapeDiffDigitSpec = NFA.encodeSpec({
  startState: { step: 'u_q' },
  transition: (state, value) => {
    switch (state.step) {
      case 'u_q':
        return value >= 1 && value <= 3 ? { step: 'u_r', q: value } : undefined;
      case 'u_r': {
        const s = decodeShape(state.q, value);
        return s >= 0 ? { step: 'v_q', q: state.q, r: value } : undefined;
      }
      case 'v_q':
        if (value < 1 || value > 3) return undefined;
        return value === state.q
          ? { step: 'v_r_same_q', q: value, r: state.r }
          : { step: 'v_r_diff_q', q: value };
      case 'v_r_same_q':
        if (decodeShape(state.q, value) < 0) return undefined;
        return value === state.r ? { step: 'd_u_same' } : { step: 'd_u_diff' };
      case 'v_r_diff_q':
        return decodeShape(state.q, value) >= 0 ? { step: 'd_u_diff' } : undefined;
      case 'd_u_same':
        return value >= 1 && value <= 9 ? { step: 'd_v_same', d: value } : undefined;
      case 'd_v_same':
        return value >= 1 && value <= 9 && value !== state.d ? { step: 'done' } : undefined;
      case 'd_u_diff':
        return value >= 1 && value <= 9 ? { step: 'd_v_diff' } : undefined;
      case 'd_v_diff':
        return value >= 1 && value <= 9 ? { step: 'done' } : undefined;
      default:
        return undefined;
    }
  },
  accept: (state) => state.step === 'done',
}, shape);

// Global shape-uniqueness NFA (one per free shape s in 0..34) over all 78 white cells as
// [VQ_1, VR_1, VP_1, VQ_2, VR_2, VP_2, ...]:
// Counts how many white cells are slot 1 (reading-order root) of free shape s, rejecting
// a second occurrence. Each hexomino has exactly one slot-1 cell, so at most one hexomino
// on the board may take free shape s.
const shapeUniqueCells = whiteCells.flatMap((c) => [shapeQ.at(c), shapeR.at(c), pos.at(c)]);
const shapeUniquenessConstraints = Array.from({ length: NUM_FREE_SHAPES }, (_, s) => {
  const targetQ = Math.floor(s / 12) + 1;
  const targetR = (s % 12) + 1;
  const spec = NFA.encodeSpec({
    startState: { step: 'q', seen: 0 },
    transition: (state, value) => {
      switch (state.step) {
        case 'q':
          return { step: 'r', seen: state.seen, match: value === targetQ ? 1 : 0 };
        case 'r':
          return {
            step: 'p',
            seen: state.seen,
            match: state.match && value === targetR ? 1 : 0,
          };
        case 'p': {
          if (state.match && value === 1) {
            return state.seen === 0 ? { step: 'q', seen: 1 } : undefined;
          }
          return { step: 'q', seen: state.seen };
        }
        default:
          return undefined;
      }
    },
    accept: (state) => state.step === 'q',
  }, shape);
  return new NFA(spec, `unique_s${s}`, ...shapeUniqueCells);
});

// Main-grid domain restriction (digits 1-9 on all 81 cells) and givens.
const mainGridDomains = [
  graph.makeReplicate(new Given('R1C1', 1, 2, 3, 4, 5, 6, 7, 8, 9)),
  ...GIVENS.map(([c, v]) => new Given(c, v)),
];

// Pin grey cells' overlay variables to a fixed sentinel outside VQ in 1..3.
const greyPins = GREY_CELLS.flatMap((c) => [
  new Given(shapeQ.at(c), 4),
  new Given(shapeR.at(c), 1),
  new Given(orient.at(c), 1),
  new Given(pos.at(c), 1),
]);

// Per-cell boundary constraints for white cells touching a grid edge, grey cell, or small white dot.
const cellBoundaryConstraints = whiteCells.flatMap((cell) => {
  const blocked = [];
  for (const [name, dr, dc] of DIRS) {
    const nbr = graph.step(cell, dr, dc);
    if (!nbr || greySet.has(nbr) || smallWhiteEdgeSet.has(edgeKey(cell, nbr))) {
      blocked.push(name);
    }
  }
  if (blocked.length === 0) return [];
  return [new NFA(
    getCellSpec(blocked),
    `cell_${blocked.join('')}`,
    shapeQ.at(cell),
    shapeR.at(cell),
    orient.at(cell),
    pos.at(cell)
  )];
});

// Adjacent-edge constraints on all non-wall white-white orthogonal pairs.
const edgeNfaConstraints = whiteCells.flatMap((u) => {
  const out = [];
  const right = graph.step(u, 0, 1);
  if (right && !greySet.has(right) && !smallWhiteEdgeSet.has(edgeKey(u, right))) {
    out.push(new NFA(
      horizSpec,
      'edge_H',
      shapeQ.at(u), shapeR.at(u), orient.at(u), pos.at(u),
      shapeQ.at(right), shapeR.at(right), orient.at(right), pos.at(right)
    ));
  }
  const down = graph.step(u, 1, 0);
  if (down && !greySet.has(down) && !smallWhiteEdgeSet.has(edgeKey(u, down))) {
    out.push(new NFA(
      vertSpec,
      'edge_V',
      shapeQ.at(u), shapeR.at(u), orient.at(u), pos.at(u),
      shapeQ.at(down), shapeR.at(down), orient.at(down), pos.at(down)
    ));
  }
  return out;
});

// Compute white-grid shortest-path distances to include every pair of white cells
// that can belong to the same 6-cell hexomino (distance <= 5) and is not already
// kept distinct by normal sudoku (same row, column, or 3x3 box).
const boxIndex = (cell) => {
  const { row, col } = parseCellId(cell);
  return Math.floor((row - 1) / 3) * 3 + Math.floor((col - 1) / 3);
};

const hexominoDistinctDigitConstraints = whiteCells.flatMap((u) => {
  const pu = parseCellId(u);
  const bu = boxIndex(u);
  const dist = new Map([[u, 0]]);
  const queue = [u];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = dist.get(cur);
    if (d === 5) continue;
    for (const [, dr, dc] of DIRS) {
      const nxt = graph.step(cur, dr, dc);
      if (!nxt || greySet.has(nxt) || smallWhiteEdgeSet.has(edgeKey(cur, nxt))) continue;
      if (!dist.has(nxt)) {
        dist.set(nxt, d + 1);
        queue.push(nxt);
      }
    }
  }
  const out = [];
  for (const v of dist.keys()) {
    const pv = parseCellId(v);
    if (pv.row <= pu.row || pv.col === pu.col || boxIndex(v) === bu) continue;
    out.push(new NFA(
      sameShapeDiffDigitSpec,
      'hex_diff',
      shapeQ.at(u), shapeR.at(u),
      shapeQ.at(v), shapeR.at(v),
      u, v
    ));
  }
  return out;
});

// Small white dots: consecutive digits and separate hexominoes (walls are also in cellBoundary).
const smallWhiteDotConstraints = SMALL_WHITE_DOTS.flatMap(([u, v]) => [
  new WhiteDot(u, v),
  new NFA(diffShapeSpec, 'diff_shape', shapeQ.at(u), shapeR.at(u), shapeQ.at(v), shapeR.at(v)),
]);

// Small black dots: 2:1 ratio and same hexomino.
const smallBlackDotConstraints = SMALL_BLACK_DOTS.flatMap(([u, v]) => [
  new BlackDot(u, v),
  new SameValues(2, shapeQ.at(u), shapeQ.at(v)),
  new SameValues(2, shapeR.at(u), shapeR.at(v)),
]);

const quadCells = (tl) => [
  tl,
  graph.step(tl, 0, 1),
  graph.step(tl, 1, 0),
  graph.step(tl, 1, 1),
];

// Large black dots: all 4 surrounding cells share the same hexomino.
const largeBlackDotConstraints = LARGE_BLACK_DOTS.flatMap((tl) => {
  const cells = quadCells(tl);
  return [
    new SameValues(4, ...shapeQ.at(cells)),
    new SameValues(4, ...shapeR.at(cells)),
  ];
});

// Large white dots: exactly 3 of the 4 surrounding cells share a hexomino,
// plus Quad digit requirements on the 4 numbered dots.
const largeWhiteDotConstraints = LARGE_WHITE_DOTS.flatMap(([tl, digits]) => {
  const cells = quadCells(tl);
  const threeOfFour = new Or(
    [0, 1, 2, 3].map((oddIdx) => {
      const odd = cells[oddIdx];
      const others = cells.filter((_, idx) => idx !== oddIdx);
      return new And([
        new SameValues(3, ...shapeQ.at(others)),
        new SameValues(3, ...shapeR.at(others)),
        new NFA(
          diffShapeSpec,
          'diff_shape',
          shapeQ.at(odd), shapeR.at(odd),
          shapeQ.at(others[0]), shapeR.at(others[0])
        ),
      ]);
    })
  );
  return digits.length > 0 ? [threeOfFour, new Quad(tl, ...digits)] : [threeOfFour];
});

return [
  shape,
  shapeQ.toVar('shapeQ'),
  shapeR.toVar('shapeR'),
  orient.toVar('orient'),
  pos.toVar('pos'),
  ...mainGridDomains,
  ...greyPins,
  ...cellBoundaryConstraints,
  ...edgeNfaConstraints,
  ...shapeUniquenessConstraints,
  ...hexominoDistinctDigitConstraints,
  ...smallWhiteDotConstraints,
  ...smallBlackDotConstraints,
  ...largeBlackDotConstraints,
  ...largeWhiteDotConstraints,
];
