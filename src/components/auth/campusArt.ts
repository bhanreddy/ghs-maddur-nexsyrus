import type { CampusPalette } from './entrancePalette';

// The courtyard is a collection of live SVG primitives. No images or network requests.
export function campusArt(night: boolean, colors: CampusPalette) {
  const repeat = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const g = (x: number, y: number, s: number, body: string) =>
    '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' + body + '</g>';
  const r = (x: number, y: number, w: number, h: number, c: string, rad = 0) =>
    '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + rad + '" fill="' + c + '"/>';
  const dot = (x: number, y: number, a: number, c: string) =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + a + '" fill="' + c + '"/>';
  const p = (d: string, c: string, stroke = 'none', w = 1) =>
    '<path d="' + d + '" fill="' + c + '" stroke="' + stroke + '" stroke-width="' + w + '"/>';
  const line = (d: string, c: string, w = 1) => p(d, 'none', c, w);

  const tint = <T>(a: T, b: T) => (night ? b : a);
  const prefix = night ? 'pm' : 'am';
  const url = (name: string) => 'url(#' + prefix + name + ')';
  const instance = (name: string, x: number, y: number, s = 1) =>
    g(x, y, s, '<use href="#' + prefix + name + '"/>');
  let seed = 3562;
  const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const range = (a: number, b: number) => +(a + rand() * (b - a)).toFixed(2);
  let defs = '';
  const def = (id: string, child: string) => {
    defs += '<g id="' + prefix + id + '">' + child + '</g>';
  };
  const gradient = (id: string, colors: string[], radial = false) => {
    const tag = radial ? 'radialGradient' : 'linearGradient';
    defs +=
      '<' +
      tag +
      ' id="' +
      prefix +
      id +
      '" ' +
      (radial ? '' : 'x1="0%" x2="0%" y1="0%" y2="100%"') +
      '>' +
      colors
        .map((c, i) => {
          // Native SVG expects alpha on the stop, independently of its RGB value.
          const opacity = c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1;
          return (
            '<stop offset="' +
            i / (colors.length - 1) +
            '" stop-color="' +
            c.slice(0, 7) +
            '" stop-opacity="' +
            opacity +
            '"/>'
          );
        })
        .join('') +
      '</' +
      tag +
      '>';
  };
  gradient(
    'sky',
    tint(['#79a6f6', '#adc9ff', '#ffdfc9', '#ffb988'], ['#090e31', '#162c84', '#4f54bd', '#ed8cb7']),
  );
  gradient('sun', [tint('#fff4bd', '#f6d7ff'), tint('#ffea9c88', '#c7b6ff44'), '#fcd39900'], true);
  gradient('wall', tint(['#eeaf85', '#ffe0a7', '#fff0c6'], ['#413468', '#866493', '#d08d6e']));
  gradient('roof', [colors.roof, colors.roofLight, colors.roof]);
  gradient('paving', tint(['#fff2c6', '#ffd99a', '#da9980'], ['#f5bd75', '#8e658a', '#423875']));
  gradient('room', tint(['#704360', '#b27572', '#eeb286'], ['#502459', '#f59a3e', '#923461']));
  gradient('hall', tint(['#fffad3', '#ffdf59', '#e99440'], ['#ffffa8', '#ffb326', '#d06b19']), true);
  gradient('gleam', ['#fffbcb', '#ffbc4d88', '#ff901100'], true);
  const shadow = night ? colors.iron : colors.edge,
    gold = night ? colors.trim : colors.highlight;
  const ivory = tint('#fff1cf', '#e19874'),
    pink = tint('#e5a37a', '#865074');
  const lower = colors.rail;
  const petals = tint(
    ['#482772', '#74378d', '#a456b6', '#c677d9', '#f9abf1', '#ffd3f5'],
    ['#160f49', '#282176', '#433595', '#7759db', '#a688f1', '#dfbada'],
  );
  const leaves = tint(
    ['#273853', '#315251', '#557442', '#86963e', '#b3c542', '#f6d958'],
    ['#061a39', '#072857', '#073b62', '#0a556f', '#449194', '#a1bc6a'],
  );
  // Repeat small, deterministic clusters at different depths.
  function bunch(id: string, colors: string[]) {
    let paths = colors.map(() => ''),
      body = '';
    for (let j = 0; j < 115; j++) {
      const a = rand() * Math.PI * 2,
        dist = Math.sqrt(rand());
      const x = +(Math.cos(a) * dist * 25).toFixed(1),
        y = +(Math.sin(a) * dist * 17).toFixed(1);
      const s = range(0.5, 5.8);
      const index = Math.max(0, Math.min(colors.length - 1, Math.floor(2.1 - y / 9 + x / 21 + range(-1.6, 2))));
      paths[index] += 'M' + x + ' ' + y + 'a' + s + ' ' + s + ' 0 1 1 .1 0Z';
    }
    body += dot(0, 0, 16, colors[1]);
    paths.forEach((d, i) => (body += p(d, colors[i])));
    def(id, body);
  }
  bunch('bloom', petals);
  bunch('leaf', leaves);
  def(
    'cloud',
    repeat(18, (i) => dot(i * 5, 10 - Math.sin(i / 4) * 5, range(4, 16), tint('#fff2d5', '#8f74ac'))) +
      p('M-7 15 Q9 28 29 17 Q40 26 66 18 Q73 26 94 14Z', tint('#efbbac', '#5d5296')),
  );
  let scene = r(0, 0, 400, 277, url('sky')) + dot(344, 212, 142, url('sun'));
  if (night) {
    scene +=
      repeat(80, () => dot(range(0, 400), range(0, 195), range(0.22, 0.88), '#fff8e9')) +
      dot(285, 73, 28, url('sun')) +
      p('M289 60A13 13 0 1 1 273 79 A14 14 0 0 0 289 60', '#fff1c3');
  }
  scene +=
    '<g opacity="' +
    tint('.88', '.42') +
    '">' +
    instance('cloud', 282, 119, 1.55) +
    instance('cloud', 354, 92, 1.05) +
    instance('cloud', -12, 167, 1.5) +
    instance('cloud', 93, 192, 0.59) +
    instance('cloud', 232, 176, 0.42) +
    '</g>';
  scene +=
    p(
      'M0 227L56 210L84 231L115 219L140 230L175 220L202 239L253 211L271 221L307 208L366 234L410 226V312H0Z',
      tint('#9d9cbd', '#514789'),
    ) +
    p('M0 254Q60 198 130 243Q161 226 209 247Q252 199 302 240Q361 203 400 243V294H0Z', tint('#7a88ae', '#292c67'));
  for (const [x, y, s] of [
    [268, 163, 0.5],
    [279, 158, 0.7],
    [290, 163, 0.45],
    [295, 154, 0.52],
    [302, 145, 0.75],
  ])
    scene += g(x, y, s, p('M-6 0Q-1 -1 0 2Q2 -1 6 0Q1 1 0 4Q-1 1-6 0', tint('#584b7b', '#e7bbbc')));
  scene += r(0, 372, 400, 140, url('paving'));
  // Glass doors behind a shaded arcade, with turned balusters and potted plants.
  def(
    'bay',
    r(0, 0, 30, 39, url('wall')) +
      p('M3 39V16A12 12 0 0 1 27 16V39Z', url('room'), pink, 1.2) +
      p('M3 38V16Q3 1 18 4Q6 5 6 19V38Z', shadow) +
      r(10, 17, 12, 22, shadow) +
      r(11, 19, 10, 18, night ? gold : colors.roofLight) +
      r(15, 18, 1.5, 19, shadow) +
      r(10, 24, 12, 1.5, shadow) +
      r(0, 15, 5.2, 1.8, ivory) +
      r(25, 15, 5.2, 1.8, ivory) +
      (night ? dot(15, 13, 13, url('gleam')) + dot(15, 13, 1.5, '#ffffb5') : ''),
  );
  def(
    'rail',
    r(3, 28, 24, 1.75, lower) +
      repeat(9, (i) => r(4 + i * 2.7, 29, 1.35, 8, lower)) +
      r(0, 36, 30, 3, lower) +
      r(0, 36, 30, 0.8, ivory),
  );
  def(
    'vase',
    p('M-5 0H5L3 7H-3Z', '#b75436') +
      r(-6, -0.5, 12, 2, '#ed9262') +
      instance('leaf', 0, -2, 0.3) +
      instance('bloom', 2, -6, 0.22),
  );
  scene += r(-5, 271, 410, 123, url('wall'));
  for (let row = 0; row < 3; row++) {
    const y = 274 + row * 39;
    for (let j = 0; j < 14; j++) {
      const x = j * 30 - 10;
      scene += instance('bay', x, y);
      if (row < 2) scene += instance('rail', x, y);
      if ((j + row) % 3 === 0 && row < 2) scene += instance('vase', x + 18, y + 31, 0.85);
    }
    scene += r(-5, y - 2, 410, 2, lower) + r(-5, y, 410, 1, ivory);
  }
  scene +=
    p('M-7 271L39 251H361L410 271Z', url('roof')) +
    repeat(3, (i) => r(37 - i * 12, 254 + 5 * i, 328 + i * 24, 1, colors.roofGlint + '55')) +
    repeat(58, (i) => line('M' + (36 + i * 5.8) + ' 254 l' + (i - 29) * 0.25 + ' 16', shadow, 0.45)) +
    r(-4, 270, 409, 3, shadow) +
    r(-4, 273, 409, 1, gold);
  // Central bell tower, clock, porch and flag.
  scene +=
    r(199, 140, 1.6, 43, shadow) +
    dot(200, 140, 1.8, gold) +
    p('M201 142q10 0 19 7v6q-8-6-19-7Z', '#fb8c26') +
    p('M201 148q10 0 19 7v6q-8-6-19-7Z', '#fffff3') +
    p('M201 154q10 0 19 7v6q-8-6-19-7Z', '#16815c') +
    dot(210, 153.8, 2, '#153874') +
    r(178, 192, 44, 58, url('wall')) +
    p('M173 192L200 174L227 192Z', url('roof'), shadow, 1.25) +
    r(172, 192, 56, 4, shadow) +
    r(174, 195, 52, 1.2, gold) +
    p('M188 236V215a12 12 0 0 1 24 0V236Z', url('room'), ivory, 2) +
    line('M200 204V216', shadow, 1.5) +
    dot(200, 224, 2.4, shadow) +
    p('M192 223Q195 222 195 216A5 5 0 0 1 205 216Q205 222 208 223Z', gold, shadow, 1.3) +
    r(168, 252, 64, 137, url('wall')) +
    r(168, 255, 5, 132, pink) +
    r(226, 255, 6, 132, ivory);
  def(
    'gable',
    p('M-38 0L0 -20 38 0Z', url('roof'), shadow, 2) +
      p('M-27 -2L0 -15 27 -2Z', lower) +
      r(-39, -1, 78, 5, shadow) +
      r(-38, 3, 76, 1.4, gold) +
      repeat(8, (i) => r(-30 + i * 8.2, 4, 3.2, 4, lower)),
  );
  scene +=
    instance('gable', 200, 254) +
    dot(200, 282, 15.2, lower) +
    dot(200, 282, 13.6, tint('#fff2ce', '#ffde7d')) +
    repeat(
      12,
      (i) =>
        '<g transform="rotate(' +
        i * 30 +
        ' 200 282)">' +
        r(199.65, 269.6, 0.7, i % 3 === 0 ? 2.4 : 1.4, shadow) +
        '</g>',
    ) +
    line('M191 276L200 282L207 275', shadow, 1.15) +
    dot(200, 282, 1.2, shadow) +
    instance('gable', 200, 320, 1.06) +
    p('M177 388V356A23 23 0 0 1 223 356V388Z', url('room'), lower, 2) +
    p('M181 388V356A19 19 0 0 1 219 356V388Z', url('hall'), gold, 1.5) +
    line('M181 356H219M200 356V337M200 356L187 343M200 356L213 343', ivory, 1) +
    r(185, 357, 30, 31, colors.trim) +
    r(189, 359, 22, 29, '#ffefb0') +
    p('M185 358L193 365V382L185 388Z M215 358L207 365V382L215 388Z', '#bc6334') +
    line('M189 358V385M211 358V385M193 365H207V382H193Z', ivory, 1.2) +
    p('M194 382V373A6 6 0 0 1 206 373V382Z', tint('#fffbdb', '#ce7323')) +
    line('M193 382Q200 379 207 382L211 386H189Z', gold, 1) +
    r(172, 355, 7, 33, ivory) +
    r(221, 355, 7, 33, ivory) +
    r(169, 351, 12, 4, pink) +
    r(219, 351, 12, 4, pink) +
    repeat(4, (i) => r(170 - i * 3, 387 + i * 2.6, 60 + i * 6, 2.6, i % 2 ? pink : shadow)) +
    dot(200, 353, 17, url('gleam'));

  // Jacarandas and framing branches.
  def(
    'tree',
    line('M0 98Q4 30-4 0M1 69Q-9 34-22 27M0 53Q22 45 25 11', '#563551', 5) +
      instance('leaf', -9, 27, 1.15) +
      instance('leaf', 14, 25, 0.92) +
      instance('bloom', 3, 5, 1.15) +
      instance('bloom', -23, 16, 0.83) +
      instance('bloom', 29, 14, 0.79) +
      instance('bloom', 7, 26, 0.68),
  );
  scene +=
    instance('tree', 146, 350, 0.4) +
    instance('tree', 254, 350, 0.4) +
    instance('vase', 162, 379, 1.2) +
    instance('vase', 238, 379, 1.2);
  for (let j = 0; j < 14; j++) {
    scene += instance('leaf', j * 11, 385, range(0.2, 0.5)) + instance('leaf', 400 - j * 11, 385, range(0.2, 0.5));
  }
  scene +=
    line(
      'M-20 279Q6 214 9 148Q24 100 52 103M8 151Q50 58 97 33M46 77Q28 44 18 25M421 275Q400 180 362 179M374 189L392 139',
      shadow,
      8,
    ) + line('M0 188Q17 138 48 130L97 95M58 124L60 53M396 239L394 172L355 149M371 177L330 204', shadow, 3);
  for (const [x, y, s] of [
    [1, 218, 1.24],
    [33, 202, 1.53],
    [69, 214, 0.88],
    [7, 193, 1.75],
    [38, 188, 1],
    [397, 222, 1.31],
    [365, 221, 1.04],
    [371, 191, 1.4],
    [396, 195, 1.42],
  ])
    scene += instance('leaf', x, y, s);
  for (const [x, y, s] of [
    [3, 113, 1.3],
    [35, 117, 1.12],
    [69, 117, 0.9],
    [83, 103, 1.28],
    [41, 90, 1.34],
    [8, 70, 1.65],
    [56, 57, 1.1],
    [82, 27, 1.47],
    [99, 18, 1.25],
    [33, 20, 1.53],
    [7, -2, 2.52],
    [58, -3, 1.7],
    [389, 135, 1.56],
    [349, 176, 1.1],
    [385, 167, 1.36],
    [330, 189, 0.88],
    [406, 151, 0.94],
  ])
    scene += instance('bloom', x, y, s);
  for (const [x, y] of [
    [343, 175],
    [380, 159],
    [57, 114],
    [82, 100],
    [78, 38],
    [9, 121],
  ]) {
    scene += repeat(22, () =>
      dot(x + range(-17, 17), y + range(4, 26), range(0.6, 2.4), petals[Math.floor(rand() * 6)]),
    );
  }
  // Parked bus with separate wheels, window panes and curved hood.
  def('wheel', dot(0, 0, 5.5, '#241c36') + dot(0, 0, 2.8, '#8c7184') + dot(0, 0, 1.5, '#443750'));
  scene += g(
    0,
    363,
    1,
    p('M2 28V6Q2 0 9 0H74Q80 0 81 5L86 17Q90 17 90 22V28Z', tint('#ffbb27', '#e68425'), shadow, 0.8) +
      r(3, 18, 83, 2, shadow) +
      r(2, 24, 88, 1, shadow) +
      r(4, 2, 71, 1.4, '#fff28e') +
      repeat(
        7,
        (i) => r(6 + i * 9.5, 5, 8, 11, shadow, 1) + r(6.5 + i * 9.5, 5, 7.3, 5, tint('#9ba4c0', '#545279'), 1),
      ) +
      p('M74 5H79L83 16H74Z', '#56496e') +
      r(77, 21, 13, 3, ivory, 1) +
      instance('wheel', 16, 27) +
      instance('wheel', 72, 27),
  );
  scene += p('M0 401L155 400L86 500H0ZM400 401L245 400L314 500H400Z', leaves[1]);
  scene +=
    repeat(20, (i) => line('M' + (23 + i * 18.5) + ' 500L' + (133 + i * 7.1) + ' 400', '#b85a6e44', 0.7)) +
    repeat(9, (i) => line('M0 ' + (401 + i * i * 1.5) + 'H400', '#9a547444', 1));
  for (let i = 0; i < 20; i++) {
    const scale = 0.56 + Math.sin(i / 7) * 0.4;
    scene += instance('leaf', i * 6, 414 - i * 0.32, scale) + instance('leaf', 400 - i * 6, 414 - i * 0.32, scale);
    if (i < 15) scene += instance('leaf', i * 7, 442, scale) + instance('leaf', 400 - i * 7, 442, scale);
  }
  let highlights = '';
  for (let i = 0; i < 14; i++) {
    const x = 137 - i * 10,
      y = 402 + i * 4.7,
      s = 0.39 + i * 0.034;
    scene += instance('leaf', x, y, s) + instance('leaf', 400 - x, y, s);
    for (let j = 0; j < 9; j++) {
      const dx = range(-12, 12),
        dy = range(-18, -2) * s;
      for (const [cx, radius] of [
        [x + dx, range(0.8, 2.4)],
        [400 - x + dx, range(0.7, 2.2)],
      ]) {
        highlights +=
          'M' + cx.toFixed(2) + ' ' + (y + dy).toFixed(2) + 'a' + radius + ' ' + radius + ' 0 1 1 .1 0Z';
      }
    }
  }
  scene += p(highlights, gold);
  const paving = ['', ''];
  for (let i = 0; i < 62; i++) {
    const x = range(105, 295),
      y = range(398, 449),
      s = range(0.5, 1.5);
    paving[Number(i % 3 === 0)] +=
      'M' + x + ' ' + y + 'l' + 2 * s + ' -' + s + 'h' + 3 * s + 'l-' + s + ' ' + s + 'Z';
  }
  scene += p(paving[0], petals[3]) + p(paving[1], ivory);
  if (!night) scene += dot(386, 180, 74, url('sun'));
  return '<svg viewBox="0 0 400 500"><defs>' + defs + '</defs>' + scene + '</svg>';
}

