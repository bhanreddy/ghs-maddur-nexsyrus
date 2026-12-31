import { isLocal, regionalField } from '../../config/language';
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { translateDriverDirection } from '../../utils/driverI18n';
import { useDriver } from './DriverSession';
import ReadAloudButton from '../../components/ReadAloudButton';
import { Sheet, Tap, useDriverTheme } from './ui';

const artwork = require('../../../assets/images/student-actions/transport-clay.png');

export function TripChoice({ compact = false }: { compact?: boolean }) {
  const { selection, bus, route, routeName, leg, trip, choose, busy } = useDriver();
  const { t, i18n } = useTranslation();
  const { s, c } = useDriverTheme();
  const [picker, setPicker] = useState<'bus' | 'route'>();
  if (!selection) return null;
  const routes = selection.routes.filter((item) => item.bus_id === bus?.id);
  const editable = !trip && !busy;
  const changeBus = editable && selection.buses.length > 1;
  const changeRoute = editable && routes.length > 1;
  const busName = bus ? t('driver_ui.bus_label', { number: bus.bus_no }) : t('driver_ui.no_bus');
  const choice = picker === 'bus' ? t('driver_ui.bus_choice') : t('driver_ui.route_choice');
  const direction = translateDriverDirection(route?.direction === 'both' ? leg : route?.direction, t);
  const options = !picker
    ? []
    : picker === 'bus'
      ? selection.buses.map((b) => ({
          id: b.id,
          title: t('driver_ui.bus_label', { number: b.bus_no }),
          subtitle: b.registration_no,
          selected: b.id === bus?.id,
        }))
      : routes.map((r) => ({
          id: r.id,
          title: (isLocal(i18n.language) && regionalField(r.name_te)?.trim()) || r.name,
          subtitle: translateDriverDirection(r.direction, t),
          selected: r.id === route?.id,
        }));
  return (
    <View style={[s.card, styles.shell, !compact && c.shadow]}>
      <Tap
        disabled={!changeBus}
        accessibilityRole={changeBus ? 'button' : 'text'}
        accessibilityLabel={[busName, bus?.registration_no, changeBus && t('driver_ui.select_bus')]
          .filter(Boolean)
          .join(', ')}
        onPress={() => setPicker('bus')}
        style={compact ? [s.row, styles.compact] : [styles.hero, { backgroundColor: c.busPaper }]}
      >
        {!compact && (
          <View style={styles.art} pointerEvents="none">
            <Image source={artwork} accessible={false} resizeMode="cover" style={StyleSheet.absoluteFill} />
            <LinearGradient
              colors={[c.busPaper, c.busPaper + '00']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 0.36, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </View>
        )}
        {compact && (
          <View style={s.icon}>
            <Ionicons name="bus" size={26} color={c.accent} />
          </View>
        )}
        <View style={compact ? s.flex : styles.identity}>
          <Text style={compact ? s.name : [s.title, { fontSize: c.sizes.display }]}>{busName}</Text>
          {!compact && !!bus?.registration_no && (
            <Text style={[s.label, { letterSpacing: 0.7 }]}>{bus.registration_no}</Text>
          )}
          {compact && !changeRoute && (
            <Text style={s.sub}>{[routeName, route && direction].filter(Boolean).join(' · ')}</Text>
          )}
          {changeBus && !compact && (
            <View style={[s.row, styles.change, { backgroundColor: c.surface, borderColor: c.line }]}>
              <Ionicons name="swap-horizontal" size={20} color={c.accent} />
              <Text style={[s.label, { color: c.accent }]}>{t('driver_ui.change')}</Text>
            </View>
          )}
        </View>
        {compact && changeBus && <Ionicons name="chevron-down" color={c.accent} size={22} />}
      </Tap>
      {route && (!compact || changeRoute) && (
        <>
          <View style={s.divider} />
          <Tap
            onPress={() => setPicker('route')}
            disabled={!changeRoute}
            accessibilityRole={changeRoute ? 'button' : 'text'}
            accessibilityLabel={[routeName, direction, changeRoute && t('driver_ui.select_route')]
              .filter(Boolean)
              .join(', ')}
            style={[s.row, styles.route]}
          >
            <View style={s.icon}>
              <Ionicons name="map" size={24} color={c.accent} />
            </View>
            <View style={s.flex}>
              <Text style={s.sub}>
                {t('driver_ui.route')}
                {(compact || route.direction !== 'both') && ' · ' + direction}
              </Text>
              <Text style={s.heading}>{routeName}</Text>
            </View>
            {changeRoute && <Ionicons name="chevron-down" color={c.accent} size={22} />}
          </Tap>
        </>
      )}
      {!compact && !trip && route?.direction === 'both' && (
        <View style={[s.row, styles.legs]}>
          {(['morning', 'evening'] as const).map((value) => {
            const active = value === leg;
            const color = active ? c.accent : c.muted;
            const label = value === 'morning' ? t('driver_ui.pickup') : t('driver_ui.dropoff');
            const time = translateDriverDirection(value, t);
            return (
              <Tap
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={time + ', ' + label}
                disabled={!editable}
                onPress={() => choose(route.bus_id, route.id, value)}
                style={[
                  s.flex,
                  styles.leg,
                  {
                    borderRadius: c.radii.control,
                    backgroundColor: active ? c.soft : c.surface,
                    borderColor: active ? c.accent : c.line,
                  },
                ]}
              >
                <Ionicons name={value === 'morning' ? 'school' : 'home'} size={26} color={color} />
                <View style={{ flexShrink: 1 }}>
                  <Text style={[s.name, { color }]}>{label}</Text>
                  <Text style={s.sub}>{time}</Text>
                </View>
                {active && (
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    style={[styles.check, { backgroundColor: c.surface }]}
                    color={color}
                  />
                )}
              </Tap>
            );
          })}
        </View>
      )}
      {picker && editable && (
        <Sheet title={choice} onClose={() => setPicker(undefined)}>
          {options.map((option) => (
            <View key={option.id} style={[s.row, { gap: 12 }]}>
              <Tap
                accessibilityRole="radio"
                accessibilityState={{ checked: option.selected }}
                accessibilityLabel={[option.title, option.subtitle].filter(Boolean).join(', ')}
                style={[
                  s.row,
                  s.flex,
                  s.inset,
                  {
                    gap: 8,
                    paddingHorizontal: 8,
                    backgroundColor: option.selected ? c.soft : c.surface,
                    borderWidth: 2,
                    borderColor: option.selected ? c.accent : c.line,
                  },
                ]}
                onPress={() => {
                  if (!option.selected) {
                    if (picker === 'bus') choose(option.id);
                    else if (bus) choose(bus.id, option.id);
                  }
                  setPicker(undefined);
                }}
              >
                {picker === 'bus' ? (
                  <Image source={artwork} style={{ width: 48, height: 48, borderRadius: c.radii.control }} />
                ) : (
                  <Ionicons name="map" size={28} color={c.accent} />
                )}
                <View style={s.flex}>
                  <Text style={s.heading}>{option.title}</Text>
                  {!!option.subtitle && <Text style={s.sub}>{option.subtitle}</Text>}
                </View>
                <Ionicons
                  name={option.selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={28}
                  color={option.selected ? c.accent : c.muted}
                />
              </Tap>
              <ReadAloudButton
                size={44}
                subject={option.title}
                id={['driver-choice', picker, option.id, i18n.language].join('-')}
                text={[option.title, option.subtitle]}
              />
            </View>
          ))}
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { overflow: 'hidden', padding: 0, gap: 0 },
  hero: { minHeight: 156, justifyContent: 'center' },
  art: { position: 'absolute', width: '54%', maxWidth: 240, height: '100%', right: 0, top: 0 },
  identity: { width: '56%', padding: 16, gap: 4 },
  change: {
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 16,
    borderWidth: 1,
  },
  compact: { paddingHorizontal: 16, paddingVertical: 12 },
  route: { padding: 16 },
  legs: { paddingHorizontal: 12, paddingBottom: 12, gap: 8, alignItems: 'stretch' },
  leg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 2,
    minHeight: 72,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  check: { position: 'absolute', right: -4, top: -8, borderRadius: 12, overflow: 'hidden' },
});
