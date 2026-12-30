import { MotionPressable as Pressable } from "./DashboardInteractions";
import React, { useMemo, useState } from "react";
import { useWindowDimensions, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import AppTextInput from "../AppTextInput";
import { DashboardIcon, IconButton, useDashboardPalette } from "./primitives";
import { inkFor, mix } from "./campus/geometry";
const filters = [
  { key: "All", categories: [] },
  { key: "Academic", categories: ["Academic", "Analytics"] },
  { key: "People", categories: ["Students", "HR"] },
  { key: "Finance", categories: ["Finance"] },
  { key: "Comms", categories: ["Comms", "Support"] },
];
export default function QuickActionsPanel({
  actions,
  onAction,
  onBrowse,
  compact = true,
  onMeasure,
  beside,
}: {
  actions: {
    title: string;
    route: string;
    icon: DashboardIcon;
    category: string;
  }[];
  onAction: (route: string) => void;
  onBrowse: () => void;
  compact?: boolean;
  onMeasure: (height: number) => void;
  beside?: React.ReactNode;
}) {
  const p = useDashboardPalette();
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const columns =
    fontScale > 1.5 && width < 450 ? 1 : width >= 1220 ? 6 : width >= 900 ? 4 : width >= 620 ? 3 : 2;
  const [tools, setTools] = useState(false);
  const matching = useMemo(
    () =>
      actions.filter(
        (action) =>
          (filter === "All" ||
            filters.find((item) => item.key === filter)?.categories.includes(action.category)) &&
          `${action.title} ${action.category}`.toLowerCase().includes(search.trim().toLowerCase()),
      ),
    [actions, filter, search],
  );
  const first = beside ? 2 : columns;
  const rest = matching.slice(first);
  const rows = Array.from({ length: Math.ceil(rest.length / columns) }, (_, i) =>
    rest.slice(i * columns, (i + 1) * columns),
  );
  return (
    <View testID="campus-actions" style={{ width: "100%", gap: 9 }}>
      <View
        style={{
          flexDirection: beside ? "row" : "column",
          gap: beside ? 12 : 0,
          alignItems: beside ? "center" : "stretch",
        }}
      >
        {beside}
        <View
          onLayout={(e) => {
            if (!beside) onMeasure(e.nativeEvent.layout.height);
          }}
          style={{ gap: 6, flex: beside ? 1 : undefined }}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text
              accessibilityRole="header"
              style={{
                flex: 1,
                fontSize: beside && width < 540 ? 14 : width < 380 || beside ? 17 : 21,
                fontWeight: "800",
                letterSpacing: -0.55,
                color: p.text,
              }}
            >
              Quick actions
            </Text>
            <IconButton
              label="Filter quick actions"
              icon="options-outline"
              onPress={() => setTools((v) => !v)}
            />
            <IconButton
              label="Search quick actions"
              icon="search-outline"
              onPress={() => {
                setSearchOpen(!searchOpen);
                setSearch("");
              }}
            />
            {width >= 390 && !beside && (
              <IconButton label="Browse all quick actions" icon="apps-outline" onPress={onBrowse} />
            )}
          </View>
          {searchOpen && (
            <AppTextInput
              autoFocus
              accessibilityLabel="Filter quick actions"
              placeholder="Find a tool…"
              value={search}
              onChangeText={setSearch}
              style={{
                backgroundColor: p.soft,
                borderColor: p.line,
                borderWidth: 1,
                borderRadius: 8,
                minHeight: 38,
                paddingHorizontal: 10,
                color: p.text,
                fontSize: 12,
              }}
            />
          )}
          {(tools || filter !== "All") && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
              {filters.map((item) => (
                <Pressable
                  accessibilityRole="button"
                  aria-pressed={filter === item.key}
                  accessibilityState={{ selected: filter === item.key }}
                  accessibilityLabel={`Quick actions: ${item.key}`}
                  key={item.key}
                  onPress={() => {
                    setFilter(item.key);
                    setTools(false);
                  }}
                  style={{
                    paddingHorizontal: 8,
                    minHeight: 44,
                    justifyContent: "center",
                    borderRadius: 7,
                    backgroundColor: filter === item.key ? p.tint : p.soft,
                    borderWidth: 1,
                    borderColor: filter === item.key ? p.indigo : p.line,
                  }}
                >
                  <Text
                    style={{
                      color: filter === item.key ? p.indigo : p.secondary,
                      fontSize: 10,
                      fontWeight: "600",
                    }}
                  >
                    {item.key}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          {matching.length > 0 && (
            <ActionRow
              actions={matching.slice(0, first)}
              columns={first}
              compact={beside ? false : compact}
              onAction={onAction}
            />
          )}
        </View>
      </View>
      {rows.map((row) => (
        <ActionRow key={row[0].route} actions={row} columns={columns} compact={compact} onAction={onAction} />
      ))}
      {!matching.length && <Text style={{ color: p.secondary }}>No matching tools in this group.</Text>}
    </View>
  );
}

function ActionRow({
  actions,
  columns,
  compact,
  onAction,
}: Pick<React.ComponentProps<typeof QuickActionsPanel>, "actions" | "compact" | "onAction"> & {
  columns: number;
}) {
  const p = useDashboardPalette();
  const { width, height } = useWindowDimensions();
  const short = height <= 520 && width < 540;
  const horizontal = compact && (width >= 370 || short);
  return (
    <View style={{ flexDirection: "row", gap: 9 }}>
      {actions.map((action, i) => {
        const color = i % 3 === 1 ? mix(p.brand, p.accent, 0.76) : p.brand;
        return (
          <Pressable
            key={action.route}
            accessibilityRole="button"
            accessibilityLabel={action.title}
            onPress={() => onAction(action.route)}
            style={({ hovered, pressed }) => ({
              flex: 1,
              minWidth: 0,
              minHeight: short ? 58 : compact ? 72 : 102,
              backgroundColor: pressed ? p.tint : p.card,
              borderColor: hovered ? p.indigo : p.line,
              borderWidth: 1,
              borderRadius: 17,
              padding: short ? 7 : horizontal ? 11 : 10,
              gap: 9,
              flexDirection: horizontal ? "row" : "column",
              alignItems: horizontal ? "center" : "flex-start",
              justifyContent: "center",
            })}
          >
            <LinearGradient
              colors={[mix(color, "#FFFFFF", 0.13), color]}
              style={{
                height: 34,
                width: 34,
                borderRadius: 11,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name={action.icon} color={inkFor(color)} size={19} />
            </LinearGradient>
            <View style={{ minWidth: 0, flex: horizontal ? 1 : undefined, maxWidth: "100%" }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: p.text }}>{action.title}</Text>
              {!compact && (
                <Text style={{ fontSize: 11, color: p.secondary, marginTop: 4 }}>{action.category}</Text>
              )}
            </View>
          </Pressable>
        );
      })}
      {Array.from({ length: columns - actions.length }, (_, i) => (
        <View
          key={i}
          style={{ flex: 1, padding: compact ? 11 : 10, borderWidth: 1, borderColor: "transparent" }}
        />
      ))}
    </View>
  );
}
