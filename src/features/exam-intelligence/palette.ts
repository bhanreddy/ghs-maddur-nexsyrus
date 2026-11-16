/** Semantic analytics colors. Band colors encode magnitude, never a pass rule. */
export function analyticsCell(value: number | null | undefined, dark: boolean, change = false, state = 'unavailable') {
  if (value == null) {
    const exceptional: Record<string, [string, string]> = dark ? {
      absent: ['#881337', '#FFFFFF'],
      medical_absence: ['#78350F', '#FFFFFF'],
      pending: ['#78350F', '#FFFFFF'],
      exempt: ['#334155', '#FFFFFF'],
      withheld: ['#4C1D95', '#FFFFFF'],
      invalid: ['#7F1D1D', '#FFFFFF']
    } : {
      absent: ['#FFE4E6', '#881337'],
      medical_absence: ['#FEF3C7', '#78350F'],
      pending: ['#FEF3C7', '#78350F'],
      exempt: ['#E2E8F0', '#172554'],
      withheld: ['#EDE9FE', '#4C1D95'],
      invalid: ['#FEE2E2', '#7F1D1D']
    };
    const [backgroundColor, color] = exceptional[state] || (dark ? ['#334155', '#FFFFFF'] : ['#F1F5F9', '#172554']);
    return {
      backgroundColor,
      color
    };
  }
  if (change) return value < 0 ? {
    backgroundColor: dark ? '#881337' : '#FFE4E6',
    color: dark ? '#FFFFFF' : '#881337'
  } : value > 0 ? {
    backgroundColor: dark ? '#134E4A' : '#CCFBF1',
    color: dark ? '#FFFFFF' : '#134E4A'
  } : {
    backgroundColor: dark ? '#334155' : '#E2E8F0',
    color: dark ? '#FFFFFF' : '#172554'
  };
  return {
    backgroundColor: value >= 80 ? '#1E3A8A' : value >= 60 ? '#1D4ED8' : value >= 40 ? '#BFDBFE' : '#DBEAFE',
    color: value >= 60 ? '#FFFFFF' : '#172554'
  };
}

/** Workspace colors are consistent across charts, legends, filters and actions. */
export const intelligenceColors = {
  violet: '#7047EB',
  indigo: '#4361D9',
  teal: '#08737E',
  sky: '#1674B8',
  coral: '#B44259',
  amber: '#925805',
  mint: '#08725C',
  pink: '#B33B8D'
};
export const chartColors = ['#7854E8', '#148E99', '#D66C49', '#4D7CE5', '#B354AC', '#B18714', '#198661', '#805FC7'];
export function subjectColor(id: string) {
  let hash = 0;
  for (const character of id) hash = hash * 31 + character.charCodeAt(0) >>> 0;
  return chartColors[hash % chartColors.length];
}
export function intelligenceTheme(dark: boolean) {
  return dark ? {
    background: '#111527',
    surface: '#1B2038',
    inset: '#242A46',
    border: '#363D5A',
    text: '#F0F1FF',
    muted: '#B8C1DC',
    accent: '#BBA8FF',
    grid: '#363D5A',
    violetTint: '#30254F',
    tealTint: '#163B40',
    coralTint: '#422739',
    amberTint: '#3F3422'
  } : {
    background: '#F2F4FC',
    surface: '#FFFFFF',
    inset: '#F7F8FE',
    border: '#E0E5F3',
    text: '#26304F',
    muted: '#606C87',
    accent: '#6240C8',
    grid: '#E7EBF5',
    violetTint: '#F0EBFF',
    tealTint: '#E4F5F2',
    coralTint: '#FFF0F2',
    amberTint: '#FFF5DF'
  };
}
