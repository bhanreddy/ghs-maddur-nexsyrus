import { Invoice } from '../types/invoices';
import {
  buildInvoicesCsv,
  computeInvoiceSummary,
  extractDistinctFeeTypes,
  filterAndSortInvoices,
  formatBillingPeriod,
  formatInvoiceCurrency,
  getEffectiveInvoiceStatus,
  getInvoiceAmounts,
  getInvoiceNumber,
  getInvoiceStudentName,
  isInvoicePastDue,
  matchesInvoiceQuery,
} from './invoicePresentation';

const makeInvoice = (overrides: Partial<Invoice> = {}): Invoice => ({
  id: 'c1c1c999-aaaa-bbbb-cccc-1234567890ab',
  student_id: 'stu-1',
  amount_due: 12000,
  amount_paid: 0,
  discount: 0,
  status: 'pending',
  due_date: '2026-08-15',
  period_month: 8,
  period_year: 2026,
  created_at: '2026-08-01T10:00:00.000Z',
  student: {
    admission_no: 'ADM-101',
    person: {
      first_name: 'Bhanu',
      last_name: 'Reddy',
      display_name: 'Bhanu Reddy',
    },
  },
  fee_structure: {
    amount: 12000,
    fee_type: {
      name: 'Books fee',
      description: 'Annual textbooks & notebooks',
      code: 'BOOKS',
    },
  },
  ...overrides,
});

