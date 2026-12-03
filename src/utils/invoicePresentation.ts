import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { Invoice, InvoiceSortOption, InvoiceStatus } from '../types/invoices';

export interface InvoiceAmounts {
  gross: number;
  discount: number;
  netPayable: number;
  paid: number;
  balanceDue: number;
  paidRatio: number;
  paidPct: number;
}

export interface InvoiceSummary {
  count: number;
  totalGross: number;
  totalBilled: number;
  totalCollected: number;
  totalBalance: number;
  totalDiscount: number;
  statusCounts: Record<'all' | InvoiceStatus, number>;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function getLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getInvoiceNumber(invoice: Pick<Invoice, 'id' | 'created_at'>): string {
  const created = new Date(invoice.created_at);
  const year = Number.isNaN(created.getTime()) ? new Date().getFullYear() : created.getFullYear();
  return `INV-${year}-${String(invoice.id || '').slice(0, 8).toUpperCase()}`;
}

export function getInvoiceStudentName(invoice: Invoice): string {
  const display = invoice.student?.person?.display_name?.trim();
  if (display) return display;
  const composed = [invoice.student?.person?.first_name, invoice.student?.person?.last_name]
    .filter(Boolean)
    .join(' ')
    .trim();
  return composed || 'Student';
}

export function getStudentInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getInvoiceFeeName(invoice: Invoice): string {
  return invoice.fee_structure?.fee_type?.name?.trim() || 'School Fee';
}

export function getInvoiceAmounts(invoice: Pick<Invoice, 'amount_due' | 'amount_paid' | 'discount' | 'status'>): InvoiceAmounts {
  const gross = Math.max(0, Number(invoice.amount_due) || 0);
  const discount = Math.max(0, Number(invoice.discount) || 0);
  const netPayable = Math.max(gross - discount, 0);
  const paid = Math.max(0, Number(invoice.amount_paid) || 0);
  const balanceDue = Math.max(netPayable - paid, 0);
  const paidRatio =
    netPayable > 0
      ? Math.min(paid / netPayable, 1)
      : invoice.status === 'paid' || invoice.status === 'waived'
        ? 1
        : 0;

  return {
    gross,
    discount,
    netPayable,
    paid,
    balanceDue,
    paidRatio,
    paidPct: Math.round(paidRatio * 100),
  };
}

export function isInvoicePastDue(invoice: Invoice, todayIso: string = getLocalTodayIso()): boolean {
  if (!invoice.due_date) return false;
  if (invoice.status === 'paid' || invoice.status === 'waived') return false;
  const { balanceDue } = getInvoiceAmounts(invoice);
  if (balanceDue <= 0) return false;
  const dueDatePart = String(invoice.due_date).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(dueDatePart) && dueDatePart < todayIso;
}

export function getEffectiveInvoiceStatus(invoice: Invoice, todayIso: string = getLocalTodayIso()): InvoiceStatus {
  if (invoice.status === 'waived') return 'waived';
  const { balanceDue, netPayable, paid } = getInvoiceAmounts(invoice);
  if (invoice.status === 'paid' || (balanceDue <= 0 && netPayable > 0)) return 'paid';
  if (invoice.status === 'overdue' || isInvoicePastDue(invoice, todayIso)) return 'overdue';
  if (invoice.status === 'partial' || paid > 0) return 'partial';
  return 'pending';
}

export function formatInvoiceCurrency(value: number): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return '₹0';
  const hasPaise = Math.round(num * 100) % 100 !== 0;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatInvoiceDate(value?: string | null): string {
  if (!value) return '—';
  const raw = String(value).trim();
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatBillingPeriod(month?: number | null, year?: number | null): string | null {
  if (month && month >= 1 && month <= 12 && year) {
    return `${SHORT_MONTHS[month - 1]} ${year}`;
  }
  if (year) return String(year);
  return null;
}

export function matchesInvoiceQuery(invoice: Invoice, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const normalizedQ = q.replace(/^#/, '');

  const studentName = getInvoiceStudentName(invoice).toLowerCase();
  const firstName = (invoice.student?.person?.first_name || '').toLowerCase();
  const lastName = (invoice.student?.person?.last_name || '').toLowerCase();
  const admNo = String(invoice.student?.admission_no || '').toLowerCase();
  const invoiceNo = getInvoiceNumber(invoice).toLowerCase();
  const rawId = String(invoice.id || '').toLowerCase();
  const feeName = getInvoiceFeeName(invoice).toLowerCase();
  const feeCode = String(invoice.fee_structure?.fee_type?.code || '').toLowerCase();
  const feeDesc = String(invoice.fee_structure?.fee_type?.description || '').toLowerCase();

  return (
    studentName.includes(q) ||
    firstName.includes(q) ||
    lastName.includes(q) ||
    (normalizedQ.length > 0 && admNo.includes(normalizedQ)) ||
    invoiceNo.includes(q) ||
    rawId.includes(q) ||
    feeName.includes(q) ||
    feeCode.includes(q) ||
    feeDesc.includes(q)
  );
}

export function extractDistinctFeeTypes(invoices: Invoice[]): string[] {
  const names = new Set<string>();
  for (const inv of invoices) {
    const name = inv.fee_structure?.fee_type?.name?.trim();
    if (name) names.add(name);
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b));
}

export function sortInvoices(
  invoices: Invoice[],
  sortBy: InvoiceSortOption,
  todayIso: string = getLocalTodayIso(),
): Invoice[] {
  const copy = [...invoices];
  copy.sort((a, b) => {
    switch (sortBy) {
      case 'highest_due': {
        const diff = getInvoiceAmounts(b).balanceDue - getInvoiceAmounts(a).balanceDue;
        if (diff !== 0) return diff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      case 'due_date': {
        const aDue = a.due_date ? new Date(`${String(a.due_date).slice(0, 10)}T12:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
        const bDue = b.due_date ? new Date(`${String(b.due_date).slice(0, 10)}T12:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
        const aStatus = getEffectiveInvoiceStatus(a, todayIso);
        const bStatus = getEffectiveInvoiceStatus(b, todayIso);
        const aSettled = aStatus === 'paid' || aStatus === 'waived';
        const bSettled = bStatus === 'paid' || bStatus === 'waived';
        if (aSettled !== bSettled) return aSettled ? 1 : -1;
        if (aDue !== bDue) return aDue - bDue;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      case 'student_asc': {
        const cmp = getInvoiceStudentName(a).localeCompare(getInvoiceStudentName(b));
        if (cmp !== 0) return cmp;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      case 'newest':
      default:
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }
  });
  return copy;
}

export function filterAndSortInvoices(
  invoices: Invoice[],
  options: {
    query: string;
    feeType: string;
    sortBy: InvoiceSortOption;
    todayIso?: string;
  },
): Invoice[] {
  const todayIso = options.todayIso ?? getLocalTodayIso();
  const filtered = invoices.filter((inv) => {
    if (options.feeType !== 'all' && getInvoiceFeeName(inv) !== options.feeType) {
      return false;
    }
    if (options.query.trim() && !matchesInvoiceQuery(inv, options.query)) {
      return false;
    }
    return true;
  });
  return sortInvoices(filtered, options.sortBy, todayIso);
}

export function computeInvoiceSummary(
  invoices: Invoice[],
  todayIso: string = getLocalTodayIso(),
): InvoiceSummary {
  const statusCounts: Record<'all' | InvoiceStatus, number> = {
    all: invoices.length,
    pending: 0,
    partial: 0,
    paid: 0,
    overdue: 0,
    waived: 0,
  };

  let totalGross = 0;
  let totalBilled = 0;
  let totalCollected = 0;
  let totalBalance = 0;
  let totalDiscount = 0;

  for (const inv of invoices) {
    const amounts = getInvoiceAmounts(inv);
    const effectiveStatus = getEffectiveInvoiceStatus(inv, todayIso);
    statusCounts[effectiveStatus] += 1;
    totalGross += amounts.gross;
    totalBilled += amounts.netPayable;
    totalCollected += amounts.paid;
    totalBalance += effectiveStatus === 'waived' ? 0 : amounts.balanceDue;
    totalDiscount += amounts.discount;
  }

  return {
    count: invoices.length,
    totalGross,
    totalBilled,
    totalCollected,
    totalBalance,
    totalDiscount,
    statusCounts,
  };
}

function escapeCsvCell(value: unknown): string {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildInvoicesCsv(
  invoices: Invoice[],
  meta: { schoolName: string; filterNote?: string },
): string {
  const todayIso = getLocalTodayIso();
  const summary = computeInvoiceSummary(invoices, todayIso);
  const lines: string[] = [
    escapeCsvCell(meta.schoolName),
    `Report,Fee Invoices`,
    `Exported,${escapeCsvCell(formatInvoiceDate(todayIso))}`,
    ...(meta.filterNote ? [`Filters,${escapeCsvCell(meta.filterNote)}`] : []),
    '',
    [
      'Invoice No',
      'Student Name',
      'Admission No',
      'Fee Type',
      'Billing Period',
      'Issued Date',
      'Due Date',
      'Status',
      'Gross Amount',
      'Discount',
      'Paid Amount',
      'Balance Due',
    ]
      .map(escapeCsvCell)
      .join(','),
  ];

  for (const inv of invoices) {
    const amounts = getInvoiceAmounts(inv);
    const status = getEffectiveInvoiceStatus(inv, todayIso);
    const period = formatBillingPeriod(inv.period_month, inv.period_year) || '—';
    lines.push(
      [
        getInvoiceNumber(inv),
        getInvoiceStudentName(inv),
        inv.student?.admission_no || '—',
        getInvoiceFeeName(inv),
        period,
        formatInvoiceDate(inv.created_at),
        formatInvoiceDate(inv.due_date),
        status.toUpperCase(),
        amounts.gross.toFixed(2),
        amounts.discount.toFixed(2),
        amounts.paid.toFixed(2),
        amounts.balanceDue.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  lines.push('');
  lines.push(
    [
      'TOTALS',
      `${summary.count} invoice${summary.count === 1 ? '' : 's'}`,
      '',
      '',
      '',
      '',
      '',
      '',
      summary.totalGross.toFixed(2),
      summary.totalDiscount.toFixed(2),
      summary.totalCollected.toFixed(2),
      summary.totalBalance.toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return lines.join('\n');
}

export async function exportInvoicesCsv(
  invoices: Invoice[],
  meta: { schoolName: string; filterNote?: string },
): Promise<void> {
  const csv = buildInvoicesCsv(invoices, meta);
  const todayIso = getLocalTodayIso();
  const fileName = `invoices_${todayIso}.csv`;

  if (Platform.OS === 'web') {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
    return;
  }

  const Sharing = await import('expo-sharing');
  const path = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(path, csv, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(path, {
      dialogTitle: 'Export Invoices CSV',
      mimeType: 'text/csv',
      UTI: 'public.comma-separated-values-text',
    });
  }
}
