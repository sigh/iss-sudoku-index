// Title: Wendezaune
// Author: Dorlir
// Video: https://www.youtube.com/watch?v=bhKtKFEy0AM
// Source: https://sudokupad.app/uevzycz28t

// Normal 9x9 sudoku with one given (R1C1=6).
// Draw a single non-branching, non-crossing orthogonal loop through cell
// centers (straight or turning within each visited cell). Adjacent digits
// along the loop differ by at least 5. Each vertex circle's digit equals
// how many of the four surrounding cells are loop turns, and appears in at
// least one of those four cells.
//
// Dual-face loop representation:
// Treat the 9x9 cell centers as vertices of a grid graph; its 8x8 interior
// unit-square faces plus a 1-cell exterior ring form a 10x10 face overlay VF
// with values IN (1) and OUT (2). Cell center (r, c) is surrounded by the
// 2x2 face block F(r..r+1, c..c+1). An orthogonal step between two adjacent
// cell centers lies on the loop iff the two faces separating it differ.
// Pinning the outer ring to OUT, forbidding 2x2 checkerboards at every cell
// center (degree 4), and requiring both IN and OUT to be single connected
// components on VF puts valid VF assignments in bijection with single
// non-empty simple loops through cell centers (no nested or side-by-side
// extra loops).

const IN = 1;
const OUT = 2;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();
const faceGraph = cellGraph('10x10');
const face = faceGraph.makeOverlay('VF');
const faceVar = face.toVar('face');

// Vertex circle clues from the puzzle's 10 numbered corner circles, keyed by
// the top-left cell of the 2x2 block each circle sits on.
const circleClues = {
  R1C3: 2, R2C1: 4, R2C5: 2, R4C6: 2, R5C1: 3,
  R5C8: 1, R6C2: 2, R7C3: 4, R7C7: 2, R8C5: 1,
};

// Exterior ring faces (pinned OUT) and interior cell-center anchors (r, c in 2..8).
const isBorderFace = fCell => {
  const { row, col } = parseCellId(fCell);
  return row === 1 || row === 10 || col === 1 || col === 10;
};
const borderFaces = faceGraph.cells().filter(isBorderFace);
const interiorCenters = faceGraph.cells().filter(fCell => {
  const { row, col } = parseCellId(fCell);
  return row >= 2 && row <= 8 && col >= 2 && col <= 8;
});

const faceOrigin = face.cells()[0];
const faceDomains = [
  face.makeReplicate(new Given(faceOrigin, IN, OUT)),
  face.makeReplicate(new Given(faceOrigin, OUT), face.at(borderFaces)),
];

// Forbids degree-4 crossings/touching at a cell center by rejecting the two
// 2x2 face checkerboards (IN, OUT, OUT, IN) and (OUT, IN, IN, OUT) while
// permitting OFF (all equal), straight (2 adjacent equal), and turn (3+1).
const noCheckerboard = NFA.encodeSpec({
  startState: { phase: 'nw' },
  transition: (state, value) => {
    const bit = value === IN ? 1 : value === OUT ? 0 : null;
    if (bit === null) return undefined;
    if (state.phase === 'nw') return { phase: 'ne', nw: bit };
    if (state.phase === 'ne') {
      return state.nw === bit ? { phase: 'ok' } : { phase: 'sw', nw: state.nw };
    }
    if (state.phase === 'sw') {
      return bit !== state.nw ? { phase: 'se', forbid: state.nw } : { phase: 'ok' };
    }
    if (state.phase === 'se') {
      return bit === state.forbid ? undefined : { phase: 'ok' };
    }
    return { phase: 'ok' };
  },
  accept: ({ phase }) => phase === 'ok',
}, geometry.numValues);

// Only interior cell centers (r, c in 2..8) have four unpinned faces; border
// cell centers have two adjacent ring faces pinned OUT so cannot checkerboard.
const noCrossings = face.makeReplicate(
  new NFA(noCheckerboard, 'no-cross', ...face.at(faceGraph.block(makeCellId(1, 1), 2, 2))),
  face.at(interiorCenters),
);

