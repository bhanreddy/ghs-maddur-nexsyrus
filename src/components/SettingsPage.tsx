import React, { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../hooks/useTheme';
import { SettingsDesign as D } from '../theme/themes';

/** Presentation only: role screens continue to own every setting and handler. */
export function useSettingsPageStyles() {
  const { isDark } = useTheme();
  return useMemo(() => {
    const surface = isDark ? D.surfaces.cardDark : D.surfaces.cardLight;
    const background = isDark ? D.surfaces.bgDark : D.surfaces.bgLight;
    const border = isDark ? D.surfaces.borderDark : D.surfaces.borderLight;
    const text = isDark ? D.text.primaryDark : D.text.primaryLight;
    const muted = isDark ? D.text.secondaryDark : D.text.secondaryLight;
    const accent = isDark ? D.brand.onDark : D.brand.primary;
    const tint = isDark ? D.surfaces.cardElevatedDark : D.brand.primaryLight;
    const danger = isDark ? D.semantic.dangerOnDark : D.semantic.danger;
    return StyleSheet.create({
      container: { flex: 1, backgroundColor: background },
      scroll: { width: '100%', maxWidth: 1320, alignSelf: 'center', paddingHorizontal: D.spacing.md, paddingTop: D.spacing.lg, paddingBottom: 80 },
      profileCard: { backgroundColor: surface, borderRadius: D.radii.lg, padding: D.spacing.md, marginBottom: D.spacing.lg, borderWidth: 1, borderColor: border, borderTopWidth: 4, borderTopColor: D.brand.primary, ...D.shadow },
      profileTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: D.spacing.sm },
      avatarWrap: { position: 'relative' },
      onlineDot: { position: 'absolute', bottom: 0, right: 0, width: 12, height: 12, borderRadius: D.radii.full, backgroundColor: D.semantic.success, borderWidth: 2, borderColor: surface },
      profileMeta: { flex: 1, minWidth: 160 },
      profileName: { ...D.typography.subheading, fontSize: 21, lineHeight: 28, color: text, marginBottom: D.spacing.xs },
      idBadge: { flexDirection: 'row', alignItems: 'center', gap: D.spacing.xxs, alignSelf: 'flex-start', backgroundColor: tint, borderRadius: D.radii.sm, paddingHorizontal: D.spacing.xs, paddingVertical: D.spacing.xxs },
      roleRow: { flexDirection: 'row', alignItems: 'center', gap: D.spacing.xxs },
      idText: { color: accent, fontSize: 12, fontWeight: '500' },
      roleText: { color: muted, fontSize: 12, fontWeight: '500' },
      editChip: { minHeight: 44, flexDirection: 'row', gap: D.spacing.xs, alignItems: 'center', justifyContent: 'center', paddingHorizontal: D.spacing.md, backgroundColor: surface, borderWidth: 1, borderColor: border, borderRadius: D.radii.sm },
      editChipText: { color: accent, fontSize: 13, fontWeight: '600' },
      logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: D.spacing.sm, minHeight: 60, maxWidth: 640, width: '100%', alignSelf: 'center', backgroundColor: surface, borderWidth: 1, borderColor: isDark ? border : D.semantic.dangerBorder, borderRadius: D.radii.md },
      logoutIconWrap: { width: 36, height: 36, borderRadius: D.radii.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? tint : D.semantic.dangerLight },
      logoutText: { color: danger, fontSize: 14, fontWeight: '600' },
      footer: { flexDirection: 'row', flexWrap: 'wrap', gap: D.spacing.xs, alignItems: 'center', justifyContent: 'center', marginTop: D.spacing.lg, paddingHorizontal: D.spacing.xs },
      footerDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: border },
      footerText: { fontSize: 11, lineHeight: 18, color: muted, textAlign: 'center', flexShrink: 1 },
      formCard: { backgroundColor: surface, borderWidth: 1, borderColor: border, borderRadius: D.radii.md, padding: D.spacing.md, gap: D.spacing.sm, marginBottom: D.spacing.md, ...D.shadow },
      field: { minHeight: 48, borderWidth: 1, borderColor: border, borderRadius: D.radii.sm, backgroundColor: background, color: text, fontSize: 15, paddingHorizontal: D.spacing.sm, paddingVertical: D.spacing.sm },
      label: { ...D.typography.caption, fontWeight: '600', color: text, marginBottom: D.spacing.xs },
      muted: { ...D.typography.caption, color: muted },
      primaryButton: { minHeight: 48, borderRadius: D.radii.sm, backgroundColor: D.brand.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: D.spacing.md, paddingVertical: D.spacing.sm },
      primaryButtonText: { color: D.inverse, fontSize: 14, lineHeight: 20, fontWeight: '600' },
    });
  }, [isDark]);
}

export function SettingsPageHeading({ title = 'Settings', subtitle, eyebrow }: { title?: string; subtitle?: string; eyebrow?: string }) {
  const { isDark } = useTheme();
  return <View style={{ gap: D.spacing.xs, marginBottom: D.spacing.lg }}>
    {!!eyebrow && <Text style={{ ...D.typography.label, fontSize: 10, letterSpacing: 1.5, color: isDark ? D.text.secondaryDark : D.text.secondaryLight, marginBottom: D.spacing.xs }}>{eyebrow}</Text>}
    <Text accessibilityRole="header" style={{ ...D.typography.heading, color: isDark ? D.text.primaryDark : D.text.primaryLight }}>{title}</Text>
    {!!subtitle && <Text style={{ ...D.typography.body, fontSize: 14, color: isDark ? D.text.secondaryDark : D.text.secondaryLight }}>{subtitle}</Text>}
  </View>;
}

/** Uses available content width, including inside any role's existing sidebar. */
export function SettingsGrid({ children }: { children: React.ReactNode }) {
  const [wide, setWide] = useState(false);
  const sections = React.Children.toArray(children);
  const midpoint = Math.ceil(sections.length / 2);
  return <View onLayout={e => setWide(e.nativeEvent.layout.width >= 860)} style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? D.spacing.lg : 0 }}>
    <View style={{ flex: 1, minWidth: 0 }}>{sections.slice(0, midpoint)}</View>
    <View style={{ flex: 1, minWidth: 0 }}>{sections.slice(midpoint)}</View>
  </View>;
}

export function SettingsMotionPreferences() {
  return Platform.OS === 'web' ? React.createElement('style', null, `
    @media (prefers-reduced-motion: reduce) {
      [data-settings-page="true"] *, [data-settings-page="true"] *::before, [data-settings-page="true"] *::after {
        transition: none !important; animation: none !important;
      }
    }
    [data-settings-page="true"] input:focus-visible { outline: 3px solid ${D.brand.onDark}; outline-offset: 3px; }
  `) : null;
}
