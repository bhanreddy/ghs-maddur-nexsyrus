import { formatSpokenText } from './voice';
import { catalogSpeechHints, localRecognition, reviewChoices } from './recognition';

type Result = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
class TestRecognition {
  static last: TestRecognition;
  static available = jest.fn(async ({ langs }: { langs: string[] }) => langs[0] === 'hi-IN' ? 'downloadable' : 'available');
  lang = '';
  processLocally = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult: ((result: Result) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  start = jest.fn();
  abort = jest.fn();
  constructor() { TestRecognition.last = this; }
}

test('recognition requires the exact locale and an installed local model', async () => {
  expect(await localRecognition().available('en-IN')).toBe(false);
  const adapter = localRecognition(TestRecognition);
  await expect(adapter.available('en-IN')).resolves.toBe(true);
  await expect(adapter.available('te-IN')).resolves.toBe(true);
  await expect(adapter.available('hi-IN')).resolves.toBe(false);
  expect(TestRecognition.available).toHaveBeenLastCalledWith({ langs: ['hi-IN'], processLocally: true });
});

test('transcription stays local, updates draft and stops on cancellation', () => {
  const update = jest.fn();
  const end = jest.fn();
  const stop = localRecognition(TestRecognition).start('te-IN', update, end);
  const engine = TestRecognition.last;
  expect(engine.processLocally).toBe(true);
  expect(engine.lang).toBe('te-IN');
  expect(engine.interimResults).toBe(true);
  engine.onresult?.({ results: [[{ transcript: 'నిన్న' }], [{ transcript: 'హాజరు' }]] });
  expect(update).toHaveBeenCalledWith('నిన్న హాజరు');
  stop();
  expect(engine.abort).toHaveBeenCalledTimes(1);
  expect(engine.onresult).toBeNull();
  engine.onend?.();
  expect(end).not.toHaveBeenCalled();
});

test('spoken answers format currency and natural numbers in each locale', () => {
  expect(formatSpokenText('This month’s posted collections total INR 50,000.', 'en-IN'))
    .toBe('This month’s posted collections total fifty thousand rupees.');
  expect(formatSpokenText('3 classes have incomplete attendance registers.', 'en-IN'))
    .toBe('Three classes have incomplete attendance registers.');
  expect(formatSpokenText('Attendance was 95% based on recorded marks.', 'en-IN'))
    .toBe('Attendance was 95 percent based on recorded marks.');
  expect(formatSpokenText('నమోదైన ఫీజు వసూళ్ల మొత్తం INR 50000.', 'te-IN'))
    .toBe('నమోదైన ఫీజు వసూళ్ల మొత్తం యాభై వేల రూపాయలు.');
  expect(formatSpokenText('दर्ज फीस संग्रह का कुल योग INR 50000 है।', 'hi-IN'))
    .toBe('दर्ज फीस संग्रह का कुल योग पचास हजार रुपये है।');
});

test('unavailable confidence is ignored and only observed alternatives are offered', () => {
  expect(reviewChoices('Class eight A', { confidence: -1 })).toEqual([]);
  expect(reviewChoices('Class eight A', { confidence: 0.4 })).toEqual(['Class eight A']);
  expect(reviewChoices('fifty thousand', { alternatives: ['fifty thousand', 'fifteen thousand'] }))
    .toEqual(['fifty thousand', 'fifteen thousand']);
});

test('spoken money preserves the sign and fractional subunit exactly once', () => {
  expect(formatSpokenText('INR -23.5', 'en-IN')).toBe('minus 23 rupees and 50 paise');
  expect(formatSpokenText('₹1.01', 'hi-IN')).toBe('1 रुपया 1 पैसा');
  expect(formatSpokenText('₹23.05', 'te-IN')).toBe('23 రూపాయలు 5 పైసలు');
});

test('browser alternatives retain the surrounding phrase and exclude fabricated combinations', () => {
  const update = jest.fn();
  const finish = jest.fn();
  localRecognition(TestRecognition).start('en-IN', update, finish);
  const engine = TestRecognition.last;
  expect(engine.maxAlternatives).toBe(5);
  engine.onresult?.({ results: [[{ transcript: 'class eight' }], [{ transcript: 'B' }, { transcript: 'D' }], [{ transcript: 'attendance' }]] });
  expect(update).toHaveBeenLastCalledWith('class eight B attendance', { alternatives: ['class eight D attendance'], confidence: undefined });
  engine.onend?.();
  expect(finish).toHaveBeenCalledWith(false);
  localRecognition(TestRecognition).start('en-IN', update, finish);
  TestRecognition.last.onend?.();
  expect(finish).toHaveBeenLastCalledWith(true);
});

test('Android vocabulary hints contain only school terms present in the authorized examples', () => {
  expect(catalogSpeechHints(['attendance for admission number ADM-123', 'ఈ నెల హాజరు', 'आज उपस्थिति']))
    .toEqual(['attendance', 'హాజరు', 'उपस्थिति']);
});