// German Whisper along used loop edges. Reads [faceA, faceB, digitA, digitB]:
// when faceA !== faceB the shared edge is on the loop and |digitA - digitB| >= 5;
// when faceA === faceB the edge is unused and the digits are unconstrained.
const whisperEdge = NFA.encodeSpec({
  startState: { phase: 'fA' },
  transition: (state, value) => {
    if (state.phase === 'fA') {
      return value === IN || value === OUT ? { phase: 'fB', fA: value } : undefined;
    }
    if (state.phase === 'fB') {
      if (value !== IN && value !== OUT) return undefined;
      return value === state.fA ? { phase: 'skip' } : { phase: 'dA' };
    }
    if (state.phase === 'skip') return { phase: 'skip' };
    if (state.phase === 'dA') {
      return value === 5 ? undefined : { phase: 'dB', dA: value };
    }
    if (state.phase === 'dB') {
      return Math.abs(state.dA - value) >= 5 ? { phase: 'done' } : undefined;
    }
    return undefined;
  },
  accept: ({ phase }) => phase === 'skip' || phase === 'done',
}, geometry.numValues);

// Horizontal edge (r,c)-(r,c+1) separates faces (r,c+1) and (r+1,c+1).
// Vertical edge (r,c)-(r+1,c) separates faces (r+1,c) and (r+1,c+1).
const loopWhispers = graph.cells().flatMap(cell => {
  const { row, col } = parseCellId(cell);
  const right = graph.step(cell, 0, 1);
  const down = graph.step(cell, 1, 0);
  return [
    ...(right ? [new NFA(
      whisperEdge, 'loop-whisper-h',
      faceVar.cell(row, col + 1),
      faceVar.cell(row + 1, col + 1),
      cell,
      right,
    )] : []),
    ...(down ? [new NFA(
      whisperEdge, 'loop-whisper-v',
      faceVar.cell(row + 1, col),
      faceVar.cell(row + 1, col + 1),
      cell,
      down,
    )] : []),
  ];
});

// Counts turns among the four cells around a vertex circle by scanning the 3x3
// block of surrounding faces in row-major order. With checkerboards forbidden,
// a cell is a loop turn iff an odd number of its four faces are IN (XOR = 1).
// States track horizontal-pair XORs from the previous row and the running turn
// count across TL (step 4), TR (step 5), BL (step 7), and BR (step 8).
const memo = (fn) => {
  const cache = new Map();
  return k => (cache.has(k) ? cache : cache.set(k, fn(k))).get(k);
};
const turnsExactly = memo((target) => NFA.encodeSpec({
  startState: { step: 0 },
  transition: (state, value) => {
    const bit = value === IN ? 1 : value === OUT ? 0 : null;
    if (bit === null) return undefined;
    switch (state.step) {
      case 0: return { step: 1, f00: bit };
      case 1: return { step: 2, p0L: state.f00 ^ bit, f01: bit };
      case 2: return { step: 3, p0L: state.p0L, p0R: state.f01 ^ bit };
      case 3: return { step: 4, p0L: state.p0L, p0R: state.p0R, f10: bit };
      case 4: {
        const turns = state.p0L ^ state.f10 ^ bit;
        if (turns > target) return undefined;
        return { step: 5, turns, p0R: state.p0R, p1L: state.f10 ^ bit, f11: bit };
      }
      case 5: {
        const turns = state.turns + (state.p0R ^ state.f11 ^ bit);
        if (turns > target || turns + 2 < target) return undefined;
        return { step: 6, turns, p1L: state.p1L, p1R: state.f11 ^ bit };
      }
      case 6: return { step: 7, turns: state.turns, p1L: state.p1L, p1R: state.p1R, f20: bit };
      case 7: {
        const turns = state.turns + (state.p1L ^ state.f20 ^ bit);
        if (turns > target || turns + 1 < target) return undefined;
        return { step: 8, turns, p1R: state.p1R, f21: bit };
      }
      case 8: {
        const turns = state.turns + (state.p1R ^ state.f21 ^ bit);
        return turns === target ? { step: 9 } : undefined;
      }
      default: return undefined;
    }
  },
  accept: ({ step }) => step === 9,
}, geometry.numValues));

const circleRules = Object.entries(circleClues).flatMap(([topLeft, digit]) => {
  const { row, col } = parseCellId(topLeft);
  return [
    new Quad(topLeft, digit),
    new NFA(
      turnsExactly(digit),
      'circle-turns',
      ...face.at(faceGraph.block(makeCellId(row, col), 3, 3)),
    ),
  ];
});

return [
  new Shape('9x9'),
  // Given digit from the puzzle grid.
  new Given('R1C1', 6),
  faceVar,
  ...faceDomains,
  new ConnectedValues('VF', IN),
  new ConnectedValues('VF', OUT),
  noCrossings,
  ...loopWhispers,
  ...circleRules,
];
