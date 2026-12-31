import { regionalText, isNamma } from '../../config/language';
import React, { useRef, useState } from 'react';
import { Text, TextInput, View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Path, Circle } from 'react-native-svg';
import { Action, FlightButton, Flourish, Help, LineIcon } from './EntranceFrame';
import { smooth } from './EntranceCampus';
import { school, type EntranceDesign } from './entranceDesign';

interface LoginProps {
  d: EntranceDesign;
  progress: SharedValue<number>;
  saved: React.ReactNode;
  email: string;
  password: string;
  emailError: string;
  passwordError: string;
  onEmail: (value: string) => void;
  onPassword: (value: string) => void;
  loading: boolean;
  busy: boolean;
  onLogin: () => void;
  onForgot: () => void;
  onScan: () => void;
}

function Row({
  progress,
  index,
  unit,
  children,
}: {
  progress: SharedValue<number>;
  index: number;
  unit: number;
  children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const u = 1120 * progress.value - index * 56;
    const remaining = (1 - Math.min(1, Math.max(0, (u - 283) / 504))) ** 3;
    return {
      opacity: smooth(u, 304, 582),
      transform: [{ translateY: 40 * unit * remaining }, { scale: 1 - 0.025 * remaining }],
    };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

function ScanCard({ d, onPress, busy }: { d: EntranceDesign; onPress: () => void; busy: boolean }) {
  const { local, c, unit, s } = d;
  return (
    <Action
      onPress={onPress}
      accessibilityLabel={local ? regionalText('Sign in with QR code') : 'Sign in with QR code'}
      disabled={busy}
      style={{
        height: s(64, 3),
        borderColor: c.qrLine,
        borderWidth: 1,
        borderRadius: s(16),
        flexDirection: 'row',
        justifyContent: 'flex-start',
        gap: s(14),
        paddingHorizontal: s(18),
        overflow: 'hidden',
      }}
    >
      <LinearGradient
        colors={c.qr}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            right: s(-85 - i * 11),
            bottom: s(-70 - i * 11),
            width: s(170 + i * 22),
            height: s(120 + i * 22),
            borderRadius: s(120),
            borderWidth: s(12 + i * 11),
            borderColor: c.print,
            transform: [{ rotate: '-25deg' }],
          }}
        />
      ))}
      <View>
        <Svg
          width={s(34)}
          height={s(34)}
          viewBox="0 0 40 40"
          stroke={c.link}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <Path
            d="M3 12V8a5 5 0 0 1 5-5h4m16 0h4a5 5 0 0 1 5 5v4m0 16v4a5 5 0 0 1-5 5h-4m-16 0H8a5 5 0 0 1-5-5v-4"
            strokeWidth="2.35"
          />
          <Path d="M10 10h7.4v7.4H10ZM22.6 10H30v7.4h-7.4ZM10 22.6h7.4V30H10Z" strokeWidth="2.45" />
          <Path d="M22.5 22.5h3V26h-3v4m7.5-7.5V25m-3 5h3v-1" strokeWidth="2.6" />
          {[
            [13.7, 13.7],
            [26.2, 13.7],
            [13.7, 26.2],
          ].map(([x, y]) => (
            <Circle key={x + '-' + y} cx={x} cy={y} r={1} fill={c.link} />
          ))}
        </Svg>
      </View>
      <Text style={{ flex: 1, color: c.link, fontFamily: d.label, fontSize: s(local ? 14 : 15.5) }}>
        {local ? regionalText('Sign in with QR code') : 'Sign in with QR code'}
      </Text>
      <View>
        <LineIcon name="chevron" unit={unit} color={c.link} />
      </View>
    </Action>
  );
}

