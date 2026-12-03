import { InvoiceStatus } from '../../../types/invoices';
import { SCHOOL_CONFIG } from '../../../constants/schoolConfig';
import { accountsPalette } from '../../../styles/clayTokens';

export interface InvoiceStatusTheme {
  label: string;
  accent: string;
  icon: 'checkmark-circle' | 'pie-chart' | 'time' | 'alert-circle' | 'ribbon';
  light: { bg: string; text: string; border: string };
  dark: { bg: string; text: string; border: string };
}

export const INVOICE_STATUS_META: Record<InvoiceStatus, InvoiceStatusTheme> = {
  paid: {
    label: 'Paid',
    accent: '#087856',
    icon: 'checkmark-circle',
    light: { bg: '#DCFCE7', text: '#065F46', border: '#A7F3D0' },
    dark: { bg: 'rgba(16, 185, 129, 0.18)', text: '#6EE7B7', border: 'rgba(16, 185, 129, 0.35)' },
  },
  partial: {
    label: 'Partial',
    accent: SCHOOL_CONFIG.theme.accent, // #F9A825 school golden-amber
    icon: 'pie-chart',
    light: { bg: '#FFF4D6', text: '#8C4A00', border: '#FCD34D' },
    dark: { bg: 'rgba(249, 168, 37, 0.2)', text: '#FFE082', border: 'rgba(249, 168, 37, 0.42)' },
  },
  pending: {
    label: 'Pending',
    accent: accountsPalette.primary, // #6B2FA0 school primary purple
    icon: 'time',
    light: { bg: accountsPalette.selected, text: accountsPalette.plum, border: '#D8B4FE' },
    dark: { bg: 'rgba(155, 89, 182, 0.22)', text: '#E9D5FF', border: 'rgba(192, 132, 252, 0.36)' },
  },
  overdue: {
    label: 'Overdue',
    accent: '#DC2626',
    icon: 'alert-circle',
    light: { bg: '#FEE2E2', text: '#991B1B', border: '#FECACA' },
    dark: { bg: 'rgba(239, 68, 68, 0.2)', text: '#FCA5A5', border: 'rgba(248, 113, 113, 0.38)' },
  },
  waived: {
    label: 'Waived',
    accent: SCHOOL_CONFIG.theme.ribbonGradient[2], // #7B2FB5 school royal violet
    icon: 'ribbon',
    light: { bg: '#F3E8FF', text: SCHOOL_CONFIG.theme.ribbonGradient[0], border: '#DDD6FE' },
    dark: { bg: 'rgba(123, 47, 181, 0.24)', text: '#DFC2F3', border: 'rgba(192, 132, 252, 0.38)' },
  },
};
