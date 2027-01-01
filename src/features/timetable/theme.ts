export const sidebarWidth = 284;
export const workspaceGutter = 14;

// ─── Raw Palette (private — never referenced directly in JSX/styles) ───────────
const PALETTE = {
  indigo: {
    50: '#EEF2FF', 100: '#E0E7FF', 200: '#C7D2FE', 300: '#A5B4FC',
    400: '#818CF8', 500: '#6366F1', 600: '#4F46E5', 700: '#4338CA', 900: '#1E1B4B',
  },
  amber: {
    50: '#FFFBEB', 100: '#FEF3C7', 200: '#FDE68A', 300: '#FCD34D', 400: '#FBBF24',
    500: '#F59E0B', 600: '#D97706', 700: '#B45309', 800: '#92400E', 900: '#78350F',
  },
  emerald: {
    50: '#ECFDF5', 100: '#D1FAE5', 400: '#34D399', 500: '#10B981', 600: '#059669', 700: '#047857',
  },
  slate: {
    50: '#F8FAFC', 100: '#F1F5F9', 200: '#E2E8F0', 300: '#CBD5E1', 400: '#94A3B8',
    500: '#64748B', 600: '#475569', 700: '#334155', 800: '#1E293B', 900: '#0F172A',
  },
  red: { 50: '#FEF2F2', 100: '#FEE2E2', 400: '#F87171', 500: '#EF4444', 600: '#DC2626' },
};

// ─── Semantic Theme Tokens ─────────────────────────────────────────────────────
export type Tokens = ReturnType<typeof makeColors>;

export const makeColors = (isDark: boolean) => ({
  dark: isDark,

  // Surfaces — dark lifts each layer slightly instead of inverting
  surface: isDark ? '#161C2E' : '#FFFFFF',
  surfaceAlt: isDark ? '#1B2236' : PALETTE.indigo[50],
  surfaceSunken: isDark ? '#10162A' : PALETTE.slate[50],
  inputBg: isDark ? '#1B2236' : '#FFFFFF',
  trackBg: isDark ? '#222A41' : PALETTE.slate[100],
  badgeIdleBg: isDark ? '#333D5C' : PALETTE.slate[300],

  // Borders / dividers
  border: isDark ? '#27304A' : PALETTE.slate[200],
  borderSoft: isDark ? '#212940' : PALETTE.slate[100],
  borderAccent: isDark ? '#2E3354' : PALETTE.indigo[100],
  inputBorder: isDark ? '#333D5C' : '#CBD5E1',

  // Text
  textPrimary: isDark ? '#E8ECF6' : PALETTE.slate[800],
  textSecondary: isDark ? '#A9B3CC' : PALETTE.slate[600],
  textMuted: isDark ? '#6B7793' : PALETTE.slate[400],
  textFaint: isDark ? '#4C566F' : PALETTE.slate[300],

  // Accent (indigo) — lighter on dark so it reads on a dark surface
  accent: isDark ? PALETTE.indigo[500] : PALETTE.indigo[600],
  accentText: isDark ? PALETTE.indigo[300] : PALETTE.indigo[600],
  accentMutedIcon: isDark ? PALETTE.indigo[400] : PALETTE.indigo[300],
  accentSoft: isDark ? 'rgba(99,102,241,0.16)' : PALETTE.indigo[50],
  accentSoftBorder: isDark ? 'rgba(129,140,248,0.30)' : PALETTE.indigo[100],
  onAccent: '#FFFFFF',

  // Success (emerald)
  success: isDark ? PALETTE.emerald[400] : PALETTE.emerald[600],
  successText: isDark ? PALETTE.emerald[400] : PALETTE.emerald[700],
  successSoft: isDark ? 'rgba(16,185,129,0.14)' : PALETTE.emerald[50],
  successSoftBorder: isDark ? 'rgba(52,211,153,0.30)' : PALETTE.emerald[100],
  successAvatar: isDark ? 'rgba(16,185,129,0.22)' : PALETTE.emerald[100],

  // Warning (amber)
  warning: isDark ? PALETTE.amber[400] : PALETTE.amber[600],
  warningText: isDark ? PALETTE.amber[200] : PALETTE.amber[800],
  warningSoft: isDark ? 'rgba(245,158,11,0.12)' : PALETTE.amber[50],
  warningSoftBorder: isDark ? 'rgba(251,191,36,0.32)' : PALETTE.amber[200],
  warningAvatar: isDark ? 'rgba(245,158,11,0.22)' : PALETTE.amber[100],

  // Danger (red)
  danger: isDark ? PALETTE.red[400] : PALETTE.red[500],
  dangerSoft: isDark ? 'rgba(239,68,68,0.14)' : PALETTE.red[50],
  dangerSoftBorder: isDark ? 'rgba(248,113,113,0.30)' : PALETTE.red[100],

  // Controls
  chipBg: isDark ? '#222A41' : PALETTE.slate[100],
  chipBorder: isDark ? '#2C3550' : PALETTE.slate[200],
  stepperBg: isDark ? '#222A41' : '#FFFFFF',
  stepperBorder: isDark ? '#333D5C' : PALETTE.slate[200],

  // Chrome
  overlay: isDark ? 'rgba(2,4,10,0.66)' : 'rgba(10,14,30,0.45)',
});
