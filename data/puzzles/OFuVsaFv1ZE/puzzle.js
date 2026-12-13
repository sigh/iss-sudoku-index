// Title: FUll Rankillers
// Author: Las4one
// Video: https://www.youtube.com/watch?v=OFuVsaFv1ZE
// Source: https://sudokupad.app/kh62gdjsgt

// Rules:
// - Normal 9x9 sudoku rules apply within the central 9x9 grid.
// - Full Rank: reading each row and column in both directions gives 36
//   nine-digit numbers; each active outside cell holds the ascending rank
//   (1..36) of its row or column read inward from that cell.
// - No-repeat cages (6 cages, no sums): digits 0..9 may not repeat within a
//   cage across interior cells and the decimal digits of outside ranks
//   (forbidding 11, 22, 33, shared digits such as 8 and 18, and two ranks
//   sharing 0 such as 10 and 20).

const shape = new Shape('9x9');
const geom = cellGeometry(shape);
const graph = cellGraph(shape);

const rows = graph.rows();
const cols = graph.columns();

// Directed 9-cell line for each outside clue token (T/B = col down/up, L/R = row right/left).
const lineFor = (token) => {
  const dir = token[0];
  const idx = Number(token.slice(1)) - 1;
  if (dir === 'T') return cols[idx];
  if (dir === 'B') return cols[idx].slice().reverse();
  if (dir === 'L') return rows[idx];
  return rows[idx].slice().reverse();
};

// Drawn no-total cages mapped to central 9x9 coordinates and yellow-shaded outside rank clues.
const CAGES = [
  {
    name: 'A',
    outside: ['T1', 'T2', 'T3'],
    inside: ['R1C2', 'R2C2', 'R2C3', 'R3C2', 'R4C2'],
  },
  {
    name: 'B',
    outside: ['R2', 'R3', 'R4'],
    inside: ['R2C8', 'R3C8', 'R3C9', 'R4C8', 'R4C9'],
  },
  {
    name: 'C',
    outside: ['L5'],
    inside: [],
  },
  {
    name: 'D',
    outside: ['L9', 'B1', 'B2', 'B3', 'B4'],
    inside: ['R9C1', 'R9C2'],
  },
  {
    name: 'E',
    outside: ['B5', 'B6', 'B7'],
    inside: ['R8C4', 'R9C3', 'R9C4', 'R9C5'],
  },
  {
    name: 'F',
    outside: ['R8', 'R9', 'B8'],
    inside: ['R8C6', 'R9C6', 'R9C7', 'R9C8', 'R9C9'],
  },
];

// In any 9x9 sudoku, all 36 directed row/column numbers are strictly distinct
// and exactly 4 start with each digit d in 1..9 (one per side). Thus a line's
// rank is 4 * (d - 1) + k, where d is its first grid cell and k in 1..4 is its
// offset within that 4-line block, stored in VO1..VO18.
const outsideList = CAGES.flatMap((cage) => cage.outside);
const offsetVar = new Var('O', 'outside rank offsets', outsideList.length);
const offsetOf = Object.fromEntries(
  outsideList.map((token, i) => [token, offsetVar.cell(i + 1)]),
);
const offsetDomains = cellGraph('2x9').makeOverlay('VO')
  .makeReplicate(new Given(offsetVar.cell(1), 1, 2, 3, 4));

// Decimal digits of rank r = 4 * (d - 1) + k, or null for repeated-digit ranks 11, 22, 33.
const rankDigits = (d, k) => {
  const r = 4 * (d - 1) + k;
  if (r < 10) return [r];
  const tens = Math.floor(r / 10);
  const ones = r % 10;
  return tens === ones ? null : [tens, ones];
};

const disjoint = (a, b) => !a.some((x) => b.includes(x));

// Full Rank binding: each outside cell's (firstDigit, offset) selects the exact
// rank r in 1..36 enforced by FullRank (which also fixes firstDigit = ceil(r / 4)).
const fullRankBindings = outsideList.map((token) => {
  const line = lineFor(token);
  const offsetCell = offsetOf[token];
  const branches = [];
  for (let r = 1; r <= 36; r++) {
    branches.push(new And([
      new Given(offsetCell, ((r - 1) % 4) + 1),
      FullRank.fromCells(r, line, geom),
    ]));
  }
  return new Or(branches);
});

// Pair predicate for single-cell outside cage (L5): forbids 11, 22, 33.
const validOutsideRankKey = Pair.fnToKey(
  (d, k) => k <= 4 && rankDigits(d, k) !== null,
  shape,
);

// NFA over [firstDigit, offset, ...insideCells]: rejects 11/22/33 and checks
// that no listed interior cell equals any decimal digit of rank(d, k).
// State phase 'd' -> 'k' -> 'in' (carries the 1 or 2 rank digits, b = -1 if single-digit).
const outsideVsInsideSpec = NFA.encodeSpec({
  startState: { phase: 'd' },
  transition: (s, v) => {
    if (s.phase === 'd') return { phase: 'k', d: v };
    if (s.phase === 'k') {
      if (v > 4) return undefined;
      const digs = rankDigits(s.d, v);
      if (!digs) return undefined;
      return { phase: 'in', a: digs[0], b: digs.length > 1 ? digs[1] : -1 };
    }
    if (v === s.a || v === s.b) return undefined;
    return s;
  },
  accept: (s) => s.phase === 'in',
}, shape);

