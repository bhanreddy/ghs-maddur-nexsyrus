import React, { useCallback, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import * as Haptics from '../../utils/haptics';
import StudentPhoto from '../StudentPhoto';
import QuickAccountPickerSheet from '../QuickAccountPickerSheet';
import { useQuickAccountSwitch } from '../../hooks/useQuickAccountSwitch';
import HeroSlidesCarousel from '../hero-slides/HeroSlidesCarousel';
import SchoolStoriesStrip from '../school-stories/SchoolStoriesStrip';
import type { HeroSlideItem } from '../../services/schoolHeroSlidesService';
import type { CelebrationSlideItem } from '../../services/celebrationTypes';
import type { SchoolStoryAuthor } from '../../services/schoolStoriesService';
import { accountsPalette } from '../../styles/clayTokens';

const DOUBLE_TAP_MS = 320;
const LONG_PRESS_MS = 450;

function formatInrCompact(value: number) {
  if (!value) return '₹0';
  if (value >= 10000000) return `₹${+(value / 10000000).toFixed(1)}Cr`;
  if (value >= 100000) return `₹${+(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${+(value / 1000).toFixed(1)}K`;
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export interface AccountsHeroProps {
  firstName: string;
  roleLine: string;
  chipLabel?: string | null;
  photoUrl?: string | null;
  pendingDues?: number;
  todaysCollection?: number;
  unreadUpdates?: number;
  slides: Array<HeroSlideItem | CelebrationSlideItem>;
  stories: SchoolStoryAuthor[];
  canAddStories?: boolean;
  addPhotoUrl?: string | null;
  onReviewDues: () => void;
  onViewTodayCollection: () => void;
  onCollectFees: () => void;
  onViewUpdates: () => void;
  onPublished?: () => void | Promise<void>;
  onAccountSwitched?: () => void | Promise<void>;
}

export default function AccountsHero({
  firstName,
  roleLine,
  chipLabel,
  photoUrl,
  pendingDues = 0,
  todaysCollection = 0,
  unreadUpdates = 0,
  slides,
  stories,
  canAddStories = false,
  addPhotoUrl,
  onReviewDues,
  onViewTodayCollection,
  onCollectFees,
  onViewUpdates,
  onPublished,
  onAccountSwitched,
}: AccountsHeroProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 1100;
  const lastTapRef = useRef(0);
  const longPressTriggeredRef = useRef(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const {
    accounts,
    activeId,
    sheetOpen,
    switching,
    switchToNext,
    switchTo,
    openSheet,
    closeSheet,
  } = useQuickAccountSwitch(onAccountSwitched);

  const action = pendingDues > 0
    ? {
      text: t('accounts_dashboard.open_dues_bar', {
        amount: formatInrCompact(pendingDues),
        defaultValue: `${formatInrCompact(pendingDues)} in open dues`,
      }),
      cta: t('accounts_dashboard.review', 'Review'),
      onPress: onReviewDues,
    }
    : unreadUpdates > 0
      ? {
        text: t('accounts_dashboard.updates_for_you', {
          count: unreadUpdates,
          defaultValue: `${unreadUpdates} update${unreadUpdates === 1 ? '' : 's'} for you`,
        }),
        cta: t('accounts_dashboard.view', 'View'),
        onPress: onViewUpdates,
      }
      : todaysCollection > 0
        ? {
          text: t('accounts_dashboard.collected_today_bar', {
            amount: formatInrCompact(todaysCollection),
            defaultValue: `${formatInrCompact(todaysCollection)} collected today`,
          }),
          cta: t('accounts_dashboard.view', 'View'),
          onPress: onViewTodayCollection,
        }
        : {
          text: t('accounts_dashboard.desk_clear', 'Desk is clear'),
          cta: t('accounts_dashboard.collect', 'Collect'),
          onPress: onCollectFees,
        };

  const handleAvatarPress = useCallback(() => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      lastTapRef.current = 0;
      void (async () => {
        setBusyUserId(activeId);
        await switchToNext();
        setBusyUserId(null);
      })();
      return;
    }
    lastTapRef.current = now;
    void Haptics.selectionAsync();
  }, [activeId, switchToNext]);

  const handleLongPress = useCallback(() => {
    longPressTriggeredRef.current = true;
    void openSheet();
  }, [openSheet]);

  const handleSelectAccount = useCallback(async (userId: string) => {
    setBusyUserId(userId);
    await switchTo(userId);
    setBusyUserId(null);
  }, [switchTo]);

  return (
    <Animated.View entering={FadeInDown.duration(420)} style={styles.root}>
      <LinearGradient colors={[accountsPalette.ink, accountsPalette.plum, accountsPalette.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.panel}>
        <View style={styles.outerArc} pointerEvents="none" />
        <View style={styles.innerArc} pointerEvents="none" />

        <View style={[styles.identity, wide && styles.identityWide]}>
          <View style={[styles.topRow, wide && styles.topRowWide]}>
            <View style={styles.copy}>
              {!!chipLabel && (
                <View style={styles.chip}>
                  <Ionicons name="school-outline" size={13} color={accountsPalette.gold} />
                  <Text style={styles.chipText} numberOfLines={1}>{chipLabel}</Text>
                </View>
              )}
              <Text style={styles.hello} numberOfLines={1}>
                {t('accounts_dashboard.hi_name', { name: firstName, defaultValue: `Hi, ${firstName}` })}
              </Text>
              <Text style={styles.roleLine} numberOfLines={1}>{roleLine}</Text>
              <Text style={styles.welcome} numberOfLines={2}>
                {t('accounts_dashboard.hero_welcome', 'Where Every Rupee Finds Its Place')}
              </Text>
            </View>
            <Pressable
              onPress={handleAvatarPress}
              onLongPress={handleLongPress}
              delayLongPress={LONG_PRESS_MS}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Hold to switch accounts; double-tap the photo for the next account"
              style={({ pressed }) => [styles.photoRing, pressed && styles.pressed]}
            >
              <StudentPhoto
                photoUrl={photoUrl}
                displayName={firstName}
                size={64}
                borderRadius={32}
                fallbackTextStyle={styles.photoFallback}
              />
              {accounts.length > 0 && (
                <View style={styles.switchBadge}>
                  <Ionicons name="swap-horizontal" size={10} color="#FFFFFF" />
                  {accounts.length > 1 ? (
                    <Text style={styles.switchBadgeText}>{accounts.length}</Text>
                  ) : null}
                </View>
              )}
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              action.onPress();
            }}
            style={({ pressed }) => [styles.urgentBar, wide && styles.urgentBarWide, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={action.text}
          >
            <View style={styles.bellWrap}>
              <Ionicons name="notifications-outline" size={18} color={accountsPalette.gold} />
            </View>
            <Text style={styles.urgentText} numberOfLines={1}>{action.text}</Text>
            <View style={styles.viewBtn}>
              <Text style={styles.viewBtnText}>{action.cta}</Text>
              <Ionicons name="arrow-forward" size={14} color={accountsPalette.ink} />
            </View>
          </Pressable>
        </View>

        <HeroSlidesCarousel slides={slides} activeDotColor={accountsPalette.gold} />
        <SchoolStoriesStrip
          stories={stories}
          canAdd={canAddStories}
          addPhotoUrl={addPhotoUrl}
          tone="onDark"
          accentColor={accountsPalette.gold}
          style={{ paddingTop: 12 }}
          onPublished={onPublished}
        />
      </LinearGradient>

      <QuickAccountPickerSheet
        visible={sheetOpen}
        accounts={accounts}
        activeId={activeId}
        switching={switching}
        busyUserId={busyUserId}
        onClose={closeSheet}
        onSelect={handleSelectAccount}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%' },
  panel: {
    borderRadius: 24,
    paddingHorizontal: Platform.OS === 'web' ? 24 : 18,
    paddingTop: 22,
    paddingBottom: 18,
    overflow: 'hidden',
  },
  outerArc: {
    position: 'absolute', width: 360, height: 360, borderRadius: 180,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', right: -90, top: -180,
  },
  innerArc: {
    position: 'absolute', width: 296, height: 296, borderRadius: 148,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', right: -58, top: -148,
  },
  identity: { gap: 14, marginBottom: 8 },
  identityWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 24 },
  topRowWide: { flex: 1, flexDirection: 'row-reverse', gap: 16 },
  urgentBarWide: { width: '35%', maxWidth: 400 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  copy: { flex: 1, minWidth: 0 },
  hello: { color: '#FFFFFF', fontSize: 32, fontWeight: '700', letterSpacing: -1 },
  roleLine: { color: '#F1E9F5', fontSize: 14, fontWeight: '500', marginTop: 3 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 },
  chipText: { flexShrink: 1, color: accountsPalette.gold, fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  photoRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    borderColor: accountsPalette.gold,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  switchBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    minWidth: 22,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: accountsPalette.primary,
    borderWidth: 2,
    borderColor: accountsPalette.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  switchBadgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  photoFallback: { color: '#FFFFFF', fontSize: 22 },
  welcome: {
    color: '#E9DFF0',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  urgentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
    borderRadius: 14,
    paddingLeft: 8,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  bellWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  urgentText: { flex: 1, color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  viewBtn: {
    backgroundColor: accountsPalette.gold,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 9,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  viewBtnText: { color: accountsPalette.ink, fontSize: 13, fontWeight: '800' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.97 }] },
});
