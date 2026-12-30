import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../src/hooks/useAuth';
import { useTheme } from '../../src/hooks/useTheme';
import LMSVideoModal from '../../src/components/lms/LMSVideoModal';
import {
  resolveMedia,
  refreshMedia,
  setPendingMedia,
  enqueueMediaEvent,
  flushMediaEvents,
} from '../../src/features/media/client';
import { tokenSchema, mediaError, type MediaEvent } from '../../src/features/media/contracts';
import { learnerScope, mediaVideo } from '../../src/features/media/lesson';
import { recoveryDelay } from '../../src/features/media/playerState';

export default function MediaLearning() {
  const { token, scanContext } = useLocalSearchParams<{ token: string; scanContext?: string }>();
  const { user, loading } = useAuth();
  const focused = useIsFocused();
  if (!tokenSchema.safeParse(token).success)
    return (
      <View style={{ padding: 24 }}>
        <Text>Open Scan in SchoolIMS and scan the page again.</Text>
      </View>
    );
  // A different scan or active learner always disposes the previous player and its event callbacks.
  return !focused || loading ? null : (
    <OpenPage key={token + ':' + learnerScope(user)} token={token} camera={scanContext === 'camera'} />
  );
}

type Selection = Awaited<ReturnType<typeof resolveMedia>>;
function OpenPage({ token, camera }: { token: string; camera: boolean }) {
  const { user } = useAuth(),
    { theme, isDark } = useTheme(),
    router = useRouter();
  const account = user?.userId || '';
  const contextId = user?.portalContexts?.activeContextId ?? null;
  const [selection, setSelection] = useState<Selection | null>(null);
  const [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  const descriptor = selection && 'sessionId' in selection ? selection : null;
  const lastFlush = useRef(0);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/Screen/lms'));
  useEffect(() => {
    let cancelled = false;
    async function open() {
      if (!tokenSchema.safeParse(token).success) {
        setError(mediaError('INVALID_QR'));
        return;
      }
      if (!account) {
        await setPendingMedia(token);
        if (!cancelled) router.replace('/login');
        return;
      }
      const network = await NetInfo.fetch();
      if (cancelled) return;
      if (network.isConnected === false) {
        setError("You're offline. Connect to continue this video.");
        return;
      }
      const d = await resolveMedia(token, camera ? 'camera' : 'deep-link');
      if (cancelled) return;
      lastFlush.current = Date.now();
      setSelection(d);
      if ('sessionId' in d)
        void enqueueMediaEvent(
          account,
          d,
          'media_opened',
          d.progress.positionSeconds,
          d.progress.watchedSeconds,
          contextId,
        )
          .then(() => flushMediaEvents(account))
          .catch(() => {});
    }
    void open().catch((e) => {
      if (cancelled) return;
      setError(mediaError(e.code));
    });
    return () => {
      cancelled = true;
    };
  }, [token, account, camera, retry, router, contextId]);

  const telemetry = useCallback(
    (event: MediaEvent, position: number, watched: number) => {
      if (!descriptor || !account) return;
      if (event === 'progress' && Date.now() - lastFlush.current < 15000) return;
      lastFlush.current = Date.now();
      void enqueueMediaEvent(account, descriptor, event, position, watched, contextId)
        .then(() => flushMediaEvents(account))
        .catch(() => {});
    },
    [descriptor, account, contextId],
  );

  const sessionId = descriptor?.sessionId;
  const refresh = useCallback(
    async (force = true) => {
      if (!sessionId) return;
      const next = await refreshMedia(sessionId);
      setSelection((old) => {
        if (
          !old ||
          !('sessionId' in old) ||
          old.sessionId !== next.sessionId ||
          old.sourceVersionId !== next.sourceVersionId
        )
          return old;
        const auth = old.playbackAuthorization;
        return !force && auth.url && Date.parse(auth.expiresAt || '') > Date.now() + 90000
          ? { ...next, playbackAuthorization: auth }
          : next;
      });
    },
    [sessionId],
  );
  const expires = descriptor?.playbackAuthorization.expiresAt;
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false,
      timer: ReturnType<typeof setTimeout>,
      attempt = 0;
    async function renew() {
      try {
        await refresh(false);
        attempt = 0;
        if (!cancelled) timer = setTimeout(renew, 60000);
      } catch (e) {
        if (cancelled) return;
        const { code, status } = e as { code?: string; status?: number };
        if (status && [401, 403, 404, 409, 410].includes(status)) {
          setSelection(null);
          setError(mediaError(code));
          return;
        }
        timer = setTimeout(renew, recoveryDelay(attempt++));
      }
    }
    timer = setTimeout(
      renew,
      expires ? Math.min(60000, Math.max(1000, Date.parse(expires) - Date.now() - 60000)) : 60000,
    );
    const flush = () => void flushMediaEvents(account).catch(() => {});
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') flush();
    });
    const unsub = NetInfo.addEventListener((n) => {
      if (n.isConnected) flush();
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      sub.remove();
      unsub();
    };
  }, [sessionId, expires, account, refresh]);

  if (selection) {
    const material = mediaVideo(selection, account);
    return (
      <LMSVideoModal
        key={sessionId || material?.id}
        visible
        material={material}
        theme={theme}
        isDark={isDark}
        onClose={close}
        onProgressUpdated={() => {}}
        onMediaEvent={telemetry}
        onRefreshAuthorization={refresh}
      />
    );
  }
  return (
    <View
      style={{ flex: 1, padding: 24, justifyContent: 'center', backgroundColor: theme.colors.background }}
    >
      <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.textPrimary, fontSize: 18 }}>
        {error || 'Opening lesson…'}
      </Text>
      {!error ? (
        <ActivityIndicator style={{ margin: 24 }} color={theme.colors.primary} />
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setError('');
            setRetry((n) => n + 1);
          }}
          style={{ padding: 16 }}
        >
          <Text style={{ color: theme.colors.primary }}>Retry</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" onPress={close} style={{ padding: 16 }}>
        <Text style={{ color: theme.colors.primary }}>Back</Text>
      </Pressable>
    </View>
  );
}
