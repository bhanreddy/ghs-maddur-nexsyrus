import React from 'react';
import { Platform } from 'react-native';
import { SCHOOL_CONFIG } from '../../constants/schoolConfig';
import { accountsPalette } from '../../styles/clayTokens';
import { dashboardData } from '../../components/admin-dashboard/DashboardInteractions';

const SCHOOL_DEEP_INK = SCHOOL_CONFIG.theme.ribbonGradient[0]; // #3D1266
const SCHOOL_PLUM = accountsPalette.plum; // #4A1A75
const SCHOOL_PRIMARY = SCHOOL_CONFIG.theme.ribbonGradient[1]; // #6B2FA0
const SCHOOL_VIOLET = SCHOOL_CONFIG.theme.ribbonGradient[2]; // #7B2FB5
const SCHOOL_SOFT_PURPLE = SCHOOL_CONFIG.theme.ribbonGradient[3]; // #9B59B6
const SCHOOL_GOLD = SCHOOL_CONFIG.theme.accent; // #F9A825
const SCHOOL_AMBER = '#F5921B';
const SCHOOL_WARM_GOLD = SCHOOL_CONFIG.theme.ribbonTagline; // #FFE082

export type FineCardSweepVariant =
  | 'card-purple'
  | 'card-plum'
  | 'card-violet'
  | 'card-ink'
  | 'card-gold';

export const FINE_CARD_SWEEP_CYCLE: readonly FineCardSweepVariant[] = [
  'card-purple',
  'card-plum',
  'card-violet',
  'card-ink',
  'card-gold',
];

export type FineKpiSweepVariant =
  | 'kpi-purple'
  | 'kpi-emerald'
  | 'kpi-crimson'
  | 'kpi-violet'
  | 'kpi-gold'
  | 'kpi-rose'
  | 'kpi-ink'
  | 'kpi-plum';

export type FineControlSweepVariant =
  | 'tab-dashboard'
  | 'tab-transactions'
  | 'tab-approvals'
  | 'tab-policies'
  | 'tab-waivers'
  | 'tab-disputes'
  | 'tab-reports'
  | 'btn-ink'
  | 'btn-gold'
  | 'btn-violet'
  | 'btn-purple'
  | 'btn-plum'
  | 'btn-emerald'
  | 'btn-crimson'
  | 'chip-all'
  | 'chip-posted'
  | 'chip-partial'
  | 'chip-paid'
  | 'chip-waived'
  | 'chip-disputed'
  | 'chip-cancelled'
  | 'chip-pending';

export type FinePanelSweepVariant =
  | 'panel-purple'
  | 'panel-plum'
  | 'panel-violet'
  | 'panel-ink';

export const fineSweep = (
  variant:
    | FineCardSweepVariant
    | FineKpiSweepVariant
    | FineControlSweepVariant
    | FinePanelSweepVariant,
) => dashboardData({ fineSweep: variant });

export const fineBodyData = dashboardData({ fineBody: 'true' });
export const fineSubData = dashboardData({ fineSub: 'true' });
export const fineChipData = dashboardData({ fineChip: 'true' });
export const fineBarData = dashboardData({ fineBar: 'true' });

