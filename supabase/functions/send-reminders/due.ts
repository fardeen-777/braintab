// Pure helpers (no Deno APIs) so they can be unit-tested.

/** How far ahead of UTC a time zone is at a given instant, in ms. */
export function tzOffsetMs(utcMs: number, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** The real moment (UTC ms) of a wall-clock date + time in a time zone. */
export function dueMs(date: string, time: string, tz: string): number {
  const hhmm = time.slice(0, 5);
  const guess = Date.parse(`${date}T${hhmm}:00Z`);
  const first = guess - tzOffsetMs(guess, tz);
  return guess - tzOffsetMs(first, tz);
}

export function fmtTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** Send when we are inside [due - lead, due + grace). */
export function shouldSend(now: number, due: number, leadMin: number, graceMin = 15): boolean {
  return now >= due - leadMin * 60_000 && now < due + graceMin * 60_000;
}