export function gateArt(id: string, colors: CampusPalette) {
  const brass = 'url(#gold' + id + ')',
    iron = 'url(#iron' + id + ')';
  let s = `<svg viewBox="0 0 218 224" xmlns="http://www.w3.org/2000/svg"><defs>
    <linearGradient id="gold${id}">
      <stop offset="0" stop-color="${colors.foil}"/><stop offset="0.27" stop-color="${colors.trim}"/>
      <stop offset="0.59" stop-color="${colors.highlight}"/><stop offset="1" stop-color="${colors.trim}"/>
    </linearGradient>
    <linearGradient id="iron${id}">
      <stop offset="0" stop-color="${colors.iron}"/><stop offset="0.45" stop-color="${colors.edge}"/>
      <stop offset="0.85" stop-color="${colors.rail}"/><stop offset="1" stop-color="${colors.roofLight}"/>
    </linearGradient></defs>`;
  for (let j = 0; j < 11; j++) {
    const x = 8 + j * 18.75,
      y = 56 + 15 * Math.cos(((x - 10) / 202) * Math.PI);
    s +=
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ')">' +
      '<path d="M-2.3 2h4.6v161h-4.6Z" fill="' +
      iron +
      '"/>' +
      '<path d="M0 -14Q1 -10 5 -5L1.5 1h-3L-5 -5Q-1 -10 0 -14Z" fill="' +
      brass +
      '"/>' +
      '<rect x="-3.8" y="1" width="7.6" height="2" rx="1" fill="' +
      brass +
      '"/></g>';
  }
  const arc = 'M-2 75C85 75 117 45 216 45';
  s +=
    '<g fill="none"><path d="' +
    arc +
    '" stroke="' +
    colors.iron +
    '" stroke-width="7"/><path d="' +
    arc +
    '" stroke="' +
    colors.trim +
    '" transform="translate(0 -3.5)" stroke-width="2.2"/>' +
    '<path d="' +
    arc +
    '" transform="translate(0 20)" stroke="' +
    colors.edge +
    '" stroke-width="3"/><path d="M-2 168H218M-2 184H218" stroke="' +
    colors.iron +
    '" stroke-width="5"/></g>';
  for (let j = 0; j < 11; j++) {
    const x = 17.5 + j * 18.75;
    s +=
      '<circle cx="' +
      x +
      '" cy="' +
      (71 + 15 * Math.cos(((x - 10) / 202) * Math.PI)) +
      '" r="7.3" fill="none" stroke="' +
      colors.edge +
      '" stroke-width="1.8"/>';
  }
  s +=
    '<path d="M0 184h216v50H0Z" fill="' +
    colors.iron +
    '"/><path d="M0 188H216" stroke="' +
    colors.foil +
    '" stroke-width="1.5"/>' +
    '<rect x="205" y="36" width="12" height="198" rx="1.5" fill="' +
    iron +
    '"/>' +
    '<path d="M211 10C212 17 221 20 216 26L212 31H210L206 26C201 20 210 17 211 10ZM204 30H218V33H204ZM203 34H219V37H203Z" fill="' +
    brass +
    '"/>' +
    '<path d="M206 40.5H216M206 48.5H216M206 163H216M206 61H216M206 148H216" stroke="' +
    colors.trim +
    '" stroke-width="2"/></svg>';
  return s;
}

