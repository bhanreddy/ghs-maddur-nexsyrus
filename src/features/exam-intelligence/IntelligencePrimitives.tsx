import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInputProps, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AppTextInput from '../../components/AppTextInput';
import { useTheme } from '../../hooks/useTheme';
import { useWorkspaceLayout } from './ResponsiveLayout';
import { intelligenceColors as C, intelligenceTheme } from './palette';
export const fmt = (value: number | null | undefined, suffix = '') => value == null ? '—' : `${value.toLocaleString(undefined, {
  maximumFractionDigits: 1
})}${suffix}`;
type Icon = keyof typeof Ionicons.glyphMap;
export function IntelligenceInput(props: TextInputProps) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark);
  return <AppTextInput {...props} placeholderTextColor={props.placeholderTextColor || t.muted} style={[{
    backgroundColor: t.inset,
    borderColor: t.border,
    color: t.text,
    borderRadius: 12
  }, props.style]} />;
}
export function Picker({
  label,
  value,
  options,
  onChange
}: {
  label: string;
  value?: string;
  options: {
    id: string;
    label: string;
  }[];
  onChange: (id: string) => void;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout(),
    [open, setOpen] = useState(false),
    [query, setQuery] = useState('');
  const match = useMemo(() => options.filter(o => o.label.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [options, query]);
  const icons: Record<string, Icon> = {
    'Academic year': 'calendar-outline',
    'Examination type': 'albums-outline',
    Examination: 'document-text-outline',
    'Class & section': 'people-outline',
    'Subject detail': 'book-outline'
  };
  return <><Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${options.find(o => o.id === value)?.label || 'Select'}`} onPress={() => {
      setQuery('');
      setOpen(true);
    }} style={({
      pressed
    }) => ({
      minHeight: layout.phone ? 60 : 64,
      minWidth: 0,
      flexGrow: 1,
      flexBasis: layout.phone ? 120 : 145,
      padding: 12,
      borderWidth: 1,
      borderColor: open ? C.violet : t.border,
      borderRadius: 14,
      backgroundColor: t.surface,
      opacity: pressed ? .8 : 1,
      gap: 6
    })}>
    <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5
      }}><Ionicons name={icons[label] || 'options-outline'} color={t.accent} size={12} /><Text style={{
          fontSize: 10,
          color: t.muted,
          fontWeight: '600'
        }}>{label}</Text></View>
    <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8
      }}><Text numberOfLines={1} style={{
          color: t.text,
          fontSize: 13,
          fontWeight: '700',
          flex: 1
        }}>{options.find(o => o.id === value)?.label || 'Select'}</Text><Ionicons name="chevron-down" color={t.accent} size={13} /></View>
  </Pressable><Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}><View style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(20,18,47,.6)',
        padding: 20
      }}><View accessibilityViewIsModal style={{
          width: '100%',
          maxWidth: 520,
          maxHeight: '80%',
          backgroundColor: t.surface,
          padding: 22,
          borderRadius: 22,
          gap: 12,
          borderWidth: 1,
          borderColor: t.border
        }}>
    <Text accessibilityRole="header" style={{
            fontSize: 21,
            fontWeight: '800',
            color: t.text
          }}>{label}</Text><IntelligenceInput accessibilityLabel={`Search ${label}`} value={query} onChangeText={setQuery} placeholder="Search options" style={{
            color: t.text,
            minHeight: 48
          }} autoFocus />
    <FlatList data={match} keyExtractor={o => o.id} keyboardShouldPersistTaps="handled" initialNumToRender={15} renderItem={({
            item
          }) => <Pressable accessibilityRole="button" accessibilityState={{
            selected: item.id === value
          }} onPress={() => {
            onChange(item.id);
            setOpen(false);
          }} style={{
            minHeight: 48,
            padding: 12,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderColor: t.border,
            borderRadius: 10,
            backgroundColor: item.id === value ? t.violetTint : t.surface,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10
          }}><Text style={{
              color: t.text,
              fontWeight: item.id === value ? '800' : '400',
              flex: 1
            }}>{item.label}</Text>{item.id === value && <Ionicons name="checkmark-circle" color={t.accent} size={19} />}</Pressable>} ListEmptyComponent={<Text style={{
            color: t.muted,
            padding: 12
          }}>No matching options</Text>} /><Action label="Close" onPress={() => setOpen(false)} />
  </View></View></Modal></>;
}
export function Action({
  label,
  onPress,
  disabled = false,
  selected = false,
  icon,
  tone = 'violet',
  inverse = false,
  iconOnly = false,
  compact = false
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  icon?: Icon;
  tone?: keyof typeof C;
  inverse?: boolean;
  iconOnly?: boolean;
  compact?: boolean;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    ink = inverse || selected ? '#FFFFFF' : isDark ? '#DDD3FF' : C[tone];
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{
    disabled,
    selected
  }} disabled={disabled} onPress={onPress} style={({
    pressed
  }) => ({
    minHeight: 44,
    maxWidth: '100%',
    flexShrink: 1,
    paddingHorizontal: iconOnly ? 0 : compact ? 10 : 14,
    width: iconOnly ? 44 : undefined,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: inverse ? '#FFFFFF45' : selected ? C[tone] : t.border,
    backgroundColor: inverse ? '#FFFFFF18' : selected ? C[tone] : t.inset,
    opacity: disabled ? .45 : pressed ? .75 : 1,
    justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7
  })}>{icon && <Ionicons name={icon} size={16} color={ink} />}{!iconOnly && <Text style={{
      color: ink,
      fontSize: compact ? 11 : 12,
      fontWeight: '700',
      flexShrink: 1
    }}>{label}</Text>}</Pressable>;
}
export function Section({
  title,
  description,
  children,
  tone = 'violet',
  eyebrow,
  accessory
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  tone?: 'violet' | 'teal' | 'coral' | 'amber';
  eyebrow?: string;
  accessory?: React.ReactNode;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout();
  const icon: Record<string, Icon> = {
    violet: 'analytics-outline',
    teal: 'pulse-outline',
    coral: 'stats-chart-outline',
    amber: 'bulb-outline'
  };
  return <View style={{
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: layout.phone ? 17 : 22,
    overflow: 'hidden',
    shadowColor: '#454174',
    shadowOffset: {
      width: 0,
      height: 5
    },
    shadowOpacity: isDark ? 0 : .04,
    shadowRadius: 18
  }}>
    <LinearGradient colors={[C[tone], tone === 'violet' ? '#A189ED' : tone === 'teal' ? '#76C8BC' : tone === 'coral' ? '#EAA68D' : '#EBC571']} start={{
      x: 0,
      y: 0
    }} end={{
      x: 1,
      y: 0
    }} style={{
      height: 3
    }} />
    <View style={{
      padding: layout.phone ? 14 : layout.tablet ? 18 : 20,
      gap: layout.phone ? 12 : 15
    }}><View style={{
        flexDirection: 'row',
        gap: 11,
        alignItems: 'center'
      }}><View style={{
          width: 36,
          height: 36,
          borderRadius: 11,
          backgroundColor: t[`${tone}Tint`],
          alignItems: 'center',
          justifyContent: 'center'
        }}><Ionicons name={icon[tone]} color={isDark ? '#DDD3FF' : C[tone]} size={19} /></View><View style={{
          flex: 1,
          minWidth: 0,
          gap: 4
        }}>{eyebrow && <Text style={{
            fontSize: 9,
            letterSpacing: 1.4,
            color: t.muted,
            fontWeight: '700'
          }}>{eyebrow}</Text>}<Text accessibilityRole="header" style={{
            fontSize: layout.phone ? 17 : 18,
            fontWeight: '800',
            color: t.text,
            letterSpacing: -.4
          }}>{title}</Text></View>{accessory}</View>{description && <Text style={{
        fontSize: 12,
        lineHeight: 19,
        color: t.muted
      }}>{description}</Text>}{children}</View>
  </View>;
}
