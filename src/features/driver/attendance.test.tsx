import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Attendance from '../../../app/driver/bus-attendance';
import { BusAttendanceService } from '../../services/busAttendanceService';
import { alertCompat } from '../../utils/crossPlatformAlert';
import { Tap } from './ui';

const mockStops = [
  { stop_id: 'one', stop_name: 'First', status: 'pending' },
  { stop_id: 'two', stop_name: 'Second', status: 'pending' },
];
const mockSession = {
  attendance: true,
  selection: {},
  current: mockStops[0],
  stops: mockStops,
  trip: { id: 'trip', route_id: 'route', trip_date: '2026-01-02' },
};
jest.mock('./DriverSession', () => ({ useDriver: () => mockSession }));
jest.mock('expo-router', () => ({ useRouter: () => ({}) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('../../components/LanguageToggle', () => () => null);
jest.mock('../../components/ReadAloudButton', () => () => null);
jest.mock('../app-tour', () => ({ TourTarget: ({ children }: React.PropsWithChildren) => children }));
jest.mock('../../hooks/useTheme', () => ({
  useTheme: () => ({ theme: jest.requireActual('../../theme/types').defaultLightTheme, isDark: false }),
}));
jest.mock('../../services/busAttendanceService', () => ({
  BusAttendanceService: { getStopStudents: jest.fn(), markAttendance: jest.fn() },
}));
jest.mock('../../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));

const roster = (name: string) => [
  {
    student_id: name,
    student_name: name,
    admission_no: '101',
    photo_url: null,
    class_name: null,
    section_name: null,
    attendance_status: null,
    attendance_id: null,
    marked_at: null,
  },
];
let tree: ReactTestRenderer;
const button = (label: string) =>
  tree.root.findAllByType(Tap).find((node) => node.props.accessibilityLabel === label);
const press = async (label: string) => {
  const control = button(label);
  expect(control).toBeDefined();
  expect(control?.props.disabled).toBeFalsy();
  await act(async () => {
    control?.props.onPress();
  });
};
beforeEach(() => {
  jest
    .mocked(BusAttendanceService.getStopStudents)
    .mockImplementation(async (id) => roster(id === 'one' ? 'Asha' : 'Kiran'));
  jest.mocked(BusAttendanceService.markAttendance).mockResolvedValue({ success: true, count: 1 });
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.clearAllMocks();
});

it('ignores an old stop response and only submits explicitly marked students for the selected stop', async () => {
  let finish!: (value: ReturnType<typeof roster>) => void;
  jest.mocked(BusAttendanceService.getStopStudents).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await act(async () => {
    tree = create(<Attendance />);
  });
  await press('driver_ui.next_stop_full');
  await act(async () => {
    finish(roster('Asha'));
  });
  expect(button('Asha, driver_ui.mark_present')).toBeUndefined();
  expect(button('driver_ui.remaining_count')?.props.disabled).toBe(true);
  await press('Kiran, driver_ui.mark_present');
  await press('driver_ui.save_attendance');
  expect(BusAttendanceService.markAttendance).toHaveBeenCalledWith({
    trip_id: 'trip',
    route_id: 'route',
    date: '2026-01-02',
    stop_id: 'two',
    attendance: [{ student_id: 'Kiran', status: 'present' }],
  });
});

it('requires confirmation before dropping unsaved attendance when switching stops', async () => {
  await act(async () => {
    tree = create(<Attendance />);
  });
  await press('Asha, driver_ui.mark_absent');
  await press('driver_ui.next_stop_full');
  expect(alertCompat).toHaveBeenCalledTimes(1);
  expect(BusAttendanceService.getStopStudents).toHaveBeenCalledTimes(1);
  expect(button('Asha, driver_ui.mark_absent')?.props.accessibilityState.checked).toBe(true);
  await act(async () => {
    jest.mocked(alertCompat).mock.calls[0][2]?.[1].onPress?.();
  });
  expect(BusAttendanceService.getStopStudents).toHaveBeenLastCalledWith('two', 'trip');
  expect(BusAttendanceService.markAttendance).not.toHaveBeenCalled();
});
