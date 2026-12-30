import React from 'react';
import { Text, Platform, FlatList } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import Directory from '../../../app/admin/students';
import Portfolio from '../../../app/admin/student-portfolio';
import Reports from '../../../app/admin/progress-report-generator';
import { api } from '../../services/apiClient';
import { alertCompat } from '../../utils/crossPlatformAlert';
import { clearStaffPortalSession, setStaffPortalSession } from '../../services/staffPortalSession';
import { printAsync, printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';
import { copyToClipboard } from '../../utils/copyToClipboard';

const mockPush = jest.fn();
let mockParams: Record<string, string | string[] | undefined>;
let mockRole: string, mockUser: string, mockContext: string, mockWidth: number;
let mockPermissions: string[], mockDisabled: string;
let mockPortal: string, mockSchool: number;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    schoolId: 1, role: mockRole, loading: false,
    session: { supabaseSession: { user: { id: mockUser } } },
    user: { userId: mockUser, schoolId: 1, permissions: mockPermissions, portalContexts: {
      activeContextId: mockContext,
      activeContext: { id: mockContext, portal_type: mockPortal, school_id: mockSchool, is_active: true },
    } },
  }),
}));
jest.mock('../../hooks/useFeatures', () => ({ useFeatures: () => ({ isRouteEnabled: (route: string) => route !== mockDisabled }) }));
jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: jest.requireActual('../../theme/themes').lightTheme, isDark: false }) }));
jest.mock('../../services/apiClient', () => ({ api: { get: jest.fn(), post: jest.fn(), put: jest.fn() } }));
jest.mock('../../services/commonServices', () => ({ ResultService: { getExams: async () => [{ id: 'exam', name: 'Term A' }] } }));
jest.mock('../../services/schoolService', () => ({ SchoolService: { getProfile: async () => null } }));
jest.mock('../../services/schoolSettingsService', () => ({ SchoolSettingsService: { getSettings: async () => null, updateSettings: jest.fn() } }));
jest.mock('../../utils/studentPhoto', () => ({}));
jest.mock('../../utils/studentExport', () => ({}));
jest.mock('../../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));
jest.mock('../../utils/copyToClipboard', () => ({ copyToClipboard: jest.fn(async () => true) }));
jest.mock('../../utils/toBase64Uri', () => ({
  resolveApiAssetUrl: () => '', bundledAssetToBase64Uri: async () => '', toBase64Uri: async () => '',
}));
jest.mock('expo-print', () => ({ printAsync: jest.fn(), printToFileAsync: jest.fn(async () => ({ uri: 'mock' })) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'opaque-test-key') }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAvoidingView: 'Keyboard' }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: () => ({ width: mockWidth, height: 860 }), __esModule: true }));
jest.mock('react-native-reanimated', () => {
  const rn = jest.requireActual('react-native');
  return { __esModule: true, default: { View: rn.View, FlatList: rn.FlatList },
    FadeIn: { duration: jest.fn() }, FadeInDown: { duration: jest.fn() },
    useSharedValue: (value: number) => ({ value }), useAnimatedStyle: () => ({}), useAnimatedScrollHandler: () => jest.fn() };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon', Feather: 'Icon' }));
jest.mock('../app-tour', () => ({ TourTarget: 'Target', TourScrollView: 'Scroll' }));
jest.mock('../../components/AdminHeader', () => 'Header');
jest.mock('../../components/LogoLoader', () => 'Loading');
jest.mock('../../components/StudentPhoto', () => 'Photo');
jest.mock('../../components/AppTextInput', () => 'Input');
jest.mock('../../components/accounts/HardDeleteStudentModal', () => 'Delete');

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const year = { id: id(10), code: 'Current', is_current: true };
const section = { id: id(20), class_id: id(21), section_id: id(22), class_name: 'Grade 4', section_name: 'Blue' };
const placement = { ...section, id: id(30), status: 'active', academic_year_id: year.id, academic_year: year.code };
const row = { id: id(2), display_name: 'Selected Student', admission_no: 'TEST2', status: 'active', current_enrollment: placement };
const selected = { ...row, current_enrollment: { ...placement, class_section_id: section.id } };
const rosterRows = ['First Student', 'Selected Student'].map((name, i) => ({
  id: id(i + 1), display_name: name, class_section_id: section.id, admission_no: 'TEST' + (i + 1),
}));
const roster = { academic_year: year.code, class_section: section, class_sections: [section], students: rosterRows };
const detail = (i: number) => ({
  class_section: section, school: { name: 'Test school' }, attendance: {}, counts: {}, results: { preview: [] },
  student: { ...rosterRows[i], academic_year: year.code, enrollment_id: placement.id, parents: [], class_name: 'Grade 4', section_name: 'Blue' },
});
const results = {
  academic_year: year.code, student: { id: row.id, name: row.display_name, class_name: section.class_name, section_name: section.section_name },
  exams: [{ exam_id: 'exam', exam_name: 'Term A', subjects: [{ subject: 'Mathematics', maxMarks: 100, obtained: 82, grade: 'A' }] }],
};
const contextual = { studentId: row.id, academicYearId: year.id };
const portfolio = '/admin/student-portfolio';
const profile = '/students/' + row.id;
const scores = profile + '/results';
const history = profile + '/enrollments';
const years = '/academics/academic-years';
const reads = jest.mocked(api.get);
const trees: ReactTestRenderer[] = [];
let fixtures: Record<string, unknown>;
let tree: ReactTestRenderer;
const write = jest.fn();
const print = jest.fn();
const nativePlatform = Platform.OS;
function useWebOutput() {
  Platform.OS = 'web';
  Object.defineProperty(window, 'open', { configurable: true, value: () => ({
    document: { open: jest.fn(), write, close: jest.fn(), images: [] }, focus: jest.fn(), print,
  }) });
  Object.defineProperty(navigator, 'share', { configurable: true, value: shareAsync });
}

async function mount(Screen: React.ComponentType, params: typeof mockParams = {}) {
  mockParams = params;
  await act(async () => { tree = create(<Screen />); });
  trees.push(tree);
}
const labels = (name: string) => tree.root.findAllByProps({ accessibilityLabel: name });
const hasText = (value: string) => tree.root.findAllByType(Text).some(t => t.props.children === value);
function action(name: string): ReactTestInstance {
  const el = labels(name).find(x => x.props.onPress);
  if (el) return el;
  let node: ReactTestInstance | null = tree.root.findAllByType(Text).find(t => [].concat(t.props.children).join('') === name) ?? null;
  while (node && !node.props.onPress) node = node.parent;
  if (!node) throw Error('Missing action ' + name);
  return node;
}
async function press(name: string) { await act(async () => { await action(name).props.onPress(); }); }
const calls = (path: string) => reads.mock.calls.filter(args => args[0] === path);

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockUser = 'operator';
  mockRole = 'admin';
  mockContext = 'school-office';
  mockPortal = 'admin';
  mockSchool = 1;
  mockPermissions = ['students.view', 'academics.view'];
  mockDisabled = '';
  mockWidth = 1100;
  fixtures = {
    '/students': { data: [row], meta: { total: 1, total_pages: 1 } }, '/students/statuses': [],
    '/academics/classes': [], '/academics/sections': [], '/academics/class-sections': [section],
    [years]: [year], [profile]: selected, [history]: [placement], [scores]: results,
    [portfolio]: roster, [portfolio + '/' + id(1)]: detail(0), [portfolio + '/' + row.id]: detail(1),
  };
  reads.mockImplementation(async path => {
    if (!(path in fixtures) || fixtures[path] instanceof Error) throw Error('Unavailable');
    return fixtures[path] as any;
  });
});
afterEach(async () => {
  await act(async () => { trees.splice(0).forEach(t => t.unmount()); });
  clearStaffPortalSession();
  Platform.OS = nativePlatform;
  Reflect.deleteProperty(window, 'open');
  Reflect.deleteProperty(navigator, 'share');
  jest.useRealTimers();
  delete process.env.EXPO_PUBLIC_STUDENT_W01;
  delete process.env.EXPO_PUBLIC_STUDENT_W02;
  expect(api.post).not.toHaveBeenCalled();
  expect(api.put).not.toHaveBeenCalled();
});

