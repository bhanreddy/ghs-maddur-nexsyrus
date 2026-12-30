import React from 'react';
import { Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import AnswerKey from '../../../app/admin/omr/answer-key';
import Review from '../../../app/staff/omr-review';
import { OmrService } from '../../services/omrService';
import { alertCompat } from '../../utils/crossPlatformAlert';

jest.mock('expo-router', () => ({
  useRouter: () => ({}),
  useLocalSearchParams: () => ({ examId: 'english', scanId: 'scan' }),
}));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: async () => ({ granted: true }),
  launchCameraAsync: async () => ({ assets: [{ base64: 'photo' }] }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'Gradient' }));
jest.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: { colors: {} }, isDark: false }) }));
jest.mock('../../components/AdminHeader', () => 'AdminHeader');
jest.mock('../../components/StaffHeader', () => 'StaffHeader');
jest.mock('../../features/app-tour', () => ({ TourTarget: 'TourTarget', TourScrollView: 'TourScrollView' }));
jest.mock('../../features/feature-access', () => ({
  FeatureRouteGuard: 'FeatureRouteGuard',
  FEATURE_KEYS: { OMR_SCANNER: 'omr' },
}));
jest.mock('../../utils/crossPlatformAlert', () => ({ alertCompat: jest.fn() }));
jest.mock('../../services/omrService', () => ({
  OmrService: {
    getExams: jest.fn(),
    getAnswerKey: jest.fn(),
    saveAnswerKey: jest.fn(),
    scanMasterSheet: jest.fn(),
    getScans: jest.fn(),
    getScan: jest.fn(),
    getExceptions: jest.fn(),
    overrideAnswer: jest.fn(),
    getAnalytics: jest.fn(),
  },
}));

let screen: ReactTestRenderer;
const labels = () => screen.root.findAllByType(Text);
function text(value: string) {
  const result = labels().find((node) => React.Children.toArray(node.props.children).join('') === value);
  if (!result)
    throw new Error(
      'Missing ' +
        value +
        ' in ' +
        labels()
          .map((node) => React.Children.toArray(node.props.children).join(''))
          .join(' ')
          .slice(-550),
    );
  return result;
}
async function press(value: string) {
  let parent = text(value).parent;
  while (parent && !parent.props.onPress) parent = parent.parent;
  expect(parent).toBeTruthy();
  await act(async () => {
    await parent!.props.onPress();
  });
}
const mock = OmrService as jest.Mocked<typeof OmrService>;
const questions = Array.from({ length: 25 }, (_, i) => ({ question_number: i + 1, correct_option: 'C' }));
beforeEach(() => {
  jest.clearAllMocks();
  mock.getExams.mockResolvedValue({
    success: true,
    data: [
      { id: 'english', title: 'English', status: 'active', total_questions: 25, options_per_question: 4 },
    ],
  });
  mock.getAnswerKey.mockResolvedValue({ success: true, data: null });
});
afterEach(async () => {
  await act(async () => {
    screen?.unmount();
  });
});

it('rejects duplicate bulk entries and prevents incomplete publication', async () => {
  await act(async () => {
    screen = create(<AnswerKey />);
  });
  await press('Bulk');
  await act(async () => screen.root.findByType(TextInput).props.onChangeText('1-B, 1-C'));
  await press('Parse & Populate Grid');
  expect(alertCompat).toHaveBeenCalledWith('Invalid key', expect.any(String));
  await act(async () => screen.root.findByType(TextInput).props.onChangeText('1-B, 2-C'));
  await press('Parse & Populate Grid');
  await press('Publish Version');
  await press('Confirm & Publish');
  expect(alertCompat).toHaveBeenCalledWith('Incomplete key', expect.any(String));
  expect(mock.saveAnswerKey).not.toHaveBeenCalled();
});

it('fills the 25-row grid from Scan Master and confirms the returned published version', async () => {
  mock.scanMasterSheet.mockResolvedValue({
    success: true,
    message: 'OK',
    data: { detected_key: Object.fromEntries(questions.map((q) => [q.question_number, 'C'])) },
  });
  mock.saveAnswerKey.mockResolvedValue({
    success: true,
    data: { id: 'v1', version: 1, status: 'published', questions },
  });
  await act(async () => {
    screen = create(<AnswerKey />);
  });
  await press('Scan Master');
  await press('Publish Version');
  await press('Confirm & Publish');
  const [body] = mock.saveAnswerKey.mock.calls[0];
  expect(body.publish_immediately).toBe(true);
  expect(body.questions).toHaveLength(25);
  expect(body.questions![24]).toMatchObject(questions[24]);
  expect(text('PUBLISHED')).toBeTruthy();
});

it('opens a flagged sheet, requires a reason and refreshes Q8 and the score', async () => {
  const answer = {
    id: 'q8',
    question_number: 8,
    detected_option: 'MULTIPLE',
    fill_status: 'MULTIPLE',
    confidence_score: 42,
    is_flagged: true,
  };
  const scan = {
    id: 'scan',
    sheet_id: 'SHT-2',
    student_id: 's',
    omr_exam_id: 'english',
    status: 'REVIEW_REQUIRED',
    final_score: 8,
    confidence_score: 90,
    is_flagged: true,
    options: ['A', 'B', 'C', 'D'],
    answers: [answer],
  };
  mock.getScans.mockResolvedValue({ success: true, data: [scan] });
  mock.getExceptions.mockResolvedValue({ success: true, data: [] });
  mock.getScan.mockResolvedValue({ success: true, data: scan });
  mock.overrideAnswer.mockResolvedValue({
    success: true,
    data: {
      ...scan,
      status: 'VERIFIED',
      final_score: 9,
      is_flagged: false,
      answers: [
        {
          ...answer,
          manual_override_option: 'C',
          is_flagged: false,
          fill_status: 'FILLED',
          is_manually_verified: true,
        },
      ],
    },
  });
  mock.getAnalytics.mockResolvedValue({ success: true, data: null });
  await act(async () => {
    screen = create(<Review />);
  });
  await press('Q8');
  await press('C');
  await press('Save & Re-evaluate Result');
  expect(mock.overrideAnswer).not.toHaveBeenCalled();
  await press('Multiple marks checked against original');
  await press('Save & Re-evaluate Result');
  expect(mock.overrideAnswer).toHaveBeenCalledWith('scan', {
    question_number: 8,
    new_option: 'C',
    reason: 'Multiple marks checked against original',
  });
  expect(text('Score 9 · VERIFIED')).toBeTruthy();
  expect(mock.getAnalytics).toHaveBeenCalledWith('english');
});
