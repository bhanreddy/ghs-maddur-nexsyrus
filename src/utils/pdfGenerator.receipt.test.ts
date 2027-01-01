import * as Print from 'expo-print';
import { FeeService } from '../services/feeService';
import type { FeeTransaction, StudentFee, StudentFeeDueLine } from '../types/models';
import { generateReceiptPDF } from './pdfGenerator';

jest.mock('expo-print', () => ({ printToFileAsync: jest.fn(async () => ({ uri: 'file:///test.pdf' })) }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('./exportCertificate', () => ({ printElementToWindow: jest.fn() }));
jest.mock('../constants/schoolConfig', () => ({
  SCHOOL_CONFIG: { name: 'Test School', address: 'Test address', logo: 'data:image/png;base64,' },
}));
jest.mock('../services/feeService', () => ({ FeeService: { getStudentFees: jest.fn() } }));

const print = jest.mocked(Print.printToFileAsync);
const ledger = jest.mocked(FeeService.getStudentFees);
const transaction: FeeTransaction = {
  id: 'payment',
  student_id: 'student',
  transaction_source: 'arrears',
  academic_year: '2025-2026',
  receipt_no: 'RCT-20270101-1234',
  fee_type: 'Arrears — 2025-2026',
  amount: 5000,
  amount_due: 10000,
  total_paid: 5000,
  balance_due: 5000,
  payment_method: 'upi',
  paid_at: '2027-01-01T09:00:00Z',
  father_name: 'Parent',
  father_mobile: '0000000000',
};
const arrears = [{ id: 'due', due_academic_year: '2025-2026', original_amount: 10000, paid_amount: 5000, balance: 5000 }];
const tuition: StudentFee & StudentFeeDueLine = {
  id: 'current',
  student_id: 'student',
  status: 'partial',
  due_date: '2026-04-01',
  fee_type: 'School fee',
  academic_year: '2026-27',
  amount_due: 24000,
  amount_paid: 5000,
  discount: 7000,
  balance_due: 12000,
};
const historicalTuition: StudentFee & StudentFeeDueLine = {
  ...tuition,
  id: 'past',
  status: 'overdue',
  due_date: '2025-04-01',
  fee_type: 'Carried-forward tuition',
  academic_year: '2025-26',
  amount_due: 10000,
  amount_paid: 0,
  discount: 0,
  balance_due: 10000,
};

beforeEach(() => jest.clearAllMocks());

test('reprints show previous-year figures and include the remaining arrears once in both copies', async () => {
  ledger.mockResolvedValue({
    student: { id: 'student', admission_no: '1', display_name: 'Student' },
    summary: { total_due: 0, total_paid: 0, balance: 0 },
    fees: [tuition, historicalTuition],
    transport_due: { fee_amount: 3000, balance_due: 3000, stop_name: 'Bus stop' },
    arrears,
  });
  await generateReceiptPDF(transaction);
  const html = print.mock.calls[0][0]?.html;
  expect(html?.match(/<td class="fee">Arrears — 2025-2026<\/td><td>₹10,000\.00<\/td><td>₹0\.00<\/td><td>₹5,000\.00<\/td><td>₹5,000\.00<\/td>/g)).toHaveLength(2);
  expect(html?.match(/class="rc-due-val">₹20,000\.00/g)).toHaveLength(2);
  expect(html).not.toContain('Carried-forward tuition');
});

test('an embedded receipt includes a cleared arrears row without adding it to the balance', async () => {
  await generateReceiptPDF({
    ...transaction,
    fee_dues: [tuition, historicalTuition, {
      fee_type: 'Transport Fee', stop_name: 'Bus stop', amount_due: 3000, amount_paid: 0, balance_due: 3000,
    }],
    arrears: [{ ...arrears[0], paid_amount: 10000, balance: 0 }],
  });
  expect(ledger).not.toHaveBeenCalled();
  const html = print.mock.calls[0][0]?.html;
  expect(html?.match(/class="rc-due-val">₹15,000\.00/g)).toHaveLength(2);
  expect(html).toContain('<td class="fee">Arrears — 2025-2026</td>');
});
