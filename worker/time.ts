/** Часы работы с сайта Casa Bella в минутах от полуночи, 0 = воскресенье. */
const H = (a: number, b: number): [number, number] => [a * 60, b * 60];
const SPLIT = [H(12, 15), H(18, 23)];
export const HOURS: [number, number][][] = [[H(12, 22)], [], SPLIT, SPLIT, SPLIT, [H(12, 24)], [H(12, 24)]];

export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h! * 60 + m!; };

export function local(tz: string, unix: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(unix * 1000).map(x => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, min: Number(p.hour) * 60 + Number(p.minute), day: weekday(date) };
}
export const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const validDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;

/** Можно ли готовить прямо сейчас и к какому времени забрать. В демо ресторан открыт всегда. */
export function service(tz: string, unix: number, demo: boolean) {
  const t = local(tz, unix), midnight = unix - t.min * 60 - (unix % 60), step = 15;
  const spans = demo ? [[t.min, t.min + 240] as [number, number]] : HOURS[t.day]!;
  const open = demo || spans.some(([a, b]) => t.min >= a && t.min <= b - 30);
  const pickup: number[] = [];
  for (const [a, b] of spans) for (let m = Math.ceil(Math.max(a + 30, t.min + 30) / step) * step; m <= b; m += step) pickup.push(midnight + m * 60);
  return { now: open, pickup };
}
export const LAST_DAY = 60, SEATING = 4; // бронь на 60 дней вперёд, стол занят 4 получаса
/** Начала броней: каждые полчаса, последняя за полтора часа до закрытия. */
export function bookingTimes(tz: string, date: string, unix: number): string[] {
  const t = local(tz, unix);
  if (date < t.date || date > addDays(t.date, LAST_DAY)) return [];
  const out: string[] = [];
  for (const [a, b] of HOURS[weekday(date)]!) for (let m = a; m <= b - 90; m += 30) if (date !== t.date || m >= t.min + 45) out.push(hhmm(m));
  return out;
}
export const seatingSlots = (time: string) => Array.from({ length: SEATING }, (_, i) => hhmm(minutes(time) + i * 30));
