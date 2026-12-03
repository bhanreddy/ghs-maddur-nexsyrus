import React from 'react';
import { Platform } from 'react-native';
import { SCHOOL_CONFIG } from '../../../constants/schoolConfig';
import { accountsPalette } from '../../../styles/clayTokens';
import { dashboardData } from '../../admin-dashboard/DashboardInteractions';

const SCHOOL_DEEP_INK = SCHOOL_CONFIG.theme.ribbonGradient[0]; // #3D1266
const SCHOOL_PLUM = accountsPalette.plum; // #4A1A75
const SCHOOL_PRIMARY = SCHOOL_CONFIG.theme.ribbonGradient[1]; // #6B2FA0
const SCHOOL_VIOLET = SCHOOL_CONFIG.theme.ribbonGradient[2]; // #7B2FB5
const SCHOOL_GOLD = SCHOOL_CONFIG.theme.accent; // #F9A825
const SCHOOL_AMBER = '#F5921B';
const SCHOOL_WARM_GOLD = SCHOOL_CONFIG.theme.ribbonTagline; // #FFE082

export type UserCardSweepVariant =
  | 'card-purple'
  | 'card-plum'
  | 'card-violet'
  | 'card-ink'
  | 'card-gold';

export const USER_CARD_SWEEP_CYCLE: readonly UserCardSweepVariant[] = [
  'card-purple',
  'card-plum',
  'card-violet',
  'card-ink',
  'card-gold',
];

export type UserControlSweepVariant =
  | 'tab-students'
  | 'tab-staff'
  | 'btn-ink'
  | 'btn-gold'
  | 'btn-violet'
  | 'btn-purple'
  | 'btn-plum'
  | 'btn-emerald'
  | 'btn-crimson'
  | 'chip-0'
  | 'chip-1'
  | 'chip-2';

export const userSweep = (variant: UserCardSweepVariant | UserControlSweepVariant) =>
  dashboardData({ userSweep: variant });

export const userBodyData = dashboardData({ userBody: 'true' });
export const userSubData = dashboardData({ userSub: 'true' });
export const userChipData = dashboardData({ userChip: 'true' });
export const userAvatarData = dashboardData({ userAvatar: 'true' });

