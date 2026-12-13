// Title: Chess-doku
// Author: masetab
// Video: https://www.youtube.com/watch?v=cAj0gZA5ccE
// Source: https://sudokupad.app/p4f84nlzhv

// Encoded rules:
// - Normal 8x8 sudoku rules (digits 1-8, standard 2x4 boxes) with two givens.
// - White Kropki dots separate consecutive digits (no negative constraint).
// - Each of the 22 circled cells holds a chess piece on the 8x8 chessboard
//   (R1..R8 = ranks 8..1, C1..C8 = files A..H; White moves up toward R1).
// - Each present (colour, piece type) is assigned a unique digit, with all
//   White pieces lower than all Black pieces and P < N < B < R < Q < K within
//   each colour; unused digits carry no piece.
// - Static chess legality & no-promotion invariants: exactly one King per
//   colour, identical material counts per piece type, ceilings (P<=8, N<=2,
//   B<=2 with <=1 light-squared and <=1 dark-squared per colour, R<=2, Q<=1),
//   and no pawns on ranks 1 or 8.
// - No piece currently attacks any opposite-colour piece (over the fixed
//   22-circle occupancy, including sliding-piece occlusion).
//
// Omitted rules (outside ISS's propagator model):
// - "It is White to move, and White has a checkmate in one."
// - Retrograde reachability from the starting position ("The chess position is
//   legal" and "No pawn promotions have occurred" beyond their static
//   invariants above).

const WP = 1, WN = 2, WB = 3, WR = 4, WQ = 5, WK = 6;
const BP = 7, BN = 8, BB = 9, BR = 10, BQ = 11, BK = 12;
const UNUSED = 13;

// Widen value range to 13 so auxiliary Vars can carry the 12 piece-colour
// codes plus UNUSED (13); grid cells are restricted back to 1..8.
const shape = new Shape('8x8', 13);
const graph = cellGraph(shape);
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8];
const ALL_PIECES = [WP, WN, WB, WR, WQ, WK, BP, BN, BB, BR, BQ, BK];
const NON_PAWN_PIECES = [WN, WB, WR, WQ, WK, BN, BB, BR, BQ, BK];

// Drawn givens (both on circled cells).
const givens = [
  new Given('R1C1', 8),
  new Given('R2C8', 7),
];

// Drawn white Kropki dots (5 edges).
const whiteDots = [
  ['R1C5', 'R1C6'],
  ['R4C6', 'R5C6'],
  ['R5C6', 'R6C6'],
  ['R5C7', 'R6C7'],
  ['R5C7', 'R5C8'],
].map(([a, b]) => new WhiteDot(a, b));

// Drawn circled cells (22 total: 15 on light squares, 7 on dark squares),
// listed in row-major order.
const circledCells = [
  'R1C1', 'R1C3', 'R1C4',
  'R2C2', 'R2C3', 'R2C8',
  'R3C5', 'R3C7', 'R3C8',
  'R4C1', 'R4C2', 'R4C4',
  'R5C1', 'R5C4',
  'R6C1', 'R6C6', 'R6C8',
  'R7C3', 'R7C5', 'R7C6', 'R7C7',
  'R8C2',
];
const circledSet = new Set(circledCells);
const circledCoords = circledCells.map(cell => parseCellId(cell));

// VD1..VD8 map each digit 1..8 to its piece-colour code (1..12) or UNUSED (13).
const digitPieceVar = new Var('D', 'digit to piece code', 8);
const vdCells = DIGITS.map(d => digitPieceVar.cell(d));

// VP1..VP22 hold the piece-colour code (1..12) sitting on each circled cell.
const pieceVar = new Var('P', 'piece at circled cell', circledCells.length);
const vpCells = circledCells.map((_, i) => pieceVar.cell(i + 1));
const vpLocator = cellGraph('1x22').makeOverlay('VP');

