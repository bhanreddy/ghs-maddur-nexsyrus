import { schoolColorWithAlpha as alpha } from '../../constants/schoolConfig';
import type { SchoolThemeColors } from '../../theme/types';

const white = '#FFFFFF';
const black = '#000000';

// School builds use hex colours. Keep blends in hex so SVG stops, native
// gradients and the web renderer all receive the same opaque colour.
function rgb(hex: string) {
  const h = hex.slice(1);
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

function mix(from: string, to: string, amount: number) {
  const end = rgb(to);
  return (
    '#' +
    rgb(from)
      .map((v, i) =>
        Math.round(v + (end[i] - v) * amount)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((channel) => {
    const v = channel / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Preserve the school's original shade whenever possible. Some schools
// supply pale primaries or reuse a dark day colour in their night theme.
function readable(color: string, ...surfaces: string[]) {
  const backgrounds = surfaces.map(luminance);
  const target = backgrounds[0] > 0.179 ? black : white;
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? color : mix(color, target, i / 20);
    const fg = luminance(candidate);
    if (backgrounds.every((bg) => (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05) >= 4.5)) return candidate;
  }
  return target;
}

export function entrancePalette(brand: SchoolThemeColors, active: SchoolThemeColors, trim: string, dark: boolean) {
  const { primary, primaryDark: deep, primaryLight: light } = brand;
  const { accent, secondary, surface, textStrong } = active;
  const base = dark ? mix(mix(active.background, deep, 0.22), white, 0.045) : mix(surface, trim, 0.035);
  const paper = dark ? mix(base, primary, 0.13) : mix(surface, trim, 0.075);
  const halo = dark ? mix(paper, active.primary, 0.17) : mix(surface, accent, 0.15);
  const field = dark ? mix(paper, white, 0.065) : surface;
  const qr = [mix(field, active.primary, dark ? 0.1 : 0.08), mix(field, active.primary, 0.035)] as const;
  const link = readable(active.primary, qr[0], field, halo, base);
  const ink = readable(mix(active.textPrimary, dark ? accent : deep, dark ? 0.05 : 0.35), field, base);
  const shadow = dark ? mix(deep, black, 0.84) : deep;
  const foil = dark ? mix(trim, white, 0.26) : mix(trim, deep, 0.16);
  const heading = dark ? mix(textStrong, accent, 0.18) : mix(deep, active.textPrimary, 0.36);
  const bright = mix(primary, dark ? active.primary : light, dark ? 0.42 : 0.56);

  return {
    base,
    paper,
    halo,
    field,
    link,
    ink,
    foil,
    qr,
    title: readable(heading, halo, base),
    text: readable(
      mix(active.textSecondary, dark ? textStrong : primary, dark ? 0.45 : 0.17),
      paper,
      base,
      field,
      qr[1],
    ),
    hint: readable(mix(active.textMuted, dark ? textStrong : deep, dark ? 0.48 : 0.12), field),
    error: readable(active.danger, paper, field, base),
    line: mix(field, active.primary, dark ? 0.38 : 0.19),
    focus: alpha(link, dark ? 0.16 : 0.11),
    glass: alpha(base, dark ? 0.86 : 0.91),
    glassLine: alpha(white, dark ? 0.25 : 0.68),
    chrome: dark ? textStrong : heading,
    stamp: readable(secondary, halo, paper),
    gilt: mix(trim, dark ? deep : white, 0.34),
    rim: mix(trim, white, 0.5),
    flourish: accent,
    bloom: [mix(link, white, dark ? 0.35 : 0.3), dark ? active.primary : primary] as const,
    button: [readable(bright, white), readable(primary, white), readable(deep, white)] as const,
    shade: alpha(dark ? shadow : primary, dark ? 0.42 : 0.29),
    buttonEdge: alpha(deep, 0.38),
    shadow,
    softShadow: alpha(shadow, 0.14),
    fieldShadow: alpha(shadow, 0.035),
    backdrop: alpha(shadow, 0.52),
    surround: dark ? mix(base, black, 0.2) : mix(base, primary, 0.085),
    qrLine: mix(field, active.primary, dark ? 0.35 : 0.21),
    print: alpha(link, 0.04),
    // Only the school details are branded. Sky, vegetation, flag and
    // sunlight retain the natural colours of the original illustration.
    campus: {
      roof: dark ? mix(deep, black, 0.5) : deep,
      roofLight: dark ? mix(primary, black, 0.26) : mix(primary, light, 0.44),
      roofGlint: mix(light, white, 0.37),
      rail: dark ? mix(deep, black, 0.52) : mix(deep, primary, 0.43),
      iron: mix(deep, black, 0.56),
      edge: mix(deep, black, 0.15),
      trim,
      foil,
      highlight: mix(trim, white, 0.62),
      petal: mix(active.primaryLight, white, dark ? 0.12 : 0.35),
      fold: mix(secondary, white, 0.34),
      foldShade: secondary,
      foldShadow: mix(primary, white, 0.52),
      foldEdge: mix(primary, white, 0.25),
      scrim: [alpha(shadow, 0.47), alpha(shadow, 0)] as const,
    },
  };
}

export type CampusPalette = ReturnType<typeof entrancePalette>['campus'];