export function floweringBranch(foil: string, colors: readonly [string, string], pollen: string) {
  const leaf = (x: number, y: number, rotation: number, s: number) =>
    '<path transform="translate(' +
    x +
    ' ' +
    y +
    ') rotate(' +
    rotation +
    ') scale(' +
    s +
    ')" d="M0 0Q-7 -4 -3 -15Q4 -7 0 0"/>';
  const flower = (x: number, y: number, s: number, angle: number) => {
    let out = '<g transform="translate(' + x + ' ' + y + ') rotate(' + angle + ') scale(' + s + ')">';
    for (let i = 0; i < 5; i++) {
      out +=
        '<path transform="rotate(' +
        72 * i +
        ')" fill="' +
        colors[i % 2] +
        '" d="M0 0C-8 -3 -5 -11 -2 -10L0 -8.7L2 -10C6 -10 7 -2 0 0Z"/>';
    }
    return out + '<circle r="2.45" fill="' + pollen + '"/><circle r="1" fill="#fff7cd"/></g>';
  };
  let s =
    '<g fill="' +
    foil +
    '"><path d="M76 101Q43 99 25 62M53 95Q38 86 12 87M30 73L19 69" fill="none" stroke="' +
    foil +
    '" stroke-width="1.12" stroke-linecap="round"/>';
  [
    [27, 66, -14, 0.88],
    [31, 73, -52, 0.87],
    [35, 79, 30, 0.77],
    [46, 90, -31, 0.96],
    [54, 95, 38, 0.82],
    [59, 97, -80, 1.15],
    [65, 99, 40, 0.82],
    [25, 87, -99, 0.75],
    [20, 87, -59, 0.65],
  ].forEach((leafArgs) => (s += leaf(leafArgs[0], leafArgs[1], leafArgs[2], leafArgs[3])));
  s += '<circle cx="14" cy="79" r="1.35"/><circle cx="43" cy="98" r="1.1"/>';
  const branch = s + flower(35, 87, 0.84, 20) + flower(24, 70, 0.61, -8) + '</g>';
  return (
    '<svg viewBox="0 0 200 110">' + branch + '<g transform="translate(200 0) scale(-1 1)">' + branch + '</g></svg>'
  );
}

