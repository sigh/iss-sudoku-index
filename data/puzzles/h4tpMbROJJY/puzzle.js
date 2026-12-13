// Title: StarCraft Battle Sudoku
// Author: Alice
// Video: https://www.youtube.com/watch?v=h4tpMbROJJY
// Source: https://cracking-the-cryptic.web.app/sudoku/3MB4bh3GMH

// Rules (from the video rules panel):
// - Standard 9x9 Sudoku.
// - Factions: 1/2/3 = Zerg (Z), 4/5/6 = Terran (T), 7/8/9 = Protoss (P).
//   Pre-marked cells restrict their digit to the named faction band.
// - Zerg (The Swarm): all Zerg cells form a single 8-connected (orthogonal and
//   diagonal) component.
// - Terran (Regular Bunkers): each orthogonally connected component of Terran
//   cells is a rectangle (may share corners, not sides; 1x1 is valid).
// - Protoss (Additional Pylons): each 9-cell (pylon) projects power rays in all
//   8 orthogonal and diagonal directions, blocked by non-Protoss cells; every
//   Protoss cell must be powered by a pylon (a 9 powers itself, as shown by the
//   isolated 9 in the video's valid example).

const shape = new Shape('9x9');
const board = cellGraph('9x9');

// 16 printed givens from the grid.
const GIVENS = [
  ['R1C1', 8], ['R1C7', 2],
  ['R2C5', 7],
  ['R3C2', 3], ['R3C4', 5], ['R3C8', 6],
  ['R4C2', 4], ['R4C4', 1], ['R4C9', 2],
  ['R5C3', 8], ['R5C9', 9],
  ['R7C8', 5],
  ['R8C6', 1],
  ['R9C3', 4], ['R9C4', 9], ['R9C9', 7],
];

// 13 faction-shaded cells matching the bottom legend (Z=1,2,3; T=4,5,6; P=7,8,9).
const ZERG_CELLS = ['R2C6', 'R6C1', 'R7C2', 'R8C9'];
const TERRAN_CELLS = ['R1C3', 'R4C6', 'R5C2', 'R5C5', 'R6C8', 'R7C6'];
const PROTOSS_CELLS = ['R1C8', 'R5C6', 'R7C1'];

const factionRestrictions = [
  ...ZERG_CELLS.map(cell => new Given(cell, 1, 2, 3)),
  ...TERRAN_CELLS.map(cell => new Given(cell, 4, 5, 6)),
  ...PROTOSS_CELLS.map(cell => new Given(cell, 7, 8, 9)),
];

// Zerg (king-move connectivity): 17x9 doubled-row overlay VZ (1 = active, 2 = off).
// Odd rows 2r-1 mirror board row r (1 iff digit in 1..3). Even rows 2r are bridge
// cells set to 1 iff either odd neighbour above or below is 1. Orthogonal
// connectivity on VZ is then equivalent to 8-connectivity on the 9x9 board,
// and VZ is uniquely determined by the board digits.
const zerg = cellGraph('17x9').makeOverlay('VZ');
const zergTieKey = Pair.fnToKey((digit, flag) => (digit <= 3 ? flag === 1 : flag === 2), shape);
const zergTies = board.rows().flatMap((boardRow, rowIdx) => {
  const zergRow = zerg.row(2 * rowIdx + 1);
  return boardRow.map((cell, colIdx) => new Pair(zergTieKey, 'zergTie', cell, zergRow[colIdx]));
});
const zergBridgeStarts = board.rows().slice(0, -1).flatMap((_, rowIdx) => zerg.row(2 * rowIdx + 1));
// Bridge triple [above, bridge, below]: bridge is 1 iff above=1 or below=1, else 2.
const zergBridges = zerg.makeReplicate(
  new Regex('(11[12]|211|222)', zerg.row(1)[0], zerg.row(2)[0], zerg.row(3)[0]),
  zergBridgeStarts,
);

// Terran (orthogonal components are rectangles): an orthogonal component of a
// grid subset is a rectangle iff no 2x2 block contains exactly 3 cells of it.
// State is the count (0..4) of Terran (4|5|6) cells seen in the 2x2 block.
const terranRectSpec = NFA.encodeSpec({
  startState: 0,
  transition: (count, v) => count + (v >= 4 && v <= 6 ? 1 : 0),
  accept: (count) => count !== 3,
  maxDepth: 4,
}, shape);
const blockTopLefts = board.cells().filter(cell => board.block(cell, 2, 2));
const terranRectangles = board.makeReplicate(
  new NFA(terranRectSpec, 'terranRect', ...board.block('R1C1', 2, 2)),
  blockTopLefts,
);

// Protoss (every 7/8/9 cell powered by a 9 along an unblocked 8-way Protoss ray):
// Multi-segment NFA over [origin], ...rays (each ray ordered outward from origin).
// States:
// - START: before reading origin; 1..6 or 9 jump to POWERED, 7/8 enter OPEN.
// - POWERED: accepting sink (non-Protoss, self-powered 9, or ray reached a 9).
// - OPEN: scanning an unblocked ray; 9 -> POWERED, 7/8 -> OPEN, 1..6 -> BLOCKED.
// - BLOCKED: current ray hit a non-Protoss blocker; reset to OPEN at SEGMENT_BREAK.
const KING_DIRS = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];
const protossPylonSpec = NFA.encodeSpec({
  startState: 'START',
  transition: (state, v) => {
    if (v === SEGMENT_BREAK) {
      if (state === 'START') return undefined;
      return state === 'POWERED' ? 'POWERED' : 'OPEN';
    }
    if (state === 'START') return (v <= 6 || v === 9) ? 'POWERED' : 'OPEN';
    if (state === 'POWERED') return 'POWERED';
    if (state === 'OPEN') {
      if (v === 9) return 'POWERED';
      return (v === 7 || v === 8) ? 'OPEN' : 'BLOCKED';
    }
    return 'BLOCKED';
  },
  accept: (state) => state === 'POWERED',
}, shape, { multiSegment: true });
const protossPylons = board.cells().map(cell => {
  const rays = KING_DIRS
    .map(([dr, dc]) => board.ray(cell, dr, dc).slice(1))
    .filter(ray => ray.length > 0);
  return new NFA(protossPylonSpec, 'pylon', [cell], ...rays);
});

return [
  shape,
  ...GIVENS.map(([cell, value]) => new Given(cell, value)),
  ...factionRestrictions,
  zerg.toVar('zerg'),
  ...zergTies,
  zergBridges,
  new ConnectedValues('VZ', 1),
  terranRectangles,
  ...protossPylons,
];
