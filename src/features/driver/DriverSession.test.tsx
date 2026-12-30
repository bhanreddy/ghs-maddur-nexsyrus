import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { DriverSession, useDriver } from './DriverSession';
import { api } from '../../services/apiClient';
import { persistentQueryCache } from '../../services/persistentQueryCache';
import { startDriverLocationUpdates, stopDriverLocationUpdates } from '../../services/driverLocationTask';
import { alertCompat } from '../../utils/crossPlatformAlert';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('expo-location', () => ({ getLastKnownPositionAsync: async () => null }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'request' }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { schoolId: 1, userId: 'driver' } }) }));
jest.mock('../../hooks/useDriverLocationPermission', () => ({
  useDriverLocationPermission: () => ({ requestPermissions: async () => true, disclosureModal: null }),
}));
jest.mock('../../utils/lang', () => ({ isTelugu: () => false }));
jest.mock('../../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));
jest.mock('../../services/apiClient', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../../services/busAttendanceService', () => ({
  BusAttendanceService: { isEnabled: async () => ({ enabled: true }) },
}));
jest.mock('../../services/persistentQueryCache', () => ({
  persistentQueryCache: { read: jest.fn(), write: jest.fn() },
}));
jest.mock('../../services/driverLocationTask', () => ({
  setDriverNextStopTarget: jest.fn(),
  startDriverLocationUpdates: jest.fn(async () => {}),
  stopDriverLocationUpdates: jest.fn(async () => {}),
}));

const buses = [
  { id: 'a', bus_no: '01' },
  { id: 'b', bus_no: '02' },
];
const routes = [
  { id: 'one', name: 'Old', bus_id: 'a', direction: 'morning' },
  { id: 'two', name: 'New', bus_id: 'b', direction: 'both' },
];
const trip = { id: 'live', route_id: 'two', bus_id: 'b', trip_direction: 'evening', status: 'in_progress' };
const live = { trip, stops: [{ stop_id: 's', stop_name: 'Live stop', status: 'pending', assigned_students: 1 }] };
const get = jest.mocked(api.get);
const post = jest.mocked(api.post);
const assignments = '/transport/driver/my-bus';
let session: ReturnType<typeof useDriver>;
let tree: ReactTestRenderer;
function Probe() {
  session = useDriver();
  return null;
}
async function render() {
  await act(async () => {
    tree = create(
      <DriverSession>
        <Probe />
      </DriverSession>,
    );
  });
}
async function poll() {
  await act(async () => {
    jest.advanceTimersByTime(10000);
  });
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}
function read(path: string) {
  if (path === assignments) return { buses, routes };
  if (path.endsWith('/status')) return live;
  if (path.includes('/calibration')) return {};
  return [{ id: 's', name: path, student_count: 3 }];
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(persistentQueryCache.read).mockResolvedValue(null);
  get.mockImplementation(async (path) => read(path) as never);
  post.mockResolvedValue(live);
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.clearAllMocks();
  jest.useRealTimers();
});

it('keeps the driver choice when a real 10-second poll in flight resolves, and starts that exact bus and leg once', async () => {
  await render();
  const readResult = { buses, routes };
  const pending = deferred<typeof readResult>();
  get.mockImplementationOnce(() => pending.promise as never);
  await poll();
  expect(get.mock.calls.at(-1)?.[0]).toBe(assignments);
  await act(async () => {
    session.choose('b', 'two', 'evening');
  });
  await act(async () => {
    pending.resolve(readResult);
  });
  await poll();
  expect(session.bus?.id).toBe('b');
  expect(session.leg).toBe('evening');
  expect(session.stops[0].stop_name).toContain('/two/stops?trip_direction=evening');
  await act(async () => {
    session.act('start');
    session.act('start');
  });
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith('/transport/trips/start', {
    request_id: 'request',
    route_id: 'two',
    bus_id: 'b',
    trip_direction: 'evening',
  });
  expect(session.trip?.id).toBe('live');
  expect(startDriverLocationUpdates).toHaveBeenCalledWith('b', 'live');
});

it('discards late stops from the first bus while loading the second', async () => {
  const old = deferred<{ id: string; name: string }[]>();
  get.mockImplementation(async (path) => (path.includes('one/stops') ? old.promise : read(path)) as never);
  await render();
  await act(async () => {
    session.choose('b', 'two', 'evening');
  });
  await act(async () => {
    old.resolve([{ id: 'x', name: 'Wrong stop' }]);
  });
  expect(session.current?.stop_name).toContain('/two/stops?trip_direction=evening');
});

it('does not authorize GPS or trip actions from cached active data, and restores the live trip only after server confirmation', async () => {
  const data = { buses, routes, activeTrip: trip };
  jest.mocked(persistentQueryCache.read).mockResolvedValue({ data, storedAt: 1 });
  get.mockRejectedValueOnce(new Error('offline'));
  await render();
  expect(session.confirmed).toBe(false);
  expect(session.trip).toBeUndefined();
  expect(startDriverLocationUpdates).not.toHaveBeenCalled();
  get.mockResolvedValueOnce(data);
  await poll();
  await act(async () => {
    session.choose('a');
  });
  expect(session.bus?.id).toBe('b');
  expect(session.stops[0].stop_name).toBe('Live stop');
  expect(startDriverLocationUpdates).toHaveBeenCalledTimes(1);
  await poll();
  expect(startDriverLocationUpdates).toHaveBeenCalledTimes(1);
  get.mockResolvedValueOnce({ ...live, trip: { ...trip, status: 'completed' } });
  await poll();
  expect(stopDriverLocationUpdates).toHaveBeenCalledWith('live');
  expect(session.trip).toBeUndefined();
  expect(session.bus?.id).toBe('b');
});

it('does not roll back a started trip when an older assignment poll arrives', async () => {
  await render();
  const pending = deferred<unknown>();
  get.mockImplementationOnce(() => pending.promise as never);
  await poll();
  await act(async () => {
    session.choose('b', 'two', 'evening');
  });
  await act(async () => {
    session.act('start');
  });
  await act(async () => {
    pending.resolve({ buses, routes });
  });
  expect(session.trip?.id).toBe('live');
  expect(session.current?.stop_name).toBe('Live stop');
  await act(async () => {
    session.act('end');
  });
  expect(stopDriverLocationUpdates).not.toHaveBeenCalled();
  post.mockResolvedValueOnce({});
  await act(async () => {
    jest.mocked(alertCompat).mock.calls.at(-1)?.[2]?.[1].onPress?.();
  });
  expect(stopDriverLocationUpdates).toHaveBeenCalledWith('live');
  expect(session.trip).toBeUndefined();
  expect(session.bus?.id).toBe('b');
});
