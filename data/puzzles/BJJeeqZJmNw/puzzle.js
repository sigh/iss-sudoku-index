// Title: Clashing Chameleons
// Author: the_cogito
// Video: https://www.youtube.com/watch?v=BJJeeqZJmNw
// Source: https://sudokupad.app/d21nrto778

// Rules:
// - Normal 9x9 Sudoku rules apply.
// - Shade the boundary between orthogonally adjacent digits iff they sum to an
//   even number.
// - Shaded boundaries must divide the grid into exactly 2 regions; shaded
//   boundaries may also lie inside a region without dividing it.
// - A digit in a cell with one or more arrows equals the total number of shaded
//   boundaries in the directions of all arrows in that cell combined.

const REG1 = 1;
const REG2 = 2;
const WALL = 3;

const graph = cellGraph('9x9');
const geometry = graph.gridGeometry();

// 17x17 subdivision lattice of the 9x9 grid:
// - (2r-1, 2c-1): cell node for RrCc, taking REG1 or REG2 (region label).
// - (2r-1, 2c) and (2r, 2c-1): interior boundary node, taking WALL iff the
//   boundary is shaded, else the shared region label (REG1 or REG2).
// - (2r, 2c): grid corner, fixed to WALL so regions connect only across
//   unshaded interior boundaries.
const layer = cellGraph('17x17~3~Raw').makeOverlay('VL');
const subdiv = layer.toVar('subdiv');
const node = (row, col) => subdiv.cell(row, col);
const cellNode = (cell) => {
  const { row, col } = parseCellId(cell);
  return node(2 * row - 1, 2 * col - 1);
};

// Pin R1C1 to REG1 to break the unnamed REG1/REG2 label-swap symmetry; all
// cell nodes take REG1 or REG2, corner nodes take WALL, and the whole layer
// stays within {REG1, REG2, WALL}.
const cellNodes = graph.cells().map(cellNode);

const evenCoords = [2, 4, 6, 8, 10, 12, 14, 16];
const cornerNodes = evenCoords.flatMap((r) => evenCoords.map((c) => node(r, c)));

const interiorEdges = graph.cells().flatMap((u) => {
  const { row, col } = parseCellId(u);
  return [[0, 1], [1, 0]].flatMap(([dr, dc]) => {
    const v = graph.step(u, dr, dc);
    if (!v) return [];
    return [[u, v, node(2 * row - 1 + dr, 2 * col - 1 + dc)]];
  });
});

// Per interior edge [u, v, b, lu, lv]:
// - step 0 -> 1: read u's parity.
// - step 1 -> 2: read v; shaded iff (u + v) is even.
// - step 2 -> 3: read boundary node b; shaded forces b = WALL and leaves
//   region unconstrained (null), unshaded forces b in {REG1, REG2} and records
//   that label as required for both endpoints.
// - step 3 -> 4 -> 5: read lu and lv; both lie in {REG1, REG2}, and when
//   unshaded both must equal b.
const boundarySpec = NFA.encodeSpec({
  startState: { step: 0, par: null, shaded: null, region: null },
  transition: ({ step, par, shaded, region }, value) => {
    if (step === 0) return { step: 1, par: value % 2, shaded: null, region: null };
    if (step === 1) {
      return { step: 2, par: null, shaded: (par + value) % 2 === 0, region: null };
    }
    if (step === 2) {
      if (shaded) {
        return value === WALL
          ? { step: 3, par: null, shaded: null, region: null }
          : undefined;
      }
      return (value === REG1 || value === REG2)
        ? { step: 3, par: null, shaded: null, region: value }
        : undefined;
    }
    if (step === 3 || step === 4) {
      if (value !== REG1 && value !== REG2) return undefined;
      if (region !== null && value !== region) return undefined;
      return step === 3
        ? { step: 4, par: null, shaded: null, region }
        : { step: 5, par: null, shaded: null, region: null };
    }
    return undefined;
  },
  accept: ({ step }) => step === 5,
}, geometry);

const boundaries = interiorEdges.map(([u, v, b]) => (
  new NFA(boundarySpec, 'boundary', u, v, b, cellNode(u), cellNode(v))
));

// Arrow counting NFA over [clueCell, ...rayBoundaryNodes]:
// - rem === null: read the clue digit (1..9) as remaining WALL count.
// - each subsequent boundary node in {REG1, REG2, WALL}: decrement rem on WALL,
//   reject if rem drops below 0, accept iff rem === 0 after all boundaries.
const arrowSpec = NFA.encodeSpec({
  startState: { rem: null },
  transition: ({ rem }, value) => {
    if (rem === null) return { rem: value };
    if (value !== REG1 && value !== REG2 && value !== WALL) return undefined;
    const next = rem - (value === WALL ? 1 : 0);
    return next >= 0 ? { rem: next } : undefined;
  },
  accept: ({ rem }) => rem === 0,
}, geometry);

const DIR_DELTAS = {
  U: [-1, 0],
  D: [1, 0],
  L: [0, -1],
  R: [0, 1],
};

// In-cell black arrow glyphs drawn on the 9x9 grid (14 cells, 46 arrows).
const arrowClues = [
  ['R1C4', 'LRD'],
  ['R1C9', 'LD'],
  ['R2C6', 'LURD'],
  ['R3C4', 'LURD'],
  ['R3C6', 'LURD'],
  ['R4C1', 'URD'],
  ['R4C3', 'LURD'],
  ['R4C4', 'LURD'],
  ['R5C5', 'UD'],
  ['R5C7', 'URD'],
  ['R6C2', 'LURD'],
  ['R6C3', 'LURD'],
  ['R7C5', 'LRD'],
  ['R9C1', 'UR'],
];

const arrows = arrowClues.map(([cell, dirs]) => {
  const origin = cellNode(cell);
  // layer.ray includes origin at index 0, so interior boundary nodes lie at
  // odd indices along each ray.
  const rayBoundaries = [...dirs].flatMap((d) => {
    const [dr, dc] = DIR_DELTAS[d];
    return layer.ray(origin, dr, dc).filter((_, i) => i % 2 === 1);
  });
  return new NFA(arrowSpec, 'arrow-walls', cell, ...rayBoundaries);
});

return [
  new Shape('9x9'),
  subdiv,
  layer.makeReplicate(new Given(node(1, 1), REG1, REG2, WALL)),
  layer.makeReplicate(new Given(node(1, 1), REG1, REG2), cellNodes),
  layer.makeReplicate(new Given(node(1, 1), WALL), cornerNodes),
  new Given(node(1, 1), REG1),
  ...boundaries,
  new ConnectedValues('VL', REG1),
  new ConnectedValues('VL', REG2),
  ...arrows,
];
