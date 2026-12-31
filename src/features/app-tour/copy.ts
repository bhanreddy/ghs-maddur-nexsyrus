import { localEnglishName, isLocal, regionalLabels } from '../../config/language';
import type { TourLocale } from './types';
const en = {
  appTour: 'App Tour', tagline: 'A little guidance. A lot more confidence.', subtitle: 'Learn your school tools, one step at a time.', welcome: 'Welcome tour', tasks: 'Learn a task',
  start: 'Start', resume: 'Resume', replay: 'Replay', restart: 'Restart', back: 'Back', next: 'Next', finish: 'Finish', skip: 'Skip step', exit: 'Exit', close: 'Close',
  retry: 'Retry', later: 'Maybe later', invite: 'Let’s find your way around', inviteBody: `A short guide to your portal, with English and ${localEnglishName} narration. Start whenever you are ready.`,
  narration: 'Narration', language: 'Tour language', speed: 'Playback speed', auto: 'Advance explanations automatically', play: 'Play narration', pause: 'Pause narration', resumeNarration: 'Resume narration', replayNarration: 'Replay narration',
  loading: 'Finding the control…', missing: 'This control is not ready', missingBody: 'The screen may still be loading or there may be no records to show. Retry, skip this step, or leave the guide.',
  access: 'This guide is unavailable for your current access. You can skip it or return to App Tour.', interrupted: 'Your guide is paused', interruptedBody: 'Resume when you are ready. Your place has been saved.',
  unavailable: 'Audio is unavailable. You can continue with the written instructions.', action: 'Try the highlighted control to continue.', done: 'You’re ready to explore', doneBody: 'You have finished this guide. Your progress is saved on this device.',
  skippedDone: 'Guide ended with skipped steps. Replay it whenever the controls are available.', device: 'Progress stays on this device and is separate for each school profile.',
  packs: 'Offline narration', download: 'Download language pack', remove: 'Remove downloaded audio', downloading: 'Downloading…', downloaded: 'Language pack ready', downloadFailed: 'Some audio could not be downloaded. Try again when you are online.',
  noPremium: 'Premium audio has not been published yet. Matching device voices are available when installed.', safe: 'You stay in control. Guides never submit or change school records.',
  quickGuides: 'Current screen, welcome and task guides',
  complete: 'Complete walkthrough', features: 'Every feature', chapters: 'Chapters', search: `Search features in English or ${localEnglishName}`, all: 'All categories', allStatus: 'All progress', inProgress: 'In progress', completed: 'Completed', unstarted: 'Not started',
  noResults: 'No matching guides. Try another search or category.', showMore: 'Show more features', thisScreen: 'Learn this screen', coverage: 'features available to this profile', explanations: 'explanations', settings: 'Narration and language settings', hideSettings: 'Hide settings',
  partialDone: 'Your place is saved. Some chapters are still unfinished; resume the complete walkthrough to finish them.', chapterProgress: 'Chapter progress',
  switched: 'Your portal changed. Open App Tour for this profile.', disabled: 'Tours are not enabled in this release.',
};
const regional = regionalLabels(en);
export const tourCopy = (locale: TourLocale) => isLocal(locale) ? regional : en;
