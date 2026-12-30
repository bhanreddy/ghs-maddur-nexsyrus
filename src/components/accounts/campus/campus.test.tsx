import React from 'react';
import CampusPanel from './CampusPanel';
import { buildClasses, mapPage, money } from './model';
import { useCampusDues } from './useCampusDues';
import type { FeeRecoveryOverview } from '../../../services/feeRecoveryService';

const { create, act } = jest.requireActual('react-test-renderer');
const mockPush = jest.fn();
const mockGlide = jest.fn(async (_duration: number) => {});
const mockCancel = jest.fn();
const mockQuery = jest.fn();
let mockSchool = 42;
let mockPermissions: string[];
let mockReduced = true;
let mockWrongClass = false;
const directory = Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1), name: String(i + 1) }));
const overview = {
  school_id: 42,
  summary: { total_outstanding: 210000 },
  class_breakdown: [
    { class_id: '2', class_name: '2', outstanding_amount: 180000, defaulters_count: 13 },
    { class_id: '6', class_name: 'Six', outstanding_amount: 30000, defaulters_count: 1 },
  ],
} as FeeRecoveryOverview;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (cb: () => void) => jest.requireActual('react').useEffect(cb, [cb]),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => mockReduced }));
jest.mock('./ClassMap', () => () => null);
jest.mock('../../../../modules/entrance-haptics', () => ({
  playCampusGlide: (duration: number) => mockGlide(duration),
  cancelEntrance: () => mockCancel(),
}));
jest.mock('../../../utils/haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('../../../hooks/useFeatures', () => ({
  useFeatures: () => ({ isEnabled: () => true, loading: false }),
}));
jest.mock('../../../hooks/usePermissions', () => ({
  usePermissions: () => ({ hasPermission: (code: string) => mockPermissions.includes(code) }),
}));
jest.mock('../../../hooks/useApiQuery', () => ({ useApiQuery: (...args: unknown[]) => mockQuery(...args) }));

function Home({ show = true }: { show?: boolean }) {
  const dues = useCampusDues('operator', mockSchool, show);
  return <CampusPanel dues={dues} waiting={false} dark={false} onTools={jest.fn()} todayCollection="₹250" />;
}

let tree: any;
const buttons = (label: string) =>
  tree.root.findAll((node: any) => node.props.accessibilityLabel === label && !!node.props.onPress);
const press = async (label: string) => {
  await act(async () => buttons(label)[0].props.onPress());
};
beforeEach(() => {
  mockSchool = 42;
  mockPermissions = ['fees.collect', 'fees.view', 'fees.manage'];
  mockReduced = true;
  mockWrongClass = false;
  jest.clearAllMocks();
  mockQuery.mockImplementation((url, key, ttl, user, options) => {
    const row = {
      student_id: 'p1',
      student_name: 'Sam',
      class_id: mockWrongClass ? 'other' : options.query?.class_id,
      total_outstanding: 500,
    };
    return {
      loading: false,
      refetch: jest.fn(),
      data: url.endsWith('classes') ? directory : url.endsWith('overview') ? overview : { data: [row] },
    };
  });
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = undefined;
});

it('keeps zero dues distinct from unavailable data and reaches the last partial map', () => {
  const classes = buildClasses(directory, overview);
  expect(classes[0]).toMatchObject({ amount: 0, count: 0, label: 'Class 1' });
  expect(buildClasses(directory, null)[0].amount).toBeNull();
  expect(mapPage(classes, '12')).toMatchObject({ start: 10, active: { id: '12' } });
  expect(mapPage(classes, '12').page).toHaveLength(2);
  expect(mapPage([], undefined).active).toBeUndefined();
  expect(money(210000)).toBe('₹2,10,000');
});

it('uses the selected class and explicit student for all fee actions', async () => {
  await act(async () => {
    tree = create(<Home />);
  });
  expect(buttons('Select class, Class 2')).toHaveLength(1);
  await press('Next classes');
  await press('Due slips');
  await press('Reminders');
  await press('Collect fees');
  await press('Open Sam fee ledger, ₹500 due');
  expect(mockPush.mock.calls.map(([route]) => route)).toEqual([
    { pathname: '/accounts/fees/fee-due-slips', params: { classId: '6' } },
    { pathname: '/accounts/fees', params: { classId: '6', view: 'recovery' } },
    { pathname: '/accounts/fees', params: { classId: '6' } },
    { pathname: '/accounts/fees/details', params: { studentId: 'p1', name: 'Sam' } },
  ]);
  expect(mockGlide).not.toHaveBeenCalled();
});

it('does not show cached dues when the dashboard hides balances or the school changes', async () => {
  await act(async () => {
    tree = create(<Home show={false} />);
  });
  expect(mockQuery.mock.calls.find(([url]) => url.endsWith('overview'))[4].enabled).toBe(false);
  mockSchool = 43;
  await act(async () => tree.update(<Home />));
  expect(buttons('Retry campus')).toHaveLength(1);
  expect(mockQuery.mock.calls.some(([url]) => url.endsWith('defaulters'))).toBe(false);
});

it('offers class actions and desk shortcuts even when balances are hidden', async () => {
  await act(async () => {
    tree = create(<Home show={false} />);
  });
  expect(buttons('Select class, Class 1')).toHaveLength(1);
  expect(buttons('Due slips')).toHaveLength(1);
  expect(buttons('Reminders')).toHaveLength(1);
  await press('Today’s collection, ₹250');
  await press('Receipts');
  expect(mockPush.mock.calls).toEqual([['/accounts/fees/today-collection'], ['/accounts/receipts']]);
  expect(mockQuery.mock.calls.some(([url]) => url.endsWith('defaulters'))).toBe(false);
});

it('rejects another class’s roster and hides unauthorised actions', async () => {
  mockWrongClass = true;
  mockPermissions = ['fees.view'];
  await act(async () => {
    tree = create(<Home />);
  });
  expect(buttons('Retry students')).toHaveLength(1);
  for (const label of ['Open Sam fee ledger, ₹500 due', 'Reminders', 'Collect fees', 'Today’s collection, ₹250'])
    expect(buttons(label)).toHaveLength(0);
});

it('starts one short native glide on a deliberate change and stops it on exit', async () => {
  mockReduced = false;
  await act(async () => {
    tree = create(<Home />);
  });
  expect(mockGlide).not.toHaveBeenCalled();
  await press('Next classes');
  expect(mockGlide).toHaveBeenCalledWith(240);
  await act(async () => tree.unmount());
  tree = undefined;
  expect(mockCancel).toHaveBeenCalled();
});
