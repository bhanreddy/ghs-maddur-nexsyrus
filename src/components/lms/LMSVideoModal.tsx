import { localEnglishName } from '../../config/language';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  useWindowDimensions,
  Platform,
  ActivityIndicator,
  ScrollView,
  AppState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {protectedDriver,type ProtectedPlayback,type LinkedPlayback} from '@/src/features/media/protectedAdapter';
import {NativeMediaAdapter} from '@/src/features/media/NativeMediaAdapter';
import type {MediaPlaybackDescriptor,MediaEvent} from '@/src/features/media/contracts';
import {recoveryDelay,playerTransition,type PlayerState} from '@/src/features/media/playerState';
import YoutubePlayer, { PLAYER_STATES, type YoutubeIframeRef } from 'react-native-youtube-iframe';
import Toast from 'react-native-toast-message';
import LMSWebYoutubePlayer from '@/src/components/lms/LMSWebYoutubePlayer';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '@/src/services/apiClient';
import { Theme } from '@/src/theme/themes';
import * as Application from 'expo-application';
import { extractYoutubeVideoId, youtubeError } from '@/src/utils/youtube';
import {
  getVideoProgress,
  upsertVideoProgress,
  type VideoProgress,
} from '@/src/utils/lmsVideoProgress';

const SKIP_BUFFER_SEC = 3;
const COMPLETE_RATIO = 0.95;
const TOAST_THROTTLE_MS = 2200;

export type LMSVideoMaterial = {
  id: string;
  title: string;
  course_title: string;
  teacher_name: string;
  content_url: string;
  playback?: MediaPlaybackDescriptor | ProtectedPlayback | LinkedPlayback;
  progressKey?: string;
  transportIdentity?: {authUserId:string;contextId:string|null};
};

type Props = {
  visible: boolean;
  material: LMSVideoMaterial | null;
  theme: Theme;
  isDark: boolean;
  onClose: () => void;
  onProgressUpdated: () => void;
  onMediaEvent?: (event:MediaEvent,position:number,watched:number,duration?:number)=>void;
  reviewAction?:()=>void;
  onReport?: ()=>Promise<unknown>;
  onRefreshAuthorization?: ()=>Promise<void>;
};

function subjectAccent(courseTitle: string, isDark: boolean): { bg: string; text: string } {
  const t = courseTitle.toLowerCase();
  if (t.includes('math')) return { bg: isDark ? 'rgba(37,99,235,0.25)' : '#DBEAFE', text: '#2563EB' };
  if (t.includes('science') || t.includes('physics') || t.includes('biology'))
    return { bg: isDark ? 'rgba(16,185,129,0.25)' : '#D1FAE5', text: '#059669' };
  if (t.includes('english')) return { bg: isDark ? 'rgba(245,158,11,0.25)' : '#FEF3C7', text: '#D97706' };
  if (t.includes('social')) return { bg: isDark ? 'rgba(139,92,246,0.25)' : '#EDE9FE', text: '#7C3AED' };
  if (t.includes('hindi')) return { bg: isDark ? 'rgba(236,72,153,0.25)' : '#FCE7F3', text: '#DB2777' };
  if (t.includes(localEnglishName.toLowerCase())) return { bg: isDark ? 'rgba(20,184,166,0.25)' : '#CCFBF1', text: '#0D9488' };
  return { bg: isDark ? 'rgba(79,70,229,0.25)' : '#EEF2FF', text: '#4F46E5' };
}

