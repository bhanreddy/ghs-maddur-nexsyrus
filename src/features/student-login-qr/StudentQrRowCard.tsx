import React, { useMemo } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { SCHOOL_CONFIG, schoolColorWithAlpha } from '../../constants/schoolConfig';
import { accountsPalette } from '../../styles/clayTokens';
import {
  QR_CARD_SWEEP_CYCLE,
  qrSweep,
  type QrControlSweepVariant,
} from './StudentQrHoverStyles';
import { getStudentInitials, loginQrStatus } from './studentQrPresentation';
import type { IssuedLoginQr, LoginQrStudent } from './types';

const IS_WEB = Platform.OS === 'web';
const webCursor = IS_WEB ? ({ cursor: 'pointer' } as const) : undefined;

const AVATAR_SWATCHES = [
  SCHOOL_CONFIG.theme.ribbonGradient[1], // #6B2FA0
  accountsPalette.plum, // #4A1A75
  SCHOOL_CONFIG.theme.ribbonGradient[2], // #7B2FB5
  SCHOOL_CONFIG.theme.ribbonGradient[0], // #3D1266
  '#8E35B8',
] as const;

export interface StudentQrRowCardProps {
  student: LoginQrStudent;
  index?: number;
  selected: boolean;
  issuedCredential?: IssuedLoginQr;
  opening: boolean;
  isDark: boolean;
  wide: boolean;
  embedded?: boolean;
  primaryAccent: string;
  onToggle: (id: string) => void;
  onAction: (student: LoginQrStudent) => void;
}

/**
 * List-safe memoized student QR row card with School Colour left-to-right hover fills,
 * UI-thread Reanimated press feedback, and independent sibling action sweep.
 */
