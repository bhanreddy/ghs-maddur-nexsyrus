import { SCHOOL_CONFIG, schoolTheme } from '../../constants/schoolConfig';
import { campusArt, gateArt } from './campusArt';
import { entrancePalette } from './entrancePalette';

const day = schoolTheme.light.colors;
const night = schoolTheme.dark.colors;
const trim = SCHOOL_CONFIG.theme.accent;

function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, b] = hex
      .slice(1)
      .match(/../g)!
      .map((pair) => {
        const v = parseInt(pair, 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  };
  const ratio = luminance(a) / luminance(b);
  return Math.max(ratio, 1 / ratio);
}

it('recolours the UI and campus together when a build supplies another school', () => {
  const alternate = {
    ...day,
    primary: '#103070',
    primaryLight: '#3090D0',
    primaryDark: '#0A2548',
    accent: '#227030',
  };
  const colors = entrancePalette(alternate, alternate, '#F0D030', false);
  expect(colors.button[1]).toBe(alternate.primary);
  expect(colors.link).toBe(alternate.primary);
  expect(colors.flourish).toBe(alternate.accent);
  const art = campusArt(false, colors.campus);
  expect(art).toContain(alternate.primaryDark);
  expect(art).toContain('#F0D030');
  expect(gateArt('L', colors.campus)).toContain('#F0D030');
  expect(art).toContain('#16815c'); // The flag stays green regardless of school branding.
});

it.each([
  ['configured day', day, day, false],
  ['configured night', day, night, true],
  ['light brand on white', { ...day, primary: '#FCBA47' }, { ...day, primary: '#FCBA47' }, false],
  [
    'dark brand on black',
    { ...day, primary: '#791624' },
    { ...night, primary: '#791624', danger: '#942026' },
    true,
  ],
] as const)('keeps text readable for %s', (_label, brand, active, dark) => {
  const c = entrancePalette(brand, active, trim, dark);
  for (const background of c.button) expect(contrast('#FFFFFF', background)).toBeGreaterThanOrEqual(4.5);
  for (const background of [...c.qr, c.field, c.halo, c.base])
    expect(contrast(c.link, background)).toBeGreaterThanOrEqual(4.5);
  for (const text of [c.hint, c.ink, c.error]) expect(contrast(text, c.field)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.stamp, c.halo)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.title, c.halo)).toBeGreaterThanOrEqual(4.5);
});