it.each(['View portfolio', 'Progress report'])('launches %s once, keeps the original list and closes the sheet', async label => {
  await mount(Directory);
  const source = tree;
  const list = source.root.findByType(FlatList);
  await act(async () => source.root.findByProps({ accessibilityLabel: 'Search students' }).props.onChangeText('Test'));
  await act(async () => { jest.advanceTimersByTime(360); });
  await press('More actions for Selected Student');
  expect(hasText('View and edit student')).toBe(true);
  expect(hasText('Delete permanently')).toBe(true);
  const tap = action(label).props.onPress;
  await act(async () => { tap(); tap(); });
  expect(mockPush).toHaveBeenCalledTimes(1);
  const { pathname, params } = mockPush.mock.calls[0][0];
  expect(pathname).toBe(label === 'View portfolio' ? portfolio : '/admin/progress-report-generator');
  expect(params).toEqual({ ...contextual, returnKey: 'opaque-test-key' });
  await mount(label === 'View portfolio' ? Portfolio : Reports, params);
  expect(hasText('Open Students')).toBe(false);
  expect(label === 'View portfolio' ? labels('Print portfolio').length : Number(hasText('READY TO PRINT'))).toBeGreaterThan(0);
  expect(printAsync).not.toHaveBeenCalled();
  expect(printToFileAsync).not.toHaveBeenCalled();
  expect(shareAsync).not.toHaveBeenCalled();
  await act(async () => tree.unmount());
  expect(source.root.findByProps({ accessibilityLabel: 'Search students' }).props.value).toBe('Test');
  expect(source.root.findByType(FlatList)).toBe(list);
});