// Restrict grid cells to 1..8 and circled piece Vars to 1..12 (excluding pawns
// on rank 8 = R1 and rank 1 = R8).
const gridDomain = graph.makeReplicate(new Given('R1C1', ...DIGITS));
const vpDomain = vpLocator.makeReplicate(new Given('VP1', ...ALL_PIECES));
const noEdgePawns = circledCoords.flatMap(({ row }, i) => (
  row === 1 || row === 8 ? [new Given(vpCells[i], ...NON_PAWN_PIECES)] : []
));

// State: lastUsed (0..12) = highest piece code seen so far among used digits.
// Enforces that all non-UNUSED entries in VD1..VD8 are strictly increasing
// (unique digit per piece, White 1..6 < Black 7..12, and P < N < B < R < Q < K).
const hierarchySpec = NFA.encodeSpec({
  startState: 0,
  transition: (lastUsed, v) => {
    if (v === UNUSED) return lastUsed;
    return v > lastUsed ? v : undefined;
  },
  accept: () => true,
}, shape);
const hierarchyConstraint = new NFA(hierarchySpec, 'piece hierarchy', vdCells);

// State for digit d: 'head' reads VD[d], then scans the 22 circled cells.
// 'absent' rejects if d appears; 'present' requires d to appear at least once.
// Pins VD[d] = UNUSED iff digit d never appears on a circled cell.
const digitPresenceConstraints = DIGITS.map(d => {
  const spec = NFA.encodeSpec({
    startState: { phase: 'head' },
    transition: (state, v) => {
      if (state.phase === 'head') {
        return v === UNUSED
          ? { phase: 'absent' }
          : { phase: 'present', seen: false };
      }
      if (state.phase === 'absent') {
        return v === d ? undefined : state;
      }
      return { phase: 'present', seen: state.seen || v === d };
    },
    accept: state => state.phase === 'absent' || (state.phase === 'present' && state.seen),
  }, shape);
  return new NFA(spec, `digit ${d} presence`, [digitPieceVar.cell(d), ...circledCells]);
});

// Link each circled cell's digit to its piece code via VD1..VD8.
const pieceLinks = circledCells.map((cell, i) => new Or(
  DIGITS.map(d => new And([
    new Given(cell, d),
    new SameValues(2, vpCells[i], digitPieceVar.cell(d)),
  ])),
));

// Equal White/Black material and no-promotion count ceilings.
// Kings: exactly 1 White King (6) and 1 Black King (12).
const kingCount = new ContainExact(`${WK}_${BK}`, ...vpCells);

// State { w, b }: running counts of (wCode, bCode) over VP1..VP22, rejecting
// above maxCount and accepting only when w === b.
const makeMaterialEqualNFA = (label, wCode, bCode, maxCount) => {
  const spec = NFA.encodeSpec({
    startState: { w: 0, b: 0 },
    transition: ({ w, b }, v) => {
      if (v === wCode) return w < maxCount ? { w: w + 1, b } : undefined;
      if (v === bCode) return b < maxCount ? { w, b: b + 1 } : undefined;
      return { w, b };
    },
    accept: ({ w, b }) => w === b,
  }, shape);
  return new NFA(spec, label, vpCells);
};

const materialConstraints = [
  kingCount,
  makeMaterialEqualNFA('equal queens', WQ, BQ, 1),
  makeMaterialEqualNFA('equal rooks', WR, BR, 2),
  makeMaterialEqualNFA('equal bishops', WB, BB, 2),
  makeMaterialEqualNFA('equal knights', WN, BN, 2),
  makeMaterialEqualNFA('equal pawns', WP, BP, 8),
];

// No pawn promotions => at most one light-squared and one dark-squared bishop
// per colour. State { wb, bb } counts bishops of each colour on one square parity.
const bishopParitySpec = NFA.encodeSpec({
  startState: { wb: 0, bb: 0 },
  transition: ({ wb, bb }, v) => {
    if (v === WB) return wb < 1 ? { wb: 1, bb } : undefined;
    if (v === BB) return bb < 1 ? { wb, bb: 1 } : undefined;
    return { wb, bb };
  },
  accept: () => true,
}, shape);
const lightVpCells = vpCells.filter((_, i) => (circledCoords[i].row + circledCoords[i].col) % 2 === 0);
const darkVpCells = vpCells.filter((_, i) => (circledCoords[i].row + circledCoords[i].col) % 2 === 1);
const bishopColorConstraints = [
  new NFA(bishopParitySpec, 'light bishops', lightVpCells),
  new NFA(bishopParitySpec, 'dark bishops', darkVpCells),
];

