/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text } from 'react-native';
import { UserDirectoryCard } from './UserDirectoryCard';
import { UsersSkeleton } from './UsersSkeleton';

const { act, create } = require('react-test-renderer');

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('../../Avatar', () => {
  const { View, Text: RNText } = require('react-native');
  function MockAvatar({ name }: { name?: string }) {
    return (
      <View>
        <RNText>{name}</RNText>
      </View>
    );
  }
  return { Avatar: MockAvatar, default: MockAvatar };
});

let tree: any;

afterEach(() => {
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

describe('UserDirectoryCard & UsersSkeleton', () => {
  it('renders student directory card and fires ledger, edit, and delete independently', () => {
    const student = {
      id: 'stu-1',
      display_name: 'Aaron David',
      admission_no: '207',
      phone: '9876543210',
      current_enrollment: {
        class_name: '10',
        section_name: 'A',
        roll_number: '1',
      },
    };
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    const onOpenLedger = jest.fn();

    act(() => {
      tree = create(
        <UserDirectoryCard
          item={student}
          index={0}
          activeTab="student"
          isDark={false}
          wide={true}
          onEdit={onEdit}
          onDelete={onDelete}
          onOpenLedger={onOpenLedger}
        />,
      );
    });

    const text = collectText(tree.root);
    expect(text).toContain('Aaron David');
    expect(text).toContain('#207');
    expect(text).toContain('10');
    expect(text).toContain('A');
    expect(text).toContain('Fees');

    const ledgerBtn = findButton(tree.root, 'Fee ledger for Aaron David');
    const editBtn = findButton(tree.root, 'Edit Aaron David');
    const deleteBtn = findButton(tree.root, 'Delete Aaron David');

    act(() => {
      ledgerBtn.props.onPress();
      editBtn.props.onPress();
      deleteBtn.props.onPress();
    });

    expect(onOpenLedger).toHaveBeenCalledWith(student);
    expect(onEdit).toHaveBeenCalledWith(student);
    expect(onDelete).toHaveBeenCalledWith(student);
  });

  it('renders staff directory card without fee ledger button', () => {
    const staff = {
      id: 'stf-1',
      display_name: 'Priya Nair',
      staff_code: 'STF-04',
      designation: 'Accountant',
    };

    act(() => {
      tree = create(
        <UserDirectoryCard
          item={staff}
          index={3}
          activeTab="staff"
          isDark={true}
          wide={false}
          onEdit={jest.fn()}
          onDelete={jest.fn()}
        />,
      );
    });

    const text = collectText(tree.root);
    expect(text).toContain('Priya Nair');
    expect(text).toContain('#STF-04');
    expect(text).toContain('Accountant');
    expect(findButton(tree.root, 'Fee ledger')).toBeUndefined();
  });

  it('renders UsersSkeleton cleanly', () => {
    act(() => {
      tree = create(<UsersSkeleton isDark={false} wide={true} />);
    });
    expect(tree.toJSON()).not.toBeNull();
  });
});
