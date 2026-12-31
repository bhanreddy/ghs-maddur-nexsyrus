import { localLanguage, type AppLanguage, appLanguages, localName, regionalText } from '../../config/language';
import React, { useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type ViewStyle,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Defs,
  LinearGradient as SvgGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  SvgXml,
} from 'react-native-svg';
import { SCHOOL_CONFIG } from '../../constants/schoolConfig';
import { EntranceCampus, smooth } from './EntranceCampus';
import { buttonArt, foldedPlane, floweringBranch, glyphs } from './campusArt';
import type { EntranceDesign } from './entranceDesign';

type DesignProps = { d: EntranceDesign };
type Clock = SharedValue<number>;
type ActionProps = Omit<PressableProps, 'style' | 'children'> & { style?: ViewStyle; children: React.ReactNode };
export function Action({ style, children, ...props }: ActionProps) {
  const reduced = useReducedMotion();
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => [
        styles.center,
        style,
        props.disabled
          ? { opacity: 0.58 }
          : pressed && { opacity: 0.87, transform: [{ scale: reduced ? 1 : 0.967 }] },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function LineIcon({
  name,
  color,
  unit,
  fill = 'none',
}: {
  name: keyof typeof glyphs;
  color: string;
  unit: number;
  fill?: string;
}) {
  const [size, path] = glyphs[name];
  return (
    <Svg width={size * unit} height={size * unit} viewBox="0 0 24 24">
      <Path
        d={path}
        fill={fill}
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={['back', 'down', 'chevron'].includes(name) ? 2.15 : 1.85}
      />
    </Svg>
  );
}

export function FlightButton({
  d,
  label,
  loading,
  progress,
  ...props
}: DesignProps & {
  label: string;
  loading?: boolean;
  progress?: Clock;
  onPress: () => void;
  onPressIn?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { unit, s, c } = d;
  const takeoff = useAnimatedStyle(() => {
    const t = smooth(progress?.value ?? 0, 0, 0.25);
    return { transform: [{ translateX: 30 * t * unit }, { translateY: -23 * t * unit }] };
  });
  const height = progress ? s(60, 6) : s(56, 4);
  return (
    <View style={{ borderRadius: s(16), boxShadow: '0px 8px 18px -5px ' + c.shade }}>
      <Action accessibilityLabel={label} {...props} style={{ height, borderRadius: s(16), overflow: 'hidden' }}>
        <LinearGradient
          colors={c.button}
          start={{ x: 0, y: 0.2 }}
          end={{ x: 1, y: 0.75 }}
          style={StyleSheet.absoluteFill}
        />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <SvgXml xml={buttonArt} width="100%" height="100%" />
        </View>
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: s(16),
              borderTopWidth: 1.6,
              borderTopColor: '#ffffff54',
              borderBottomWidth: 2,
              borderBottomColor: c.buttonEdge,
            },
          ]}
        />
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <View style={[styles.row, { gap: s(12) }]}>
            <Text
              style={{ fontFamily: d.label, color: 'white', fontSize: s(progress ? 18 : 17), letterSpacing: -0.2 }}
            >
              {label}
            </Text>
            <Animated.View style={takeoff}>
              <SvgXml xml={foldedPlane(c.campus)} width={s(28)} height={s(26)} />
            </Animated.View>
          </View>
        )}
      </Action>
    </View>
  );
}

