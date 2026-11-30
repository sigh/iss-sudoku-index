// Title: Flow State
// Author: Daemen
// Video: https://www.youtube.com/watch?v=Ae7ufnZCpn8
// Source: https://sudokupad.app/i1rhujmhql

// Rules encoded (all of them; nothing is omitted):
//  - Normal sudoku rules, and R7C5 = 3.
//  - Flow: each pair of coloured dots is joined by an orthogonal path, the seven
//    paths are disjoint and together cover every cell. Paths may run side by
//    side. Rules for the line of each colour (the rules text names the colour):
//      purple Zipper, green German Whisper (>= 5), peach Entropy, grey
//      Palindrome, pink Renban, cyan Region Sum (equal sum per run of cells
//      inside one box), red no extra rule.
//
// Model. Each path is oriented from its first-listed dot (reading order) to its
// second; every rule above reads the same in both directions, so the choice
// only fixes a representative. Layers over the grid, per cell:
//   VL label (1..7 = colour index below)   VS successor direction
//   VQ, VC: position along the path, pos = 6 * (VQ - 1) + (VC - 1).
// A successor pointer joins consecutive cells of one path; the position rises by
// one along it, so no cell can lie on a cycle, and "exactly one incoming
// pointer" (none at a start dot) makes the pointers a disjoint union of paths
// from the start dots; each ends at an end dot (the only cells without a
// successor), whose label is the same colour. Hence a path per colour pair.
// Position bound: the seven paths have at least 3+8+10+5+6+10+7 = 49 cells (the
// Manhattan distance between each pair of dots, plus 1), so a path has at most
// 81 - 49 + (its own minimum) cells: 35 for purple, 37 grey, 42 peach and cyan.
// Positions therefore stay below 42 = 6 * 7. A table below holds at most that
// many entries.
//
// Rules over a path of unknown route read the digits "by position": a table per
// path (VZ, VP, VK, VT/VF) holds the digit at each position. Every cell of the
// path ties its digit to the table entry at its own position; entries beyond
// the end dot's position hold the pad value 10.

const shape = new Shape('9x9', 16);   // widened so the aux layers have enough states
const graph = cellGraph(shape);
const geometry = graph.gridGeometry();
const gridCells = graph.cells();
const memo = (fn) => { const m = new Map(); return k => (m.has(k) ? m : m.set(k, fn(k))).get(k); };

// Path colour indices, in the order dots are listed in reading order. Dot cells
// come from the drawn coloured circles (purple R1C7/R1C9, green R2C9/R3C3, ...).
const ZIPPER = { id: 1, start: 'R1C7', end: 'R1C9' };     // purple
const WHISPER = { id: 2, start: 'R2C9', end: 'R3C3' };    // green
const ENTROPY = { id: 3, start: 'R4C7', end: 'R8C2' };    // peach
const PALIN = { id: 4, start: 'R5C2', end: 'R8C3' };      // grey
const RENBAN = { id: 5, start: 'R8C4', end: 'R8C9' };     // pink
const REGSUM = { id: 6, start: 'R8C1', end: 'R9C9' };     // cyan
const PLAIN = { id: 7, start: 'R2C8', end: 'R7C9' };      // red
const PATHS = [ZIPPER, WHISPER, ENTROPY, PALIN, RENBAN, REGSUM, PLAIN];
const starts = new Set(PATHS.map(p => p.start));
const ends = new Set(PATHS.map(p => p.end));
const labelOfDot = new Map(PATHS.flatMap(p => [[p.start, p.id], [p.end, p.id]]));

const lab = graph.makeOverlay('VL');
const succ = graph.makeOverlay('VS');
const posHi = graph.makeOverlay('VQ');
const posLo = graph.makeOverlay('VC');

