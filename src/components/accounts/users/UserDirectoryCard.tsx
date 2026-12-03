import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../../Avatar';
import { SCHOOL_CONFIG } from '../../../constants/schoolConfig';
import { accountsPalette } from '../../../styles/clayTokens';
import { personListDisplayName } from '../../../utils/displayHelpers';
import {
  DirectoryTab,
  extractEnrollmentMeta,
  getStaffSubtitle,
  getUserCodeBadge,
  getUserContactLine,
  resolveUserPhotoUrl,
} from '../../../utils/manageUsersPresentation';
import {
  USER_CARD_SWEEP_CYCLE,
  userAvatarData,
  userBodyData,
  userChipData,
  userSubData,
  userSweep,
} from './ManageUsersHoverStyles';

const IS_WEB = Platform.OS === 'web';
const webCursor = IS_WEB ? ({ cursor: 'pointer' } as const) : undefined;

interface UserDirectoryCardProps {
  item: Record<string, unknown>;
  index?: number;
  activeTab: DirectoryTab;
  isDark: boolean;
  wide: boolean;
  onEdit: (item: Record<string, unknown>) => void;
  onDelete: (item: Record<string, unknown>) => void;
  onOpenLedger?: (item: Record<string, unknown>) => void;
}

/**
 * List-safe memoized directory row card with alternating School Colour left-to-right hover
 * fills and independent sibling action buttons (Ledger, Edit, Delete).
 */
