import {
  formatFineCurrency,
  formatFineSource,
  getFineStudentInitials,
  sanitizeFineReason,
} from './finePresentation';

describe('finePresentation helpers', () => {
  it('formats fine source codes into readable labels', () => {
    expect(formatFineSource('FEE_INVOICE')).toBe('Fee Invoice');
    expect(formatFineSource('MANUAL')).toBe('Manual');
    expect(formatFineSource('ID_CARD')).toBe('ID Card');
    expect(formatFineSource('BUS_LATE')).toBe('Bus Late');
  });

  it('cleans legacy NaN days strings from auto-generated fine reasons', () => {
    expect(
      sanitizeFineReason('Late fee for overdue 2nd Term (NaN days past 5-day grace period)'),
    ).toBe('Late fee for overdue 2nd Term (past 5-day grace period)');

    expect(
      sanitizeFineReason('Late fee for overdue 2nd Term (NaN days past 5-day grace period)', {
        calculation_type: 'PER_DAY',
        fineable_days: 4,
      }),
    ).toBe('Late fee for overdue 2nd Term (4 days past 5-day grace period)');
  });

  it('formats INR amounts and student initials safely', () => {
    expect(formatFineCurrency(1250)).toBe('₹1,250');
    expect(formatFineCurrency(1250.5)).toBe('₹1,250.50');
    expect(formatFineCurrency(undefined)).toBe('₹0');
    expect(getFineStudentInitials('Bhanu Reddy')).toBe('BR');
    expect(getFineStudentInitials('Mohan')).toBe('MO');
    expect(getFineStudentInitials('')).toBe('ST');
  });
});