// Successor codes.
const UP = 1, RIGHT = 2, DOWN = 3, LEFT = 4, NONE = 5;
const DIRS = [[UP, -1, 0], [RIGHT, 0, 1], [DOWN, 1, 0], [LEFT, 0, -1]];
const opposite = code => (code + 1) % 4 + 1;
const neighbours = cell => DIRS
  .map(([code, dr, dc]) => ({ code, cell: graph.step(cell, dr, dc) }))
  .filter(n => n.cell);
const boxOf = cell => {
  const { row, col } = parseCellId(cell);
  return 3 * Math.floor((row - 1) / 3) + Math.floor((col - 1) / 3);
};
const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const PAD = 10;

// --- Domains. Positions are 1-based pairs; the start dots sit at position 0.
// The dots fix their own labels, the end dots have no successor, and every
// other cell has one (the in-degree and link machines below force it).
const domains = [
  graph.makeReplicate(new Given(gridCells[0], ...range(1, 9))),
  lab.makeReplicate(new Given(lab.cells()[0], ...range(1, 7))),
  succ.makeReplicate(new Given(succ.cells()[0], ...range(1, 5))),
  posHi.makeReplicate(new Given(posHi.cells()[0], ...range(1, 7))),
  posLo.makeReplicate(new Given(posLo.cells()[0], ...range(1, 6))),
  ...PATHS.flatMap(p => [
    new Given(lab.at(p.start), p.id), new Given(lab.at(p.end), p.id),
    new Given(posHi.at(p.start), 1), new Given(posLo.at(p.start), 1),
    new Given(succ.at(p.end), NONE),
  ]),
];

// --- Successor links. Reads [succ(X), label(X), label(Y), lo(X), lo(Y), hi(X), hi(Y)]
// for the neighbour Y of X in direction `dir`: if X points at Y, Y has X's label
// and position + 1 (lo wraps 6 -> 1 and carries into hi).
const linkSpec = memo(dir => NFA.encodeSpec({
  startState: { p: 'succ' },
  transition: (st, v) => {
    switch (st.p) {
      case 'succ': return v === dir ? { p: 'labX' } : { p: 'free' };
      case 'free': return { p: 'free' };
      case 'labX': return v <= 7 ? { p: 'labY', l: v } : undefined;
      case 'labY': return v === st.l ? { p: 'loX' } : undefined;
      case 'loX': return v <= 6 ? { p: 'loY', lo: v } : undefined;
      case 'loY': return v === st.lo % 6 + 1 ? { p: 'hiX', carry: st.lo === 6 ? 1 : 0 } : undefined;
      case 'hiX': return v <= 7 ? { p: 'hiY', hi: v, carry: st.carry } : undefined;
      case 'hiY': return v === st.hi + st.carry ? { p: 'free' } : undefined;
    }
  },
  accept: st => st.p === 'free',
}, geometry));

const links = gridCells.flatMap(cell => neighbours(cell).map(({ code, cell: y }) =>
  new NFA(linkSpec(code), 'link', succ.at(cell), lab.at(cell), lab.at(y),
    posLo.at(cell), posLo.at(y), posHi.at(cell), posHi.at(y))));

// --- In-degree: the neighbours whose successor code points at X number 1, or 0
// at a start dot.
const inSpec = memo(key => {
  const [pointing, target] = key.split('|');
  const points = pointing.split(',').map(Number);
  return NFA.encodeSpec({
    startState: { i: 0, n: 0 },
    transition: ({ i, n }, v) => {
      if (i >= points.length) return undefined;
      const m = n + (v === points[i] ? 1 : 0);
      return m > Number(target) ? undefined : { i: i + 1, n: m };
    },
    accept: ({ i, n }) => i === points.length && n === Number(target),
  }, geometry);
});
const inDegrees = gridCells.map(cell => {
  const ns = neighbours(cell);
  const points = ns.map(n => opposite(n.code));
  const target = starts.has(cell) ? 0 : 1;
  if (ns.length === 2) {   // corner: a plain two-cell relation
    return new Pair(Pair.fnToKey((a, b) => (a === points[0]) + (b === points[1]) === target, geometry),
      'in-degree', ...ns.map(n => succ.at(n.cell)));
  }
  return new NFA(inSpec(`${points.join(',')}|${target}`), 'in-degree', ...ns.map(n => succ.at(n.cell)));
});