// Fixed-geometry occlusion check between two circled squares.
const isClearLine = (r1, c1, r2, c2) => {
  const dr = r2 - r1;
  const dc = c2 - c1;
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return false;
  const stepR = Math.sign(dr);
  const stepC = Math.sign(dc);
  for (let r = r1 + stepR, c = c1 + stepC; r !== r2 || c !== c2; r += stepR, c += stepC) {
    if (circledSet.has(makeCellId(r, c))) return false;
  }
  return true;
};

// True iff piece `code` at (r1, c1) attacks (r2, c2) given clearLine.
const attacks = (code, r1, c1, r2, c2, clearLine) => {
  const dr = r2 - r1;
  const dc = c2 - c1;
  const adr = Math.abs(dr);
  const adc = Math.abs(dc);
  switch (code) {
    case WP: return dr === -1 && adc === 1;
    case BP: return dr === 1 && adc === 1;
    case WN:
    case BN: return (adr === 1 && adc === 2) || (adr === 2 && adc === 1);
    case WB:
    case BB: return adr === adc && clearLine;
    case WR:
    case BR: return (dr === 0 || dc === 0) && clearLine;
    case WQ:
    case BQ: return (dr === 0 || dc === 0 || adr === adc) && clearLine;
    case WK:
    case BK: return Math.max(adr, adc) === 1;
    default: return false;
  }
};

// Predicate: opposite-colour pieces at circled squares i and j may not attack
// each other in either direction (same-colour pairs are always allowed).
const noAttackKeyCache = new Map();
const noAttackConstraints = circledCoords.flatMap(({ row: r1, col: c1 }, i) => (
  circledCoords.slice(i + 1).flatMap(({ row: r2, col: c2 }, offset) => {
    const j = i + 1 + offset;
    const clear = isClearLine(r1, c1, r2, c2);
    const pred = (a, b) => {
      if (a === UNUSED || b === UNUSED) return false;
      if ((a <= WK) === (b <= WK)) return true;
      return !attacks(a, r1, c1, r2, c2, clear) && !attacks(b, r2, c2, r1, c1, clear);
    };
    const anyForbidden = ALL_PIECES.some(a => ALL_PIECES.some(b => !pred(a, b)));
    if (!anyForbidden) return [];
    const dr = r2 - r1;
    const dc = c2 - c1;
    const sig = `${Math.abs(dr) === 1 && Math.abs(dc) === 1 ? `ad_${Math.sign(dr)}` : ''}`
      + `${(Math.abs(dr) === 1 && dc === 0) || (dr === 0 && Math.abs(dc) === 1) ? 'ao' : ''}`
      + `${clear && (dr === 0 || dc === 0) ? 'o' : ''}`
      + `${clear && Math.abs(dr) === Math.abs(dc) ? 'd' : ''}`
      + `${(Math.abs(dr) === 1 && Math.abs(dc) === 2) || (Math.abs(dr) === 2 && Math.abs(dc) === 1) ? 'n' : ''}`;
    if (!noAttackKeyCache.has(sig)) {
      noAttackKeyCache.set(sig, Pair.fnToKey(pred, shape));
    }
    return [new Pair(noAttackKeyCache.get(sig), 'no opposite attack', vpCells[i], vpCells[j])];
  })
));

return [
  shape,
  digitPieceVar,
  pieceVar,
  gridDomain,
  vpDomain,
  ...givens,
  ...whiteDots,
  ...noEdgePawns,
  hierarchyConstraint,
  ...digitPresenceConstraints,
  ...pieceLinks,
  ...materialConstraints,
  ...bishopColorConstraints,
  ...noAttackConstraints,
];
