import React, { memo, useId } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Use } from 'react-native-svg';

// Orthographic ground plane. The map and its accessible buttons share roof centres.
export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 735;
export const wings = [
  { x: 210, y: 188, slope: -0.46, flip: false, depth: 62 },
  { x: 500, y: 106, slope: -0.035, flip: false, depth: 12 },
  { x: 790, y: 188, slope: -0.46, flip: true, depth: 62 },
  { x: 188, y: 395, slope: 0.55, flip: false, depth: -75 },
  { x: 812, y: 395, slope: 0.55, flip: true, depth: -75 },
] as const;

const repeat = (n: number, draw: (i: number) => React.ReactElement) =>
  Array.from({ length: n }, (_, i) => draw(i));
const at = (x: number, y: number, s = 1) => `translate(${x} ${y}) scale(${s})`;

// Group leaf highlights by paint rather than mounting hundreds of native views per tree.
function foliage(seed: number) {
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const paths = ['', '', '', ''];
  for (let i = 0; i < 150; i++) {
    const a = rand() * Math.PI * 2,
      r = Math.sqrt(rand());
    const x = Math.round(Math.cos(a) * 34 * r),
      y = Math.round(Math.sin(a) * 26 * r);
    const light = Math.min(3, Math.max(0, Math.floor(1.85 - y * 0.055 + x * 0.023 + rand() * 1.8 - 1)));
    const n = Math.round(2 + rand() * 4);
    paths[light] += `M${x} ${y}q${n} -${n} ${2 * n} 0q-${n} ${n * 2} -${2 * n} 0Z`;
  }
  return paths;
}
const crowns = [foliage(17), foliage(29), foliage(85)];
const greens = [
  ['#254323', '#477328', '#7d9e31', '#b4c84e'],
  ['#16392c', '#27623d', '#50803e', '#92b944'],
  ['#324714', '#66842a', '#a1b93b', '#d3dc72'],
];

