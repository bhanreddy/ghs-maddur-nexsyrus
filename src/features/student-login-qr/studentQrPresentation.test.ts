import {
  brandedLoginQrSchool,
  computeQrPageCounts,
  filterStudentsByStatus,
  formatQrExpiry,
  getStudentInitials,
  isPlaceholderSchoolName,
  loginQrStatus,
  uniqPickerOptions,
} from './studentQrPresentation';
import type { IssuedLoginQr, LoginQrStudent } from './types';

function makeStudent(overrides: Partial<LoginQrStudent> = {}): LoginQrStudent {
  return {
    id: 'stu-1',
    name: 'Aaron David',
    admission_no: '207',
    class_id: 'cls-10',
    class_name: '10',
    section_id: 'sec-a',
    section_name: 'A',
    academic_year_id: 'ay-1',
    login_email: 'aarondavid207@gmail.com',
    login_configured: true,
    qr_ready: false,
    qr_expires_at: null,
    ...overrides,
  };
}

describe('studentQrPresentation', () => {
  it('deduplicates picker options by value while preserving first-seen key order', () => {
    expect(
      uniqPickerOptions([
        { value: '10', label: '10' },
        { value: '9', label: '9' },
        { value: '10', label: 'Class 10' },
      ]),
    ).toEqual([
      { value: '10', label: 'Class 10' },
      { value: '9', label: '9' },
    ]);
  });

  it('detects placeholder school names and applies school fallback branding', () => {
    expect(isPlaceholderSchoolName('Default School Name')).toBe(true);
    expect(isPlaceholderSchoolName('  ')).toBe(true);
    expect(isPlaceholderSchoolName('Geetanjali High School')).toBe(false);

    const resolved = brandedLoginQrSchool({ id: 7, name: 'Default School', logo_url: null });
    expect(resolved.id).toBe(7);
    expect(resolved.name.length).toBeGreaterThan(0);

    const custom = brandedLoginQrSchool({ id: 9, name: 'Geetanjali High School', logo_url: '/logo.png' });
    expect(custom.name).toBe('Geetanjali High School');
    expect(custom.logo_url).toBe('/logo.png');
  });

  it('formats valid expiry dates and returns null for invalid dates', () => {
    expect(formatQrExpiry(null)).toBeNull();
    expect(formatQrExpiry('not-a-date')).toBeNull();
    expect(formatQrExpiry('2027-03-15T10:00:00Z')).toContain('2027');
  });

  it('computes status tone, helper copy, page counts, and status filters accurately', () => {
    const sReady = makeStudent({
      id: '1',
      qr_ready: true,
      qr_expires_at: '2027-04-10T00:00:00Z',
    });
    const sIdle = makeStudent({ id: '2', qr_ready: false });
    const sWarn = makeStudent({
      id: '3',
      login_configured: false,
      login_email: null,
    });
    const issued = new Map<string, IssuedLoginQr>();

    expect(loginQrStatus(sReady, issued)).toMatchObject({ label: 'QR issued', tone: 'ready' });
    expect(loginQrStatus(sIdle, issued)).toMatchObject({ label: 'Login set up', tone: 'idle' });
    expect(loginQrStatus(sWarn, issued)).toMatchObject({ label: 'Needs login', tone: 'warn' });

    const issuedForIdle: IssuedLoginQr = {
      qrPayload: 'payload',
      credentialId: 'cred-2',
      expiresAt: '2027-05-01T00:00:00Z',
      created: true,
      student: {
        id: '2',
        name: sIdle.name,
        admissionNo: sIdle.admission_no,
        className: sIdle.class_name,
        sectionName: sIdle.section_name,
      },
    };
    issued.set('2', issuedForIdle);
    expect(loginQrStatus(sIdle, issued).tone).toBe('ready');

    const students = [sReady, sIdle, sWarn];
    expect(computeQrPageCounts(students, issued)).toEqual({
      onPage: 3,
      ready: 2,
      idle: 0,
      warn: 1,
    });

    expect(filterStudentsByStatus(students, issued, 'all')).toHaveLength(3);
    expect(filterStudentsByStatus(students, issued, 'ready')).toHaveLength(2);
    expect(filterStudentsByStatus(students, issued, 'warn')).toEqual([sWarn]);
  });

  it('derives clean 1-2 character uppercase initials', () => {
    expect(getStudentInitials('Aaron David')).toBe('AD');
    expect(getStudentInitials('Anil')).toBe('AN');
    expect(getStudentInitials('   ')).toBe('ST');
  });
});