export const StudentQrRowCard = React.memo(function StudentQrRowCard({
  student,
  index = 0,
  selected,
  issuedCredential,
  opening,
  isDark,
  wide,
  embedded = false,
  primaryAccent,
  onToggle,
  onAction,
}: StudentQrRowCardProps) {
  const pressScale = useSharedValue(1);
  const bodyAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const issuedMap = useMemo(() => {
    const map = new Map<string, IssuedLoginQr>();
    if (issuedCredential) map.set(student.id, issuedCredential);
    return map;
  }, [issuedCredential, student.id]);

  const status = loginQrStatus(student, issuedMap);
  const initials = getStudentInitials(student.name);
  const sweepVariant = QR_CARD_SWEEP_CYCLE[index % QR_CARD_SWEEP_CYCLE.length];
  const avatarBg = embedded
    ? primaryAccent
    : AVATAR_SWATCHES[index % AVATAR_SWATCHES.length];

  const actionVariant: QrControlSweepVariant = !student.login_configured
    ? 'act-setup'
    : status.tone === 'ready'
      ? 'act-view'
      : 'act-create';

  const leftStripColor = selected
    ? SCHOOL_CONFIG.theme.accent
    : status.tone === 'ready'
      ? '#10B981'
      : status.tone === 'idle'
        ? primaryAccent
        : '#F59E0B';

  const styles = useMemo(
    () => getStyles(isDark, primaryAccent, embedded),
    [isDark, primaryAccent, embedded],
  );

  const classLabel =
    student.class_name && student.section_name
      ? `Class ${student.class_name} · ${student.section_name}`
      : student.class_name
        ? `Class ${student.class_name}`
        : 'Class -';

  const statusColors =
    status.tone === 'ready'
      ? {
          bg: isDark ? '#15352C' : '#ECFDF5',
          border: isDark ? '#3B7F68' : '#9BCDB4',
          dot: isDark ? '#6EE7B7' : '#16803D',
          text: isDark ? '#6EE7B7' : '#166534',
        }
      : status.tone === 'idle'
        ? {
            bg: isDark ? '#3D2854' : '#F5EFFA',
            border: isDark ? '#8E70AC' : schoolColorWithAlpha(primaryAccent, 0.34),
            dot: isDark ? '#E9D5FF' : primaryAccent,
            text: isDark ? '#F3E8FF' : accountsPalette.plum,
          }
        : {
            bg: isDark ? '#3F2E20' : '#FFFBEB',
            border: isDark ? '#89643B' : '#DEC27A',
            dot: isDark ? '#FCD34D' : '#A95010',
            text: isDark ? '#FCD34D' : '#92400E',
          };

  const actionColors = !student.login_configured
    ? {
        bg: isDark ? '#472C22' : '#FFF7ED',
        border: isDark ? '#A47555' : '#D99969',
        fg: isDark ? '#FCD34D' : '#9A3412',
        icon: 'key-outline' as const,
        label: 'Set up login',
      }
    : status.tone === 'ready'
      ? {
          bg: isDark ? '#473822' : '#FEF3C7',
          border: isDark ? '#A28146' : '#CAA33D',
          fg: isDark ? '#FDE68A' : accountsPalette.ink,
          icon: 'eye-outline' as const,
          label: opening ? 'Opening…' : 'View QR',
        }
      : {
          bg: isDark ? '#38264C' : '#F5EFFA',
          border: isDark
            ? '#8E70AC'
            : schoolColorWithAlpha(primaryAccent, 0.38),
          fg: isDark ? '#F3E8FF' : primaryAccent,
          icon: 'qr-code-outline' as const,
          label: opening ? 'Creating…' : 'Create QR',
        };

  return (
    <View
      {...qrSweep(sweepVariant, isDark)}
      style={[
        styles.card,
        { borderLeftColor: leftStripColor },
        selected && styles.cardSelected,
      ]}
    >
      <View style={[styles.rowLayout, wide && styles.rowLayoutWide]}>
        {/* Main clickable body toggles selection when configured, or triggers setup hint */}
        <Pressable
          onPress={() => (student.login_configured ? onToggle(student.id) : onAction(student))}
          onPressIn={() => {
            pressScale.value = withTiming(0.988, { duration: 90 });
          }}
          onPressOut={() => {
            pressScale.value = withTiming(1, { duration: 120 });
          }}
          accessibilityRole={student.login_configured ? 'checkbox' : 'button'}
          accessibilityState={student.login_configured ? { checked: selected } : undefined}
          accessibilityLabel={
            student.login_configured
              ? `${selected ? 'Deselect' : 'Select'} ${student.name}`
              : `Configure login for ${student.name}`
          }
          style={[styles.bodyPressable, wide && styles.bodyPressableWide, webCursor]}
        >
          <Animated.View style={[styles.bodyGrid, wide && styles.bodyGridWide, bodyAnimStyle]}>
            {/* Identity Zone */}
            <View style={[styles.identityCol, wide && styles.identityColWide]}>
              <View
                style={[
                  styles.checkboxBox,
                  selected && styles.checkboxSelected,
                  !student.login_configured && styles.checkboxDisabled,
                ]}
              >
                {selected ? (
                  <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                ) : !student.login_configured ? (
                  <Ionicons
                    name="lock-closed-outline"
                    size={13}
                    color={isDark ? '#FCD34D' : '#B45309'}
                  />
                ) : null}
              </View>

              <View
                style={[
                  styles.avatar,
                  { backgroundColor: avatarBg },
                  selected && { borderColor: SCHOOL_CONFIG.theme.accent, borderWidth: 2 },
                ]}
              >
                <Text style={styles.avatarText}>{initials}</Text>
              </View>

              <View style={styles.nameBlock}>
                <View style={styles.nameLine}>
                  <Text style={styles.studentName} numberOfLines={1}>
                    {student.name}
                  </Text>
                  <View style={styles.admBadge}>
                    <Text style={styles.admBadgeText} numberOfLines={1}>
                      Adm. {student.admission_no}
                    </Text>
                  </View>
                </View>

                <View style={styles.subLine}>
                  <Ionicons
                    name={student.login_email ? 'mail-outline' : 'person-outline'}
                    size={12}
                    color={styles.studentSub.color}
                  />
                  <Text style={styles.studentSub} numberOfLines={1}>
                    {student.login_email || 'No login email linked yet'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Class + Status Zone */}
            <View style={[styles.metaCol, wide && styles.metaColWide]}>
              <View style={styles.classPill}>
                <Ionicons name="school-outline" size={12} color={styles.classPillText.color} />
                <Text style={styles.classPillText} numberOfLines={1}>
                  {classLabel}
                </Text>
              </View>

              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: statusColors.bg, borderColor: statusColors.border },
                ]}
              >
                <View style={[styles.statusDot, { backgroundColor: statusColors.dot }]} />
                <View>
                  <Text style={[styles.statusTitle, { color: statusColors.text }]} numberOfLines={1}>
                    {status.label}
                  </Text>
                  <Text style={[styles.statusHelper, { color: statusColors.text }]} numberOfLines={1}>
                    {status.helper}
                  </Text>
                </View>
              </View>
            </View>
          </Animated.View>
        </Pressable>

        {/* Independent Sibling Primary Row Action */}
        <View style={[styles.actionCol, wide ? styles.actionColWide : !embedded && styles.actionColCompact]}>
          <Pressable
            {...qrSweep(actionVariant, isDark)}
            disabled={opening}
            hitSlop={6}
            onPress={() => onAction(student)}
            accessibilityRole="button"
            accessibilityLabel={`${actionColors.label} for ${student.name}`}
            style={[
              styles.rowActionBtn,
              { backgroundColor: actionColors.bg, borderColor: actionColors.border },
              opening && styles.btnDisabled,
              webCursor,
            ]}
          >
            {opening ? (
              <ActivityIndicator size="small" color={actionColors.fg} />
            ) : (
              <Ionicons name={actionColors.icon} size={16} color={actionColors.fg} />
            )}
            <Text style={[styles.rowActionText, { color: actionColors.fg }]} numberOfLines={1}>
              {actionColors.label}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
});

