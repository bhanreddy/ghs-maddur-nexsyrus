import React from 'react';
import { Text, TextInput } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import NetInfo from '@react-native-community/netinfo';
import { OpenTextbook } from './OpenTextbook';
import { api } from '../../services/apiClient';
import StaffAcademics from '../../../app/staff/academics';

let mockAccount = 'one';
let mockSchool = 1;
jest.mock('../../services/apiClient', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => ({
  user: { userId: mockAccount, schoolId: mockSchool }, schoolId: mockSchool, role: 'teacher',
}) }));
jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ isDark: false }) }));
jest.mock('../../components/StaffHeader', () => () => null);
jest.mock('../../services/academicProgressQueue', () => ({}));
jest.mock('../../utils/haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => {}, fetch: jest.fn() }));

const row = { class_section_id: 'A', subject_id: 'S', class_name: 'Class 3', section_name: 'A', subject_name: 'Maths' };
const page = {
  page: { displayNumber: '42' }, book: { title: 'Maths', edition: 'Edition 1' },
  lesson: { title: 'Subtraction' },
  activities: [{ id: 'a', title: 'Exchange a ten', instructions: 'Model the exchange', skillCodes: ['R', 'P'] },
    { id: 'b', title: 'Practise', instructions: 'Try another', skillCodes: ['R'] }],
  skills: [{ code: 'R', title: 'Regrouping', prerequisites: ['P'] }, { code: 'P', title: 'Place value', prerequisites: [] }],
};
const get = api.get as jest.Mock;
let root: ReactTestRenderer;
const screen = () => JSON.stringify(root.toJSON());
const labels = () => root.root.findAllByType(Text).map(el => React.Children.toArray(el.props.children).join('')).join('\n');
async function render(node = <OpenTextbook />) {
  await act(async () => { root = create(node); });
}
async function press(text: string) {
  const element = root.root.findAll(el => typeof el.props.onPress === 'function')
    .find(el => el.props.accessibilityLabel === text || el.findAllByType(Text)
      .some(item => React.Children.toArray(item.props.children).join('') === text));
  if (!element) throw new Error(`Button missing: ${text}`);
  await act(async () => { element.props.onPress(); });
}
async function enter(code: string) {
  await act(async () => { root.root.findByType(TextInput).props.onChangeText(code); });
}
beforeEach(() => {
  jest.resetAllMocks();
  mockAccount = 'one';
  mockSchool = 1;
});
afterEach(async () => { await act(async () => { root?.unmount(); }); });

test('disabled, empty and out-of-pilot accounts show no entry point', async () => {
  get.mockRejectedValueOnce({ statusCode: 404 }).mockResolvedValueOnce({ contexts: [] });
  await render();
  expect(root.toJSON()).toBeNull();
  mockAccount = 'two';
  await act(async () => { root.update(<OpenTextbook />); });
  expect(root.toJSON()).toBeNull();
  mockSchool = 2;
  await act(async () => { root.update(<OpenTextbook />); });
  expect(root.toJSON()).toBeNull();
  expect(get).toHaveBeenCalledTimes(2);
});

test('lookup sends only the selected identifiers, renders activities and prerequisites, and never records progress', async () => {
  get.mockResolvedValueOnce({ contexts: [row] }).mockResolvedValueOnce(page);
  await render();
  await press('Open Textbook');
  await enter('bad!');
  await press('Find page');
  expect(screen()).toContain('4–32');
  expect(get).toHaveBeenCalledTimes(1);
  await enter(' nx3m42 ');
  await press('Find page');
  expect(get).toHaveBeenLastCalledWith('/curriculum/published/page-links/resolve',
    { code: 'NX3M42', class_section_id: 'A', subject_id: 'S' }, { silent: true });
  for (const value of ['Exchange a ten', 'Try another', 'Skill · Regrouping', 'Prerequisites · Place value']) expect(labels()).toContain(value);
  expect(api.post).not.toHaveBeenCalled();
  await press('Close');
  await press('Open Textbook');
  expect(screen()).not.toContain('Exchange a ten');
  expect(root.root.findByType(TextInput).props.value).toBe('');
});

test('offline, unavailable and ambiguous results are retryable without old content', async () => {
  get.mockRejectedValueOnce({ statusCode: 0 }).mockResolvedValueOnce({ contexts: [row] })
    .mockResolvedValueOnce(page).mockRejectedValueOnce({ statusCode: 404 })
    .mockRejectedValueOnce({ statusCode: 409, code: 'AMBIGUOUS_PAGE' }).mockResolvedValueOnce(page);
  await render();
  expect(screen()).toContain('offline');
  await press('Retry textbook access');
  await press('Open Textbook');
  await enter('NX3M42');
  await press('Find page');
  await enter('NX3M44');
  expect(screen()).not.toContain('Exchange a ten');
  await press('Find page');
  expect(screen()).toContain('No published page');
  await press('Find page');
  expect(screen()).toContain('multiple textbooks');
  await press('Find page');
  expect(screen()).toContain('Exchange a ten');
});

test('a late response cannot repopulate the previous section or account', async () => {
  let finish!: (result: typeof page) => void;
  get.mockResolvedValueOnce({ contexts: [row, { ...row, class_section_id: 'B', section_name: 'B' }] })
    .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(page).mockResolvedValueOnce({ contexts: [] });
  await render(<OpenTextbook section="A" subject="S" />);
  await press('Open Textbook');
  await enter('NX3M42');
  await press('Find page');
  await press('Change');
  await press('Class 3 · B · Maths');
  await act(async () => { finish(page); });
  expect(screen()).not.toContain('Exchange a ten');
  await press('Find page');
  expect(get.mock.calls[2][1].class_section_id).toBe('B');
  expect(screen()).toContain('Exchange a ten');
  mockAccount = 'two';
  await act(async () => { root.update(<OpenTextbook section="A" subject="S" />); });
  expect(root.toJSON()).toBeNull();
});

test('staff dashboard preserves measured zero, clears missing progress and never substitutes a sample lesson', async () => {
  const assignment = { classId: 'C', sectionId: 'A', subjectId: 'S', classSectionId: 'A',
    className: '3', sectionName: 'A', subjectName: 'Maths' };
  get.mockImplementation(async (path, params) => {
    if (path === '/academics/context') return { assignments: [assignment, { ...assignment, sectionId: 'B', sectionName: 'B', classSectionId: 'B' }] };
    if (path === '/academics/staff/overview') return params.section_id === 'A'
      ? { academicProgress: { actualCoveragePercentage: 0 }, today: { title: 'Verified lesson' } } : {};
    return { contexts: [] };
  });
  await render(<StaffAcademics />);
  expect(labels()).toContain('0%');
  expect(labels()).toContain('Verified lesson');
  expect(labels()).toContain('No data');
  await press('Switch');
  await press('Grade 3-B');
  expect(get).toHaveBeenCalledWith('/academics/staff/overview',
    expect.objectContaining({class_id: 'C', section_id: 'B', subject_id: 'S'}), {silent:true});
  expect(labels()).not.toMatch(/Verified lesson|Comparing Fractions|43%|0%/);
  expect(labels()).toContain('UNKNOWN');
  expect(api.post).not.toHaveBeenCalled();
});

test('staff offline startup leaves the textbook entry available without fetching the planner',async()=>{
  (NetInfo.fetch as jest.Mock).mockResolvedValue({isConnected:false});
  get.mockResolvedValue({contexts:[row]});
  await render(<StaffAcademics/>);
  expect(labels()).toContain('Offline. Open a downloaded textbook');
  expect(labels()).toContain('Open Textbook');
  expect(get.mock.calls.some(([path])=>path.startsWith('/academics/'))).toBe(false);
});

test('online preview reads delivery history without showing the teacher confirmation or download actions',async()=>{
  get.mockImplementation(async(path:string)=>{
    if(path.endsWith('/contexts')) return {contexts:[row],classroomEnabled:true};
    if(path.endsWith('/packages')) return {units:[],preview:true};
    if(path.endsWith('/textbook-deliveries')) return {items:[{deliveryId:'d',period:2,schoolDate:'2026-12-16',
      activities:[{page:{code:'NX3M43'},activity:{title:'Fresh problem'}}]}],nextOffset:null};
    return page;
  });
  await render();
  await press('Open Textbook');
  await press('Delivery history');
  expect(labels()).toContain('NX3M43 Fresh problem');
  expect(labels()).toContain('Classroom preview');
  expect(labels()).not.toMatch(/Review lesson|Confirm taught|Download for offline|View roster/);
  expect(api.post).not.toHaveBeenCalled();
});
