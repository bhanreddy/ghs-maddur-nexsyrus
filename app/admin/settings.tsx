import { localLanguage, localName, localEnglishName, isLocal, regionalText } from '../../src/config/language';
import { TourTarget, TourScrollView } from '@/src/features/app-tour';
import React, { useState, useMemo, useEffect } from 'react';
import {
    View, Text, StyleSheet,
    StatusBar, Linking, ActivityIndicator,
    TextInput, useWindowDimensions, Platform, ScrollView
} from 'react-native';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { Ionicons, MaterialIcons, FontAwesome5, Feather } from '@expo/vector-icons';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import AdminHeader from '../../src/components/AdminHeader';
import { AvatarUploader } from '../../src/components/AvatarUploader';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth } from '../../src/hooks/useAuth';
import { useFingerprintAuth } from '../../src/hooks/useFingerprintAuth';
import { useTheme } from '../../src/hooks/useTheme';
import { SettingsDesign as SETTINGS_TOKENS } from '../../src/theme/themes';
import { useTranslation } from 'react-i18next';
import {
    SWITCH_ACCOUNT_SETTINGS,
    SettingsAccountSwitcherSheet,
    useSettingsAccountSwitcher,
} from '../../src/components/SettingsAccountSwitcher';
import {
    SettingRow, SettingsAction, SettingsToggle,
    SettingsGroup as Group,
} from '../../src/components/SettingsSection';
import { SchoolSettingsService } from '../../src/services/schoolSettingsService';
import type { ResultRankingMethod } from '../../src/utils/assessmentGrading';
import { usePermissions } from '../../src/hooks/usePermissions';
import CampusPicker from '../../src/components/admin-dashboard/campus/CampusPicker';
import { useCampus } from '../../src/components/admin-dashboard/campus/useCampus';
import { sharedApp } from '../../src/config/schoolScope';
import { SCHOOL_CONFIG } from '../../src/constants/schoolConfig';

const RANKING_OPTIONS: {
    value: ResultRankingMethod;
    title: string;
    description: string;
    example: string;
    tag: string;
    icon: keyof typeof Ionicons.glyphMap;
}[] = [
    {
        value: 'competition',
        title: 'Standard competition',
        description: 'Equal scores share a rank; occupied positions are skipped. Standard CBSE & Olympic style.',
        example: '1, 1, 1, 4',
        tag: 'CBSE Standard',
        icon: 'podium-outline',
    },
    {
        value: 'attendance_tiebreak',
        title: 'Attendance tie-break',
        description: 'Equal scores are ordered by attendance percentage; exact ties still share a rank.',
        example: 'Marks → Attendance',
        tag: 'Merit Weighted',
        icon: 'calendar-outline',
    },
    {
        value: 'dense',
        title: 'Consecutive ranks',
        description: 'Equal scores share a rank and the next distinct score gets the immediate next rank.',
        example: '1, 1, 1, 2',
        tag: 'Continuous',
        icon: 'list-outline',
    },
];

type CategoryFilter = 'all' | 'preferences' | 'academic' | 'portal' | 'security' | 'support';

// ─── Main Admin Settings Component ────────────────────────────────────────────

