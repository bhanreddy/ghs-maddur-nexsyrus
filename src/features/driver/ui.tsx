import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { TourTarget } from '../app-tour';
import { getDriverTokens } from '../../styles/clayTokens';
import { useTheme } from '../../hooks/useTheme';
import LanguageToggle from '../../components/LanguageToggle';
import ReadAloudButton from '../../components/ReadAloudButton';

export type Icon = keyof typeof Ionicons.glyphMap;
export function useDriverTheme() {
  const { theme, isDark } = useTheme();
  return useMemo(() => {
    const c = getDriverTokens(theme, isDark);
    const { spacing: space, sizes, radii } = c;
    const s = StyleSheet.create({
      page: { flex: 1, minHeight: 0, backgroundColor: c.canvas },
      column: { alignSelf: 'center', width: '100%', maxWidth: 720, flex: 1, minHeight: 0 },
      body: { paddingHorizontal: space.lg, paddingBottom: space.xl, gap: space.md },
      card: {
        borderRadius: radii.card,
        backgroundColor: c.surface,
        borderColor: c.line,
        borderWidth: 1,
        padding: space.lg,
        gap: space.md,
      },
      row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
      wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
      flex: { flex: 1, minWidth: 0 },
      center: { alignItems: 'center', justifyContent: 'center' },
      title: { color: c.ink, fontSize: sizes.xl, fontWeight: '700', letterSpacing: -0.4 },
      heading: { color: c.ink, fontSize: sizes.lg, fontWeight: '700' },
      name: { color: c.ink, fontSize: sizes.md, fontWeight: '700' },
      regular: { color: c.ink, fontSize: sizes.md, fontWeight: '500' },
      sub: { color: c.muted, fontSize: sizes.sm, fontWeight: '500' },
      label: { color: c.muted, fontSize: sizes.sm, fontWeight: '700' },
      link: { color: c.accent, fontSize: sizes.md, fontWeight: '700' },
      icon: {
        width: 48,
        height: 48,
        borderRadius: radii.control,
        backgroundColor: c.soft,
        alignItems: 'center',
        justifyContent: 'center',
      },
      divider: { height: 1, backgroundColor: c.line },
      dock: {
        padding: space.md,
        paddingHorizontal: space.lg,
        gap: space.sm,
        backgroundColor: c.surface,
        borderTopWidth: 1,
        borderColor: c.line,
      },
      header: { paddingTop: space.lg, paddingBottom: space.md, paddingHorizontal: space.lg, gap: space.sm },
      inset: { padding: space.md, borderRadius: radii.control, backgroundColor: c.soft },
    });
    return { c, s };
  }, [theme, isDark]);
}

type TapProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> };
export function Tap({ style, disabled, accessibilityRole = 'button', ...props }: TapProps) {
  return (
    <Pressable
      {...props}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ ...props.accessibilityState, disabled: !!disabled }}
      style={({ pressed }) => [styles.tap, style, pressed && !disabled && styles.pressed]}
    />
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: Icon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { c, s } = useDriverTheme();
  return (
    <Tap
      disabled={disabled}
      style={[s.icon, disabled && styles.disabled]}
      accessibilityLabel={label}
      onPress={onPress}
    >
      <Ionicons name={icon} size={24} color={c.accent} />
    </Tap>
  );
}

