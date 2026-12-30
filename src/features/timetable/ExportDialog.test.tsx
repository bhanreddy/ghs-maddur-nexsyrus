import React from 'react';
import { Text, TouchableOpacity, TextInput } from 'react-native';
import ExportDialog from './ExportDialog';
import { loadWeek } from './week';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { create, act } = require('react-test-renderer');
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('./week', () => ({ loadWeek: jest.fn() }));

test('defaults to all classes, supports current section, teacher search and clearing selection', async () => {
  const group = (id: string) => ({ id, label: id, lessons: [{}] });
  (loadWeek as jest.Mock).mockResolvedValue({
    groups: {
      class: [group('1 A'), group('2 B')],
      teacher: [group('Lee'), group('Rao')],
    },
    periods: [],
  });
  let tree: any;
  await act(async () => {
    tree = create(
      <ExportDialog
        c={{} as React.ComponentProps<typeof ExportDialog>['c']}
        yearId="year"
        year="2026"
        current="1 A"
        staff={[]}
        close={jest.fn()}
      />,
    );
  });
  const button = (label: string) =>
    tree.root
      .findAllByType(TouchableOpacity)
      .find((el: any) => el.findAllByType(Text).some((t: any) => String(t.props.children).includes(label)));
  const checked = () =>
    tree.root
      .findAllByType(TouchableOpacity)
      .filter((el: any) => el.props.accessibilityState?.checked)
      .map((el: any) => el.findAllByType(Text)[0].props.children);
  const press = (label: string) =>
    act(() => {
      button(label).props.onPress();
    });
  expect(checked()).toEqual(['Class 1 A', 'Class 2 B']);
  press('Current section');
  expect(checked()).toEqual(['Class 1 A']);
  press('By teacher');
  act(() => {
    tree.root.findByType(TextInput).props.onChangeText('rao');
  });
  expect(
    tree.root.findAllByType(Text).some((n: any) => String(n.props.children).includes('outside this search')),
  ).toBe(true);
  press('Only matches');
  act(() => {
    tree.root.findByType(TextInput).props.onChangeText('');
  });
  expect(checked()).toEqual(['Rao']);
  press('Clear');
  expect(button('Excel').props.disabled).toBe(true);
  press('By class');
  expect(checked()).toEqual(['Class 1 A']);
  act(() => {
    tree.unmount();
  });
});