export default function AdminSettings() {
    const { theme, isDark, toggleTheme } = useTheme();
    const { width: windowWidth } = useWindowDimensions();
    const isWide = windowWidth >= 1100;
    const isDesktop = windowWidth >= 1200;
    const isMobileSmall = windowWidth < 420;
    const styles = useMemo(() => getStyles(isDark, isWide, isDesktop, isMobileSmall), [isDark, isWide, isDesktop, isMobileSmall]);

    const { t, i18n } = useTranslation();
    const router = useRouter();
    const campus = useCampus();
    const {hasPermission} = usePermissions();
    const { user, signOut } = useAuth();
    const fingerprint = useFingerprintAuth();
    const { switcherOpen, openSwitcher, closeSwitcher } = useSettingsAccountSwitcher();

    const [rankingMethod, setRankingMethod] = useState<ResultRankingMethod>('competition');
    const [rankingLoading, setRankingLoading] = useState(true);
    const [rankingSaving, setRankingSaving] = useState<ResultRankingMethod | null>(null);
    const [parentPhotoUploadEnabled, setParentPhotoUploadEnabled] = useState(false);
    const [parentPhotoLoading, setParentPhotoLoading] = useState(true);
    const [parentPhotoSaving, setParentPhotoSaving] = useState(false);

    // Search and filter state
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
    const [searchFocused, setSearchFocused] = useState(false);

    useEffect(() => {
        if (!campus.policies && !campus.offline) return;
        const saved = campus.policies?.ranking;
        setRankingMethod(saved === 'attendance_tiebreak' || saved === 'dense' ? saved : 'competition');
        setParentPhotoUploadEnabled(campus.policies?.allowPhoto ?? false);
        setRankingLoading(false);
        setParentPhotoLoading(false);
    }, [campus.policies, campus.offline]);

    const handleParentPhotoUploadChange = async (next: boolean) => {
        if (parentPhotoSaving || parentPhotoLoading) return;
        const previous = parentPhotoUploadEnabled;
        setParentPhotoUploadEnabled(next);
        setParentPhotoSaving(true);
        try {
            await SchoolSettingsService.updateSettings({
                allow_parent_profile_photo_upload: next ? 'true' : 'false',
            });
        } catch {
            setParentPhotoUploadEnabled(previous);
            alertCompat(
                'Could not save parent photo permission',
                'Only an authorised administrator can change whether parents may upload profile pictures.',
            );
        } finally {
            setParentPhotoSaving(false);
        }
    };

    const handleRankingMethodChange = async (next: ResultRankingMethod) => {
        if (rankingSaving || next === rankingMethod) return;
        const previous = rankingMethod;
        setRankingMethod(next);
        setRankingSaving(next);
        try {
            await SchoolSettingsService.updateSettings({ result_ranking_method: next });
        } catch {
            setRankingMethod(previous);
            alertCompat('Could not save ranking policy', 'Only an authorised administrator can change result ranking.');
        } finally {
            setRankingSaving(null);
        }
    };

    const handlePress = (item: string) =>
        alertCompat(item, 'This profile configuration is managed by the institutional administrator.');

    const handleFingerprintToggle = async (next: boolean) => {
        const result = await fingerprint.setEnabled(next);
        if (!result.ok && next) {
            alertCompat(t('fingerprint.login'), result.error || t('fingerprint.failed'));
        }
    };

    const chevron = <MaterialIcons name="chevron-right" size={19} color={isDark ? SETTINGS_TOKENS.text.secondaryDark : SETTINGS_TOKENS.text.secondaryDark} />;
    const redChevron = <MaterialIcons name="chevron-right" size={19} color={SETTINGS_TOKENS.semantic.danger} />;

    // Category matching logic
    const matchesCategory = (cat: CategoryFilter) => activeCategory === 'all' || activeCategory === cat;

    // Search query matching helper
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch = (textList: (string | undefined)[]) => {
        if (!query) return true;
        return textList.some(item => item && item.toLowerCase().includes(query));
    };

    const showAccounts = matchesCategory('preferences') && matchesSearch(['accounts', 'switch account', 'linked school profiles', 'campus', 'design', 'organization', 'institution']);
    const showGeneral = matchesCategory('preferences') && matchesSearch(['general', 'dark mode', 'theme', 'appearance', 'language', localEnglishName.toLowerCase(), 'english', 'localization']);
    const showRanking = matchesCategory('academic') && matchesSearch(['academic', 'result ranking', 'competition', 'attendance tie-break', 'consecutive ranks', 'marks', 'report cards', 'grading']);
    const showParentPortal = matchesCategory('portal') && matchesSearch(['parent portal', 'parent profile pictures', 'camera', 'photo upload', 'permission', 'governance']);
    const showSecurity = matchesCategory('security') && matchesSearch(['security', 'fingerprint', 'biometrics', 'password', 'change password', 'credentials', 'session']);
    const showSupport = matchesCategory('support') && matchesSearch(['support', 'help center', 'whatsapp', 'privacy policy', 'ads', 'contact us', 'developer', 'legal']);
    const showDanger = (activeCategory === 'all' || activeCategory === 'security') && matchesSearch(['danger zone', 'delete account', 'logout', 'sign out']);

    const leftHasItems = showAccounts || showGeneral || showRanking;
    const rightHasItems = showParentPortal || showSecurity || showSupport || showDanger;
    const anyVisible = leftHasItems || rightHasItems;
    const isTwoColumns = isWide && leftHasItems && rightHasItems;

    // Filter categories definitions
    const CATEGORIES: { id: CategoryFilter; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
        { id: 'all', label: 'All Settings', icon: 'grid-outline' },
        { id: 'preferences', label: 'Preferences', icon: 'color-palette-outline' },
        { id: 'academic', label: 'Academic Policy', icon: 'school-outline' },
        { id: 'portal', label: 'Parent Portal', icon: 'people-outline' },
        { id: 'security', label: 'Security', icon: 'shield-checkmark-outline' },
        { id: 'support', label: 'Support & Help', icon: 'help-buoy-outline' },
    ];

    return (
        <View style={styles.container} {...(Platform.OS === 'web' ? { dataSet: { adminSettings: 'true' } } : {})}>
            {Platform.OS === 'web' && React.createElement('style', null, `
                @media (prefers-reduced-motion: reduce) {
                    [data-admin-settings="true"] *, [data-admin-settings="true"] *::before, [data-admin-settings="true"] *::after {
                        transition: none !important;
                        animation: none !important;
                    }
                }
                [data-admin-settings="true"] input[role="switch"]:focus-visible {
                    outline: 3px solid ${SETTINGS_TOKENS.brand.onDark};
                    outline-offset: 4px;
                    border-radius: ${SETTINGS_TOKENS.radii.full}px;
                }
            `)}
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
            <TourTarget id="screen.admin-settings.overview">
                <AdminHeader title="Settings" showBackButton={true} showProfileButton={false} />
            </TourTarget>

            <TourTarget id="screen.admin-settings.workspace" native>
                <TourScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

                    <View style={styles.pageHeading}>
                        <Text style={styles.eyebrow}>ADMINISTRATION / SETTINGS</Text>
                        <Text accessibilityRole="header" style={styles.pageTitle}>Workspace settings</Text>
                        <Text style={styles.pageDescription}>Your institution, your preferences. Everything in one place.</Text>
                    </View>

                    {/* ── Institutional Identity Profile Hero ── */}
                    <Animated.View entering={FadeInDown.duration(SETTINGS_TOKENS.motion.entrance).reduceMotion(ReduceMotion.System)} style={styles.profileHero}>
                        <View style={styles.heroAccentBar} />

                        <View style={styles.profileContent}>
                            <View style={styles.profileSummary}>
                            <View style={styles.identityMain}>
                            {/* Avatar Section */}
                            <View style={styles.avatarWrap}>
                                <AvatarUploader
                                    photoUrl={user?.photoUrl}
                                    name={user?.displayName || 'Admin User'}
                                    size={isDesktop ? 72 : 56}
                                    borderRadius={22}
                                    ringColor={SETTINGS_TOKENS.brand.primary}
                                    ringWidth={2.5}
                                    accentColor={SETTINGS_TOKENS.brand.primary}
                                />
                                <View style={styles.onlineBadge}>
                                    <View style={styles.onlineDot} />
                                </View>
                            </View>

                            {/* Identity Metadata Section */}
                            <View style={styles.profileMeta}>
                                <View style={styles.nameRow}>
                                    <Text style={styles.profileName}>
                                        {user?.displayName || 'NexSyrus Admin'}
                                    </Text>
                                    <View style={styles.adminRoleBadge}>
                                        <FontAwesome5 name="crown" size={9} color={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary} />
                                        <Text style={styles.adminRoleBadgeText}>Administrator</Text>
                                    </View>
                                </View>

                                <View style={styles.identityBadgesRow}>
                                    <View style={styles.idBadge}>
                                        <FontAwesome5 name="id-badge" size={10} color={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary} />
                                        <Text style={styles.idText}>
                                            ID: {user?.userId?.substring(0, 8).toUpperCase() || 'SYS-ADMIN'}
                                        </Text>
                                    </View>
                                    <View style={styles.schoolBadge}>
                                        <Ionicons name="business" size={12} color={SETTINGS_TOKENS.brand.secondary} />
                                        <Text style={styles.schoolBadgeText} >
                                            {campus.name}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                            </View>
                                {/* Live Operational Status Chips */}
                                <View style={styles.statusChipsRow}>
                                    <View style={styles.statusPill}>
                                        <View style={styles.statusPillDotTeal} />
                                        <Text style={styles.statusPillText}>System Live & Synced</Text>
                                    </View>
                                    <View style={styles.statusPill}>
                                        <Ionicons name="lock-closed" size={10} color={SETTINGS_TOKENS.semantic.info} />
                                        <Text style={styles.statusPillText}>2FA & Biometric Ready</Text>
                                    </View>
                                    <View style={styles.statusPill}>
                                        <Ionicons name="shield-checkmark" size={10} color={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary} />
                                        <Text style={styles.statusPillText}>Full Governance</Text>
                                    </View>
                                </View>
                            </View>
                            {/* Executive Actions Cluster */}
                            <View style={styles.heroActions}>
                                <SettingsAction
                                    style={styles.heroButtonSecondary}
                                    onPress={() => handlePress('Edit Profile')}
                                    activeOpacity={0.75}
                                    accessibilityRole="button"
                                    accessibilityLabel="Edit Profile"
                                >
                                    <Ionicons name="pencil" size={13} color={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary} />
                                    <Text style={styles.heroButtonSecondaryText}>Edit Profile</Text>
                                </SettingsAction>

                                <SettingsAction
                                    style={styles.heroButtonPrimary}
                                    onPress={openSwitcher}
                                    activeOpacity={0.78}
                                    accessibilityRole="button"
                                    accessibilityLabel="Switch Account"
                                >
                                    <Ionicons name="swap-horizontal" size={14} color="#FFFFFF" />
                                    <Text style={styles.heroButtonPrimaryText}>Switch Account</Text>
                                </SettingsAction>
                            </View>
                        </View>
                    </Animated.View>

                    {/* ── Search & Filter Navigation Bar ── */}
                    <View style={styles.searchFilterContainer}>
                        <View style={[styles.searchBox, searchFocused && styles.searchBoxFocused]}>
                            <Ionicons
                                name="search-outline"
                                size={18}
                                color={searchFocused ? SETTINGS_TOKENS.brand.primary : (isDark ? SETTINGS_TOKENS.text.secondaryDark : SETTINGS_TOKENS.text.secondaryLight)}
                                style={styles.searchIcon}
                            />
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Search settings…"
                                placeholderTextColor={isDark ? SETTINGS_TOKENS.text.secondaryDark : SETTINGS_TOKENS.text.tertiaryLight}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                                onFocus={() => setSearchFocused(true)}
                                onBlur={() => setSearchFocused(false)}
                                autoCorrect={false}
                                autoCapitalize="none"
                                accessibilityLabel="Search settings"
                            />
                            {searchQuery.length > 0 && (
                                <SettingsAction onPress={() => setSearchQuery('')} style={styles.searchClearBtn} accessibilityLabel="Clear search">
                                    <Ionicons name="close-circle" size={18} color={isDark ? SETTINGS_TOKENS.text.secondaryDark : SETTINGS_TOKENS.text.secondaryLight} />
                                </SettingsAction>
                            )}
                        </View>

                        {/* Category Navigation with smooth scroll on mobile, wrap on desktop */}
                        <ScrollView
                            horizontal
                            accessibilityRole="tablist"
                            accessibilityLabel="Settings categories"
                            showsHorizontalScrollIndicator={false}
                            style={styles.categoryScroll}
                            contentContainerStyle={styles.categoryChipsScroll}
                        >
                            {CATEGORIES.map((cat) => {
                                const isSelected = activeCategory === cat.id;
                                return (
                                    <SettingsAction
                                        key={cat.id}
                                        tabIndex={isSelected ? 0 : -1}
                                        {...(Platform.OS === 'web' ? {
                                            onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
                                                const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                                                if (!direction && event.key !== 'Home' && event.key !== 'End') return;
                                                event.preventDefault();
                                                const current = CATEGORIES.findIndex(item => item.id === cat.id);
                                                const next = event.key === 'Home' ? 0 : event.key === 'End' ? CATEGORIES.length - 1 : (current + direction + CATEGORIES.length) % CATEGORIES.length;
                                                setActiveCategory(CATEGORIES[next].id);
                                                const tabs = event.currentTarget.closest('[role="tablist"]')?.querySelectorAll<HTMLElement>('[role="tab"]');
                                                tabs?.[next]?.focus();
                                            },
                                        } : {})}
                                        style={[
                                            styles.categoryChip,
                                            isSelected && styles.categoryChipSelected,
                                        ]}
                                        onPress={() => setActiveCategory(cat.id)}
                                        activeOpacity={0.72}
                                        accessibilityRole="tab"
                                        accessibilityLabel={cat.label}
                                        accessibilityState={{ selected: isSelected }}
                                    >
                                        <Ionicons
                                            name={cat.icon}
                                            size={14}
                                            color={isSelected ? SETTINGS_TOKENS.inverse : (isDark ? SETTINGS_TOKENS.text.secondaryDark : SETTINGS_TOKENS.text.secondaryLight)}
                                        />
                                        <Text
                                            style={[
                                                styles.categoryChipText,
                                                isSelected && styles.categoryChipTextSelected,
                                            ]}
                                        >
                                            {cat.label}
                                        </Text>
                                    </SettingsAction>
                                );
                            })}
                        </ScrollView>
                    </View>

                    {/* ── Empty Search Results State ── */}
                    {!anyVisible && (
                        <View style={styles.emptyStateContainer}>
                            <View style={styles.emptyIconBox}>
                                <Ionicons name="search-outline" size={30} color={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary} />
                            </View>
                            <Text style={styles.emptyTitle}>No Settings Found</Text>
                            <Text style={styles.emptySubtitle}>
                                No options match “{searchQuery}”. Try a different search term or reset category filters.
                            </Text>
                            <SettingsAction
                                style={styles.resetFilterBtn}
                                onPress={() => { setSearchQuery(''); setActiveCategory('all'); }}
                                activeOpacity={0.75}
                            >
                                <Text style={styles.resetFilterBtnText}>Reset All Filters</Text>
                            </SettingsAction>
                        </View>
                    )}

                    {/* ── Responsive Settings Grid ── */}
                    <View style={isTwoColumns ? styles.twoColumnRow : styles.singleColumn}>

                        {/* ═══════ COLUMN LEFT: Core Preferences & Academic Policies ═══════ */}
                        <View style={isTwoColumns ? styles.columnLeft : styles.fullWidth}>

                            {/* ── School & Linked Accounts ── */}
                            {showAccounts && (
                                <Group
                                    appearance="admin"
                                    title="School & Accounts"
                                    subtitle="Your active school and linked accounts"
                                    delay={130}
                                    icon="business"
                                    iconColor={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary}
                                    badge="Institution"
                                    theme={theme}
                                >
                                    <SettingRow
                                        icon={SWITCH_ACCOUNT_SETTINGS.icon}
                                        iconColor={isDark ? SETTINGS_TOKENS.brand.secondaryOnDark : SETTINGS_TOKENS.brand.secondary}
                                        iconBg={isDark ? 'rgba(88,101,217,0.16)' : SETTINGS_TOKENS.brand.secondaryLight}
                                        label={SWITCH_ACCOUNT_SETTINGS.label}
                                        sublabel="Move between your linked schools and accounts."
                                        badge="Instant"
                                        badgeBg={isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight}
                                        badgeColor={SETTINGS_TOKENS.semantic.success}
                                        onPress={openSwitcher}
                                        rightElement={chevron}
                                    />
                                    {hasPermission('admin.manage') && <CampusPicker key={user?.userId} campus={campus}/>}
                                    <SettingRow
                                        icon="information-circle"
                                        iconColor={SETTINGS_TOKENS.semantic.info}
                                        iconBg={isDark ? 'rgba(57,120,207,0.16)' : SETTINGS_TOKENS.semantic.infoLight}
                                        label="Active Institution"
                                        sublabel={sharedApp || !SCHOOL_CONFIG.schoolCode ? campus.name : `${campus.name} · Code: ${SCHOOL_CONFIG.schoolCode}`}
                                        isLast
                                        badge="Live Profile"
                                        badgeBg={isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight}
                                        badgeColor={SETTINGS_TOKENS.semantic.success}
                                    />
                                </Group>
                            )}

                            {/* ── Appearance & Localization ── */}
                            {showGeneral && (
                                <Group
                                    appearance="admin"
                                    title="Appearance & Language"
                                    subtitle="A workspace that feels familiar"
                                    delay={160}
                                    icon="color-palette"
                                    iconColor={isDark ? SETTINGS_TOKENS.brand.secondaryOnDark : SETTINGS_TOKENS.brand.secondary}
                                    badge="Preferences"
                                    theme={theme}
                                >
                                    <SettingRow
                                        icon="moon"
                                        iconColor={isDark ? SETTINGS_TOKENS.brand.secondaryOnDark : SETTINGS_TOKENS.brand.secondary}
                                        iconBg={isDark ? 'rgba(88,101,217,0.16)' : SETTINGS_TOKENS.brand.secondaryLight}
                                        label="Dark Mode"
                                        sublabel={isDark ? 'A softer appearance for low-light environments.' : 'Use a softer appearance in low light.'}
                                        badge={isDark ? 'Dark' : 'Light'}
                                        badgeBg={isDark ? 'rgba(88,101,217,0.2)' : SETTINGS_TOKENS.brand.secondaryLight}
                                        badgeColor={isDark ? SETTINGS_TOKENS.brand.secondaryOnDark : SETTINGS_TOKENS.brand.secondary}
                                        rightElement={
                                            <SettingsToggle
                                                trackColor={{ false: isDark ? SETTINGS_TOKENS.surfaces.borderDark : SETTINGS_TOKENS.surfaces.borderLight, true: SETTINGS_TOKENS.brand.primary }}
                                                thumbColor="#FFFFFF"
                                                onValueChange={toggleTheme}
                                                value={isDark}
                                                accessibilityLabel="Toggle Dark Mode"
                                            />
                                        }
                                    />

                                    <SettingRow
                                        icon="language"
                                        iconColor={SETTINGS_TOKENS.semantic.info}
                                        iconBg={isDark ? 'rgba(57,120,207,0.16)' : SETTINGS_TOKENS.semantic.infoLight}
                                        label="Language"
                                        sublabel={isLocal(i18n.language) ? regionalText(`Show navigation and labels in ${localEnglishName}.`) : `Show navigation and labels in ${localEnglishName}.`}
                                        badge={i18n.language === localLanguage ? `${localName} (${localEnglishName})` : 'English'}
                                        badgeBg={i18n.language === localLanguage ? (isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight) : (isDark ? SETTINGS_TOKENS.surfaces.cardElevatedDark : SETTINGS_TOKENS.surfaces.borderSubtleLight)}
                                        badgeColor={i18n.language === localLanguage ? SETTINGS_TOKENS.semantic.success : (isDark ? SETTINGS_TOKENS.text.secondaryDark : SETTINGS_TOKENS.text.secondaryLight)}
                                        isLast
                                        rightElement={
                                            <SettingsToggle
                                                trackColor={{ false: isDark ? SETTINGS_TOKENS.surfaces.borderDark : SETTINGS_TOKENS.surfaces.borderLight, true: SETTINGS_TOKENS.brand.primary }}
                                                thumbColor="#FFFFFF"
                                                onValueChange={(val) => { i18n.changeLanguage(val ? localLanguage : 'en').catch(console.error); }}
                                                value={i18n.language === localLanguage}
                                                accessibilityLabel={isLocal(i18n.language) ? regionalText(`Toggle ${localEnglishName} language`) : `Toggle ${localEnglishName} language`}
                                            />
                                        }
                                    />
                                </Group>
                            )}

                            {/* ── Academic Result Ranking Policy ── */}
                            {showRanking && (
                                <Group
                                    appearance="admin"
                                    title="Academic Ranking Policy"
                                    subtitle="Policy used across report cards, merit lists, and class ranks"
                                    delay={190}
                                    icon="ribbon"
                                    iconColor={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary}
                                    badge="Official Grading"
                                    theme={theme}
                                >
                                    <View style={styles.rankingContainer}>
                                        <View style={styles.rankingNoticeRow}>
                                            <Ionicons name="information-circle-outline" size={16} color={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary} />
                                            <Text style={styles.rankingNoticeText}>
                                                Changes apply automatically when new examination marks and grade sheets are computed.
                                            </Text>
                                        </View>

                                        {rankingLoading ? (
                                            <View style={styles.rankingLoading}>
                                                <ActivityIndicator color={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary} />
                                                <Text style={styles.rankingLoadingText}>Loading institutional ranking policy…</Text>
                                            </View>
                                        ) : (
                                            <View accessibilityRole="radiogroup" accessibilityLabel="Result ranking policy" style={styles.rankingGrid}>
                                                {RANKING_OPTIONS.map((option) => {
                                                    const selected = rankingMethod === option.value;
                                                    const saving = rankingSaving === option.value;
                                                    return (
                                                        <SettingsAction
                                                            key={option.value}
                                                            accessibilityRole="radio"
                                                            tabIndex={selected ? 0 : -1}
                                                            {...(Platform.OS === 'web' ? {
                                                                onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
                                                                    const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
                                                                    if (!direction || rankingSaving) return;
                                                                    event.preventDefault();
                                                                    const current = RANKING_OPTIONS.findIndex(item => item.value === option.value);
                                                                    const next = (current + direction + RANKING_OPTIONS.length) % RANKING_OPTIONS.length;
                                                                    const radios = event.currentTarget.closest('[role="radiogroup"]')?.querySelectorAll<HTMLElement>('[role="radio"]');
                                                                    radios?.[next]?.focus();
                                                                    void handleRankingMethodChange(RANKING_OPTIONS[next].value);
                                                                },
                                                            } : {})}
                                                            accessibilityLabel={option.title}
                                                            accessibilityState={{ checked: selected, disabled: Boolean(rankingSaving), busy: saving }}
                                                            activeOpacity={0.76}
                                                            disabled={Boolean(rankingSaving)}
                                                            onPress={() => handleRankingMethodChange(option.value)}
                                                            style={[
                                                                styles.rankingCard,
                                                                selected && styles.rankingCardSelected,
                                                            ]}
                                                        >
                                                            <View style={styles.rankingCardTop}>
                                                                <View style={[
                                                                    styles.rankingIconBox,
                                                                    selected && styles.rankingIconBoxSelected,
                                                                ]}>
                                                                    <Ionicons
                                                                        name={option.icon}
                                                                        size={20}
                                                                        color={selected ? SETTINGS_TOKENS.inverse : SETTINGS_TOKENS.brand.primary}
                                                                    />
                                                                </View>

                                                                <View style={styles.rankingCardMeta}>
                                                                    <View style={styles.rankingTitleLine}>
                                                                        <Text style={[
                                                                            styles.rankingOptionTitle,
                                                                            selected && styles.rankingOptionTitleSelected,
                                                                        ]}>
                                                                            {option.title}
                                                                        </Text>
                                                                        <View style={[
                                                                            styles.rankingTagBadge,
                                                                            selected && styles.rankingTagBadgeSelected,
                                                                        ]}>
                                                                            <Text style={[
                                                                                styles.rankingTagText,
                                                                                selected && styles.rankingTagTextSelected,
                                                                            ]}>
                                                                                {option.tag}
                                                                            </Text>
                                                                        </View>
                                                                    </View>

                                                                    <View style={styles.rankingFormulaRow}>
                                                                        <Text style={styles.rankingFormulaLabel}>Formula:</Text>
                                                                        <View style={styles.rankingFormulaChip}>
                                                                            <Text style={styles.rankingFormulaText}>{option.example}</Text>
                                                                        </View>
                                                                    </View>
                                                                </View>

                                                                <View style={styles.rankingRadioWrap}>
                                                                    {saving ? (
                                                                        <ActivityIndicator size="small" color={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary} />
                                                                    ) : (
                                                                        <Ionicons
                                                                            name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                                                                            size={22}
                                                                            color={selected ? SETTINGS_TOKENS.brand.primary : (isDark ? SETTINGS_TOKENS.surfaces.borderDark : SETTINGS_TOKENS.surfaces.borderLight)}
                                                                        />
                                                                    )}
                                                                </View>
                                                            </View>

                                                            <Text style={styles.rankingCardDesc}>
                                                                {option.description}
                                                            </Text>

                                                            {selected && (
                                                                <View style={styles.rankingActiveBanner}>
                                                                    <Ionicons name="shield-checkmark" size={12} color={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary} />
                                                                    <Text style={styles.rankingActiveBannerText}>{saving ? 'Saving ranking policy…' : 'Currently Active Ranking Standard'}</Text>
                                                                </View>
                                                            )}
                                                        </SettingsAction>
                                                    );
                                                })}
                                            </View>
                                        )}
                                    </View>
                                </Group>
                            )}

                        </View>

                        {/* ═══════ COLUMN RIGHT: Permissions, Security, Support & Danger Zone ═══════ */}
                        <View style={isTwoColumns ? styles.columnRight : styles.fullWidth}>

                            {/* ── Parent Portal Governance ── */}
                            {showParentPortal && (
                                <Group
                                    appearance="admin"
                                    title="Parent Portal Governance"
                                    subtitle="Control what families can update"
                                    delay={210}
                                    icon="shield-outline"
                                    iconColor={SETTINGS_TOKENS.semantic.success}
                                    badge="Server Enforced"
                                    theme={theme}
                                >
                                    <SettingRow
                                        icon="camera"
                                        iconColor={SETTINGS_TOKENS.semantic.success}
                                        iconBg={isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight}
                                        label="Parent Profile Pictures"
                                        sublabel={
                                            parentPhotoUploadEnabled
                                                ? 'Parents can upload and update profile pictures.'
                                                : 'Parents cannot upload or change profile pictures.'
                                        }
                                        badge={parentPhotoSaving ? 'Saving…' : parentPhotoUploadEnabled ? 'Upload Allowed' : 'Restricted'}
                                        badgeBg={parentPhotoUploadEnabled ? (isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight) : (isDark ? 'rgba(217,145,40,0.16)' : SETTINGS_TOKENS.semantic.warningLight)}
                                        badgeColor={parentPhotoUploadEnabled ? SETTINGS_TOKENS.semantic.success : SETTINGS_TOKENS.semantic.warning}
                                        isLast
                                        rightElement={
                                            parentPhotoLoading ? (
                                                <ActivityIndicator color={SETTINGS_TOKENS.semantic.success} />
                                            ) : (
                                                <SettingsToggle
                                                    trackColor={{ false: isDark ? SETTINGS_TOKENS.surfaces.borderDark : SETTINGS_TOKENS.surfaces.borderLight, true: SETTINGS_TOKENS.semantic.success }}
                                                    thumbColor="#FFFFFF"
                                                    disabled={parentPhotoSaving}
                                                    onValueChange={handleParentPhotoUploadChange}
                                                    value={parentPhotoUploadEnabled}
                                                    accessibilityLabel="Allow parent profile picture upload"
                                                />
                                            )
                                        }
                                    />
                                </Group>
                            )}

                            {/* ── Security & Verification ── */}
                            {showSecurity && (
                                <Group
                                    appearance="admin"
                                    title="Security & Verification"
                                    subtitle="Manage your credentials and sign-in preferences"
                                    delay={240}
                                    icon="lock-closed"
                                    iconColor={SETTINGS_TOKENS.semantic.info}
                                    badge="Protected"
                                    theme={theme}
                                >
                                    {fingerprint.showRow && (
                                        <SettingRow
                                            icon="finger-print"
                                            iconColor={SETTINGS_TOKENS.semantic.info}
                                            iconBg={isDark ? 'rgba(57,120,207,0.16)' : SETTINGS_TOKENS.semantic.infoLight}
                                            label={t('fingerprint.login')}
                                            sublabel={fingerprint.enabled ? t('fingerprint.enabledSublabel') : t('fingerprint.disabledSublabel')}
                                            badge={fingerprint.enabled ? 'Enabled' : 'Disabled'}
                                            badgeBg={fingerprint.enabled ? (isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight) : (isDark ? SETTINGS_TOKENS.surfaces.cardElevatedDark : SETTINGS_TOKENS.surfaces.borderSubtleLight)}
                                            badgeColor={fingerprint.enabled ? SETTINGS_TOKENS.semantic.success : (isDark ? SETTINGS_TOKENS.text.secondaryDark : SETTINGS_TOKENS.text.secondaryLight)}
                                            rightElement={
                                                <SettingsToggle
                                                    trackColor={{ false: isDark ? SETTINGS_TOKENS.surfaces.borderDark : SETTINGS_TOKENS.surfaces.borderLight, true: SETTINGS_TOKENS.semantic.info }}
                                                    thumbColor="#FFFFFF"
                                                    disabled={fingerprint.busy}
                                                    onValueChange={handleFingerprintToggle}
                                                    value={fingerprint.enabled}
                                                    accessibilityLabel="Toggle Fingerprint Authentication"
                                                />
                                            }
                                        />
                                    )}

                                    <SettingRow
                                        icon="key"
                                        iconColor={isDark ? SETTINGS_TOKENS.brand.secondaryOnDark : SETTINGS_TOKENS.brand.secondary}
                                        iconBg={isDark ? 'rgba(88,101,217,0.16)' : SETTINGS_TOKENS.brand.secondaryLight}
                                        label="Change Password"
                                        sublabel="Update the password you use to sign in."
                                        onPress={() => router.push('/change-password')}
                                        rightElement={chevron}
                                    />

                                    <SettingRow
                                        icon="shield-checkmark"
                                        iconColor={SETTINGS_TOKENS.semantic.success}
                                        iconBg={isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight}
                                        label="Session Security"
                                        sublabel="End-to-end encrypted session with automatic idle timeout"
                                        isLast
                                        badge="High Integrity"
                                        badgeBg={isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight}
                                        badgeColor={SETTINGS_TOKENS.semantic.success}
                                    />
                                </Group>
                            )}

                            {/* ── Support & Legal Center ── */}
                            {showSupport && (
                                <Group
                                    appearance="admin"
                                    title="Support & Legal Center"
                                    subtitle="Get help and understand our policies"
                                    delay={280}
                                    icon="help-buoy"
                                    iconColor={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary}
                                    theme={theme}
                                >
                                    <SettingRow
                                        icon="help-buoy"
                                        iconColor={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary}
                                        iconBg={isDark ? 'rgba(113,56,216,0.16)' : SETTINGS_TOKENS.brand.primaryLight}
                                        label="Help Center & FAQs"
                                        sublabel="Find answers with the NexSyrus support team."
                                        badge="WhatsApp Live"
                                        badgeBg={isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight}
                                        badgeColor={SETTINGS_TOKENS.semantic.success}
                                        onPress={() => Linking.openURL('https://api.whatsapp.com/send?phone=917892654731&text=Hey%2C%20I%20have%20a%20problem%20in%20the%20app')}
                                        rightElement={chevron}
                                    />
                                    <SettingRow
                                        icon="shield-checkmark"
                                        iconColor={SETTINGS_TOKENS.semantic.info}
                                        iconBg={isDark ? 'rgba(57,120,207,0.16)' : SETTINGS_TOKENS.semantic.infoLight}
                                        label="Privacy Policy"
                                        sublabel="How we protect student and staff data."
                                        onPress={() => Linking.openURL('https://schoolims.nexsyrus.com/privacy')}
                                        rightElement={chevron}
                                    />
                                    <SettingRow
                                        icon="megaphone-outline"
                                        iconColor={SETTINGS_TOKENS.semantic.warning}
                                        iconBg={isDark ? 'rgba(217,145,40,0.16)' : SETTINGS_TOKENS.semantic.warningLight}
                                        label="Transparent Ad Model"
                                        sublabel="Learn how advertising supports the platform."
                                        onPress={() => (router as any).push('/why-ads')}
                                        rightElement={chevron}
                                    />
                                    <SettingRow
                                        icon="logo-whatsapp"
                                        iconColor={SETTINGS_TOKENS.semantic.success}
                                        iconBg={isDark ? 'rgba(7,155,125,0.16)' : SETTINGS_TOKENS.semantic.successLight}
                                        label="Contact School Support"
                                        sublabel="Start a conversation on WhatsApp."
                                        onPress={() => Linking.openURL('https://api.whatsapp.com/send?phone=917892654731&text=Hi%20there...')}
                                        rightElement={chevron}
                                    />
                                    <SettingRow
                                        icon="code-slash"
                                        iconColor={isDark ? SETTINGS_TOKENS.brand.onDark : SETTINGS_TOKENS.brand.primary}
                                        iconBg={isDark ? 'rgba(113,56,216,0.16)' : SETTINGS_TOKENS.brand.primaryLight}
                                        label="Technical Development Desk"
                                        sublabel="Discuss releases and school feature requests."
                                        isLast
                                        onPress={() => Linking.openURL('https://bhanureddy.nexsyrus.com')}
                                        rightElement={chevron}
                                    />
                                </Group>
                            )}

                            {/* ── Danger Zone & Session ── */}
                            {showDanger && (
                                <Group
                                    appearance="admin"
                                    title="Danger Zone"
                                    subtitle="Account deletion and sensitive actions"
                                    delay={330}
                                    borderColor={SETTINGS_TOKENS.semantic.danger}
                                    icon="warning"
                                    iconColor={SETTINGS_TOKENS.semantic.danger}
                                    badge="Sensitive"
                                    theme={theme}
                                >
                                    <SettingRow
                                        icon="trash-outline"
                                        iconColor={SETTINGS_TOKENS.semantic.danger}
                                        iconBg={isDark ? 'rgba(217,78,98,0.16)' : SETTINGS_TOKENS.semantic.dangerLight}
                                        label="Delete Account"
                                        sublabel="Permanently delete administrative credentials and access logs"
                                        labelColor={SETTINGS_TOKENS.semantic.danger}
                                        isLast
                                        onPress={() =>
                                            alertCompat(
                                                'Delete Account',
                                                'This action is permanent and cannot be undone. Are you sure you want to proceed?',
                                                [
                                                    { text: 'Cancel', style: 'cancel' },
                                                    {
                                                        text: 'Delete',
                                                        style: 'destructive',
                                                        onPress: () => Linking.openURL('https://example.com/delete-account'),
                                                    },
                                                ]
                                            )
                                        }
                                        rightElement={redChevron}
                                    />
                                </Group>
                            )}

                            {/* ── Sign Out Button ── */}
                            {showDanger && (
                                <View style={styles.logoutWrapper}>
                                    <SettingsAction
                                        style={styles.logoutBtn}
                                        activeOpacity={0.82}
                                        accessibilityRole="button"
                                        accessibilityLabel="Sign Out of SchoolIMS"
                                        onPress={() =>
                                            alertCompat('Log Out', 'Are you sure you want to sign out of this administrative session?', [
                                                { text: 'Cancel', style: 'cancel' },
                                                {
                                                    text: 'Log Out',
                                                    style: 'destructive',
                                                    onPress: async () => {
                                                        const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
                                                        await AsyncStorage.removeItem('admin_auto_login');
                                                        await signOut();
                                                        router.replace('/welcome');
                                                    }
                                                }
                                            ])
                                        }
                                    >
                                        <View style={styles.logoutIconWrap}>
                                            <Ionicons name="log-out-outline" size={19} color={SETTINGS_TOKENS.semantic.danger} />
                                        </View>
                                        <View style={styles.logoutCopy}>
                                            <Text style={styles.logoutText}>Sign Out of SchoolIMS</Text>
                                            <Text style={styles.logoutSubtext}>End current active session securely</Text>
                                        </View>
                                        <Feather name="arrow-right" size={18} color={SETTINGS_TOKENS.semantic.danger} />
                                    </SettingsAction>
                                </View>
                            )}

                            {/* ── Brand & Institutional Version Footer ── */}
                            <View style={styles.footer}>
                                <View style={styles.footerBrandBadge}>
                                    <Text style={styles.footerBrandText}>NEXSYRUS EDTECH PLATFORM</Text>
                                </View>
                                <View style={styles.footerLine}>
                                    <View style={styles.footerDot} />
                                    <Text style={styles.footerText}>
                                        NexSyrus SchoolIMS Enterprise · v{Constants.expoConfig?.version || '1.0.0'}
                                    </Text>
                                    <View style={styles.footerDot} />
                                </View>
                                <Text style={styles.footerSubText}>
                                    Protected under Enterprise Institutional License · All Rights Reserved
                                </Text>
                            </View>

                        </View>
                    </View>

                </TourScrollView>
            </TourTarget>

            <SettingsAccountSwitcherSheet visible={switcherOpen} onClose={closeSwitcher} />
        </View>
    );
}

