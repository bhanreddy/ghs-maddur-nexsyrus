import React, { memo, useId } from "react";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Text, Use } from "react-native-svg";
import type { CampusDesign } from "../../../services/schoolSettingsService";
import { CampusLayout, mix } from "./geometry";

type Props = {
  layout: CampusLayout;
  design: CampusDesign;
  primary: string;
  accent: string;
  dark: boolean;
  name: string;
  hour: number;
  pending?: boolean;
  preview?: boolean;
};
const repeat = (n: number, draw: (i: number) => React.ReactElement) =>
  Array.from({ length: n }, (_, i) => draw(i));
const at = (x: number, y: number, s = 1) => `translate(${x} ${y}) scale(${s})`;
const facade = "matrix(1 -0.14 0 1 0 0)";
const ground = "matrix(1 -0.14 0.68 0.5 0 0)";

// Buildings share an oblique projection. The front face runs along the x axis.
// Windows, steps, kerbs, tree crowns and even the buses are vector primitives.
function CampusScene({ layout, design, primary, accent, dark, name, hour, pending, preview }: Props) {
  const id = "c" + useId().replace(/[^a-z0-9]/gi, "");
  const ref = (key: string) => `url(#${id}${key})`;
  const { w, h, s, places: p, wing } = layout;
  const night = hour < 6 || hour >= 19;
  const golden = hour < 9 || hour >= 16;
  const sky = dark ? "#191E28" : night ? "#ECEAF0" : golden ? "#F9F3E9" : "#F8F8F6";
  const stone = dark ? "#59606B" : "#F0EDE8";
  const light = dark ? "#838995" : "#FFFFFF";
  const shadow = dark ? "#282E3A" : "#BCB6B0";
  const shade = dark ? "#101521" : "#706B69";
  const edge = mix(stone, shade, 0.19);
  const glass = night ? mix("#EEB572", stone, 0.22) : dark ? "#303847" : "#969191";
  const roof = ref("roof"),
    wall = ref("wall"),
    pane = ref("glass");
  const heritage = design === "heritage",
    curved = design === "courtyard";
  const gradient = (key: string, a: string, b: string, c: string, horizontal = false) => (
    <LinearGradient
      id={id + key}
      x1="0%"
      y1="0%"
      x2={horizontal ? "100%" : "25%"}
      y2={horizontal ? "0%" : "100%"}
    >
      <Stop offset="0%" stopColor={a} />
      <Stop offset="55%" stopColor={b} />
      <Stop offset="100%" stopColor={c} />
    </LinearGradient>
  );
  const use = (key: string, x: number, y: number, k = 1, i?: number) => (
    <Use key={i} href={"#" + id + key} transform={at(x, y, k)} />
  );
  const steps = (count: number, width: number) =>
    repeat(count, (i) => (
      <G key={i} transform={at(i * 3, i * 3)}>
        <Path fill={shadow} d={`M-${width} 0h${width * 2}v3h-${width * 2}z`} />
        <Path fill={light} d={`M-${width} 0l-4 -3h${width * 2}l4 3z`} />
      </G>
    ));
  function block(key: string, floors: number, bays: number, main = false) {
    const bw = bays * 25 + 16,
      bh = floors * 32 + 10;
    const color = main ? primary : stone;
    return (
      <G id={id + key} transform={facade}>
        <G transform={at(-bw / 2 + 14, 0)}>
          <Path d={`M-39 -34h${bw}l88 49h-${bw + 12}Z`} fill={shade} opacity={0.2} />
          <Path d={`M0 0l-42 -36v-${bh}l42 36Z`} fill={main ? mix(color, "#130D20", 0.44) : shadow} />
          <Rect y={-bh} width={bw} height={bh} fill={main ? ref("brand") : wall} />
          {repeat(floors, (f) => (
            <G key={f} transform={at(0, -32 * f)}>
              <G transform="matrix(1 .86 0 1 -38 -33)">
                <Rect y={-26} width={33} height={20} fill={shade} />
                <Path d="M1 -6v-20m8 0v20m8 0v-20m8 0v20m8 0v-20" stroke={color} strokeWidth={2.5} />
              </G>
              <Rect x={8} y={-30} width={bw - 16} height={main ? 32 : 25} fill={pane} />
              {repeat(bays, (i) => (
                <G key={i} transform={at(8 + i * 25, -30)}>
                  <Path d="M0 1h25M0 11h25M12 0v27" stroke={shade} strokeWidth={1} />
                  <Path fill={light} opacity={0.22} d="M10 1h9L9 25H1Z" />
                  {heritage && <Path fill={color} d="M0 0h25v14Q12 -9 0 14Z" />}
                  <Path d="M0 0v29" stroke={main ? shade : stone} strokeWidth={main ? 1.8 : 4} />
                  <Path d="M2 1v25" stroke={main ? light : shade} strokeWidth={0.7} opacity={0.52} />
                </G>
              ))}
              {!main && <Path fill={light} d={`M4 -5h${bw - 6}l4 4h-${bw - 5}Z`} />}
            </G>
          ))}
          <Path
            d={`M0 -${bh}l-42 -36h${bw}l42 36Z`}
            fill={main ? ref("top") : roof}
            stroke={light}
            strokeWidth={1.4}
          />
          <Path
            d={`M-32 -${bh + 31}h${bw - 12}l29 26h-${bw - 12}Z`}
            fill="none"
            stroke={main ? primary : edge}
            strokeWidth={3}
          />
          {heritage && !main ? (
            <Path d={`M-42 -${bh + 36}l35 -10h${bw - 31}l38 46H0Z`} fill={shadow} />
          ) : (
            <G transform={at(8, -bh - 11)}>
              <Path fill={shade} opacity={0.24} d="M0 0h46l20 8H8Z" />
              <Path fill={stone} d="M0 0v-8h44v8Z" />
              <Path fill={shadow} d="M0 0l-16 -14v-8L0 -8Z" />
              <Path fill={light} d="M0 -8l-16 -14h44l16 14Z" />
            </G>
          )}
          {main && (
            <>
              <Rect x={bw - 46} y={-bh + 12} width={46} height={bh - 12} fill={primary} />
              {repeat(5, (i) => (
                <Rect
                  key={i}
                  x={bw - 41 + i * 8}
                  y={-bh + 16}
                  width={4}
                  height={bh - 23}
                  fill={ref("slat")}
                />
              ))}
              <Rect x={-2} y={-bh} width={15} height={bh} fill={primary} />
              <Rect x={0} y={-bh + 6} width={bw} height={3} fill={accent} />
            </>
          )}
          <G transform={at(bw / 2 - (main ? 12 : 0), 0)}>
            <Rect x={-18} y={-25} width={36} height={25} fill={shade} />
            <Path d="M0 0v-25M-18 -19h36" stroke={stone} strokeWidth={1.4} />
            {steps(4, 37)}
            <Path d="M-21 6v-26h57V6" stroke={shadow} strokeWidth={5} fill="none" />
            <Path d="M-20 6v-26h57V6" stroke={light} strokeWidth={2} fill="none" />
            <Path d="M-37 -32h78l15 13h-78Z" fill={roof} stroke={light} />
            <Path d="M-22 -19h78v4h-78Z" fill={main ? accent : stone} />
          </G>
          {main && heritage && (
            <G transform={at(bw / 2 - 10, -bh)}>
              <Path d="M-26 3v-57l-15 -12v55Z" fill={shadow} />
              <Path d="M-26 4v-59h52V4Z" fill={wall} />
              <Path d="M-43 -65l34 -36l38 47h-56Z" fill={primary} />
              <Path d="M-43 -65l34 -36l-18 47Z" fill={shade} opacity={0.5} />
              <Path d="M-30 -54h60M-30 -9h60" stroke={accent} strokeWidth={5} />
              <Circle cy={-32} r={16} fill={light} stroke={primary} strokeWidth={3} />
              <Path d="M0 -44v12l10 4" stroke={shade} strokeWidth={3} fill="none" />
            </G>
          )}
        </G>
      </G>
    );
  }
  const curvedHall = (
    <G id={id + "curve"}>
      <Ellipse cx={14} cy={2} rx={138} ry={30} fill={shade} opacity={0.25} />
      {repeat(3, (i) => (
        <G key={i} transform={at(0, -i * 31)}>
          <Path d="M-115 -48Q0 5 115 -48V-16Q0 37 -115 -16Z" fill={pane} />
          {repeat(21, (j) => (
            <Rect
              key={j}
              x={-111 + 11 * j}
              y={-22 - 0.002 * (j * 11 - 110) ** 2}
              width={2.7}
              height={31}
              fill={shade}
            />
          ))}
          <Path d="M-124 -22Q0 32 124 -22V-12Q0 42 -124 -12Z" fill={ref("brand")} stroke={light} />
        </G>
      ))}
      <Ellipse cy={-105} rx={124} ry={31} fill={ref("top")} stroke={light} strokeWidth={3} />
      <Ellipse cy={-105} rx={72} ry={17} fill={wall} stroke={accent} strokeWidth={4} />
      <Ellipse cy={-102} rx={58} ry={12} fill={shadow} />
      {use("tree", 0, -101, 0.85)}
      <G transform={at(0, 14)}>{steps(4, 40)}</G>
    </G>
  );
  const x = w / 2,
    y = h * 0.889;
  const gateName = name.trim().toUpperCase();
  const lines = gateName.split(/\s+/).reduce((rows: string[], word) => {
    const last = rows.length - 1;
    if (last < 0 || rows[last].length + word.length > 14) rows.push(word);
    else rows[last] += " " + word;
    return rows;
  }, []);
  const signSize = Math.min(10, 142 / Math.max(1, ...lines.map((l) => l.length)), 34 / lines.length);
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} accessible={false}>
      <Defs>
        {gradient("roof", edge, light, stone)}
        {gradient("wall", light, stone, edge, true)}
        {gradient("glass", mix(glass, shade, 0.5), glass, mix(stone, glass, 0.48))}
        {gradient("brand", mix(primary, "#000000", 0.21), primary, mix(primary, "#FFFFFF", 0.18), true)}
        {gradient("top", primary, mix(primary, light, 0.39), primary, true)}
        {gradient("slat", mix(primary, "#000000", 0.8), mix(primary, "#000000", 0.4), primary, true)}
        {gradient("ground", sky, stone, edge)}
        {gradient("leaf", light, edge, shadow)}
        <G id={id + "tree"}>
          <Ellipse cx={13} cy={1} rx={24} ry={6} fill={shade} opacity={0.19} />
          <Path d="M0 1V-41m0 29l-14 -18m14 8l11 -9" stroke={shade} fill="none" strokeWidth={2.3} />
          <Path
            d="M-18 -27Q-32 -44 -13 -49Q-9 -69 7 -58Q23 -60 20 -43Q36 -27 12 -23Q-3 -12 -18 -27Z"
            fill={ref("leaf")}
          />
          <Path
            d="M-17 -37Q-28 -47 -12 -52Q-5 -66 8 -57Q22 -55 11 -43Q2 -40 0 -32Q-3 -27 -17 -37Z"
            fill={ref("leaf")}
          />
          <Path
            d="M-16 -49l7 -6m7 7l8 -5M-9 -41l5 -3m16 7l7 -7"
            stroke={light}
            strokeWidth={3}
            strokeLinecap="round"
            opacity={0.72}
          />
        </G>
        <G id={id + "bus"}>
          <Ellipse cx={8} rx={55} ry={7} fill={shade} opacity={0.24} />
          <Path d="M-44 -6v-20l-9 -9h86l12 10v20Z" fill={roof} />
          <Rect x={-44} y={-26} width={90} height={23} rx={4} fill={wall} />
          <Path d="M-44 -6l-9 -9v-20l9 9Z" fill={shadow} />
          <Path d="M-44 -14h90" stroke={accent} strokeWidth={3} />
          {repeat(8, (i) => (
            <Rect key={i} x={-41 + i * 10.6} y={-24} width={9} height={9} rx={1.4} fill={shade} />
          ))}
          {[-28, 29].map((i) => (
            <Circle key={i} cx={i} cy={-4} r={5} fill={shadow} stroke={shade} strokeWidth={3} />
          ))}
        </G>
        {block("wing", 3, 9)}
        {block("annex", 1, 7)}
        {curved ? curvedHall : block("office", 3, 9, true)}
      </Defs>
      <Rect width={w} height={h} fill={ref("ground")} />
      <Path d={`M0 ${h * 0.29}L${w} ${h * 0.1}V${h * 0.81}H0Z`} fill={edge} opacity={0.44} />
      {repeat(preview ? 6 : 22, (i) =>
        use(
          "tree",
          ((i + 0.32) * w) / (preview ? 6 : 22),
          h * (0.28 + 0.043 * Math.sin(i * 3.6)),
          s * (0.8 + (i % 4) * 0.16),
          i,
        ),
      )}
      {use("annex", x - wing * 0.49, h * 0.25, s * 1.2)}
      {use("annex", x + wing * 0.39, h * 0.22, s * 1.34)}
      <Path
        fill="none"
        d={`M0 ${h * 0.65}L${w} ${h * 0.37}M${x - wing} ${h * 0.24}L${x + wing} ${h * 0.82}M${x} ${y}L${x} ${h * 0.48}`}
        stroke={stone}
        strokeWidth={69 * s}
      />
      {use("wing", p.classrooms.x, p.classrooms.y, p.classrooms.s)}
      {use("wing", p.staff.x, p.staff.y, p.staff.s)}
      {[-1, 1].map((side) => (
        <G key={side}>
          <G transform={`translate(${x} ${p.office.y - 23 * s}) scale(${side} 1) skewY(-10)`}>
            <Rect
              x={0}
              y={-33 * s}
              width={wing}
              height={33 * s}
              fill={pane}
              stroke={light}
              strokeWidth={5 * s}
            />
            {repeat(12, (i) => (
              <Rect key={i} x={(wing * i) / 12} y={-32 * s} width={2 * s} height={30 * s} fill={stone} />
            ))}
          </G>
          {repeat(6, (i) =>
            use(
              "tree",
              x + side * (wing * 0.45 + i * wing * 0.15),
              h * (0.455 + 0.033 * (i % 2)),
              s * (0.7 + (i % 3) * 0.18),
              i,
            ),
          )}
        </G>
      ))}
      <G transform={at(p.events.x, p.events.y, p.events.s)}>
        <G transform={ground}>
          <Rect
            x={-118}
            y={-141}
            width={247}
            height={184}
            rx={6}
            fill={stone}
            stroke={shadow}
            strokeWidth={5}
          />
          <Rect x={-109} y={-133} width={229} height={168} fill={primary} opacity={0.73} />
          <Path
            d="M-103 -126H114V28H-103ZM5 -126V28M-103 -75h45v49h-45M114 -75H69v49h45"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2}
          />
          <Circle cx={5} cy={-50} r={22} fill="none" stroke="#FFFFFF" strokeWidth={2} />
        </G>
        {[-1, 1].map((i) => (
          <G key={i} transform={at(i * 110 - 31, -25 - 15 * i)}>
            <Path d="M0 0v-41" stroke={shade} strokeWidth={3} />
            <Rect x={-11} y={-49} width={22} height={16} fill={light} stroke={shade} strokeWidth={2} />
            <Ellipse cy={-32} rx={8} ry={3} stroke={accent} strokeWidth={3} fill="none" />
          </G>
        ))}
      </G>
      {use(curved ? "curve" : "office", p.office.x, p.office.y, p.office.s)}
      {pending && (
        <Ellipse cx={x} cy={p.office.y + 22 * s} rx={46 * s} ry={7 * s} fill={accent} opacity={0.52} />
      )}
      {use("annex", p.admissions.x, p.admissions.y, p.admissions.s)}
      <Path
        d={`M${x} ${y}L${x + wing * 0.13} ${h * 0.78}L${x - wing * 0.14} ${h * 0.7}L${x + 14 * s} ${p.office.y + 18 * s}`}
        stroke={primary}
        strokeWidth={3.2 * s}
        strokeDasharray={[2 * s, 7 * s]}
        strokeLinecap="round"
        fill="none"
      />
      {curved && (
        <G transform={at(x + wing * 0.36, h * 0.69, s)}>
          {[53, 42, 31].map((r) => (
            <Ellipse key={r} rx={r} ry={r * 0.45} fill={stone} stroke={shadow} strokeWidth={3} />
          ))}
          {use("tree", 0, 0, 1.2)}
        </G>
      )}
      {[-1, 1].map((side) => (
        <G key={side}>
          {repeat(preview ? 2 : 6, (i) =>
            use(
              "tree",
              x + side * (wing * (0.39 + 0.11 * (i % 2))),
              h * (0.58 + 0.047 * i),
              s * (0.65 + (i % 3) * 0.12),
              i,
            ),
          )}
          {repeat(8, (i) =>
            use(
              "tree",
              x + side * (wing * 0.68 + i * wing * 0.13),
              h * (0.81 + 0.02 * (i % 2)),
              s * (0.82 + (i % 3) * 0.18),
              i,
            ),
          )}
        </G>
      ))}
      <Rect y={y} width={w} height={h - y} fill={shadow} />
      <Path
        fill="none"
        d={`M0 ${y + 38 * s}h${w}`}
        stroke={light}
        strokeWidth={2 * s}
        strokeDasharray={[25 * s, 22 * s]}
      />
      <Rect y={y - 23 * s} width={w} height={23 * s} fill={wall} />
      <Path d={`M0 ${y - 23 * s}H${w}`} stroke={light} strokeWidth={4 * s} />
      <G transform={at(x, y, s)}>
        <Path d="M-101 0v-53H121V0h-12v-42H9V0Z" fill={roof} stroke={edge} />
        <Path d="M-101 0l-14 -12v-52l14 11Z" fill={shadow} />
        <Path d="M-101 -53l-14 -11H108l13 11Z" fill={light} />
        <Rect x={9} y={-40} width={100} height={40} fill={edge} />
        {repeat(17, (i) => (
          <Rect key={i} x={12 + i * 5.8} y={-30} width={2} height={30} fill={shade} />
        ))}
        {lines.map((line, i) => (
          <Text
            key={i}
            x={-51}
            y={-23 + (i - (lines.length - 1) / 2) * signSize * 1.13}
            textAnchor="middle"
            fill={dark ? "#FFFFFF" : "#262228"}
            fontFamily="sans-serif"
            fontSize={signSize}
            fontWeight="bold"
          >
            {line}
          </Text>
        ))}
        {repeat(10, (i) => (
          <Path key={i} d={`M${i * 10 + 11} 6l18 20`} stroke={light} strokeWidth={6} />
        ))}
      </G>
      {use("bus", p.transport.x, p.transport.y + 12 * s, s)}
      {use("bus", p.transport.x - 125 * s, p.transport.y + 12 * s, s)}
      {use("bus", x + wing * 0.94, p.transport.y + 14 * s, s * 0.85)}
    </Svg>
  );
}
export default memo(CampusScene);
