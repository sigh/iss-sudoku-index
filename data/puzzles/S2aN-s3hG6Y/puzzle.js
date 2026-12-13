// Title: Airlocks
// Author: Gliperal
// Video: https://www.youtube.com/watch?v=S2aN-s3hG6Y
// Source: https://test.crackingthecryptic.com/sudoku/7tPnB8m9m3

// Rules: Divide the 11x15 grid into pentominoes (orthogonally connected 5-cell
// regions). Cells on either side of a given interior border must belong to
// different pentominoes. Two pentominoes of the same shape (including rotations
// and reflections) cannot share an edge.
//
// Encoding: Each board cell holds its pentomino's free shape S in 1..12
// (1=F, 2=I, 3=L, 4=N, 5=P, 6=T, 7=U, 8=V, 9=W, 10=X, 11=Y, 12=Z). Two parallel
// overlays hold the orientation index O (VO, 1..8) and reading-order cell index
// P within that oriented pentomino (VP, 1..5). Every valid pentomino tiling
// maps one-to-one to (S, O, P).

const ROWS = 11;
const COLS = 15;
const shape = new Shape('11x15', '1-12', 'Raw');
const graph = cellGraph(shape);
const vo = graph.makeOverlay('VO');
const vp = graph.makeOverlay('VP');

// Drawn interior horizontal borders: [r, c] separates (r, c) and (r+1, c).
const H_WALLS = [
  [1, 7],
  [2, 4], [2, 5], [2, 6], [2, 8], [2, 9], [2, 10], [2, 11], [2, 12],
  [4, 2], [4, 3], [4, 4], [4, 7], [4, 8], [4, 9], [4, 10], [4, 11], [4, 12], [4, 13], [4, 14],
  [5, 4], [5, 15],
  [6, 2], [6, 13], [6, 14],
  [7, 8], [7, 9], [7, 10], [7, 12],
  [8, 4], [8, 6], [8, 7],
  [9, 4], [9, 5], [9, 8], [9, 10], [9, 11], [9, 12],
  [10, 10],
];

// Drawn interior vertical borders: [r, c] separates (r, c) and (r, c+1).
const V_WALLS = [
  [2, 3], [2, 6], [2, 7],
  [3, 3], [3, 7], [3, 12],
  [4, 1], [4, 3],
  [5, 4], [5, 13],
  [6, 3], [6, 4], [6, 13],
  [7, 7], [7, 10], [7, 12],
  [8, 3], [8, 4], [8, 7], [8, 12],
  [9, 4], [9, 5], [9, 7], [9, 12],
  [11, 2], [11, 4], [11, 6],
];

// Canonical coordinates of the 12 free pentominoes (1=F..12=Z).
const BASE_SHAPES = [
  [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]], // 1: F
  [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], // 2: I
  [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]], // 3: L
  [[0, 1], [1, 0], [1, 1], [2, 0], [3, 0]], // 4: N
  [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]], // 5: P
  [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]], // 6: T
  [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]], // 7: U
  [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], // 8: V
  [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]], // 9: W
  [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], // 10: X
  [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]], // 11: Y
  [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]], // 12: Z
];

const DIRS = [
  ['U', -1, 0],
  ['D', 1, 0],
  ['L', 0, -1],
  ['R', 0, 1],
];

// Generate all 63 distinct oriented pentominoes and their internal step table:
// stepTable[s][o][p][dir] is the neighbour cell index (1..5) within (s, o), or 0
// when stepping in dir exits the pentomino.
const stepTable = [null, ...BASE_SHAPES.map(base => {
  const seen = new Set();
  const oList = [null];
  for (let flip = 0; flip < 2; flip++) {
    for (let rot = 0; rot < 4; rot++) {
      let pts = base.map(([r, c]) => (flip ? [r, -c] : [r, c]));
      for (let k = 0; k < rot; k++) pts = pts.map(([r, c]) => [c, -r]);
      const minR = Math.min(...pts.map(([r]) => r));
      const minC = Math.min(...pts.map(([, c]) => c));
      pts = pts
        .map(([r, c]) => [r - minR, c - minC])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const key = pts.map(([r, c]) => `${r},${c}`).join(';');
      if (seen.has(key)) continue;
      seen.add(key);
      const posMap = new Map(pts.map(([r, c], idx) => [`${r},${c}`, idx + 1]));
      oList.push([null, ...pts.map(([r, c]) => Object.fromEntries(
        DIRS.map(([dName, dr, dc]) => [dName, posMap.get(`${r + dr},${c + dc}`) || 0])
      ))]);
    }
  }
  return oList;
})];

const numOrient = s => stepTable[s].length - 1;

