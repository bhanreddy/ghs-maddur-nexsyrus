export const attendancePalette = {
  light: {
    present: { ink: '#15803D', bg: '#F0FDF4', symbol: '✓' }, absent: { ink: '#B91C1C', bg: '#FEF2F2', symbol: '×' },
    half_day: { ink: '#92400E', bg: '#FFFBEB', symbol: '◐' }, late: { ink: '#92400E', bg: '#FFFBEB', symbol: '◷' },
    NOT_MARKED: { ink: '#475569', bg: '#F1F5F9', symbol: '◷' }, HOLIDAY: { ink: '#7E22CE', bg: '#FAF5FF', symbol: '◇' },
    EXAM: { ink: '#1D4ED8', bg: '#EFF6FF', symbol: '▣' }, SCHOOL_EVENT: { ink: '#0F766E', bg: '#F0FDFA', symbol: '◆' },
    UPCOMING: { ink: '#64748B', bg: '#F8FAFC', symbol: '·' }, UNAVAILABLE: { ink: '#64748B', bg: '#F8FAFC', symbol: '—' },
    action: '#4F46E5', actionBg: '#EEF2FF', surface: '#FFFFFF', base: '#F6F5FA', text: '#1E293B', secondary: '#475569', border: '#CBD5E1',
  },
  dark: {
    present: { ink: '#86EFAC', bg: '#142A21', symbol: '✓' }, absent: { ink: '#FCA5A5', bg: '#351D28', symbol: '×' },
    half_day: { ink: '#FCD34D', bg: '#302719', symbol: '◐' }, late: { ink: '#FCD34D', bg: '#302719', symbol: '◷' },
    NOT_MARKED: { ink: '#CBD5E1', bg: '#252E3E', symbol: '◷' }, HOLIDAY: { ink: '#D8B4FE', bg: '#2D2144', symbol: '◇' },
    EXAM: { ink: '#93C5FD', bg: '#192D48', symbol: '▣' }, SCHOOL_EVENT: { ink: '#5EEAD4', bg: '#17332F', symbol: '◆' },
    UPCOMING: { ink: '#A5B4C8', bg: '#1A2233', symbol: '·' }, UNAVAILABLE: { ink: '#A5B4C8', bg: '#1A2233', symbol: '—' },
    action: '#A5B4FC', actionBg: '#292748', surface: '#192133', base: '#101626', text: '#F1F5F9', secondary: '#CBD5E1', border: '#53637A',
  },
} as const;
export const getAttendancePalette = (dark: boolean) => attendancePalette[dark ? 'dark' : 'light'];
export type AttendancePalette = ReturnType<typeof getAttendancePalette>;
