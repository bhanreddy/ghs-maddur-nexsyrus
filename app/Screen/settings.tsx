import { localLanguage, localEnglishName } from '../../src/config/language';
import { useSettingsPageStyles, SettingsGrid, SettingsPageHeading, SettingsMotionPreferences } from '../../src/components/SettingsPage';
import { TourTarget, TourScrollView } from '@/src/features/app-tour';
import React, { useRef, useState } from 'react';
import { View, Text, StatusBar, Platform, Linking } from 'react-native';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { Ionicons, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import StudentHeader from '../../src/components/StudentHeader';
import AccountSwitcherSheet from '../../src/components/AccountSwitcherSheet';
import { AvatarUploader, type AvatarUploaderHandle } from '../../src/components/AvatarUploader';
import { useAuth } from '../../src/hooks/useAuth';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useTheme } from '../../src/hooks/useTheme';
import { SettingsDesign as D } from '../../src/theme/themes';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    SettingRow, SettingsAction, SettingsToggle,
    SettingsGroup as Group,
} from '../../src/components/SettingsSection';

/** Returns the first human-readable ID (not a UUID) from the user object */
function getHumanId(user: any): string {
  const candidates = [
    user?.admission_no,
    user?.staff_code,
  ];
  for (const c of candidates) {
    if (c && typeof c === 'string' && c.trim().length > 0) return c;
  }
  return 'N/A';
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function Settings() {
    const { user, signOut } = useAuth();
    const router = useRouter();
    const { theme, isDark, toggleTheme } = useTheme();
    const { t, i18n } = useTranslation();
    const styles = useSettingsPageStyles();
    const [switcherOpen, setSwitcherOpen] = useState(false);
    const [birthdaySoundEnabled, setBirthdaySoundEnabled] = useState(true);
    const avatarUploaderRef = useRef<AvatarUploaderHandle>(null);

    React.useEffect(() => {
        AsyncStorage.getItem('birthday_celebration_sound_enabled').then((val) => {
            if (val === 'false') setBirthdaySoundEnabled(false);
        }).catch(() => {});
    }, []);

    const handleToggleBirthdaySound = async (val: boolean) => {
        setBirthdaySoundEnabled(val);
        await AsyncStorage.setItem('birthday_celebration_sound_enabled', val ? 'true' : 'false');
    };

    const handleLogout = async () => {
        await AsyncStorage.removeItem('student_auto_login');
        await signOut();
        router.replace('/welcome');
    };

    const chevron = <MaterialIcons name="chevron-right" size={18} color={D.text.tertiaryLight} />;

    return (
        <View style={styles.container} {...(Platform.OS === 'web' ? { dataSet: { settingsPage: 'true' } } : {})}>
            <SettingsMotionPreferences />
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

            <TourTarget id="screen.screen-settings.overview"><StudentHeader
                title={t('settings.title', 'Settings')}
                showBackButton={true}
                showSettingsButton={false}
            /></TourTarget>

            <TourTarget id="screen.screen-settings.workspace" native><TourScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

                <SettingsPageHeading title={t('settings.title', 'Settings')} />

                {/* ── Profile card ── */}
                <Animated.View entering={FadeInDown.duration(D.motion.entrance).reduceMotion(ReduceMotion.System)} style={styles.profileCard}>

                    <View style={styles.profileTop}>
                        <View style={styles.avatarWrap}>
                            <AvatarUploader
                                ref={avatarUploaderRef}
                                photoUrl={user?.photoUrl}
                                name={user?.displayName || 'Student Name'}
                                size={56}
                                borderRadius={D.radii.md}
                                ringColor={theme.colors.border}
                                ringWidth={2}
                                accentColor={D.semantic.success}
                            />
                            <View style={styles.onlineDot} />
                        </View>

                        <View style={styles.profileMeta}>
                            <Text style={styles.profileName}>
                                {user?.displayName || 'Student Name'}
                            </Text>
                            <View style={styles.idBadge}>
                                <FontAwesome5 name="id-card" size={9} color={D.semantic.success} />
                                <Text style={styles.idText}>
                                    {getHumanId(user)}
                                </Text>
                            </View>
                        </View>

                        <SettingsAction
                            style={styles.editChip}
                            onPress={() => avatarUploaderRef.current?.open()}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="camera" size={11} color={D.semantic.success} />
                            <Text style={styles.editChipText}>{t('settings.edit_profile', 'Change Photo')}</Text>
                        </SettingsAction>
                    </View>
                </Animated.View>

                {/* ── Accounts ── */}
                <SettingsGrid>
                    <Group appearance="polished" title={t('settings.accounts', 'Accounts')} delay={130} colors={theme.colors}>
                        <SettingRow
                            icon="people-circle"
                            iconColor={D.semantic.info} iconBg={D.semantic.infoLight}
                            label={t('settings.switch_account', 'Switch account')}
                            sublabel={t('settings.switch_account_hint', 'Move between your linked school profiles')}
                            isLast
                            onPress={() => setSwitcherOpen(true)}
                            rightElement={chevron}
                        />
                    </Group>

                    {/* ── General ── */}
                    <Group appearance="polished" title={t('settings.general', 'General')} delay={170} colors={theme.colors}>
                        <SettingRow
                            icon="moon"
                            iconColor={D.brand.secondary} iconBg={D.brand.secondaryLight}
                            label={t('settings.dark_mode', 'Dark Mode')}
                            sublabel={
                                isDark
                                    ? t('settings.dark_mode_on_hint', 'A softer low-light appearance is on')
                                    : t('settings.dark_mode_hint', 'Use a softer appearance in low light')
                            }
                            rightElement={
                                <SettingsToggle
                                    trackColor={{ false: theme.colors.border, true: D.brand.primary }}
                                    thumbColor={D.inverse}
                                    onValueChange={toggleTheme}
                                    value={isDark}
                                />
                            }
                        />

                        <SettingRow
                            icon="language"
                            iconColor={D.semantic.info} iconBg={D.semantic.infoLight}
                            label={t('settings.language_telugu', `Language (${localEnglishName})`)}
                            sublabel={t('settings.language_hint', `Switch the app between English and ${localEnglishName}`)}
                            rightElement={
                                <SettingsToggle
                                    trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
                                    thumbColor={D.inverse}
                                    onValueChange={(val) => { i18n.changeLanguage(val ? localLanguage : 'en').catch(console.error); }}
                                    value={i18n.language === localLanguage}
                                />
                            }
                        />

                        <SettingRow
                            icon="musical-notes"
                            iconColor={D.brand.secondary} iconBg={D.brand.secondaryLight}
                            label={t('settings.birthday_sound', 'Birthday celebration sounds')}
                            sublabel={t('settings.birthday_sound_hint', 'Play a cheerful greeting sound on birthdays')}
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
                    <Group appearance="polished" title={t('settings.security', 'Security')} delay={250} colors={theme.colors}>
                        <SettingRow
                            icon="lock-closed"
                            iconColor={D.semantic.info} iconBg={D.semantic.infoLight}
                            label={t('settings.change_password', 'Change Password')}
                            sublabel={t('settings.change_password_hint', 'Update your login credentials securely')}
                            isLast
                            onPress={() => router.push('/change-password')}
                            rightElement={chevron}
                        />
                    </Group>

                    {/* ── Support ── */}
                    <Group appearance="polished" title={t('settings.support', 'Support')} delay={330} colors={theme.colors}>
                        <SettingRow
                            icon="help-buoy"
                            iconColor={D.brand.primary} iconBg={D.brand.primaryLight}
                            label={t('settings.help_center', 'Help Center')}
                            sublabel={t('settings.help_center_hint', 'Get help from our support team')}
                            onPress={() => Linking.openURL('https://api.whatsapp.com/send?phone=917892654731&text=Hey%2C%20I%20have%20a%20problem%20in%20the%20app')}
                            rightElement={chevron}
                        />
                        <SettingRow
                            icon="shield-checkmark"
                            iconColor={D.semantic.info} iconBg={D.semantic.infoLight}
                            label={t('settings.privacy_policy', 'Privacy Policy')}
                            sublabel={t('settings.privacy_policy_hint', 'Learn how your information is protected')}
                            onPress={() => Linking.openURL('https://schoolims.nexsyrus.com/privacy')}
                            rightElement={chevron}
                        />
                        <SettingRow
                            icon="megaphone-outline"
                            iconColor={D.semantic.warning} iconBg={D.semantic.warningLight}
                            label={t('settings.why_ads', 'Why do we show ads')}
                            sublabel={t('settings.why_ads_hint', 'Understand our transparent advertising model')}
                            onPress={() => (router as any).push('/why-ads')}
                            rightElement={chevron}
                        />
                        <SettingRow
                            icon="logo-whatsapp"
                            iconColor={D.semantic.success} iconBg={D.semantic.successLight}
                            label={t('settings.contact_us', 'Contact Us')}
                            sublabel={t('settings.contact_us_hint', 'Start a conversation on WhatsApp')}
                            onPress={() => Linking.openURL('https://api.whatsapp.com/send?phone=917892654731&text=Hi%20there...')}
                            rightElement={chevron}
                        />
                        <SettingRow
                            icon="code-slash"
                            iconColor={D.brand.primary} iconBg={D.brand.primaryLight}
                            label={t('settings.dev_contact', 'Dev Contact')}
                            sublabel={t('settings.dev_contact_hint', 'Product and technical information')}
                            isLast
                            onPress={() => Linking.openURL('https://bhanureddy.nexsyrus.com')}
                            rightElement={chevron}
                        />
                    </Group>

                </SettingsGrid>

                {/* ── Logout ── */}
                <View>
                    <SettingsAction
                        style={styles.logoutBtn}
                        activeOpacity={0.8}
                        onPress={() =>
                            alertCompat(
                                'Logout',
                                'Are you sure you want to logout?',
                                [
                                    { text: 'Cancel', style: 'cancel' },
                                    { text: 'Logout', style: 'destructive', onPress: handleLogout },
                                ]
                            )
                        }
                    >
                        <View style={styles.logoutIconWrap}>
                            <Ionicons name="log-out-outline" size={18} color={D.semantic.danger} />
                        </View>
                        <Text style={styles.logoutText}>{t('settings.log_out', 'Log Out')}</Text>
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
        </View>
    );
}