export function Action({
  icon,
  label,
  tone = 'go',
  busy,
  disabled,
  onPress,
}: {
  icon: Icon;
  label: string;
  tone?: 'go' | 'stop' | 'accent';
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { c, s } = useDriverTheme();
  const fill = disabled && !busy ? c.canvas : tone === 'accent' && c.dark ? c.selected : c[tone];
  const ink = disabled && !busy ? c.muted : c.white;
  return (
    <Tap
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      disabled={disabled || busy}
      style={[s.row, s.center, styles.action, { backgroundColor: fill, borderRadius: c.radii.control }]}
    >
      {busy ? <ActivityIndicator color={c.white} /> : <Ionicons name={icon} size={26} color={ink} />}
      <Text style={[s.heading, { color: ink, flexShrink: 1, textAlign: 'center' }]}>{label}</Text>
    </Tap>
  );
}

export function Header({
  title,
  back = false,
  speech,
  children,
}: React.PropsWithChildren<{
  title: string;
  back?: boolean;
  speech?: (string | undefined)[];
}>) {
  const router = useRouter();
  const { i18n, t } = useTranslation();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const { c, s } = useDriverTheme();
  return (
    <TourTarget id="driver.navigation" native>
      <View style={[s.row, s.header]}>
        {back && (
          <IconButton
            icon="arrow-back"
            label={t('driver_ui.back')}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/driver/dashboard'))}
          />
        )}
        <Text accessibilityRole="header" style={[width < 360 ? s.heading : s.title, s.flex]}>
          {title}
        </Text>
        {speech && focused && (
          <ReadAloudButton
            id={['driver', i18n.language, title, ...speech].join('|')}
            text={speech}
            size={46}
            color={c.accent}
          />
        )}
        {children ?? (
          <LanguageToggle
            darkBackground={c.dark}
            trackColor={c.soft}
            borderColor={c.line}
            activeBackgroundColor={c.dark ? c.selected : c.accent}
            inactiveLabelColor={c.muted}
          />
        )}
      </View>
    </TourTarget>
  );
}

export function Empty({
  icon,
  title,
  hint,
  onPress,
  label,
}: {
  icon: Icon;
  title: string;
  hint?: string;
  onPress?: () => void;
  label?: string;
}) {
  const { t } = useTranslation();
  const { c, s } = useDriverTheme();
  return (
    <View style={[s.card, s.center, { paddingVertical: 28 }]}>
      <Ionicons name={icon} color={c.accent} size={40} />
      <Text style={[s.heading, { textAlign: 'center' }]}>{title}</Text>
      {!!hint && <Text style={[s.sub, { textAlign: 'center' }]}>{hint}</Text>}
      {onPress && (
        <Tap style={[s.inset, s.row]} onPress={onPress}>
          <Ionicons name={label ? 'arrow-forward' : 'refresh'} color={c.accent} size={22} />
          <Text style={s.link}>{label || t('driver_ui.retry')}</Text>
        </Tap>
      )}
    </View>
  );
}

export function Skeleton() {
  const { s, c } = useDriverTheme();
  const opacity = React.useRef(new Animated.Value(0.55)).current;
  React.useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence(
        [1, 0.55].map((toValue) =>
          Animated.timing(opacity, { toValue, duration: 650, useNativeDriver: true, isInteraction: false }),
        ),
      ),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);
  return (
    <Animated.View accessibilityState={{ busy: true }} style={[s.card, { opacity }]}>
      {[72, 48, 32].map((height) => (
        <View key={height} style={{ height, backgroundColor: c.soft, borderRadius: c.radii.control }} />
      ))}
    </Animated.View>
  );
}

/** A driver can hear an unfamiliar name without placing a call or marking attendance. */
export function HearName({ id, name }: { id: string; name: string }) {
  const focused = useIsFocused();
  return focused ? (
    <ReadAloudButton id={'driver-name-' + id} size={44} text={[name]} subject={name} />
  ) : (
    <View style={{ width: 44 }} />
  );
}

export function Sheet({
  title,
  onClose,
  children,
}: React.PropsWithChildren<{ title: string; onClose: () => void }>) {
  const { c, s } = useDriverTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.scrim, { backgroundColor: c.scrim }]}>
        <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[s.card, styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <View style={s.row}>
            <Text accessibilityRole="header" style={[s.heading, s.flex]}>
              {title}
            </Text>
            <IconButton icon="close" label={t('driver_ui.close')} onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tap: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.76 },
  disabled: { opacity: 0.4 },
  action: {
    minHeight: 60,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 3,
    borderBottomColor: 'rgba(0,0,0,0.16)',
  },
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxWidth: 600, width: '100%', maxHeight: '84%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
});
