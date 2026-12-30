import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { randomUUID } from 'node:crypto';
import { NexyReader } from '../NexyReader';
import { readingGrant, type ReadingSummary } from '../application/reading';
import { readingQueue } from '../application/readingQueue';
import { syncReading } from '../../media/scannerSession';
import * as SecureStore from 'expo-secure-store';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0, top: 0 }) }));
jest.mock('../../media/scannerSession', () => ({ syncReading: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
}));
const grant = readingGrant.parse({
  state: 'reading',
  kind: 'ENGLISH_FLUENCY',
  sessionId: randomUUID(),
  placement: randomUUID(),
  child: randomUUID(),
  version: 2,
  chapter: 'The New Red Bicycle',
  mode: 'sentence',
  goal: 'Read in three groups.',
  units: ['Aarav wears ', 'a sturdy safety helmet ', 'on his head.'].map((text) => ({ text, turn: 'child' })),
  expires_at: new Date(Date.now() + 900000).toISOString(),
  narration: null,
});
const identity = { authUserId: randomUUID(), schoolId: 1, child: grant.child, contextId: randomUUID() };
const narrator = {
  available: jest.fn(async () => true),
  stop: jest.fn(async () => {}),
  play: jest.fn(async (indices: number[], change: (i: number) => void, done: (failed: boolean) => void) => {
    indices.forEach(change);
    done(false);
  }),
};
let tree: ReactTestRenderer;
const memory = new Map<string, string>();
const sync = syncReading as jest.Mock;
const receipts = readingQueue(identity);
const save = jest.fn(async (items: ReadingSummary[]) => {
  await receipts.enqueue(grant.sessionId, items);
  return receipts.flush();
});
beforeEach(async () => {
  memory.clear();
  jest.clearAllMocks();
  (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key) => memory.get(key));
  (SecureStore.setItemAsync as jest.Mock).mockImplementation(async (key, value) => memory.set(key, value));
  (SecureStore.deleteItemAsync as jest.Mock).mockImplementation(async (key) => memory.delete(key));
  await act(async () => {
    tree = create(
      <NexyReader grant={grant} narrator={narrator} newId={randomUUID} close={jest.fn()} save={save} />,
    );
  });
});
afterEach(async () => {
  await act(async () => tree.unmount());
});
const press = async (label: string) => {
  const target = tree.root.findAll((n) => n.props.accessibilityLabel === label && !!n.props.onPress)[0];
  if (!target) throw Error('Missing button ' + label);
  await act(async () => {
    target.props.onPress();
  });
};
test('offline model, one echo, full reread, explicit summary consent and durable reconnect', async () => {
  for (const label of [
    'Listen first',
    'My turn',
    'Mark phrase',
    'Pause',
    'Continue from here',
    'Practise this phrase',
    'Listen to phrase',
    'Try the whole line',
    'Mark phrase',
    'Mark phrase',
    'Mark phrase and finish',
    'For parents',
  ])
    await press(label);
  expect(narrator.play.mock.calls.map((c) => c[0])).toEqual([[0, 1, 2], [1]]);
  expect(JSON.stringify(tree.toJSON())).not.toContain('Phrases you chose more than once');
  expect(save).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
  sync.mockRejectedValueOnce(Error('offline'));
  await press('Save to private history');
  const raw = [...memory.values()][0];
  expect(raw).not.toMatch(/Aarav|helmet|transcript|audio|token|grant|chapter|units/);
  const queued = JSON.parse(raw);
  expect(queued.map((e: { summary: ReadingSummary }) => e.summary.reached)).toEqual([2, 3]);
  expect(queued[0].summary.attempt).not.toEqual(queued[1].summary.attempt);
  await readingQueue({ ...identity, child: randomUUID() }).flush();
  expect(memory.size).toBe(1);
  sync.mockResolvedValue(undefined);
  await Promise.all([readingQueue(identity).flush(), receipts.flush()]);
  expect(memory.size).toBe(0);
  expect(sync.mock.calls.map((c) => c[2].attempt)).toEqual([
    queued[0].summary.attempt,
    queued[0].summary.attempt,
    queued[1].summary.attempt,
  ]);
  expect(sync.mock.calls.every((c) => c[1] === grant.sessionId)).toBe(true);
});
test('direct finish needs no drill or network, interruption disposes playback', async () => {
  for (const label of ['Read now', 'Mark phrase', 'Mark phrase', 'Mark phrase and finish'])
    await press(label);
  expect(JSON.stringify(tree.toJSON())).toContain('You reached the end');
  expect(narrator.play).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
  await act(async () => tree.unmount());
  expect(narrator.stop).toHaveBeenCalledTimes(2);
});
test('the second unsuccessful reread offers a shared read or finish', async () => {
  await press('Read now');
  for (let i = 0; i < 2; i++) {
    await press('Practise this phrase');
    await press('My turn');
    await press('Try the whole line');
  }
  await press('Practise this phrase');
  expect(JSON.stringify(tree.toJSON())).toContain('Finish for now');
  expect(JSON.stringify(tree.toJSON())).toContain('Read together');
  await press('For parents');
  expect(JSON.stringify(tree.toJSON())).toContain('Phrases you chose more than once');
  expect(tree.root.findAll((n) => n.children.includes('Aarav wears'))).toHaveLength(1);
});
test('dialogue skips directions in playback and counts only the child turn', async () => {
  const dialogue = readingGrant.parse({
    ...grant,
    mode: 'dialogue',
    units: [
      { text: 'A. ', turn: 'direction' },
      { text: 'Hello!\n', turn: 'partner' },
      { text: 'B. ', turn: 'direction' },
      { text: 'Hi!', turn: 'child' },
    ],
  });
  await act(async () =>
    tree.update(
      <NexyReader grant={dialogue} narrator={narrator} newId={randomUUID} close={jest.fn()} save={save} />,
    ),
  );
  await press('Listen first');
  expect(narrator.play.mock.calls[0][0]).toEqual([1, 3]);
  await press('My turn');
  await press('Mark phrase and finish');
  expect(JSON.stringify(tree.toJSON())).toContain('You reached the end');
});
test('bad or overlapping recording cues cannot enter the player', () => {
  const narration = {
    durationMs: 300,
    base64: 'YQ==',
    cues: [
      [0, 100],
      [80, 200],
      [200, 300],
    ],
  };
  expect(readingGrant.safeParse({ ...grant, narration }).success).toBe(false);
  expect(
    readingGrant.safeParse({
      ...grant,
      narration: {
        ...narration,
        cues: [
          [0, 80],
          [80, 200],
          [200, 320],
        ],
      },
    }).success,
  ).toBe(false);
});
test('server denial clears the receipt and the queue rejects extra private fields', async () => {
  const item: ReadingSummary = {
    attempt: randomUUID(),
    version: 2,
    reached: 1,
    practice: false,
    durationMs: 200,
    endedAt: new Date().toISOString(),
    rules: 'guided-1',
  };
  await expect(
    receipts.enqueue(grant.sessionId, [Object.assign({}, item, { transcript: 'example' })]),
  ).rejects.toThrow();
  await receipts.enqueue(grant.sessionId, [item, item]);
  expect(JSON.parse([...memory.values()][0])).toHaveLength(1);
  sync.mockRejectedValueOnce({ statusCode: 403 });
  expect(await receipts.flush()).toBe('denied');
  expect(memory.size).toBe(0);
});
