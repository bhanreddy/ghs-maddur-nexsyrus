import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReadingGrant, ReadingSummary } from './application/reading';
import type { Narrator } from './platform/nexyNarrator';

type Step = 'ready' | 'read' | 'paused' | 'coach' | 'echo' | 'together' | 'finish';
type Props = {
  grant: ReadingGrant;
  narrator: Narrator;
  newId: () => string;
  close: () => void;
  onComplete?: () => void;
  preview?: boolean;
  save: (summaries: ReadingSummary[]) => Promise<'pending' | 'denied' | 'saved'>;
};
const ink = '#173B62',
  wine = '#692539',
  pine = '#27574B',
  blue = '#ECF5FF';
const labels: Record<Step, string> = {
  ready: 'Read with Nexy',
  read: 'Your turn',
  paused: 'Take a break',
  coach: 'One phrase to practise',
  echo: 'Say it back',
  together: 'Read together',
  finish: 'Reading complete',
};

function Passage({
  grant,
  active,
  reached,
  size,
  focus,
}: {
  grant: ReadingGrant;
  active: number;
  reached: number;
  size: number;
  focus: number;
}) {
  const opacity = useRef(new Animated.Value(1)).current;
  const reduced = useRef(true);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        reduced.current = v;
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
      reduced.current = v;
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (reduced.current) return;
    opacity.setValue(0.55);
    const fade = Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true });
    fade.start();
    return () => fade.stop();
  }, [active, opacity]);
  let turn = 0;
  return (
    <Text style={[styles.passage, { fontSize: size, lineHeight: Math.round(size * 1.6) }]}>
      {grant.units.map((unit, index) => {
        const child = unit.turn === 'child';
        const marked = child && turn++ < reached;
        const current = child && index === active;
        return (
          <Animated.Text
            key={index}
            style={[
              !child && styles.other,
              marked && styles.marked,
              current && [styles.current, { opacity }],
              child && index === focus && styles.focus,
            ]}
          >
            {unit.text}
          </Animated.Text>
        );
      })}
    </Text>
  );
}