it.each([375, 1120])('W01 opens only the exact roster member at width %s', async width => {
  mockWidth = width;
  mockRole = 'principal';
  await mount(Portfolio, contextual);
  expect(calls(portfolio)[0][1]).toEqual({ class_section_id: section.id });
  expect(calls(portfolio + '/' + id(1))).toHaveLength(0);
  expect(calls(portfolio + '/' + row.id)).toHaveLength(1);
  expect(labels('Print portfolio').length).toBeGreaterThan(0);
  expect(Boolean(labels('Back to school roster').length)).toBe(width < 800);
  expect(printAsync).not.toHaveBeenCalled();
});

it('W02 selects by ID, rechecks the year and matches manual results and printable output', async () => {
  await mount(Reports, contextual);
  expect(calls('/students')).toHaveLength(0);
  expect(calls(scores)).toHaveLength(1);
  expect(calls(years)).toHaveLength(1);
  expect(calls(scores)[0][1]).toEqual({ academic_year_id: year.id });
  expect(calls(scores)[0][2]?.transportIdentity).toEqual({ authUserId: mockUser, contextId: mockContext });
  expect(hasText('INDIVIDUAL PROGRESS REPORT')).toBe(true);
  expect(hasText('Mathematics')).toBe(true);
  expect(printToFileAsync).not.toHaveBeenCalled();
  useWebOutput();
  await press('Print / Save PDF');
  await mount(Reports);
  await press('Single student');
  await act(async () => tree.root.findByProps({ placeholder: 'Search student' }).props.onChangeText('TEST2'));
  await press('Find');
  await press('Print / Save PDF');
  const output = write.mock.calls;
  expect(output).toHaveLength(2);
  expect(output[0][0]).toContain('Mathematics');
  expect(output[0][0]).toContain('82');
  expect(output[0][0]).toEqual(output[1][0]);
});

it('preserves legacy class filters, generation and print controls', async () => {
  await mount(Reports);
  await press('Grade 4');
  await press('Blue');
  await press('Term A');
  await press('Prepare class reports');
  expect(calls(scores)[0][1]).toEqual({ academic_year_id: year.id });
  expect(hasText('READY TO PRINT')).toBe(true);
  useWebOutput();
  await press('Print / Save PDF');
  expect(print).toHaveBeenCalledTimes(1);
});

it('keeps roster filters, explicit selection, print, share and copy on the legacy screen', async () => {
  await mount(Portfolio);
  expect(calls(portfolio + '/' + id(1))).toHaveLength(1);
  await press('Grade 4-Blue');
  await press("Open Selected Student's portfolio");
  await press('Print portfolio');
  useWebOutput();
  await press('Share portfolio');
  await press('Copy portfolio');
  expect(printAsync).toHaveBeenCalledTimes(1);
  expect(shareAsync).toHaveBeenCalledTimes(1);
  expect(copyToClipboard).toHaveBeenCalledTimes(1);
  await press('Open Students');
  const buttons = jest.mocked(alertCompat).mock.calls.at(-1)?.[2];
  expect(buttons?.[0].text).toBe('Stay');
  expect(mockPush).not.toHaveBeenCalled();
  await act(async () => buttons?.[1].onPress?.());
  const { params } = mockPush.mock.calls[0][0];
  expect(params.focusId).toEqual(row.id);
  await mount(Directory, params);
  expect(hasText('Clear selected student')).toBe(true);
  expect(mockPush).toHaveBeenCalledTimes(1);
});

