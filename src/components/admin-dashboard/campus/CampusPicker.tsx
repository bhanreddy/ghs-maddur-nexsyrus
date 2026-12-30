import React, { useState } from "react";
import { View, Pressable, Text, useWindowDimensions } from "react-native";
import { Campus, designs } from "./useCampus";
import { campusLayout, inkFor } from "./geometry";
import CampusScene from "./CampusScene";
import type { CampusDesign } from "../../../services/schoolSettingsService";

export default function CampusPicker({ campus }: { campus: Campus }) {
  const [selected, select] = useState<CampusDesign | null>(null);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const design = selected ?? campus.design;
  const color = campus.dark ? "#FFFFFF" : "#16161B";
  const apply = async () => {
    setSaving(true);
    try {
      await campus.save(design);
      setStatus("Saved for all administrators of " + campus.name + ".");
      select(null);
    } catch {
      setStatus("Could not confirm this change. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <Text accessibilityRole="header" style={{ fontSize: 16, fontWeight: "700", color }}>
        Campus appearance
      </Text>
      <Text style={{ fontSize: 13, color }}>
        Preview a campus for {campus.name}. Applying it changes every administrator’s dashboard on their next
        refresh.
      </Text>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ overflow: "hidden", borderRadius: 16 }}
      >
        {width > 0 && (
          <CampusScene
            {...campus}
            design={design}
            preview
            layout={campusLayout(width, Math.max(177, width * 0.55))}
            hour={12}
          />
        )}
      </View>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        {designs.map((choice) => (
          <Pressable
            key={choice}
            accessibilityRole="button"
            accessibilityLabel={choice}
            accessibilityState={{ selected: design === choice }}
            disabled={saving}
            onPress={() => {
              select(choice);
              setStatus("");
            }}
            style={{
              flexGrow: 1,
              minWidth: 75 * fontScale,
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              backgroundColor: design === choice ? campus.primary : "transparent",
              borderWidth: 1,
              borderColor: campus.primary,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "600",
                color: design === choice ? inkFor(campus.primary) : color,
                textTransform: "capitalize",
              }}
            >
              {choice}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ color, fontSize: 13 }}>
        {status ||
          (campus.offline
            ? "Offline preview · Last available design shown"
            : "Current design · " + campus.design)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Apply for all admins"
        disabled={saving || (!campus.policies && !campus.offline) || design === campus.design}
        onPress={apply}
        style={{
          padding: 14,
          borderRadius: 14,
          opacity: saving || design === campus.design ? 0.55 : 1,
          backgroundColor: campus.primary,
          alignItems: "center",
        }}
      >
        <Text style={{ fontWeight: "700", color: inkFor(campus.primary) }}>
          {saving ? "Saving…" : "Apply for all admins"}
        </Text>
      </Pressable>
    </View>
  );
}