// --- Green German Whisper: successor of a green cell differs by at least 5.
// Reads [label(X), succ(X), digit(X), digit(Y)].
const whisperSpec = memo(dir => NFA.encodeSpec({
  startState: { p: 'lab' },
  transition: (st, v) => {
    switch (st.p) {
      case 'lab': return v === WHISPER.id ? { p: 'succ' } : { p: 'free' };
      case 'succ': return v === dir ? { p: 'x' } : { p: 'free' };
      case 'x': return { p: 'y', x: v };
      case 'y': return Math.abs(v - st.x) >= 5 ? { p: 'free' } : undefined;
      case 'free': return { p: 'free' };
    }
  },
  accept: st => st.p === 'free',
}, geometry));
const whispers = gridCells.flatMap(cell => neighbours(cell).map(({ code, cell: y }) =>
  new NFA(whisperSpec(code), 'whisper', lab.at(cell), succ.at(cell), cell, y)));

// --- Peach Entropy: every three consecutive cells hold a low, a middle and a
// high digit. One window per middle cell Y (predecessor, Y, successor), where
// the predecessor is the neighbour pointing at Y. Reads
// [label(Y), succ(Y), succ of each neighbour, digit(Y), digit of each neighbour].
const dClass = d => d <= 3 ? 1 : d <= 6 ? 2 : 4;
const entropySpec = memo(dirs => {
  const codes = dirs.split(',').map(Number);
  return NFA.encodeSpec({
    startState: { p: 'lab' },
    transition: (st, v) => {
      switch (st.p) {
        case 'lab': return v === ENTROPY.id ? { p: 'succ' } : { p: 'free' };
        case 'free': return { p: 'free' };
        case 'succ': return { p: 'in', i: 0, sd: v, pd: 0 };
        case 'in': {
          if (st.i >= codes.length) return undefined;
          const hit = v === opposite(codes[st.i]);
          if (hit && st.pd) return undefined;
          return { p: st.i + 1 === codes.length ? 'self' : 'in', i: st.i + 1, sd: st.sd, pd: hit ? codes[st.i] : st.pd };
        }
        case 'self': return { p: 'out', i: 0, sd: st.sd, pd: st.pd, mask: dClass(v) };
        case 'out': {
          if (st.i >= codes.length) return undefined;
          if (codes[st.i] !== st.sd && codes[st.i] !== st.pd) return { ...st, i: st.i + 1 };
          const c = dClass(v);
          return (st.mask & c) ? undefined : { ...st, i: st.i + 1, mask: st.mask | c };
        }
      }
    },
    accept: st => st.p === 'free' || (st.p === 'out' && st.i === codes.length && st.mask === 7),
  }, geometry);
});
const entropy = gridCells.filter(cell => cell !== ENTROPY.start && cell !== ENTROPY.end).map(cell => {
  const ns = neighbours(cell);
  return new NFA(entropySpec(ns.map(n => n.code).join(',')), 'entropy',
    lab.at(cell), succ.at(cell), ...ns.map(n => succ.at(n.cell)), cell, ...ns.map(n => n.cell));
});

