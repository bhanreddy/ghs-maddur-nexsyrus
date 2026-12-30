import type { ValidatedUser } from '../../types/auth';
import type { LMSVideoMaterial } from '../../components/lms/LMSVideoModal';
import { extractYoutubeVideoId } from '../../utils/youtube';
import type { MediaPlaybackDescriptor } from './contracts';

export const learnerScope = (user: ValidatedUser | null | undefined) =>
  user
    ? [
        user.schoolId,
        user.userId,
        user.portalContexts?.activeContext?.student_id || user.portalContexts?.activeContextId || 'self',
      ].join(':')
    : '';

// Only a regular course lesson uses the material ID for the view endpoint.
// The local seek key also includes the learner and underlying video, even if the lesson URL changes.
export function lessonVideo(item: LMSVideoMaterial, user: ValidatedUser | null | undefined) {
  const video = extractYoutubeVideoId(item.content_url);
  const scope = learnerScope(user);
  if (!video || !scope) return null;
  return {
    ...item,
    progressKey: `lesson:${scope}:${item.id}:${video}`,
    transportIdentity: { authUserId: user!.userId, contextId: user!.portalContexts?.activeContextId ?? null },
  };
}
export function mediaVideo(d: MediaPlaybackDescriptor, account: string): LMSVideoMaterial {
  const chapter = d.metadata.curriculum?.[0];
  return {
    id: `media:${account}:${d.sourceVersionId}`,
    title: d.title,
    course_title: chapter ? chapter.subject + ' · ' + chapter.chapter : 'NEX MAXX Media',
    teacher_name: 'From your NEX MAXX Book',
    playback: d,
    content_url:
      d.playbackMode === 'youtube'
        ? 'https://www.youtube.com/watch?v=' + d.playbackAuthorization.videoId
        : '',
  };
}
