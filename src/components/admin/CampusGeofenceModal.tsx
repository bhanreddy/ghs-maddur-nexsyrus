import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { api } from '../../services/apiClient';
import * as Haptics from '../../utils/haptics';
import { defaultDarkTheme, defaultLightTheme } from '../../theme/types';
import {
  ALLOW_REAL_BLUR,
  getGlassPalette,
  GlassStatusPill,
  LiquidGlassCard,
} from '../attendance/LiquidGlassPrimitives';
import GeofenceRadar from '../attendance/GeofenceRadar';

interface CampusPolicy {
  id?: string | null;
  campus_name: string;
  center_latitude: number | string;
  center_longitude: number | string;
  radius_meters: number | string;
  max_location_age_seconds: number | string;
  max_accuracy_meters: number | string;
  grace_period_minutes: number | string;
  check_in_start_time: string;
  check_in_end_time: string;
  check_out_start_time: string;
  check_out_end_time: string;
  enforcement_mode: 'disabled' | 'pilot' | 'optional' | 'enforced';
}

interface Props {
  visible: boolean;
  isDark: boolean;
  onClose: () => void;
}

const ROLLOUT_MODES: {
  key: CampusPolicy['enforcement_mode'];
  label: string;
  summary: string;
}[] = [
  { key: 'disabled', label: 'Off', summary: 'Mobile check-in is paused while you finish setup.' },
  { key: 'pilot', label: 'Pilot', summary: 'Active for pilot verification alongside existing records.' },
  { key: 'optional', label: 'Optional', summary: 'Staff can use mobile geofence check-in voluntarily.' },
  { key: 'enforced', label: 'Enforced', summary: 'Requires approved phone, GPS inside campus, and biometrics.' },
];