function Field({
  d,
  kind,
  value,
  error,
  onChange,
  onSubmit,
  onForgot,
  busy,
  inputRef,
}: {
  d: EntranceDesign;
  kind: 'email' | 'lock';
  value: string;
  error: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onForgot?: () => void;
  busy: boolean;
  inputRef?: React.RefObject<TextInput | null>;
}) {
  const { local, s, unit, c } = d;
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const email = kind === 'email';
  const label = email ? (local ? regionalText('Email address') : 'Email address') : local ? regionalText('Password') : 'Password';
  return (
    <View>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginHorizontal: s(3),
        }}
      >
        <Text style={{ fontFamily: d.label, fontSize: s(14), lineHeight: s(19), color: c.ink }}>{label}</Text>
        {onForgot && (
          <Action onPress={onForgot} disabled={busy} style={{ height: 44, marginVertical: (s(19) - 44) / 2 }}>
            <Text style={{ fontFamily: d.label, fontSize: s(local ? 11 : 13), color: c.link }}>
              {local ? regionalText('Forgot password?') : 'Forgot password?'}
            </Text>
          </Action>
        )}
      </View>
      <View
        style={{
          height: s(54, 4),
          borderWidth: 1,
          borderColor: error ? c.error : focused ? c.link : c.line,
          backgroundColor: c.field,
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: s(16),
          paddingHorizontal: s(15),
          gap: s(12),
          marginTop: s(8),
          boxShadow: focused ? '0px 0px 0px 3px ' + c.focus : '0px 3px 7px ' + c.fieldShadow,
        }}
      >
        <LineIcon name={kind} color={c.link} unit={unit} fill={c.focus} />
        <TextInput
          ref={inputRef}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={email ? 'you@example.com' : local ? regionalText('Enter your password') : 'Enter your password'}
          placeholderTextColor={c.hint}
          autoCorrect={false}
          autoCapitalize="none"
          autoComplete={email ? 'email' : 'current-password'}
          keyboardType={email ? 'email-address' : 'default'}
          textContentType={email ? 'username' : 'password'}
          secureTextEntry={!email && !visible}
          editable={!busy}
          returnKeyType={email ? 'next' : 'go'}
          onSubmitEditing={onSubmit}
          selectionColor={c.link}
          style={{
            flex: 1,
            height: '100%',
            padding: 0,
            color: c.ink,
            fontFamily: email || value ? d.roman : d.body,
            fontSize: s(16),
          }}
        />
        {!email && (
          <Action
            onPress={() => setVisible(!visible)}
            accessibilityLabel={
              visible ? (local ? regionalText('Hide password') : 'Hide password') : local ? regionalText('Show password') : 'Show password'
            }
            style={{ height: 44, width: 44, marginRight: -s(10) }}
          >
            <LineIcon name={visible ? 'hide' : 'eye'} color={c.hint} unit={unit} />
          </Action>
        )}
      </View>
      {!!error && (
        <Text
          accessibilityRole="alert"
          style={{ fontSize: s(13), fontFamily: d.body, color: c.error, marginTop: s(5) }}
        >
          {error}
        </Text>
      )}
    </View>
  );
}

export function EntranceLogin({
  d,
  progress,
  saved,
  email,
  password,
  emailError,
  passwordError,
  onEmail,
  onPassword,
  loading,
  busy,
  onLogin,
  onForgot,
  onScan,
}: LoginProps) {
  const { local, s, c, unit } = d;
  const passwordRef = useRef<TextInput>(null);
  const clock = { progress, unit };
  return (
    <>
      <Row {...clock} index={0}>
        <View style={{ marginBottom: s(24, 10), alignItems: 'center' }}>
          <View
            accessibilityRole="header"
            accessible
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: s(7) }}
          >
            <Text
              style={{
                fontFamily: d.greeting,
                fontSize: s(local ? 31 : 40, 4),
                color: c.title,
                lineHeight: s(50, 4),
                letterSpacing: local ? 0 : -s(1.5),
                includeFontPadding: false,
              }}
            >
              {local ? regionalText('Welcome') : 'Welcome'}
            </Text>
            <View>
              <Text
                style={{
                  fontFamily: d.accent,
                  fontSize: s(local ? 31 : 40, 4),
                  color: c.link,
                  lineHeight: s(50, 4),
                  letterSpacing: local ? 0 : -s(1.5),
                  includeFontPadding: false,
                }}
              >
                {local ? regionalText('back') : 'back'}
              </Text>
              <Flourish d={d} progress={progress} login />
            </View>
          </View>
          <Text
            style={{
              fontFamily: local && isNamma ? d.label : d.roman,
              fontSize: s(14),
              lineHeight: s(21),
              color: c.text,
              marginTop: s(6),
              textAlign: 'center',
            }}
          >
            {local && isNamma ? 'ನಮ್ಮ ಶಾಲೆ' : school.full}
          </Text>
        </View>
        {saved}
      </Row>
      <Row {...clock} index={1}>
        <Field
          kind="email"
          value={email}
          error={emailError}
          onChange={onEmail}
          onSubmit={() => passwordRef.current?.focus()}
          d={d}
          busy={busy}
        />
      </Row>
      <View style={{ height: s(17, 5) }} />
      <Row {...clock} index={2}>
        <Field
          kind="lock"
          inputRef={passwordRef}
          value={password}
          error={passwordError}
          onChange={onPassword}
          onSubmit={onLogin}
          onForgot={onForgot}
          d={d}
          busy={busy}
        />
      </Row>
      <View style={{ height: s(24, 8) }} />
      <Row {...clock} index={3}>
        <FlightButton
          d={d}
          label={local ? regionalText('Sign in') : 'Sign in'}
          onPress={onLogin}
          disabled={busy}
          loading={loading}
        />
      </Row>
      <Row {...clock} index={4}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(14), height: s(43, 8) }}>
          <LinearGradient
            colors={[c.base, c.line]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ flex: 1, height: 1 }}
          />
          <Text style={{ fontFamily: d.body, fontSize: s(13), color: c.text }}>{local ? regionalText('or') : 'or'}</Text>
          <LinearGradient
            colors={[c.line, c.base]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ flex: 1, height: 1 }}
          />
        </View>
      </Row>
      <Row {...clock} index={5}>
        <ScanCard d={d} busy={busy} onPress={onScan} />
        <View style={{ marginTop: s(22) }}>
          <Help d={d} />
        </View>
      </Row>
    </>
  );
}
