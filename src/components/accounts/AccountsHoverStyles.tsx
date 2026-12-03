import React from 'react';
import { Platform } from 'react-native';
import { dashboardData } from '../admin-dashboard/DashboardInteractions';
import { accountsPalette } from '../../styles/clayTokens';

export const accountsCardHover = dashboardData({ accountsSweep: 'action' });
export const accountsHoverBar = dashboardData({ accountsHoverBar: 'true' });
export const accountsHoverChip = dashboardData({ accountsHoverChip: 'true' });

const styles = `
  [data-accounts-sweep] {
    isolation: isolate;
    overflow: hidden;
    --accounts-fill: ${accountsPalette.primary};
  }
  [data-accounts-sweep="light-panel"] { --accounts-fill: ${accountsPalette.selected}; }
  [data-accounts-sweep="dark-panel"] { --accounts-fill: ${accountsPalette.nightSelected}; }

  [data-accounts-sweep]::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background-color: var(--accounts-fill);
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 280ms cubic-bezier(.22,.72,.22,1);
  }
  [data-accounts-sweep="action"]:focus-visible {
    outline: 3px solid ${accountsPalette.accent};
    outline-offset: 2px;
  }
  @media (hover: hover) and (pointer: fine) {
    [data-accounts-sweep]:hover::before { transform: scaleX(1); }
    [data-accounts-sweep="action"]:hover * { color: white !important; }
    [data-accounts-sweep="action"]:hover [data-accounts-hover-bar] {
      background-color: ${accountsPalette.gold} !important;
    }
    [data-accounts-sweep="action"]:hover [data-accounts-hover-chip] {
      background-color: ${accountsPalette.ink} !important;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    [data-accounts-sweep]::before { transition: none; }
  }
`;

export function AccountsHoverStyles() {
  return Platform.OS === 'web' ? <style>{styles}</style> : null;
}