// 6-cell NFA over [S(u), O(u), P(u), S(v), O(v), P(v)] for an unblocked edge
// from u to v in direction dir (reverse opp).
// States:
// - start -> u_s -> u_so: read u's (S, O, P).
// - in_s -> in_o -> in_p -> done: internal step; v must match (S, O, nextP).
// - out_s -> out_o -> out_p -> done: external step; v must have S(v) !== S(u)
//   and must not step back into u along opp.
const makeEdgeSpec = (dir, opp) => NFA.encodeSpec({
  startState: { phase: 'start' },
  transition: (st, val) => {
    switch (st.phase) {
      case 'start':
        return { phase: 'u_s', s: val };
      case 'u_s':
        return val <= numOrient(st.s) ? { phase: 'u_so', s: st.s, o: val } : undefined;
      case 'u_so': {
        if (val > 5) return undefined;
        const nxt = stepTable[st.s][st.o][val][dir];
        return nxt > 0
          ? { phase: 'in_s', s: st.s, o: st.o, p: nxt }
          : { phase: 'out_s', forbidS: st.s };
      }
      case 'in_s':
        return val === st.s ? { phase: 'in_o', o: st.o, p: st.p } : undefined;
      case 'in_o':
        return val === st.o ? { phase: 'in_p', p: st.p } : undefined;
      case 'in_p':
        return val === st.p ? { phase: 'done' } : undefined;
      case 'out_s':
        return val !== st.forbidS ? { phase: 'out_o', s: val } : undefined;
      case 'out_o':
        return val <= numOrient(st.s) ? { phase: 'out_p', s: st.s, o: val } : undefined;
      case 'out_p':
        return val <= 5 && stepTable[st.s][st.o][val][opp] === 0 ? { phase: 'done' } : undefined;
      default:
        return undefined;
    }
  },
  accept: st => st.phase === 'done',
}, shape);

// 3-cell NFA over [S(u), O(u), P(u)] forbidding internal steps into directions
// blocked by the grid boundary or a given border (bitmask: U=1, D=2, L=4, R=8).
const makeMaskSpec = mask => NFA.encodeSpec({
  startState: { phase: 'start' },
  transition: (st, val) => {
    switch (st.phase) {
      case 'start':
        return { phase: 's', s: val };
      case 's':
        return val <= numOrient(st.s) ? { phase: 'so', s: st.s, o: val } : undefined;
      case 'so': {
        if (val > 5) return undefined;
        const entry = stepTable[st.s][st.o][val];
        if ((mask & 1) && entry.U !== 0) return undefined;
        if ((mask & 2) && entry.D !== 0) return undefined;
        if ((mask & 4) && entry.L !== 0) return undefined;
        if ((mask & 8) && entry.R !== 0) return undefined;
        return { phase: 'done' };
      }
      default:
        return undefined;
    }
  },
  accept: st => st.phase === 'done',
}, shape);

const hWallSet = new Set(H_WALLS.map(([r, c]) => `${r},${c}`));
const vWallSet = new Set(V_WALLS.map(([r, c]) => `${r},${c}`));
const horizSpec = makeEdgeSpec('R', 'L');
const vertSpec = makeEdgeSpec('D', 'U');
const maskSpecs = new Map();
const getMaskSpec = mask => {
  if (!maskSpecs.has(mask)) maskSpecs.set(mask, makeMaskSpec(mask));
  return maskSpecs.get(mask);
};

const allCoords = Array.from({ length: ROWS }, (_, ri) =>
  Array.from({ length: COLS }, (_, ci) => [ri + 1, ci + 1])
).flat();

const cellMaskConstraints = allCoords.flatMap(([r, c]) => {
  let mask = 0;
  if (r === 1 || hWallSet.has(`${r - 1},${c}`)) mask |= 1;
  if (r === ROWS || hWallSet.has(`${r},${c}`)) mask |= 2;
  if (c === 1 || vWallSet.has(`${r},${c - 1}`)) mask |= 4;
  if (c === COLS || vWallSet.has(`${r},${c}`)) mask |= 8;
  if (mask === 0) return [];
  const u = makeCellId(r, c);
  return [new NFA(getMaskSpec(mask), `mask_${mask}`, u, vo.at(u), vp.at(u))];
});

// Across a given border, the two cells belong to different pentominoes, so
// they also cannot share a free pentomino shape.
const wallDiffs = [
  ...H_WALLS.map(([r, c]) => new AllDifferent(makeCellId(r, c), makeCellId(r + 1, c))),
  ...V_WALLS.map(([r, c]) => new AllDifferent(makeCellId(r, c), makeCellId(r, c + 1))),
];

const edgeConstraints = allCoords.flatMap(([r, c]) => {
  const u = makeCellId(r, c);
  const res = [];
  if (c < COLS && !vWallSet.has(`${r},${c}`)) {
    const v = makeCellId(r, c + 1);
    res.push(new NFA(horizSpec, 'edge_H', u, vo.at(u), vp.at(u), v, vo.at(v), vp.at(v)));
  }
  if (r < ROWS && !hWallSet.has(`${r},${c}`)) {
    const v = makeCellId(r + 1, c);
    res.push(new NFA(vertSpec, 'edge_V', u, vo.at(u), vp.at(u), v, vo.at(v), vp.at(v)));
  }
  return res;
});

return [
  shape,
  vo.toVar('orient'),
  vp.toVar('pos'),
  vo.makeReplicate(new Given(vo.at('R1C1'), 1, 2, 3, 4, 5, 6, 7, 8)),
  vp.makeReplicate(new Given(vp.at('R1C1'), 1, 2, 3, 4, 5)),
  ...cellMaskConstraints,
  ...wallDiffs,
  ...edgeConstraints,
];
