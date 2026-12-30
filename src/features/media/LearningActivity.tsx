import { ModelExplorer, BuildAnswer } from './InteractiveActivities';
import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import {
  AppState,
  FlatList,
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  Image,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import { androidAnswerVoice } from '../intelligence-compiler/androidAnswerVoice';
import { Audio } from 'expo-av';
import NetInfo from '@react-native-community/netinfo';
import { acquireAudio, releaseAudio } from '../../services/audioOwner';
import { useStudentQuery } from '../../hooks/useStudentQuery';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import LMSVideoModal from '../../components/lms/LMSVideoModal';
import { NexyReader } from '../fluency/NexyReader';
import { createNarrator } from '../fluency/platform/nexyNarrator';
import { readingQueue } from '../fluency/application/readingQueue';
import { scannerPlayback } from './protectedAdapter';
import { watchScannerIdentity } from './scannerLifecycle';
import {
  listLessons,
  openLesson,
  selectElement,
  finishElement,
  approveLesson,
  type CameraSession,
  type LessonGrant,
} from './scannerSession';

type Identity = { authUserId: string; schoolId: number; contextId: string | null };
type Activity = Awaited<ReturnType<typeof selectElement>>;
type Row = LessonGrant['elements'][number];
const accents = { ink: '#14335B', pine: '#006556', wine: '#902649', violet: '#5A3DA2' };
const backgrounds = { sky: '#E8F4FF', mint: '#E3F7ED', paper: '#FFF5E4', white: '#FFFFFF' };
const glyphs: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  book: 'book',
  mic: 'mic',
  music: 'musical-notes',
  image: 'image',
  star: 'star',
  pencil: 'pencil',
  play: 'play',
  quiz: 'help-circle',
};
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: backgrounds.sky },
  stack: { padding: 20, gap: 16, flexGrow: 1, maxWidth: 720, width: '100%', alignSelf: 'center' },
  title: { fontSize: 28, lineHeight: 35, fontWeight: '800', color: accents.ink },
  note: { color: '#36516C', fontSize: 17, lineHeight: 25 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  tile: {
    padding: 18,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBDBE6',
    gap: 10,
  },
  action: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 50,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: { fontSize: 18, fontWeight: '700', color: accents.ink },
  tiny: { fontWeight: '700', fontSize: 14, letterSpacing: 1, color: accents.pine },
});
function Button({
  label,
  onPress,
  color,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: color || '#FFFFFF', opacity: disabled || pressed ? 0.55 : 1 },
      ]}
    >
      <Text style={[styles.label, color ? { color: 'white' } : null]}>{label}</Text>
    </Pressable>
  );
}
function Listen({ url, text, heard }: { url: string; text: string; heard: () => void }) {
  const [playing, setPlaying] = useState(false),
    [error, setError] = useState(false);
  const owner = useRef(randomUUID()).current,
    speaking = useRef(false),
    player = useRef<Audio.Sound | null>(null),
    live = useRef(true);
  const stop = useCallback(async () => {
    const sound = player.current;
    player.current = null;
    releaseAudio(owner);
    if (live.current) setPlaying(false);
    if (speaking.current) {
      speaking.current = false;
      await androidAnswerVoice.stop().catch(() => {});
    }
    if (sound) {
      sound.setOnPlaybackStatusUpdate(null);
      await sound.unloadAsync().catch(() => {});
    }
  }, [owner]);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      void stop();
    };
  }, [stop]);
  async function play() {
    setError(false);
    setPlaying(true);
    try {
      const valid = await acquireAudio(owner, stop);
      if (!valid || !live.current) {
        await stop();
        return;
      }
      if (url === 'builtin:voice') {
        if (!(await androidAnswerVoice.available('en-IN'))) throw Error('Offline voice unavailable');
        if (!live.current || !valid()) return;
        speaking.current = true;
        const end = (ok: boolean) => {
          if (live.current && valid()) {
            speaking.current = false;
            if (ok) heard();
            else setError(true);
            void stop();
          }
        };
        androidAnswerVoice.speak(text, 'en-IN', (failed) => end(!failed));
        return;
      }
      const { sound } = await Audio.Sound.createAsync({ uri: url });
      if (!valid() || !live.current) {
        await sound.unloadAsync();
        return;
      }
      player.current = sound;
      sound.setOnPlaybackStatusUpdate((s) => {
        if (!live.current || !valid()) return;
        if (s.isLoaded && s.didJustFinish) {
          heard();
          void stop();
        }
        if (!s.isLoaded && s.error) {
          setError(true);
          void stop();
        }
      });
      await sound.playAsync();
    } catch {
      if (live.current) setError(true);
      await stop();
    }
  }
  return (
    <>
      {error &&
        (url === 'builtin:voice' ? (
          <>
            <Text style={styles.note}>
              Offline voice unavailable. Ask a grown-up to say the words, then repeat them together.
            </Text>
            <Button label="We practised together" onPress={heard} />
          </>
        ) : (
          <Text style={styles.note}>Check your connection and try the audio again.</Text>
        ))}
      <Button
        label={playing ? 'Stop audio' : 'Listen'}
        onPress={() => void (playing ? stop() : play())}
        color={accents.pine}
      />
    </>
  );
}