export const buttonArt =
  '<svg viewBox="0 0 344 60" preserveAspectRatio="none">' +
  '<path d="M-10 2C38 22 30 66 128 63H-10Z" fill="#fff" opacity=".07"/>' +
  '<path d="M208 -8C289 7 279 51 364 45V-8Z" fill="#fff" opacity=".045"/>' +
  '<g fill="none" stroke="#fff" stroke-width=".7" opacity=".18">' +
  '<path d="M-4 12C31 26 42 68 131 65M-8 21C39 43 37 73 127 70"/>' +
  '<path d="M224 -9C279 4 305 57 366 35M247 -9C284 1 317 49 364 24"/></g>' +
  '<path d="M-5 44C28 55 59 5 72 26S44 38 78 29L106 23" stroke="#fff" stroke-width="1.35" stroke-linecap="round" stroke-dasharray="2.2 5.2" opacity=".52" fill="none"/>' +
  '<circle cx="300" cy="30" r="1.3" fill="#fff"/></svg>';
export const foldedPlane = (colors: CampusPalette) =>
  '<svg viewBox="0 0 32 28">' +
  '<path d="M1 10.8L31 1 21.8 27 13 18 9 23 8 15Z" fill="#fff"/>' +
  '<path d="M8 15L31 1 13 18 9 23Z" fill="' +
  colors.fold +
  '"/>' +
  '<path d="M9 23L11.5 16.5 15.3 19Z" fill="' +
  colors.foldShade +
  '"/>' +
  '<path d="M11.5 16.5L31 1 21.8 27Z" fill="' +
  colors.highlight +
  '"/></svg>';

