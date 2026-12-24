import type { BookingDto } from '../shared/types';
import { body, Fail, guestName, isUnique, key, now, phone, str, type Actor, type Env } from './env';
import { bookingTimes, seatingSlots, validDate, local } from './time';

const dto = (r: any, hidePhone = false): BookingDto => ({ id: r.id, table: r.table_id, date: r.date, time: r.time, guests: r.guests, name: r.guest_name, ...(hidePhone ? {} : { phone: r.phone }), wishes: r.wishes, status: r.status, createdAt: r.created_at });
const LIVE = `status IN ('pending','confirmed')`;

export async function freeTimes(env: Env, a: Actor, date: string, guests: number) {
  if (!validDate(date) || !Number.isInteger(guests) || guests < 1 || guests > 10) throw new Fail(422, 'booking');
  const times = bookingTimes(env.TZ_NAME, date, now());
  const [tables, busy] = await env.DB.batch<any>([
    env.DB.prepare('SELECT id FROM tables WHERE active = 1 AND seats >= ?').bind(guests),
    env.DB.prepare('SELECT table_id, slot FROM booking_slots WHERE scope = ? AND date = ?').bind(a.scope, date),
  ]);
  const taken = new Set(busy!.results.map((r: any) => `${r.table_id} ${r.slot}`));
  return times.map(time => ({ time, free: tables!.results.some((t: any) => seatingSlots(time).every(s => !taken.has(`${t.id} ${s}`))) }));
}

export async function createBooking(env: Env, a: Actor, req: Request): Promise<{ booking: BookingDto; replay: boolean }> {
  const b = await body(req), k = key(b.key);
  const mine = () => env.DB.prepare('SELECT * FROM bookings WHERE user_id = ? AND idempotency_key = ?').bind(a.id, k).first<any>();
  const before = await mine();
  if (before) return { booking: dto(before), replay: true };
  const name = guestName(b.name), tel = phone(b.phone), t = now();
  if (!validDate(b.date) || !Number.isInteger(b.guests) || b.guests < 1 || b.guests > 10) throw new Fail(422, 'booking');
  if (!bookingTimes(env.TZ_NAME, b.date, t).includes(b.time)) throw new Fail(409, 'time_gone');
  const live = await env.DB.prepare(`SELECT date, time FROM bookings WHERE user_id = ? AND ${LIVE} AND date >= ?`).bind(a.id, local(env.TZ_NAME, t).date).all<any>();
  const want = seatingSlots(b.time);
  if (live.results.some(x => x.date === b.date && seatingSlots(x.time).some(s => want.includes(s)))) throw new Fail(409, 'already_booked');
  if (live.results.length >= 5) throw new Fail(429, 'too_many');

  const tables = await env.DB.prepare('SELECT id FROM tables WHERE active = 1 AND seats >= ? ORDER BY seats, id').bind(b.guests).all<{ id: number }>();
  for (const table of tables.results) {
    const id = crypto.randomUUID();
    try { // бронь и слоты одной транзакцией: занятый слот отменяет всё, и пробуем следующий стол
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO bookings (id, scope, user_id, idempotency_key, table_id, date, time, guests, guest_name, phone, wishes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(id, a.scope, a.id, k, table.id, b.date, b.time, b.guests, name, tel, str(b.wishes, 300) || null, t, t),
        ...want.map(s => env.DB.prepare('INSERT INTO booking_slots (scope, table_id, date, slot, booking_id) VALUES (?, ?, ?, ?, ?)').bind(a.scope, table.id, b.date, s, id)),
        env.DB.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').bind(name, tel, a.id),
      ]);
      return { booking: dto(await mine()), replay: false };
    } catch (e) {
      if (!isUnique(e)) throw e;
      const same = await mine();
      if (same) return { booking: dto(same), replay: true };
      if (!/booking_slots/.test(String((e as Error).message))) throw new Fail(409, 'already_booked');
    }
  }
  throw new Fail(409, 'no_table');
}

export async function myBookings(env: Env, a: Actor): Promise<BookingDto[]> {
  return (await env.DB.prepare('SELECT * FROM bookings WHERE user_id = ? AND scope = ? ORDER BY date DESC, time DESC LIMIT 30').bind(a.id, a.scope).all()).results.map(r => dto(r));
}
export async function staffBookings(env: Env, a: Actor): Promise<BookingDto[]> {
  return (await env.DB.prepare('SELECT * FROM bookings WHERE scope = ? AND date >= ? ORDER BY date, time LIMIT 200').bind(a.scope, local(env.TZ_NAME, now()).date).all()).results.map(r => dto(r));
}
export async function moveBooking(env: Env, a: Actor, id: string, to: unknown, byGuest: boolean): Promise<BookingDto> {
  const from = byGuest ? (to === 'cancelled' ? LIVE : null) : to === 'confirmed' ? `status = 'pending'` : to === 'declined' ? LIVE : null;
  if (!from) throw new Fail(422, 'status');
  const own = byGuest ? 'AND user_id = ?' : '', args = byGuest ? [id, a.scope, a.id] : [id, a.scope];
  const r = await env.DB.prepare(`UPDATE bookings SET status = ?, updated_at = ? WHERE id = ? AND scope = ? ${own} AND ${from}`).bind(to, now(), ...args).run();
  const row = await env.DB.prepare(`SELECT * FROM bookings WHERE id = ? AND scope = ? ${own}`).bind(...args).first<any>();
  if (!row) throw new Fail(404, 'booking');
  if (!r.meta.changes && row.status !== to) throw new Fail(409, 'status', { status: row.status });
  return dto(row);
}