it.each([Portfolio, Reports])('opens a scoped picker from %p without using an automatic selection', async Screen => {
  await mount(Screen);
  await press('Open Students');
  const { params, pathname } = mockPush.mock.calls[0][0];
  expect(pathname).toBe('/admin/students');
  expect(params.focusId).toBeUndefined();
  await mount(Directory, params);
  expect(calls(profile)).toHaveLength(0);
  expect(labels('More actions for Selected Student').length).toBeGreaterThan(0);
  expect(mockPush).toHaveBeenCalledTimes(1);
});

describe.each([['W01', Portfolio], ['W02', Reports]] as const)('%s access and context', (flow, Screen) => {
  it.each(['accountant', 'parent', 'student', 'teacher', 'staff', 'principal without view', 'delegated', 'disabled route', 'different school', 'staff context'])(
    'hides actions and blocks direct selection for %s', async denied => {
      if (denied === 'delegated') setStaffPortalSession('staff-a', undefined, undefined, mockUser);
      else if (denied === 'disabled route') mockDisabled = flow === 'W01' ? portfolio : '/admin/progress-report-generator';
      else if (denied === 'principal without view') { mockRole = 'principal'; mockPermissions = []; }
      else if (denied === 'different school') mockSchool = 2;
      else if (denied === 'staff context') mockPortal = 'staff';
      else mockRole = denied;
      await mount(Directory);
      await press('More actions for Selected Student');
      expect(hasText(flow === 'W01' ? 'View portfolio' : 'Progress report')).toBe(false);
      reads.mockClear();
      await mount(Screen, contextual);
      expect(tree.root.findAllByProps({ accessibilityRole: 'alert' }).length).toBeGreaterThan(0);
      expect(reads).not.toHaveBeenCalled();
      expect(hasText('Open Students')).toBe(false);
    },
  );

  it.each([
    { studentId: [row.id, id(1)] }, { studentId: '' }, { studentId: '../invalid' },
    { schoolId: '2' }, { returnKey: 'absent' }, { academicYearId: [] }, { staffId: 'delegation' },
  ])('rejects malformed or stale context %j', async patch => {
    await mount(Screen, { ...contextual, ...patch });
    expect(reads).not.toHaveBeenCalled();
  });

  it.each(['wrong year', 'wrong section', 'inactive student', 'inactive placement', 'deleted', 'wrong identity'])(
    'does not fall through to an unrelated student on %s', async issue => {
      if (issue === 'deleted') fixtures[profile] = new Error('Missing student');
      if (issue === 'inactive student') fixtures[profile] = { ...selected, status: 'graduated' };
      if (issue === 'wrong identity') fixtures[profile] = { ...selected, id: id(9) };
      if (issue === 'inactive placement') fixtures[profile] = { ...selected, current_enrollment: { ...placement, status: 'inactive' } };
      await mount(Screen, { ...contextual, ...(issue === 'wrong year' && { academicYearId: id(9) }),
        ...(issue === 'wrong section' && { classSectionId: id(9) }) });
      expect(calls(portfolio + '/' + id(1))).toHaveLength(0);
      expect(calls(portfolio + '/' + row.id)).toHaveLength(0);
      expect(calls(scores)).toHaveLength(0);
      expect(tree.root.findAllByProps({ accessibilityRole: 'alert' }).length).toBeGreaterThan(0);
    },
  );

  it.each(['account', 'context'])('discards a delayed response after %s switch', async reason => {
    let done!: (x: unknown) => void;
    fixtures[flow === 'W01' ? portfolio + '/' + row.id : scores] = new Promise(resolve => { done = resolve; });
    await mount(Screen, contextual);
    expect(calls(flow === 'W01' ? portfolio + '/' + row.id : scores)).toHaveLength(1);
    if (reason === 'context') mockContext = 'different';
    else mockUser = 'other';
    await act(async () => tree.update(<Screen />));
    await act(async () => done(flow === 'W01' ? detail(1) : results));
    expect(labels('Print portfolio')).toHaveLength(0);
    expect(hasText('READY TO PRINT')).toBe(false);
    expect(calls(profile)).toHaveLength(1);
  });

  it('expires the return key, including on an otherwise valid selection', async () => {
    await mount(Directory);
    await press('More actions for Selected Student');
    await press(flow === 'W01' ? 'View portfolio' : 'Progress report');
    jest.setSystemTime(Date.now() + 6 * 60_000);
    await mount(Screen, mockPush.mock.calls[0][0].params);
    expect(calls(profile)).toHaveLength(0);
    expect(tree.root.findAllByProps({ accessibilityRole: 'alert' }).length).toBeGreaterThan(0);
  });

  it('disables only this shortcut and banner while preserving normal entry', async () => {
    if (flow === 'W01') process.env.EXPO_PUBLIC_STUDENT_W01 = 'false';
    else process.env.EXPO_PUBLIC_STUDENT_W02 = 'false';
    await mount(Directory);
    await press('More actions for Selected Student');
    expect(hasText('View portfolio')).toBe(flow !== 'W01');
    expect(hasText('Progress report')).toBe(flow !== 'W02');
    await press('View and edit student');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/admin/addStudent', params: { id: row.id } });
    await mount(Screen, contextual);
    expect(calls(profile)).toHaveLength(0);
    expect(hasText('Open Students')).toBe(false);
    expect(hasText(flow === 'W01' ? 'School roster' : 'Whole class')).toBe(true);
  });
});

