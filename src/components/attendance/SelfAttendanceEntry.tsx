import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { useFeatures } from '../../hooks/useFeatures';
import { canAccessSelfAttendance } from '../../utils/selfAttendanceEligibility';
import { getStaffPortalSession } from '../../services/staffPortalSession';

export default function SelfAttendanceEntry() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  const { isRouteEnabled } = useFeatures();
  if (!canAccessSelfAttendance(user) || !isRouteEnabled('/my-attendance') || getStaffPortalSession().actorUserId) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel="My Attendance. Check in, check out and history" onPress={() => router.push('/my-attendance' as import('expo-router').Href)}
    style={({ pressed }) => ({ minHeight: 60, marginVertical: theme.spacing.sm, padding: theme.spacing.lg,
      borderRadius: theme.shape.borderRadiusLG, backgroundColor: theme.colors.surface, borderColor: theme.colors.border,
      borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, opacity: pressed ? 0.7 : 1 })}>
    <Ionicons name="location-outline" size={24} color={theme.colors.primary} />
    <View style={{ flex: 1 }}><Text style={{ color: theme.colors.textPrimary, fontSize: theme.typography.fontSizeLG, fontWeight: '600' }}>My Attendance</Text><Text style={{ color: theme.colors.textSecondary, fontSize: theme.typography.fontSizeSM }}>Check in, check out & history</Text></View>
    <Ionicons name="chevron-forward" size={18} color={theme.colors.textSecondary} />
  </Pressable>;
}
