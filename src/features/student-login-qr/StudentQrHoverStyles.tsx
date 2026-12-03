import React from 'react';
import { Platform } from 'react-native';
import { SCHOOL_CONFIG } from '../../constants/schoolConfig';
import { accountsPalette } from '../../styles/clayTokens';
import { dashboardData } from '../../components/admin-dashboard/DashboardInteractions';

const SCHOOL_DEEP_INK = SCHOOL_CONFIG.theme.ribbonGradient[0]; // #3D1266
const SCHOOL_PLUM = accountsPalette.plum; // #4A1A75
const SCHOOL_PRIMARY = SCHOOL_CONFIG.theme.ribbonGradient[1]; // #6B2FA0
const SCHOOL_GOLD = SCHOOL_CONFIG.theme.accent; // #F9A825
const SCHOOL_WARM_GOLD = SCHOOL_CONFIG.theme.ribbonTagline; // #FFE082

export type QrCardSweepVariant =
  | 'card-purple'
  | 'card-plum'
  | 'card-violet'
  | 'card-ink'
  | 'card-gold';

export const QR_CARD_SWEEP_CYCLE: readonly QrCardSweepVariant[] = [
  'card-purple',
  'card-plum',
  'card-violet',
  'card-ink',
  'card-gold',
];

export type QrControlSweepVariant =
  | 'hero'
  | 'privacy'
  | 'total'
  | 'search'
  | 'stat-ink'
  | 'stat-emerald'
  | 'stat-violet'
  | 'stat-gold'
  | 'filter-year'
  | 'filter-class'
  | 'filter-section'
  | 'status-active'
  | 'btn-select-page'
  | 'btn-select-all'
  | 'btn-refresh'
  | 'btn-issue'
  | 'btn-download'
  | 'btn-clear'
  | 'btn-pager-prev'
  | 'btn-pager-next'
  | 'act-view'
  | 'act-create'
  | 'act-setup'
  | 'btn-modal-card'
  | 'btn-modal-png'
  | 'btn-modal-print'
  | 'btn-modal-replace'
  | 'btn-modal-close'
  | 'chip-0'
  | 'chip-1'
  | 'chip-2'
  | 'chip-selected';

export const qrSweep = (variant: QrCardSweepVariant | QrControlSweepVariant, isDark = false) =>
  dashboardData(isDark ? { qrSweep: variant, qrDark: 'true' } : { qrSweep: variant });