describe('invoicePresentation helpers', () => {
  it('derives consistent invoice number matching PDF format', () => {
    const inv = makeInvoice();
    expect(getInvoiceNumber(inv)).toBe('INV-2026-C1C1C999');
  });

  it('falls back to composed first and last name when display_name is blank', () => {
    const inv = makeInvoice({
      student: {
        admission_no: 'ADM-202',
        person: {
          first_name: 'Aarav',
          last_name: 'Sharma',
          display_name: '   ',
        },
      },
    });
    expect(getInvoiceStudentName(inv)).toBe('Aarav Sharma');
  });

  it('computes net payable, balance due, and paid percentage accurately', () => {
    const inv = makeInvoice({
      amount_due: 10000,
      discount: 1000,
      amount_paid: 4500,
      status: 'partial',
    });
    expect(getInvoiceAmounts(inv)).toEqual({
      gross: 10000,
      discount: 1000,
      netPayable: 9000,
      paid: 4500,
      balanceDue: 4500,
      paidRatio: 0.5,
      paidPct: 50,
    });
  });

  it('detects past-due pending invoices as overdue while ignoring settled or waived ones', () => {
    const pendingPastDue = makeInvoice({ due_date: '2026-08-10', status: 'pending' });
    const paidPastDue = makeInvoice({
      due_date: '2026-08-10',
      status: 'paid',
      amount_paid: 12000,
    });
    const waivedPastDue = makeInvoice({ due_date: '2026-08-10', status: 'waived' });

    expect(isInvoicePastDue(pendingPastDue, '2026-08-15')).toBe(true);
    expect(getEffectiveInvoiceStatus(pendingPastDue, '2026-08-15')).toBe('overdue');

    expect(isInvoicePastDue(paidPastDue, '2026-08-15')).toBe(false);
    expect(getEffectiveInvoiceStatus(paidPastDue, '2026-08-15')).toBe('paid');

    expect(isInvoicePastDue(waivedPastDue, '2026-08-15')).toBe(false);
    expect(getEffectiveInvoiceStatus(waivedPastDue, '2026-08-15')).toBe('waived');
  });

  it('matches search queries across student name, admission no, invoice code, and fee name', () => {
    const inv = makeInvoice();
    expect(matchesInvoiceQuery(inv, 'bhanu')).toBe(true);
    expect(matchesInvoiceQuery(inv, '#ADM-101')).toBe(true);
    expect(matchesInvoiceQuery(inv, 'c1c1c')).toBe(true);
    expect(matchesInvoiceQuery(inv, 'INV-2026-C1C1C999')).toBe(true);
    expect(matchesInvoiceQuery(inv, 'books')).toBe(true);
    expect(matchesInvoiceQuery(inv, 'transport')).toBe(false);
  });

  it('filters by fee type and sorts by highest balance due or student name', () => {
    const inv1 = makeInvoice({
      id: '11111111-aaaa-bbbb-cccc-000000000001',
      amount_due: 5000,
      amount_paid: 0,
      student: { admission_no: '1', person: { first_name: 'Zoya', last_name: '', display_name: 'Zoya' } },
      fee_structure: { amount: 5000, fee_type: { name: 'Books fee', description: null, code: null } },
    });
    const inv2 = makeInvoice({
      id: '22222222-aaaa-bbbb-cccc-000000000002',
      amount_due: 80000,
      amount_paid: 10000,
      status: 'partial',
      student: { admission_no: '2', person: { first_name: 'Aarav', last_name: '', display_name: 'Aarav' } },
      fee_structure: { amount: 80000, fee_type: { name: 'Tuition Fee', description: null, code: null } },
    });
    const inv3 = makeInvoice({
      id: '33333333-aaaa-bbbb-cccc-000000000003',
      amount_due: 15000,
      amount_paid: 15000,
      status: 'paid',
      student: { admission_no: '3', person: { first_name: 'Meera', last_name: '', display_name: 'Meera' } },
      fee_structure: { amount: 15000, fee_type: { name: 'Books fee', description: null, code: null } },
    });

    expect(extractDistinctFeeTypes([inv1, inv2, inv3])).toEqual(['Books fee', 'Tuition Fee']);

    const byHighest = filterAndSortInvoices([inv1, inv2, inv3], {
      query: '',
      feeType: 'all',
      sortBy: 'highest_due',
      todayIso: '2026-08-05',
    });
    expect(byHighest.map((i) => i.id)).toEqual([inv2.id, inv1.id, inv3.id]);

    const booksOnlyAlpha = filterAndSortInvoices([inv1, inv2, inv3], {
      query: '',
      feeType: 'Books fee',
      sortBy: 'student_asc',
      todayIso: '2026-08-05',
    });
    expect(booksOnlyAlpha.map((i) => i.id)).toEqual([inv3.id, inv1.id]);
  });

  it('aggregates totals and formats currency and billing periods cleanly', () => {
    const invPaid = makeInvoice({
      id: 'aaaa0001-0000-0000-0000-000000000001',
      amount_due: 10000,
      discount: 1000,
      amount_paid: 9000,
      status: 'paid',
    });
    const invPending = makeInvoice({
      id: 'bbbb0002-0000-0000-0000-000000000002',
      amount_due: 5000,
      discount: 0,
      amount_paid: 1500,
      status: 'partial',
      due_date: '2026-08-25',
    });

    const summary = computeInvoiceSummary([invPaid, invPending], '2026-08-10');
    expect(summary.totalGross).toBe(15000);
    expect(summary.totalDiscount).toBe(1000);
    expect(summary.totalBilled).toBe(14000);
    expect(summary.totalCollected).toBe(10500);
    expect(summary.totalBalance).toBe(3500);
    expect(summary.statusCounts.paid).toBe(1);
    expect(summary.statusCounts.partial).toBe(1);

    expect(formatInvoiceCurrency(11234)).toBe('₹11,234');
    expect(formatInvoiceCurrency(11234.5)).toBe('₹11,234.50');
    expect(formatBillingPeriod(8, 2026)).toBe('Aug 2026');
  });

  it('builds well-escaped CSV export with accurate column totals', () => {
    const inv = makeInvoice({
      amount_due: 10000,
      discount: 500,
      amount_paid: 4000,
      status: 'partial',
      student: {
        admission_no: 'ADM,101',
        person: { first_name: 'Bhanu', last_name: 'K', display_name: 'Bhanu "K"' },
      },
    });
    const csv = buildInvoicesCsv([inv], {
      schoolName: 'Geetanjali High School, Maddur',
      filterNote: 'Status: partial',
    });

    expect(csv).toContain('"Geetanjali High School, Maddur"');
    expect(csv).toContain('"Bhanu ""K"""');
    expect(csv).toContain('"ADM,101"');
    expect(csv).toContain('10000.00,500.00,4000.00,5500.00');
  });
});