// Same as outsideVsInsideSpec when firstDigit itself is an interior cell of the
// same cage, avoiding duplicate cell IDs by also rejecting d in rankDigits(d, k).
const outsideVsInsideSelfSpec = NFA.encodeSpec({
  startState: { phase: 'd' },
  transition: (s, v) => {
    if (s.phase === 'd') return { phase: 'k', d: v };
    if (s.phase === 'k') {
      if (v > 4) return undefined;
      const digs = rankDigits(s.d, v);
      if (!digs || digs.includes(s.d)) return undefined;
      return { phase: 'in', a: digs[0], b: digs.length > 1 ? digs[1] : -1 };
    }
    if (v === s.a || v === s.b) return undefined;
    return s;
  },
  accept: (s) => s.phase === 'in',
}, shape);

// NFA over [d1, k1, d2, k2] for two outside clues in one cage with distinct first cells:
// accepts iff both ranks are valid (not 11/22/33) and their decimal digit sets (including 0) are disjoint.
const outsidePairDiffFirstSpec = NFA.encodeSpec({
  startState: { phase: 'd1' },
  transition: (s, v) => {
    if (s.phase === 'd1') return { phase: 'k1', d1: v };
    if (s.phase === 'k1') {
      if (v > 4) return undefined;
      const digs = rankDigits(s.d1, v);
      if (!digs) return undefined;
      return { phase: 'd2', a1: digs[0], b1: digs.length > 1 ? digs[1] : -1 };
    }
    if (s.phase === 'd2') return { phase: 'k2', a1: s.a1, b1: s.b1, d2: v };
    if (s.phase === 'k2') {
      if (v > 4) return undefined;
      const digs = rankDigits(s.d2, v);
      if (!digs) return undefined;
      const d1 = s.b1 >= 0 ? [s.a1, s.b1] : [s.a1];
      return disjoint(d1, digs) ? { phase: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: (s) => s.phase === 'ok',
}, shape);

// NFA over [d, k1, k2] for two outside clues in one cage sharing their first cell (L9 & B1 at R9C1).
const outsidePairSameFirstSpec = NFA.encodeSpec({
  startState: { phase: 'd' },
  transition: (s, v) => {
    if (s.phase === 'd') return { phase: 'k1', d: v };
    if (s.phase === 'k1') {
      if (v > 4) return undefined;
      const digs = rankDigits(s.d, v);
      if (!digs) return undefined;
      return { phase: 'k2', d: s.d, a1: digs[0], b1: digs.length > 1 ? digs[1] : -1 };
    }
    if (s.phase === 'k2') {
      if (v > 4) return undefined;
      const digs = rankDigits(s.d, v);
      if (!digs) return undefined;
      const d1 = s.b1 >= 0 ? [s.a1, s.b1] : [s.a1];
      return disjoint(d1, digs) ? { phase: 'ok' } : undefined;
    }
    return undefined;
  },
  accept: (s) => s.phase === 'ok',
}, shape);

// Cage digit-non-repetition: interior AllDifferent + outside-vs-interior + outside-vs-outside.
const cageInteriorAllDiff = CAGES
  .filter((cage) => cage.inside.length >= 2)
  .map((cage) => new AllDifferent(...cage.inside));

const cageOutsideVsInside = CAGES.flatMap((cage) =>
  cage.outside.map((token) => {
    const firstCell = lineFor(token)[0];
    const offsetCell = offsetOf[token];
    if (cage.inside.length === 0) {
      return new Pair(validOutsideRankKey, `cage ${cage.name} valid rank`, firstCell, offsetCell);
    }
    const includesFirst = cage.inside.includes(firstCell);
    const otherInside = includesFirst
      ? cage.inside.filter((c) => c !== firstCell)
      : cage.inside;
    return new NFA(
      includesFirst ? outsideVsInsideSelfSpec : outsideVsInsideSpec,
      `cage ${cage.name} ${token} vs interior`,
      firstCell,
      offsetCell,
      ...otherInside,
    );
  }),
);

const cageOutsidePairs = CAGES.flatMap((cage) =>
  cage.outside.flatMap((t1, i) =>
    cage.outside.slice(i + 1).map((t2) => {
      const f1 = lineFor(t1)[0];
      const f2 = lineFor(t2)[0];
      const o1 = offsetOf[t1];
      const o2 = offsetOf[t2];
      if (f1 === f2) {
        return new NFA(
          outsidePairSameFirstSpec,
          `cage ${cage.name} ${t1} vs ${t2}`,
          f1,
          o1,
          o2,
        );
      }
      return new NFA(
        outsidePairDiffFirstSpec,
        `cage ${cage.name} ${t1} vs ${t2}`,
        f1,
        o1,
        f2,
        o2,
      );
    }),
  ),
);

return [
  shape,
  offsetVar,
  offsetDomains,
  ...fullRankBindings,
  ...cageInteriorAllDiff,
  ...cageOutsideVsInside,
  ...cageOutsidePairs,
];