export default function LMSVideoModal({
  reviewAction,
  visible,
  material,
  theme,
  isDark,
  onClose,
  onProgressUpdated,
  onMediaEvent,
  onRefreshAuthorization,
  onReport,
}: Props) {
  const [reload,setReload]=useState(0);
  const [reportMessage,setReportMessage]=useState('');
  const playing=useRef(false);
  const progressKey=material?.progressKey || material?.id;
  const currentMaterial=useRef(material);
  currentMaterial.current=material;
  const ProtectedDriver=protectedDriver();
  const scannerOnly=material?.playback?.smart===true;
  const linked=material?.playback?.smart && material.playback.playbackMode!=='drm' ? material.playback : null;
  const offset=linked?.start ?? 0;
  const isSession=!!material?.playback;
  const appOrigin='https://'+Application.applicationId;
  const [youtubePlaying,setYoutubePlaying]=useState(false);
  const [foreground,setForeground]=useState(AppState.currentState==='active');
  const [mediaState,setMediaState]=useState<PlayerState>('IDLE');
  const [recoveryMessage,setRecoveryMessage]=useState('');
  const retryTimer=useRef<ReturnType<typeof setTimeout>|null>(null),attempt=useRef(0),lastPersist=useRef(0),watched=useRef(0),sample=useRef({time:0,at:0}),started=useRef(false);
  const privateMedia=!!material?.playback&&material.playback.playbackMode!=='youtube';
  const telemetry=useRef(onMediaEvent);telemetry.current=onMediaEvent;
  const refreshCallback=useRef(onRefreshAuthorization);refreshCallback.current=onRefreshAuthorization;
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const isDesktopWeb = Platform.OS === 'web' && winW >= 768;
  const playerRef = useRef<YoutubeIframeRef | null>(null);
  const [playerReady, setPlayerReady] = useState(false);
  const [loadedMaterialId,setLoadedMaterialId]=useState<string|null>(null);
  const [duration, setDuration] = useState(0);
  const [maxWatchedTime, setMaxWatchedTime] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [viewCounted, setViewCounted] = useState(false);
  const [showCompletionOverlay, setShowCompletionOverlay] = useState(false);
  const lastSkipToastAt = useRef(0);
  const maxRef = useRef(0);
  const durationRef = useRef(0);
  const completedRef = useRef(false);
  const viewCountedRef = useRef(false);
  const materialIdRef = useRef<string | null>(null);
  const progressAnim = useSharedValue(0);

  const videoId = linked ? linked.playbackAuthorization.videoId : material && !scannerOnly ? extractYoutubeVideoId(material.content_url) : null;
  const sheetHPad = isDesktopWeb ? 28 : 16;
  const playerW = Math.min(
    winW - sheetHPad * 2,
    isDesktopWeb ? Math.min(880, winW - 64) : 960
  );
  const playerH = Math.max(200, Math.round((playerW * 9) / 16));

  const syncProgressToStorage = useCallback(
    async (patch: Partial<VideoProgress> & { materialId: string }) => {
      const base: VideoProgress = {
        materialId: progressKey || patch.materialId,
        maxWatchedTime: patch.maxWatchedTime ?? maxRef.current,
        duration: patch.duration ?? durationRef.current,
        completed: patch.completed ?? completedRef.current,
        viewCounted: patch.viewCounted ?? viewCountedRef.current,
        ...(material?.playback?{lastPositionSeconds:sample.current.time,watchedSeconds:watched.current}:{})
      };
      if (material?.playback?.smart) return;
      if (material?.playback && !started.current) return;
      if(material?.playback&&Date.now()-lastPersist.current<3000&&!base.completed)return;
      lastPersist.current=Date.now();
      await upsertVideoProgress(base);
      onProgressUpdated();
    },
    [onProgressUpdated,progressKey,material?.playback]
  );

  useEffect(() => {
    maxRef.current = maxWatchedTime;
  }, [maxWatchedTime]);
  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);
  useEffect(() => {
    completedRef.current = completed;
  }, [completed]);
  useEffect(() => {
    viewCountedRef.current = viewCounted;
  }, [viewCounted]);

  useEffect(() => {
    // Refreshing a signed URL must not reload the initial seek point.
    const material=currentMaterial.current;
    if (!visible || !material) return;
    materialIdRef.current = material.id;
    let cancelled = false;
    (async () => {
      const saved = scannerOnly ? null : await getVideoProgress(progressKey || material.id);
      if (cancelled || materialIdRef.current !== material.id) return;
      const d0 = saved?.duration || material.playback?.duration || 0;
      const m0 = Math.max(saved?.maxWatchedTime ?? 0,material.playback?.progress.positionSeconds??0);
      watched.current=Math.max(material.playback?.progress.watchedSeconds??0,saved?.watchedSeconds??0);
      started.current=false;attempt.current=0;sample.current={time:saved?.lastPositionSeconds??material.playback?.progress.positionSeconds??m0,at:Date.now()};
      setMediaState('LOADING');setRecoveryMessage('');setLoadedMaterialId(material.id);
      setDuration(d0);
      setMaxWatchedTime(m0);
      maxRef.current = m0;
      setCompleted(!!saved?.completed);
      completedRef.current = !!saved?.completed;
      setViewCounted(!!saved?.viewCounted);
      viewCountedRef.current = !!saved?.viewCounted;
      setCurrentTime(0);
      setPlayerReady(false);
      setShowCompletionOverlay(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, progressKey, scannerOnly]);

  // The page offset unlocks a starting position. It earns no watch time.
  const displayedWatchTime=material?.playback?.smart ? watched.current : maxWatchedTime;
  useEffect(() => {
    const d = durationRef.current;
    const pct = d > offset ? Math.min(1, displayedWatchTime / (d-offset)) : 0;
    progressAnim.value = withTiming(pct, { duration: 280 });
  }, [displayedWatchTime, duration, progressAnim, offset]);

  const barFillStyle = useAnimatedStyle(() => ({
    width: `${progressAnim.value * 100}%`,
  }));

  const onReady = useCallback(async () => {
    setPlayerReady(true);setMediaState(state=>playerTransition(state,'ready'));setRecoveryMessage('');attempt.current=0;
    try {
      const player=playerRef.current;
      const d = await player?.getDuration?.();
      if (!player || playerRef.current!==player) return;
      if (typeof d === 'number' && d > 0 && !Number.isNaN(d)) {
        setDuration(d);
        durationRef.current = d;
        if (material?.id) {
          await syncProgressToStorage({
            materialId: material.id,
            duration: d,
            maxWatchedTime: maxRef.current,
            completed: completedRef.current,
            viewCounted: viewCountedRef.current,
          });
        }
      }
      if (playerRef.current!==player) return;
      const start = material?.playback?sample.current.time:maxRef.current;
      if ((start > 1 || (material?.playback?.smart && start===1)) && !completedRef.current && material?.id) {
        playerRef.current?.seekTo(start, true);
      }
    } catch {
      /* ignore */
    }
  }, [material, syncProgressToStorage]);

  const handleWebPlayerError = useCallback((msg: string) => {
    setPlayerReady(true);
    playing.current=false;
    setYoutubePlaying(false);
    setMediaState('ERROR');
    setRecoveryMessage(youtubeError(msg));
    telemetry.current?.('playback_failed',sample.current.time,watched.current);
  }, []);

  useEffect(()=>{
    if (!visible || !videoId || playerReady) return;
    const timer=setTimeout(()=>handleWebPlayerError('network'),20000);
    return ()=>clearTimeout(timer);
  },[visible,videoId,playerReady,reload,handleWebPlayerError]);

  const handleLinkError=useCallback(()=>{
    playing.current=false;
    setMediaState('ERROR');
    setRecoveryMessage('This video could not play. Retry or ask your school to check the link, expiry and format.');
    telemetry.current?.('playback_failed',sample.current.time,watched.current);
  },[]);
  const handlePrivateError=useCallback(()=>{
    setMediaState(state=>playerTransition(state,'fail'));setRecoveryMessage('Connection interrupted. Reconnecting…');
    if(retryTimer.current)clearTimeout(retryTimer.current);
    if(attempt.current>=5){setRecoveryMessage('Connection interrupted. Close and reopen this learning code to retry.');telemetry.current?.('playback_failed',sample.current.time,watched.current);return;}
    retryTimer.current=setTimeout(()=>{setMediaState('LOADING');void refreshCallback.current?.().catch(handlePrivateError);},recoveryDelay(attempt.current++));
  },[]);
  const pause = useCallback(()=>{
    if (!playing.current) return;
    playing.current=false;
    telemetry.current?.('playback_paused',sample.current.time,watched.current);
  },[]);
  useEffect(()=>{
    const id=material?.id;
    function flush() {
      if (!isSession || !id || !started.current) return;
      pause();
      if(scannerOnly)return;
      void upsertVideoProgress({materialId:id,maxWatchedTime:maxRef.current,duration:durationRef.current,
        completed:completedRef.current,viewCounted:viewCountedRef.current,lastPositionSeconds:sample.current.time,
        watchedSeconds:watched.current}).catch(()=>{});
    }
    const sub=AppState.addEventListener('change',state=>{
      setForeground(state==='active');
      if (state!=='active') {setYoutubePlaying(false);flush();}
    });
    return ()=>{sub.remove();if(retryTimer.current) clearTimeout(retryTimer.current);flush();};
  },[material?.id,pause,isSession,scannerOnly]);
  const showSkipToast = useCallback(() => {
    const now = Date.now();
    if (now - lastSkipToastAt.current < TOAST_THROTTLE_MS) return;
    lastSkipToastAt.current = now;
    Toast.show({
      type: 'info',
      text1: 'Please watch the full video to mark it complete',
      position: 'bottom',
      visibilityTime: 2500,
    });
  }, []);

  const enforceWatchProgress = useCallback(async () => {
    if (!playerRef.current || !material?.id || completedRef.current) return;
    try {
      const player=playerRef.current;
      const t = await player.getCurrentTime();
      if (playerRef.current!==player || !Number.isFinite(t)) return;
      if (!durationRef.current && t>0) {
        const seconds=await player.getDuration();
        if (playerRef.current!==player) return;
        if (seconds>0) {durationRef.current=seconds;setDuration(seconds);}
      }
      setCurrentTime(t);
      const max = maxRef.current;
      const lim = max + SKIP_BUFFER_SEC;
      if (t > lim) {
        playerRef.current.seekTo(max, true);
        showSkipToast();
        return;
      }
      if (material.playback && playing.current) {
        const elapsed=(Date.now()-sample.current.at)/1000,delta=t-sample.current.time;
        if (delta>0 && delta<Math.max(2,elapsed*2+1)) watched.current+=Math.min(delta,elapsed*2);
        // YouTube and some CDNs repeat the same position over several polls.
        // Measure the interval between actual position changes.
        if (delta !== 0) sample.current={time:t,at:Date.now()};
        if (material.playback.smart && material.playback.playbackMode!=='drm') telemetry.current?.('progress',t,watched.current,durationRef.current);
        else telemetry.current?.('progress',t,watched.current);
      }
      if (t > max) {
        setMaxWatchedTime(t);
        maxRef.current = t;
        await syncProgressToStorage({
          materialId: material.id,
          maxWatchedTime: t,
          duration: durationRef.current,
          completed: false,
          viewCounted: viewCountedRef.current,
        });
      }
    } catch {
      /* ignore */
    }
  }, [material, showSkipToast, syncProgressToStorage]);

  useEffect(() => {
    if (!visible || !playerReady || (!videoId&&!privateMedia)) return;
    const id = setInterval(() => {
      if (completedRef.current) return;
      enforceWatchProgress();
    }, 320);
    return () => clearInterval(id);
  }, [visible, playerReady, videoId, privateMedia, enforceWatchProgress]);

  const postViewIfNeeded = useCallback(async () => {
    if (viewCountedRef.current || !material?.id) return;
    if(material.playback){
      viewCountedRef.current=true;setViewCounted(true);
      if(material.playback.smart && material.playback.playbackMode!=='drm') telemetry.current?.('playback_completed',sample.current.time,watched.current,durationRef.current);
      else telemetry.current?.('playback_completed',sample.current.time,watched.current);
      return;
    }
    try {
      await api.post(`/lms/material/${material.id}/view`, {videoId}, { silent: true,transportIdentity:material.transportIdentity });
      viewCountedRef.current = true;
      setViewCounted(true);
      await syncProgressToStorage({
        materialId: material.id,
        maxWatchedTime: maxRef.current,
        duration: durationRef.current,
        completed: true,
        viewCounted: true,
      });
    } catch {
      await syncProgressToStorage({
        materialId: material.id,
        maxWatchedTime: maxRef.current,
        duration: durationRef.current,
        completed: true,
        viewCounted: false,
      });
    }
  }, [material, syncProgressToStorage,videoId]);

  const handleStateChange = useCallback(
    async (state: PLAYER_STATES) => {
      if (state===PLAYER_STATES.PLAYING) setYoutubePlaying(true);
      if (state===PLAYER_STATES.PAUSED || state===PLAYER_STATES.ENDED) setYoutubePlaying(false);
      if (material?.playback) {
        const event=state===PLAYER_STATES.PLAYING?'play':state===PLAYER_STATES.PAUSED?'pause':
          state===PLAYER_STATES.BUFFERING?'buffer':state===PLAYER_STATES.ENDED?'end':null;
        if (event) setMediaState(previous=>playerTransition(previous,event));
        if (state===PLAYER_STATES.PLAYING && !playing.current) {
          playing.current=true;
          sample.current.at=Date.now();
          const event=started.current?'playback_resumed':'playback_started';
          if(material.playback.smart && material.playback.playbackMode!=='drm') telemetry.current?.(event,sample.current.time,watched.current,durationRef.current);
          else telemetry.current?.(event,sample.current.time,watched.current);
          started.current=true;
        }
        if (state===PLAYER_STATES.PAUSED) pause();
        if (state===PLAYER_STATES.ENDED) {
          // The last native tick can precede ENDED by up to one player update.
          const remaining=durationRef.current-sample.current.time;
          const elapsed=(Date.now()-sample.current.at)/1000;
          if (linked && playing.current && remaining>0 && remaining<=1 && remaining<=elapsed*2+0.05) {
            watched.current+=Math.min(remaining,elapsed*2);
            sample.current={time:durationRef.current,at:Date.now()};
            maxRef.current=durationRef.current;
            setMaxWatchedTime(durationRef.current);
          }
          playing.current=false;
        }
      }

      if (state === PLAYER_STATES.ENDED && material?.id) {
        const d = durationRef.current;
        const max = maxRef.current;
        if (d > offset && max / d >= COMPLETE_RATIO && !completedRef.current && (!material.playback?.smart || watched.current/(d-offset) >= COMPLETE_RATIO)) {
          completedRef.current = true;
          setCompleted(true);
          setShowCompletionOverlay(true);
          await postViewIfNeeded();
        }
      }
    },
    [material, postViewIfNeeded,pause,offset,linked]
  );

  const accent = material ? subjectAccent(material.course_title, isDark) : subjectAccent('', isDark);
  const styles = React.useMemo(
    () => buildStyles(theme, isDark, isDesktopWeb, insets.bottom),
    [theme, isDark, isDesktopWeb, insets.bottom]
  );

  const headPositionPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  if (!material || (scannerOnly && Platform.OS==='web') || (material.playback?.playbackMode==='drm' && !ProtectedDriver) || (!videoId&&!privateMedia)) {
    return (
      <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
        <View style={[styles.backdrop, isDesktopWeb && styles.backdropDesktop]}>
          <View
            style={[
              styles.sheet,
              styles.sheetError,
              isDesktopWeb && styles.sheetDesktop,
              { paddingBottom: 16 + insets.bottom },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={styles.headerTitle}>{material?.playback?'NEX MAXX Media':'Video'}</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeBtnInner} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.errorText}>This video link is not supported.</Text>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
      presentationStyle={Platform.OS === 'ios' ? 'overFullScreen' : undefined}
    >
      <View style={[styles.backdrop, isDesktopWeb && styles.backdropDesktop]}>
        <View
          style={[
            styles.sheet,
            isDesktopWeb && styles.sheetDesktop,
            {
              paddingBottom: Math.max(insets.bottom, 12),
              maxHeight: isDesktopWeb ? Math.min(winH * 0.9, 920) : '92%',
            },
          ]}
        >
          <LinearGradient
            colors={[accent.text + (isDark ? '55' : '35'), accent.text + '00']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.sheetAccentBar}
          />

          <View style={[styles.sheetHeader, { paddingTop: isDesktopWeb ? 14 : 10 + Math.min(insets.top, 28) }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.headerIconWrap, { backgroundColor: accent.bg }]}>
                <Ionicons name="play-circle" size={22} color={accent.text} />
              </View>
              <View>
                <Text style={styles.headerKicker}>Now watching</Text>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {material.title}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              accessibilityLabel="Close video"
              onPress={onClose}
              style={styles.closeBtnInner}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <View style={styles.closeBtnCircle}>
                <Ionicons name="close" size={22} color={theme.colors.textSecondary} />
              </View>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={[
              styles.scroll,
              {
                maxHeight: isDesktopWeb
                  ? Math.min(680, winH * 0.78)
                  : Math.min(Math.round(winH * 0.5), 420),
              },
            ]}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
            keyboardShouldPersistTaps="handled"
          >
            {reviewAction && <TouchableOpacity accessibilityRole="button" onPress={reviewAction}><Text style={{color:theme.colors.primary}}>Approve this draft</Text></TouchableOpacity>}
            <View style={styles.playerStage}>
              {!!recoveryMessage && <View style={{padding:12,gap:12}}>
                <Text accessibilityLiveRegion="polite" style={{color:theme.colors.textSecondary}}>{recoveryMessage}</Text>
                <TouchableOpacity accessibilityRole="button" onPress={()=>{
                  if (retryTimer.current) clearTimeout(retryTimer.current);
                  setMediaState('LOADING');setPlayerReady(false);setRecoveryMessage('');attempt.current=0;
                  if (privateMedia && !linked) void refreshCallback.current?.().catch(handlePrivateError);
                  else setReload(n=>n+1);
                }}><Text style={{color:theme.colors.primary}}>Retry</Text></TouchableOpacity>
                {onReport && <TouchableOpacity accessibilityRole="button" onPress={()=>void onReport().then(()=>setReportMessage('Reported to the media team.')).catch(()=>setReportMessage('Report failed. Retry when connected.'))}>
                  <Text style={{color:theme.colors.primary}}>Report this video</Text></TouchableOpacity>}
                {!!reportMessage && <Text style={{color:theme.colors.textSecondary}}>{reportMessage}</Text>}
              </View>}
              <View style={[styles.playerStageRing, { borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)' }]}>
                <View style={[styles.playerWrap, { width: playerW, height: playerH }]}>
                  {!playerReady && privateMedia ? (
                    <View style={styles.playerLoading}>
                      <ActivityIndicator size="large" color={theme.colors.primary} />
                    </View>
                  ) : null}
                  {loadedMaterialId!==material.id?null:material.playback?.playbackMode==='drm' ? (
                    ProtectedDriver && <ProtectedDriver session={material.playback.session} ref={playerRef} width={playerW} height={playerH}
                      playing={foreground&&!['PAUSED','ENDED','ERROR'].includes(mediaState)}
                      onReady={onReady} onState={handleStateChange} onError={onClose}/>
                  ) : privateMedia&&material.playback ? (
                    <NativeMediaAdapter key={linked?reload:material.playback.playbackAuthorization.url} ref={playerRef} descriptor={material.playback} width={playerW} height={playerH} playing={foreground&&!['PAUSED','ENDED','ERROR'].includes(mediaState)} onReady={onReady} onState={handleStateChange} onError={linked?handleLinkError:handlePrivateError}/>
                  ) : Platform.OS === 'web' ? (
                    <LMSWebYoutubePlayer key={reload}
                      ref={playerRef}
                      videoId={videoId!}
                      width={playerW}
                      height={playerH}
                      hostDomId={material.id}
                      paused={!foreground}
                      onReady={onReady}
                      onChangeState={handleStateChange}
                      onError={handleWebPlayerError}
                    />
                  ) : (
                    <YoutubePlayer key={reload}
                      useLocalHTML
                      baseUrlOverride={appOrigin+'/'}
                      ref={playerRef}
                      play={foreground && youtubePlaying}
                      height={playerH}
                      width={playerW}
                      videoId={videoId!}
                      onReady={onReady}
                      onChangeState={handleStateChange}
                      onError={handleWebPlayerError}
                      initialPlayerParams={{
                        controls: true,
                        preventFullScreen: false,
                      }}
                      webViewProps={{
                        mediaPlaybackRequiresUserAction: true,
                        onError:()=>handleWebPlayerError('network'),
                        onOpenWindow:()=>{},
                        onShouldStartLoadWithRequest:(r:{url:string;isTopFrame?:boolean})=>r.url==='about:blank'||r.url===appOrigin+'/'||
                          (r.isTopFrame!==true && r.url.startsWith('https://www.youtube.com/embed/')),
                        androidLayerType: Platform.OS === 'android' ? 'hardware' : undefined,
                      }}
                    />
                  )}
                  {showCompletionOverlay && privateMedia ? (
                    <Animated.View entering={FadeIn.duration(420)} style={styles.completionOverlay}>
                      <Ionicons name="checkmark-circle" size={72} color={theme.colors.success} />
                      <Text style={styles.completionTitle}>Video Completed!</Text>
                    </Animated.View>
                  ) : null}
                </View>
              </View>
            </View>

            <View style={[styles.detailsCard, { borderColor: theme.colors.border, backgroundColor: theme.colors.background }]}>
              <View style={styles.progressBlock}>
                <View style={styles.progressLabelRow}>
                  <View style={styles.progressLabelLeft}>
                    <MaterialIcons name="timeline" size={18} color={theme.colors.primary} />
                    <Text style={styles.progressLabel}>Watch progress</Text>
                  </View>
                  {!completed ? (
                    <View style={styles.hintPill}>
                      <Text style={styles.hintPillText}>Watch in order — skipping is limited</Text>
                    </View>
                  ) : (
                    <View style={styles.hintPillDone}>
                      <Ionicons name="checkmark-circle" size={14} color={theme.colors.success} />
                      <Text style={styles.hintPillDoneText}>Completed</Text>
                    </View>
                  )}
                </View>

                <View style={styles.trackOuter}>
                  {!completed ? (
                    <View
                      style={[
                        styles.lockMarker,
                        { left: `${headPositionPct}%` as `${number}%`, marginLeft: -14 },
                      ]}
                    >
                      <View style={styles.lockBubble}>
                        <Text style={styles.lockEmoji}>🔒</Text>
                      </View>
                    </View>
                  ) : null}
                  <View style={[styles.track, { backgroundColor: isDark ? theme.colors.borderLight : theme.colors.border }]}>
                    <Animated.View style={[styles.trackFillClip, barFillStyle]}>
                      <LinearGradient
                        colors={[theme.colors.info, theme.colors.primary]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={StyleSheet.absoluteFillObject}
                      />
                    </Animated.View>
                  </View>
                </View>

                <View style={styles.timeRow}>
                  <Text style={styles.timeMain}>
                    <Text style={styles.timeElapsed}>{formatClock(displayedWatchTime)}</Text>
                    <Text style={styles.timeSep}> / </Text>
                    <Text style={styles.timeTotal}>{formatClock(duration)}</Text>
                  </Text>
                  {duration > 0 ? (
                    <Text style={styles.pctLabel}>
                      {Math.min(100, Math.round((displayedWatchTime / duration) * 100))}% watched
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={[styles.metaDivider, { backgroundColor: theme.colors.border }]} />

              <View style={styles.metaBlock}>
                <Text style={styles.videoTitle} numberOfLines={3}>
                  {material.title}
                </Text>
                <View style={styles.metaRow}>
                  <View style={[styles.badge, { backgroundColor: accent.bg }]}>
                    <Text style={[styles.badgeText, { color: accent.text }]}>{material.course_title}</Text>
                  </View>
                </View>
                <View style={styles.teacherRow}>
                  <MaterialIcons name="person-outline" size={18} color={theme.colors.textTertiary} />
                  <Text style={styles.teacher}>{material.teacher_name}</Text>
                </View>
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function formatClock(sec: number): string {
  if (!sec || sec < 0 || !Number.isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function buildStyles(theme: Theme, isDark: boolean, isDesktopWeb: boolean, _bottomInset: number) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: isDark ? 'rgba(0,0,0,0.78)' : 'rgba(15,23,42,0.5)',
      justifyContent: 'flex-end',
    },
    backdropDesktop: {
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    sheet: {
      width: '100%',
      backgroundColor: theme.colors.card,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      paddingTop: 0,
      paddingHorizontal: isDesktopWeb ? 24 : 16,
      overflow: 'hidden',
      ...Platform.select({
        web: {
          boxShadow: isDark
            ? '0 -12px 48px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.06)'
            : '0 -12px 40px rgba(15,23,42,0.15), 0 0 0 1px rgba(15,23,42,0.06)',
        },
        default: {
          elevation: 24,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -8 },
          shadowOpacity: isDark ? 0.4 : 0.12,
          shadowRadius: 20,
        },
      }),
    },
    sheetDesktop: {
      width: '100%',
      maxWidth: 920,
      borderRadius: 24,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      ...Platform.select({
        web: {
          boxShadow: isDark
            ? '0 24px 64px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.08)'
            : '0 24px 56px rgba(15,23,42,0.18), 0 0 0 1px rgba(15,23,42,0.08)',
        },
        default: {},
      }),
    },
    sheetError: {
      paddingTop: 16,
      borderRadius: isDesktopWeb ? 20 : 22,
    },
    sheetAccentBar: {
      height: 3,
      width: '100%',
      opacity: 0.95,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
      marginHorizontal: -4,
      paddingHorizontal: 4,
    },
    headerLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minWidth: 0,
      paddingRight: 8,
    },
    headerIconWrap: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerKicker: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.colors.textTertiary,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 2,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.colors.textStrong,
    },
    closeBtnInner: {
      padding: 4,
    },
    closeBtnCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    scroll: {
      width: '100%',
      maxWidth: 960,
      alignSelf: 'center',
    },
    scrollContent: {
      paddingTop: 16,
      paddingBottom: 20,
      alignItems: 'center',
    },
    playerStage: {
      width: '100%',
      alignItems: 'center',
      marginBottom: 4,
    },
    playerStageRing: {
      padding: 4,
      borderRadius: 18,
      borderWidth: 1,
      backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)',
      ...Platform.select({
        web: {
          boxShadow: isDark
            ? 'inset 0 1px 0 rgba(255,255,255,0.06), 0 8px 32px rgba(0,0,0,0.35)'
            : 'inset 0 1px 0 rgba(255,255,255,0.9), 0 10px 36px rgba(15,23,42,0.12)',
        },
        default: {},
      }),
    },
    playerWrap: {
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: '#0a0a0a',
      position: 'relative',
    },
    playerLoading: {
      ...StyleSheet.absoluteFillObject,
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 5,
      backgroundColor: theme.colors.background,
    },
    completionOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: isDark ? 'rgba(11,15,25,0.9)' : 'rgba(255,255,255,0.94)',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 12,
      gap: 10,
    },
    completionTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: theme.colors.success,
    },
    detailsCard: {
      width: '100%',
      maxWidth: 960,
      marginTop: 16,
      borderRadius: 18,
      borderWidth: 1,
      padding: 16,
      ...Platform.select({
        web: {
          boxShadow: isDark ? '0 4px 24px rgba(0,0,0,0.35)' : '0 4px 20px rgba(15,23,42,0.08)',
        },
        default: {
          elevation: 3,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.08,
          shadowRadius: 8,
        },
      }),
    },
    progressBlock: {
      gap: 0,
    },
    progressLabelRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginBottom: 12,
    },
    progressLabelLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    progressLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.colors.textStrong,
    },
    hintPill: {
      backgroundColor: isDark ? 'rgba(245,158,11,0.15)' : 'rgba(245,158,11,0.12)',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(245,158,11,0.35)' : 'rgba(245,158,11,0.25)',
      maxWidth: '100%',
    },
    hintPillText: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.colors.warning,
    },
    hintPillDone: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: isDark ? 'rgba(16,185,129,0.15)' : 'rgba(16,185,129,0.12)',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    hintPillDoneText: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.colors.success,
    },
    trackOuter: {
      position: 'relative',
      width: '100%',
      paddingTop: 18,
      marginTop: 2,
    },
    track: {
      height: 11,
      borderRadius: 999,
      overflow: 'hidden',
      position: 'relative',
    },
    trackFillClip: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      overflow: 'hidden',
      borderRadius: 999,
    },
    lockMarker: {
      position: 'absolute',
      top: 0,
      zIndex: 4,
    },
    lockBubble: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: isDark ? 'rgba(11,15,25,0.92)' : 'rgba(255,255,255,0.96)',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...Platform.select({
        web: { boxShadow: '0 2px 8px rgba(0,0,0,0.2)' },
        default: { elevation: 3 },
      }),
    },
    lockEmoji: {
      fontSize: 13,
    },
    timeRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 12,
      flexWrap: 'wrap',
      gap: 8,
    },
    timeMain: {
      fontVariant: ['tabular-nums'],
    },
    timeElapsed: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.colors.info,
    },
    timeSep: {
      fontSize: 15,
      fontWeight: '500',
      color: theme.colors.textTertiary,
    },
    timeTotal: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.colors.textSecondary,
    },
    pctLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.colors.textTertiary,
    },
    metaDivider: {
      height: StyleSheet.hairlineWidth,
      marginVertical: 16,
    },
    metaBlock: {
      gap: 10,
    },
    videoTitle: {
      fontSize: 20,
      lineHeight: 28,
      fontWeight: '800',
      color: theme.colors.textStrong,
      letterSpacing: -0.3,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 10,
    },
    badge: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 10,
      alignSelf: 'flex-start',
    },
    badgeText: {
      fontSize: 11,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    teacherRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 2,
    },
    teacher: {
      fontSize: 15,
      color: theme.colors.textSecondary,
      fontWeight: '600',
    },
    errorText: {
      color: theme.colors.textSecondary,
      padding: 20,
      textAlign: 'center',
      fontSize: 15,
    },
  });
}