const styles = `
  [data-user-sweep] {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    transition: border-color 220ms ease, transform 200ms cubic-bezier(.22,.72,.22,1);
  }

  [data-user-sweep]::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background-color: var(--user-bg, ${SCHOOL_PRIMARY});
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 280ms cubic-bezier(.22,.72,.22,1);
  }

  [data-user-sweep]:focus-visible {
    outline: 3px solid ${SCHOOL_GOLD};
    outline-offset: 2px;
  }

  /* ── Directory Card Sweeps (5 alternating School Colours) ── */
  [data-user-sweep="card-purple"] {
    --user-bg: ${SCHOOL_PRIMARY};
    --user-fg: #FFFFFF;
    --user-sub-fg: rgba(255,255,255,0.88);
    --user-chip-bg: ${SCHOOL_DEEP_INK};
    --user-chip-fg: ${SCHOOL_WARM_GOLD};
    --user-border: ${SCHOOL_PRIMARY};
  }
  [data-user-sweep="card-plum"] {
    --user-bg: ${SCHOOL_PLUM};
    --user-fg: #FFFFFF;
    --user-sub-fg: rgba(255,255,255,0.88);
    --user-chip-bg: ${SCHOOL_DEEP_INK};
    --user-chip-fg: ${SCHOOL_WARM_GOLD};
    --user-border: ${SCHOOL_PLUM};
  }
  [data-user-sweep="card-violet"] {
    --user-bg: ${SCHOOL_VIOLET};
    --user-fg: #FFFFFF;
    --user-sub-fg: rgba(255,255,255,0.9);
    --user-chip-bg: ${SCHOOL_DEEP_INK};
    --user-chip-fg: #FFFFFF;
    --user-border: ${SCHOOL_VIOLET};
  }
  [data-user-sweep="card-ink"] {
    --user-bg: ${SCHOOL_DEEP_INK};
    --user-fg: #FFFFFF;
    --user-sub-fg: ${SCHOOL_WARM_GOLD};
    --user-chip-bg: ${SCHOOL_PRIMARY};
    --user-chip-fg: #FFFFFF;
    --user-border: ${SCHOOL_DEEP_INK};
  }
  [data-user-sweep="card-gold"] {
    --user-bg: ${SCHOOL_GOLD};
    --user-fg: ${SCHOOL_DEEP_INK};
    --user-sub-fg: ${SCHOOL_PLUM};
    --user-chip-bg: ${SCHOOL_DEEP_INK};
    --user-chip-fg: ${SCHOOL_WARM_GOLD};
    --user-border: ${SCHOOL_AMBER};
  }

  /* ── Segmented Tabs (each tab sweeps differently) ── */
  [data-user-sweep="tab-students"] {
    --user-bg: ${SCHOOL_PRIMARY};
    --user-fg: #FFFFFF;
    --user-border: ${SCHOOL_PRIMARY};
  }
  [data-user-sweep="tab-staff"] {
    --user-bg: ${SCHOOL_GOLD};
    --user-fg: ${SCHOOL_DEEP_INK};
    --user-border: ${SCHOOL_AMBER};
  }

  /* ── Buttons, Dropdowns & Quick Chips ── */
  [data-user-sweep="btn-ink"] { --user-bg: ${SCHOOL_DEEP_INK}; --user-fg: ${SCHOOL_WARM_GOLD}; --user-border: ${SCHOOL_GOLD}; }
  [data-user-sweep="btn-gold"] { --user-bg: ${SCHOOL_GOLD}; --user-fg: ${SCHOOL_DEEP_INK}; --user-border: ${SCHOOL_AMBER}; }
  [data-user-sweep="btn-violet"] { --user-bg: ${SCHOOL_VIOLET}; --user-fg: #FFFFFF; --user-border: ${SCHOOL_WARM_GOLD}; }
  [data-user-sweep="btn-purple"] { --user-bg: ${SCHOOL_PRIMARY}; --user-fg: #FFFFFF; --user-border: ${SCHOOL_PRIMARY}; }
  [data-user-sweep="btn-plum"] { --user-bg: ${SCHOOL_PLUM}; --user-fg: #FFFFFF; --user-border: ${SCHOOL_PLUM}; }
  [data-user-sweep="btn-emerald"] { --user-bg: #087856; --user-fg: #FFFFFF; --user-border: #087856; }
  [data-user-sweep="btn-crimson"] { --user-bg: #B91C1C; --user-fg: #FFFFFF; --user-border: #B91C1C; }

  [data-user-sweep="chip-0"] { --user-bg: ${SCHOOL_PRIMARY}; --user-fg: #FFFFFF; --user-border: ${SCHOOL_PRIMARY}; }
  [data-user-sweep="chip-1"] { --user-bg: ${SCHOOL_PLUM}; --user-fg: #FFFFFF; --user-border: ${SCHOOL_PLUM}; }
  [data-user-sweep="chip-2"] { --user-bg: ${SCHOOL_GOLD}; --user-fg: ${SCHOOL_DEEP_INK}; --user-border: ${SCHOOL_AMBER}; }

  @media (hover: hover) and (pointer: fine) {
    [data-user-sweep]:hover::before {
      transform: scaleX(1);
    }

    [data-user-sweep]:hover {
      border-color: var(--user-border, ${SCHOOL_PRIMARY}) !important;
      transform: translateY(-2px);
    }

    /* Card body recolor scoped to [data-user-body] so sibling action buttons keep independent fills */
    [data-user-sweep^="card-"]:hover [data-user-body],
    [data-user-sweep^="card-"]:hover [data-user-body] * {
      color: var(--user-fg) !important;
    }
    [data-user-sweep^="card-"]:hover [data-user-sub],
    [data-user-sweep^="card-"]:hover [data-user-sub] * {
      color: var(--user-sub-fg) !important;
    }
    [data-user-sweep^="card-"]:hover [data-user-chip] {
      background-color: var(--user-chip-bg) !important;
      border-color: transparent !important;
    }
    [data-user-sweep^="card-"]:hover [data-user-chip],
    [data-user-sweep^="card-"]:hover [data-user-chip] * {
      color: var(--user-chip-fg) !important;
    }
    [data-user-sweep^="card-"]:hover [data-user-avatar] * {
      color: #FFFFFF !important;
    }

    /* Tabs, Buttons & Chips recolor their own contents cleanly */
    [data-user-sweep^="tab-"]:hover *,
    [data-user-sweep^="btn-"]:hover *,
    [data-user-sweep^="chip-"]:hover * {
      color: var(--user-fg) !important;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    [data-user-sweep],
    [data-user-sweep]::before {
      transition: none !important;
      transform: none !important;
    }
  }
`;

export function ManageUsersHoverStyles() {
  return Platform.OS === 'web' ? <style>{styles}</style> : null;
}
