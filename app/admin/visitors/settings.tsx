import { useSettingsPageStyles } from '@/src/components/SettingsPage';
import { SettingsAction, SettingsToggle } from '@/src/components/SettingsSection';
import { SettingsDesign as D } from '@/src/theme/themes';
import { TourTarget, TourScrollView } from '@/src/features/app-tour';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from '@/src/utils/haptics';
import { useTheme } from '@/src/hooks/useTheme';
import { visitorService } from '@/src/services/visitorService';

export default function AdminVisitorSettingsScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const presentation = useSettingsPageStyles();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Policy & Settings state
  const [earlyMinutes, setEarlyMinutes] = useState('15');
  const [lateMinutes, setLateMinutes] = useState('30');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [graceMinutes, setGraceMinutes] = useState('15');
  const [maxActiveVisitors, setMaxActiveVisitors] = useState('150');

  const [requireHostApproval, setRequireHostApproval] = useState(true);
  const [allowWalkins, setAllowWalkins] = useState(true);
  const [requirePhoto, setRequirePhoto] = useState(true);
  const [autoApproveParents, setAutoApproveParents] = useState(true);
  const [notifyHostOnCheckin, setNotifyHostOnCheckin] = useState(true);

  useEffect(() => {
    visitorService
      .getSettings()
      .then((res) => {
        if (res?.settings) {
          const s = res.settings;
          if (s.allowed_early_entry_minutes !== undefined)
            setEarlyMinutes(String(s.allowed_early_entry_minutes));
          if (s.allowed_late_entry_minutes !== undefined)
            setLateMinutes(String(s.allowed_late_entry_minutes));
          if (s.default_visit_duration_minutes !== undefined)
            setDurationMinutes(String(s.default_visit_duration_minutes));
          if (s.overstay_grace_period_minutes !== undefined)
            setGraceMinutes(String(s.overstay_grace_period_minutes));
          if (s.max_active_visitors_allowed !== undefined)
            setMaxActiveVisitors(String(s.max_active_visitors_allowed));

          if (s.require_host_approval !== undefined) setRequireHostApproval(s.require_host_approval);
          if (s.allow_walkin_registration !== undefined)
            setAllowWalkins(s.allow_walkin_registration);
          if (s.require_visitor_photo !== undefined) setRequirePhoto(s.require_visitor_photo);
          if (s.auto_approve_parents !== undefined)
            setAutoApproveParents(s.auto_approve_parents);
          if (s.notify_host_on_checkin !== undefined)
            setNotifyHostOnCheckin(s.notify_host_on_checkin);
        }
      })
      .catch((err) => {
        console.warn('Failed to load visitor settings:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const handleSaveSettings = async () => {
    try {
      setSaving(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      await visitorService.updateSettings({
        allowed_early_entry_minutes: parseInt(earlyMinutes, 10) || 15,
        allowed_late_entry_minutes: parseInt(lateMinutes, 10) || 30,
        default_visit_duration_minutes: parseInt(durationMinutes, 10) || 60,
        overstay_grace_period_minutes: parseInt(graceMinutes, 10) || 15,
        max_active_visitors_allowed: parseInt(maxActiveVisitors, 10) || 150,
        require_host_approval: requireHostApproval,
        allow_walkin_registration: allowWalkins,
        require_visitor_photo: requirePhoto,
        auto_approve_parents: autoApproveParents,
        notify_host_on_checkin: notifyHostOnCheckin,
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Settings Saved', 'Visitor management policies have been updated successfully.');
    } catch (err: any) {
      Alert.alert('Save Error', err?.message || 'Could not update visitor settings.');
    } finally {
      setSaving(false);
    }
  };

  const bgColor = isDark ? D.surfaces.bgDark : D.surfaces.bgLight;
  const cardBg = isDark ? D.surfaces.cardDark : D.surfaces.cardLight;
  const textColor = isDark ? D.text.primaryDark : D.text.primaryLight;
  const subColor = isDark ? D.text.secondaryDark : D.text.secondaryLight;
  const borderColor = isDark ? D.surfaces.borderDark : D.surfaces.borderLight;

  if (loading) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: bgColor }]}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={D.brand.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: bgColor }]}>
      {/* Header */}
      <TourTarget id="screen.admin-visitors-settings.overview" native><View style={[styles.header, { borderBottomColor: borderColor }]}>
        <SettingsAction accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={textColor} />
        </SettingsAction>
        <View style={styles.titleCol}>
          <Text style={[styles.title, { color: textColor }]}>Visitor Policies & Rules</Text>
          <Text style={[styles.subTitle, { color: subColor }]}>Perimeter Timing, Buffers & Workflows</Text>
        </View>
      </View></TourTarget>

      <TourTarget id="screen.admin-visitors-settings.workspace" native><TourScrollView contentContainerStyle={[presentation.scroll, styles.scrollContent]} showsVerticalScrollIndicator={false}>
        {/* Timing Buffers Card */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.cardTitle, { color: textColor }]}>Time Buffers & Tolerances</Text>

          <View style={styles.inputGridRow}>
            <View style={styles.inputCol}>
              <Text style={[styles.label, { color: subColor }]}>EARLY ENTRY (MINS)</Text>
              <TextInput
                style={[presentation.field, styles.numInput, { color: textColor, borderColor }]}
                keyboardType="numeric"
                accessibilityLabel="Early entry (minutes)"
                value={earlyMinutes}
                onChangeText={setEarlyMinutes}
              />
            </View>
            <View style={styles.inputCol}>
              <Text style={[styles.label, { color: subColor }]}>LATE ENTRY (MINS)</Text>
              <TextInput
                style={[presentation.field, styles.numInput, { color: textColor, borderColor }]}
                keyboardType="numeric"
                accessibilityLabel="Late entry (minutes)"
                value={lateMinutes}
                onChangeText={setLateMinutes}
              />
            </View>
          </View>

          <View style={styles.inputGridRow}>
            <View style={styles.inputCol}>
              <Text style={[styles.label, { color: subColor }]}>DEFAULT DURATION (MINS)</Text>
              <TextInput
                style={[presentation.field, styles.numInput, { color: textColor, borderColor }]}
                keyboardType="numeric"
                accessibilityLabel="Default duration (minutes)"
                value={durationMinutes}
                onChangeText={setDurationMinutes}
              />
            </View>
            <View style={styles.inputCol}>
              <Text style={[styles.label, { color: subColor }]}>OVERSTAY GRACE (MINS)</Text>
              <TextInput
                style={[presentation.field, styles.numInput, { color: textColor, borderColor }]}
                keyboardType="numeric"
                accessibilityLabel="Overstay grace period (minutes)"
                value={graceMinutes}
                onChangeText={setGraceMinutes}
              />
            </View>
          </View>

          <View style={{ marginTop: 10 }}>
            <Text style={[styles.label, { color: subColor }]}>MAX ACTIVE VISITORS ON SITE</Text>
            <TextInput
              style={[presentation.field, styles.numInput, { color: textColor, borderColor }]}
              keyboardType="numeric"
              accessibilityLabel="Maximum active visitors"
                value={maxActiveVisitors}
              onChangeText={setMaxActiveVisitors}
            />
          </View>
        </View>

        {/* Security & Verification Toggles */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.cardTitle, { color: textColor }]}>Verification & Workflow Toggles</Text>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={[styles.switchTitle, { color: textColor }]}>Host Approval Required</Text>
              <Text style={[styles.switchSub, { color: subColor }]}>
                Pre-visits must be signed off by teacher/host
              </Text>
            </View>
            <SettingsToggle
              accessibilityLabel="Host Approval Required"
              value={requireHostApproval}
              onValueChange={setRequireHostApproval}
              trackColor={{ false: borderColor, true: D.brand.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={[styles.switchTitle, { color: textColor }]}>Allow Walk-in Registration</Text>
              <Text style={[styles.switchSub, { color: subColor }]}>
                Gatekeepers can admit unscheduled spot visitors
              </Text>
            </View>
            <SettingsToggle
              accessibilityLabel="Allow Walk-in Registration"
              value={allowWalkins}
              onValueChange={setAllowWalkins}
              trackColor={{ false: borderColor, true: D.brand.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={[styles.switchTitle, { color: textColor }]}>Require Visitor Photo Capture</Text>
              <Text style={[styles.switchSub, { color: subColor }]}>
                Camera snapshot mandatory before entry clearance
              </Text>
            </View>
            <SettingsToggle
              accessibilityLabel="Require Visitor Photo Capture"
              value={requirePhoto}
              onValueChange={setRequirePhoto}
              trackColor={{ false: borderColor, true: D.brand.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={[styles.switchTitle, { color: textColor }]}>Auto-Approve Enrolled Parents</Text>
              <Text style={[styles.switchSub, { color: subColor }]}>
                Instantly issue QR pass during standard visiting hours
              </Text>
            </View>
            <SettingsToggle
              accessibilityLabel="Auto-Approve Enrolled Parents"
              value={autoApproveParents}
              onValueChange={setAutoApproveParents}
              trackColor={{ false: borderColor, true: D.brand.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={[styles.switchTitle, { color: textColor }]}>Auto-Notify Host upon Check-In</Text>
              <Text style={[styles.switchSub, { color: subColor }]}>
                Send instant notification to host when visitor crosses gate
              </Text>
            </View>
            <SettingsToggle
              accessibilityLabel="Auto-Notify Host upon Check-In"
              value={notifyHostOnCheckin}
              onValueChange={setNotifyHostOnCheckin}
              trackColor={{ false: borderColor, true: D.brand.primary }}
            />
          </View>
        </View>

        {/* Save Button */}
        <SettingsAction
          style={styles.saveBtn}
          onPress={handleSaveSettings}
          disabled={saving}
        >
          <LinearGradient
            colors={[D.brand.primary, D.brand.primary]}
            style={styles.saveGradient}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="save-outline" size={20} color="#FFFFFF" />
                <Text style={styles.saveBtnText}>Save Policy Settings</Text>
              </>
            )}
          </LinearGradient>
        </SettingsAction>
      </TourScrollView></TourTarget>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', borderRadius: D.radii.sm },
  titleCol: { flex: 1, marginLeft: 10 },
  title: { ...D.typography.subheading, fontSize: 20 },
  subTitle: { ...D.typography.caption },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { maxWidth: 960, paddingBottom: 64 },
  card: {
    borderRadius: D.radii.md,
    padding: D.spacing.md,
    borderWidth: 1,
    ...D.shadow,
    marginBottom: 16,
  },
  cardTitle: { ...D.typography.title, marginBottom: D.spacing.md },
  inputGridRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  inputCol: { flex: 1, minWidth: 0 },
  label: { fontSize: 11, fontWeight: '600', lineHeight: 16, marginBottom: 6 },
  numInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150,150,150,0.15)',
  },
  switchTextCol: { flex: 1, paddingRight: 12 },
  switchTitle: { fontSize: 14, fontWeight: '600' },
  switchSub: { ...D.typography.caption, fontSize: 12, marginTop: D.spacing.xxs },
  saveBtn: { marginTop: 10, borderRadius: 14, overflow: 'hidden' },
  saveGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    gap: 8,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', letterSpacing: 0.5 },
});