// --- Position tables. Table T of a path holds the digit at position i in entry i
// (cell i + 1 of the Var). Every cell reads [label, hi, lo, digit, T...]: if it
// is on this path, the entry at its own position equals its digit.
const tieSpec = memo(id => NFA.encodeSpec({
  startState: { p: 'lab' },
  transition: (st, v) => {
    switch (st.p) {
      case 'lab': return v === id ? { p: 'hi' } : { p: 'free' };
      case 'free': return { p: 'free' };
      case 'done': return { p: 'done' };
      case 'hi': return v <= 7 ? { p: 'lo', hi: v } : undefined;
      case 'lo': return v <= 6 ? { p: 'digit', rem: 6 * (st.hi - 1) + (v - 1) } : undefined;
      case 'digit': return v <= 9 ? { p: 'seek', rem: st.rem, d: v } : undefined;
      case 'seek':
        if (st.rem === 0) return v === st.d ? { p: 'done' } : undefined;
        return { p: 'seek', rem: st.rem - 1, d: st.d };
    }
  },
  accept: st => st.p === 'free' || st.p === 'done',
}, geometry));
const table = (prefix, label, size) => new Var(prefix, label, size);
const tied = (path, name, tab) => gridCells.map(cell =>
  new NFA(tieSpec(path.id), `tie-${name}`, lab.at(cell), posHi.at(cell), posLo.at(cell), cell, ...tab.cells()));

// Entries after the end dot's position hold PAD. `width` entries make one
// position (the cyan table interleaves digit and border flag).
const padSpec = memo(pads => {
  const padList = pads.split(',').map(Number);
  return NFA.encodeSpec({
    startState: { p: 'hi' },
    transition: (st, v) => {
      switch (st.p) {
        case 'hi': return v <= 7 ? { p: 'lo', hi: v } : undefined;
        case 'lo': return v <= 6 ? { p: 'entries', rem: 6 * (st.hi - 1) + (v - 1), j: 0 } : undefined;
        case 'entries': {
          if (st.rem < 0 && v !== padList[st.j]) return undefined;
          const wrap = st.j + 1 === padList.length;
          return { p: 'entries', rem: wrap ? Math.max(st.rem - 1, -1) : st.rem, j: wrap ? 0 : st.j + 1 };
        }
      }
    },
    accept: st => st.p === 'entries',
  }, geometry);
});
const padded = (path, pads, entries) =>
  new NFA(padSpec(pads.join(',')), 'pad', posHi.at(path.end), posLo.at(path.end), ...entries);

// The path has L cells exactly when its end dot sits at position L - 1.
const lengthIs = (path, L) => [
  new Given(posHi.at(path.end), Math.floor((L - 1) / 6) + 1),
  new Given(posLo.at(path.end), (L - 1) % 6 + 1),
];
const byLength = (path, lengths, rule) =>
  new Or(lengths.map(L => new And([...lengthIs(path, L), rule(L)])));
const oddFrom = (lo, hi) => range(lo, hi).filter(L => L % 2 === 1);

// Purple Zipper. Dots R1C7, R1C9: an odd number of cells, 3 .. 35.
const zipTab = table('VZ', 'purple line digits by position', 35);
const zipper = [
  ...tied(ZIPPER, 'zipper', zipTab),
  padded(ZIPPER, [PAD], zipTab.cells()),
  byLength(ZIPPER, oddFrom(3, 35), L => new Zipper(...zipTab.cells().slice(0, L))),
];

// Grey Palindrome. Dots R5C2, R8C3: an odd number of cells, 5 .. 37.
const palTab = table('VP', 'grey line digits by position', 37);
const palindrome = [
  ...tied(PALIN, 'palindrome', palTab),
  padded(PALIN, [PAD], palTab.cells()),
  byLength(PALIN, oddFrom(5, 37), L => new Palindrome(...palTab.cells().slice(0, L))),
];

// Pink Renban. Dots R8C4, R8C9: at least 6 cells, and digits are distinct, so
// at most 9.
const renTab = table('VK', 'pink line digits by position', 9);
const renban = [
  ...tied(RENBAN, 'renban', renTab),
  padded(RENBAN, [PAD], renTab.cells()),
  byLength(RENBAN, range(6, 9), L => new Renban(...renTab.cells().slice(0, L))),
];