it.each(['wrong year', 'wrong section', 'missing row', 'duplicate row', 'denied'])('W01 rejects a roster with %s', async reason => {
  fixtures[portfolio] = reason === 'denied' ? new Error('Forbidden') : {
    ...roster, ...(reason === 'wrong year' && { academic_year: 'Past' }),
    ...(reason === 'wrong section' && { class_section: { id: id(9) } }),
    ...(reason === 'missing row' && { students: [rosterRows[0]] }),
    ...(reason === 'duplicate row' && { students: [rosterRows[1], rosterRows[1]] }),
  };
  await mount(Portfolio, contextual);
  expect(calls(portfolio + '/' + id(1))).toHaveLength(0);
  expect(calls(portfolio + '/' + row.id)).toHaveLength(0);
  expect(labels('Print portfolio')).toHaveLength(0);
});

it('W01 leaves the last tapped student on screen after a late detail response', async () => {
  let done!: (x: unknown) => void;
  await mount(Portfolio);
  fixtures[portfolio + '/' + row.id] = new Promise(resolve => { done = resolve; });
  await press("Open Selected Student's portfolio");
  await press("Open First Student's portfolio");
  await act(async () => done(detail(1)));
  await press('Open Students');
  expect(mockPush.mock.calls[0][0].params.focusId).toBe(id(1));
});

it.each(['no current year', 'two current years', 'two placements', 'wrong student', 'wrong year', 'empty', 'denied'])(
  'W02 suppresses output for %s', async reason => {
    if (reason === 'no current year') fixtures[years] = [{ ...year, is_current: false }];
    if (reason === 'two current years') fixtures[years] = [year, { ...year, id: id(4) }];
    if (reason === 'two placements') fixtures[history] = [placement, { ...placement, id: id(44) }];
    if (reason === 'wrong student') fixtures[scores] = { ...results, student: { ...results.student, id: id(1) } };
    if (reason === 'wrong year') fixtures[scores] = { ...results, academic_year: 'Past' };
    if (reason === 'empty') fixtures[scores] = { ...results, exams: [] };
    if (reason === 'denied') fixtures[scores] = new Error('Unauthorized');
    await mount(Reports, contextual);
    expect(hasText('READY TO PRINT')).toBe(false);
    expect(hasText('Mathematics')).toBe(false);
    expect(calls('/students')).toHaveLength(0);
    expect(tree.root.findAllByProps({ accessibilityRole: 'alert' }).length).toBeGreaterThan(0);
  },
);

