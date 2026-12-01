import { acquireAudio, releaseAudio } from './audioOwner';
test('a slow ownership transfer cannot start stale audio after another owner wins', async () => {
  let resolve!: () => void;
  await acquireAudio('old', () => new Promise<void>(done => { resolve = done; }));
  const slow = acquireAudio('tour', () => {});
  let started = false;
  const pending = acquireAudio('read-aloud', () => {}).then(result => { started = true; return result; });
  await Promise.resolve();
  expect(started).toBe(false);
  resolve();
  const latest = await pending;
  expect(await slow).toBeNull(); expect(latest?.()).toBe(true);
  releaseAudio('read-aloud'); expect(latest?.()).toBe(false);
});
test('releasing another component does not interrupt current narration', async () => {
  const owns = await acquireAudio('tour', () => {});
  releaseAudio('read-aloud'); expect(owns?.()).toBe(true);
  releaseAudio('tour');
});
