import { supabase } from './supabaseConfig';
import { Invoice, InvoiceStatusFilter } from '../types/invoices';

const INVOICE_SELECT = `
  *,
  student:students (
    admission_no,
    person:persons (
      first_name,
      last_name,
      display_name
    )
  ),
  fee_structure:fee_structures (
    amount,
    fee_type:fee_types (
      name,
      description,
      code
    )
  )
`;

export interface InvoicePageResult {
  invoices: Invoice[];
  totalCount: number | null;
}

export interface GetInvoicesOptions {
  status?: InvoiceStatusFilter;
}

function localTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const InvoiceService = {
  /**
   * Fetch paginated invoices (student fees) with optional status filter.
   * Orders by creation date descending.
   */
  async getInvoicesPage(
    page: number = 0,
    pageSize: number = 30,
    options: GetInvoicesOptions = {},
  ): Promise<InvoicePageResult> {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const status = options.status ?? 'all';

    let query = supabase
      .from('student_fees')
      .select(INVOICE_SELECT, { count: 'exact' })
      .is('deleted_at', null);

    if (status === 'overdue') {
      const today = localTodayIso();
      query = query.or(`status.eq.overdue,and(status.in.(pending,partial),due_date.lt.${today})`);
    } else if (status !== 'all') {
      query = query.eq('status', status);
    }

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw error;
    }

    return {
      invoices: (data ?? []) as Invoice[],
      totalCount: typeof count === 'number' ? count : null,
    };
  },

  /**
   * Backward-compatible list helper returning just the invoice array.
   */
  async getInvoices(
    page: number = 0,
    pageSize: number = 30,
    options: GetInvoicesOptions = {},
  ): Promise<Invoice[]> {
    const { invoices } = await this.getInvoicesPage(page, pageSize, options);
    return invoices;
  },

  /**
   * Fetch a single invoice by ID for PDF generation details.
   */
  async getInvoiceById(id: string): Promise<Invoice | null> {
    const { data, error } = await supabase
      .from('student_fees')
      .select(INVOICE_SELECT)
      .eq('id', id)
      .is('deleted_at', null)
      .single();

    if (error) throw error;
    return data as Invoice;
  },
};