export function Flourish({ d, progress, login = false }: DesignProps & { progress: Clock; login?: boolean }) {
  const ink = useAnimatedStyle(() => ({
    transform: [{ scaleX: login ? smooth(progress.value, 0.53, 0.965) : 1 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          right: d.s(login ? -2 : -4),
          bottom: d.s(login ? -2 : 5),
          transformOrigin: 'left center',
        },
        ink,
      ]}
    >
      <Svg viewBox="0 0 128 16" width={d.s(login ? 85 : 68)} height={d.s(login ? 11 : 13)}>
        <Path fill={d.c.flourish} d="M1 14C28 1 89 -3 122 5Q130 9 124 9C84 3 31 7 1 14Z" />
        {!login && <Path fill={d.c.flourish} d="M58 11Q87 5 124 12Q97 9 58 11Z" />}
      </Svg>
    </Animated.View>
  );
}

function Letterhead({ d, progress, intro }: DesignProps & { progress: Clock; intro: Clock }) {
  const { unit, s, c } = d;
  const branch = useMemo(() => floweringBranch(c.foil, c.bloom, c.campus.highlight), [c]);
  const seal = useAnimatedStyle(() => ({
    transform: [
      { translateY: -4 * unit * smooth(progress.value, 0.25, 0.71) },
      {
        scale:
          0.924 +
          0.076 * (1 - (1 - Math.min(1, intro.value / 710)) ** 3) -
          0.22 * smooth(progress.value, 0.123, 0.755),
      },
    ],
  }));
  return (
    <>
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            bottom: -s(225),
            backgroundColor: c.base,
            borderTopLeftRadius: s(40),
            borderTopRightRadius: s(40),
            overflow: 'hidden',
          },
        ]}
      >
        <LinearGradient colors={[c.paper, c.base]} style={{ height: s(188) }} />
        <Svg width="100%" height={s(150)} style={StyleSheet.absoluteFill} viewBox="0 0 400 150">
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="0%" rx="60%" ry="94%">
              <Stop offset="0" stopColor={c.halo} />
              <Stop offset="1" stopColor={c.halo} stopOpacity={0} />
            </RadialGradient>
            <SvgGradient id="edge" x2="0%" y2="100%">
              <Stop offset="0" stopColor={c.foil} stopOpacity={0.62} />
              <Stop offset="0.9" stopColor={c.foil} stopOpacity={0} />
            </SvgGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#halo)" />
          <Path d="M6 104V42Q6 6 42 6H358Q394 6 394 42V104" stroke="url(#edge)" fill="none" />
        </Svg>
      </View>
      <Animated.View
        renderToHardwareTextureAndroid
        pointerEvents="none"
        style={[
          styles.center,
          { position: 'absolute', left: s(100), top: s(-51), width: s(200), height: s(110) },
          seal,
        ]}
      >
        <SvgXml xml={branch} width={s(200)} height={s(110)} />
        <View
          style={[
            styles.center,
            {
              position: 'absolute',
              width: s(110),
              height: s(110),
              backgroundColor: c.paper,
              borderColor: c.gilt,
              borderWidth: 1,
              borderRadius: s(55),
              boxShadow: '0px 5px 15px ' + c.softShadow,
            },
          ]}
        >
          <View
            style={[
              styles.center,
              {
                width: s(104),
                height: s(104),
                backgroundColor: '#fff',
                borderRadius: s(52),
                borderColor: c.rim,
                borderWidth: 1,
              },
            ]}
          >
            <Image
              accessible={false}
              source={SCHOOL_CONFIG.logo}
              resizeMode="contain"
              style={{ width: s(85), height: s(85), borderRadius: s(43) }}
            />
          </View>
        </View>
      </Animated.View>
    </>
  );
}

