// A bounded mesh of convex solids. Projection and visibility are recomputed
// from world coordinates for every angle, without a WebView or downloaded code.
export type Model = {
  mode: 'solid' | 'groups' | 'addition' | 'fraction' | 'volume';
  shape: 'cube' | 'cuboid' | 'pyramid' | 'cylinder' | 'cone' | 'sphere';
  a: number;
  b: number;
  c: number;
  color: 'blue' | 'coral' | 'jade' | 'gold';
};
type Point = [number, number, number];
type Face = Point[];
type Piece = { center: Point; faces: Face[]; color: string; round: boolean };
export const paints = { blue: '#3577E2', coral: '#E5614E', jade: '#078678', gold: '#EAA734' };
const features = {
  cube: [
    'Find a square face. Turn the cube to see the other sides.',
    'The edges are where two faces meet.',
    '6 square faces, 12 edges and 8 corners.',
  ],
  cuboid: [
    'Look at the top and the front.',
    'Turn the box and compare the rectangles.',
    '6 rectangular faces, 12 edges and 8 corners.',
  ],
  pyramid: [
    'Find the square base.',
    'Look at the triangles that meet at the top.',
    '1 square and 4 triangles make 5 faces. There are 5 corners.',
  ],
  cylinder: [
    'Find the two flat circles.',
    'Turn it to see the curved side.',
    '2 circular ends, 1 curved surface and no corners.',
  ],
  cone: [
    'Find the circle on the bottom.',
    'Follow the curved side up to the tip.',
    '1 circular base and 1 pointed tip.',
  ],
  sphere: [
    'Look for a flat face.',
    'Turn the ball. Does its outline change?',
    'A sphere has one curved surface and no corners.',
  ],
};
export function describeModel(m: Model, stage: number) {
  const { mode, a, b, c, shape } = m;
  if (mode === 'solid') return features[shape][stage];
  if (mode === 'groups')
    return [
      `Count the first row. It has ${b} blocks.`,
      `Count ${a} rows of ${b}. Each row has the same number.`,
      `${a} × ${b} = ${a * b} blocks`,
    ][stage];
  if (mode === 'addition')
    return [`Start with ${a}.`, `Add ${b} more. Count both groups together.`, `${a} + ${b} = ${a + b}`][
      stage
    ];
  if (mode === 'fraction')
    return [
      `One whole is split into ${b} equal parts.`,
      `${a} out of ${b} parts are coloured.`,
      `${a}/${b} of the whole is coloured.`,
    ][stage];
  return [
    `One layer has ${a} × ${b} = ${a * b} cubes.`,
    `Stack ${c} layers. Each layer has ${a * b} cubes.`,
    `${a} × ${b} × ${c} = ${a * b * c} cubic units`,
  ][stage];
}
function box(x: number, y: number, z: number): Face[] {
  const v: Point[] = Array.from({ length: 8 }, (_, i) => [
    (i & 1 ? x : -x) / 2,
    (i & 2 ? y : -y) / 2,
    (i & 4 ? z : -z) / 2,
  ]);
  return [
    [0, 1, 3, 2],
    [4, 5, 7, 6],
    [0, 4, 6, 2],
    [1, 5, 7, 3],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
  ].map((f) => f.map((i) => v[i]));
}
function solid(shape: Model['shape']): Face[] {
  if (shape === 'cube') return box(2, 2, 2);
  if (shape === 'cuboid') return box(3, 1.5, 2);
  const n = shape === 'pyramid' ? 4 : 24;
  const ring = (y: number, r: number) =>
    Array.from({ length: n }, (_, i): Point => {
      const angle = ((i + (n === 4 ? 0.5 : 0)) * Math.PI * 2) / n;
      return [Math.cos(angle) * r, y, Math.sin(angle) * r];
    });
  const join = (low: Point[], high: Point[]) =>
    low.map((v, i) => [v, low[(i + 1) % n], high[(i + 1) % n], high[i]]);
  if (shape === 'sphere') {
    const faces: Face[] = [];
    let previous = ring(-1.3, 0);
    for (let row = 1; row <= 12; row++) {
      const angle = (row * Math.PI) / 12 - Math.PI / 2;
      const next = ring(1.3 * Math.sin(angle), 1.3 * Math.cos(angle));
      for (const [i, f] of join(previous, next).entries())
        faces.push(row === 1 ? [previous[0], next[i], next[(i + 1) % n]] : row === 12 ? f.slice(0, 3) : f);
      previous = next;
    }
    return faces;
  }
  const base = ring(-1, n === 4 ? 1.5 : 1.1);
  if (shape === 'cylinder') {
    const top = ring(1, 1.1);
    return [base, top, ...join(base, top)];
  }
  const tip: Point = [0, 1.25, 0];
  return [base, ...base.map((v, i) => [v, base[(i + 1) % n], tip])];
}
export function buildModel(m: Model, stage: number) {
  const { mode, shape, a, b, c } = m;
  const main = paints[m.color],
    second = m.color === 'gold' ? paints.blue : paints.gold;
  const pieces: Piece[] = [];
  if (mode === 'solid')
    pieces.push({
      center: [0, 0, 0],
      faces: solid(shape),
      color: main,
      round: ['cylinder', 'sphere', 'cone'].includes(shape),
    });
  else {
    const columns = mode === 'addition' ? Math.max(a, b) : mode === 'volume' ? a : b;
    const rows = mode === 'addition' ? 2 : mode === 'groups' ? a : mode === 'volume' ? b : 1;
    const layers = mode === 'volume' ? c : 1;
    const distance = mode === 'volume' ? 1 : 1.14;
    const faces = mode === 'fraction' ? box(1, 0.56, 2.3) : box(0.98, 0.98, 0.98);
    for (let j = 0; j < layers; j++)
      for (let i = 0; i < rows; i++)
        for (let k = 0; k < columns; k++) {
          if (mode === 'addition' && k >= (i === 0 ? a : b)) continue;
          if (stage === 0 && (j > 0 || (mode !== 'volume' && i > 0))) continue;
          const color =
            mode === 'fraction' ? (stage > 0 && k < a ? main : '#D4DFEB') : (i + j) % 2 ? second : main;
          const center: Point = [
            (k - (columns - 1) / 2) * (mode === 'fraction' ? 1 : distance),
            (j - (layers - 1) / 2) * distance,
            (i - (rows - 1) / 2) * distance,
          ];
          pieces.push({ center, faces, color, round: false });
        }
  }
  return pieces;
}
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const diff = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function shade(hex: string, intensity: number) {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * intensity)));
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
}
export function projectModel(pieces: Piece[], yaw: number, pitch: number) {
  const sy = Math.sin(yaw),
    cy = Math.cos(yaw),
    sp = Math.sin(pitch),
    cp = Math.cos(pitch);
  function rotate([x, y, z]: Point): Point {
    const depth = x * sy + z * cy;
    return [x * cy - z * sy, y * cp - depth * sp, y * sp + depth * cp];
  }
  const view = pieces
    .map((p) => ({ ...p, center: rotate(p.center) }))
    .sort((a, b) => a.center[2] - b.center[2]);
  const faces: { points: Point[]; fill: string; stroke: string }[] = [];
  let left = Infinity,
    right = -Infinity,
    top = -Infinity,
    bottom = Infinity;
  for (const item of view)
    for (const vertices of item.faces) {
      const f = vertices.map(rotate),
        u = diff(f[1], f[0]),
        v = diff(f[2], f[0]);
      const x = u[1] * v[2] - u[2] * v[1],
        y = u[2] * v[0] - u[0] * v[2],
        z = u[0] * v[1] - u[1] * v[0];
      const normal = (x * f[0][0] + y * f[0][1] + z * f[0][2] < 0 ? -1 : 1) / Math.hypot(x, y, z);
      if (!Number.isFinite(normal) || z * normal < 0.00001) continue;
      const points = f.map((pt) => add(pt, item.center));
      for (const [x, y] of points) {
        left = Math.min(x, left);
        right = Math.max(x, right);
        top = Math.max(y, top);
        bottom = Math.min(y, bottom);
      }
      const fill = shade(item.color, 0.75 + 0.42 * normal * (-0.4 * x + 0.83 * y + 0.4 * z));
      faces.push({ points, fill, stroke: item.round ? fill : '#F8FBFF' });
    }
  const scale = Math.min(290 / (right - left), 196 / (top - bottom));
  return faces.map(({ points, fill, stroke }) => ({
    fill,
    stroke,
    points: points
      .map(
        ([x, y]) =>
          `${(160 + (x - (left + right) / 2) * scale).toFixed(2)},${(112 - (y - (top + bottom) / 2) * scale).toFixed(2)}`,
      )
      .join(' '),
  }));
}
