import { AppTourHeaderButton, TourTarget } from '@/src/features/app-tour';
import React, { useState } from 'react';
import { View, Text, StyleSheet, Platform, Pressable } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import * as Haptics from '../utils/haptics';
import { useNavigation, useRouter } from 'expo-router';

import StaffToolsDrawer from './StaffToolsDrawer';
import ClayIconButton from './ClayIconButton';
import { SCHOOL_NAME } from '../constants/school';
import { schoolColorWithAlpha } from '../constants/schoolConfig';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import { useEffectiveStaffId } from '../hooks/useEffectiveStaffId';
import { exitStaffPortalToAdmin } from '../services/staffPortalExit';
import { Spacing } from '../theme/themes';
import { useFlatSurface } from '../contexts/SurfaceAppearanceContext';
import { NO_DEPTH } from '../theme/surfaceStyles';

import Animated, { SharedValue, useAnimatedStyle, interpolateColor, interpolate, Extrapolation } from 'react-native-reanimated';

interface StaffHeaderProps {
    portal?: 'staff' | 'library';
    title: string;
    subtitle?: string;
    showMenuButton?: boolean;
    showProfileButton?: boolean;
    showBackButton?: boolean;
    onMenuPress?: () => void;
    onBack?: () => void;
    scrollY?: SharedValue<number>;
    /** Focused form toolbar: back, title, and optional portal menu. */
    minimal?: boolean;
}

