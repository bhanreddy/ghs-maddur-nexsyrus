import { FontAwesome5, Ionicons, MaterialIcons } from '@expo/vector-icons';
import React, { createContext, useContext, useState } from 'react';
import {
  StyleSheet, Platform, Pressable, Switch,
  type PressableProps, type SwitchProps, type StyleProp, type ViewStyle,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { FadeInDown, ReduceMotion, useSharedValue, useAnimatedStyle, withTiming, useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '../hooks/useTheme';
import { useSurfaceStyleMap } from '../theme/surfaceStyles';
import { SettingsDesign as D, type Theme, type ThemeColors } from '../theme/themes';

// Opt-in presentation; each role retains its own controls and domain logic.
const SettingsPresentation = createContext(false);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Shared pointer, keyboard and reduced-motion feedback for settings actions. */
export function SettingsAction({ style, disabled, onPressIn, onPressOut, onFocus, onBlur,
  onHoverIn, onHoverOut, activeOpacity: _activeOpacity, ...props
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; activeOpacity?: number }) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      aria-checked={props.accessibilityState?.checked}
      aria-selected={props.accessibilityState?.selected}
      aria-busy={props.accessibilityState?.busy}
      disabled={disabled}
      onPressIn={(e) => { scale.value = withTiming(0.985, { duration: 90, reduceMotion: ReduceMotion.System }); onPressIn?.(e); }}
      onPressOut={(e) => { scale.value = withTiming(1, { duration: D.motion.duration, reduceMotion: ReduceMotion.System }); onPressOut?.(e); }}
      onHoverIn={(e) => { setHovered(true); onHoverIn?.(e); }}
      onHoverOut={(e) => { setHovered(false); onHoverOut?.(e); }}
      onFocus={(e) => { setFocused(true); onFocus?.(e); }}
      onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      style={[
        style, motion,
        Platform.OS === 'web' && { transitionProperty: 'background-color, border-color, box-shadow', transitionDuration: reduceMotion ? '0ms' : `${D.motion.duration}ms` },
        disabled && { opacity: 0.5 },
        Platform.OS === 'web' && hovered && !disabled && { boxShadow: `0 2px 8px ${D.brand.primaryGlow}` },
        Platform.OS === 'web' && focused && { outlineColor: D.brand.onDark, outlineWidth: 3, outlineStyle: 'solid', outlineOffset: -3 },
      ]}
    />
  );
}

/** Keeps native switch semantics and animation, with a comfortable hit area. */
export function SettingsToggle(props: SwitchProps) {
  return <View style={{ minHeight: 44, minWidth: 48, alignItems: 'center', justifyContent: 'center' }}>
    <Switch {...props} {...(Platform.OS === 'web' ? { activeThumbColor: D.inverse } : {})} accessibilityState={{ checked: props.value, disabled: props.disabled }}
      style={[Platform.OS === 'web' && { height: 24, width: 44 }, props.style, props.disabled && { opacity: 0.5 }]} />
  </View>;
}

function readableAccent(color: string, dark: boolean) {
  if (!dark) return color;
  const tones: Record<string, string> = {
    [D.brand.primary]: D.brand.onDark, [D.brand.secondary]: D.brand.secondaryOnDark,
    [D.semantic.info]: D.semantic.infoOnDark, [D.semantic.success]: D.semantic.successOnDark,
    [D.semantic.warning]: D.semantic.warningOnDark, [D.semantic.danger]: D.semantic.dangerOnDark,
  };
  return tones[color] ?? color;
}

export interface SettingRowProps {
  icon: string;
  iconLib?: 'ion' | 'fa5' | 'mi';
  iconColor: string;
  iconBg: string;
  label: string;
  sublabel?: string;
  badge?: string;
  badgeColor?: string;
  badgeBg?: string;
  isLast?: boolean;
  rightElement?: React.ReactNode;
  onPress?: () => void;
  labelColor?: string;
  style?: any;
}