export default function CampusGeofenceModal({ visible, isDark, onClose }: Props) {
  const palette = useMemo(() => getGlassPalette(isDark ? defaultDarkTheme : defaultLightTheme), [isDark]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [policy, setPolicy] = useState<CampusPolicy>({
    campus_name: 'Main Campus',
    center_latitude: '',
    center_longitude: '',
    radius_meters: 100,
    max_location_age_seconds: 30,
    max_accuracy_meters: 50,
    grace_period_minutes: 15,
    check_in_start_time: '07:00:00',
    check_in_end_time: '11:00:00',
    check_out_start_time: '14:00:00',
    check_out_end_time: '19:00:00',
    enforcement_mode: 'disabled',
  });

  useEffect(() => {
    if (visible) {
      loadPolicy();
    }
  }, [visible]);

  const loadPolicy = async () => {
    try {
      setLoading(true);
      setLoaded(false);
      setLoadError(null);
      const res = await api.get<CampusPolicy>('/attendance/v2/admin/policy');
      if (res) {
        setPolicy(res.id === null ? { ...res, center_latitude: '', center_longitude: '' } : res);
        setLoaded(true);
      }
    } catch (err) {
      console.warn('Failed to fetch campus policy:', err);
      setLoadError('Could not load the current campus rules. Retry before editing.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!loaded || loading || saving) return;
    try {
      const numericFields = [
        'center_latitude',
        'center_longitude',
        'radius_meters',
        'max_location_age_seconds',
        'max_accuracy_meters',
        'grace_period_minutes',
      ] as const;
      const payload = { ...policy };
      for (const field of numericFields) {
        if (String(policy[field]).trim() === '' || !Number.isFinite(Number(policy[field]))) {
          throw new Error('Enter a valid number in every location and timing field.');
        }
        payload[field] = Number(policy[field]);
      }
      setSaving(true);
      await api.put('/attendance/v2/admin/policy', payload);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Policy Saved', 'Campus geofence and attendance rules updated.');
      onClose();
    } catch (err: any) {
      Alert.alert('Save Failed', err.message || 'Could not save policy.');
    } finally {
      setSaving(false);
    }
  };

  const latNum = String(policy.center_latitude ?? '').trim() !== '' ? Number(policy.center_latitude) : NaN;
  const lonNum = String(policy.center_longitude ?? '').trim() !== '' ? Number(policy.center_longitude) : NaN;
  const radNum = Number(policy.radius_meters);
  const accNum = Number(policy.max_accuracy_meters);
  const coordsValid = Number.isFinite(latNum) && Math.abs(latNum) <= 90 && Number.isFinite(lonNum) && Math.abs(lonNum) <= 180;
  const previewRadius = Number.isFinite(radNum) && radNum > 0 ? radNum : 100;
  const previewAcc = Number.isFinite(accNum) && accNum >= 0 ? accNum : 0;
  const effectiveCore = Math.max(0, previewRadius - previewAcc);
  const accOverflows = previewAcc >= previewRadius;
  const activeMode = ROLLOUT_MODES.find(m => m.key === policy.enforcement_mode) || ROLLOUT_MODES[0];

  const inputStyle = [
    styles.input,
    {
      color: palette.ink,
      borderColor: palette.cardBorderStrong,
      backgroundColor: isDark ? 'rgba(15,23,42,0.52)' : 'rgba(255,255,255,0.72)',
    },
  ];

  const sheetBg = isDark ? 'rgba(11,17,34,0.92)' : 'rgba(244,248,255,0.94)';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        {ALLOW_REAL_BLUR ? (
          <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
        ) : Platform.OS === 'web' ? (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } as ViewStyle,
            ]}
          />
        ) : null}
        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: sheetBg,
              borderColor: palette.cardBorderStrong,
            },
          ]}
        >
          {/* Ambient tint behind glass cards */}
          <LinearGradient
            colors={palette.worldGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <LinearGradient
            colors={palette.specularTop}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.topRim}
            pointerEvents="none"
          />

          <View style={[styles.grabHandle, { backgroundColor: isDark ? 'rgba(255,255,255,0.24)' : 'rgba(15,23,42,0.18)' }]} />

          <View style={[styles.header, { borderBottomColor: palette.cardBorder }]}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.title, { color: palette.ink }]}>Campus Geofence & Rules</Text>
              <Text style={[styles.subtitle, { color: palette.muted }]}>
                Attendance boundary, GPS tolerance, and rollout mode
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close campus geofence modal"
              onPress={onClose}
              hitSlop={10}
              style={[
                styles.closeBtn,
                { backgroundColor: palette.cardFillStrong, borderColor: palette.cardBorderStrong },
              ]}
            >
              <Ionicons name="close" size={20} color={palette.ink} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loaderBox}>
              <ActivityIndicator size="large" color={palette.primary} />
              <Text style={[styles.loaderText, { color: palette.muted }]}>Loading campus rules…</Text>
            </View>
          ) : loadError ? (
            <View style={styles.loaderBox}>
              <View style={[styles.errorOrb, { backgroundColor: palette.coralSoft, borderColor: palette.coralBorder }]}>
                <Ionicons name="cloud-offline-outline" size={24} color={palette.coral} />
              </View>
              <Text style={[styles.errorCopy, { color: palette.body }]}>{loadError}</Text>
              <TouchableOpacity
                onPress={loadPolicy}
                accessibilityRole="button"
                accessibilityLabel="Retry loading campus rules"
                style={[styles.retryPill, { backgroundColor: palette.primarySoft, borderColor: palette.primaryBorder }]}
              >
                <Text style={{ color: palette.isDark ? '#E0E7FF' : palette.primary, fontWeight: '700' }}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
              {/* Live Boundary Preview */}
              <LiquidGlassCard palette={palette} strong radius={24} style={{ gap: 12 }}>
                <View style={styles.previewRow}>
                  <GeofenceRadar
                    palette={palette}
                    size={96}
                    mode="preview"
                    radius={previewRadius}
                    maxAccuracy={previewAcc}
                  />
                  <View style={styles.previewCopy}>
                    <GlassStatusPill
                      label={accOverflows ? 'Tolerance too wide' : coordsValid ? 'Boundary ready' : 'Set coordinates'}
                      tone={accOverflows ? 'coral' : coordsValid ? 'emerald' : 'amber'}
                      dot
                      palette={palette}
                    />
                    <Text style={[styles.previewTitle, { color: palette.ink }]} numberOfLines={1}>
                      {policy.campus_name || 'Main Campus'}
                    </Text>
                    <Text style={[styles.previewMeta, { color: palette.muted }]}>
                      {accOverflows
                        ? 'Max accuracy meets or exceeds radius — lower tolerance or widen the campus zone.'
                        : `Safe inner core: ~${Math.round(effectiveCore)} m inside the ${Math.round(previewRadius)} m ring.`}
                    </Text>
                  </View>
                </View>
              </LiquidGlassCard>

              {/* Rollout Mode */}
              <LiquidGlassCard palette={palette} radius={22} style={{ gap: 10 }}>
                <Text style={[styles.sectionHeading, { color: palette.ink }]}>Rollout Mode</Text>
                <View
                  style={[
                    styles.rolloutTrack,
                    {
                      backgroundColor: isDark ? 'rgba(15,23,42,0.48)' : 'rgba(15,23,42,0.06)',
                      borderColor: palette.cardBorder,
                    },
                  ]}
                >
                  {ROLLOUT_MODES.map(m => {
                    const active = policy.enforcement_mode === m.key;
                    return (
                      <TouchableOpacity
                        key={m.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => setPolicy({ ...policy, enforcement_mode: m.key })}
                        style={[
                          styles.rolloutChip,
                          active && {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.16)' : '#FFFFFF',
                            borderColor: palette.primaryBorder,
                            borderWidth: 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.rolloutText,
                            { color: active ? (isDark ? '#FFFFFF' : palette.primary) : palette.muted },
                          ]}
                        >
                          {m.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={[styles.modeHint, { color: palette.muted }]}>{activeMode.summary}</Text>
              </LiquidGlassCard>

              {/* Campus Boundary Group */}
              <LiquidGlassCard palette={palette} radius={22} style={{ gap: 12 }}>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="location-outline" size={16} color={palette.primary} />
                  <Text style={[styles.sectionHeading, { color: palette.ink }]}>Campus Boundary</Text>
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: palette.body }]}>Campus Name</Text>
                  <TextInput
                    style={inputStyle}
                    value={policy.campus_name}
                    placeholderTextColor={palette.muted}
                    onChangeText={v => setPolicy({ ...policy, campus_name: v })}
                  />
                </View>

                <View style={styles.rowTwo}>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Latitude</Text>
                    <TextInput
                      style={inputStyle}
                      keyboardType="numeric"
                      placeholder="17.3850"
                      placeholderTextColor={palette.muted}
                      value={String(policy.center_latitude ?? '')}
                      onChangeText={v => setPolicy({ ...policy, center_latitude: v })}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Longitude</Text>
                    <TextInput
                      style={inputStyle}
                      keyboardType="numeric"
                      placeholder="78.4867"
                      placeholderTextColor={palette.muted}
                      value={String(policy.center_longitude ?? '')}
                      onChangeText={v => setPolicy({ ...policy, center_longitude: v })}
                    />
                  </View>
                </View>

                <View style={styles.rowTwo}>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Geofence Radius (m)</Text>
                    <TextInput
                      style={inputStyle}
                      keyboardType="numeric"
                      placeholderTextColor={palette.muted}
                      value={String(policy.radius_meters ?? '')}
                      onChangeText={v => setPolicy({ ...policy, radius_meters: v })}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Max Accuracy (m)</Text>
                    <TextInput
                      style={inputStyle}
                      keyboardType="numeric"
                      placeholderTextColor={palette.muted}
                      value={String(policy.max_accuracy_meters ?? '')}
                      onChangeText={v => setPolicy({ ...policy, max_accuracy_meters: v })}
                    />
                  </View>
                </View>
              </LiquidGlassCard>

              {/* Daily Attendance Windows Group */}
              <LiquidGlassCard palette={palette} radius={22} style={{ gap: 12 }}>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="time-outline" size={16} color={palette.primary} />
                  <Text style={[styles.sectionHeading, { color: palette.ink }]}>Attendance Windows</Text>
                </View>

                <View style={styles.rowTwo}>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Check-In Start</Text>
                    <TextInput
                      style={inputStyle}
                      value={policy.check_in_start_time}
                      placeholder="07:30"
                      placeholderTextColor={palette.muted}
                      onChangeText={v => setPolicy({ ...policy, check_in_start_time: v })}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Check-In End</Text>
                    <TextInput
                      style={inputStyle}
                      value={policy.check_in_end_time}
                      placeholder="10:00"
                      placeholderTextColor={palette.muted}
                      onChangeText={v => setPolicy({ ...policy, check_in_end_time: v })}
                    />
                  </View>
                </View>

                <View style={styles.rowTwo}>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Check-Out Start</Text>
                    <TextInput
                      style={inputStyle}
                      value={policy.check_out_start_time}
                      placeholder="15:30"
                      placeholderTextColor={palette.muted}
                      onChangeText={v => setPolicy({ ...policy, check_out_start_time: v })}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Check-Out End</Text>
                    <TextInput
                      style={inputStyle}
                      value={policy.check_out_end_time}
                      placeholder="19:00"
                      placeholderTextColor={palette.muted}
                      onChangeText={v => setPolicy({ ...policy, check_out_end_time: v })}
                    />
                  </View>
                </View>
              </LiquidGlassCard>

              {/* Timing & Freshness Group */}
              <LiquidGlassCard palette={palette} radius={22} style={{ gap: 12 }}>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="shield-checkmark-outline" size={16} color={palette.primary} />
                  <Text style={[styles.sectionHeading, { color: palette.ink }]}>Timing & Freshness</Text>
                </View>

                <View style={styles.rowTwo}>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Grace Period (min)</Text>
                    <TextInput
                      style={inputStyle}
                      keyboardType="numeric"
                      placeholderTextColor={palette.muted}
                      value={String(policy.grace_period_minutes ?? '')}
                      onChangeText={v => setPolicy({ ...policy, grace_period_minutes: v })}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={[styles.fieldLabel, { color: palette.body }]}>Max Location Age (s)</Text>
                    <TextInput
                      style={inputStyle}
                      keyboardType="numeric"
                      placeholderTextColor={palette.muted}
                      value={String(policy.max_location_age_seconds ?? '')}
                      onChangeText={v => setPolicy({ ...policy, max_location_age_seconds: v })}
                    />
                  </View>
                </View>
              </LiquidGlassCard>

              <View
                style={[
                  styles.noteBox,
                  { backgroundColor: palette.primarySoft, borderColor: palette.primaryBorder },
                ]}
              >
                <Ionicons name="information-circle-outline" size={17} color={palette.primary} />
                <Text style={[styles.noteText, { color: palette.body }]}>
                  Server calculates the Haversine distance and checks uncertainty: distance + accuracy must be within the geofence radius.
                </Text>
              </View>
            </ScrollView>
          )}

          <View
            style={[
              styles.footer,
              {
                borderTopColor: palette.cardBorder,
                backgroundColor: isDark ? 'rgba(10,16,32,0.72)' : 'rgba(255,255,255,0.72)',
              },
            ]}
          >
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onClose}
              style={[
                styles.cancelBtn,
                { backgroundColor: palette.cardFillSubtle, borderColor: palette.cardBorder },
              ]}
            >
              <Text style={{ color: palette.body, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={saving || loading || !loaded}
              onPress={handleSave}
              style={[
                styles.saveBtn,
                {
                  backgroundColor: palette.primary,
                  borderColor: 'rgba(255,255,255,0.42)',
                  opacity: saving || loading || !loaded ? 0.45 : 1,
                },
              ]}
            >
              <LinearGradient
                colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              {saving ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.saveText}>Save Geofence Rules</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6,11,24,0.62)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    maxHeight: '90%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  topRim: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1.5,
    borderRadius: 2,
    zIndex: 2,
  },
  grabHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  title: { fontSize: 19, fontWeight: '700', letterSpacing: -0.4 },
  subtitle: { fontSize: 12.5, lineHeight: 17 },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderBox: { padding: 48, alignItems: 'center', gap: 12 },
  loaderText: { fontSize: 13, fontWeight: '500' },
  errorOrb: {
    width: 54,
    height: 54,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorCopy: { fontSize: 14, textAlign: 'center', lineHeight: 20, maxWidth: 300 },
  retryPill: {
    paddingHorizontal: 20,
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { maxHeight: '100%' },
  bodyContent: { padding: 16, gap: 12, paddingBottom: 20 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  previewCopy: { flex: 1, gap: 6, minWidth: 0 },
  previewTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  previewMeta: { fontSize: 12.5, lineHeight: 18 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionHeading: { fontSize: 14, fontWeight: '700', letterSpacing: -0.1 },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  rolloutTrack: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  rolloutChip: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rolloutText: { fontSize: 12.5, fontWeight: '700' },
  modeHint: { fontSize: 12, lineHeight: 17 },
  input: {
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  rowTwo: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  noteText: { fontSize: 12, lineHeight: 17, flex: 1 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    gap: 10,
  },
  cancelBtn: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  saveText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700', letterSpacing: 0.15 },
});
