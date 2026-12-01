import * as Location from 'expo-location';
import { acquireAttendanceLocation, assessAttendanceLocation, inspectAttendanceLocation } from './attendanceLocation';
jest.mock('expo-location', () => ({ getForegroundPermissionsAsync: jest.fn(), requestForegroundPermissionsAsync: jest.fn(), hasServicesEnabledAsync: jest.fn(), watchPositionAsync: jest.fn(), Accuracy: { High: 4 } }));
const location = Location as jest.Mocked<typeof Location>;
const policy = { latitude: 0, longitude: 0, radius: 100, maxAgeSeconds: 30, maxAccuracyMeters: 50 };
const fix = () => ({ latitude: 0, longitude: 0, accuracy: 10, timestamp: Date.now(), mocked: false });
beforeEach(() => {
  jest.useFakeTimers(); jest.resetAllMocks();
  location.getForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' } as any);
  location.hasServicesEnabledAsync.mockResolvedValue(true);
});
afterEach(() => jest.useRealTimers());
it.each([
  [{ accuracy: 10 }, 'inside'], [{ longitude: 0.002 }, 'outside'],
  [{ longitude: 0.0008, accuracy: 20 }, 'boundary_uncertain'], [{ accuracy: 60 }, 'poor_accuracy'],
  [{ accuracy: NaN }, 'poor_accuracy'], [{ mocked: true }, 'unavailable'], [{ latitude: 91 }, 'unavailable'],
  [{ timestamp: Date.now() - 40_000 }, 'stale'], [{ timestamp: Date.now() + 60_000 }, 'unavailable'],
])('assesses %j as %s', (override, state) => expect(assessAttendanceLocation({ ...fix(), ...override }, policy).state).toBe(state));
it('accepts an uncertainty circle exactly on the radius and rejects overlap', () => {
  expect(assessAttendanceLocation({ ...fix(), accuracy: 50 }, { ...policy, radius: 50 }).state).toBe('inside');
  expect(assessAttendanceLocation({ ...fix(), accuracy: 50 }, { ...policy, radius: 49 }).state).toBe('boundary_uncertain');
});
it.each([[{ status: 'undetermined', canAskAgain: true }, 'permission_required'], [{ status: 'denied', canAskAgain: false }, 'permission_blocked']])('inspects permission without prompting: %j', async (permission, state) => {
  location.getForegroundPermissionsAsync.mockResolvedValue(permission as any);
  expect(await inspectAttendanceLocation()).toBe(state);
  expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});
it('does not prompt permanently denied users or start GPS while services are disabled', async () => {
  location.getForegroundPermissionsAsync.mockResolvedValue({ status: 'denied', canAskAgain: false } as any);
  await expect(acquireAttendanceLocation({ requestPermission: true })).rejects.toMatchObject({ code: 'permission_blocked' });
  expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  location.getForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' } as any);
  location.hasServicesEnabledAsync.mockResolvedValue(false);
  await expect(acquireAttendanceLocation()).rejects.toMatchObject({ code: 'services_disabled' });
  expect(location.watchPositionAsync).not.toHaveBeenCalled();
});
it('removes a watcher even when a native callback arrives before subscription resolution', async () => {
  const remove = jest.fn();
  location.watchPositionAsync.mockImplementation(async (_options, listener) => { listener({ coords: fix(), timestamp: Date.now() } as any); return { remove }; });
  await expect(acquireAttendanceLocation()).resolves.toMatchObject({ accuracy: 10 });
  await Promise.resolve(); expect(remove).toHaveBeenCalledTimes(1); expect(jest.getTimerCount()).toBe(0);
});
it('cancels acquisition and removes a late-created watcher', async () => {
  let createWatch!: (value: any) => void; const remove = jest.fn();
  location.watchPositionAsync.mockReturnValue(new Promise(resolve => { createWatch = resolve; }));
  const controller = new AbortController(); const request = acquireAttendanceLocation({ signal: controller.signal });
  const assertion = expect(request).rejects.toMatchObject({ code: 'idle' });
  await jest.advanceTimersByTimeAsync(1); controller.abort(); await assertion;
  createWatch({ remove }); await Promise.resolve(); expect(remove).toHaveBeenCalledTimes(1); expect(jest.getTimerCount()).toBe(0);
});
it('times out without accepting cached/stale native readings', async () => {
  const remove = jest.fn();
  location.watchPositionAsync.mockImplementation(async (_options, listener) => { listener({ coords: fix(), timestamp: Date.now() - 60_000 } as any); return { remove }; });
  const assertion = expect(acquireAttendanceLocation()).rejects.toMatchObject({ code: 'unavailable' });
  await jest.advanceTimersByTimeAsync(20_000); await assertion; expect(remove).toHaveBeenCalledTimes(1);
});