const StaffHeader: React.FC<StaffHeaderProps> = ({
    portal = 'staff',
    title = SCHOOL_NAME,
    subtitle,
    showMenuButton = true,
    showProfileButton = true,
    showBackButton = false,
    onMenuPress,
    onBack,
    scrollY,
    minimal = false,
}) => {
    const router = useRouter();
    const flat = useFlatSurface();
    const navigation = useNavigation();
    const { theme, isDark } = useTheme();
    const [menuVisible, setMenuVisible] = useState(false);
    const { user } = useAuth();
    const { staffId, isViewingAsAdmin: staffViewAs, viewAsName, userId: viewAsUserId, actorUserId } = useEffectiveStaffId();
    const isViewingAsAdmin = portal === 'staff' && staffViewAs;
    const viewAsParams = isViewingAsAdmin ? { staffId, viewAsName, viewAsUserId, viewAsActorId: actorUserId } : undefined;

    const accent = theme.colors.primary;

    const handleMenuPress = () => {
        if (onMenuPress) {
            onMenuPress();
        } else {
            setMenuVisible(true);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
    };

    /* Solid clay tone the slab materializes into once the user scrolls. */
    const claySolid = isDark ? '#1C1630' : '#F6F2FC';
    const clayTransparent = isDark ? 'rgba(28,22,48,0)' : 'rgba(246,242,252,0)';

    const animatedStyle = useAnimatedStyle(() => {
        if (flat) return { backgroundColor: theme.colors.card, shadowOpacity: 0, borderBottomWidth: 1, borderBottomColor: theme.colors.border };
        if (!scrollY) {
            return {
                backgroundColor: claySolid,
                shadowOpacity: isDark ? 0.4 : 0.16,
                borderBottomWidth: 1,
                borderBottomColor: schoolColorWithAlpha(accent, isDark ? 0.35 : 0.16),
            };
        }

        const bgColor = interpolateColor(
            scrollY.value,
            [0, 50],
            [clayTransparent, claySolid]
        );
        const shadowOpacity = interpolate(
            scrollY.value,
            [0, 50],
            [0, isDark ? 0.4 : 0.18],
            Extrapolation.CLAMP
        );
        const borderBottomWidth = interpolate(scrollY.value, [0, 50], [0, 1], Extrapolation.CLAMP);

        return {
            backgroundColor: bgColor,
            shadowOpacity,
            borderBottomWidth,
            borderBottomColor: schoolColorWithAlpha(accent, isDark ? 0.35 : 0.16),
        };
    });

    const isAbsolute = !!scrollY;
    const isWeb = Platform.OS === 'web';
    const showNavBack = showBackButton || isWeb;
    const showNavMenu = showMenuButton && (!showBackButton || isWeb);

    const runBack = () => {
        if (onBack) onBack();
        else if (portal === 'library') (navigation as any).navigate('dashboard');
        else if (router.canGoBack()) router.back();
        else if (isViewingAsAdmin) void exitStaffPortalToAdmin();
        else router.push({ pathname: '/staff/dashboard', params: viewAsParams } as any);
    };

    if (minimal) return <View style={[styles.minimalHeader, { backgroundColor: theme.colors.card, borderBottomColor: theme.colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={runBack} style={({ pressed }) => [styles.minimalAction, { opacity: pressed ? 0.5 : 1 }]}>
            <Ionicons name="arrow-back" size={22} color={theme.colors.textStrong} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.minimalTitle, { color: theme.colors.textStrong }]}>{title}</Text>
        {showMenuButton ? <Pressable accessibilityRole="button" accessibilityLabel={portal === 'library' ? 'Open librarian tools' : 'Open staff tools'} onPress={handleMenuPress} style={({ pressed }) => [styles.minimalAction, { opacity: pressed ? 0.5 : 1 }]}><Feather name="menu" size={21} color={theme.colors.textStrong} /></Pressable> : <View style={styles.minimalAction} />}
        {menuVisible && <StaffToolsDrawer onClose={() => setMenuVisible(false)} portal={portal} photoUrl={user?.photoUrl} />}
    </View>;

    return (
        <Animated.View style={[
            styles.container,
            styles.claySlab,
            // Safe-area inset is already applied globally (stackShell sits below
            // the school ribbon), so re-adding insets.top here double-counted it
            // and left a gap under the ribbon. Only a small breathing pad is needed.
            { paddingTop: isWeb ? 12 : Spacing.xs, shadowColor: accent },
            isAbsolute && styles.absoluteHeader,
            animatedStyle,
            flat && { ...NO_DEPTH, backgroundColor: theme.colors.card, borderBottomWidth: 1, borderBottomColor: theme.colors.border, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
        ]}>
            {/* Soft gloss sweeping across the top of the clay slab. */}
            {isWeb && !flat ? <View pointerEvents="none" style={styles.claySheen} /> : null}

            <TourTarget id="staff.navigation" native><View style={styles.contentRow}>
                {/* Left: native = menu on home, back on inner; web = both when menu enabled */}
                <View style={[styles.leftSection, showNavBack && showNavMenu && styles.leftSectionDual]}>
                    {showNavBack ? (
                        <ClayIconButton accessibilityLabel="Go back" size={44} onPress={runBack} isDark={isDark} accent={accent}>
                            <Ionicons name="arrow-back" size={19} color={accent} />
                        </ClayIconButton>
                    ) : null}
                    {showNavMenu ? (
                        <ClayIconButton accessibilityLabel={portal === 'library' ? 'Open librarian tools' : 'Open staff tools'} size={44} onPress={handleMenuPress} isDark={isDark} accent={accent}>
                            <Feather name="menu" size={19} color={accent} />
                        </ClayIconButton>
                    ) : null}
                </View>

                {/* Center: page title. Home leaves this blank so only the actions remain. */}
                <View style={styles.centerSection}>
                    {title.trim() ? (
                        <Text
                            style={[
                                styles.title,
                                { color: theme.colors.textStrong },
                                { textShadowColor: isDark ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.85)' },
                                flat && { textShadowColor: 'transparent', textShadowRadius: 0 },
                            ]}
                        >
                            {title}
                        </Text>
                    ) : null}
                    {subtitle ? (
                        <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>{subtitle}</Text>
                    ) : null}
                </View>

                {/* Right: Actions */}
                <View style={styles.rightSection}>
                    <AppTourHeaderButton />
                    <ClayIconButton
                        accessibilityLabel="Open notifications"
                        onPress={() => router.push('/notifications' as any)}
                        isDark={isDark}
                        accent={accent}
                        round
                        size={44}
                    >
                        <Ionicons name="notifications-outline" size={18} color={accent} />
                    </ClayIconButton>
                    {showProfileButton && (
                        <ClayIconButton
                            accessibilityLabel={portal === 'library' ? 'Open librarian settings' : 'Open staff settings'}
                            onPress={() => portal === 'library'
                                ? (navigation as any).navigate('account-settings')
                                : router.push({ pathname: '/staff/settings', params: viewAsParams } as any)}
                            isDark={isDark}
                            accent={accent}
                            round
                            size={44}
                        >
                            <Ionicons name="settings-outline" size={18} color={accent} />
                        </ClayIconButton>
                    )}
                </View>
            </View></TourTarget>

            {menuVisible && <StaffToolsDrawer portal={portal} onClose={() => setMenuVisible(false)} photoUrl={user?.photoUrl} />}
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    minimalHeader: { minHeight: 60, paddingHorizontal: Spacing.xs, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
    minimalAction: { width: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
    minimalTitle: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '600', letterSpacing: -0.3 },
    container: {
        paddingHorizontal: Spacing.md,
        paddingBottom: Spacing.sm,
    },
    /* Puffed clay slab: rounded bottom edge + soft lifted shadow. */
    claySlab: {
        borderBottomLeftRadius: 26,
        borderBottomRightRadius: 26,
        shadowOffset: { width: 0, height: 10 },
        shadowRadius: 20,
    },
    claySheen: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '65%',
        borderBottomLeftRadius: 26,
        borderBottomRightRadius: 26,
        backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0) 100%)',
    } as object,
    contentRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 54,
        gap: 8,
    },
    leftSection: {
        width: 44,
        alignItems: 'flex-start',
    },
    leftSectionDual: {
        width: 98,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    centerSection: {
        flex: 1,
        alignItems: 'center',
    },
    rightSection: {
        flexShrink: 0,
        gap: 4,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
    },
    title: {
        fontSize: 17,
        fontWeight: '800',
        letterSpacing: -0.3,
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 0,
    },
    subtitle: {
        marginTop: 1,
        fontSize: 12.5,
        fontWeight: '600',
        letterSpacing: 0.15,
        opacity: 0.85,
    },
    absoluteHeader: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 100,
    }
});

export default StaffHeader;
