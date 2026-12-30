import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { AppTourHeaderButton, TourTarget } from '../../../features/app-tour';
import { useAuth } from '../../../hooks/useAuth';
import { usePermissions } from '../../../hooks/usePermissions';
import { useAccountsWebChrome } from '../../../contexts/AccountsWebChromeContext';
import { ACCOUNTS_SIDEBAR_NAV, useAccountsLogout } from '../../AccountsWebSidebar';
import { useCampus } from '../../admin-dashboard/campus/useCampus';
import { campusColors } from './model';

type Tool = { title: string; route: string; description: string; icon: string };
type Props = {
  tools: Tool[];
  unread: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  home: () => void;
  refresh: () => void;
  children: React.ReactNode;
};
type Icon = keyof typeof Ionicons.glyphMap;
export default function CampusHeader({ tools, unread, open, setOpen, home, refresh, children }: Props) {
  const router = useRouter();
  const { user, role } = useAuth();
  const logout = useAccountsLogout();
  const { hasPermission } = usePermissions();
  const { pendingEnrollmentsBadge } = useAccountsWebChrome();
  const { name, logo, dark } = useCampus();
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 980 && fontScale < 1.4;
  const colors = campusColors(dark);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [query, setQuery] = useState('');
  const [autoFocus, setAutoFocus] = useState(false);
  const [school, setSchool] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  React.useEffect(() => {
    if (!open) {
      setQuery('');
      setAutoFocus(false);
      setSchool(false);
    }
  }, [open]);
  React.useEffect(() => {
    setLogoFailed(false);
  }, [name]);
  const admin = role === 'admin' || role === 'principal';
  const settings = admin ? '/admin/settings' : '/accounts/settings';
  const go = (route: string) => {
    close();
    router.push(route as never);
  };
  function close() {
    setOpen(false);
  }
  const items: Tool[] = [
    ...tools,
    ...ACCOUNTS_SIDEBAR_NAV.filter(
      (item) =>
        item.route !== '/accounts/dashboard' &&
        (!item.permission || hasPermission(item.permission)) &&
        !tools.some((tool) => tool.route === item.route) &&
        (item.route !== '/accounts/fees' || hasPermission('fees.view')),
    ).map((item) => ({
      title: item.title,
      route: item.route,
      description: item.category || '',
      icon: item.icon,
    })),
    {
      title: 'Settings',
      route: settings,
      description: 'Account, preferences, support and logout',
      icon: 'settings-outline',
    },
    {
      title: 'Account settings',
      route: '/accounts/settings',
      description: 'Support and logout',
      icon: 'person-circle-outline',
    },
  ].filter((item, index, all) => all.findIndex((t) => t.route === item.route) === index);
  const showLogout = !query || 'log out logout sign out'.includes(query.toLowerCase().trim());
  const visible = items.filter((item) =>
    (item.title + ' ' + item.description + ' ' + item.route)
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  const iconButton = (icon: Icon, label: string, press: () => void, badge = 0) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={press}
      style={({ pressed }) => [s.icon, pressed && s.pressed]}
    >
      <Ionicons name={icon} size={23} color={colors.ink} />
      {badge > 0 && <View style={s.dot} />}
    </Pressable>
  );
  const textButton = (label: string, press: () => void, selected = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={press}
      style={({ pressed }) => [
        s.nav,
        { borderBottomColor: selected ? colors.accent : 'transparent' },
        pressed && s.pressed,
      ]}
    >
      <Text style={[s.title, { color: colors.ink }]}>{label}</Text>
    </Pressable>
  );
  const initials = (user?.displayName || 'Accountant')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
  const ink = { color: colors.ink };
  const showSchool = () => {
    setSchool(true);
    setOpen(true);
  };
  return (
    <TourTarget id="screen.accounts-dashboard.overview">
      <View style={{ backgroundColor: colors.paper }}>
        <TourTarget id="accounts.navigation" native>
          <View
            style={[
              s.header,
              {
                backgroundColor: colors.paper,
                borderColor: colors.border,
                paddingHorizontal: wide ? 24 : 10,
                minHeight: wide ? 68 : 58,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="School stories and account switching"
              onPress={showSchool}
              style={s.brand}
            >
              {logo && !logoFailed ? (
                <Image
                  source={logo}
                  accessibilityIgnoresInvertColors
                  resizeMode="contain"
                  style={{ width: wide ? 41 : 32, height: wide ? 41 : 32 }}
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <Ionicons name="school-outline" size={28} color={colors.accent} />
              )}
              <Text numberOfLines={2} style={[s.school, ink, { fontSize: wide ? 20 : 16 }]}>
                {name || 'SchoolIMS'}
              </Text>
            </Pressable>
            {wide && (
              <View style={s.tabs}>
                {textButton('Classes', home, true)}
                {textButton('Receipts', () => go('/accounts/receipts'))}
                {hasPermission('expenses.view') && textButton('Expenses', () => go('/accounts/expenses'))}
                {textButton('All tools', () => setOpen(true))}
              </View>
            )}
            {wide &&
              iconButton('search-outline', 'Search tools', () => {
                setAutoFocus(true);
                setOpen(true);
              })}
            {wide && <AppTourHeaderButton color={colors.ink} />}
            {iconButton(
              'notifications-outline',
              'Notifications',
              () => go(admin ? '/admin/notifications' : '/notifications'),
              unread,
            )}
            {!wide && iconButton('grid-outline', 'All tools', () => setOpen(true), pendingEnrollmentsBadge)}
            {wide && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Settings"
                onPress={() => go(settings)}
                onLongPress={showSchool}
                style={[s.avatar, { backgroundColor: colors.map }]}
              >
                <Text style={[s.title, ink]}>{initials}</Text>
              </Pressable>
            )}
          </View>
        </TourTarget>
        {open && (
          <Modal transparent onRequestClose={close} animationType={reduced ? 'none' : 'fade'}>
            <View style={[s.backdrop, { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 14 }]}>
              <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Dismiss" onPress={close} />
              <View style={[s.dialog, { backgroundColor: colors.paper, maxWidth: school ? 760 : 570 }]}>
                <View style={s.line}>
                  <Text style={[s.school, ink, { fontSize: 22 }]}>
                    {school ? 'School updates' : 'All tools'}
                  </Text>
                  {iconButton('close-outline', 'Close', close)}
                </View>
                {!school && (
                  <TextInput
                    accessibilityLabel="Search all tools"
                    autoFocus={autoFocus}
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search fees, payroll, people…"
                    placeholderTextColor={colors.faint}
                    style={[s.input, ink, { backgroundColor: colors.map }]}
                    autoCorrect={false}
                  />
                )}
                <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                  {school ? (
                    <>
                      {children}
                      <Pressable
                        style={s.tool}
                        accessibilityRole="button"
                        onPress={() => go('/accounts/updates')}
                      >
                        <Text style={[s.title, ink]}>Updates{unread ? ' · ' + unread : ''} ↗</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" onPress={() => go(settings)} style={s.tool}>
                        <Text style={[s.title, ink]}>Settings ↗</Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      {!query && (
                        <View style={[s.line, { flexWrap: 'wrap' }]}>
                          {textButton('Classes', () => {
                            close();
                            home();
                          })}
                          {textButton('School stories', showSchool)}
                          {iconButton('refresh-outline', 'Refresh dashboard', () => {
                            close();
                            refresh();
                          })}
                        </View>
                      )}
                      {visible.map((item) => (
                        <Pressable
                          key={item.route}
                          accessibilityRole="button"
                          accessibilityLabel={item.title}
                          onPress={() => go(item.route)}
                          style={({ pressed }) => [
                            s.tool,
                            {
                              borderColor: colors.border,
                              backgroundColor: pressed ? colors.tint : colors.paper,
                            },
                          ]}
                        >
                          <Ionicons name={item.icon as Icon} size={21} color={colors.accent} />
                          <View style={{ flex: 1 }}>
                            <Text style={[s.title, ink]}>{item.title}</Text>
                            <Text style={{ fontSize: 13, color: colors.faint }}>{item.description}</Text>
                          </View>
                          {item.route === '/accounts/pending-enrollments' && !!pendingEnrollmentsBadge && (
                            <Text style={ink}>{pendingEnrollmentsBadge}</Text>
                          )}
                          <Ionicons name="chevron-forward" size={17} color={colors.faint} />
                        </Pressable>
                      ))}
                      {showLogout && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Logout"
                          style={[s.tool, { borderColor: colors.border }]}
                          onPress={() => {
                            close();
                            void logout();
                          }}
                        >
                          <Ionicons name="log-out-outline" size={21} color={colors.accent} />
                          <Text style={[s.title, ink]}>Log out</Text>
                        </Pressable>
                      )}
                      {!visible.length && !showLogout && (
                        <Text style={[s.empty, ink]}>No matching tools</Text>
                      )}
                    </>
                  )}
                </ScrollView>
              </View>
            </View>
          </Modal>
        )}
      </View>
    </TourTarget>
  );
}
const s = StyleSheet.create({
  header: { flexDirection: 'row', borderBottomWidth: 1, alignItems: 'center' },
  tabs: { flexDirection: 'row', alignSelf: 'stretch', gap: 16, marginHorizontal: 14 },
  brand: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 9, alignItems: 'center' },
  school: { flexShrink: 1, fontWeight: '700', letterSpacing: -0.45 },
  title: { fontSize: 15, fontWeight: '600' },
  nav: { justifyContent: 'center', paddingHorizontal: 4, minHeight: 46, borderBottomWidth: 3 },
  icon: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    marginLeft: 7,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 6,
    backgroundColor: '#df3b20',
    position: 'absolute',
    top: 8,
    right: 8,
  },
  backdrop: {
    flex: 1,
    backgroundColor: '#18161666',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  dialog: { width: '100%', maxHeight: '94%', borderRadius: 18, padding: 16 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  input: { fontSize: 16, paddingHorizontal: 14, minHeight: 46, borderRadius: 10, marginVertical: 8 },
  tool: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  empty: { paddingVertical: 28, textAlign: 'center' },
  pressed: { opacity: 0.55 },
});
