// Title: Maybe It's Cold Outside
// Author: Jameson Skalinski
// Video: https://www.youtube.com/watch?v=7JlKa5fycLQ
// Source: https://sudokupad.app/dmo6qk48nk

// Rules encoded (no omissions):
// - Normal 9x9 sudoku (rows, columns, 3x3 boxes contain 1-9).
// - Cold thermos: values (+D or -D, chosen independently per cell) strictly
//   increase along each path away from the bulb. Global per-digit signs are
//   ruled out because column 6 holds all 9 digits and continues to R2C7/R2C5
//   (10-cell paths; R2C5 also shares box 2 with R1C6, blocking weak increase).
// - Red ornaments: adjacent digits have opposite parity.
// - White ornaments: adjacent digits are consecutive.
// - Yellow ornaments: adjacent digits are nonconsecutive.
// - Black ornaments: one adjacent digit is double the other.
// - Green ornaments: adjacent values differ by at least 5.
// - Snowflakes: all 8 snowflake cells contain distinct digits.
// - Gifts (squares): even digits.

const shape = new Shape('9x9');

// Drawn thermometer paths (grey #cccf strokes with #cccf circular bulbs at R1C1 and R9C6).
const COL1_THERMO = ['R1C1', 'R2C1', 'R3C1', 'R4C1', 'R5C1', 'R6C1', 'R7C1', 'R8C1', 'R9C1'];
const TREE_CHILDREN = {
  R9C6: ['R8C6'],
  R8C6: ['R7C6'],
  R7C6: ['R6C6', 'R8C7', 'R8C5'],
  R6C6: ['R5C6', 'R7C7', 'R7C5'],
  R5C6: ['R4C6', 'R6C7', 'R6C5'],
  R4C6: ['R3C6', 'R5C7', 'R5C5'], // R3C6 first: green ornament sits on R4C6->R3C6.
  R3C6: ['R2C6', 'R4C7', 'R4C5'],
  R2C6: ['R1C6', 'R3C7', 'R3C5'],
  R1C6: ['R2C7', 'R2C5'],
  R4C7: ['R5C8'],
  R4C5: ['R5C4'],
  R5C7: ['R6C8'],
  R5C5: ['R6C4'],
  R6C7: ['R7C8'],
  R6C5: ['R7C4'],
  R7C8: ['R8C9'],
  R7C4: ['R8C3'],
  R7C7: ['R8C8'],
  R7C5: ['R8C4'],
  R8C8: ['R9C9'],
  R8C4: ['R9C3'],
  R8C7: ['R9C8'],
  R8C5: ['R9C4'],
};

// Drawn ornament edges (overlays #0-#7, #9-#11).
const WHITE_ORNAMENTS = [['R8C9', 'R9C9'], ['R6C5', 'R7C5'], ['R2C7', 'R3C7']];
const BLACK_ORNAMENTS = [['R6C5', 'R6C6'], ['R8C7', 'R8C8']];
const RED_ORNAMENTS = [['R6C7', 'R6C8'], ['R4C5', 'R5C5']];
const YELLOW_ORNAMENTS = [['R7C4', 'R8C4'], ['R8C4', 'R9C4']];
const GREEN_LEAF_PAIR = ['R5C8', 'R6C8']; // R3C6-R4C6 is handled on R4C6's tree edge.

// Drawn snowflakes (overlay #8 at R2C1, underlays #4-#10 elsewhere).
const SNOWFLAKES = ['R1C4', 'R1C9', 'R2C1', 'R2C8', 'R4C3', 'R6C2', 'R7C3', 'R9C2'];

// Drawn square underlays #0 and #1.
const GIFTS = ['R9C5', 'R9C7'];

