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

export type CardSweepVariant =
  | 'card-purple'
  | 'card-plum'
  | 'card-violet'
  | 'card-ink'
  | 'card-gold';

export const CARD_SWEEP_CYCLE: readonly CardSweepVariant[] = [
  'card-purple',
  'card-plum',
  'card-violet',
  'card-ink',
  'card-gold',
];

export type ControlSweepVariant =
  | 'kpi-plum'
  | 'kpi-purple'
  | 'kpi-gold'
  | 'btn-violet'
  | 'btn-ink'
  | 'btn-gold'
  | 'btn-purple'
  | 'chip-all'
  | 'chip-pending'
  | 'chip-partial'
  | 'chip-overdue'
  | 'chip-paid'
  | 'chip-waived'
  | 'chip-fee-0'
  | 'chip-fee-1'
  | 'chip-fee-2';

export const invoiceSweep = (variant: CardSweepVariant | ControlSweepVariant) =>
  dashboardData({ invoiceSweep: variant });

export const invBodyData = dashboardData({ invBody: 'true' });
export const invSubData = dashboardData({ invSub: 'true' });
export const invChipData = dashboardData({ invChip: 'true' });
export const invBarData = dashboardData({ invBar: 'true' });

const styles = `
  [data-invoice-sweep] {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    transition: border-color 220ms ease, transform 200ms cubic-bezier(.22,.72,.22,1);
  }

  [data-invoice-sweep]::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background-color: var(--sweep-bg, ${SCHOOL_PRIMARY});
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 280ms cubic-bezier(.22,.72,.22,1);
  }

  [data-invoice-sweep]:focus-visible {
    outline: 3px solid ${SCHOOL_GOLD};
    outline-offset: 2px;
  }

  /* ── Card sweep variants (different School Colour per card) ── */
  [data-invoice-sweep="card-purple"] {
    --sweep-bg: ${SCHOOL_PRIMARY};
    --sweep-fg: #FFFFFF;
    --sweep-sub-fg: rgba(255, 255, 255, 0.88);
    --sweep-chip-bg: ${SCHOOL_DEEP_INK};
    --sweep-chip-fg: ${SCHOOL_WARM_GOLD};
    --sweep-bar: ${SCHOOL_WARM_GOLD};
    --sweep-border: ${SCHOOL_PRIMARY};
  }

  [data-invoice-sweep="card-plum"] {
    --sweep-bg: ${SCHOOL_PLUM};
    --sweep-fg: #FFFFFF;
    --sweep-sub-fg: rgba(255, 255, 255, 0.88);
    --sweep-chip-bg: ${SCHOOL_DEEP_INK};
    --sweep-chip-fg: ${SCHOOL_WARM_GOLD};
    --sweep-bar: ${SCHOOL_GOLD};
    --sweep-border: ${SCHOOL_PLUM};
  }

  [data-invoice-sweep="card-violet"] {
    --sweep-bg: ${SCHOOL_VIOLET};
    --sweep-fg: #FFFFFF;
    --sweep-sub-fg: rgba(255, 255, 255, 0.9);
    --sweep-chip-bg: ${SCHOOL_DEEP_INK};
    --sweep-chip-fg: #FFFFFF;
    --sweep-bar: ${SCHOOL_WARM_GOLD};
    --sweep-border: ${SCHOOL_VIOLET};
  }

  [data-invoice-sweep="card-ink"] {
    --sweep-bg: ${SCHOOL_DEEP_INK};
    --sweep-fg: #FFFFFF;
    --sweep-sub-fg: ${SCHOOL_WARM_GOLD};
    --sweep-chip-bg: ${SCHOOL_PRIMARY};
    --sweep-chip-fg: #FFFFFF;
    --sweep-bar: ${SCHOOL_GOLD};
    --sweep-border: ${SCHOOL_DEEP_INK};
  }

  [data-invoice-sweep="card-gold"] {
    --sweep-bg: ${SCHOOL_GOLD};
    --sweep-fg: ${SCHOOL_DEEP_INK};
    --sweep-sub-fg: ${SCHOOL_PLUM};
    --sweep-chip-bg: ${SCHOOL_DEEP_INK};
    --sweep-chip-fg: ${SCHOOL_WARM_GOLD};
    --sweep-bar: ${SCHOOL_DEEP_INK};
    --sweep-border: ${SCHOOL_AMBER};
  }

  /* ── Hero KPI & Control sweep variants (every element distinct) ── */
  [data-invoice-sweep="kpi-plum"] {
    --sweep-bg: ${SCHOOL_PLUM};
    --sweep-fg: #FFFFFF;
    --sweep-sub-fg: ${SCHOOL_WARM_GOLD};
    --sweep-border: ${SCHOOL_GOLD};
  }
  [data-invoice-sweep="kpi-purple"] {
    --sweep-bg: ${SCHOOL_PRIMARY};
    --sweep-fg: #FFFFFF;
    --sweep-sub-fg: #A7F3D0;
    --sweep-border: ${SCHOOL_GOLD};
  }
  [data-invoice-sweep="kpi-gold"] {
    --sweep-bg: ${SCHOOL_GOLD};
    --sweep-fg: ${SCHOOL_DEEP_INK};
    --sweep-sub-fg: ${SCHOOL_PLUM};
    --sweep-border: #FFFFFF;
  }

  [data-invoice-sweep="btn-violet"] {
    --sweep-bg: ${SCHOOL_VIOLET};
    --sweep-fg: #FFFFFF;
    --sweep-border: ${SCHOOL_WARM_GOLD};
  }
  [data-invoice-sweep="btn-ink"] {
    --sweep-bg: ${SCHOOL_DEEP_INK};
    --sweep-fg: ${SCHOOL_WARM_GOLD};
    --sweep-border: ${SCHOOL_DEEP_INK};
  }
  [data-invoice-sweep="btn-gold"] {
    --sweep-bg: ${SCHOOL_GOLD};
    --sweep-fg: ${SCHOOL_DEEP_INK};
    --sweep-border: ${SCHOOL_AMBER};
  }
  [data-invoice-sweep="btn-purple"] {
    --sweep-bg: ${SCHOOL_PRIMARY};
    --sweep-fg: #FFFFFF;
    --sweep-border: ${SCHOOL_PRIMARY};
  }

  /* ── Status & Fee Filter Chip sweep variants ── */
  [data-invoice-sweep="chip-all"] { --sweep-bg: ${SCHOOL_PRIMARY}; --sweep-fg: #FFFFFF; --sweep-border: ${SCHOOL_PRIMARY}; }
  [data-invoice-sweep="chip-pending"] { --sweep-bg: ${SCHOOL_PLUM}; --sweep-fg: #FFFFFF; --sweep-border: ${SCHOOL_PLUM}; }
  [data-invoice-sweep="chip-partial"] { --sweep-bg: ${SCHOOL_GOLD}; --sweep-fg: ${SCHOOL_DEEP_INK}; --sweep-border: ${SCHOOL_AMBER}; }
  [data-invoice-sweep="chip-overdue"] { --sweep-bg: #B91C1C; --sweep-fg: #FFFFFF; --sweep-border: #B91C1C; }
  [data-invoice-sweep="chip-paid"] { --sweep-bg: #087856; --sweep-fg: #FFFFFF; --sweep-border: #087856; }
  [data-invoice-sweep="chip-waived"] { --sweep-bg: ${SCHOOL_VIOLET}; --sweep-fg: #FFFFFF; --sweep-border: ${SCHOOL_VIOLET}; }

  [data-invoice-sweep="chip-fee-0"] { --sweep-bg: ${SCHOOL_VIOLET}; --sweep-fg: #FFFFFF; --sweep-border: ${SCHOOL_VIOLET}; }
  [data-invoice-sweep="chip-fee-1"] { --sweep-bg: ${SCHOOL_PLUM}; --sweep-fg: #FFFFFF; --sweep-border: ${SCHOOL_PLUM}; }
  [data-invoice-sweep="chip-fee-2"] { --sweep-bg: ${SCHOOL_GOLD}; --sweep-fg: ${SCHOOL_DEEP_INK}; --sweep-border: ${SCHOOL_AMBER}; }

  @media (hover: hover) and (pointer: fine) {
    [data-invoice-sweep]:hover::before {
      transform: scaleX(1);
    }

    [data-invoice-sweep]:hover {
      border-color: var(--sweep-border, ${SCHOOL_PRIMARY}) !important;
    }

    /* Card hover effects (scoped to card body so sibling buttons keep independent fills) */
    [data-invoice-sweep^="card-"]:hover {
      transform: translateY(-2px);
    }
    [data-invoice-sweep^="card-"]:hover [data-inv-body],
    [data-invoice-sweep^="card-"]:hover [data-inv-body] * {
      color: var(--sweep-fg) !important;
    }
    [data-invoice-sweep^="card-"]:hover [data-inv-sub],
    [data-invoice-sweep^="card-"]:hover [data-inv-sub] * {
      color: var(--sweep-sub-fg) !important;
    }
    [data-invoice-sweep^="card-"]:hover [data-inv-chip] {
      background-color: var(--sweep-chip-bg) !important;
      border-color: transparent !important;
    }
    [data-invoice-sweep^="card-"]:hover [data-inv-chip],
    [data-invoice-sweep^="card-"]:hover [data-inv-chip] * {
      color: var(--sweep-chip-fg) !important;
    }
    [data-invoice-sweep^="card-"]:hover [data-inv-bar] {
      background-color: var(--sweep-bar) !important;
    }

    /* KPI / Button / Chip independent text & icon recolor on hover */
    [data-invoice-sweep^="kpi-"]:hover *,
    [data-invoice-sweep^="btn-"]:hover *,
    [data-invoice-sweep^="chip-"]:hover * {
      color: var(--sweep-fg) !important;
    }
    [data-invoice-sweep^="kpi-"]:hover [data-inv-sub],
    [data-invoice-sweep^="kpi-"]:hover [data-inv-sub] * {
      color: var(--sweep-sub-fg, var(--sweep-fg)) !important;
    }
    [data-invoice-sweep^="btn-"]:hover,
    [data-invoice-sweep^="kpi-"]:hover,
    [data-invoice-sweep^="chip-"]:hover {
      transform: translateY(-1px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    [data-invoice-sweep],
    [data-invoice-sweep]::before {
      transition: none !important;
      transform: none !important;
    }
  }
`;

export function InvoiceHoverStyles() {
  return Platform.OS === 'web' ? <style>{styles}</style> : null;
}
