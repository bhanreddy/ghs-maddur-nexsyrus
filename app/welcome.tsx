import { regionalText, isNamma } from '../src/config/language';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import {
  Action,
  EntranceFrame,
  FlightButton,
  Flourish,
  Help,
  LineIcon,
} from '../src/components/auth/EntranceFrame';
import { useWelcomeZoom } from '../src/components/auth/WelcomeTransition';
import { school, useEntranceDesign } from '../src/components/auth/entranceDesign';
import { SCHOOL_CONFIG } from '../src/constants/schoolConfig';
import { useAuth } from '../src/hooks/useAuth';
import { AuthService } from '../src/services/authService';
import { isStudentRole } from '../src/utils/roleHelpers';

function Rule({ color, unit, flip = false }: { color: string; unit: number; flip?: boolean }) {
  const id = flip ? 'rightRule' : 'leftRule';
  return (
    <Svg width={46 * unit} height={6 * unit} viewBox="0 0 46 6" style={{ transform: [{ scaleX: flip ? -1 : 1 }] }}>
      <Defs>
        <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0" stopColor={color} stopOpacity={0} />
          <Stop offset="1" stopColor={color} />
        </LinearGradient>
      </Defs>
      <Path d="M0 2.5H39L43 0 46 3 43 6 39 3.5H0Z" fill={'url(#' + id + ')'} />
    </Svg>
  );
}

export default function Welcome() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const d = useEntranceDesign();
  const { s, c, local, unit } = d;
  const motion = useWelcomeZoom(!useReducedMotion());
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (loading || user) return;
    let active = true;
    AuthService.getSession()
      .then((session) => {
        if (!active) return;
        if (isStudentRole(session?.validatedUser?.role?.code)) router.replace('/(tabs)/home');
        else setChecked(true);
      })
      .catch(() => {
        if (active) setChecked(true);
      });
    return () => {
      active = false;
    };
  }, [loading, user, router]);

  if (loading || user || !checked || !d.ready) return <View style={{ flex: 1, backgroundColor: c.base }} />;
  const localBrand = local && isNamma;
  const tagline = localBrand ? 'ನೆಕ್ಸ್‌ಸೈರಸ್‌ನಿಂದ' : SCHOOL_CONFIG.tagline;
  const motto =
    tagline === 'Build Your Own Identity'
      ? local
        ? regionalText('Build your own identity') : 'Build your own identity'
      : tagline;
  return (
    <EntranceFrame d={d} progress={motion.progress}>
      <View style={{ alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(12) }}>
          <Rule color={c.foil} unit={unit} />
          <Text
            style={{
              fontFamily: d.label,
              fontSize: s(local ? 14 : 11),
              lineHeight: s(16),
              letterSpacing: local ? 0 : s(3),
              color: c.stamp,
              includeFontPadding: false,
            }}
          >
            {local ? regionalText('WELCOME TO') : 'WELCOME TO'}
          </Text>
          <Rule color={c.foil} unit={unit} flip />
        </View>
        <View
          style={{
            alignSelf: 'center',
            maxWidth: '100%',
            paddingHorizontal: s(5),
            paddingBottom: s(5),
            marginTop: s(2, 4),
            marginBottom: s(8, 5),
          }}
        >
          <Text
            accessibilityRole="header"
            adjustsFontSizeToFit
            numberOfLines={school.title.length > 18 ? 2 : 1}
            style={{
              textAlign: 'center',
              fontFamily: localBrand ? d.label : d.title,
              fontSize: s(60, 6) * Math.min(1, 12 / school.title.length),
              letterSpacing: localBrand ? 0 : -s(2.4),
              lineHeight: s(74, 6),
              color: c.title,
              includeFontPadding: false,
            }}
          >
            {localBrand ? 'ನಮ್ಮ ಶಾಲೆ' : school.title}
          </Text>
          <Flourish d={d} progress={motion.progress} />
        </View>
        {school.kind && !localBrand ? (
          <View style={{ flexDirection: 'row', gap: s(12), alignItems: 'center', justifyContent: 'center' }}>
            <Text
              style={{
                color: c.link,
                fontFamily: d.bold,
                fontSize: s(13),
                letterSpacing: s(2.9),
                lineHeight: s(20),
              }}
            >
              {school.kind.toUpperCase()}
            </Text>
            {!!school.location && (
              <>
                <View
                  style={{ width: s(6), height: s(6), backgroundColor: c.foil, transform: [{ rotate: '45deg' }] }}
                />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{
                    flexShrink: 1,
                    color: c.link,
                    fontFamily: d.bold,
                    fontSize: s(13),
                    letterSpacing: s(2.9),
                    lineHeight: s(20),
                  }}
                >
                  {school.location.toUpperCase()}
                </Text>
              </>
            )}
          </View>
        ) : null}
        {!!motto && (
          <Text
            style={{
              width: '100%',
              fontFamily: d.motto,
              fontSize: s(local ? 15 : 18),
              lineHeight: s(26),
              marginTop: s(12, 8),
              textAlign: 'center',
              color: c.text,
            }}
          >
            {motto}
          </Text>
        )}
      </View>
      <View style={{ marginTop: s(27, 14) }}>
        <FlightButton
          d={d}
          label={local ? regionalText('Log in') : 'Log in'}
          accessibilityLabel={local ? regionalText('Continue to school login') : 'Continue to school login'}
          onPressIn={motion.prepare}
          onPress={motion.openLogin}
          progress={motion.progress}
        />
      </View>
      <View
        style={{ marginTop: s(11, 7), alignItems: 'center', flexDirection: 'row', justifyContent: 'space-evenly' }}
      >
        <Action
          onPress={() => router.push('/admission/enquiry')}
          style={{ flexDirection: 'row', gap: s(7), minHeight: 44, flexShrink: 1 }}
        >
          <LineIcon name="cap" color={c.link} unit={unit} />
          <Text
            style={{
              fontFamily: d.label,
              fontSize: s(local ? 12 : 14),
              color: c.link,
              letterSpacing: -0.15,
              flexShrink: 1,
            }}
          >
            {local ? regionalText('Apply for admission') : 'Apply for admission'}
          </Text>
        </Action>
        <View style={{ backgroundColor: c.line, width: 1, height: s(16) }} />
        <Help d={d} />
      </View>
    </EntranceFrame>
  );
}