// Col 1 touches no green ornament: signs +/- exist iff digits decrease then increase.
// Phases: 'desc' (still negative or at valley minimum), 'asc' (positive, strictly rising).
const col1ValleySpec = NFA.encodeSpec({
  startState: { phase: 'desc', prev: null },
  transition: ({ phase, prev }, value) => {
    if (prev === null) return { phase, prev: value };
    if (phase === 'desc') {
      if (value < prev) return { phase: 'desc', prev: value };
      if (value > prev) return { phase: 'asc', prev: value };
      return undefined;
    }
    return value > prev ? { phase: 'asc', prev: value } : undefined;
  },
  accept: ({ prev }) => prev !== null,
}, shape);

// Only internal tree nodes and the two green-ornament leaves need sign Vars;
// the other 12 leaves touch no green ornament, so fixing them to +D preserves
// the exact set of valid digit grids (raising a leaf value only relaxes its parent edge).
const SIGNED_TREE_CELLS = [...Object.keys(TREE_CHILDREN), ...GREEN_LEAF_PAIR];
const treeSigns = new Var('S', 'Tree signs', SIGNED_TREE_CELLS.length);
const signVarOf = Object.fromEntries(SIGNED_TREE_CELLS.map((c, i) => [c, treeSigns.cell(i + 1)]));
const signedValue = (digit, sign) => (sign === 1 ? -digit : digit);

// Sign Vars take 1 = negative (-D), 2 = positive (+D). To avoid spurious solutions
// from flipping unforced signs, each internal node uses a maximally positive canonical
// sign: sign = 1 only when +D violates at least one outgoing edge (or the green gap on
// R4C6->R3C6). By bottom-up induction this preserves every valid digit grid uniquely
// relative to the signs of (R5C8, R6C8).
const unsignedChildrenSpec = NFA.encodeSpec({
  startState: { phase: 'uD', dU: null, sU: null, blocked: false },
  transition: ({ phase, dU, sU, blocked }, v) => {
    if (phase === 'uD') return { phase: 'uS', dU: v, sU: null, blocked: false };
    if (phase === 'uS') {
      if (v !== 1 && v !== 2) return undefined;
      return { phase: 'uc', dU, sU: v, blocked: v === 2 };
    }
    // Unsigned leaf child has value +v.
    if (signedValue(dU, sU) >= v) return undefined;
    return { phase: 'uc', dU, sU, blocked: blocked || dU >= v };
  },
  accept: ({ phase, blocked }) => phase === 'uc' && blocked,
}, shape);

// Multi-segment tree-node check: seg0 = [u, vs(u)], seg1 = [c, vs(c), ...],
// optional seg2 = [unsignedLeaf, ...]. When greenFirst is true (R4C6), the first
// signed child (R3C6) must also exceed u by at least 5 in value.
function makeSignedNodeSpec(greenFirst) {
  return NFA.encodeSpec({
    startState: { phase: 'uD', dU: null, sU: null, blocked: false, first: greenFirst, dC: null },
    transition: ({ phase, dU, sU, blocked, first, dC }, v) => {
      if (v === SEGMENT_BREAK) {
        if (phase === 'waitBreak') return { phase: 'scD', dU, sU, blocked, first, dC: null };
        if (phase === 'scD' && !first) return { phase: 'uc', dU, sU, blocked, first: false, dC: null };
        return undefined;
      }
      if (phase === 'uD') return { phase: 'uS', dU: v, sU: null, blocked: false, first, dC: null };
      if (phase === 'uS') {
        if (v !== 1 && v !== 2) return undefined;
        return { phase: 'waitBreak', dU, sU: v, blocked: v === 2, first, dC: null };
      }
      if (phase === 'scD') return { phase: 'scS', dU, sU, blocked, first, dC: v };
      if (phase === 'scS') {
        if (v !== 1 && v !== 2) return undefined;
        const valU = signedValue(dU, sU);
        const valC = signedValue(dC, v);
        if (first ? (valC - valU < 5) : (valU >= valC)) return undefined;
        const blocksPos = first ? (valC - dU < 5) : (dU >= valC);
        return { phase: 'scD', dU, sU, blocked: blocked || blocksPos, first: false, dC: null };
      }
      if (phase === 'uc') {
        if (signedValue(dU, sU) >= v) return undefined;
        return { phase: 'uc', dU, sU, blocked: blocked || dU >= v, first: false, dC: null };
      }
      return undefined;
    },
    accept: ({ phase, blocked, first }) => !first && (phase === 'scD' || phase === 'uc') && blocked,
  }, shape, { multiSegment: true });
}

