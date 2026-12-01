/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import MyAttendance from '../../app/my-attendance';
const { create, act } = require('react-test-renderer');
let mockUser: any;
const mockPanel = jest.fn();
jest.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser, loading: false }) }));
jest.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: require('../theme/types').defaultLightTheme }) }));
jest.mock('../services/staffPortalSession', () => ({ getStaffPortalSession: () => ({}) }));
jest.mock('../components/attendance/AttendancePanel', () => ({ __esModule: true, default: () => { mockPanel(); return null; } }));
jest.mock('expo-router', () => ({ Redirect: ({ href }: { href: string }) => require('react').createElement('Redirect', { href }) }));
afterEach(() => { jest.clearAllMocks(); });
it.each(['student', ' Students ', 'parent', 'PARENT'])('blocks direct personal-attendance route for %s before mounting its controller', async role => {
  mockUser = { userId: 'u', schoolId: 12, accountStatus: 'active', role: { code: role }, roles: [role] };
  let tree: any; await act(async () => { tree = create(<MyAttendance />); });
  expect(tree.root.findByType('Redirect')).toBeDefined(); expect(mockPanel).not.toHaveBeenCalled(); act(() => tree.unmount());
});
it('blocks unauthenticated route access before mounting attendance', async () => {
  mockUser = null; let tree: any; await act(async () => { tree = create(<MyAttendance />); });
  expect(tree.root.findByType('Redirect').props.href).toBe('/welcome'); expect(mockPanel).not.toHaveBeenCalled(); act(() => tree.unmount());
});
it.each(['admin','teacher','principal','staff','accountant','driver','librarian','gate_keeper','applicant','custom_employee'])('mounts the common experience for validated %s', async role => {
  mockUser = { userId: 'u', schoolId: 12, accountStatus: 'active', role: { code: role }, roles: [role] };
  let tree: any; await act(async () => { tree = create(<MyAttendance />); }); expect(mockPanel).toHaveBeenCalledTimes(1); act(() => tree.unmount());
});
