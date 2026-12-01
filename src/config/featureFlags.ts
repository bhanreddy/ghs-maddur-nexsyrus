/**
 * STUDENT feature-flag keys + fail-safe defaults (client mirror of the backend
 * FEATURE_REGISTRY). Used as the baseline when /me/features can't be fetched.
 * Optional features require an explicit grant. Unknown keys are disabled.
 *
 * Keep keys in sync with SchoolIMS-Backend/utils/featureRegistry.js.
 */
export const FEATURE_DEFAULTS = {
  fluency_improver: false,
  'menu.dcgd': false,
  'menu.ai_doubt_assist': false,
  'menu.insurance': false,
  'menu.money_science': false,
  'quick.announcements': false,
  'quick.complaints': false,
  'quick.life_values': false,
  'quick.transport': false,
  'quick.hostel': false,
  'quick.science_projects': false,
  'quick.profile': false,
  'topbar.diary': false,
  'topbar.lms': false,
  'home.todays_snapshot': false,
  'home.academic_advisor': false,
  'nav.time_table': false,
  'nav.fees': false,
  'nav.results': false,
  'nav.calendar': false,
  'nav.home': true,
  'comm.messenger': false,
} as const;

export type FeatureKey = keyof typeof FEATURE_DEFAULTS;
export type FeatureMap = Record<string, boolean>;
