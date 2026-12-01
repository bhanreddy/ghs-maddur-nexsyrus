import { createWorkletRuntime, runOnRuntime, scheduleOnRN } from 'react-native-worklets';
import { reconcileFinal, type Alignment } from '../core/alignment';
import type { Config, Token } from '../core/contracts';

let sharedRuntime:ReturnType<typeof createWorkletRuntime>|null=null;

/** Instantiate lazily. Native runtime execution still needs device validation; never use the UI runtime. */
export function createAlignmentWorker() {
  const runtime = sharedRuntime??(sharedRuntime=createWorkletRuntime({ name: 'maxx-fluency-alignment' }));
  return (reference: Token[], words: string[], config: Config): Promise<Alignment> => new Promise((resolve, reject) => {
    runOnRuntime(runtime, (ref: Token[], spoken: string[], settings: Config) => {
      'worklet';
      try { const result = reconcileFinal(ref, spoken, settings); scheduleOnRN(resolve, result); }
      catch { scheduleOnRN(reject, new Error('Alignment worker failed')); }
    })(reference, words, config);
  });
}