export function LearningActivity({
  identity,
  lesson,
  childName,
  close,
}: {
  identity: Identity;
  lesson: LessonGrant;
  childName: string;
  close: () => void;
}) {
  const { theme, isDark } = useTheme();
  const [rows, setRows] = useState(lesson.elements),
    [selected, setSelected] = useState<Row>(),
    [active, setActive] = useState<Activity>();
  const [busy, setBusy] = useState(false),
    [hint, setHint] = useState(''),
    [feedback, setFeedback] = useState(''),
    [ready, setReady] = useState(false);
  const [confirmed, setConfirmed] = useState(lesson.review);
  const live = useRef(true),
    lock = useRef(false),
    started = useRef(false),
    last = useRef(0);
  const narrator = useMemo(() => (active?.state === 'reading' ? createNarrator(active) : null), [active]);
  const color = accents[lesson.accent],
    grid = lesson.layout === 'grid',
    steps = lesson.layout === 'steps',
    done = rows.filter((r) => r.done).length;
  const typography = {
    fontSize: lesson.typography === 'large' ? 26 : 21,
    lineHeight: lesson.typography === 'large' ? 38 : 32,
    fontFamily:
      lesson.typography === 'serif' ? Platform.select({ ios: 'Georgia', android: 'serif' }) : undefined,
    color,
  };
  const action = (label: string, fn: () => void, primary = false, disabled = false) => (
    <Button label={label} onPress={fn} color={primary ? color : undefined} disabled={disabled || busy} />
  );
  const back = () => {
    setActive(undefined);
    setSelected(undefined);
    setHint('');
    setFeedback('');
    setReady(false);
  };
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(
    () => () => {
      if (active?.state === 'video') active.session.close();
    },
    [active],
  );
  const run = useCallback(async (work: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setHint('');
    try {
      await work();
    } catch {
      if (live.current) setHint('Could not connect. Try again or reopen this lesson.');
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }, []);
  const choose = useCallback(
    (r: Row) => {
      void run(async () => {
        const a = await selectElement(identity, lesson, r.id);
        if (!live.current) {
          if (a.state === 'video') a.session.close();
          return;
        }
        last.current = 0;
        setSelected(r);
        setActive(a);
      });
    },
    [lesson, identity, run],
  );
  useEffect(() => {
    if (!confirmed || started.current) return;
    started.current = true;
    if (rows.length === 1 || lesson.first) choose((steps && rows.find((r) => !r.done)) || rows[0]);
  }, [confirmed, lesson.first, choose, rows, steps]);
  function mark(id: string) {
    setRows((old) => old.map((r) => (r.id === id ? { ...r, done: true } : r)));
  }
  function finish(answer?: number | number[]) {
    if (!selected) return;
    void run(async () => {
      const result = await finishElement(identity, lesson.sessionId, selected.id, answer);
      if (!live.current) return;
      if (!result.correct) {
        setHint(result.explanation || 'Try another answer.');
        return;
      }
      mark(selected.id);
      if (result.explanation) setFeedback(result.explanation);
      else back();
    });
  }
  const message = (
    <>
      {busy && <ActivityIndicator color={color} />}
      {!!hint && (
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {hint}
        </Text>
      )}
    </>
  );
  if (active?.state === 'reading' && narrator) {
    const reading = active;
    return (
      <View style={{ flex: 1 }}>
        {message}
        <NexyReader
          grant={reading}
          narrator={narrator}
          close={back}
          onComplete={() => finish()}
          preview={lesson.review}
          newId={randomUUID}
          save={async (items) => {
            if (!lesson.child) return 'denied';
            const queue = readingQueue({ ...identity, child: lesson.child });
            await queue.enqueue(reading.sessionId, items);
            const state = await queue.flush();
            if (
              state === 'saved' &&
              items.some(
                (i) => !i.practice && i.reached === reading.units.filter((u) => u.turn === 'child').length,
              ) &&
              selected
            )
              mark(selected.id);
            return state;
          }}
        />
      </View>
    );
  }
  if (active?.state === 'video' && selected) {
    const { session } = active;
    return (
      <LMSVideoModal
        visible
        theme={theme}
        isDark={isDark}
        onClose={back}
        onProgressUpdated={() => {}}
        material={{
          id: session.grant.sessionId,
          content_url: '',
          title: selected.title,
          course_title: lesson.title,
          teacher_name: 'NexMaxx',
          playback: scannerPlayback(session),
        }}
        onMediaEvent={(event, pos, watched, duration) => {
          if (event === 'progress' && Date.now() - last.current < 15000) return;
          last.current = Date.now();
          void session
            .progress(event, pos, watched, duration)
            .then((saved) => {
              if (
                live.current &&
                event === 'playback_completed' &&
                Number((saved as { completionPercentage: number }).completionPercentage) >= 95
              )
                mark(selected.id);
            })
            .catch(() => {
              if (live.current) {
                back();
                setHint('Video paused. Reopen it to continue.');
              }
            });
        }}
      />
    );
  }
  const item = active?.state === 'content' ? active.data : null;
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: backgrounds[lesson.background] }]}>
      <ScrollView contentContainerStyle={styles.stack}>
        <View style={styles.row}>
          <Text style={[styles.tiny, { flexShrink: 1 }]}>
            {lesson.review ? 'STAFF PREVIEW' : lesson.subjectLabel.toUpperCase()} {done} / {rows.length}
          </Text>
          {action(item ? 'Back' : 'Close', item ? back : close)}
        </View>
        <View style={{ height: 7, backgroundColor: '#D0DFE9', borderRadius: 6 }}>
          <View
            style={{
              height: 7,
              borderRadius: 6,
              width: ((done * 100) / rows.length + '%') as `${number}%`,
              backgroundColor: color,
            }}
          />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color }]}>
          {item?.title || lesson.title}
        </Text>
        {message}
        {!confirmed ? (
          <>
            <Text style={styles.note}>
              Learning with {childName}? Switch profiles first if this is for another child.
            </Text>
            {action('Continue with ' + childName, () => setConfirmed(true), true)}
          </>
        ) : item ? (
          <View style={[styles.tile, lesson.layout === 'page' && { flex: 1, justifyContent: 'center' }]}>
            {item.type === 'image' && item.url === 'builtin:ball' ? (
              <View
                accessibilityRole="image"
                accessible
                accessibilityLabel={item.alt}
                onLayout={() => setReady(true)}
                style={{
                  width: 148,
                  height: 148,
                  backgroundColor: '#D82E3F',
                  borderRadius: 74,
                  alignSelf: 'center',
                  margin: 28,
                  borderBottomWidth: 11,
                  borderColor: '#AF1A2E',
                }}
              >
                <View
                  style={{
                    backgroundColor: '#FF8E84',
                    margin: 26,
                    width: 33,
                    height: 23,
                    borderRadius: 20,
                    transform: [{ rotate: '-32deg' }],
                  }}
                />
              </View>
            ) : (
              item.type === 'image' && (
                <Image
                  accessibilityLabel={item.alt}
                  accessible
                  resizeMode="contain"
                  style={{ width: '100%', height: 240 }}
                  source={{ uri: item.url }}
                  onLoad={() => setReady(true)}
                  onError={() => setHint('Image unavailable. Go back and try again.')}
                />
              )
            )}
            <Text style={typography}>{item.text}</Text>
            {item.type === 'audio' && <Listen text={item.text} url={item.url} heard={() => setReady(true)} />}
            {item.type === 'vocabulary' && <Text style={styles.note}>{item.example}</Text>}
            {item.type === 'practice' &&
              (ready ? (
                <Text style={styles.note}>{item.explanation}</Text>
              ) : (
                action('Check my answer', () => setReady(true))
              ))}
            {item.type === 'model3d' && <ModelExplorer model={item} onStage={setReady} />}
            {item.type === 'quiz' || item.type === 'match' || item.type === 'sequence' ? (
              feedback ? (
                <>
                  <Text accessibilityLiveRegion="polite" style={styles.note}>
                    {feedback}
                  </Text>
                  {action('Continue', back, true)}
                </>
              ) : item.type === 'quiz' ? (
                item.options.map((opt, i) => <View key={i}>{action(opt, () => finish(i), true)}</View>)
              ) : (
                <BuildAnswer
                  options={item.options}
                  prompts={item.type === 'match' ? item.prompts : undefined}
                  busy={busy}
                  submit={finish}
                />
              )
            ) : (
              action(
                'I’m done',
                () => finish(),
                true,
                ['image', 'audio', 'practice', 'model3d'].includes(item.type) && !ready,
              )
            )}
          </View>
        ) : (
          <>
            {!!lesson.instruction && <Text style={styles.note}>{lesson.instruction}</Text>}
            {done === rows.length && (
              <Text accessibilityLiveRegion="polite" style={styles.label}>
                {lesson.review ? 'All activities checked' : 'Lesson complete!'}
              </Text>
            )}
            <View style={{ flexDirection: grid ? 'row' : 'column', flexWrap: 'wrap', gap: 12 }}>
              {rows.map((r, i) => {
                const locked = steps && rows.slice(0, i).some((prev) => !prev.done);
                return (
                  <Pressable
                    key={r.id}
                    accessibilityLabel={r.title}
                    disabled={busy || locked}
                    accessibilityRole="button"
                    onPress={() => choose(r)}
                    style={({ pressed }) => [
                      styles.tile,
                      {
                        width: grid ? '47%' : '100%',
                        opacity: locked || pressed ? 0.58 : 1,
                        minHeight: lesson.layout === 'page' ? 175 : 100,
                      },
                    ]}
                  >
                    <View style={styles.row}>
                      <Ionicons
                        name={locked ? 'lock-closed' : glyphs[r.icon] || 'book'}
                        size={32}
                        color={color}
                      />
                      <Text style={styles.tiny}>{r.done ? '✓ Done' : steps ? 'Step ' + (i + 1) : ''}</Text>
                    </View>
                    <Text style={[typography, { fontWeight: '700' }]}>{r.title}</Text>
                  </Pressable>
                );
              })}
            </View>
            {lesson.review &&
              action(
                'Approve this version',
                () =>
                  void run(async () => {
                    await approveLesson(identity, lesson.sessionId);
                    close();
                  }),
                true,
                done !== rows.length,
              )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function SubjectLibrary() {
  const { user, portalContexts, session } = useAuth(),
    { theme } = useTheme();
  const contexts = portalContexts ?? user?.portalContexts;
  const { data } = useStudentQuery<{ profile: { id: string } }>(
    '/student/dashboard',
    'dashboard',
    120000,
    user?.userId,
    { enabled: !!user && !contexts?.activeContext && user.role?.code === 'student', persist: true },
  );
  const child =
    contexts?.activeContext?.student_id ??
    (!contexts?.activeContext && user?.role?.code === 'student' ? data?.profile.id : null);
  const [opened, setOpened] = useState(false);
  const close = useCallback(() => setOpened(false), []);
  const authUserId = session?.supabaseSession.user.id ?? user?.userId,
    contextId = contexts?.activeContextId ?? null,
    schoolId = user?.schoolId;
  const identity = useMemo(
    () => (authUserId && schoolId ? { authUserId, contextId, schoolId } : null),
    [authUserId, contextId, schoolId],
  );
  if (!user || !child || !identity || Platform.OS === 'web') return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="E-Content"
        onPress={() => setOpened(true)}
        style={styles.action}
      >
        <Text style={[styles.label, { color: theme.colors.primary }]}>E-Content</Text>
      </Pressable>
      {opened && (
        <Library
          key={[child, identity.authUserId, identity.contextId, identity.schoolId].join('/')}
          child={child}
          identity={identity}
          name={contexts?.activeContext?.display_name || user.displayName}
          close={close}
        />
      )}
    </>
  );
}
function Library({
  identity,
  child,
  name,
  close,
}: {
  identity: Identity;
  child: string;
  name: string;
  close: () => void;
}) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listLessons>>>([]),
    [session, setSession] = useState<CameraSession>(),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(true);
  const generation = useRef(0);
  const [filter, setFilter] = useState('');
  const subjects = Array.from(new Map(rows.map((r) => [r.subject, r.subjectLabel])).entries());
  const visible =
    filter && subjects.some(([code]) => code === filter) ? rows.filter((r) => r.subject === filter) : rows;
  const refresh = useCallback(
    async (id?: string) => {
      const current = ++generation.current;
      setError(false);
      setBusy(true);
      try {
        if (id) {
          const next = await openLesson(identity, child, id);
          if (current !== generation.current) next.close();
          else setSession(next);
        } else {
          const next = await listLessons(identity, child);
          if (current === generation.current) setRows(next);
        }
      } catch {
        if (current === generation.current) {
          setRows([]);
          setError(true);
        }
      } finally {
        if (current === generation.current) setBusy(false);
      }
    },
    [child, identity],
  );
  useEffect(() => {
    const invalidate = () => {
      generation.current += 1;
    };
    const stop = watchScannerIdentity(close);
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') close();
    });
    const queue = readingQueue({ ...identity, child });
    const unsubscribe = NetInfo.addEventListener((s) => {
      if (s.isConnected) void queue.flush().catch(() => {});
    });
    void refresh();
    return () => {
      invalidate();
      stop();
      sub.remove();
      unsubscribe();
    };
  }, [child, identity, close, refresh]);
  const leave = useCallback(() => {
    setSession(undefined);
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(leave, Math.max(0, Date.parse(session.grant.expires_at) - Date.now()));
    return () => {
      clearTimeout(timer);
      session.close();
    };
  }, [session, leave]);
  return (
    <Modal visible onRequestClose={session ? leave : close}>
      {session?.grant.state === 'lesson' ? (
        <LearningActivity
          key={session.grant.sessionId}
          lesson={session.grant}
          identity={identity}
          childName={name}
          close={leave}
        />
      ) : (
        <SafeAreaView style={styles.screen}>
          <View style={[styles.stack, { flex: 1 }]}>
            <View style={styles.row}>
              <Text style={styles.tiny}>NEXMAXX</Text>
              <Button label="Close" onPress={close} />
            </View>
            <Text style={styles.title}>E-Content</Text>
            <Text style={styles.note}>Learning with {name}</Text>
            {busy ? (
              <ActivityIndicator />
            ) : error ? (
              <>
                <Text style={styles.note}>Check your connection and your school access.</Text>
                <Button label="Try again" onPress={() => void refresh()} color={accents.ink} />
              </>
            ) : !rows.length ? (
              <Text style={styles.note}>No activities are available yet.</Text>
            ) : (
              <>
                <View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {[['', 'All subjects'], ...subjects].map(([code, label]) => (
                      <Button
                        key={code}
                        label={label}
                        onPress={() => setFilter(code)}
                        color={filter === code ? accents.ink : undefined}
                      />
                    ))}
                  </ScrollView>
                </View>
                <FlatList
                  key={filter}
                  data={visible}
                  contentContainerStyle={{ gap: 12, paddingBottom: 22 }}
                  keyExtractor={(r) => r.placement}
                  renderItem={({ item: r }) => (
                    <Pressable
                      key={r.placement}
                      accessibilityLabel={r.title}
                      style={styles.tile}
                      accessibilityRole="button"
                      onPress={() => void refresh(r.placement)}
                    >
                      <Text style={styles.tiny}>
                        {r.subjectLabel} ·{' '}
                        {r.page
                          ? 'PAGE ' + r.page
                          : r.slot
                            ? 'QR ' + String(r.slot).padStart(3, '0')
                            : r.chapter}{' '}
                        · {r.done} / {r.total} {r.done === r.total ? ' ✓' : ''}
                      </Text>
                      <Text style={styles.label}>{r.title}</Text>
                    </Pressable>
                  )}
                />
              </>
            )}
          </View>
        </SafeAreaView>
      )}
    </Modal>
  );
}
