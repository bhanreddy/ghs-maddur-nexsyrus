/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Platform, Text } from 'react-native';
import { QR_CARD_SWEEP_CYCLE } from './StudentQrHoverStyles';
import { StudentQrRowCard } from './StudentQrRowCard';
import { StudentQrSkeleton } from './StudentQrSkeleton';
import type { LoginQrStudent } from './types';

const { act, create } = require('react-test-renderer');

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));

const ORIGINAL_OS = Platform.OS;
let tree: any;

beforeEach(() => {
  (Platform as { OS: string }).OS = 'web';
});

afterEach(() => {
  (Platform as { OS: string }).OS = ORIGINAL_OS;
  if (tree) {
    act(() => {
      tree.unmount();
    });
    tree = null;
  }
});

const collectText = (root: any): string =>
  root
    .findAllByType(Text)
    .map((node: any) =>
      React.Children.toArray(node.props.children)
        .filter((c: any) => typeof c === 'string' || typeof c === 'number')
        .join(''),
    )
    .join(' ');

const findButton = (root: any, labelSubstring: string) =>
  root.findAll(
    (node: any) =>
      typeof node.props?.onPress === 'function' &&
      String(node.props?.accessibilityLabel || '').includes(labelSubstring),
  )[0];

function makeStudent(overrides: Partial<LoginQrStudent> = {}): LoginQrStudent {
  return {
    id: 'stu-1',
    name: 'Aaron David',
    admission_no: '207',
    class_id: 'cls-10',
    class_name: '10',
    section_id: 'sec-a',
    section_name: 'A',
    academic_year_id: 'ay-1',
    login_email: 'aarondavid207@gmail.com',
    login_configured: true,
    qr_ready: true,
    qr_expires_at: '2027-04-01T00:00:00Z',
    ...overrides,
  };
}

describe('StudentQrRowCard & StudentQrSkeleton', () => {
  it('renders ready QR student card and fires selection toggle & View QR independently', () => {
    const student = makeStudent();
    const onToggle = jest.fn();
    const onAction = jest.fn();

    act(() => {
      tree = create(
        <StudentQrRowCard
          student={student}
          index={0}
          selected={false}
          opening={false}
          isDark={false}
          wide={true}
          primaryAccent="#6B2FA0"
          onToggle={onToggle}
          onAction={onAction}
        />,
      );
    });

    const text = collectText(tree.root);
    expect(text).toContain('Aaron David');
    expect(text).toContain('Adm. 207');
    expect(text).toContain('Class 10 · A');
    expect(text).toContain('QR issued');
    expect(text).toContain('View QR');

    const cardRoot = tree.root.findAll(
      (node: any) => node.props?.dataSet?.qrSweep === QR_CARD_SWEEP_CYCLE[0],
    );
    expect(cardRoot.length).toBeGreaterThanOrEqual(1);

    const selectBody = findButton(tree.root, 'Select Aaron David');
    const viewBtn = findButton(tree.root, 'View QR for Aaron David');

    act(() => {
      selectBody.props.onPress();
      viewBtn.props.onPress();
    });

    expect(onToggle).toHaveBeenCalledWith('stu-1');
    expect(onAction).toHaveBeenCalledWith(student);
  });

  it('renders Create QR state for configured login without issued QR', () => {
    const student = makeStudent({ id: 'stu-2', name: 'Ananya Gupta', qr_ready: false });

    act(() => {
      tree = create(
        <StudentQrRowCard
          student={student}
          index={4}
          selected={true}
          opening={false}
          isDark={true}
          wide={true}
          primaryAccent="#C084FC"
          onToggle={jest.fn()}
          onAction={jest.fn()}
        />,
      );
    });

    const text = collectText(tree.root);
    expect(text).toContain('Ananya Gupta');
    expect(text).toContain('Login set up');
    expect(text).toContain('Create QR');
    expect(
      tree.root.findAll((node: any) => node.props?.dataSet?.qrSweep === QR_CARD_SWEEP_CYCLE[4]).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('routes unconfigured student press to login setup instead of toggling selection', () => {
    const student = makeStudent({
      id: 'stu-3',
      name: 'Riya Verma',
      login_configured: false,
      login_email: null,
      qr_ready: false,
    });
    const onToggle = jest.fn();
    const onAction = jest.fn();

    act(() => {
      tree = create(
        <StudentQrRowCard
          student={student}
          index={1}
          selected={false}
          opening={false}
          isDark={false}
          wide={false}
          primaryAccent="#6B2FA0"
          onToggle={onToggle}
          onAction={onAction}
        />,
      );
    });

    const text = collectText(tree.root);
    expect(text).toContain('Needs login');
    expect(text).toContain('Set up login');

    const bodyBtn = findButton(tree.root, 'Configure login for Riya Verma');
    act(() => {
      bodyBtn.props.onPress();
    });
    expect(onToggle).not.toHaveBeenCalled();
    expect(onAction).toHaveBeenCalledWith(student);
  });

  it('renders shimmer skeleton cleanly', () => {
    act(() => {
      tree = create(<StudentQrSkeleton isDark={true} wide={true} />);
    });
    expect(tree.toJSON()).toBeTruthy();
  });
});
