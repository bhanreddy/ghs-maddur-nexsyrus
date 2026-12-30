import { LearningActivity } from '../../src/features/media/LearningActivity';
import { watchScannerIdentity } from '../../src/features/media/scannerLifecycle';
import NetInfo from '@react-native-community/netinfo';
import { randomUUID } from 'expo-crypto';
import { NexyReader } from '../../src/features/fluency/NexyReader';
import { createNarrator } from '../../src/features/fluency/platform/nexyNarrator';
import { readingQueue } from '../../src/features/fluency/application/readingQueue';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View, Text, Pressable, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useStudentQuery } from '../../src/hooks/useStudentQuery';
import { useTheme } from '../../src/hooks/useTheme';
import { useAuth } from '../../src/hooks/useAuth';
import { learnerScope } from '../../src/features/media/lesson';
import LMSVideoModal from '../../src/components/lms/LMSVideoModal';
import { protectedDriver, scannerPlayback } from '../../src/features/media/protectedAdapter';
import { prepareCamera, type CameraSession } from '../../src/features/media/scannerSession';
import { cameraPayload, extractMediaToken } from '../../src/features/media/contracts';

const pendingLesson = 'This lesson is being prepared. Scan this page again later.';

export default function LearningScanner() {
  const { user, loading, session, portalContexts } = useAuth();
  const contexts = portalContexts ?? user?.portalContexts;
  const activeChild = contexts?.activeContext?.student_id;
  const { data } = useStudentQuery<{ profile: { id: string } }>(
    '/student/dashboard',
    'dashboard',
    120000,
    user?.userId,
    {
      enabled: !!user && !contexts?.activeContext && user.role?.code === 'student',
      persist: true,
    },
  );
  const child =
    activeChild ?? (!contexts?.activeContext && user?.role?.code === 'student' ? data?.profile.id : null);
  if (loading) return null;
  if (!user?.userId) return <Text>Sign in to SchoolIMS before opening Scan.</Text>;
  return (
    <Scanner
      key={[learnerScope(user), child, contexts?.activeContextId].join(':')}
      account={session?.supabaseSession.user.id ?? user.userId}
      contextId={contexts?.activeContextId ?? null}
      schoolId={user.schoolId}
      child={child ?? null}
      childName={contexts?.activeContext?.display_name || user.displayName}
    />
  );
}
function Scanner({
  account,
  contextId,
  schoolId,
  child,
  childName,
}: {
  account: string;
  contextId: string | null;
  schoolId: number;
  child: string | null;
  childName: string;
}) {
  const { theme, isDark } = useTheme();
  const router = useRouter(),
    c = theme.colors;
  const [permission, request] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [session, setSession] = useState<CameraSession | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [offline, setOffline] = useState(false);
  const narrator = useMemo(
    () => (session?.grant.state === 'reading' ? createNarrator(session.grant) : null),
    [session],
  );
  const receipts = useMemo(
    () => (child ? readingQueue({ authUserId: account, schoolId, child, contextId }) : null),
    [account, schoolId, child, contextId],
  );
  useEffect(
    () =>
      NetInfo.addEventListener((status) => {
        const disconnected = status.isConnected === false || status.isInternetReachable === false;
        setOffline(disconnected);
        if (!disconnected && receipts)
          void receipts
            .flush()
            .then((state) => {
              if (state === 'denied') {
                setSession(null);
                setFault('Access changed. Check your account and scan again.');
              }
            })
            .catch(() => {});
      }),
    [receipts],
  );
  const [reviewed, setReviewed] = useState(false);
  const generation = useRef(0);
  const prepared = useRef<Promise<Awaited<ReturnType<typeof prepareCamera>> | null> | null>(null);
  const lastEvent = useRef(0);
  const [busy, setBusy] = useState(false);

  const [fault, setFault] = useState(''),
    [focused, setFocused] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const lock = useRef(false),
    returning = useRef(false);
  useEffect(
    () =>
      watchScannerIdentity(() => {
        generation.current += 1;
        lock.current = true;
        prepared.current = null;
        session?.close();
        setSession(null);
        setBusy(false);
        setFault('Your account changed. Scan again.');
      }),
    [session],
  );
  useFocusEffect(
    useCallback(() => {
      // Give the reader time to move the page away when returning from the player.
      const resume = () => {
        lock.current = false;
        setFocused(true);
      };
      const timer = returning.current ? setTimeout(resume, 1200) : undefined;
      if (!returning.current) resume();
      return () => {
        clearTimeout(timer);
        lock.current = true;
        setFocused(false);
        setTorch(false);
      };
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && session?.grant.state === 'reading') {
        setFault('Reading paused when you left SchoolIMS. Scan again to start.');
        setSession(null);
      }
      setActive(s === 'active');
    });
    return () => sub.remove();
  }, [session]);
  useEffect(() => {
    if (!focused || !active || !permission?.granted) return;
    const current = ++generation.current;
    const refresh = () => {
      lock.current = false;
      prepared.current = prepareCamera({ authUserId: account, contextId }, child).catch(() => null);
    };
    refresh();
    const timer = setInterval(() => {
      if (!lock.current) refresh();
    }, 75000);
    return () => {
      generation.current = current + 1;
      lock.current = true;
      prepared.current = null;
      clearInterval(timer);
      setBusy(false);
      setSession(null);
      setTorch(false);
    };
  }, [focused, active, permission?.granted, account, contextId, child]);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(
      () => {
        setSession(null);
        setFault('Session expired. Scan again.');
      },
      Math.max(0, Date.parse(session.grant.expires_at) - Date.now()),
    );
    return () => {
      clearTimeout(timer);
      session.close();
    };
  }, [session]);
  async function open(raw: string) {
    if (lock.current || !focused || !active) return;
    const current = generation.current;
    lock.current = true;
    setTorch(false);
    setBusy(true);
    try {
      const payload = cameraPayload(raw);
      if (payload) {
        const scan = await prepared.current;
        if (current !== generation.current) return;
        if (!scan) throw Error('unsupported');
        const result = await scan(payload);
        if (current !== generation.current) {
          result?.close();
          return;
        }
        if (!result) {
          setFault(pendingLesson);
          return;
        }
        if (result.grant.state === 'lesson') {
          setSession(result);
          return;
        }
        if (result.grant.state === 'reading') {
          if (!child || result.grant.child !== child) {
            result.close();
            throw Error('Child changed');
          }
          setConfirmed(false);
          setSession(result);
          return;
        }
        if (!('link' in result.grant) && !protectedDriver()) {
          result.close();
          throw Error('unsupported');
        }
        setReviewed(false);
        lastEvent.current = 0;
        setSession(result);
        return;
      }
      const token = extractMediaToken(raw);
      returning.current = true;
      setFocused(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.push({ pathname: '/q/[token]', params: { token, scanContext: 'camera' } } as never);
    } catch (e) {
      if (current === generation.current)
        setFault(
          offline
            ? 'Connect to the internet to start a new scan.'
            : (e as { statusCode?: number })?.statusCode === 426
              ? 'Update SchoolIMS to open Read with Nexy.'
              : e instanceof Error && e.message === 'unsupported'
                ? 'Book scans require a supported, online SchoolIMS app. Retry or contact your school.'
                : 'Could not verify this scan. Check your account and connection, then scan again.',
        );
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }
  function reset() {
    prepared.current = prepareCamera({ authUserId: account, contextId }, child).catch(() => null);
    lock.current = false;
    setFault('');
    setReviewed(false);
  }
  const button = (title: string, action: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={action}
      style={{ minHeight: 48, padding: 12, justifyContent: 'center' }}
    >
      <Text style={{ color: c.primary, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  );
  if (fault === pendingLesson && focused && active) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, justifyContent: 'center', padding: 22 }}>
        <View
          style={{ backgroundColor: c.card, borderRadius: 26, padding: 25, gap: 16, alignItems: 'center' }}
        >
          <View
            accessible={false}
            style={{
              width: 82,
              height: 82,
              borderRadius: 41,
              backgroundColor: '#DEF4EB',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#115A50', fontSize: 21, fontWeight: '800' }}>Nexy</Text>
          </View>
          <Text
            accessibilityRole="header"
            style={{ color: c.textPrimary, fontWeight: '800', fontSize: 28, textAlign: 'center' }}
          >
            Coming soon
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: c.textSecondary, fontSize: 18, lineHeight: 27, textAlign: 'center' }}
          >
            {pendingLesson}
          </Text>
          {button('Scan another page', reset)}
          {button('Close', () => (router.canGoBack() ? router.back() : router.replace('/Screen/lms')))}
        </View>
      </View>
    );
  }
  if (session && active && focused) {
    const g = session.grant;
    const close = () => {
      setSession(null);
      setFault('Session closed. Scan again to continue.');
    };
    if (g.state === 'lesson')
      return (
        <LearningActivity
          key={g.sessionId}
          lesson={g}
          identity={{ authUserId: account, contextId, schoolId }}
          childName={childName}
          close={close}
        />
      );
    if (g.state === 'reading') {
      if (!narrator || !receipts) return null;
      if (!confirmed)
        return (
          <View
            style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 18, backgroundColor: c.background }}
          >
            <Text
              accessibilityRole="header"
              style={{ fontSize: 24, color: c.textPrimary, fontWeight: '700' }}
            >
              Read with Nexy
            </Text>
            <Text style={{ fontSize: 18, color: c.textPrimary }}>
              Reading with {childName}? To change children, close Scan and switch profiles.
            </Text>
            {button('Continue with ' + childName, () => setConfirmed(true))}
            {button('Close', close)}
          </View>
        );
      return (
        <NexyReader
          key={g.sessionId}
          grant={g}
          narrator={narrator}
          close={close}
          newId={randomUUID}
          save={async (summaries) => {
            await receipts.enqueue(g.sessionId, summaries);
            return offline ? 'pending' : receipts.flush();
          }}
        />
      );
    }
    return (
      <LMSVideoModal
        key={g.sessionId}
        visible
        theme={theme}
        isDark={isDark}
        onClose={close}
        onProgressUpdated={() => {}}
        material={{
          id: g.sessionId,
          content_url: '',
          title: g.title,
          course_title: 'SchoolIMS',
          teacher_name: g.review ? 'Reviewer' : 'NexMaxx',
          playback: scannerPlayback(session),
        }}
        onMediaEvent={(event, position, watched, duration) => {
          if (event === 'progress' && Date.now() - lastEvent.current < 15000) return;
          lastEvent.current = Date.now();
          void session
            .progress(event, position, watched, duration)
            .then(() => {
              if (g.review && event === 'playback_completed') setReviewed(true);
            })
            .catch(close);
        }}
        reviewAction={reviewed ? () => void session.approveReview().then(close).catch(close) : undefined}
      />
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background, padding: 20, gap: 14 }}>
      <Text style={{ fontSize: 24, fontWeight: '700', color: c.textPrimary }}>NexMaxx · Scan to learn</Text>
      <Text accessibilityLiveRegion="polite" style={{ color: c.textSecondary }}>
        {fault ||
          (offline
            ? 'Connect to the internet to start a new scan.'
            : busy
              ? 'Verifying scan…'
              : 'Fit the learning code inside the frame.')}
      </Text>
      <View
        style={{
          flex: 1,
          backgroundColor: c.card,
          borderRadius: 24,
          overflow: 'hidden',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        {fault
          ? button('Retry scan', reset)
          : permission?.granted
            ? focused &&
              active &&
              !busy &&
              !session && (
                <>
                  <CameraView
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    enableTorch={torch}
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onMountError={() => setFault('Camera unavailable. Allow camera access and retry.')}
                    onBarcodeScanned={({ data }) => open(data)}
                  />
                  <View
                    pointerEvents="none"
                    style={{
                      width: '75%',
                      maxHeight: '90%',
                      aspectRatio: 1,
                      borderWidth: 2,
                      borderColor: c.primary,
                      borderRadius: 24,
                    }}
                  />
                </>
              )
            : button(
                'Allow camera access',
                () =>
                  void request()
                    .then((p) => {
                      if (!p.granted) setFault('Camera access denied.');
                    })
                    .catch(() => setFault('Camera unavailable.')),
              )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {button('Close', () => (router.canGoBack() ? router.back() : router.replace('/Screen/lms')))}
        {permission?.granted && !fault && button(torch ? 'Torch off' : 'Torch', () => setTorch(!torch))}
      </View>
    </View>
  );
}
