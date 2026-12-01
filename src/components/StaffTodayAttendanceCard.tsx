import React from 'react';
import AttendancePanel from './attendance/AttendancePanel';
interface Props { isDark: boolean; isViewingAsAdmin?: boolean; onAttendanceSuccess?: () => void; autoAction?: 'check_in' | 'check_out' | null }
// Keep the staff portal contract; route parameters never initiate a biometric punch.
export default function StaffTodayAttendanceCard({ isViewingAsAdmin, onAttendanceSuccess }: Props) {
  return <AttendancePanel embedded isViewingAsAdmin={isViewingAsAdmin} onAttendanceSuccess={onAttendanceSuccess} />;
}