export const glyphs = {
  back: [22, 'M20 12H4m7-7-7 7 7 7'],
  chevron: [19, 'M9 5l7 7-7 7'],
  cap: [21, 'M1.4 9L12 3.8 22.6 9 12 14.2ZM5.2 11v5c4 3.8 9.6 3.8 13.6 0v-5m3.8-2v6'],
  globe: [18, 'M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0M3 12h18M12 2.5c-5 4-5 15 0 19 5-4 5-15 0-19'],
  down: [14, 'm6 9 6 6 6-6'],
  moon: [21, 'M20.7 14A9.1 9.1 0 0 1 10.1 3.2 9.1 9.1 0 1 0 20.7 14Z'],
  sun: [
    22,
    'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  ],
  help: [
    19,
    'M3 13v-2a9 9 0 1 1 18 0v5.2C21 19 19 21 16.2 21H14M5 11H4a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2Zm14 0h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2ZM12 21h2',
  ],
  email: [
    21,
    'M5.5 4.5h13a3.5 3.5 0 0 1 3.5 3.5v8a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 2 16V8a3.5 3.5 0 0 1 3.5-3.5ZM3 7l7.5 5.35a2.6 2.6 0 0 0 3 0L21 7',
  ],
  lock: [
    21,
    'M7 10V7a5 5 0 0 1 10 0v3M6.8 10h10.4Q20 10 20 13v5.5q0 3-2.8 3H6.8q-2.8 0-2.8-3V13q0-3 2.8-3ZM12 14.5V17',
  ],
  eye: [20, 'M1.5 12Q5.5 4.9 12 4.9T22.5 12Q18.5 19.1 12 19.1T1.5 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0'],
  hide: [
    20,
    'm3 3 18 18M6.1 6.7Q3 9 1.5 12q7.3 11 15.6 5.8M10.5 5.1Q18 4.4 22.5 12l-2.6 3.5M9.7 10Q7.5 15.6 14 14.5',
  ],
} as const;
