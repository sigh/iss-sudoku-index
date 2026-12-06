// Title: Quadvent
// Author: Marty Sears
// Video: https://www.youtube.com/watch?v=B4RQbsEhhig
// Source: https://sudokupad.app/dnkc2vq9y5

// ISOFILL: the 6x6 grid is divided into 6 orthogonally connected regions of 6
// cells, each region holding one repeated digit, and every digit 1-6 appears.
// There are no sudoku rules, so the grid is Raw. Six uniform regions that
// together show all six digits must carry one digit each, so a region is all
// the cells of one digit: one 6-cell ConnectedValues per digit.
//
// QUADRANK: each of the 25 2x2 areas reads as a 4-digit number (top-left,
// top-right, bottom-left, bottom-right). All 25 numbers are different, and a
// door number is the ascending rank (1 = lowest) of its 2x2 area. The open
// (white) doors carry no number and add no clue; the 5 numbered doors are the
// clues.
//
// Every digit is a single value 1-6, so the order of two 4-digit numbers is the
// lexicographic order of their (tl, tr, bl, br) tuples.

const shape = new Shape('6x6', '1-6', 'Raw');

const regions = [1, 2, 3, 4, 5, 6].map(d => new ConnectedValues('', d, 6));

// All 25 2x2 areas, keyed by top-left corner (rows and columns 1..5).
const quads = [];
for (let r = 1; r <= 5; r++) {
  for (let c = 1; c <= 5; c++) {
    quads.push({
      r, c,
      cells: [makeCellId(r, c), makeCellId(r, c + 1),
              makeCellId(r + 1, c), makeCellId(r + 1, c + 1)],
    });
  }
}

// Numbered doors: top-left cell of the surrounding 2x2 area and the printed
// rank (the five "rounded-rect" text labels over 2x2 corners).
const DOORS = [
  { r: 5, c: 5, rank: 25 },
  { r: 5, c: 1, rank: 2 },
  { r: 1, c: 5, rank: 24 },
  { r: 4, c: 5, rank: 1 },
  { r: 2, c: 2, rank: 9 },
];

// Input is the two quads' digits interleaved (a0 b0 a1 b1 a2 b2 a3 b3), then a
// flag cell. State: step (input index), remembered (the first quad's digit
// awaiting its partner), decided ('less' / 'greater' once the other quad's
// digit first differs from the target's, else null).
// Flag 1 means the other quad's number is smaller than the target's; flag 2
// means it is larger. Equal quads are rejected by the flag check.
const lessSpec = {
  startState: { step: 0, remembered: null, decided: null },
  transition({ step, remembered, decided }, value) {
    if (step < 8) {
      if (step % 2 === 0) return { step: step + 1, remembered: value, decided };
      let d = decided;
      if (d === null) {
        if (value < remembered) d = 'less';
        else if (value > remembered) d = 'greater';
      }
      return { step: step + 1, remembered: null, decided: d };
    }
    if (value === 1 && decided === 'less') return { step: 9 };
    if (value === 2 && decided === 'greater') return { step: 9 };
    return undefined;
  },
  accept: (state) => state.step === 9,
};
const lessNFA = NFA.encodeSpec(lessSpec, 6);

// Two quads are different numbers: accept unless all four digits match.
const distinctSpec = {
  startState: { step: 0, remembered: null, anyDiff: false },
  transition({ step, remembered, anyDiff }, value) {
    if (step % 2 === 0) return { step: step + 1, remembered: value, anyDiff };
    return { step: step + 1, remembered: null, anyDiff: anyDiff || value !== remembered };
  },
  accept: (state) => state.anyDiff,
  maxDepth: 8,
};
const distinctNFA = NFA.encodeSpec(distinctSpec, 6);

const interleave = (a, b) => a.flatMap((cell, i) => [cell, b[i]]);

const distinct = [];
for (let i = 0; i < quads.length; i++) {
  for (let j = i + 1; j < quads.length; j++) {
    distinct.push(new NFA(distinctNFA, 'QuadsDistinct',
      ...interleave(quads[i].cells, quads[j].cells)));
  }
}

// One order flag per (door, other quad) pair.
const flagVar = new Var('Q', 'quad-rank order flags', DOORS.length * (quads.length - 1));
const flagOverlay = cellGraph('6x20').makeOverlay('VQ'); // locator only: 120 cells row-major
const flagDomain = flagOverlay.makeReplicate(new Given(flagVar.cell(1), 1, 2));

const rankConstraints = [];
let flagIndex = 0;
for (const door of DOORS) {
  const target = quads.find(q => q.r === door.r && q.c === door.c);
  const flags = [];
  for (const other of quads) {
    if (other === target) continue;
    flagIndex += 1;
    const flag = flagVar.cell(flagIndex);
    flags.push(flag);
    rankConstraints.push(new NFA(lessNFA, 'QuadRankOrder',
      ...interleave(target.cells, other.cells), flag));
  }
  // rank - 1 of the other 24 quads are smaller.
  rankConstraints.push(new ContainExact(
    [...Array(door.rank - 1).fill(1), ...Array(24 - (door.rank - 1)).fill(2)].join('_'),
    ...flags));
}

return [shape, ...regions, flagVar, flagDomain, ...distinct, ...rankConstraints];
