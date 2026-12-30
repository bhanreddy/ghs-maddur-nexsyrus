import type React from 'react';
import type { PLAYER_STATES, YoutubeIframeRef } from 'react-native-youtube-iframe';
import type { CameraSession } from './scannerSession';

// A licensed, streaming-only SDK must implement this contract. Do not configure
// a URL player here. Private DRM grants contain no playable URL.
type Driver = React.ForwardRefExoticComponent<
  {
    session: CameraSession;
    width: number;
    height: number;
    playing: boolean;
    onReady: () => void;
    onState: (s: PLAYER_STATES) => void;
    onError: () => void;
  } & React.RefAttributes<YoutubeIframeRef>
>;
export function protectedDriver(): Driver | null {
  return null;
}
export type ProtectedPlayback = {
  smart: true;
  playbackMode: 'drm';
  session: CameraSession;
  duration: null;
  progress: { positionSeconds: number; watchedSeconds: number };
};

// Only the scanner can supply a linked grant, separate from ordinary media QR descriptors.
export type LinkedPlayback = {
  smart: true;
  playbackMode: 'youtube' | 'mp4' | 'hls' | 'dash';
  playbackAuthorization: { url?: string; videoId?: string };
  start: number;
  duration: null;
  progress: { positionSeconds: number; watchedSeconds: number };
};
export function scannerPlayback(session: CameraSession): ProtectedPlayback | LinkedPlayback {
  const g = session.grant;
  if (g.state === 'lesson' || g.state === 'reading') throw Error('Use the authorised reader');
  const progress = { positionSeconds: g.position, watchedSeconds: g.watched };
  if (!('link' in g)) return { smart: true, playbackMode: 'drm', session, duration: null, progress };
  const { link, start } = g;
  return {
    smart: true,
    start,
    progress,
    duration: null,
    playbackMode: link.provider === 'youtube' ? 'youtube' : link.playbackMode,
    playbackAuthorization: link.provider === 'youtube' ? { videoId: link.videoId } : { url: link.url },
  };
}