function getStyles(isDark: boolean, primaryAccent: string, embedded: boolean) {
  const surface = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const strong = isDark ? '#F8FAFC' : '#1E142B';
  const chipBg = isDark ? '#332640' : '#F8F3FC';
  const chipBorder = isDark ? '#7D6492' : '#CDB9DF';
  const chipFg = isDark ? '#E9D5FF' : accountsPalette.plum;

  return StyleSheet.create({
    card: {
      borderRadius: embedded ? 16 : 11,
      borderWidth: 1,
      borderLeftWidth: 4,
      borderColor: border,
      backgroundColor: surface,
      marginBottom: embedded ? 10 : 6,
    },
    cardSelected: {
      borderColor: SCHOOL_CONFIG.theme.accent,
      backgroundColor: isDark ? accountsPalette.nightSelected : '#FAF4FF',
    },
    rowLayout: {
      padding: embedded ? 12 : 8,
      gap: embedded ? 12 : 6,
      position: 'relative',
    },
    rowLayoutWide: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: embedded ? 11 : 7,
      gap: embedded ? 12 : 9,
    },
    bodyPressable: {
      flex: 1,
    },
    bodyPressableWide: {
      flex: 1,
    },
    bodyGrid: {
      gap: embedded ? 10 : 6,
    },
    bodyGridWide: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    identityCol: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    identityColWide: {
      flex: 2.1,
      minWidth: embedded ? 230 : 190,
    },
    checkboxBox: {
      width: 24,
      height: 24,
      borderRadius: 7,
      borderWidth: 2,
      borderColor: isDark ? '#8B7A9E' : '#C4B5D4',
      backgroundColor: isDark ? '#332640' : '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    checkboxSelected: {
      borderColor: primaryAccent,
      backgroundColor: primaryAccent,
    },
    checkboxDisabled: {
      borderColor: isDark ? 'rgba(245,158,11,0.45)' : '#FCD34D',
      backgroundColor: isDark ? '#3F2E20' : '#FFFBEB',
    },
    avatar: {
      width: embedded ? 44 : 34,
      height: embedded ? 44 : 34,
      borderRadius: embedded ? 14 : 9,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    avatarText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
      letterSpacing: 0.4,
    },
    nameBlock: {
      flex: 1,
      minWidth: 0,
      gap: embedded ? 4 : 2,
    },
    nameLine: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 7,
    },
    studentName: {
      color: strong,
      fontSize: 15,
      fontWeight: '700',
      flexShrink: 1,
    },
    admBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: chipBorder,
      backgroundColor: chipBg,
    },
    admBadgeText: {
      color: chipFg,
      fontSize: 11,
      fontWeight: '700',
    },
    subLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    studentSub: {
      color: muted,
      fontSize: 12,
      fontWeight: '500',
      flex: 1,
    },
    metaCol: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      paddingLeft: embedded ? 35 : 0,
      paddingRight: embedded ? 0 : 111,
      minHeight: embedded ? 0 : 39,
    },
    metaColWide: {
      flex: 1.7,
      paddingLeft: 0,
      paddingRight: 0,
      justifyContent: 'space-between',
    },
    classPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: embedded ? 10 : 6,
      paddingVertical: embedded ? 7 : 4,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: chipBorder,
      backgroundColor: chipBg,
    },
    classPillText: {
      color: chipFg,
      fontSize: 12,
      fontWeight: '700',
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: embedded ? 11 : 6,
      paddingVertical: embedded ? 6 : 3,
      borderRadius: embedded ? 11 : 7,
      borderWidth: 1,
      minWidth: embedded ? 142 : 98,
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      flexShrink: 0,
    },
    statusTitle: {
      fontSize: 12,
      fontWeight: '700',
      lineHeight: 15,
    },
    statusHelper: {
      fontSize: 10,
      fontWeight: '500',
      lineHeight: 13,
    },
    actionCol: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
    },
    actionColCompact: { position: 'absolute', right: 8, bottom: 8 },
    actionColWide: {
      flexShrink: 0,
      minWidth: embedded ? 132 : 105,
    },
    rowActionBtn: {
      minHeight: embedded ? 44 : 38,
      minWidth: embedded ? 130 : 103,
      paddingHorizontal: embedded ? 14 : 7,
      borderRadius: embedded ? 12 : 8,
      borderWidth: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    rowActionText: {
      fontSize: 13,
      fontWeight: '700',
    },
    btnDisabled: {
      opacity: 0.55,
    },
  });
}
