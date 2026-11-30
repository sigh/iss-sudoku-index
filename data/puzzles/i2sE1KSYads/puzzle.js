// Title: Cobra Kai
// Author: the_cogito & Agent
// Video: https://www.youtube.com/watch?v=i2sE1KSYads
// Source: https://sudokupad.app/d7vxzfherv

// Rules encoded:
// - Normal sudoku rules on the 9x9 block in columns 1-9. Column 10 (blank cells
//   walled off singly) and column 11 (the given digits 1-9, a legend) are not
//   part of any row, column or box.
// - A one-cell-wide snake of orthogonally connected cells, ends at the circles
//   R2C2 and R8C6. It may not touch itself orthogonally (diagonal touching is
//   allowed, so no diagonal rule is written).
// - Digits are split into two teams A and B; a digit's team is the same
//   wherever it occurs. Orthogonally adjacent snake cells are on different teams.
// - Each cage's top-left number N equals the sum of the snake's digits inside the
//   cage, and equals the sum of team A digits in the cage or the sum of team B
//   digits in the cage (read as an inclusive "or"). Digits do not repeat in a cage.
// Omitted: the invisible, total-less, non-unique cage over R1C1 and R9C9 imposes
// nothing.

// Raw 9x11 grid with values 0-9: 0 is the "empty" value of the overlays below.
const shape = new Shape('9x11', '0-9', 'Raw');
const graph = cellGraph(shape);
const at = (r, c) => makeCellId(r, c);
const range = n => Array.from({ length: n }, (_, i) => i + 1);
const SIZE = 9;                    // playable sudoku block is rows 1-9, columns 1-9
const boardCells = range(SIZE).flatMap(r => range(SIZE).map(c => at(r, c)));
const legendCells = range(SIZE).map(r => at(r, 11));      // given digits 1-9
const spareCells = range(SIZE).map(r => at(r, 10));       // unused walled cells
const nonBoardCells = [...spareCells, ...legendCells];

// One Replicate stamping `build(origin)` onto every cell of `cells`; `build`
// writes the template at the first cell, and the rest are translations of it.
// `locator` is the cell graph (grid or overlay) that owns the cell ids.
const stamp = (locator, cells, build) => new Replicate([build(cells[0])],
  Replicate.encodeTargetCells(cells, cells[0], locator), cells[0]);
// Cells grouped by which of their four orthogonal neighbours exist, so that each
// group's neighbour lists are translations of one another.
const byNeighbourShape = cells => [...Map.groupBy(cells, cell =>
  [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dR, dC]) => graph.step(cell, dR, dC) !== null).join())
  .values()];

// --- Sudoku rules on columns 1-9 only.
const rows = range(SIZE).map(r => range(SIZE).map(c => at(r, c)));
const columns = range(SIZE).map(c => range(SIZE).map(r => at(r, c)));
const boxes = range(3).flatMap(br => range(3).map(bc =>
  range(3).flatMap(i => range(3).map(j => at(3 * (br - 1) + i, 3 * (bc - 1) + j)))));
const sudoku = [...rows, ...columns, ...boxes].map(cells => new AllDifferent(...cells));

// --- Drawn digits and domains.
// Column 11 holds 1..9 top to bottom; the spare column 10 is pinned to 0.
const digits = [
  stamp(graph, [...boardCells, ...legendCells], cell => new Given(cell, ...range(SIZE))),
  ...legendCells.map((cell, i) => new Given(cell, i + 1)),
  stamp(graph, spareCells, cell => new Given(cell, 0)),
];

// --- Overlays, one Var per grid cell (99 cells each, in grid order).
// VS: 1 if the cell is on the snake, else 0.
// VD: the cell's digit if on the snake, else 0.
// VA / VB: the cell's digit if that digit is on team A / team B, else 0.
const snake = graph.makeOverlay('VS');
const snakeDigit = graph.makeOverlay('VD');
const teamA = graph.makeOverlay('VA');
const teamB = graph.makeOverlay('VB');
const ON = 1;
const OFF = 0;

// VT1..VT9: the team of digit d (1 = A, 2 = B). Teams A and B are
// interchangeable in every rule, so digit 1 is pinned to team A as a
// representative.
const teamVar = new Var('T', 'team', SIZE);
const teamOfDigit = teamVar.cells();
const teams = [
  teamVar,
  ...teamOfDigit.map(cell => new Given(cell, 1, 2)),
  new Given(teamOfDigit[0], 1),
];

const overlayDomains = [
  stamp(snake, snake.cells(), cell => new Given(cell, OFF, ON)),
  ...[snake, snakeDigit, teamA, teamB].map(overlay =>
    stamp(overlay, overlay.at(nonBoardCells), cell => new Given(cell, 0))),
];

// Snake digit copy: reads [digit, VS, VD]; VD equals the digit when VS is on.
const snakeDigitMachine = NFA.encodeSpec({
  startState: { step: 0 },
  transition: ({ step, digit, on }, value) => {
    if (step === 0) return { step: 1, digit: value };
    if (step === 1) return { step: 2, digit, on: value === ON };
    return value === (on ? digit : 0) ? { step: 3 } : undefined;
  },
  accept: ({ step }) => step === 3,
}, shape);
const snakeDigits = boardCells.map(cell =>
  new NFA(snakeDigitMachine, 'snake digit', cell, snake.at(cell), snakeDigit.at(cell)));

