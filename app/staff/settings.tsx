import { localLanguage, localEnglishName } from '../../src/config/language';
import { useSettingsPageStyles, SettingsGrid, SettingsPageHeading, SettingsMotionPreferences } from '../../src/components/SettingsPage';
import { TourTarget, TourScrollView } from '@/src/features/app-tour';
import React, { useRef, useState } from 'react';
import { View, Text, StatusBar, Platform, Linking } from 'react-native';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { Ionicons, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import StaffHeader from '../../src/components/StaffHeader';
import ViewAsBanner from '../../src/components/ViewAsBanner';
import AccountSwitcherSheet from '../../src/components/AccountSwitcherSheet';
import PortalSwitcherSheet from '../../src/components/PortalSwitcherSheet';
import { AvatarUploader, type AvatarUploaderHandle } from '../../src/components/AvatarUploader';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth } from '../../src/hooks/useAuth';
import { useEffectiveStaffId } from '../../src/hooks/useEffectiveStaffId';
import { useFingerprintAuth } from '../../src/hooks/useFingerprintAuth';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../src/hooks/useTheme';
import { SettingsDesign as D } from '../../src/theme/themes';
import { Staff, StaffService } from '../../src/services/staffService';
import { describeFingerprintFailure } from '../../src/services/fingerprintGate';
import {
    SettingRow, SettingsAction, SettingsToggle,
    SettingsGroup as Group,
} from '../../src/components/SettingsSection';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Returns the first human-readable ID (not a UUID) from the user object */
function getHumanId(user: any): string {
  const candidates = [user?.staff_code, user?.admission_no];
  for (const c of candidates) {
    if (c && typeof c === 'string' && c.trim().length > 0) return c;
  }
  return 'N/A';
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function StaffSettings({ portal = 'staff' }: { portal?: 'staff' | 'library' }) {
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const { user, signOut } = useAuth();
    const fingerprint = useFingerprintAuth();
    const { theme, isDark, toggleTheme } = useTheme();
    const styles = useSettingsPageStyles();
    const [switcherOpen, setSwitcherOpen] = useState(false);
    const [portalSwitcherOpen, setPortalSwitcherOpen] = useState(false);
    const [birthdaySoundEnabled, setBirthdaySoundEnabled] = useState(true);
    const { staffId, isViewingAsAdmin: staffViewAs, viewAsName } = useEffectiveStaffId();
    const isViewingAsAdmin = portal === 'staff' && staffViewAs;
    const avatarUploaderRef = useRef<AvatarUploaderHandle>(null);
    const [viewedStaff, setViewedStaff] = useState<Staff | null>(null);

    React.useEffect(() => {
        AsyncStorage.getItem('birthday_celebration_sound_enabled').then((val) => {
            if (val === 'false') setBirthdaySoundEnabled(false);
        }).catch(() => {});
    }, []);

    const handleToggleBirthdaySound = async (val: boolean) => {
        setBirthdaySoundEnabled(val);
        await AsyncStorage.setItem('birthday_celebration_sound_enabled', val ? 'true' : 'false');
    };

    React.useEffect(() => {
        if (!isViewingAsAdmin || !staffId) { setViewedStaff(null); return; }
        StaffService.getById(staffId).then(setViewedStaff).catch(() => setViewedStaff(null));
    }, [isViewingAsAdmin, staffId]);

    const displayName = (isViewingAsAdmin ? (viewedStaff?.display_name || viewAsName) : user?.displayName) || 'Staff Member';
    const photoUrl = isViewingAsAdmin ? viewedStaff?.photo_url : user?.photoUrl;

    const handleLogout = () => {
        if (isViewingAsAdmin) {
            // Signing out here would log the ADMIN out of their own session, not
            // the viewed staff member — never allow it while viewing another
            // staff member's portal.
            alertCompat('Not available', 'You can\'t log out from another staff member\'s portal.');
            return;
        }
        alertCompat('Log Out', 'Are you sure you want to log out?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Log Out', style: 'destructive', onPress: async () => {
                const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
                await AsyncStorage.removeItem('staff_auto_login');
                await signOut();
                router.replace('/welcome');
            } },
        ]);
    };

    const showFingerprintRow = fingerprint.showRow && !isViewingAsAdmin;

    const handleFingerprintToggle = async (next: boolean) => {
        const result = await fingerprint.setEnabled(next);
        if (!result.ok && next) {
            alertCompat(t('fingerprint.login'), result.error || t('fingerprint.failed'));
        }
    };

    const chevron = <MaterialIcons name="chevron-right" size={18} color={D.text.tertiaryLight} />;
    const redChevron = <MaterialIcons name="chevron-right" size={18} color={D.semantic.danger} />;

    return (
        <View style={styles.container} {...(Platform.OS === 'web' ? { dataSet: { settingsPage: 'true' } } : {})}>
            <SettingsMotionPreferences />
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
            <TourTarget id="screen.staff-settings.overview"><StaffHeader portal={portal} title="Settings" showBackButton /></TourTarget>
            {isViewingAsAdmin && <ViewAsBanner name={viewAsName} />}

            <TourTarget id="screen.staff-settings.workspace" native><TourScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

                <SettingsPageHeading title="Settings" />

                {/* ── Profile ── */}
                <Animated.View entering={FadeInDown.duration(D.motion.entrance).reduceMotion(ReduceMotion.System)} style={styles.profileCard}>

                    {/* Top row */}
                    <View style={styles.profileTop}>
                        <View style={styles.avatarWrap}>
                            <AvatarUploader
                                ref={avatarUploaderRef}
                                photoUrl={photoUrl}
                                name={displayName}
                                size={56}
                                borderRadius={D.radii.md}
                                ringColor={theme.colors.border}
                                ringWidth={2}
                                accentColor={D.brand.secondary}
                                syncAuthContext={!isViewingAsAdmin}
                                onUploaded={(nextPhoto) => setViewedStaff((current) => current ? { ...current, photo_url: nextPhoto } : current)}
                                onRemoved={() => setViewedStaff((current) => current ? { ...current, photo_url: undefined } : current)}
                            />
                            <View style={styles.onlineDot} />
                        </View>

                        <View style={styles.profileMeta}>
                            <Text style={styles.profileName}>{displayName}</Text>
                            <View style={styles.roleRow}>
                                <FontAwesome5 name="id-badge" size={10} color={D.brand.secondary} />
                                <Text style={styles.roleText}>
                                    {isViewingAsAdmin ? (viewedStaff?.staff_code || 'N/A') : getHumanId(user)}
                                </Text>
                            </View>
                        </View>

                        <SettingsAction
                            style={styles.editChip}
                            onPress={() => avatarUploaderRef.current?.open()}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="camera" size={11} color={D.brand.secondary} />
                            <Text style={styles.editChipText}>Change Photo</Text>
                        </SettingsAction>
                    </View>



                </Animated.View>

                {/* ── Accounts ── */}
                <SettingsGrid>
                    <Group appearance="polished" title="Accounts" delay={130} colors={theme.colors}>
                        <SettingRow
                            icon="people-circle" iconColor={D.semantic.info} iconBg={D.semantic.infoLight}
                            label="Switch account"
                            sublabel="Parent login, staff login, or another child"
                            isLast={portal !== 'library'}
                            onPress={() => setSwitcherOpen(true)}
                            rightElement={chevron}
                        />
                        {portal === 'library' && <SettingRow
                            icon="grid-outline" iconColor={D.brand.secondary} iconBg={D.brand.secondaryLight}
                            label="Switch portal" sublabel="Open another profile linked to this login"
                            isLast onPress={() => setPortalSwitcherOpen(true)} rightElement={chevron}
                        />}
                    </Group>

                    {/* ── General ── */}
                    <Group appearance="polished" title="General" delay={170} colors={theme.colors}>
                        <SettingRow
                            icon="moon" iconColor={D.brand.secondary} iconBg={D.brand.secondaryLight}
                            label="Dark Mode" sublabel={isDark ? 'Currently on' : 'Currently off'}
                            rightElement={
                                <SettingsToggle trackColor={{ false: theme.colors.border, true: D.brand.primary }}
                                    thumbColor={D.inverse} onValueChange={toggleTheme} value={isDark} />
                            }
                        />
                        <SettingRow
                            icon="language" iconColor={D.semantic.info} iconBg={D.semantic.infoLight}
                            label={t('settings.language_telugu', `Language (${localEnglishName})`)}
                            sublabel={t('settings.language_hint', `Switch the app between English and ${localEnglishName}`)}
                            rightElement={
                                <SettingsToggle
                                    trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
                                    thumbColor={D.inverse}
                                    onValueChange={(next) => {
                                        i18n.changeLanguage(next ? localLanguage : 'en').catch(console.error);
                                    }}
                                    value={i18n.language === localLanguage}
                                />
                            }
                        />
                        <SettingRow
                            icon="musical-notes" iconColor={D.brand.secondary} iconBg={D.brand.secondaryLight}
                            label="Birthday celebration sounds"
                            sublabel="Play a cheerful greeting sound on birthdays"
                            isLast
                            rightElement={
                                <SettingsToggle
                                    trackColor={{ false: theme.colors.border, true: D.brand.primary }}
                                    thumbColor={D.inverse}
                                    onValueChange={handleToggleBirthdaySound}
                                    value={birthdaySoundEnabled}
                                />
                            }
                        />
                    </Group>

                    {/* ── Security ── */}
                    <Group appearance="polished" title="Security" delay={250} colors={theme.colors}>
                        {/* Fingerprint Login is staff/teacher (and other eligible) roles
                            only. Hidden on web/Tauri and while viewing another staff
                            member; capability errors surface on enable. */}
                        {showFingerprintRow && (
                            <SettingRow
                                icon="finger-print" iconColor={D.semantic.info} iconBg={D.semantic.infoLight}
                                label={t('fingerprint.login')}
                                sublabel={
                                    fingerprint.enabled
                                        ? t('fingerprint.enabledSublabel')
                                        : fingerprint.deviceReady
                                          ? t('fingerprint.disabledSublabel')
                                          : (fingerprint.unavailableReason
                                              ? describeFingerprintFailure(fingerprint.unavailableReason)
                                              : t('fingerprint.unavailable'))
                                }
                                rightElement={
                                    <SettingsToggle
                                        trackColor={{ false: theme.colors.border, true: D.semantic.info }}
                                        thumbColor={D.inverse}
                                        disabled={fingerprint.busy}
                                        onValueChange={handleFingerprintToggle}
                                        value={fingerprint.enabled}
                                    />
                                }
                            />
                        )}
                        <SettingRow
                            icon="lock-closed" iconColor={D.semantic.info} iconBg={D.semantic.infoLight}
                            label="Change Password" sublabel="Update your login credentials"
                            isLast onPress={() => router.push('/change-password')}
                            rightElement={chevron}
                        />
                    </Group>

                    {/* ── Support ── */}
                    <Group appearance="polished" title="Support & Info" delay={330} colors={theme.colors}>
                        <SettingRow
                            icon="help-buoy" iconColor={D.brand.primary} iconBg={D.brand.primaryLight}
                            label="Help Center" sublabel="Chat with support on WhatsApp"
                            onPress={() => Linking.openURL('https://api.whatsapp.com/send?phone=917892654731&text=Hey%2C%20I%20have%20a%20problem%20in%20the%20app')}
                            rightElement={chevron}
                        />
                        <SettingRow
                            icon="shield-checkmark" iconColor={D.semantic.info} iconBg={D.semantic.infoLight}
                            label="Privacy Policy" sublabel="How we handle your data"
                            onPress={() => Linking.openURL('https://schoolims.nexsyrus.com/privacy')}
                            rightElement={chevron}
                        />
                        <SettingRow
                            icon="megaphone-outline" iconColor={D.semantic.warning} iconBg={D.semantic.warningLight}
                            label="Why do we show Ads" sublabel="Transparency about our ad model"
                            onPress={() => (router as any).push('/why-ads')}
                            rightElement={chevron}
                        />
                        <SettingRow
                            icon="logo-whatsapp" iconColor={D.semantic.success} iconBg={D.semantic.successLight}
                            label="Contact Us" sublabel="Reach us on WhatsApp"
                            onPress={() => Linking.openURL('https://api.whatsapp.com/send?phone=917892654731')}
                            rightElement={chevron}
                        />
                        <SettingRow
                            icon="code-slash" iconColor={D.brand.primary} iconBg={D.brand.primaryLight}
                            label="Dev Contact" sublabel="bhanureddy.nexsyrus.com"
                            isLast onPress={() => Linking.openURL('https://bhanureddy.nexsyrus.com')}
                            rightElement={chevron}
                        />
                    </Group>

                    {/* ── Danger Zone ── */}
                    <Group appearance="polished" title="Danger Zone" delay={410} borderColor={D.semantic.dangerBorder} colors={theme.colors}>
                        <SettingRow
                            icon="trash-outline" iconColor={D.semantic.danger} iconBg={D.semantic.dangerLight}
                            label="Delete Account" sublabel="Permanently remove your account"
                            labelColor={D.semantic.danger} isLast
                            onPress={() =>
                                alertCompat('Delete Account', 'This is permanent and cannot be undone. Continue?', [
                                    { text: 'Cancel', style: 'cancel' },
                                    { text: 'Delete', style: 'destructive', onPress: () => Linking.openURL('https://example.com/delete-account') },
                                ])
                            }
                            rightElement={redChevron}
                        />
                    </Group>

                </SettingsGrid>

                {/* ── Logout ── */}
                <View>
                    <SettingsAction style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
                        <View style={styles.logoutIconWrap}>
                            <Ionicons name="log-out-outline" size={18} color={D.semantic.danger} />
                        </View>
                        <Text style={styles.logoutText}>Log Out</Text>
                    </SettingsAction>
                </View>

                {/* ── Version footer ── */}
                <View style={styles.footer}>
                    <View style={styles.footerDot} />
                    <Text style={styles.footerText}>Nexsyrus SchoolIMS · v{Constants.expoConfig?.version || '1.0.0'}</Text>
                    <View style={styles.footerDot} />
                </View>

            </TourScrollView></TourTarget>
            <AccountSwitcherSheet visible={switcherOpen} onClose={() => setSwitcherOpen(false)} />
            {portal === 'library' && <PortalSwitcherSheet visible={portalSwitcherOpen} onClose={() => setPortalSwitcherOpen(false)} />}
        </View>
    );
}
