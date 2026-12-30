import { buildModel, describeModel, paints, projectModel, type Model } from './mathModel';

const sample: Model = { mode: 'addition', shape: 'cube', a: 3, b: 2, c: 3, color: 'jade' };
test('each step shows the correct number of blocks and the correct result', () => {
  const check = (m: Model, start: number, total: number, result: string) => {
    expect(buildModel(m, 0)).toHaveLength(start);
    expect(buildModel(m, 1)).toHaveLength(total);
    expect(buildModel(m, 2)).toEqual(buildModel(m, 1));
    expect(describeModel(m, 2)).toBe(result);
  };
  check(sample, 3, 5, '3 + 2 = 5');
  check({ ...sample, mode: 'groups', b: 4 }, 4, 12, '3 × 4 = 12 blocks');
  check({ ...sample, mode: 'volume' }, 6, 18, '3 × 2 × 3 = 18 cubic units');
  const part: Model = { ...sample, mode: 'fraction', b: 4 };
  check(part, 4, 4, '3/4 of the whole is coloured.');
  for (const stage of [0, 1, 2])
    expect(buildModel(part, stage).filter((x) => x.color === paints.jade)).toHaveLength(stage === 0 ? 0 : 3);
});
test('every solid and the largest volume remain visible inside the viewport during rotation', () => {
  const shapes: Model['shape'][] = ['cube', 'cuboid', 'pyramid', 'cylinder', 'cone', 'sphere'];
  const cases: Model[] = shapes.map((shape) => ({ ...sample, mode: 'solid', shape }));
  cases.push({ ...sample, mode: 'volume', a: 8, b: 2, c: 5 });
  for (const model of cases) {
    const pieces = buildModel(model, 2);
    expect(describeModel(model, 2)).toBeTruthy();
    for (const angle of [0, -0.6, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      for (const pitch of [0, -0.75, 0.5, Math.PI / 2]) {
        const faces = projectModel(pieces, angle, pitch);
        expect(faces.length).toBeGreaterThan(0);
        expect(
          faces.every((f) =>
            f.points.split(' ').every((p) => {
              const [x, y] = p.split(',').map(Number);
              return x >= 0 && x <= 320 && y >= 0 && y <= 224;
            }),
          ),
        ).toBe(true);
      }
    }
  }
});
