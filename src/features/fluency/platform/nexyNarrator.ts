import { Audio } from 'expo-av';
import { androidAnswerVoice } from '../../intelligence-compiler/androidAnswerVoice';
import { acquireAudio, releaseAudio } from '../../../services/audioOwner';
import type { ReadingGrant } from '../application/reading';

export interface Narrator {
  available(): Promise<boolean>;
  play(indices: number[], highlight: (unit: number) => void, done: (failed: boolean) => void): Promise<void>;
  stop(): Promise<void>;
}

export function createNarrator(grant: ReadingGrant): Narrator {
  const owner = 'nexy-' + grant.sessionId;
  const mayUseVoice = grant.mode !== 'sound' && grant.mode !== 'rhyme';
  let generation = 0;
  let sound: Audio.Sound | null = null;
  let usingVoice = false;
  const stop = async () => {
    generation++;
    const old = sound;
    sound = null;
    const voice = usingVoice;
    usingVoice = false;
    try {
      if (old) await old.unloadAsync();
      if (voice) await androidAnswerVoice.stop();
    } finally {
      if (!sound && !usingVoice) releaseAudio(owner);
    }
  };
  return {
    available: async () =>
      !!grant.narration || (mayUseVoice && !!(await androidAnswerVoice.available('en-IN'))),
    stop,
    async play(indices, highlight, done) {
      const run = ++generation;
      if (
        !indices.length ||
        indices.some((i) => !grant.units[i] || grant.units[i].turn === 'direction') ||
        (!grant.narration && (!mayUseVoice || !(await androidAnswerVoice.available('en-IN'))))
      ) {
        if (run === generation) done(true);
        return;
      }
      if (run !== generation) return;
      const valid = await acquireAudio(owner, async () => {
        const active = run === generation;
        await stop();
        if (active) done(true);
      });
      if (!valid || run !== generation) {
        if (valid) releaseAudio(owner);
        if (run === generation) done(true);
        return;
      }
      const finish = (failed: boolean) => {
        if (run !== generation) return;
        void stop()
          .catch(() => {})
          .then(() => {
            if (run + 1 === generation) done(failed);
          });
      };
      const next = (i: number) => {
        if (!valid() || run !== generation) return;
        if (i >= indices.length) return finish(false);
        const index = indices[i];
        highlight(index);
        if (!grant.narration) {
          usingVoice = true;
          androidAnswerVoice.speak(grant.units[index].text.trim(), 'en-IN', (failed) =>
            failed ? finish(true) : next(i + 1),
          );
          return;
        }
        const [start, end] = grant.narration.cues[index];
        const player = sound!;
        let ended = false;
        player.setOnPlaybackStatusUpdate((status) => {
          if (ended || run !== generation) return;
          if (!status.isLoaded) {
            if (status.error) finish(true);
            return;
          }
          if (status.didJustFinish || status.positionMillis >= end) {
            ended = true;
            player.setOnPlaybackStatusUpdate(null);
            void player
              .pauseAsync()
              .then(() => next(i + 1))
              .catch(() => finish(true));
          }
        });
        void player
          .playFromPositionAsync(start, { toleranceMillisBefore: 0, toleranceMillisAfter: 0 })
          .catch(() => finish(true));
      };
      try {
        if (grant.narration) {
          // The verified clip travels with this scan. There is no streaming URL.
          const { sound: player, status } = await Audio.Sound.createAsync(
            { uri: 'data:audio/mpeg;base64,' + grant.narration.base64 },
            { shouldPlay: false, progressUpdateIntervalMillis: 40 },
          );
          if (!valid() || run !== generation) {
            await player.unloadAsync();
            return;
          }
          sound = player;
          if (
            !status.isLoaded ||
            !status.durationMillis ||
            Math.abs(status.durationMillis - grant.narration.durationMs) > 150
          )
            return finish(true);
        }
        next(0);
      } catch {
        finish(true);
      }
    },
  };
}
