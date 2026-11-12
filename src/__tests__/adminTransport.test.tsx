/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text, TextInput, StyleSheet } from 'react-native';
import Screen from '../../app/admin/transport';
import { TransportService, BusItem } from '../services/commonServices';
import { api } from '../services/apiClient';
const { act, create } = require('react-test-renderer');

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon', MaterialIcons: 'Icon' }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAvoidingView: 'View' }));
jest.mock('../features/app-tour', () => ({ TourTarget: ({ children }: any) => children, TourScrollView: require('react-native').ScrollView }));
jest.mock('../components/AdminHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/LogoLoader', () => ({ __esModule: true, default: () => null }));
jest.mock('../hooks/useTheme', () => ({ useTheme: jest.fn(() => ({ theme: require('../theme/themes').lightTheme, isDark: false })) }));
jest.mock('../services/commonServices', () => ({ TransportService: { getAllBuses: jest.fn() } }));
jest.mock('../services/apiClient', () => ({ api: { get: jest.fn() } }));
jest.mock('../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));

const buses: BusItem[] = Array.from({ length: 24 }, (_, index) => ({
  id: `bus-${index + 1}`, bus_no: `Bus ${index + 1}`, registration_no: `TS-${index + 1}`,
  capacity: 40, is_active: index !== 23, route_name: `Route ${index + 1}`, route_id: `route-${index + 1}`,
  driver_name: index === 9 ? '' : `Driver ${index + 1}`, driver_phone: '',
}));
const routes = Array.from({ length: 24 }, (_, index) => ({
  id: `route-${index + 1}`, name: `Route ${index + 1}`, bus_no: `Bus ${index + 1}`,
  direction: index % 2 ? 'evening' : 'morning', stop_count: 4, student_count: 20,
}));
let tree: any;
function control(label: string) {
  return tree.root.findAll((node: any) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
}
function text() {
  return tree.root.findAllByType(Text).flatMap((node: any) => [node.props.children].flat(Infinity)).filter((value: any) => typeof value === 'string' || typeof value === 'number').join(' ').replace(/\s+/g, ' ');
}
function search(label: string, value: string) {
  return act(async () => tree.root.findAllByType(TextInput).find((node: any) => node.props.accessibilityLabel === label).props.onChangeText(value));
}
const press = async (label: string) => { await act(async () => { control(label).props.onPress(); }); };
const render = async () => { await act(async () => { tree = create(<Screen />); }); };

beforeEach(() => {
  jest.clearAllMocks();
  require('../hooks/useTheme').useTheme.mockReturnValue({ theme: require('../theme/themes').lightTheme, isDark: false });
  jest.mocked(TransportService.getAllBuses).mockResolvedValue(buses);
  jest.mocked(api.get).mockImplementation(async (path: string) => path === '/transport/routes' ? routes : [] as any);
});
afterEach(() => { act(() => tree?.unmount()); });

it('renders every bus beyond the old eight-row batch, including bus 10 and bus 24', async () => {
  await render();
  for (const bus of buses) expect(control(`Edit bus ${bus.bus_no}`)).toBeDefined();
  expect(text()).toContain('Showing 24 of 24 buses');
  expect(text()).toContain('All 24 buses shown');
  expect(text().indexOf('Bus 2')).toBeLessThan(text().indexOf('Bus 10'));
});

it('renders every route and keeps the last route accessible after switching tabs', async () => {
  await render();
  await press('Routes');
  for (const route of routes) expect(control(`Open route ${route.name}`)).toBeDefined();
  expect(text()).toContain('Showing 24 of 24 routes');
  expect(text()).toContain('All 24 routes shown');
  await press('Buses');
  expect(control('Edit bus Bus 24')).toBeDefined();
});

it('shows all ten buses and routes for the reported fleet size', async () => {
  jest.mocked(TransportService.getAllBuses).mockResolvedValue(buses.slice(0, 10));
  jest.mocked(api.get).mockImplementation(async (path: string) => path === '/transport/routes' ? routes.slice(0, 10) : [] as any);
  await render();
  expect(text()).toContain('Showing 10 of 10 buses');
  expect(control('Edit bus Bus 10')).toBeDefined();
  await press('Routes');
  expect(text()).toContain('Showing 10 of 10 routes');
  expect(control('Open route Route 10')).toBeDefined();
});

it('searches the entire fleet and offers a working reset for empty results', async () => {
  await render();
  await search('Search buses', 'TS-24');
  expect(control('Edit bus Bus 24')).toBeDefined();
  expect(control('Edit bus Bus 1')).toBeUndefined();
  expect(text()).toContain('Showing 1 of 24 buses');
  await search('Search buses', 'missing');
  expect(text()).toContain('No buses match your filters');
  await press('Clear filters');
  expect(control('Edit bus Bus 24')).toBeDefined();
  expect(text()).toContain('Showing 24 of 24 buses');
});

it('finds buses needing setup beyond row eight and clears an incompatible search', async () => {
  await render();
  await search('Search buses', 'TS-1');
  await press('Review buses needing setup');
  expect(control('Edit bus Bus 10')).toBeDefined();
  expect(control('Edit bus Bus 1')).toBeUndefined();
  expect(text()).toContain('Showing 1 of 24 buses');
});

it('combines route direction and search across the full directory', async () => {
  await render();
  await press('Routes');
  await press('Evening routes');
  expect(text()).toContain('Showing 12 of 24 routes');
  expect(control('Open route Route 24')).toBeDefined();
  expect(control('Open route Route 23')).toBeUndefined();
  await search('Search routes', 'Route 24');
  expect(text()).toContain('Showing 1 of 24 routes');
  await press('Clear filters');
  expect(text()).toContain('Showing 24 of 24 routes');
});

it('retains loaded totals when the summary refresh fails and exposes a retry', async () => {
  await render();
  jest.mocked(api.get).mockRejectedValue(new Error('Offline'));
  jest.mocked(TransportService.getAllBuses).mockRejectedValue(new Error('Offline'));
  await press('Refresh transport data');
  expect(control('24 total routes. Stops & student assignments')).toBeDefined();
  expect(control('Edit bus Bus 24')).toBeDefined();
  expect(text()).toContain('We couldn’t load your buses');
  jest.mocked(TransportService.getAllBuses).mockResolvedValue(buses);
  await press('Retry loading transport data');
  expect(text()).not.toContain('We couldn’t load your buses');
});

it('ignores a failed request from a tab that is no longer selected', async () => {
  await render();
  let rejectLive: (error: Error) => void = () => {};
  jest.mocked(api.get).mockImplementation((path: string) => path === '/transport/live-today' ? new Promise((_resolve, reject) => { rejectLive = reject; }) : Promise.resolve(routes) as any);
  await press('Live Today');
  await press('Buses');
  await act(async () => { rejectLive(new Error('Offline')); });
  expect(text()).not.toContain('We couldn’t load today’s trips');
  expect(control('Edit bus Bus 24')).toBeDefined();
});

it('distinguishes assigned, incomplete and inactive buses with explicit status labels', async () => {
  await render();
  const status = (label: string) => tree.root.findAll((node: any) => node.props.accessibilityLabel === label)[0];
  expect(status('Bus 1: Assigned')).toBeDefined();
  expect(status('Bus 10: Needs setup')).toBeDefined();
  expect(status('Bus 24: Inactive')).toBeDefined();
  expect(status('Bus 10: Assigned')).toBeUndefined();
  expect(text()).toContain('Driver needed');
  expect(text()).toContain('Not in service');
});

it('calculates fleet readiness and opens the missing-driver filter from the desktop panel', async () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 1440, height: 900, scale: 1, fontScale: 1 });
  try {
    await render();
    const progress = tree.root.findAll((node: any) => node.props.accessibilityLabel === 'Fleet assignments')[0];
    expect(progress.props.accessibilityValue).toMatchObject({ max: 24, now: 22 });
    expect(text()).toContain('Fleet readiness');
    await press('Show buses without drivers');
    expect(control('Edit bus Bus 10')).toBeDefined();
    expect(control('Edit bus Bus 1')).toBeUndefined();
    expect(text()).toContain('Showing 1 of 24 buses');
    await press('View morning routes');
    expect(text()).toContain('Showing 12 of 24 routes');
  } finally {
    dimensions.mockRestore();
  }
});

it('keeps every record on a phone in dark mode', async () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  const themeHook = require('../hooks/useTheme').useTheme;
  themeHook.mockReturnValue({ theme: require('../theme/themes').darkTheme, isDark: true });
  try {
    await render();
    expect(control('Edit bus Bus 24')).toBeDefined();
    const directory = tree.root.findAll((node: any) => node.props.testID === 'transport-directory')[0];
    expect(StyleSheet.flatten(directory.props.style)).toMatchObject({ flex: 1, minHeight: 0 });
    const title = tree.root.findAllByType(Text).find((node: any) => node.props.children === 'Buses' && StyleSheet.flatten(node.props.style)?.fontSize === 18);
    expect(StyleSheet.flatten(title.props.style).color).toBe(require('../theme/themes').darkTheme.colors.textStrong);
  } finally {
    dimensions.mockRestore();
  }
});