// Team copy, one machine per digit d: reads [VT<d>, then (digit, VA, VB) for every
// board cell]. A cell holding d must have VA = d and VB = 0 when d is on team A,
// and VA = 0 and VB = d when on team B; other cells are left to their own digit's
// machine.
const teamCopyMachine = digit => NFA.encodeSpec({
  startState: { phase: 'team' },
  transition: ({ phase, team, isDigit, valueA }, value) => {
    switch (phase) {
      case 'team': return { phase: 'cell', team: value };
      case 'cell': return { phase: 'a', team, isDigit: value === digit };
      case 'a':
        if (isDigit && value !== (team === 1 ? digit : 0)) return undefined;
        return { phase: 'b', team, isDigit };
      default:
        if (isDigit && value !== (team === 2 ? digit : 0)) return undefined;
        return { phase: 'cell', team };
    }
  },
  accept: ({ phase }) => phase === 'cell',
}, shape);
const teamCopies = range(SIZE).map(digit => new NFA(teamCopyMachine(digit), 'team copy',
  teamOfDigit[digit - 1],
  ...boardCells.flatMap(cell => [cell, teamA.at(cell), teamB.at(cell)])));

// --- Snake shape. Reads [VS of the cell, VS of each orthogonal neighbour].
// A snake cell has exactly `target` snake neighbours: 1 at an end, else 2. With no
// orthogonal self-touch this makes the snake a path from end to end; ConnectedValues
// excludes any further, separate loop.
const ends = ['R2C2', 'R8C6'];
const degreeMachine = target => NFA.encodeSpec({
  startState: { phase: 'start' },
  transition: ({ phase, count }, value) => {
    if (phase === 'start') return value === ON ? { phase: 'on', count: 0 } : { phase: 'off' };
    if (phase === 'off') return { phase: 'off' };
    const next = count + (value === ON ? 1 : 0);
    return next > target ? undefined : { phase: 'on', count: next };
  },
  accept: ({ phase, count }) => phase === 'off' || count === target,
}, shape);
const midDegree = degreeMachine(2);
const endDegree = degreeMachine(1);
const degreeGroups = [
  ...byNeighbourShape(boardCells.filter(cell => !ends.includes(cell))).map(cells => [cells, midDegree]),
  ...byNeighbourShape(ends).map(cells => [cells, endDegree]),
];
const degrees = degreeGroups.map(([cells, machine]) => stamp(snake, snake.at(cells), cell =>
  new NFA(machine, 'snake degree', cell, ...snake.neighbours(cell))));
const snakeShape = [
  ...ends.map(cell => new Given(snake.at(cell), ON)),
  new ConnectedValues('VS', ON),
  ...degrees,
];

// --- Adjacent snake cells are on different teams. Reads [VS a, VS b, VA a, VA b];
// VA is non-zero exactly for team A digits. Orthogonally adjacent snake cells are
// consecutive on the snake, since the snake does not touch itself.
const differentTeamMachine = NFA.encodeSpec({
  startState: { step: 0 },
  transition: ({ step, bothOn, aIsTeamA }, value) => {
    if (step === 0) return { step: 1, bothOn: value === ON };
    if (step === 1) return { step: 2, bothOn: bothOn && value === ON };
    if (step === 2) return { step: 3, bothOn, aIsTeamA: value > 0 };
    return !bothOn || aIsTeamA !== (value > 0) ? { step: 4 } : undefined;
  },
  accept: ({ step }) => step === 4,
}, shape);
const alternateTeams = [[0, 1], [1, 0]].flatMap(([dR, dC]) => boardCells
  .map(a => [a, graph.step(a, dR, dC)])
  .filter(([, b]) => b !== null && parseCellId(b).col <= SIZE)
  .map(([a, b]) => new NFA(differentTeamMachine, 'different teams',
    snake.at(a), snake.at(b), teamA.at(a), teamA.at(b))));

// --- Cages: [total, cells], from the six black outlines with a number at their
// top-left cell (23, 12, 10, 31, 8, 19).
const cages = [
  [23, ['R1C3', 'R2C1', 'R2C3', 'R2C4', 'R3C1', 'R3C2', 'R3C3', 'R4C2']],
  [12, ['R1C6', 'R1C7', 'R2C6', 'R2C7']],
  [10, ['R4C1', 'R5C1', 'R5C2']],
  [31, ['R5C6', 'R6C6', 'R7C5', 'R7C6', 'R8C3', 'R8C4', 'R8C5', 'R9C4']],
  [8, ['R5C8', 'R5C9', 'R6C7', 'R6C8', 'R7C8']],
  [19, ['R7C1', 'R7C2', 'R7C3', 'R8C1', 'R9C1']],
].flatMap(([total, cells]) => [
  new AllDifferent(...cells),
  new Sum(total, ...snakeDigit.at(cells)),
  new Or([new Sum(total, ...teamA.at(cells)), new Sum(total, ...teamB.at(cells))]),
]);

return [
  shape,
  snake.toVar('snake'),
  snakeDigit.toVar('snake digit'),
  teamA.toVar('team A digit'),
  teamB.toVar('team B digit'),
  ...teams,
  ...digits,
  ...sudoku,
  ...overlayDomains,
  ...snakeDigits,
  ...teamCopies,
  ...snakeShape,
  ...alternateTeams,
  ...cages,
];
