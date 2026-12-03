import type { Fine } from '../../types/fines';

const SOURCE_LABELS: Record<string, string> = {
  MANUAL: 'Manual',
  FEE_INVOICE: 'Fee Invoice',
  LIBRARY: 'Library',
  TRANSPORT: 'Transport',
  HOSTEL: 'Hostel',
  DISCIPLINE: 'Discipline',
  ID_CARD: 'ID Card',
  GENERAL: 'General',
};

export function formatFineCurrency(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return '₹0';
  const hasPaise = Math.round(num * 100) % 100 !== 0;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatFineSource(sourceType?: string | null): string {
  const key = String(sourceType || 'MANUAL')
    .trim()
    .toUpperCase();
  if (SOURCE_LABELS[key]) return SOURCE_LABELS[key];
  return key
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Clean legacy auto-generated reason strings that stored "(NaN days past ...)"
 * when due_date was missing during penalty generation.
 */
export function sanitizeFineReason(
  reason?: string | null,
  calculationDetails?: Fine['calculation_details'],
): string {
  const raw = String(reason || '').trim();
  if (!raw) return '';

  const validDays = Number(calculationDetails?.fineable_days);
  if (Number.isFinite(validDays) && validDays >= 0) {
    return raw.replace(/\bNaN\s+days\b/gi, `${validDays} day${validDays === 1 ? '' : 's'}`);
  }

  return raw
    .replace(/\(\s*NaN\s+days\s+/gi, '(')
    .replace(/\bNaN\s+days\s+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatFineDate(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getFineStudentInitials(name?: string | null): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
