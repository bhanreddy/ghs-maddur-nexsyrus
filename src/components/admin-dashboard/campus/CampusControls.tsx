import React from "react";
import { View, Text, Pressable, ScrollView, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import DashboardDialog from "../DashboardDialog";
import { DashboardIcon, IconButton, useDashboardPalette } from "../primitives";
import type { CampusLinks, Destination, Link } from "./campusLinks";
import { inkFor } from "./geometry";

type Props = { links: CampusLinks; open: (place: Destination) => void; navigate: (route: string) => void };
const titles: Record<Destination, string> = {
  office: "Admin office",
  classrooms: "Classrooms",
  events: "Sports & events",
  staff: "Staff room",
  transport: "Transport",
  admissions: "Enquiries",
  reports: "Reports",
  attendance: "Attendance",
  queue: "Attention queue",
};

export function CampusNav({ links, open, navigate, reset }: Props & { reset: () => void }) {
  const p = useDashboardPalette();
  const { width, height, fontScale } = useWindowDimensions();
  const icons = width >= 480 && width < 750 && height < 520;
  const nav = (label: string, fn: () => void, selected = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={fn}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: icons ? 12 : width < 400 ? 12 : 22,
        borderRadius: 25,
        justifyContent: "center",
        backgroundColor: selected ? p.brand : pressed ? p.tint : p.card,
      })}
    >
      {icons ? (
        <Ionicons
          name={
            label === "Campus"
              ? "business-outline"
              : label === "Agenda"
                ? "calendar-outline"
                : "stats-chart-outline"
          }
          size={20}
          color={selected ? inkFor(p.brand) : p.text}
        />
      ) : (
        <Text
          style={{
            fontSize: width < 400 ? 13 : 15,
            fontWeight: "600",
            color: selected ? inkFor(p.brand) : p.text,
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
  return (
    <View
      style={{
        alignSelf: "center",
        borderWidth: 1,
        borderColor: p.line,
        borderRadius: 28,
        flexDirection: "row",
        backgroundColor: p.card,
        padding: 3,
        flexWrap: "wrap",
        justifyContent: "center",
        maxWidth: fontScale > 1.2 ? "100%" : undefined,
      }}
    >
      {nav("Campus", reset, true)}
      {links.calendar && nav("Agenda", () => navigate("/admin/calendar"))}
      {!!links.groups.reports.length && nav("Reports", () => open("reports"))}
    </View>
  );
}

export function CampusDock({
  links,
  open,
  navigate,
  quick,
  bottom,
}: Props & { quick: () => void; bottom: number }) {
  const { width, fontScale } = useWindowDimensions();
  const p = useDashboardPalette();
  const small = width / fontScale < 765;
  const item = (label: string, icon: DashboardIcon, fn: () => void, badge?: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label + (badge ? `, ${badge} pending` : "")}
      onPress={fn}
      style={({ pressed }) => ({
        minWidth: 44,
        minHeight: 46,
        flex: small ? 1 : undefined,
        flexDirection: small ? "column" : "row",
        alignItems: "center",
        justifyContent: "center",
        gap: small ? 2 : 9,
        paddingHorizontal: small ? 0 : 19,
        opacity: pressed ? 0.65 : 1,
      })}
    >
      <Ionicons name={icon} size={small ? 20 : 22} color="white" />
      {(!small || (width >= 340 && fontScale < 1.2)) && (
        <Text style={{ fontSize: small ? 10 : 15, fontWeight: "500", color: "white" }}>{label}</Text>
      )}
      {!!badge && (
        <View
          style={{
            position: small ? "absolute" : "relative",
            top: small ? -3 : 0,
            right: small ? 4 : 0,
            backgroundColor: p.accent,
            paddingHorizontal: 5,
            borderRadius: 10,
          }}
        >
          <Text style={{ color: inkFor(p.accent), fontSize: 11, fontWeight: "700" }}>{badge}</Text>
        </View>
      )}
    </Pressable>
  );
  return (
    <View
      testID="campus-dock"
      style={{
        position: "absolute",
        bottom: bottom + 8,
        alignSelf: "center",
        width: small ? "94%" : undefined,
        maxWidth: small ? 490 : undefined,
        backgroundColor: "#17171B",
        borderWidth: 1,
        borderColor: "#FFFFFF40",
        borderRadius: 36,
        flexDirection: "row",
        alignItems: "center",
        padding: 7,
        elevation: 6,
        shadowColor: "#111111",
        shadowOpacity: 0.24,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
      }}
    >
      {item("Inbox", "mail-outline", () => open("office"), links.known)}
      {!!links.groups.attendance.length && item("Attendance", "people-outline", () => open("attendance"))}
      {links.fees && item("Fees", "wallet-outline", () => navigate("/admin/finance"))}
      {links.calendar && item("Calendar", "calendar-outline", () => navigate("/admin/calendar"))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quick actions"
        onPress={quick}
        style={{
          height: 46,
          width: 46,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: p.brand,
          borderRadius: 25,
          borderWidth: 1,
          borderColor: "#FFFFFF55",
        }}
      >
        <Ionicons name="add" color={inkFor(p.brand)} size={27} />
      </Pressable>
    </View>
  );
}

export function CampusSheet({
  links,
  open,
  navigate,
  place,
  close,
  unavailable,
}: Props & { place: Destination | null; close: () => void; unavailable: boolean }) {
  const { width } = useWindowDimensions();
  const p = useDashboardPalette();
  const insets = useSafeAreaInsets();
  if (!place) return null;
  const row = (link: Link, i: number) => (
    <Pressable
      key={link.route + i}
      accessibilityRole={link.route ? "button" : "text"}
      accessibilityLabel={[link.label, link.count === null ? "Unavailable" : link.count, link.detail]
        .filter((part) => part !== undefined && part !== "")
        .join(", ")}
      disabled={!link.route}
      onPress={() => {
        close();
        navigate(link.route);
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        minHeight: 62,
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 12,
        borderRadius: 15,
        backgroundColor: pressed ? p.tint : p.soft,
      })}
    >
      <Ionicons name={link.icon} size={21} color={link.critical ? p.rose : p.indigo} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "600", fontSize: 15, color: link.critical ? p.rose : p.text }}>
          {link.label}
        </Text>
        {!!link.detail && (
          <Text style={{ fontSize: 13, color: p.secondary, marginTop: 3 }}>{link.detail}</Text>
        )}
      </View>
      {link.count !== undefined && (
        <Text style={{ fontSize: link.count === null ? 12 : 19, fontWeight: "700", color: p.text }}>
          {link.count ?? "Unavailable"}
        </Text>
      )}
      {!!link.route && <Ionicons name="chevron-forward" color={p.secondary} size={16} />}
    </Pressable>
  );
  return (
    <DashboardDialog
      open
      sheet={width < 680}
      label={titles[place]}
      dismissLabel="Dismiss campus panel"
      onClose={close}
    >
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 20 + insets.bottom, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text
            accessibilityRole="header"
            style={{ fontWeight: "800", fontSize: 23, color: p.text, flex: 1 }}
          >
            {titles[place]}
          </Text>
          <IconButton label="Close campus panel" onPress={close} icon="close" />
        </View>
        {place === "office" && links.critical.map(row)}
        {links.groups[place].map(row)}
        {place === "office" && (
          <Pressable
            accessibilityRole="button"
            onPress={() => open("queue")}
            style={{
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: p.tint,
              borderRadius: 14,
            }}
          >
            <Text style={{ fontWeight: "700", color: p.indigo }}>Open attention queue →</Text>
          </Pressable>
        )}
        {place === "queue" && (unavailable || !links.groups.queue.length) && (
          <Text style={{ color: p.secondary }}>
            {unavailable
              ? "Some checks are unavailable. Refresh to retry."
              : "No pending items in this view."}
          </Text>
        )}
      </ScrollView>
    </DashboardDialog>
  );
}