function Courtyard({ selected, dark }: { selected: number; dark: boolean }) {
  const prefix = 'yard' + useId().replace(/[^a-z0-9]/gi, '');
  const paint = (key: string) => 'url(#' + prefix + key + ')';
  const place = (key: string, x: number, y: number, k = 1, i?: number) => (
    <Use key={i} href={'#' + prefix + key} transform={at(x, y, k)} />
  );
  const gradient = (id: string, a: string, b: string, c: string, across = false) => (
    <LinearGradient id={prefix + id} x1="0%" y1="0%" x2={across ? '100%' : '20%'} y2="100%">
      <Stop offset="0%" stopColor={a} />
      <Stop offset="57%" stopColor={b} />
      <Stop offset="100%" stopColor={c} />
    </LinearGradient>
  );
  function building(i: number) {
    const { x, y, slope, flip, depth: d } = wings[i];
    const active = selected === i;
    const w = i === 1 ? 274 : 215,
      h = 110,
      b = 58;
    const lit = active ? '#ff9075' : '#fff7e5',
      mid = active ? '#e94d37' : '#edd9bc',
      shade = active ? '#aa3026' : '#b0957f';
    const wall = paint(active ? 'coral' : 'cream');
    const roof = paint(active ? 'redRoof' : 'roof');
    const end = d > 0 ? 0 : w,
      edge = d > 0 ? 1 : -1;
    const face = `matrix(1 ${slope} 0 1 0 0)`;
    const top = `matrix(1 ${slope} ${d / b} 1 0 0)`;
    return (
      <G
        transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1) translate(${-(w + d) / 2} ${-(w * slope + b) / 2})`}
      >
        <G transform={`matrix(${d / b} 1 0 1 ${end} ${end * slope})`}>
          <Rect width={b} height={h} fill={shade} />
          {repeat(3, (j) => (
            <G key={j} transform={at(0, j * 36)}>
              <Rect x={5} y={5} width={48} height={26} fill={paint('side')} />
              <Path d="M5 15h48M16 5v26m13 0V5m13 0v26" stroke="#958774" strokeWidth={2} />
              <Path d="M0 0H58" stroke={mid} strokeWidth={5} />
              <Path d="M0 4H58" stroke="#311f19" opacity={0.26} strokeWidth={3} />
            </G>
          ))}
          <Path d="M2 0v110M56 0v110" stroke={mid} strokeWidth={4} />
        </G>
        <G transform={`translate(${d} ${b}) ${face}`}>
          <Rect width={w} height={h} fill={wall} />
          <Rect x={7} y={5} width={w - 14} height={h - 6} fill={paint('pane')} />
          {repeat(3, (f) => (
            <G key={f} transform={at(0, 36 * f)}>
              <Rect x={6} y={0} width={w - 12} height={11} fill="#251f1b" opacity={0.43} />
              {repeat(8, (j) => (
                <G key={j} transform={at(6 + (j * (w - 12)) / 8, 0)}>
                  <Path d="M1 9h23M12 5v26" stroke="#373538" strokeWidth={1.4} />
                  <Path d="M6 10h8L5 28H1Z" fill="#fff" opacity={0.12} />
                </G>
              ))}
              {f < 2 && <Path d={`M4 24h${w - 8}M4 27h${w - 8}`} stroke="#71695f" strokeWidth={1.5} />}
              <Rect x={-1} y={30} width={w + 2} height={7} fill={mid} />
              <Rect x={-1} y={29} width={w + 2} height={2} fill={lit} />
            </G>
          ))}
          {repeat(9, (j) => (
            <G key={j} transform={at((j * (w - 8)) / 8, 0)}>
              <Rect width={8} height={h} fill={wall} />
              <Rect x={edge === 1 ? 0 : 6} width={2} height={h} fill={shade} />
              <Rect x={edge === 1 ? 7 : 0} width={1.5} height={h} fill={lit} />
            </G>
          ))}
          <Rect width={w} height={6} fill={mid} />
          <Rect y={h - 2} width={w} height={4} fill={shade} />
          <Rect x={w * 0.41} y={76} width={w * 0.18} height={32} fill="#302d2a" />
          <Path d={`M${w / 2} 77v31`} stroke={mid} strokeWidth={2} />
          <Rect x={w * 0.39} y={72} width={w * 0.22} height={6} fill={lit} />
        </G>
        <G transform={top}>
          <Rect width={w} height={b} fill={roof} stroke={lit} strokeWidth={3} />
          <Path d={`M2 2H${w - 2}L${w - 13} 12H2Z`} fill={shade} opacity={0.65} />
          <Rect x={5} y={6} width={w - 10} height={b - 11} stroke={mid} strokeWidth={2} fill="none" />
          <Rect x={w * 0.55} y={12} width={58} height={23} fill={shade} opacity={0.45} />
          <Path
            d={`M14 48h${w - 32}M35 6v45m45 0V6m45 0v45m45 0V6`}
            stroke={shade}
            strokeWidth={0.8}
            opacity={0.28}
          />
        </G>
        <G transform={`translate(${w * 0.63 + d * 0.57} ${w * 0.63 * slope + 19})`}>
          <Path d={`M0 0l${-d * 0.36} -21v-14L0 -14Z`} fill={shade} />
          <Rect width={44} height={14} y={-14} fill={mid} transform={face} />
          <Rect
            width={44}
            height={21}
            fill={lit}
            stroke={mid}
            transform={`translate(${-d * 0.36} -35) ${top}`}
          />
        </G>
      </G>
    );
  }
  const tree = (x: number, y: number, k: number, index: number) => place('tree' + (index % 3), x, y, k, index);
  return (
    <Svg width="100%" height="100%" viewBox="0 0 1000 735">
      <Defs>
        {gradient('cream', '#fff6e4', '#ead2b2', '#fff4db', true)}
        {gradient('coral', '#ff8568', '#e34a31', '#fe6948', true)}
        {gradient('roof', '#fff8e9', '#e1d3c0', '#f6e4c9', true)}
        {gradient('redRoof', '#ff8c6b', '#f46245', '#ff9774', true)}
        {gradient('pane', '#343d41', '#7a7566', '#363432')}
        {gradient('side', '#27292b', '#484746', '#62594e')}
        {gradient('grass', '#758c3e', '#afc54a', '#749345', true)}
        {gradient('court', '#496778', '#598dad', '#679bc2', true)}
        {gradient('road', '#ada8a1', '#d1c8bd', '#b5b0aa', true)}
        {crowns.map((paths, i) => (
          <G key={i} id={prefix + 'leaves' + i}>
            <Ellipse cy={2} rx={32} ry={23} fill={greens[i][0]} />
            {paths.map((d, j) => (
              <Path key={j} d={d} fill={greens[i][j]} />
            ))}
          </G>
        ))}
        {repeat(3, (i) => (
          <G id={prefix + 'tree' + i} key={i}>
            <Ellipse cx={-13} cy={1} rx={30} ry={11} fill="#362914" opacity={0.22} />
            <Path d="M-5 0L-1 -28l-16 -17 19 12 17 -15L4 -24 5 0Z" fill="#644729" />
            <Path d="M3 -25L4 0" stroke="#b88c57" strokeWidth={2} />
            {place('leaves' + i, 0, -53, 1)}
            {place('leaves' + i, -15, -37, 0.62)}
            {place('leaves' + i, 14, -38, 0.64)}
          </G>
        ))}
        <G id={prefix + 'bush'}>
          {place('leaves1', 0, 0, 0.48)}
          {place('leaves0', 9, -2, 0.31)}
        </G>
        <G id={prefix + 'bus'}>
          <Ellipse cx={-4} cy={6} rx={70} ry={10} opacity={0.24} fill="#211e15" />
          <Rect x={-63} y={-39} width={126} height={44} rx={7} fill="#e69b08" />
          <Path d="M-61 -37L-48 -50H59Q68 -50 70 -44L61 -37Z" fill="#ffe576" />
          <Path d="M62 3l10 -13v-33L62 -37Z" fill="#ae6503" />
          <Rect x={-63} y={-36} width={126} height={37} rx={4} fill="#ffbf0b" />
          <Rect x={-60} y={-32} width={23} height={21} rx={4} fill="#223642" />
          {repeat(7, (i) => (
            <Rect key={i} x={-33 + i * 13.3} y={-32} width={11.5} height={17} rx={2} fill="#343f44" />
          ))}
          <Path d="M-37 -9H61M-37 -5H61" stroke="#684413" strokeWidth={2} />
          <Path d="M-53 -31h7l-9 18h-5Z" fill="#7ba2ac" />
          <Path d="M-64 0h13M53 0h10" stroke="#343231" strokeWidth={4} />
          {[-39, 39].map((x) => (
            <G key={x}>
              <Circle cx={x} cy={3} r={10} fill="#262522" />
              <Circle cx={x} cy={3} r={5} fill="#b8b4a7" />
              <Circle cx={x} cy={3} r={2.5} fill="#565552" />
            </G>
          ))}
        </G>
      </Defs>
      <Path
        d="M12 269L353 80H621L958 232L984 417L786 661L291 693L161 636L4 432Z"
        fill="#433522"
        opacity={0.1}
      />
      <Path
        d="M30 238L380 65H620L970 238V420L760 635H240L30 420Z"
        fill="#b0997b"
        stroke="#988471"
        strokeWidth={12}
      />
      <Path
        d="M30 227L380 54H620L970 227V409L760 624H240L30 409Z"
        fill="#e7d9c4"
        stroke="#fff1da"
        strokeWidth={11}
      />
      <Path d="M62 244L386 74H614L938 244V400L734 593H266L62 400Z" fill={paint('grass')} />
      <Path
        d="M320 220H680L780 300V426L656 558H344L220 426V300Z"
        fill="none"
        stroke="#f5e7ca"
        strokeWidth={21}
      />
      <Path
        d="M307 234H695M500 206V344M240 315L441 346M760 315L559 346M345 510L225 485M655 510L775 485M500 547V632"
        stroke="#edd7b6"
        strokeWidth={21}
        fill="none"
      />
      <Path
        d="M15 257L320 108L652 105L952 233L854 341L651 226L319 248L64 376Z"
        fill="#283321"
        opacity={0.25}
      />
      {repeat(16, (i) => tree(80 + i * 56, 110 + Math.abs(i - 7.5) * 21, 0.7 + (i % 4) * 0.12, i))}
      {building(1)}
      {tree(347, 232, 1.15, 0)}
      {tree(654, 231, 1.2, 1)}
      {building(0)}
      {building(2)}
      {repeat(9, (i) => tree(i % 2 === 0 ? 55 + i * 5 : 943 - i * 5, 331 + 17 * i, 0.9 + (i % 3) * 0.2, i))}
      {repeat(8, (i) => place('bush', 383 + i * 33, 246 + Math.sin(i) * 4, 0.86, i))}
      <Ellipse cx={461} cy={343} rx={124} ry={48} fill="#2c441d" opacity={0.25} />
      <Ellipse cx={500} cy={350} rx={80} ry={39} fill="#8f7655" />
      <Ellipse cx={500} cy={344} rx={80} ry={39} fill="#fbebcc" />
      <Ellipse cx={500} cy={344} rx={71} ry={34} fill="#758838" />
      <Path
        d="M440 354Q475 350 474 293L404 227L491 266L476 195L513 269L583 217L533 295Q521 335 558 350L521 345L506 362L486 346Z"
        fill="#644732"
      />
      {repeat(12, (i) => (
        <Path
          key={i}
          d={`M${426 + i * 13} 227Q${472 + i * 6} 273 ${478 + i * 4} 320q0 16 ${(i - 6) * 4} ${23 + (i % 4) * 4}`}
          stroke={['#35281b', '#896244', '#b39160'][i % 3]}
          strokeWidth={1.5 + (i % 3)}
          fill="none"
        />
      ))}
      {repeat(10, (i) =>
        place('leaves' + (i % 2), 402 + i * 21, 246 - Math.sin(i * 0.35) * 39, 1.18 + (i % 3) * 0.18, i),
      )}
      {repeat(7, (i) => place('leaves' + ((i + 1) % 3), 419 + i * 27, 247 - Math.sin(i) * 11, 1.05, i))}
      {place('leaves0', 507, 183, 1.65)}
      {place('leaves2', 461, 203, 1.02)}
      {place('leaves1', 543, 229, 1.21)}
      <G transform="matrix(1 -.02 0 .65 500 473)">
        <Rect x={-161} y={-93} width={322} height={186} rx={2} fill="#dcb68d" />
        <Rect x={-154} y={-86} width={308} height={172} fill={paint('court')} />
        <G stroke="#fff5da" strokeWidth={2.7} fill="none">
          <Rect x={-145} y={-78} width={290} height={156} />
          <Circle r={25} />
          <Path d="M0 -78V78M-144 -28h60v56h-60M144 -28H84v56h60" />
          <Path d="M-145 -69C-26 -67 -26 67 -145 69M145 -69C26 -67 26 67 145 69" />
          <Circle cx={-84} r={18} />
          <Circle cx={84} r={18} />
        </G>
      </G>
      {[346, 654].map((x) => (
        <G key={x} transform={at(x, 473)}>
          <Path d="M0 0V-44" stroke="#494642" strokeWidth={4} />
          <Rect x={-11} y={-54} width={22} height={14} fill="white" stroke="#48443c" strokeWidth={2} />
          <Ellipse cy={-40} rx={7} ry={3} fill="none" stroke="#eb5729" strokeWidth={2} />
        </G>
      ))}
      <Path
        d="M37 422L120 411L345 558L299 616L207 599Z M723 559L885 407L962 429L794 608L681 604Z"
        fill="#263112"
        opacity={0.28}
      />
      {building(3)}
      {building(4)}
      {repeat(16, (i) =>
        tree(i < 8 ? 53 + i * 35 : 947 - (i - 8) * 35, 466 + (i % 8) * 21, 0.68 + (i % 4) * 0.12, i),
      )}
      {repeat(16, (i) => place('bush', 270 + i * 31, 590, i > 6 && i < 9 ? 0.01 : 1.15, i))}
      <Path d="M231 621H768L733 679L269 679Z" fill={paint('road')} />
      <Path d="M292 653H703" stroke="#fff8e7" strokeDasharray="21 13" strokeWidth={3} />
      <Path d="M230 622H428M572 622H770" stroke="#9d8268" strokeWidth={30} />
      <Path d="M230 617H428M572 617H770" stroke="#eddabe" strokeWidth={24} />
      {repeat(14, (i) => (
        <Rect key={i} x={233 + i * 14} y={607} width={5} height={18} fill="#b8a085" />
      ))}
      <Path d="M228 604H428M572 604H772" stroke="#fff8e4" strokeWidth={7} />
      <Rect x={436} y={588} width={128} height={41} fill="#332d28" />
      {repeat(23, (i) => (
        <Path key={i} d={`M${440 + i * 5.5} 588v41`} stroke="#928475" strokeWidth={2} />
      ))}
      <Path d="M429 631v-61h142v61" stroke="#aa8e71" strokeWidth={22} fill="none" />
      <Path d="M426 631v-65h142v65" stroke="#f7e6cb" strokeWidth={16} fill="none" />
      <Path d="M410 557l13 -11h168l-13 11Z" fill="#fff6e1" />
      <Rect x={410} y={557} width={168} height={12} fill="#e9cda8" />
      {place('bus', 623, 660, 1.08)}
      {dark && <Rect width={1000} height={735} fill="#121a30" opacity={0.19} />}
    </Svg>
  );
}
export default memo(Courtyard);