const styles = `
  [data-fine-sweep] {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    transition: border-color 220ms ease, transform 200ms cubic-bezier(.22,.72,.22,1);
  }

  [data-fine-sweep]::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background-color: var(--fine-bg, ${SCHOOL_PRIMARY});
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 280ms cubic-bezier(.22,.72,.22,1);
  }

  [data-fine-sweep]:focus-visible {
    outline: 3px solid ${SCHOOL_GOLD};
    outline-offset: 2px;
  }

  /* ── Card row sweeps (5 alternating School Colours) ── */
  [data-fine-sweep="card-purple"] {
    --fine-bg: ${SCHOOL_PRIMARY};
    --fine-fg: #FFFFFF;
    --fine-sub-fg: rgba(255,255,255,0.88);
    --fine-chip-bg: ${SCHOOL_DEEP_INK};
    --fine-chip-fg: ${SCHOOL_WARM_GOLD};
    --fine-bar: ${SCHOOL_WARM_GOLD};
    --fine-border: ${SCHOOL_PRIMARY};
  }
  [data-fine-sweep="card-plum"] {
    --fine-bg: ${SCHOOL_PLUM};
    --fine-fg: #FFFFFF;
    --fine-sub-fg: rgba(255,255,255,0.88);
    --fine-chip-bg: ${SCHOOL_DEEP_INK};
    --fine-chip-fg: ${SCHOOL_WARM_GOLD};
    --fine-bar: ${SCHOOL_GOLD};
    --fine-border: ${SCHOOL_PLUM};
  }
  [data-fine-sweep="card-violet"] {
    --fine-bg: ${SCHOOL_VIOLET};
    --fine-fg: #FFFFFF;
    --fine-sub-fg: rgba(255,255,255,0.9);
    --fine-chip-bg: ${SCHOOL_DEEP_INK};
    --fine-chip-fg: #FFFFFF;
    --fine-bar: ${SCHOOL_WARM_GOLD};
    --fine-border: ${SCHOOL_VIOLET};
  }
  [data-fine-sweep="card-ink"] {
    --fine-bg: ${SCHOOL_DEEP_INK};
    --fine-fg: #FFFFFF;
    --fine-sub-fg: ${SCHOOL_WARM_GOLD};
    --fine-chip-bg: ${SCHOOL_PRIMARY};
    --fine-chip-fg: #FFFFFF;
    --fine-bar: ${SCHOOL_GOLD};
    --fine-border: ${SCHOOL_DEEP_INK};
  }
  [data-fine-sweep="card-gold"] {
    --fine-bg: ${SCHOOL_GOLD};
    --fine-fg: ${SCHOOL_DEEP_INK};
    --fine-sub-fg: ${SCHOOL_PLUM};
    --fine-chip-bg: ${SCHOOL_DEEP_INK};
    --fine-chip-fg: ${SCHOOL_WARM_GOLD};
    --fine-bar: ${SCHOOL_DEEP_INK};
    --fine-border: ${SCHOOL_AMBER};
  }

  /* ── 8 Distinct KPI Stat Card sweeps ── */
  [data-fine-sweep="kpi-purple"] {
    --fine-bg: ${SCHOOL_PRIMARY};
    --fine-fg: #FFFFFF;
    --fine-sub-fg: ${SCHOOL_WARM_GOLD};
    --fine-chip-bg: ${SCHOOL_DEEP_INK};
    --fine-chip-fg: ${SCHOOL_WARM_GOLD};
    --fine-border: ${SCHOOL_PRIMARY};
  }
  [data-fine-sweep="kpi-emerald"] {
    --fine-bg: #087856;
    --fine-fg: #FFFFFF;
    --fine-sub-fg: #D1FAE5;
    --fine-chip-bg: #044E38;
    --fine-chip-fg: #A7F3D0;
    --fine-border: #087856;
  }
  [data-fine-sweep="kpi-crimson"] {
    --fine-bg: #B91C1C;
    --fine-fg: #FFFFFF;
    --fine-sub-fg: #FECACA;
    --fine-chip-bg: #7F1D1D;
    --fine-chip-fg: #FFFFFF;
    --fine-border: #B91C1C;
  }
  [data-fine-sweep="kpi-violet"] {
    --fine-bg: ${SCHOOL_VIOLET};
    --fine-fg: #FFFFFF;
    --fine-sub-fg: #F3E8FF;
    --fine-chip-bg: ${SCHOOL_DEEP_INK};
    --fine-chip-fg: #FFFFFF;
    --fine-border: ${SCHOOL_VIOLET};
  }
  [data-fine-sweep="kpi-gold"] {
    --fine-bg: ${SCHOOL_GOLD};
    --fine-fg: ${SCHOOL_DEEP_INK};
    --fine-sub-fg: ${SCHOOL_PLUM};
    --fine-chip-bg: ${SCHOOL_DEEP_INK};
    --fine-chip-fg: ${SCHOOL_WARM_GOLD};
    --fine-border: ${SCHOOL_AMBER};
  }
  [data-fine-sweep="kpi-rose"] {
    --fine-bg: #9D174D;
    --fine-fg: #FFFFFF;
    --fine-sub-fg: #FCE7F3;
    --fine-chip-bg: #500724;
    --fine-chip-fg: #FBCFE8;
    --fine-border: #9D174D;
  }
  [data-fine-sweep="kpi-ink"] {
    --fine-bg: ${SCHOOL_DEEP_INK};
    --fine-fg: #FFFFFF;
    --fine-sub-fg: rgba(255,255,255,0.82);
    --fine-chip-bg: ${SCHOOL_PLUM};
    --fine-chip-fg: ${SCHOOL_WARM_GOLD};
    --fine-border: ${SCHOOL_DEEP_INK};
  }
  [data-fine-sweep="kpi-plum"] {
    --fine-bg: ${SCHOOL_PLUM};
    --fine-fg: #FFFFFF;
    --fine-sub-fg: ${SCHOOL_WARM_GOLD};
    --fine-chip-bg: ${SCHOOL_DEEP_INK};
    --fine-chip-fg: ${SCHOOL_WARM_GOLD};
    --fine-bar: ${SCHOOL_GOLD};
    --fine-border: ${SCHOOL_PLUM};
  }

  /* ── 7 Distinct Navigation Tab sweeps ── */
  [data-fine-sweep="tab-dashboard"] { --fine-bg: ${SCHOOL_PRIMARY}; --fine-fg: #FFFFFF; --fine-chip-bg: ${SCHOOL_DEEP_INK}; --fine-chip-fg: ${SCHOOL_WARM_GOLD}; --fine-border: ${SCHOOL_PRIMARY}; }
  [data-fine-sweep="tab-transactions"] { --fine-bg: ${SCHOOL_PLUM}; --fine-fg: #FFFFFF; --fine-chip-bg: ${SCHOOL_DEEP_INK}; --fine-chip-fg: ${SCHOOL_WARM_GOLD}; --fine-border: ${SCHOOL_PLUM}; }
  [data-fine-sweep="tab-approvals"] { --fine-bg: ${SCHOOL_GOLD}; --fine-fg: ${SCHOOL_DEEP_INK}; --fine-chip-bg: ${SCHOOL_DEEP_INK}; --fine-chip-fg: ${SCHOOL_WARM_GOLD}; --fine-border: ${SCHOOL_AMBER}; }
  [data-fine-sweep="tab-policies"] { --fine-bg: ${SCHOOL_VIOLET}; --fine-fg: #FFFFFF; --fine-chip-bg: ${SCHOOL_DEEP_INK}; --fine-chip-fg: #FFFFFF; --fine-border: ${SCHOOL_VIOLET}; }
  [data-fine-sweep="tab-waivers"] { --fine-bg: #087856; --fine-fg: #FFFFFF; --fine-chip-bg: #044E38; --fine-chip-fg: #A7F3D0; --fine-border: #087856; }
  [data-fine-sweep="tab-disputes"] { --fine-bg: #B91C1C; --fine-fg: #FFFFFF; --fine-chip-bg: #7F1D1D; --fine-chip-fg: #FFFFFF; --fine-border: #B91C1C; }
  [data-fine-sweep="tab-reports"] { --fine-bg: ${SCHOOL_DEEP_INK}; --fine-fg: #FFFFFF; --fine-chip-bg: ${SCHOOL_PRIMARY}; --fine-chip-fg: ${SCHOOL_WARM_GOLD}; --fine-border: ${SCHOOL_DEEP_INK}; }

  /* ── Action Buttons & Filter Chips (each element distinct) ── */
  [data-fine-sweep="btn-ink"] { --fine-bg: ${SCHOOL_DEEP_INK}; --fine-fg: ${SCHOOL_WARM_GOLD}; --fine-border: ${SCHOOL_GOLD}; }
  [data-fine-sweep="btn-gold"] { --fine-bg: ${SCHOOL_GOLD}; --fine-fg: ${SCHOOL_DEEP_INK}; --fine-border: ${SCHOOL_AMBER}; }
  [data-fine-sweep="btn-violet"] { --fine-bg: ${SCHOOL_VIOLET}; --fine-fg: #FFFFFF; --fine-border: ${SCHOOL_WARM_GOLD}; }
  [data-fine-sweep="btn-purple"] { --fine-bg: ${SCHOOL_PRIMARY}; --fine-fg: #FFFFFF; --fine-border: ${SCHOOL_PRIMARY}; }
  [data-fine-sweep="btn-plum"] { --fine-bg: ${SCHOOL_PLUM}; --fine-fg: #FFFFFF; --fine-border: ${SCHOOL_PLUM}; }
  [data-fine-sweep="btn-emerald"] { --fine-bg: #087856; --fine-fg: #FFFFFF; --fine-border: #087856; }
  [data-fine-sweep="btn-crimson"] { --fine-bg: #B91C1C; --fine-fg: #FFFFFF; --fine-border: #B91C1C; }

  [data-fine-sweep="chip-all"] { --fine-bg: ${SCHOOL_PRIMARY}; --fine-fg: #FFFFFF; --fine-border: ${SCHOOL_PRIMARY}; }
  [data-fine-sweep="chip-pending"] { --fine-bg: ${SCHOOL_GOLD}; --fine-fg: ${SCHOOL_DEEP_INK}; --fine-border: ${SCHOOL_AMBER}; }
  [data-fine-sweep="chip-posted"] { --fine-bg: #B91C1C; --fine-fg: #FFFFFF; --fine-border: #B91C1C; }
  [data-fine-sweep="chip-partial"] { --fine-bg: ${SCHOOL_SOFT_PURPLE}; --fine-fg: #FFFFFF; --fine-border: ${SCHOOL_SOFT_PURPLE}; }
  [data-fine-sweep="chip-paid"] { --fine-bg: #087856; --fine-fg: #FFFFFF; --fine-border: #087856; }
  [data-fine-sweep="chip-waived"] { --fine-bg: ${SCHOOL_VIOLET}; --fine-fg: #FFFFFF; --fine-border: ${SCHOOL_VIOLET}; }
  [data-fine-sweep="chip-disputed"] { --fine-bg: #9D174D; --fine-fg: #FFFFFF; --fine-border: #9D174D; }
  [data-fine-sweep="chip-cancelled"] { --fine-bg: ${SCHOOL_DEEP_INK}; --fine-fg: #FFFFFF; --fine-border: ${SCHOOL_DEEP_INK}; }

  /* ── Panel sweeps with sibling action buttons (scoped to [data-fine-body]) ── */
  [data-fine-sweep="panel-purple"] { --fine-bg: ${SCHOOL_PRIMARY}; --fine-fg: #FFFFFF; --fine-sub-fg: rgba(255,255,255,0.88); --fine-chip-bg: ${SCHOOL_DEEP_INK}; --fine-chip-fg: ${SCHOOL_WARM_GOLD}; --fine-border: ${SCHOOL_PRIMARY}; }
  [data-fine-sweep="panel-plum"] { --fine-bg: ${SCHOOL_PLUM}; --fine-fg: #FFFFFF; --fine-sub-fg: rgba(255,255,255,0.88); --fine-chip-bg: ${SCHOOL_DEEP_INK}; --fine-chip-fg: ${SCHOOL_WARM_GOLD}; --fine-border: ${SCHOOL_PLUM}; }
  [data-fine-sweep="panel-violet"] { --fine-bg: ${SCHOOL_VIOLET}; --fine-fg: #FFFFFF; --fine-sub-fg: rgba(255,255,255,0.88); --fine-chip-bg: ${SCHOOL_DEEP_INK}; --fine-chip-fg: #FFFFFF; --fine-border: ${SCHOOL_VIOLET}; }
  [data-fine-sweep="panel-ink"] { --fine-bg: ${SCHOOL_DEEP_INK}; --fine-fg: #FFFFFF; --fine-sub-fg: ${SCHOOL_WARM_GOLD}; --fine-chip-bg: ${SCHOOL_PRIMARY}; --fine-chip-fg: #FFFFFF; --fine-border: ${SCHOOL_DEEP_INK}; }

  @media (hover: hover) and (pointer: fine) {
    [data-fine-sweep]:hover::before {
      transform: scaleX(1);
    }

    [data-fine-sweep]:hover {
      border-color: var(--fine-border, ${SCHOOL_PRIMARY}) !important;
      transform: translateY(-2px);
    }

    [data-fine-sweep]:not([data-fine-sweep^="panel-"]):hover * {
      color: var(--fine-fg, #FFFFFF) !important;
    }

    [data-fine-sweep^="panel-"]:hover [data-fine-body],
    [data-fine-sweep^="panel-"]:hover [data-fine-body] * {
      color: var(--fine-fg, #FFFFFF) !important;
    }

    [data-fine-sweep]:hover [data-fine-sub],
    [data-fine-sweep]:hover [data-fine-sub] * {
      color: var(--fine-sub-fg, var(--fine-fg, #FFFFFF)) !important;
    }

    [data-fine-sweep]:hover [data-fine-chip] {
      background-color: var(--fine-chip-bg, ${SCHOOL_DEEP_INK}) !important;
      border-color: transparent !important;
    }

    [data-fine-sweep]:hover [data-fine-chip],
    [data-fine-sweep]:hover [data-fine-chip] * {
      color: var(--fine-chip-fg, ${SCHOOL_WARM_GOLD}) !important;
    }

    [data-fine-sweep]:hover [data-fine-bar] {
      background-color: var(--fine-bar, ${SCHOOL_WARM_GOLD}) !important;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    [data-fine-sweep],
    [data-fine-sweep]::before {
      transition: none !important;
      transform: none !important;
    }
  }
`;

export function FinesHoverStyles() {
  return Platform.OS === 'web' ? <style>{styles}</style> : null;
}
