export type PlayerState = 'IDLE' | 'LOADING' | 'READY' | 'PLAYING' | 'PAUSED' | 'BUFFERING' | 'SEEKING' | 'ENDED' | 'ERROR';
export type PlayerEvent = 'load' | 'ready' | 'play' | 'pause' | 'buffer' | 'seek' | 'end' | 'fail';
const events: Record<PlayerEvent, PlayerState> = { load: 'LOADING', ready: 'READY', play: 'PLAYING', pause: 'PAUSED', buffer: 'BUFFERING', seek: 'SEEKING', end: 'ENDED', fail: 'ERROR' };
export function playerTransition(state: PlayerState, event: PlayerEvent): PlayerState { if (state === 'IDLE' && !['load', 'fail'].includes(event))
    return state; if (state === 'ERROR' && !['load', 'ready'].includes(event))
    return state; return events[event]; }
export function recoveryDelay(attempt: number) { return Math.min(30000, 1000 * 2 ** Math.min(5, Math.max(0, attempt))); }
