type StopState = {
  status?: string | null;
  arrival_time?: string | null;
  reached_at?: string | null;
  departure_time?: string | null;
};

/** GPS completes the checkpoint on arrival; departure is a separate event.
 * Missing departure_time (older APIs) retains the previous completed meaning.
 */
export function isBusAtStop(stop?: StopState | null): boolean {
  return stop?.status === 'arrived' || (stop?.status === 'completed'
    && stop.departure_time === null && Boolean(stop.arrival_time || stop.reached_at));
}

export function hasBusDeparted(stop: StopState): boolean {
  return Boolean(stop.departure_time) || (stop.status === 'completed' && stop.departure_time === undefined);
}
