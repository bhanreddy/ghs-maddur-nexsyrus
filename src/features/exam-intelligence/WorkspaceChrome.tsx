import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../hooks/useTheme';
import { useWorkspaceLayout } from './ResponsiveLayout';
import { Action } from './IntelligencePrimitives';
import { intelligenceTheme } from './palette';
import type { Report } from '../../services/examIntelligenceService';
export function WorkspaceHero({
  busy,
  report,
  onRefresh,
  onLegacy
}: {
  busy: boolean;
  report: Report | null;
  onRefresh: () => void;
  onLegacy: () => void;
}) {
  const layout = useWorkspaceLayout();
  return <LinearGradient colors={['#472A98', '#6541C4', '#4666C9']} start={{
    x: 0,
    y: 0
  }} end={{
    x: 1,
    y: 1
  }} style={{
    borderRadius: layout.phone ? 18 : 22,
    overflow: 'hidden',
    padding: layout.phone ? 16 : 22,
    gap: 12
  }}>
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{
      position: 'absolute',
      width: 300,
      height: 300,
      borderRadius: 150,
      right: -60,
      top: -205,
      borderWidth: 38,
      borderColor: '#B9A3FF20'
    }} />
    <View style={{
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 14,
      flexWrap: 'wrap'
    }}><View style={{
        flex: 1,
        minWidth: 200,
        gap: 7
      }}>
      <Text style={{
          color: '#E7DDFF',
          fontSize: 9,
          fontWeight: '800',
          letterSpacing: 1.4
        }}>ACADEMIC PERFORMANCE CENTRE</Text>
      <Text accessibilityRole="header" style={{
          color: '#FFFFFF',
          fontSize: layout.phone ? 23 : 30,
          lineHeight: layout.phone ? 29 : 36,
          letterSpacing: -.7,
          fontWeight: '800'
        }}>Turn results into progress.</Text>
      {!layout.phone && <Text style={{
          color: '#EEE9FF',
          fontSize: 12,
          lineHeight: 18
        }}>Explore performance. Find patterns. Connect every insight to student support.</Text>}
    </View><View style={{
        flexDirection: 'row',
        gap: 8,
        flexWrap: 'wrap'
      }}><Action label="Refresh" icon="refresh-outline" iconOnly={layout.phone} inverse disabled={busy} onPress={onRefresh} /><Action label="Existing analytics" icon="open-outline" inverse onPress={onLegacy} /></View></View>
    {report && <View style={{
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7
    }}><View style={{
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: report.exam.results_published ? '#8DE1CB' : '#FFE4A1'
      }} /><Text style={{
        color: '#F2EDFF',
        fontSize: 11,
        fontWeight: '600',
        flexShrink: 1
      }}>{report.exam.name} · {report.exam.results_published ? 'Results published' : 'Awaiting publication'}</Text></View>}
  </LinearGradient>;
}
const tabStyle: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  tint: string;
}[] = [{
  icon: 'grid-outline',
  color: '#7047EB',
  tint: '#F0EBFF'
}, {
  icon: 'bar-chart-outline',
  color: '#4361D9',
  tint: '#EBF0FF'
}, {
  icon: 'git-compare-outline',
  color: '#08737E',
  tint: '#E5F5F3'
}, {
  icon: 'ribbon-outline',
  color: '#925805',
  tint: '#FFF5DF'
}, {
  icon: 'person-circle-outline',
  color: '#B33B8D',
  tint: '#FAEAF6'
}, {
  icon: 'apps-outline',
  color: '#08725C',
  tint: '#E4F5EE'
}, {
  icon: 'heart-outline',
  color: '#B44259',
  tint: '#FFF0F2'
}, {
  icon: 'documents-outline',
  color: '#66519D',
  tint: '#EFEAF8'
}];
export function WorkspaceTabs({
  tabs,
  selected,
  onSelect
}: {
  tabs: readonly string[];
  selected: string;
  onSelect: (tab: string) => void;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout(),
    [open, setOpen] = useState(false);
  const choice = tabStyle[Math.max(0, tabs.indexOf(selected)) % tabStyle.length];
  return <View accessibilityLabel="Analysis workspaces" style={{
    gap: 8
  }}>
    {layout.phone && <Pressable accessibilityRole="button" accessibilityLabel="Choose analysis workspace" accessibilityState={{
      expanded: open
    }} onPress={() => setOpen(v => !v)} style={{
      minHeight: 48,
      borderRadius: 12,
      paddingHorizontal: 14,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10
    }}><Ionicons name={choice.icon} color={isDark ? t.accent : choice.color} size={19} /><Text style={{
        color: t.text,
        fontWeight: '800',
        fontSize: 13,
        flex: 1
      }}>{selected}</Text><Text style={{
        color: t.muted,
        fontSize: 10
      }}>{tabs.length} views</Text><Ionicons name={open ? 'chevron-up' : 'chevron-down'} color={t.accent} size={15} /></Pressable>}
    {(!layout.phone || open) && <View style={{
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8
    }}>{tabs.map((tab, i) => {
        const active = selected === tab,
          darkInk = ['#CBB7FF', '#AEBEFF', '#85D8D2', '#F1D29B', '#F0B0DE', '#9DDBBF', '#F2B1BE', '#D4C1F0'][i % 8],
          style = tabStyle[i % tabStyle.length];
        return <Pressable key={tab} accessibilityRole="tab" accessibilityLabel={tab} accessibilityState={{
          selected: active
        }} onPress={() => {
          onSelect(tab);
          setOpen(false);
        }} style={({
          pressed
        }) => ({
          minHeight: 46,
          paddingHorizontal: layout.phone ? 11 : 14,
          paddingVertical: 10,
          borderRadius: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          flexBasis: layout.phone ? '47%' : undefined,
          flexGrow: layout.phone ? 1 : 0,
          flexShrink: 1,
          backgroundColor: active ? style.color : isDark ? t.surface : style.tint,
          borderWidth: 1,
          borderColor: active ? style.color : isDark ? t.border : 'transparent',
          opacity: pressed ? .75 : 1
        })}><Ionicons name={style.icon} size={17} color={active ? '#FFFFFF' : isDark ? darkInk : style.color} /><Text style={{
            flexShrink: 1,
            fontSize: 12,
            color: active ? '#FFFFFF' : isDark ? darkInk : style.color,
            fontWeight: active ? '800' : '600'
          }}>{tab}</Text></Pressable>;
      })}</View>}
  </View>;
}
export function ScopeNotice({
  onConfigure
}: {
  onConfigure: () => void;
}) {
  const {
      isDark
    } = useTheme(),
    t = intelligenceTheme(isDark),
    layout = useWorkspaceLayout(),
    [open, setOpen] = useState(false);
  return <View style={{
    borderRadius: 12,
    backgroundColor: t.amberTint,
    borderWidth: 1,
    borderColor: isDark ? '#6F5834' : '#F0DDB4',
    paddingHorizontal: 12,
    paddingVertical: layout.phone ? 5 : 9,
    gap: 8
  }}>
    <View style={{
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      flexWrap: 'wrap'
    }}><Pressable accessibilityRole="button" accessibilityLabel="About overall eligibility" accessibilityState={{
        expanded: open
      }} onPress={() => setOpen(v => !v)} style={{
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
        minWidth: 160
      }}><Ionicons name="information-circle-outline" size={19} color={isDark ? '#F4CF86' : '#94600B'} /><Text style={{
          flex: 1,
          color: isDark ? '#F4CF86' : '#79510C',
          fontSize: 11,
          fontWeight: '700'
        }}>Subject insights are ready. Overall totals need eligibility confirmation.</Text><Ionicons name={open ? 'chevron-up' : 'chevron-down'} color={isDark ? '#F4CF86' : '#94600B'} size={12} /></Pressable>{!layout.phone && <Action label="Review eligibility" icon="arrow-forward-outline" tone="amber" onPress={onConfigure} />}</View>
    {open && <View style={{
      gap: 8,
      paddingBottom: 5
    }}><Text style={{
        fontSize: 11,
        lineHeight: 17,
        color: isDark ? '#D3C4AA' : '#7D6742'
      }}>Confirm required subjects to unlock overall totals and all-subject pass rates. Subject graphs remain available.</Text>{layout.phone && <Action label="Review eligibility" tone="amber" onPress={onConfigure} />}</View>}
  </View>;
}
