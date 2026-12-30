import React, { forwardRef, useImperativeHandle, useRef, useMemo } from 'react';
import { Video, ResizeMode, type AVPlaybackStatus } from 'expo-av';
import { PLAYER_STATES, type YoutubeIframeRef } from 'react-native-youtube-iframe';
import type { MediaPlaybackDescriptor } from './contracts';
import type { LinkedPlayback } from './protectedAdapter';
export const NativeMediaAdapter = forwardRef<
  YoutubeIframeRef,
  {
    descriptor: MediaPlaybackDescriptor | LinkedPlayback;
    width: number;
    height: number;
    playing: boolean;
    onReady: () => void;
    onState: (s: PLAYER_STATES) => void;
    onError: () => void;
  }
>(function NativeMediaAdapter({ descriptor, width, height, playing, onReady, onState, onError }, ref) {
  const video = useRef<Video>(null),
    status = useRef<AVPlaybackStatus | null>(null),
    ready = useRef(false),
    previous = useRef<PLAYER_STATES | null>(null);
  useImperativeHandle(
    ref,
    () => ({
      getDuration: async () => (status.current?.isLoaded ? (status.current.durationMillis || 0) / 1000 : 0),
      getCurrentTime: async () => (status.current?.isLoaded ? status.current.positionMillis / 1000 : 0),
      seekTo: (seconds: number) => {
        void video.current?.setPositionAsync(seconds * 1000);
      },
      getVideoUrl: async () => '',
      isMuted: async () => (status.current?.isLoaded ? status.current.isMuted : false),
      getVolume: async () => (status.current?.isLoaded ? status.current.volume * 100 : 0),
      getPlaybackRate: async () => (status.current?.isLoaded ? status.current.rate : 1),
      getAvailablePlaybackRates: async () => [0.5, 1, 1.5, 2],
    }),
    [],
  );
  const uri = descriptor.playbackAuthorization.url!;
  const mode = descriptor.playbackMode;
  const source = useMemo(
    () => ({
      uri,
      ...(mode === 'hls'
        ? { overrideFileExtensionAndroid: 'm3u8' }
        : mode === 'dash'
          ? { overrideFileExtensionAndroid: 'mpd' }
          : {}),
    }),
    [uri, mode],
  );
  return (
    <Video
      ref={video}
      source={source}
      style={{ width, height }}
      resizeMode={ResizeMode.CONTAIN}
      shouldPlay={playing}
      useNativeControls
      onError={onError}
      progressUpdateIntervalMillis={500}
      onPlaybackStatusUpdate={(s) => {
        status.current = s;
        if (!s.isLoaded) return;
        if (!ready.current) {
          ready.current = true;
          onReady();
        }
        const next = s.didJustFinish
          ? PLAYER_STATES.ENDED
          : s.isBuffering
            ? PLAYER_STATES.BUFFERING
            : s.isPlaying
              ? PLAYER_STATES.PLAYING
              : PLAYER_STATES.PAUSED;
        if (next !== previous.current) {
          previous.current = next;
          onState(next);
        }
      }}
    />
  );
});