// ─── Stylesheet ───────────────────────────────────────────────────────────────

const getStyles = (isDark: boolean, isWide: boolean, isDesktop: boolean, isMobileSmall: boolean) => {
    const T = SETTINGS_TOKENS;
    const ink = isDark ? T.text.primaryDark : T.text.primaryLight;
    const muted = isDark ? T.text.secondaryDark : T.text.secondaryLight;
    const surface = isDark ? T.surfaces.cardDark : T.surfaces.cardLight;
    const border = isDark ? T.surfaces.borderDark : T.surfaces.borderLight;
    const accent = isDark ? T.brand.onDark : T.brand.primary;
    const tint = isDark ? T.surfaces.cardElevatedDark : T.brand.primaryLight;
    return StyleSheet.create({
        container: { flex: 1, backgroundColor: isDark ? T.surfaces.bgDark : T.surfaces.bgLight },
        scroll: { width: '100%', maxWidth: 1320, alignSelf: 'center', paddingHorizontal: isDesktop ? T.spacing.xl : isMobileSmall ? T.spacing.md : T.spacing.lg, paddingTop: T.spacing.lg, paddingBottom: 80 },
        pageHeading: { gap: T.spacing.xs, marginBottom: T.spacing.lg },
        eyebrow: { ...T.typography.label, color: muted, fontSize: 10, letterSpacing: 1.5, marginBottom: T.spacing.xs },
        pageTitle: { ...T.typography.heading, color: ink, fontSize: isDesktop ? 32 : 28, lineHeight: isDesktop ? 40 : 36, letterSpacing: -1 },
        pageDescription: { ...T.typography.body, color: muted, fontSize: 14 },
        profileHero: { backgroundColor: surface, borderRadius: T.radii.lg, borderWidth: 1, borderColor: border, marginBottom: T.spacing.lg, overflow: 'hidden', ...T.shadow },
        heroAccentBar: { height: 4, backgroundColor: T.brand.primary },
        profileContent: { padding: isDesktop ? T.spacing.lg : T.spacing.md, flexDirection: isWide ? 'row' : 'column', alignItems: isWide ? 'center' : 'stretch', gap: T.spacing.lg },
        profileSummary: { flex: isWide ? 1 : undefined, minWidth: 0 },
        identityMain: { flexDirection: 'row', alignItems: 'flex-start', minWidth: 0, gap: isMobileSmall ? T.spacing.sm : T.spacing.md },
        avatarWrap: { position: 'relative', marginTop: 2 },
        onlineBadge: { position: 'absolute', bottom: 0, right: 0, padding: 3, borderRadius: T.radii.full, backgroundColor: surface },
        onlineDot: { width: 9, height: 9, borderRadius: T.radii.full, backgroundColor: T.semantic.success },
        profileMeta: { flex: 1, minWidth: 0, gap: T.spacing.sm },
        nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: T.spacing.xs },
        profileName: { ...T.typography.subheading, color: ink, fontSize: isDesktop ? 23 : 19, lineHeight: 28, flexShrink: 1 },
        adminRoleBadge: { flexDirection: 'row', alignItems: 'center', gap: T.spacing.xxs, alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 8, borderRadius: T.radii.sm, backgroundColor: tint },
        adminRoleBadgeText: { fontSize: 11, fontWeight: '600', color: accent },
        identityBadgesRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: T.spacing.xs },
        idBadge: { flexDirection: 'row', alignItems: 'center', gap: T.spacing.xxs },
        idText: { fontSize: 11, fontWeight: '500', color: muted, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
        schoolBadge: { flexDirection: 'row', alignItems: 'center', gap: T.spacing.xxs, maxWidth: '100%' },
        schoolBadgeText: { fontSize: 12, lineHeight: 18, fontWeight: '500', color: muted, flexShrink: 1 },
        statusChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: T.spacing.xs, marginTop: T.spacing.md, marginLeft: isWide ? (isDesktop ? 88 : 72) : 0 },
        statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 7, backgroundColor: isDark ? T.surfaces.bgDark : T.surfaces.bgLight, borderRadius: T.radii.sm },
        statusPillDotTeal: { width: 6, height: 6, borderRadius: T.radii.full, backgroundColor: T.semantic.success },
        statusPillText: { fontSize: 10, lineHeight: 14, fontWeight: '500', color: muted },
        heroActions: { flexDirection: isWide ? 'column' : 'row', gap: T.spacing.xs, flexShrink: 0, paddingTop: isWide ? 0 : T.spacing.md, borderTopWidth: isWide ? 0 : 1, borderTopColor: border },
        heroButtonPrimary: { flex: isWide ? undefined : 1, minHeight: 44, flexDirection: 'row', gap: T.spacing.xs, alignItems: 'center', justifyContent: 'center', paddingHorizontal: T.spacing.md, borderRadius: T.radii.sm, backgroundColor: T.brand.primary },
        heroButtonPrimaryText: { fontSize: 13, fontWeight: '600', color: T.inverse },
        heroButtonSecondary: { flex: isWide ? undefined : 1, minHeight: 44, flexDirection: 'row', gap: T.spacing.xs, alignItems: 'center', justifyContent: 'center', paddingHorizontal: T.spacing.md, borderRadius: T.radii.sm, borderWidth: 1, borderColor: border, backgroundColor: surface },
        heroButtonSecondaryText: { fontSize: 13, fontWeight: '600', color: accent },
        searchFilterContainer: { marginBottom: T.spacing.lg, gap: T.spacing.md },
        searchBox: { flexDirection: 'row', alignItems: 'center', height: 52, paddingHorizontal: T.spacing.md, borderRadius: T.radii.md, backgroundColor: surface, borderWidth: 1, borderColor: border },
        searchBoxFocused: { borderColor: accent, ...Platform.select({ web: { boxShadow: `0 0 0 3px ${T.brand.primaryGlow}` } }) },
        searchIcon: { marginRight: T.spacing.sm },
        searchInput: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '400', color: ink, height: '100%', padding: 0, ...Platform.select({ web: { outlineStyle: 'none' as any } }) },
        searchClearBtn: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12 },
        categoryScroll: { flexGrow: 0 },
        categoryChipsScroll: { flexDirection: 'row', gap: T.spacing.xs, paddingVertical: T.spacing.xxs, paddingHorizontal: 2 },
        categoryChip: { flexDirection: 'row', alignItems: 'center', gap: T.spacing.xs, minHeight: 44, paddingHorizontal: T.spacing.sm, borderRadius: T.radii.sm, borderWidth: 1, borderColor: 'transparent' },
        categoryChipSelected: { backgroundColor: T.brand.primary, borderColor: T.brand.primary },
        categoryChipText: { fontSize: 12, fontWeight: '500', color: muted },
        categoryChipTextSelected: { color: T.inverse, fontWeight: '600' },
        emptyStateContainer: { padding: T.spacing.xl, alignItems: 'center', backgroundColor: surface, borderRadius: T.radii.lg, borderWidth: 1, borderColor: border, marginBottom: T.spacing.lg },
        emptyIconBox: { width: 56, height: 56, borderRadius: T.radii.md, alignItems: 'center', justifyContent: 'center', backgroundColor: tint, marginBottom: T.spacing.md },
        emptyTitle: { ...T.typography.title, color: ink, marginBottom: T.spacing.xs },
        emptySubtitle: { ...T.typography.caption, color: muted, textAlign: 'center', maxWidth: 380, marginBottom: T.spacing.md },
        resetFilterBtn: { minHeight: 44, justifyContent: 'center', backgroundColor: T.brand.primary, borderRadius: T.radii.sm, paddingHorizontal: T.spacing.md },
        resetFilterBtnText: { fontSize: 13, fontWeight: '600', color: T.inverse },
        twoColumnRow: { flexDirection: 'row', alignItems: 'flex-start', gap: T.spacing.lg },
        singleColumn: { gap: 0 },
        columnLeft: { flex: 1, minWidth: 0 }, columnRight: { flex: 1, minWidth: 0 }, fullWidth: { width: '100%' },
        rankingContainer: { padding: T.spacing.sm, gap: T.spacing.sm },
        rankingNoticeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: T.spacing.xs, padding: T.spacing.sm, backgroundColor: tint, borderRadius: T.radii.sm },
        rankingNoticeText: { flex: 1, color: accent, fontSize: 12, lineHeight: 18 },
        rankingLoading: { minHeight: 140, alignItems: 'center', justifyContent: 'center', gap: T.spacing.sm },
        rankingLoadingText: { color: muted, fontSize: 13 },
        rankingGrid: { gap: T.spacing.xs },
        rankingCard: { borderWidth: 1, borderColor: border, borderRadius: T.radii.md, padding: T.spacing.md, backgroundColor: surface },
        rankingCardSelected: { borderColor: accent, backgroundColor: isDark ? T.surfaces.cardElevatedDark : T.surfaces.selectedLight },
        rankingCardTop: { flexDirection: 'row', alignItems: 'center', gap: T.spacing.sm, marginBottom: T.spacing.xs },
        rankingIconBox: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: T.radii.sm, backgroundColor: tint },
        rankingIconBoxSelected: { backgroundColor: T.brand.primary },
        rankingCardMeta: { flex: 1, minWidth: 0 },
        rankingTitleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: T.spacing.xxs, marginBottom: T.spacing.xxs },
        rankingOptionTitle: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: ink },
        rankingOptionTitleSelected: { color: accent },
        rankingTagBadge: { paddingHorizontal: 6, paddingVertical: 2, backgroundColor: isDark ? T.surfaces.bgDark : T.surfaces.bgLight, borderRadius: 5 },
        rankingTagBadgeSelected: { backgroundColor: tint },
        rankingTagText: { fontSize: 10, fontWeight: '500', color: muted }, rankingTagTextSelected: { color: accent },
        rankingFormulaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: T.spacing.xxs },
        rankingFormulaLabel: { fontSize: 11, color: muted },
        rankingFormulaChip: { paddingHorizontal: 6, paddingVertical: 2, backgroundColor: tint, borderRadius: 5 },
        rankingFormulaText: { fontSize: 11, fontWeight: '600', color: accent, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
        rankingRadioWrap: { width: 24, alignItems: 'flex-end' },
        rankingCardDesc: { fontSize: 12, lineHeight: 18, color: muted },
        rankingActiveBanner: { flexDirection: 'row', alignItems: 'center', gap: T.spacing.xxs, paddingTop: T.spacing.xs, marginTop: T.spacing.xs, borderTopWidth: 1, borderTopColor: border },
        rankingActiveBannerText: { flex: 1, fontSize: 11, lineHeight: 16, fontWeight: '500', color: accent },
        logoutWrapper: { marginBottom: T.spacing.lg },
        logoutBtn: { flexDirection: 'row', alignItems: 'center', gap: T.spacing.sm, padding: T.spacing.md, minHeight: 76, borderRadius: T.radii.md, borderWidth: 1, borderColor: isDark ? T.surfaces.borderDark : T.semantic.dangerBorder, backgroundColor: surface },
        logoutIconWrap: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: T.radii.sm, backgroundColor: isDark ? T.surfaces.cardElevatedDark : T.semantic.dangerLight },
        logoutCopy: { flex: 1, minWidth: 0 }, logoutText: { color: isDark ? T.semantic.dangerOnDark : T.semantic.danger, fontSize: 14, fontWeight: '600' },
        logoutSubtext: { marginTop: T.spacing.xxs, color: muted, fontSize: 12, lineHeight: 18 },
        footer: { alignItems: 'center', gap: T.spacing.xs, paddingVertical: T.spacing.md },
        footerBrandBadge: { paddingHorizontal: T.spacing.xs, paddingVertical: T.spacing.xxs },
        footerBrandText: { fontSize: 9, fontWeight: '600', color: muted, letterSpacing: 1.5 },
        footerLine: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: T.spacing.xs },
        footerDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: border },
        footerText: { flexShrink: 1, fontSize: 11, lineHeight: 16, textAlign: 'center', color: muted },
        footerSubText: { fontSize: 10, lineHeight: 16, textAlign: 'center', color: muted },
    });
};
