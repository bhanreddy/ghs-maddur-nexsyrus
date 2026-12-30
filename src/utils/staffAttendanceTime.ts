export const IST = 'Asia/Kolkata';

const istDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit',
});

/** Calendar date for the register when the API hasn't supplied an attendance day. */
export function todayInIST(now = Date.now()): string {
  const parts = istDate.formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

const clocks = new Map<string, Intl.DateTimeFormat>();

/** Punches are instants with a UTC or explicit offset. Only convert them for display. */
export function formatAttendanceTime(
  value: string | null | undefined,
  timeZone = IST,
  clock: '12h' | '24h' = '12h',
): string | null {
  if (!value) return null;
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return null;

  const key = `${timeZone}:${clock}`;
  let formatter = clocks.get(key);
  if (!formatter) {
    formatter = clock === '24h'
      ? new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      : new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true });
    clocks.set(key, formatter);
  }
  return formatter.format(instant);
}
