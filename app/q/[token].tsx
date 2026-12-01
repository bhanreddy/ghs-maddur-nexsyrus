import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../src/hooks/useAuth';
import { useTheme } from '../../src/hooks/useTheme';
import LMSVideoModal from '../../src/components/lms/LMSVideoModal';
import { resolveMedia, refreshMedia, setPendingMedia, enqueueMediaEvent, flushMediaEvents } from '../../src/features/media/client';
import { tokenSchema, mediaError, type MediaPlaybackDescriptor, type MediaEvent } from '../../src/features/media/contracts';
import { recoveryDelay } from '../../src/features/media/playerState';
export default function MediaLearning() {
    const { token, scanContext } = useLocalSearchParams<{
        token: string;
        scanContext?: string;
    }>(), { user, loading } = useAuth(), { theme, isDark } = useTheme(), router = useRouter(), [descriptor, setDescriptor] = useState<MediaPlaybackDescriptor | null>(null), [message, setMessage] = useState('Validating learning code…'), [error, setError] = useState(false), [retry, setRetry] = useState(0), lastFlush = useRef(0), last = useRef({ position: 0, watched: 0 }), session = useRef<MediaPlaybackDescriptor | null>(null);
    session.current = descriptor;
    const account = user?.userId || '';
    useEffect(() => {
        let cancelled = false;
        if (loading)
            return;
        if (!tokenSchema.safeParse(token).success) {
            setMessage(mediaError('INVALID_QR'));
            setError(true);
            return;
        }
        if (!user) {
            void setPendingMedia(token).then(() => { if (!cancelled)
                router.replace('/login'); });
            return;
        }
        setError(false);
        setMessage('Opening lesson…');
        setDescriptor(null);
        NetInfo.fetch().then(n => { if (!n.isConnected)
            throw Error('offline'); return resolveMedia(token, scanContext === 'camera' ? 'camera' : 'deep-link'); }).then(d => { if (!cancelled) {
            last.current = { position: d.progress.positionSeconds, watched: d.progress.watchedSeconds };
            setDescriptor(d);
            void enqueueMediaEvent(account, d, 'media_opened', last.current.position, last.current.watched).then(() => flushMediaEvents(account));
        } }).catch(e => { if (!cancelled) {
            setMessage(e.message === 'offline' ? "You're offline. Connect to continue this video." : mediaError(e.code));
            setError(true);
        } });
        return () => { cancelled = true; };
    }, [token, user?.userId, loading, retry]);
    const telemetry = useCallback((event: MediaEvent, position: number, watched: number) => { const d = session.current; if (!d || !account)
        return; last.current = { position, watched }; if (event === 'progress' && Date.now() - lastFlush.current < 15000)
        return; lastFlush.current = Date.now(); void enqueueMediaEvent(account, d, event, position, watched).then(() => flushMediaEvents(account)).catch(() => { }); }, [account]);
    const refresh = useCallback(async (forceAuthorization=true) => { const d = session.current; if (!d)
        return; const next = await refreshMedia(d.sessionId); setDescriptor(previous=>!forceAuthorization&&previous?.sessionId===next.sessionId&&previous.playbackAuthorization.url&&Date.parse(previous.playbackAuthorization.expiresAt||'')>Date.now()+90000?{...next,playbackAuthorization:previous.playbackAuthorization}:next); }, []);
    useEffect(() => { if (!descriptor)
        return; let cancelled = false, timer: ReturnType<typeof setTimeout>; let attempt = 0; const renew = async () => { try {
        const d = session.current;
        if (!d || cancelled)
            return;
        await refresh(false);
        if (!cancelled)
            timer = setTimeout(renew, 60000);
    }
    catch (e) {
        if (cancelled)
            return;
        if (['RESOURCE_REPLACED', 'RESOURCE_REVOKED', 'RESOURCE_UNAVAILABLE', 'NO_ACCESS', 'SESSION_EXPIRED', 'SESSION_NOT_FOUND', 'AUTH_REQUIRED'].includes((e as {
            code?: string;
        }).code || '')) {
            setDescriptor(null);
            setMessage(mediaError((e as {
                code?: string;
            }).code));
            setError(true);
            return;
        }
        setMessage('Connection interrupted. Reconnecting…');
        timer = setTimeout(renew, recoveryDelay(attempt++));
    } }; timer = setTimeout(renew, descriptor.playbackAuthorization.expiresAt ? Math.min(60000, Math.max(1000, Date.parse(descriptor.playbackAuthorization.expiresAt) - Date.now() - 60000)) : 60000); return () => { cancelled = true; clearTimeout(timer); }; }, [descriptor?.sessionId, descriptor?.playbackAuthorization.expiresAt, refresh]);
    useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active')
        telemetry('playback_paused', last.current.position, last.current.watched);
    else
        void flushMediaEvents(account); }); const unsub = NetInfo.addEventListener(state => { if (state.isConnected)
        void flushMediaEvents(account); }); return () => { sub.remove(); unsub(); }; }, [account, telemetry]);
    const material = useMemo(() => descriptor ? { id: `media:${account}:${descriptor.sourceVersionId}`, title: descriptor.title, course_title: descriptor.metadata.curriculum?.[0] ? `${descriptor.metadata.curriculum[0].subject} · ${descriptor.metadata.curriculum[0].chapter}` : 'NEX MAXX Media', teacher_name: 'From your NEX MAXX Book', content_url: descriptor.playbackMode === 'youtube' ? `https://www.youtube.com/watch?v=${descriptor.playbackAuthorization.videoId}` : '', playback: descriptor } : null, [descriptor, account]);
    const close = () => { telemetry('playback_paused', last.current.position, last.current.watched); setDescriptor(null); router.replace('/Screen/lms'); };
    return <View style={{ flex: 1, padding: 24, justifyContent: 'center', backgroundColor: theme.colors.background }}>{!descriptor && <><Text style={{ fontSize: 24, fontWeight: '700', color: theme.colors.textPrimary, marginBottom: 16 }}>NEX MAXX Media</Text><Text accessibilityLiveRegion="polite" style={{ color: theme.colors.textSecondary, lineHeight: 24 }}>{message}</Text>{!error ? <ActivityIndicator style={{ margin: 24 }} color={theme.colors.primary}/> : <Pressable accessibilityRole="button" onPress={() => setRetry(retry + 1)} style={{ padding: 16, minHeight: 48 }}><Text style={{ color: theme.colors.primary }}>Retry</Text></Pressable>}<Pressable accessibilityRole="button" onPress={() => router.back()} style={{ padding: 16, minHeight: 48 }}><Text style={{ color: theme.colors.primary }}>Back</Text></Pressable></>}<LMSVideoModal visible={!!descriptor} material={material} theme={theme} isDark={isDark} onClose={close} onProgressUpdated={() => { }} onMediaEvent={telemetry} onRefreshAuthorization={refresh}/></View>;
}
