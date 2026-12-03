import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { dashboardData } from '../../components/admin-dashboard/DashboardInteractions';
import { accountsPalette } from '../../styles/clayTokens';

const SWEEPS = {
  lavender: { light: '#ECE0F7', dark: '#432953' },
  plum: { light: '#F1E0EE', dark: '#4B2B48' },
  violet: { light: '#E7DFFA', dark: '#372A55' },
  gold: { light: '#FBECC6', dark: '#4B3822' },
  amber: { light: '#FFEACF', dark: '#523823' },
  mint: { light: '#D8F3E6', dark: '#1F4236' },
  neutral: { light: '#EAE3EF', dark: '#3C2F47' },
  primary: { light: accountsPalette.primary, dark: accountsPalette.primary },
  ink: { light: accountsPalette.ink, dark: '#2E1046' },
  brightGold: { light: '#FFC957', dark: '#FFC957' },
} as const;

export type ExamSweep = keyof typeof SWEEPS;

export const examSweep = (sweep: ExamSweep) => dashboardData({ examSweep: sweep });

const sweepRules = Object.entries(SWEEPS).map(([name, colors]) =>
  `[data-exam-sweep="${name}"] { --exam-fill: ${colors.light}; --exam-night-fill: ${colors.dark}; }`
).join('\n');

const hoverCss = `
  ${sweepRules}
  [data-exam-sweep] {
    isolation: isolate;
    overflow: hidden;
  }
  [data-exam-sweep]::before {
    position: absolute;
    inset: 0;
    z-index: -1;
    content: "";
    pointer-events: none;
    background: var(--exam-fill);
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 260ms cubic-bezier(.22,.72,.22,1);
  }
  [data-exam-theme="dark"] [data-exam-sweep]::before {
    background: var(--exam-night-fill);
  }
  [data-exam-sweep]:focus-visible, [data-exam-open]:focus-visible {
    outline: 2px solid ${accountsPalette.accent};
    outline-offset: -3px;
  }
  @media (hover: hover) and (pointer: fine) {
    [data-exam-sweep]:not([aria-disabled="true"]):hover::before {
      transform: scaleX(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    [data-exam-sweep]::before { transition: none; }
  }
`;

export function ExamListHoverStyles() {
  return Platform.OS === 'web' ? <style>{hoverCss}</style> : null;
}

export const examListTheme = (isDark: boolean) =>
  dashboardData({ examTheme: isDark ? 'dark' : 'light' });

export const examOpenTarget = dashboardData({ examOpen: 'true' });

export const examStatusPalette = {
  live: { light: { fg: '#146447', bg: '#E5F6EC', edge: '#9CCEB4' }, dark: { fg: '#83E3B6', bg: '#203D32', edge: '#477763' } },
  draft: { light: { fg: '#8C420D', bg: '#FFF2DA', edge: '#E2BD7D' }, dark: { fg: '#FFD297', bg: '#442F22', edge: '#8D653A' } },
  ready: { light: { fg: accountsPalette.plum, bg: '#F2E8FA', edge: '#D3BAE7' }, dark: { fg: '#E6CAFC', bg: '#3B254D', edge: '#83619D' } },
  neutral: { light: { fg: accountsPalette.muted, bg: '#F0ECF3', edge: '#D7CBDD' }, dark: { fg: '#D8CBE1', bg: '#342C3E', edge: '#6D5C7A' } },
} as const;