function Navigation({ d, back, progress }: DesignProps & { back?: () => void; progress: Clock }) {
  const { local, i18n, s, c, unit, insets } = d;
  const [menu, setMenu] = useState(false);
  const control: ViewStyle = {
    height: Math.max(44, s(44)),
    minWidth: Math.max(44, s(44)),
    borderRadius: 36,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassLine,
  };
  const login = !!back;
  const themeVisibility = useAnimatedStyle(() => ({
    opacity: login ? 1 : 1 - smooth(progress.value, 0.28, 0.33),
  }));
  const position = useAnimatedStyle(() => {
    const t = login ? smooth(progress.value, 0.285, 0.594) : 1 - smooth(progress.value, 0.045, 0.318);
    return { opacity: t, transform: [{ translateX: login ? -20 * unit * (1 - t) : 0 }] };
  });
  const choose = (language: AppLanguage) => {
    setMenu(false);
    void i18n.changeLanguage(language);
    void AsyncStorage.setItem('appLanguage', language).catch(() => {});
  };
  return (
    <>
      {menu && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setMenu(false)}
          accessibilityLabel="Close language menu"
        />
      )}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: Math.max(insets.top + 8, s(52)),
          left: s(20),
          right: s(20),
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <Animated.View style={position}>
          {back ? (
            <Action accessibilityLabel={local ? regionalText('Back') : 'Back'} onPress={back} style={control}>
              <LineIcon name="back" color={c.chrome} unit={unit} />
            </Action>
          ) : (
            <Action
              accessibilityLabel={local ? regionalText('Change language') : 'Change language'}
              accessibilityState={{ expanded: menu }}
              onPress={() => setMenu(!menu)}
              style={{ ...control, width: s(85), flexDirection: 'row', gap: s(6) }}
            >
              <LineIcon name="globe" color={c.chrome} unit={unit} />
              <Text style={{ color: c.chrome, fontSize: s(13.5), fontFamily: d.label }}>{local ? localLanguage.toUpperCase() : 'EN'}</Text>
              <LineIcon name="down" color={c.chrome} unit={unit} />
            </Action>
          )}
        </Animated.View>
        <Animated.View style={themeVisibility}>
          <Action
            accessibilityLabel={d.dark ? 'Switch to day' : 'Switch to night'}
            onPress={() => {
              setMenu(false);
              d.toggleTheme();
            }}
            style={control}
          >
            <LineIcon name={d.dark ? 'sun' : 'moon'} color={c.chrome} unit={unit} />
          </Action>
        </Animated.View>
        {menu && (
          <View
            style={{
              position: 'absolute',
              top: Math.max(52, s(53)),
              backgroundColor: c.base,
              padding: 6,
              borderRadius: 18,
              boxShadow: '0 10px 28px ' + c.softShadow,
            }}
          >
            {(appLanguages).map((lang) => (
              <Action
                key={lang}
                style={{
                  height: 44,
                  width: s(116),
                  borderRadius: 12,
                  backgroundColor: local === (lang === localLanguage) ? c.focus : 'transparent',
                }}
                onPress={() => choose(lang)}
              >
                <Text style={{ fontFamily: lang === localLanguage ? 'CampusLocal' : d.bold, fontSize: 15, color: c.ink }}>
                  {lang === localLanguage ? localName : 'English'}
                </Text>
              </Action>
            ))}
          </View>
        )}
      </View>
    </>
  );
}

export function Help({ d }: DesignProps) {
  const { local, c, unit, s } = d;
  const [show, setShow] = useState(false);
  const reduced = useReducedMotion();
  return (
    <>
      <Action
        onPress={() => setShow(true)}
        style={{
          height: Math.max(44, s(44)),
          flexDirection: 'row',
          gap: s(7),
          alignSelf: 'center',
          paddingHorizontal: s(7),
        }}
      >
        <LineIcon name="help" color={c.link} unit={unit} />
        <Text style={{ color: c.text, fontFamily: d.label, fontSize: s(local ? 12 : 14) }}>
          {local ? regionalText('Need help?') : 'Need help?'}
        </Text>
      </Action>
      <Modal
        visible={show}
        transparent
        animationType={reduced ? 'none' : 'fade'}
        onRequestClose={() => setShow(false)}
      >
        <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
          <Pressable
            accessibilityLabel="Dismiss"
            onPress={() => setShow(false)}
            style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }]}
          />
          <View
            style={{
              width: '100%',
              maxWidth: s(400),
              padding: s(28),
              paddingBottom: Math.max(d.insets.bottom, s(32)),
              backgroundColor: c.base,
              borderTopLeftRadius: s(30),
              borderTopRightRadius: s(30),
            }}
          >
            <Text accessibilityRole="header" style={{ fontFamily: d.greeting, fontSize: s(27), color: c.title }}>
              {local ? regionalText('Need help signing in?') : 'Need help signing in?'}
            </Text>
            <Text
              style={{
                color: c.text,
                fontFamily: d.body,
                fontSize: s(15),
                lineHeight: s(23),
                marginVertical: s(17),
              }}
            >
              {local
                ? regionalText('Contact the school office for your login email or school-issued QR card.') : 'Contact the school office for your login email or school-issued QR card.'}
            </Text>
            <Action
              onPress={() => setShow(false)}
              style={{ height: s(54), borderRadius: s(16), backgroundColor: c.button[1] }}
            >
              <Text style={{ color: 'white', fontSize: s(16), fontFamily: d.label }}>{local ? regionalText('Got it') : 'Got it'}</Text>
            </Action>
          </View>
        </View>
      </Modal>
    </>
  );
}