export function SettingRow({
  icon,
  iconLib = 'ion',
  iconColor,
  iconBg,
  label,
  sublabel,
  badge,
  badgeColor,
  badgeBg,
  isLast,
  rightElement,
  onPress,
  labelColor,
  style,
}: SettingRowProps) {
  const defaultStyles = useSurfaceStyleMap(baseStyles);
  const admin = useContext(SettingsPresentation);
  const styles = admin ? polishedBaseStyles : defaultStyles;
  const { theme, isDark } = useTheme();
  const colors = theme.colors as ThemeColors;
  const accent = admin ? readableAccent(iconColor, isDark) : iconColor;
  const badgeInk = admin ? readableAccent(badgeColor ?? D.brand.primary, isDark) : badgeColor ?? '#7C3AED';
  const rowContent = (
    <>
      <View
        style={[
          styles.iconBox,
          {
            backgroundColor: isDark ? `${iconColor}1F` : iconBg,
            borderColor: isDark ? `${iconColor}35` : 'rgba(148,163,184,0.14)',
          },
        ]}
      >
        {iconLib === 'fa5' ? (
          <FontAwesome5 name={icon as any} size={17} color={accent} />
        ) : iconLib === 'mi' ? (
          <MaterialIcons name={icon as any} size={21} color={accent} />
        ) : (
          <Ionicons name={icon as any} size={20} color={accent} />
        )}
      </View>

      <View style={styles.copy}>
        <View style={styles.labelRow}>
          <Text
            style={[
              styles.label,
              { color: labelColor ? (admin ? readableAccent(labelColor, isDark) : labelColor) : admin ? (isDark ? D.text.primaryDark : D.text.primaryLight) : colors.textStrong ?? colors.text },
            ]}
          >
            {label}
          </Text>
          {!!badge && (
            <View
              style={[
                styles.badgePill,
                {
                  backgroundColor: badgeBg ?? (isDark ? 'rgba(124,58,237,0.18)' : '#EDE9FE'),
                  borderColor: admin ? 'transparent' : badgeInk,
                },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  { color: badgeInk },
                ]}
              >
                {badge}
              </Text>
            </View>
          )}
        </View>
        {!!sublabel && (
          <Text
            style={[
              styles.sublabel,
              { color: admin ? (isDark ? D.text.secondaryDark : D.text.secondaryLight) : colors.textTertiary ?? colors.textSecondary },
            ]}
            numberOfLines={admin ? undefined : 2}
          >
            {sublabel}
          </Text>
        )}
      </View>

      {!!rightElement && <View style={styles.right}>{
        admin && React.isValidElement<SwitchProps>(rightElement) && rightElement.type === SettingsToggle
          ? React.cloneElement(rightElement, {
              accessibilityLabel: rightElement.props.accessibilityLabel ?? label,
              thumbColor: D.inverse,
              trackColor: { false: isDark ? D.surfaces.borderDark : D.surfaces.borderLight, true: D.brand.primary },
            })
          : rightElement
      }</View>}
    </>
  );

  const RowAction = admin ? SettingsAction : TouchableOpacity;
  return (
    <>
      {onPress ? (
        <RowAction
          accessibilityRole="button"
          accessibilityLabel={label}
          activeOpacity={0.68}
          onPress={onPress}
          style={[styles.row, style]}
        >
          {rowContent}
        </RowAction>
      ) : (
        <View style={[styles.row, style]}>{rowContent}</View>
      )}
      {!isLast && (
        <View
          style={[
            styles.divider,
            { backgroundColor: colors.borderLight ?? colors.border },
          ]}
        />
      )}
    </>
  );
}

export interface SettingsGroupProps {
  title: string;
  appearance?: 'default' | 'admin' | 'polished';
  subtitle?: string;
  delay: number;
  borderColor?: string;
  children: React.ReactNode;
  icon?: string;
  iconColor?: string;
  headerRight?: React.ReactNode;
  badge?: string;
  style?: any;
  /** Accepted for backwards compatibility; the current theme is read directly. */
  colors?: ThemeColors;
  /** Accepted for backwards compatibility; the current theme is read directly. */
  theme?: Theme;
}