const signedNodeSpec = makeSignedNodeSpec(false);
const r4c6GreenNodeSpec = makeSignedNodeSpec(true);

// Green ornament between branch tips [R5C8, vs(R5C8), R6C8, vs(R6C8)]:
// values differ by >= 5. When |d1 - d2| >= 5, force both positive (dominates all
// other sign choices for both parents R4C7 and R5C7).
const greenLeafPairSpec = NFA.encodeSpec({
  startState: { step: 0, d1: null, s1: null, d2: null },
  transition: ({ step, d1, s1, d2 }, v) => {
    if (step === 0) return { step: 1, d1: v, s1: null, d2: null };
    if (step === 1) {
      if (v !== 1 && v !== 2) return undefined;
      return { step: 2, d1, s1: v, d2: null };
    }
    if (step === 2) return { step: 3, d1, s1, d2: v };
    if (step === 3) {
      if (v !== 1 && v !== 2) return undefined;
      if (Math.abs(d1 - d2) >= 5 && (s1 !== 2 || v !== 2)) return undefined;
      if (Math.abs(signedValue(d1, s1) - signedValue(d2, v)) < 5) return undefined;
      return { step: 4, d1: null, s1: null, d2: null };
    }
    return undefined;
  },
  accept: ({ step }) => step === 4,
}, shape);

const treeConstraints = Object.entries(TREE_CHILDREN).map(([parent, children]) => {
  const signedChildren = children.filter(c => signVarOf[c]);
  const unsignedChildren = children.filter(c => !signVarOf[c]);
  if (signedChildren.length === 0) {
    return new NFA(unsignedChildrenSpec, `Tree ${parent}`, [parent, signVarOf[parent], ...unsignedChildren]);
  }
  const spec = parent === 'R4C6' ? r4c6GreenNodeSpec : signedNodeSpec;
  const segments = [
    [parent, signVarOf[parent]],
    signedChildren.flatMap(c => [c, signVarOf[c]]),
  ];
  if (unsignedChildren.length > 0) segments.push(unsignedChildren);
  return new NFA(spec, parent === 'R4C6' ? 'Tree+Green R4C6' : `Tree ${parent}`, ...segments);
});

const oppositeParity = Pair.fnToKey((a, b) => (a % 2) !== (b % 2), shape);
const nonConsecutive = Pair.fnToKey((a, b) => Math.abs(a - b) !== 1, shape);

return [
  shape,
  treeSigns,
  ...SIGNED_TREE_CELLS.map(c => new Given(signVarOf[c], 1, 2)),
  new NFA(col1ValleySpec, 'Cold thermo C1', COL1_THERMO),
  ...treeConstraints,
  new NFA(
    greenLeafPairSpec,
    'Green ornament',
    [GREEN_LEAF_PAIR[0], signVarOf[GREEN_LEAF_PAIR[0]], GREEN_LEAF_PAIR[1], signVarOf[GREEN_LEAF_PAIR[1]]]
  ),
  ...WHITE_ORNAMENTS.map(([a, b]) => new WhiteDot(a, b)),
  ...BLACK_ORNAMENTS.map(([a, b]) => new BlackDot(a, b)),
  ...RED_ORNAMENTS.map(([a, b]) => new Pair(oppositeParity, 'Red ornament', a, b)),
  ...YELLOW_ORNAMENTS.map(([a, b]) => new Pair(nonConsecutive, 'Yellow ornament', a, b)),
  new AllDifferent(...SNOWFLAKES),
  ...GIFTS.map(c => new Given(c, 2, 4, 6, 8)),
];
