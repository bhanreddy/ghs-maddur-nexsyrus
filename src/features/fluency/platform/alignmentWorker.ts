import type {Alignment} from '../core/alignment';
import type {Config,Token} from '../core/contracts';
// Browser speech assessment is not enabled. No synchronous UI-thread fallback.
export function createAlignmentWorker(): (reference:Token[],words:string[],config:Config)=>Promise<Alignment> {
  throw new Error('Native alignment worker unavailable on this platform; use Tap-along');
}
