import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useDashboardPalette, DashboardIcon } from "../primitives";
import { Campus } from "./useCampus";
import { campusLayout, clamp, inkFor, Place } from "./geometry";
import CampusScene from "./CampusScene";
import type { CampusLinks, Counts, Destination } from "./campusLinks";

type Props = {
  campus: Campus;
  width: number;
  height: number;
  now: Date;
  links: CampusLinks;
  counts: Counts;
  open: (place: Destination) => void;
  zoomed: boolean;
  setZoomed: (value: boolean) => void;
  onRefresh: () => void;
};
const shadow = Platform.select({
  web: { boxShadow: "0 2px 5px #231E3012, 0 7px 24px #2018241C" },
  default: {
    elevation: 4,
    shadowColor: "#161320",
    shadowOpacity: 0.16,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 3 },
  },
});

export default function CampusMap({
  campus,
  width: w,
  height: h,
  links,
  counts,
  open,
  now,
  zoomed,
  setZoomed,
  onRefresh,
}: Props) {
  const p = useDashboardPalette();
  const { fontScale } = useWindowDimensions();
  const layout = useMemo(() => campusLayout(w, h), [w, h]);
  const { places, narrow } = layout;
  const reduced = useReducedMotion();
  const position = useRef({ scale: 1, x: 0, y: 0 });
  const start = useRef(position.current);
  const [anim] = useState(() => ({
    scale: new Animated.Value(1),
    x: new Animated.Value(0),
    y: new Animated.Value(0),
  }));
  const apply = useCallback(
    (value: number, dx: number, dy: number, smooth = false) => {
      const scale = clamp(value, 1, 2.7);
      const x = clamp(dx, (-(scale - 1) * w) / 2, ((scale - 1) * w) / 2);
      const y = clamp(dy, (-(scale - 1) * h) / 2, ((scale - 1) * h) / 2);
      position.current = { scale, x, y };
      for (const key of ["scale", "x", "y"] as const) {
        const target = position.current[key];
        if (smooth && !reduced)
          Animated.timing(anim[key], {
            toValue: target,
            duration: 220,
            useNativeDriver: Platform.OS !== "web",
          }).start();
        else anim[key].setValue(target);
      }
    },
    [w, h, anim, reduced],
  );
  const reset = () => {
    apply(1, 0, 0, true);
    setZoomed(false);
  };
  useEffect(() => {
    if (!zoomed && position.current.scale !== 1) apply(1, 0, 0, true);
  }, [zoomed, apply]);
  useEffect(() => {
    apply(1, 0, 0);
    setZoomed(false);
  }, [apply, setZoomed]);
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onStart(() => {
      start.current = position.current;
    })
    .onUpdate((e) => {
      const v = start.current;
      const factor = clamp(v.scale * e.scale, 1, 2.7) / v.scale;
      apply(
        v.scale * factor,
        v.x * factor + (e.focalX - w / 2) * (1 - factor),
        v.y * factor + (e.focalY - h / 2) * (1 - factor),
      );
    })
    .onFinalize(() => setZoomed(position.current.scale > 1));
  const pan = Gesture.Pan()
    .enabled(zoomed)
    .maxPointers(1)
    .runOnJS(true)
    .onStart(() => {
      start.current = position.current;
    })
    .onUpdate((e) =>
      apply(start.current.scale, start.current.x + e.translationX, start.current.y + e.translationY),
    );
  const tiny = h < 280 || w < 340 || fontScale > 1.32;
  const narrowPins = narrow || w < 800;
  const marker = (place: Place, label: string, detail: string, icon: DashboardIcon) => {
    if (!links.groups[place].length && place !== "office") return null;
    const point = places[place],
      main = place === "office";
    const select = () => {
      const scale = 1.38;
      apply(scale, (w / 2 - point.x) * 0.6, (h / 2 - point.y) * 0.6, true);
      setZoomed(true);
      open(place);
    };
    const pinWidth = main
      ? Math.min(w * 0.47, narrowPins ? 154 : 210)
      : tiny
        ? 44
        : Math.min(w * 0.35, narrowPins ? 128 : 176);
    const left = clamp(point.x - pinWidth / 2, 5, w - pinWidth - 5);
    const bg = main ? campus.primary : p.card;
    const fg = main ? inkFor(bg) : p.text;
    const pinTop =
      main && campus.design === "heritage" && h >= 380
        ? point.label - 32
        : main && h < 260
          ? h * 0.26
          : point.label;
    const compact = tiny && !main;
    const line =
      main && campus.design === "heritage"
        ? 0
        : Math.max(0, point.y - pinTop - (main ? 72 : 55) - point.s * 45);
    return (
      <View
        key={place}
        pointerEvents="box-none"
        style={{ position: "absolute", left, top: pinTop, width: pinWidth, alignItems: "center" }}
      >
        <Pressable
          testID={`campus-${place}`}
          accessibilityRole="button"
          accessibilityLabel={`${label} · ${detail}`}
          onPress={select}
          style={({ pressed }) => [
            shadow,
            {
              minHeight: 44,
              minWidth: 44,
              maxWidth: "100%",
              paddingHorizontal: compact ? 0 : narrowPins ? 9 : 14,
              paddingVertical: narrowPins ? 5 : 9,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 7,
              borderRadius: compact ? 24 : 13,
              backgroundColor: bg,
              borderWidth: 1,
              borderColor: main ? campus.accent : p.line,
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          {(compact || !narrowPins || (!detail && !tiny)) && (
            <Ionicons name={icon} size={main ? 21 : 18} color={main ? fg : p.indigo} />
          )}
          {!compact && (
            <View style={{ flexShrink: 1 }}>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.25}
                style={{ fontSize: narrowPins ? 11 : 13, color: fg, fontWeight: detail ? "500" : "700" }}
              >
                {label}
              </Text>
              {!!detail && (
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.22}
                  style={{
                    fontSize: narrowPins ? 14 : 19,
                    color: fg,
                    fontWeight: "800",
                    letterSpacing: -0.4,
                  }}
                >
                  {detail}
                </Text>
              )}
            </View>
          )}
          {main && !tiny && <Ionicons name="arrow-forward" size={17} color={fg} />}
        </Pressable>
        {line > 5 && (
          <View
            pointerEvents="none"
            style={{
              height: line,
              width: 2,
              backgroundColor: main ? campus.primary : p.text,
              alignItems: "center",
              justifyContent: "flex-end",
            }}
          >
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 8,
                borderWidth: 2,
                borderColor: p.card,
                backgroundColor: main ? campus.primary : p.text,
              }}
            />
          </View>
        )}
      </View>
    );
  };
  const button = (icon: DashboardIcon, label: string, fn: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={fn}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? p.tint : p.card,
      })}
    >
      <Ionicons name={icon} size={19} color={p.text} />
    </Pressable>
  );
  const zoom = (by: number) => {
    const { x, y, scale } = position.current;
    apply(scale + by, x, y, true);
    setZoomed(scale + by > 1);
  };
  const avg = counts.attendance;
  return (
    <View testID="digital-campus" style={{ width: w, height: h, overflow: "hidden" }}>
      <GestureDetector gesture={Gesture.Simultaneous(pinch, pan)} touchAction={zoomed ? "none" : "pan-y"}>
        <View style={StyleSheet.absoluteFill} collapsable={false}>
          <Animated.View
            style={{
              width: w,
              height: h,
              transform: [{ translateX: anim.x }, { translateY: anim.y }, { scale: anim.scale }],
            }}
          >
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <CampusScene
                layout={layout}
                design={campus.design}
                name={campus.name}
                primary={campus.primary}
                accent={campus.accent}
                dark={p.dark}
                hour={now.getHours()}
                pending={links.known > 0}
              />
            </View>
            {marker(
              "classrooms",
              links.student ? "Attendance avg." : "Classrooms",
              links.student ? (avg == null ? "—" : `${avg}%`) : "Academics",
              "school-outline",
            )}
            {marker(
              "staff",
              "Staff present",
              `${counts.staff ?? "—"} / ${counts.total ?? "—"}`,
              "people-outline",
            )}
            {marker(
              "admissions",
              "Enquiries",
              counts.admissions == null ? "—" : `${counts.admissions} new`,
              "person-add-outline",
            )}
            {marker("events", narrowPins ? "Events" : "Sports & events", "", "trophy-outline")}
            {marker("transport", w < 370 ? "Buses" : "Transport", "", "bus-outline")}
            {marker("office", "Admin office", links.summary, "business-outline")}
          </Animated.View>
        </View>
      </GestureDetector>
      {!narrow && !zoomed && !links.critical.length && h > 500 && (
        <View pointerEvents="none" style={{ position: "absolute", left: 26, top: 10 }}>
          <Text
            style={{
              fontWeight: "800",
              fontSize: clamp(w * 0.031, 24, 48),
              letterSpacing: -1.4,
              color: p.text,
            }}
          >
            Campus overview
          </Text>
          <Text style={{ fontSize: 14, marginTop: 3, color: p.secondary }}>
            {now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} ·{" "}
            {now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
          </Text>
        </View>
      )}
      <View
        style={[
          shadow,
          {
            position: "absolute",
            right: narrow ? 9 : 18,
            ...(narrow ? { bottom: h < 225 ? 1 : 10 } : { top: 12 }),
            borderRadius: 24,
            overflow: "hidden",
            flexDirection: narrow ? "row" : "column",
          },
        ]}
      >
        {!narrow && button("refresh-outline", "Refresh dashboard", onRefresh)}
        {zoomed && button("locate-outline", "Reset campus", reset)}
        {zoomed && button("remove", "Zoom out", () => zoom(-0.42))}
        {button("add", "Zoom in", () => zoom(0.42))}
      </View>
      {links.critical.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${links.critical.length} critical alerts`}
          onPress={() => open("queue")}
          style={{
            position: "absolute",
            left: narrow ? w / 2 - 22 : 12,
            top: 1,
            minWidth: 44,
            alignItems: "center",
            backgroundColor: "#A81832",
            minHeight: 44,
            borderRadius: 12,
            padding: 10,
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
            {narrow ? "!" : `${links.critical.length} critical alerts`}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