const styles = `
  [data-qr-sweep] {
    --qr-bg: var(--qr-light-bg);
    position: relative;
    isolation: isolate;
    overflow: hidden;
    transition: border-color 160ms ease;
  }

  [data-qr-sweep]::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background-color: var(--qr-bg, ${SCHOOL_PRIMARY});
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 280ms cubic-bezier(.22,.72,.22,1);
  }

  [data-qr-sweep]:focus-visible {
    outline: 3px solid ${SCHOOL_GOLD};
    outline-offset: 2px;
  }

  [data-qr-sweep="hero"] { --qr-bg: ${SCHOOL_PLUM}; }
  [data-qr-sweep="privacy"] { --qr-bg: #D1FAE5; }
  [data-qr-sweep="total"] { --qr-bg: ${SCHOOL_DEEP_INK}; }
  [data-qr-sweep="search"] { --qr-bg: rgba(107,47,160,0.09); --qr-border: ${SCHOOL_PRIMARY}; }

  /* Surface fills keep the same foreground colors throughout the sweep. */
  [data-qr-sweep][data-qr-dark="true"] {
    --qr-bg: var(--qr-dark-bg);
    --qr-hover-border: var(--qr-dark-border);
  }

  [data-qr-sweep="card-purple"], [data-qr-sweep="filter-class"],
  [data-qr-sweep="btn-refresh"], [data-qr-sweep="btn-modal-png"],
  [data-qr-sweep="chip-0"] {
    --qr-light-bg: #ECDEF7;
    --qr-dark-bg: #412953;
    --qr-border: #9C72BD;
    --qr-dark-border: #A787BD;
  }
  [data-qr-sweep="card-plum"], [data-qr-sweep="btn-pager-prev"],
  [data-qr-sweep="btn-select-page"], [data-qr-sweep="chip-1"] {
    --qr-light-bg: #F4E2F0;
    --qr-dark-bg: #482A43;
    --qr-border: #AC769F;
    --qr-dark-border: #B483AC;
  }
  [data-qr-sweep="card-violet"], [data-qr-sweep="btn-pager-next"],
  [data-qr-sweep="btn-select-all"] {
    --qr-light-bg: #E6DFFB;
    --qr-dark-bg: #372A54;
    --qr-border: #947BC0;
    --qr-dark-border: #A18BCB;
  }
  [data-qr-sweep="card-ink"], [data-qr-sweep="filter-year"] {
    --qr-light-bg: #E7DDED;
    --qr-dark-bg: #38283F;
    --qr-border: #9679AA;
    --qr-dark-border: #9A80AA;
  }
  [data-qr-sweep="card-gold"], [data-qr-sweep="stat-gold"],
  [data-qr-sweep="filter-section"], [data-qr-sweep="btn-modal-print"],
  [data-qr-sweep="chip-2"] {
    --qr-light-bg: #FFF0CA;
    --qr-dark-bg: #44341F;
    --qr-border: #C59138;
    --qr-dark-border: #BD964E;
  }
  [data-qr-sweep="stat-emerald"], [data-qr-sweep="status-active"] {
    --qr-light-bg: #D5F3E6;
    --qr-dark-bg: #1D4035;
    --qr-border: #49A486;
    --qr-dark-border: #66AE96;
  }

  [data-qr-sweep="stat-ink"] {
    --qr-light-bg: #E8DBEF;
    --qr-dark-bg: #3E2C4D;
    --qr-border: #A17AB8;
    --qr-dark-border: #A789BC;
  }
  [data-qr-sweep="stat-violet"] {
    --qr-light-bg: #EADFFA;
    --qr-dark-bg: #422C59;
    --qr-border: #9B7AC7;
    --qr-dark-border: #AB8BCF;
  }
  [data-qr-sweep="btn-clear"], [data-qr-sweep="btn-modal-replace"] {
    --qr-light-bg: #FFE1E8;
    --qr-dark-bg: #522938;
    --qr-border: #CC7789;
    --qr-dark-border: #C57689;
  }
  [data-qr-sweep="btn-issue"] {
    --qr-light-bg: #FFE7A8;
    --qr-dark-bg: #503B27;
    --qr-border: #BE8632;
    --qr-dark-border: #D0A259;
  }

  [data-qr-sweep="act-view"] {
    --qr-light-bg: #FFDC79;
    --qr-dark-bg: #5C4224;
    --qr-border: #A96C10;
    --qr-dark-border: #D5A647;
  }
  [data-qr-sweep="act-create"] {
    --qr-light-bg: #DECAF2;
    --qr-dark-bg: #563471;
    --qr-border: #8C58B3;
    --qr-dark-border: #B68BD1;
  }
  [data-qr-sweep="act-setup"] {
    --qr-light-bg: #FFDEB5;
    --qr-dark-bg: #593724;
    --qr-border: #B26635;
    --qr-dark-border: #CF986E;
  }

  [data-qr-sweep="btn-download"], [data-qr-sweep="btn-modal-card"] {
    --qr-bg: ${SCHOOL_DEEP_INK};
    --qr-border: ${SCHOOL_GOLD};
  }
  [data-qr-sweep="btn-modal-close"], [data-qr-sweep="chip-selected"] {
    --qr-bg: ${SCHOOL_PLUM};
    --qr-border: ${SCHOOL_GOLD};
  }
  [data-qr-sweep="chip-selected"][data-qr-dark="true"] {
    --qr-bg: ${SCHOOL_DEEP_INK};
    --qr-hover-border: ${SCHOOL_WARM_GOLD};
  }

  @media (hover: hover) and (pointer: fine) {
    [data-qr-sweep]:not([aria-disabled="true"]):hover::before {
      transform: scaleX(1);
    }

    [data-qr-sweep]:not([aria-disabled="true"], [data-qr-sweep^="card-"], [data-qr-sweep^="stat-"]):hover {
      border-color: var(--qr-hover-border, var(--qr-border, ${SCHOOL_PRIMARY})) !important;
    }

    /* Keep the status stripe visible while the row or summary card fills. */
    :is([data-qr-sweep^="card-"], [data-qr-sweep^="stat-"]):hover {
      border-top-color: var(--qr-hover-border, var(--qr-border)) !important;
      border-right-color: var(--qr-hover-border, var(--qr-border)) !important;
      border-bottom-color: var(--qr-hover-border, var(--qr-border)) !important;
    }

  }

  @media (prefers-reduced-motion: reduce) {
    [data-qr-sweep],
    [data-qr-sweep]::before {
      transition: none !important;
    }
  }
`;

export function StudentQrHoverStyles() {
  return Platform.OS === 'web' ? <style>{styles}</style> : null;
}
