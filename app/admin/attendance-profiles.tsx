import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../src/hooks/useAuth';
import { useTheme } from '../../src/hooks/useTheme';
import { api } from '../../src/services/apiClient';
import { useRouter } from 'expo-router';
import AttendanceActionButton from '../../src/components/attendance/AttendanceActionButton';

interface Candidate { id: string; display_name: string }
export default function AttendanceProfiles() {
  const { user } = useAuth(); const { theme } = useTheme(); const router = useRouter();
  const [rows, setRows] = useState<Candidate[]>([]); const [cursor, setCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<Candidate | null>(null); const [code, setCode] = useState(''); const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const admin = user?.role.code === 'admin';
  const load = async (after?: string) => {
    setBusy(true); setError('');
    try { const data = await api.get<{ candidates: Candidate[]; next_cursor: string | null }>('/staff/profile-completion', after ? { after } : undefined);
      setRows(previous => after ? [...previous, ...data.candidates] : data.candidates); setCursor(data.next_cursor);
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  useEffect(() => { if (admin) void load(); }, [admin, user?.schoolId]);
  const text = { color: theme.colors.textPrimary, fontSize: theme.typography.fontSizeMD };
  const input = { ...text, minHeight: 48, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.shape.borderRadiusMD, padding: theme.spacing.md };
  if (!admin) return <View style={{ padding: theme.spacing.lg }}><Text style={text}>Only administrators can complete staff profiles.</Text></View>;
  const save = async () => {
    if (busy || !selected) return; setBusy(true); setError(''); setSuccess('');
    try { await api.post(`/staff/profile-completion/${selected.id}`, { staff_code: code, joining_date: date });
      setSelected(null); setCode(''); setDate(''); setSuccess('Staff profile completed. The existing account and roles were preserved.'); await load();
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return <View style={{ flex: 1, backgroundColor: theme.colors.background, padding: theme.spacing.lg, gap: theme.spacing.md }}>
    <Pressable onPress={() => router.back()} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={text}>‹ Back</Text></Pressable>
    <Text style={{ ...text, fontSize: theme.typography.fontSizeXXL, fontWeight: '700' }}>Complete staff profiles</Text>
    <Text style={text}>Choose an existing school account. Enter its real staff code and joining date.</Text>
    {Boolean(error) && <Text accessibilityLiveRegion="polite" style={{ ...text, color: theme.colors.danger }}>{error}</Text>}
    {Boolean(success) && <Text accessibilityLiveRegion="polite" style={{ ...text, color: theme.colors.success }}>{success}</Text>}
    {selected && <View style={{ gap: theme.spacing.md }}><Text style={text}>{selected.display_name}</Text>
      <TextInput accessibilityLabel="Staff code" value={code} onChangeText={setCode} maxLength={30} placeholder="Staff code" placeholderTextColor={theme.colors.textMuted} style={input} />
      <TextInput accessibilityLabel="Joining date in YYYY-MM-DD format" value={date} onChangeText={setDate} maxLength={10} placeholder="Joining date · YYYY-MM-DD" placeholderTextColor={theme.colors.textMuted} style={input} />
      <AttendanceActionButton label="Complete profile" onPress={() => { void save(); }} disabled={!code.trim() || !date.trim()} loading={busy} />
    </View>}
    {busy && <ActivityIndicator color={theme.colors.primary} />}
    <FlatList data={rows} keyExtractor={row => row.id} renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => { setSelected(item); setError(''); }} style={{ minHeight: 56, padding: theme.spacing.md, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}><Text style={text}>{item.display_name}</Text></Pressable>}
      ListEmptyComponent={!busy ? <Text style={text}>No eligible accounts need a staff profile.</Text> : null}
      ListFooterComponent={<Pressable accessibilityRole="button" disabled={busy} onPress={() => { void load(cursor || undefined); }} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={text}>{cursor ? 'Load more' : 'Refresh accounts'}</Text></Pressable>} />
  </View>;
}