export function getExamListStyles(isDark: boolean) {
  const panel = isDark ? accountsPalette.nightPanel : '#FFFFFF';
  const border = isDark ? accountsPalette.nightBorder : accountsPalette.border;
  const strong = isDark ? '#F8F4FB' : '#22162D';
  const muted = isDark ? accountsPalette.nightMuted : accountsPalette.muted;
  const accent = isDark ? '#DEC2F7' : accountsPalette.plum;
  const detailPanel = isDark ? '#2B2333' : '#FBF8FD';
  const purpleOutline = isDark ? '#8565A0' : '#D5BEE7';

  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: isDark ? accountsPalette.nightCanvas : accountsPalette.canvas },
    listContent: {
      width: '100%',
      maxWidth: 1440,
      alignSelf: 'center',
      paddingHorizontal: 12,
      paddingTop: 10,
      paddingBottom: 32,
    },
    roomyContent: { paddingHorizontal: 20, paddingTop: 14 },
    listHeader: { gap: 8, marginBottom: 9 },
    hero: {
      backgroundColor: accountsPalette.ink,
      borderRadius: 14,
      borderBottomWidth: 2,
      borderBottomColor: accountsPalette.accent,
      gap: 10,
      padding: 10,
    },
    heroWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
    heroMain: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
    heroIcon: {
      width: 38, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
      backgroundColor: '#5B357A', borderWidth: 1, borderColor: '#87679F', flexShrink: 0,
    },
    heroTitle: { color: '#FFFFFF', fontSize: 20, lineHeight: 25, fontWeight: '800', letterSpacing: -0.35, flexShrink: 1 },
    headerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    heroAction: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
      minHeight: 42, maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1,
    },
    signatureButton: { backgroundColor: accountsPalette.plum, borderColor: '#A683BC' },
    signatureText: { flexShrink: 1, color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    newButton: { backgroundColor: accountsPalette.gold, borderColor: accountsPalette.gold },
    newText: { flexShrink: 1, color: accountsPalette.ink, fontSize: 12, fontWeight: '800' },
    filterRow: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, padding: 6,
      borderWidth: 1, borderColor: border, borderRadius: 12, backgroundColor: panel,
    },
    filterChip: {
      flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, paddingVertical: 4,
      minHeight: 36, maxWidth: '100%', borderRadius: 8, borderWidth: 1, borderColor: border, backgroundColor: detailPanel,
    },
    filterActive: { backgroundColor: accountsPalette.plum, borderColor: isDark ? '#BD97D5' : accountsPalette.plum },
    filterText: { flexShrink: 1, fontSize: 12, fontWeight: '700', color: strong },
    filterActiveText: { color: '#FFFFFF' },
    filterCount: {
      minWidth: 20, paddingHorizontal: 4, paddingVertical: 1, textAlign: 'center',
      fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'], borderRadius: 5,
      backgroundColor: isDark ? '#463652' : '#EDE4F5', color: accent, overflow: 'hidden',
    },
    filterActiveCount: { backgroundColor: accountsPalette.gold, color: accountsPalette.ink },
    columns: { flexDirection: 'row', paddingLeft: 3 },
    columnLabel: { color: muted, fontSize: 11, fontWeight: '800', paddingHorizontal: 10 },
    scheduleColumn: { flex: 1.22 },
    resultColumn: { flex: 1 },
    card: {
      backgroundColor: panel, borderColor: border, borderWidth: 1, borderLeftWidth: 3,
      borderRadius: 12, marginBottom: 7, overflow: 'hidden',
    },
    cardWide: { flexDirection: 'row', alignItems: 'stretch' },
    main: {
      flexDirection: 'row', alignItems: 'center', minWidth: 0, gap: 6, paddingRight: 8,
    },
    mainWide: { flex: 1.22, paddingRight: 9 },
    open: {
      flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center',
      gap: 8, paddingVertical: 9, paddingLeft: 8, borderRadius: 8,
    },
    openCompact: { gap: 6, paddingVertical: 7 },
    openCopy: { flex: 1, minWidth: 0, gap: 3 },
    titleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center' },
    title: { flexShrink: 1, minWidth: 0, color: strong, fontSize: 15, fontWeight: '800', letterSpacing: -0.15 },
    metadata: { color: muted, fontSize: 12, lineHeight: 17 },
    hint: { color: accent, fontSize: 11, fontWeight: '700', lineHeight: 15 },
    chevron: { color: accent },
    categoryIcon: {
      width: 38, height: 38, borderRadius: 9, flexShrink: 0,
      alignItems: 'center', justifyContent: 'center', borderWidth: 1,
    },
    categoryIconCompact: { width: 32, height: 32, borderRadius: 8 },
    badge: {
      flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 2,
      borderRadius: 6, borderWidth: 1, maxWidth: '100%',
    },
    dot: { width: 5, height: 5, borderRadius: 3 },
    badgeText: { fontSize: 10.5, fontWeight: '800', flexShrink: 1 },
    hallTicket: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 42,
      minWidth: 42, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8, borderWidth: 1,
      backgroundColor: isDark ? '#3B2C22' : '#FFF4D8', borderColor: isDark ? '#8A663A' : '#E0BB70',
    },
    hallTicketText: { fontSize: 11.5, fontWeight: '800', color: isDark ? '#FFE1A3' : '#744208' },
    result: {
      backgroundColor: detailPanel, borderTopWidth: 1, borderColor: border, minWidth: 0,
      flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8,
    },
    resultWide: { flex: 1, borderTopWidth: 0, borderLeftWidth: 1, paddingHorizontal: 9 },
    resultCompact: { paddingVertical: 6 },
    resultCopy: { flex: 1, minWidth: 0, gap: 2 },
    resultIcon: {
      width: 30, height: 30, borderRadius: 7, borderWidth: 1, flexShrink: 0,
      alignItems: 'center', justifyContent: 'center',
    },
    resultTitle: { fontSize: 12, lineHeight: 16, fontWeight: '800' },
    resultSub: { fontSize: 11, lineHeight: 15, color: muted },
    progress: {
      height: 4, borderRadius: 2, backgroundColor: isDark ? '#665771' : '#DED2E7',
      marginTop: 3, overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 2 },
    resultAction: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
      minHeight: 40, maxWidth: '48%', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8,
      backgroundColor: panel, borderWidth: 1, borderColor: purpleOutline,
    },
    resultActionPrimary: { backgroundColor: accountsPalette.plum, borderColor: isDark ? '#A77DC4' : accountsPalette.plum },
    resultActionText: { flexShrink: 1, color: accent, fontSize: 11.5, fontWeight: '800', textAlign: 'center' },
    resultActionTextPrimary: { color: '#FFFFFF' },
    disabled: { opacity: 0.7 },
    empty: {
      alignItems: 'center', gap: 8, padding: 24, paddingVertical: 32,
      borderWidth: 1, borderColor: border, borderRadius: 12, backgroundColor: panel,
    },
    emptyTitle: { color: strong, fontSize: 17, fontWeight: '800', textAlign: 'center' },
    emptyText: { color: muted, fontSize: 13, textAlign: 'center', lineHeight: 19, maxWidth: 360 },
    emptyAction: { backgroundColor: accountsPalette.plum, borderColor: accountsPalette.plum, marginTop: 4 },
  });
}

export type ExamListStyles = ReturnType<typeof getExamListStyles>;