interface FrameProps extends DesignProps {
  progress: Clock;
  back?: () => void;
  sharesCampus?: boolean;
}
export function EntranceFrame({ d, progress, back, sharesCampus, children }: PropsWithChildren<FrameProps>) {
  const { s, unit, trim, shift, sceneScale, dark, c } = d;
  const login = !!back;
  const reduced = useReducedMotion();
  const intro = useSharedValue(login || reduced ? 1650 : 0);
  useEffect(() => {
    if (!login && !reduced) intro.value = withTiming(1650, { duration: 1650, easing: Easing.linear });
  }, [intro, login, reduced]);
  const sheet = useAnimatedStyle(() => {
    const p = progress.value;
    const rise = 1 - (1 - Math.min(1, Math.max(0, (intro.value - 175) / 895))) ** 3;
    const offset =
      5 * (1 - rise) +
      12 * (smooth(p, 0, 0.177) - smooth(p, 0.177, 0.48)) -
      3 * (smooth(p, 0.616, 0.805) - smooth(p, 0.805, 0.982));
    return { transform: [{ translateY: unit * ((login ? 204 : 0) - 204 * p + offset) }] };
  });
  const welcome = useAnimatedStyle(() => {
    const leave = smooth(progress.value, 0.048, 0.25);
    const introFade = smooth(intro.value, 300, 950);
    return {
      opacity: (0.89 + 0.11 * introFade) * (1 - leave),
      transform: [{ translateY: unit * (5 * (1 - introFade) + 32 * leave) }, { scale: 1 - 0.038 * leave }],
    };
  });
  const Scroll = login ? KeyboardAwareScrollView : ScrollView;
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        backgroundColor: sharesCampus ? 'transparent' : c.surround,
      }}
    >
      <StatusBar barStyle="light-content" />
      <View
        style={{
          width: s(400),
          flex: 1,
          overflow: 'hidden',
          backgroundColor: sharesCampus ? 'transparent' : c.base,
        }}
      >
        {!sharesCampus && (
          <EntranceCampus {...{ progress, intro, unit, trim, sceneScale, dark }} colors={c.campus} />
        )}
        <Scroll
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          keyboardShouldPersistTaps="handled"
          {...(login ? { bottomOffset: s(136) } : {})}
          contentContainerStyle={{ flexGrow: 1, paddingTop: s((login ? 247 : 451) + shift) }}
        >
          <Animated.View
            style={[
              {
                flexGrow: 1,
                paddingTop: login ? s(61, 10) : s(77, 10),
                paddingHorizontal: s(28),
                paddingBottom: Math.max(d.insets.bottom, s(20)),
              },
              sheet,
            ]}
          >
            <Letterhead {...{ d, progress, intro }} />
            {login ? children : <Animated.View style={welcome}>{children}</Animated.View>}
          </Animated.View>
          <Navigation {...{ d, progress, back }} />
        </Scroll>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
