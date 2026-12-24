import { demoToken } from './auth';
import { Fail, now, type Env } from './env';
import { addDays, bookingTimes, local, seatingSlots } from './time';

/** Демо-сессия: свой scope, свои тестовые заказы и брони. Настоящие данные из неё недоступны. */
export async function startDemo(env: Env, lang: 'ru' | 'en') {
  if (env.DEMO_ENABLED !== '1') throw new Fail(403, 'demo');
  const t = now(), db = env.DB;
  const busy = await db.prepare(`SELECT count(*) n FROM users WHERE scope <> '' AND created_at > ?`).bind(t - 3600).first<number>('n');
  if ((busy ?? 0) >= 300) throw new Fail(429, 'too_many');
  const rnd = crypto.getRandomValues(new Uint32Array(2)), id = -(rnd[0]! * 1024 + (rnd[1]! % 1024) + 1), scope = `d_${-id}`;
  // соседние гости демо: чтобы в панели были чужие заказы
  const people: [number, string, string][] = lang === 'ru' ? [[1, 'Алия', '+77000000001'], [2, 'Тимур', '+77000000002'], [3, 'Марина', '+77000000003']] : [[1, 'Aliya', '+77000000001'], [2, 'Timur', '+77000000002'], [3, 'Marina', '+77000000003']];
  const other = (n: number) => id - 2 ** 45 * n;
  const user = db.prepare('INSERT INTO users (id, scope, name, phone, lang, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const stmts = [user.bind(id, scope, lang === 'ru' ? 'Гость' : 'Guest', '+77000000000', lang, t), ...people.map(([n, name, tel]) => user.bind(other(n), scope, name, tel, lang, t))];

  const order = (uid: number, who: string, tel: string, table: number | null, ago: number, status: string, items: [string, string[], number, string?][], ready: number | null = null) => {
    const k = `seed-${uid}-${ago}`, at = t - ago * 60;
    stmts.push(db.prepare(`INSERT INTO orders (scope, user_id, idempotency_key, kind, table_id, ready_at, guest_name, phone, subtotal, total, payment, created_at, updated_at)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, s.n, s.n, 'on_receipt', ?9, ?9 FROM (SELECT ${items.map(([d, o, q]) => `${q} * (SELECT price + (SELECT coalesce(sum(price_delta), 0) FROM dish_options WHERE id IN (${o.map(x => `'${d}.${x}'`).join(',') || "''"})) FROM dishes WHERE id = '${d}')`).join(' + ')} n) s`)
      .bind(scope, uid, k, table ? 'table' : 'pickup', table, ready, who, tel, at));
    for (const [d, o, q, note] of items) {
      const ids = o.map(x => `'${d}.${x}'`).join(',') || "''";
      stmts.push(db.prepare(`INSERT INTO order_items (order_id, dish_id, name_ru, name_en, options, qty, unit_price, comment)
        SELECT o.id, d.id, d.name_ru, d.name_en, (SELECT json_group_array(json_object('id', p.id, 'name', json_object('ru', p.name_ru, 'en', p.name_en))) FROM (SELECT * FROM dish_options WHERE id IN (${ids}) ORDER BY kind DESC, rowid) p),
          ?, d.price + (SELECT coalesce(sum(price_delta), 0) FROM dish_options WHERE id IN (${ids})), ? FROM orders o, dishes d WHERE o.user_id = ? AND o.idempotency_key = ? AND d.id = ?`).bind(q, note ?? null, uid, k, d));
    }
    const path = ['cooking', 'ready', 'done'], upto = path.indexOf(status);
    path.slice(0, upto + 1).forEach((s, i) => stmts.push(db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE user_id = ? AND idempotency_key = ?').bind(s, at + (i + 1) * 420, uid, k)));
  };
  const [aliya, timur, marina] = people as [any, any, any], quarter = Math.ceil((t + 1500) / 900) * 900, ru = lang === 'ru';
  order(id, ru ? 'Гость' : 'Guest', '+77000000000', null, 2880, 'done', [['pizza', ['33'], 1], ['limonata', ['300'], 2]]);
  order(other(3), marina[1], marina[2], 4, 24, 'ready', [['risotto', [], 1], ['cappuccino', ['250'], 1]]);
  order(other(2), timur[1], timur[2], null, 11, 'cooking', [['diavola', ['33', 'chilli'], 1], ['burrata', ['bread'], 1]], quarter);
  order(other(1), aliya[1], aliya[2], 2, 3, 'accepted', [['tagliatelle', ['regular', 'parmesan'], 2, ru ? 'Одну порцию без сельдерея' : 'One portion without celery'], ['tiramisu', [], 1]]);

  const today = local(env.TZ_NAME, t).date;
  let made = 0;
  for (let i = 0; i < 9 && made < 3; i++) {
    const date = addDays(today, i), times = bookingTimes(env.TZ_NAME, date, t);
    if (!times.length) continue;
    const time = times[Math.max(0, times.length - 4 + made)]!, who = people[made]!, bid = crypto.randomUUID(), table = [4, 7, 1][made]!;
    stmts.push(db.prepare(`INSERT INTO bookings (id, scope, user_id, idempotency_key, table_id, date, time, guests, guest_name, phone, wishes, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(bid, scope, other(who[0]), `seed-${made}`, table, date, time, [3, 5, 2][made]!, who[1], who[2], made ? null : ru ? 'Нужен детский стул' : 'We need a high chair', made === 2 ? 'confirmed' : 'pending', t - 3600, t - 3600));
    for (const s of seatingSlots(time)) stmts.push(db.prepare('INSERT INTO booking_slots (scope, table_id, date, slot, booking_id) VALUES (?, ?, ?, ?, ?)').bind(scope, table, date, s, bid));
    made++;
  }
  await db.batch(stmts);
  const [guest, admin, kitchen] = await Promise.all([demoToken(env, id, 'guest'), demoToken(env, id, 'admin'), demoToken(env, id, 'kitchen')]);
  return { guest, admin, kitchen };
}

/** Раз в минуту удаляем демо старше суток. */
export async function cleanDemo(env: Env) {
  const old = `(SELECT scope FROM users WHERE scope <> '' AND created_at < unixepoch() - 86400 GROUP BY scope LIMIT 20)`;
  // пользователи последними: по ним вычисляется список
  await env.DB.batch(['booking_slots', 'bookings', 'orders', 'demo_dishes', 'users'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE scope IN ${old}`)));
}