export function SettingsGroup({
  title,
  appearance = 'default',
  subtitle,
  delay,
  borderColor,
  children,
  icon,
  iconColor,
  headerRight,
  badge,
  style,
}: SettingsGroupProps) {
  const defaultStyles = useSurfaceStyleMap(baseStyles);
  const admin = appearance !== 'default';
  const styles = admin ? polishedBaseStyles : defaultStyles;
  const { theme, isDark } = useTheme();
  const colors = theme.colors as ThemeColors;
  const dotColor = admin ? readableAccent(iconColor ?? D.brand.primary, isDark) : borderColor ? '#EF4444' : iconColor ?? theme.colors.primary;

  return (
    <Animated.View
      entering={admin ? undefined : FadeInDown.delay(delay).duration(420).reduceMotion(ReduceMotion.System)}
      style={[styles.group, style]}
    >
      <View style={styles.sectionHeading}>
        {icon ? (
          <View
            style={[
              styles.sectionIconBox,
              {
                backgroundColor: isDark ? `${dotColor}22` : `${dotColor}14`,
                borderColor: `${dotColor}30`,
              },
            ]}
          >
            <Ionicons name={icon as any} size={admin ? 17 : 13} color={dotColor} />
          </View>
        ) : (
          <View
            style={[
              styles.sectionDot,
              { backgroundColor: dotColor },
            ]}
          />
        )}
        <View style={styles.sectionCopy}>
          <View style={styles.sectionTitleRow}>
            <Text accessibilityRole={admin ? "header" : undefined} style={[styles.sectionTitle, { color: admin ? (isDark ? D.text.primaryDark : D.text.primaryLight) : colors.textStrong ?? colors.text }]}>
              {title}
            </Text>
            {!!badge && (
              <View style={[styles.groupBadge, { backgroundColor: `${dotColor}15` }]}>
                <Text style={[styles.groupBadgeText, { color: dotColor }]}>{badge}</Text>
              </View>
            )}
          </View>
          {!!subtitle && (
            <Text style={[styles.sectionSubtitle, { color: admin ? (isDark ? D.text.secondaryDark : D.text.secondaryLight) : colors.textTertiary }]}>
              {subtitle}
            </Text>
          )}
        </View>
        {headerRight ? <View style={styles.sectionRight}>{headerRight}</View> : null}
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: admin ? (isDark ? D.surfaces.cardDark : D.surfaces.cardLight) : colors.card,
            borderColor:
              (admin ? (borderColor ? (isDark ? D.surfaces.borderDark : D.semantic.dangerBorder) : isDark ? D.surfaces.borderDark : D.surfaces.borderLight) : borderColor) ??
              (isDark ? colors.border : colors.borderLight ?? colors.border),
          },
          borderColor && !admin && {
            backgroundColor: isDark ? 'rgba(127,29,29,0.14)' : colors.card,
          },
        ]}
      >
        <SettingsPresentation.Provider value={admin}>{children}</SettingsPresentation.Provider>
      </View>
    </Animated.View>
  );
}

const baseStyles = StyleSheet.create({
  group: {
    marginBottom: 24,
  },
  sectionHeading: {
    minHeight: 24,
    marginBottom: 10,
    marginLeft: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  sectionIconBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCopy: {
    flex: 1,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  sectionSubtitle: {
    marginTop: 2,
    fontSize: 11.5,
    lineHeight: 15,
  },
  sectionRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  groupBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  groupBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  card: {
    overflow: 'hidden',
    borderRadius: 22,
    borderWidth: 1,
    shadowColor: '#1D1B27',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.035,
    shadowRadius: 10,
    elevation: 2,
  },
  row: {
    minHeight: 68,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    marginRight: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  copy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  label: {
    fontSize: 15.5,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  badgePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  sublabel: {
    marginTop: 2,
    fontSize: 12.25,
    lineHeight: 16,
    fontWeight: '500',
  },
  right: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 74,
    marginRight: 16,
  },
});

function createPolishedStyles() {
  return StyleSheet.create({
    ...baseStyles,
    group: { marginBottom: D.spacing.lg },
    sectionHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: D.spacing.xs, marginBottom: D.spacing.sm, paddingHorizontal: D.spacing.xxs },
    sectionIconBox: { width: 30, height: 30, borderRadius: D.radii.sm, alignItems: 'center', justifyContent: 'center' },
    sectionCopy: { flex: 1, minWidth: 0 },
    sectionTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: D.spacing.xs },
    sectionTitle: { ...D.typography.title, fontSize: 16, lineHeight: 22 },
    sectionSubtitle: { ...D.typography.caption, fontSize: 12, marginTop: D.spacing.xxs },
    groupBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
    groupBadgeText: { fontSize: 9, fontWeight: '600' },
    card: { borderWidth: 1, borderRadius: D.radii.md, ...D.shadow },
    row: { minHeight: 88, paddingVertical: D.spacing.md, paddingHorizontal: D.spacing.md, flexDirection: 'row', alignItems: 'center', borderRadius: D.radii.md },
    iconBox: { width: 40, height: 40, borderRadius: D.radii.sm, marginRight: D.spacing.sm, alignItems: 'center', justifyContent: 'center' },
    label: { ...D.typography.title, fontSize: 14, lineHeight: 20, flexShrink: 1 },
    labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: D.spacing.xxs },
    badgePill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
    badgeText: { fontSize: 10, fontWeight: '500', lineHeight: 14 },
    sublabel: { ...D.typography.caption, fontSize: 12, lineHeight: 18, marginTop: D.spacing.xxs },
    divider: { height: 1, marginLeft: 68, marginRight: D.spacing.md },
  });
}

const polishedBaseStyles = createPolishedStyles();