export function NexyReader({ grant, narrator, newId, close, save, onComplete, preview }: Props) {
  const insets = useSafeAreaInsets();
  const turns = useMemo(() => grant.units.flatMap((unit, i) => (unit.turn === 'child' ? [i] : [])), [grant]);
  const [step, setStep] = useState<Step>('ready');
  const [size, setSize] = useState(26);
  const [reached, setReached] = useState(0);
  const [focus, setFocus] = useState(-1);
  const [listening, setListening] = useState(-1);
  const [heard, setHeard] = useState(false);
  const [voice, setVoice] = useState<boolean | null>(null);
  const [parents, setParents] = useState(false);
  const [attempts, setAttempts] = useState<ReadingSummary[]>([]);
  const [sync, setSync] = useState('');
  const saved = useRef(0);
  const attempt = useRef({ id: '', start: 0, elapsed: 0 });
  const live = useRef(true);
  const lock = useRef(false);
  const playing = listening >= 0;
  const retries = attempts.filter((a) => a.practice).length;
  const current = turns[reached] ?? -1;
  const practising = step === 'coach' || step === 'echo';
  const active = playing ? listening : practising ? focus : step === 'read' ? current : -1;
  useEffect(() => {
    live.current = true;
    void narrator
      .available()
      .then((ok) => {
        if (live.current) setVoice(ok);
      })
      .catch(() => {
        if (live.current) setVoice(false);
      });
    return () => {
      live.current = false;
      void narrator.stop().catch(() => {});
    };
  }, [narrator]);
  const stop = () => {
    setListening(-1);
    void narrator.stop().catch(() => {});
  };
  const listen = () => {
    const indices = practising ? [focus] : grant.units.flatMap((u, i) => (u.turn === 'direction' ? [] : [i]));
    setListening(indices[0]);
    const done = (failed: boolean) => {
      if (!live.current) return;
      setListening(-1);
      if (failed) setVoice(false);
      else if (step === 'coach') setStep('echo');
      else setHeard(true);
    };
    void narrator
      .play(
        indices,
        (i) => {
          if (live.current) setListening(i);
        },
        done,
      )
      .catch(() => done(true));
  };
  const begin = () => {
    stop();
    attempt.current = { id: newId(), start: performance.now(), elapsed: 0 };
    setReached(0);
    setFocus(-1);
    setStep('read');
    setParents(false);
    setSync('');
  };
  const pause = () => {
    attempt.current.elapsed += performance.now() - attempt.current.start;
    setStep('paused');
  };
  function end(count: number, practice: boolean) {
    const a = attempt.current;
    if (!a.id) return;
    if (count > 0) {
      const elapsed = a.elapsed + (step === 'paused' ? 0 : performance.now() - a.start);
      const result: ReadingSummary = {
        attempt: a.id,
        version: grant.version,
        reached: count,
        practice,
        durationMs: Math.max(0, Math.round(elapsed)),
        endedAt: new Date().toISOString(),
        rules: 'guided-1',
      };
      setAttempts((prev) => [...prev, result]);
    }
    a.id = '';
    setReached(count);
    if (practice) {
      setFocus(current);
      setStep(retries >= 2 || attempts.length >= 5 ? 'together' : 'coach');
    } else setStep('finish');
  }
  function mark() {
    if (reached + 1 === turns.length) end(turns.length, false);
    else setReached(reached + 1);
  }
  const persist = async () => {
    if (lock.current) return;
    lock.current = true;
    const next = attempts.slice(saved.current);
    setSync('Saving…');
    try {
      const state = await save(next);
      if (!live.current) return;
      if (state === 'denied') {
        close();
        return;
      }
      saved.current = attempts.length;
      setSync(state === 'saved' ? 'Saved in private history.' : 'Saved on this phone. Sync when online.');
    } catch {
      if (live.current) setSync('Could not save. Check your connection and try again.');
    } finally {
      lock.current = false;
    }
  };
  const button = (label: string, action: () => void, primary = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={action}
      style={({ pressed }) => [styles.button, primary && styles.primary, pressed && styles.pressed]}
    >
      <Text style={[styles.buttonText, primary && styles.light]}>{label}</Text>
    </Pressable>
  );
  const last = attempts.at(-1);
  const prior = attempts.at(-2);
  // Only repeat requests from separate parent-marked reads of this pinned passage count.
  const practiceList = turns.filter(
    (_, i) =>
      new Set(attempts.filter((a) => a.practice && a.reached === i + 1).map((a) => a.attempt)).size >= 2,
  );
  const complete = step === 'finish' && reached === turns.length && !last?.practice;
  const finished = step === 'finish' || step === 'together';
  const helper = () => {
    if (playing) return 'Listen to the words. Join in when you’re ready.';
    if (step === 'ready' && voice === null) return 'Checking for an offline voice…';
    if (step === 'ready')
      return voice === false ? 'Read with a grown-up. Take turns saying the line.' : grant.goal;
    if (step === 'read') return 'Read aloud. Grown-up, tap after each blue phrase. The microphone is off.';
    if (step === 'paused') return 'Continue from the next blue phrase.';
    if (step === 'coach')
      return voice
        ? 'Listen once. Then say the underlined words.'
        : 'Ask a grown-up to say the underlined words.';
    if (step === 'echo') return 'Say just the underlined words. Then try the whole line again.';
    if (step === 'together') return 'Take turns with a grown-up, or finish for now.';
    if (complete && prior?.practice && prior.reached < turns.length)
      return 'You tried the phrase and came back to the whole line!';
    if (complete) return 'You reached the end of the line!';
    return reached ? 'You practised part of the line.' : 'Come back to this line when you’re ready.';
  };
  return (
    <View style={[styles.root, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 8 }]}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.toolbar}>
        {button('Close', close)}
        <View style={styles.row}>
          {button('Smaller', () => setSize((n) => Math.max(22, n - 2)))}
          {button('Larger', () => setSize((n) => Math.min(36, n + 2)))}
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.chapter}>{grant.chapter}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {playing ? 'Listen with Nexy' : finished && !complete ? 'Read together' : labels[step]}
        </Text>
        <Passage grant={grant} active={active} reached={reached} size={size} focus={focus} />
        {(reached > 0 || step === 'read') && (
          <Text style={styles.progress} accessibilityLiveRegion="polite">
            {reached > 0 ? '✓  ' : ''}
            {reached} of {turns.length} phrases marked
          </Text>
        )}
        <View style={styles.guide}>
          <Text style={styles.companion}>Nexy · artwork pending</Text>
          <Text accessibilityLiveRegion="polite" style={styles.cue}>
            {helper()}
          </Text>
        </View>
        {finished && button(parents ? 'Hide details' : 'For parents', () => setParents(!parents))}
        {parents && finished && (
          <View style={styles.details}>
            <Text style={styles.chapter}>Parent Tap-along</Text>
            {attempts.map((a, i) => (
              <Text key={a.attempt} style={styles.note}>
                Read {i + 1} · {a.reached} of {turns.length} phrases marked
                {a.practice ? ' · practice requested' : ''}
              </Text>
            ))}
            {practiceList.length > 0 && (
              <View style={{ gap: 6 }}>
                <Text style={styles.chapter}>Phrases you chose more than once</Text>
                {practiceList.map((i) => (
                  <Text key={i} style={styles.note}>
                    {grant.units[i].text.trim()}
                  </Text>
                ))}
              </View>
            )}
            <Text style={styles.note}>
              At home, take turns reading “{grant.units.map((u) => u.text).join('')}”
            </Text>
            {!preview && !!attempts.length && (
              <>
                <Text style={styles.note}>
                  Save phrase counts and practice time for this child for 90 days.
                </Text>
                {button(
                  saved.current === attempts.length ? 'Sync history' : 'Save to private history',
                  () => void persist(),
                )}
                {!!sync && (
                  <Text accessibilityLiveRegion="polite" style={styles.note}>
                    {sync}
                  </Text>
                )}
              </>
            )}
          </View>
        )}
      </ScrollView>
      <View style={styles.actions}>
        {playing ? (
          button(
            'My turn',
            practising
              ? () => {
                  stop();
                  setStep('echo');
                }
              : begin,
            true,
          )
        ) : (
          <>
            {step === 'ready' && (
              <>
                {voice && !heard && button('Listen first', listen, true)}
                {button(heard ? 'My turn' : 'Read now', begin, !voice || heard)}
                {voice && heard && button('Replay', listen)}
                {voice === false &&
                  button(
                    'Check offline voice',
                    () =>
                      void narrator
                        .available()
                        .then(setVoice)
                        .catch(() => setVoice(false)),
                  )}
              </>
            )}
            {step === 'read' && (
              <>
                {button(reached + 1 === turns.length ? 'Mark phrase and finish' : 'Mark phrase', mark, true)}
                <View style={styles.row}>
                  {button('Practise this phrase', () => end(reached + 1, true))}
                  {button('Pause', pause)}
                </View>
              </>
            )}
            {step === 'paused' && (
              <>
                {button(
                  'Continue from here',
                  () => {
                    attempt.current.start = performance.now();
                    setStep('read');
                  },
                  true,
                )}
                {button('Finish for now', () => end(reached, false))}
              </>
            )}
            {step === 'coach' && (
              <>
                {voice && button('Listen to phrase', listen, true)}
                {button('My turn', () => setStep('echo'), !voice)}
              </>
            )}
            {step === 'echo' && (
              <>
                {button('Try the whole line', begin, true)}
                {voice && button('Replay phrase', listen)}
              </>
            )}
            {finished && (
              <>
                {button(
                  complete ? 'Finish' : 'Finish for now',
                  complete && onComplete ? onComplete : close,
                  true,
                )}
                {attempts.length < 6 && button(step === 'together' ? 'Read together' : 'Read again', begin)}
              </>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFCF6' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' },
  body: {
    paddingHorizontal: 26,
    paddingVertical: 30,
    gap: 16,
    maxWidth: 620,
    width: '100%',
    alignSelf: 'center',
  },
  chapter: { fontSize: 16, fontWeight: '600', color: pine },
  title: { fontSize: 22, fontWeight: '700', color: ink },
  passage: { fontWeight: '500', color: ink, marginVertical: 28 },
  current: { backgroundColor: '#D6EAFF', color: '#103C75' },
  other: { color: '#66717D' },
  marked: { color: pine },
  focus: { textDecorationLine: 'underline', textDecorationColor: wine },
  progress: { fontSize: 16, color: pine, fontWeight: '600' },
  guide: { backgroundColor: blue, padding: 18, borderRadius: 18, gap: 8 },
  companion: { color: ink, fontWeight: '600', fontSize: 14 },
  cue: { color: ink, fontSize: 18, lineHeight: 27 },
  note: { color: ink, fontSize: 16, lineHeight: 24 },
  details: { gap: 12, paddingBottom: 16 },
  actions: {
    gap: 6,
    paddingHorizontal: 22,
    paddingTop: 8,
    width: '100%',
    alignSelf: 'center',
    maxWidth: 620,
  },
  button: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonText: { color: wine, fontWeight: '700', fontSize: 16, textAlign: 'center' },
  primary: { backgroundColor: wine, minHeight: 56 },
  light: { color: 'white', fontSize: 18 },
  pressed: { opacity: 0.7 },
});
