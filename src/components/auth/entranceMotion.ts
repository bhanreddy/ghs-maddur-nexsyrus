// Stop at the first zero-velocity point of a damped spring. Normalizing the
// first peak lets the sheet come to rest without a visible rebound or snap.
export const ENTRANCE_MS = 392;
const DAMPING_RATIO = 0.74;
const DECAY = DAMPING_RATIO / Math.sqrt(1 - DAMPING_RATIO ** 2);
const PEAK = 1 + Math.exp(-Math.PI * DECAY);

export function springProgress(t: number): number {
  'worklet';
  const phase = Math.PI * Math.max(0, Math.min(1, t));
  return (1 - Math.exp(-DECAY * phase) * (Math.cos(phase) + DECAY * Math.sin(phase))) / PEAK;
}

// The grain spacing broadens after the fastest part of the zoom. Intensity
// follows the derivative of the same spring, with space before the last click.
export const ENTRANCE_ONSETS = [12, 40, 65, 89, 114, 142, 174, 211, 254, 304, ENTRANCE_MS];
const speed = (angle: number) => Math.exp(-DECAY * angle) * Math.sin(angle);
const maxSpeed = speed(Math.atan(1 / DECAY));
export const ENTRANCE_GAINS = ENTRANCE_ONSETS.map(ms =>
  ms === ENTRANCE_MS ? 0.36 : 0.09 + 0.16 * speed(Math.PI * ms / ENTRANCE_MS) / maxSpeed
);

export function welcomeBehindLogin(routes: readonly { name: string; key: string }[], loginKey: string) {
  const previous = routes[routes.findIndex(r => r.key === loginKey) - 1];
  return previous?.name === 'welcome' ? previous.key : undefined;
}
