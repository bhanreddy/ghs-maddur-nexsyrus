import React, { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { usePathname, useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { compilerClient } from './client';

export const copilotRoute = '/admin/copilot' as Href;
const entryPaths = new Set(['/admin/dashboard', '/admin/attendance', '/admin/school-intelligence']);

export function CompilerEntry({inline=false}:{inline?:boolean}={}) {
  const { session, role, portalContexts } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const { theme } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const id = session?.supabaseSession.user.id;
  const eligible = role === 'admin' || role === 'principal';
  const contextId = portalContexts?.activeContextId;
  const key = id && eligible ? `${id}/${contextId ?? ''}` : null;
  const [availableFor, setAvailableFor] = useState<string | null>(null);
  const onEntryScreen = entryPaths.has(pathname);

  useEffect(() => {
    if (!key || !id || !onEntryScreen) return;
    let active = true;
    void compilerClient(id).then(client => client.capabilities()).then(({ intents }) => {
      if (active) setAvailableFor(intents.length ? key : null);
    }).catch(() => { if (active) setAvailableFor(null); });
    return () => { active = false; };
  }, [id, key, onEntryScreen]);

  if ((pathname === '/admin/dashboard' && !inline) || !onEntryScreen || !key || availableFor !== key) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Open SchoolIMS Copilot" onPress={() => router.push(copilotRoute)}
      style={({ pressed }) => ({
        position: inline ? 'relative' : 'absolute', right: inline ? 0 : theme.spacing.lg, bottom: inline ? 0 : bottom + theme.spacing.md, alignSelf:'flex-start',
        minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg, backgroundColor: theme.colors.surface,
        borderWidth: 1, borderColor: theme.colors.primary, borderRadius: theme.shape.borderRadiusFull,
        opacity: pressed ? 0.75 : 1, zIndex: 8, ...theme.shadows.sm,
      })}>
      <Ionicons name="chatbox-ellipses-outline" size={20} color={theme.colors.textStrong} />
      <Text style={{ color: theme.colors.textStrong, fontWeight: '700' }}>Copilot</Text>
    </Pressable>
  );
}