export const UserDirectoryCard = React.memo(function UserDirectoryCard({
  item,
  index = 0,
  activeTab,
  isDark,
  wide,
  onEdit,
  onDelete,
  onOpenLedger,
}: UserDirectoryCardProps) {
  const pressScale = useSharedValue(1);
  const bodyAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const styles = useMemo(() => getStyles(isDark), [isDark]);

  const displayName = personListDisplayName(item);
  const photoUrl = resolveUserPhotoUrl(item);
  const codeBadge = getUserCodeBadge(item, activeTab);
  const contactLine = getUserContactLine(item, activeTab);
  const meta = activeTab === 'student' ? extractEnrollmentMeta(item.current_enrollment) : null;
  const staffLine = activeTab === 'staff' ? getStaffSubtitle(item) : null;

  const sweepVariant = USER_CARD_SWEEP_CYCLE[index % USER_CARD_SWEEP_CYCLE.length];
  const leftAccent =
    activeTab === 'student' ? accountsPalette.primary : SCHOOL_CONFIG.theme.accent;
  const accentColor = isDark ? '#DFC2F3' : accountsPalette.plum;

  return (
    <View
      {...userSweep(sweepVariant)}
      style={[styles.card, { borderLeftColor: leftAccent }]}
    >
      <View style={[styles.cardInner, wide && styles.cardInnerWide]}>
        <Pressable
          {...userBodyData}
          onPress={() => onEdit(item)}
          onPressIn={() => {
            pressScale.value = withTiming(0.988, { duration: 90 });
          }}
          onPressOut={() => {
            pressScale.value = withTiming(1, { duration: 120 });
          }}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${displayName}`}
          style={[styles.bodyPressable, wide && styles.bodyPressableWide, webCursor]}
        >
          <Animated.View style={[styles.bodyGrid, wide && styles.bodyGridWide, bodyAnimStyle]}>
            {/* Zone 1: Avatar + Name + Code + Contact */}
            <View style={[styles.identityCol, wide && styles.identityColWide]}>
              <View {...userAvatarData}>
                <Avatar
                  photoUrl={photoUrl}
                  name={displayName}
                  size={44}
                  borderRadius={14}
                  ringColor={isDark ? accountsPalette.nightBorder : accountsPalette.border}
                  ringWidth={1}
                />
              </View>
              <View style={styles.identityMeta}>
                <View style={styles.nameRow}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {displayName}
                  </Text>
                  {codeBadge ? (
                    <View {...userChipData} style={styles.codeBadge}>
                      <Text style={styles.codeBadgeText} numberOfLines={1}>
                        #{codeBadge}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {contactLine ? (
                  <View {...userSubData} style={styles.contactRow}>
                    <Ionicons
                      name="call-outline"
                      size={11}
                      color={styles.contactText.color}
                    />
                    <Text style={styles.contactText} numberOfLines={1}>
                      {contactLine}
                    </Text>
                  </View>
                ) : (
                  <View {...userSubData}>
                    <Text style={styles.contactText} numberOfLines={1}>
                      {activeTab === 'student' ? 'Active student profile' : 'Active staff account'}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Zone 2: Enrollment Pills or Staff Role */}
            <View style={[styles.detailsCol, wide && styles.detailsColWide]}>
              {activeTab === 'student' && meta ? (
                <View style={styles.metaRow}>
                  <View {...userChipData} style={styles.metaPill}>
                    <Text style={styles.metaPillLabel}>Class</Text>
                    <Text style={styles.metaPillVal} numberOfLines={1}>
                      {meta.classLabel}
                    </Text>
                  </View>
                  <View {...userChipData} style={styles.metaPill}>
                    <Text style={styles.metaPillLabel}>Sec</Text>
                    <Text style={styles.metaPillVal} numberOfLines={1}>
                      {meta.section}
                    </Text>
                  </View>
                  <View {...userChipData} style={styles.metaPill}>
                    <Text style={styles.metaPillLabel}>Roll</Text>
                    <Text style={styles.metaPillVal} numberOfLines={1}>
                      {meta.roll}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.metaRow}>
                  <View {...userChipData} style={styles.metaPill}>
                    <Ionicons name="briefcase-outline" size={12} color={accentColor} />
                    <Text style={styles.metaPillVal} numberOfLines={1}>
                      {staffLine || 'Staff'}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </Animated.View>
        </Pressable>

        {/* Sibling Actions — each button sweeps independently left-to-right */}
        <View style={[styles.actionsRow, wide && styles.actionsRowWide]}>
          {activeTab === 'student' && onOpenLedger ? (
            <Pressable
              {...userSweep('btn-emerald')}
              onPress={() => onOpenLedger(item)}
              accessibilityRole="button"
              accessibilityLabel={`Fee ledger for ${displayName}`}
              hitSlop={4}
              style={({ pressed }) => [styles.actionPill, styles.ledgerBtn, webCursor, pressed && styles.pressed]}
            >
              <Ionicons
                name="wallet-outline"
                size={15}
                color={isDark ? '#6EE7B7' : '#087856'}
              />
              {wide ? (
                <Text style={[styles.actionBtnLabel, { color: isDark ? '#6EE7B7' : '#087856' }]}>
                  Fees
                </Text>
              ) : null}
            </Pressable>
          ) : null}

          <Pressable
            {...userSweep('btn-gold')}
            onPress={() => onEdit(item)}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${displayName}`}
            hitSlop={4}
            style={({ pressed }) => [styles.actionPill, styles.editBtn, webCursor, pressed && styles.pressed]}
          >
            <Ionicons name="create-outline" size={16} color={accentColor} />
            {wide ? <Text style={[styles.actionBtnLabel, { color: accentColor }]}>Edit</Text> : null}
          </Pressable>

          <Pressable
            {...userSweep('btn-crimson')}
            onPress={() => onDelete(item)}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${displayName}`}
            hitSlop={4}
            style={({ pressed }) => [styles.actionIconBtn, styles.deleteBtn, webCursor, pressed && styles.pressed]}
          >
            <Ionicons
              name="trash-outline"
              size={16}
              color={isDark ? '#FCA5A5' : '#DC2626'}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
});

const getStyles = (isDark: boolean) => {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const canvas = isDark ? accountsPalette.nightCanvas : accountsPalette.canvas;
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const textStrong = isDark ? '#F8F4FB' : accountsPalette.ink;
  const accent = isDark ? '#DFC2F3' : accountsPalette.plum;
  const selected = isDark ? accountsPalette.nightSelected : accountsPalette.selected;

  return StyleSheet.create({
    card: {
      backgroundColor: surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: border,
      borderLeftWidth: 4,
      marginBottom: 10,
      overflow: 'hidden',
    },
    cardInner: {
      padding: 12,
      gap: 10,
    },
    cardInnerWide: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 11,
      paddingHorizontal: 14,
      gap: 12,
    },
    bodyPressable: {
      minWidth: 0,
    },
    bodyPressableWide: {
      flex: 1,
    },
    bodyGrid: {
      gap: 10,
    },
    bodyGridWide: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
    },
    identityCol: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minWidth: 0,
    },
    identityColWide: {
      flex: 1.25,
    },
    identityMeta: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      minWidth: 0,
    },
    userName: {
      fontSize: 15,
      fontWeight: '700',
      color: textStrong,
      flexShrink: 1,
    },
    codeBadge: {
      backgroundColor: selected,
      borderRadius: 7,
      paddingHorizontal: 7,
      paddingVertical: 2,
      flexShrink: 0,
    },
    codeBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      color: accent,
      fontVariant: ['tabular-nums'],
    },
    contactRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    contactText: {
      fontSize: 12,
      fontWeight: '500',
      color: muted,
      flexShrink: 1,
    },
    detailsCol: {
      minWidth: 0,
    },
    detailsColWide: {
      flex: 1,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 6,
    },
    metaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 9,
      backgroundColor: canvas,
      borderWidth: 1,
      borderColor: border,
      maxWidth: 220,
    },
    metaPillLabel: {
      fontSize: 10,
      fontWeight: '700',
      color: muted,
      textTransform: 'uppercase',
      letterSpacing: 0.3,
    },
    metaPillVal: {
      fontSize: 12,
      fontWeight: '800',
      color: textStrong,
      flexShrink: 1,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 7,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: border,
      zIndex: 2,
    },
    actionsRowWide: {
      paddingTop: 0,
      borderTopWidth: 0,
      flexShrink: 0,
    },
    actionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      minWidth: 40,
      minHeight: 38,
      paddingHorizontal: 10,
      borderRadius: 11,
      borderWidth: 1,
    },
    ledgerBtn: {
      backgroundColor: isDark ? 'rgba(16,185,129,0.16)' : '#ECFDF5',
      borderColor: isDark ? 'rgba(110,231,183,0.28)' : '#A7F3D0',
    },
    editBtn: {
      backgroundColor: selected,
      borderColor: isDark ? 'rgba(223,194,243,0.22)' : 'rgba(107,47,160,0.2)',
    },
    actionIconBtn: {
      width: 38,
      height: 38,
      borderRadius: 11,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deleteBtn: {
      backgroundColor: isDark ? 'rgba(239,68,68,0.16)' : '#FEF2F2',
      borderColor: isDark ? 'rgba(248,113,113,0.3)' : '#FECACA',
    },
    actionBtnLabel: {
      fontSize: 12,
      fontWeight: '800',
    },
    pressed: {
      opacity: 0.72,
    },
  });
};