it('W02 refuses to choose the first of two same-name matches and preserves explicit report selection for the banner', async () => {
  fixtures['/students'] = { data: [{ ...row, id: id(1), admission_no: 'TEST1' }, row] };
  await mount(Reports);
  await press('Single student');
  const search = tree.root.findByProps({ placeholder: 'Search student' });
  await act(async () => search.props.onChangeText('Selected Student'));
  await press('Find');
  expect(calls(scores)).toHaveLength(0);
  expect(calls('/students/' + id(1) + '/results')).toHaveLength(0);
  await act(async () => search.props.onChangeText('TEST2'));
  await press('Find');
  await press('Open Students');
  const buttons = jest.mocked(alertCompat).mock.calls.at(-1)?.[2];
  expect(buttons?.[0].text).toBe('Stay');
  expect(hasText('READY TO PRINT')).toBe(true);
  expect(mockPush).not.toHaveBeenCalled();
  await act(async () => buttons?.[1].onPress?.());
  expect(mockPush.mock.calls[0][0].params).toMatchObject({ focusId: row.id, academicYearId: year.id });
});

it('preserves portfolio access for a principal without academic setup access', async () => {
  mockRole = 'principal';
  mockPermissions = ['students.view'];
  await mount(Directory);
  await press('More actions for Selected Student');
  expect(hasText('Progress report')).toBe(false);
  await press('View portfolio');
  await mount(Portfolio, mockPush.mock.calls[0][0].params);
  expect(calls(years)).toHaveLength(0);
  expect(calls(portfolio + '/' + row.id)).toHaveLength(1);
});

it('suppresses shortcuts on a non-current placement and retains edit', async () => {
  fixtures[years] = [{ ...year, id: id(55) }];
  await mount(Directory);
  await press('More actions for Selected Student');
  expect(hasText('Progress report')).toBe(false);
  expect(hasText('View portfolio')).toBe(false);
  expect(hasText('View and edit student')).toBe(true);
});

it('preserves class options if the user stays on the legacy report screen', async () => {
  await mount(Reports);
  await press('Grade 4');
  await press('Blue');
  await press('Term A');
  await press('Open Students');
  const stay = jest.mocked(alertCompat).mock.calls.at(-1)?.[2]?.[0];
  expect(stay?.text).toBe('Stay');
  expect(mockPush).not.toHaveBeenCalled();
  expect(hasText('Prepare class reports')).toBe(true);
});

it('keeps the compact roster search and adjacent navigation available after a contextual launch', async () => {
  mockWidth = 375;
  await mount(Portfolio, contextual);
  await press('Previous student');
  expect(calls(portfolio + '/' + id(1))).toHaveLength(1);
  await press('Next student');
  await press('Back to school roster');
  await act(async () => tree.root.findByProps({ placeholder: 'Search name, class, roll or admission no.' }).props.onChangeText('Selected'));
  expect(labels("Open First Student's portfolio")).toHaveLength(0);
  expect(labels("Open Selected Student's portfolio").length).toBeGreaterThan(0);
});

it.each([Portfolio, Reports])('blocks stale launches to %p after replacement of the selected enrolment', async Screen => {
  await mount(Directory);
  await press('More actions for Selected Student');
  await press(Screen === Portfolio ? 'View portfolio' : 'Progress report');
  const params = mockPush.mock.calls[0][0].params;
  fixtures[profile] = { ...selected, current_enrollment: { ...selected.current_enrollment, id: id(97) } };
  await mount(Screen, params);
  expect(calls(scores)).toHaveLength(0);
  expect(calls(portfolio + '/' + row.id)).toHaveLength(0);
});

it('rejects a changed section in the detail response after a valid roster', async () => {
  fixtures[portfolio + '/' + row.id] = { ...detail(1), class_section: { id: id(45) } };
  await mount(Portfolio, contextual);
  expect(labels('Print portfolio')).toHaveLength(0);
  expect(calls(portfolio + '/' + id(1))).toHaveLength(0);
});

it('supports a direct principal report link and clears it on permission loss', async () => {
  mockRole = 'principal';
  await mount(Reports, contextual);
  expect(hasText('READY TO PRINT')).toBe(true);
  mockPermissions = [];
  await act(async () => tree.update(<Reports />));
  expect(hasText('READY TO PRINT')).toBe(false);
  expect(hasText('Mathematics')).toBe(false);
});