// Cyan Region Sum. Two tables: digit by position, and a border flag by position
// (1 = next cell on the path is in the same box, 2 = it is in another box or
// the path ends, 3 = pad). The cell reads [label, hi, lo, digit, succ, T0, F0, T1, F1, ...].
const digTab = table('VT', 'cyan line digits by position', 42);
const flagTab = table('VF', 'cyan box-border flags by position', 42);
const interleaved = digTab.cells().flatMap((c, i) => [c, flagTab.cells()[i]]);
const flagSpec = memo(sig => {   // sig[s - 1] = flag when this cell's successor code is s
  const flags = sig.split('').map(Number);
  return NFA.encodeSpec({
    startState: { p: 'lab' },
    transition: (st, v) => {
      switch (st.p) {
        case 'lab': return v === REGSUM.id ? { p: 'hi' } : { p: 'free' };
        case 'free': return { p: 'free' };
        case 'done': return { p: 'done' };
        case 'hi': return v <= 7 ? { p: 'lo', hi: v } : undefined;
        case 'lo': return v <= 6 ? { p: 'digit', rem: 6 * (st.hi - 1) + (v - 1) } : undefined;
        case 'digit': return v <= 9 ? { p: 'succ', rem: st.rem, d: v } : undefined;
        case 'succ': return v <= 5 ? { p: 'seek', rem: st.rem, d: st.d, fl: flags[v - 1], ph: 0 } : undefined;
        case 'seek':
          if (st.ph === 0) {
            if (st.rem > 0) return { ...st, ph: 1 };
            return v === st.d ? { p: 'flag', fl: st.fl } : undefined;
          }
          return { ...st, rem: st.rem - 1, ph: 0 };
        case 'flag': return v === st.fl ? { p: 'done' } : undefined;
      }
    },
    accept: st => st.p === 'free' || st.p === 'done',
  }, geometry);
});
const flagFor = (cell, code) => {
  if (code === NONE) return 2;
  const { dr, dc } = { dr: DIRS[code - 1][1], dc: DIRS[code - 1][2] };
  const next = graph.step(cell, dr, dc);
  return next && boxOf(next) === boxOf(cell) ? 1 : 2;
};
const cyanTie = gridCells.map(cell => new NFA(
  flagSpec([UP, RIGHT, DOWN, LEFT, NONE].map(c => flagFor(cell, c)).join('')), 'tie-regionsum',
  lab.at(cell), posHi.at(cell), posLo.at(cell), cell, succ.at(cell), ...interleaved));
// Scan [digit, flag, ...]: a run closes at flag 2; every closed run has the
// same sum T (the first one sets it). After the end of the path, pad pairs.
const runSumSpec = NFA.encodeSpec({
  startState: { p: 'digit', T: null, run: 0, pad: false },
  transition: (st, v) => {
    if (st.p === 'digit') {
      if (v === PAD) return st.run === 0 && st.T !== null ? { ...st, p: 'flag', pad: true } : undefined;
      if (st.pad) return undefined;
      const run = st.run + v;
      return run > 45 || (st.T !== null && run > st.T) ? undefined : { ...st, p: 'flag', run };
    }
    if (st.pad) return v === 3 ? { ...st, p: 'digit' } : undefined;
    if (v === 1) return { ...st, p: 'digit' };
    if (v !== 2) return undefined;
    if (st.T !== null && st.run !== st.T) return undefined;
    return { p: 'digit', T: st.run, run: 0, pad: false };
  },
  accept: st => st.p === 'digit' && st.run === 0 && st.T !== null,
}, geometry);
const regionSum = [
  ...cyanTie,
  padded(REGSUM, [PAD, 3], interleaved),
  new NFA(runSumSpec, 'run-sums', ...interleaved),
];

return [
  shape,
  new Given('R7C5', 3),
  lab.toVar('path label'),
  succ.toVar('successor direction'),
  posHi.toVar('position high part'),
  posLo.toVar('position low part'),
  zipTab, palTab, renTab, digTab, flagTab,
  ...domains,
  ...links,
  ...inDegrees,
  ...whispers,
  ...entropy,
  ...zipper,
  ...palindrome,
  ...renban,
  ...regionSum,
];
