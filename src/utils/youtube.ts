/** Extract 11-char YouTube video id from common URL shapes (or raw id). */
export function extractYoutubeVideoId(url: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const u = url.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(u)) return u;
  const vertical = u.match(/^https:\/\/(?:www\.|m\.)?youtube\.com\/(?:shorts|live)\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/);
  if (vertical) return vertical[1];
  const short = u.match(/youtu\.be\/([^?&/]+)/);
  if (short?.[1]) return short[1].slice(0, 11);
  const embed = u.match(/youtube(?:-nocookie)?\.com\/embed\/([^?&/]+)/);
  if (embed?.[1]) return embed[1].slice(0, 11);
  const v = u.match(/[?&]v=([^&]+)/);
  if (v?.[1]) return v[1].slice(0, 11);
  return null;
}

export function youtubeError(value:string) {
  switch (value) {
    case '2': case 'invalid_parameter': return 'Invalid YouTube video link.';
    case '100': case 'video_not_found': return 'This video is private or has been removed.';
    case '101': case '150': case 'embed_not_allowed': return 'The owner has blocked playback in other apps.';
    case '153': return 'YouTube could not identify this app. Report this video to your school.';
    case '5': case 'HTML5_error': return 'YouTube could not play this format on this device.';
    default: return 'Unable to reach YouTube. Check your connection and retry.';
  }
}
