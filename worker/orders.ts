import type { OrderDto, OrderStatus } from '../shared/types';
import { body, Fail, guestName, isUnique, key, now, phone, str, type Actor, type Env } from './env';
import { price } from './menu';
import { service } from './time';

const NEXT: Partial<Record<OrderStatus, OrderStatus[]>> = { accepted: ['cooking', 'cancelled'], cooking: ['ready', 'cancelled'], ready: ['done', 'cancelled'] };

export async function readOrders(env: Env, where: string, args: unknown[], opts: { limit?: number; hidePhone?: boolean } = {}): Promise<OrderDto[]> {
  const pick = `SELECT id FROM orders WHERE ${where} ORDER BY id DESC LIMIT ${opts.limit ?? 30}`;
  const [o, i, e] = await env.DB.batch<any>([
    env.DB.prepare(`SELECT * FROM orders WHERE id IN (${pick}) ORDER BY id DESC`).bind(...args),
    env.DB.prepare(`SELECT * FROM order_items WHERE order_id IN (${pick}) ORDER BY id`).bind(...args),
    env.DB.prepare(`SELECT * FROM order_events WHERE order_id IN (${pick}) ORDER BY id`).bind(...args),
  ]);
  return o!.results.map((r: any): OrderDto => ({
    id: r.id, kind: r.kind, table: r.table_id, readyAt: r.ready_at, name: r.guest_name, ...(opts.hidePhone ? {} : { phone: r.phone }), comment: r.comment, status: r.status,
    subtotal: r.subtotal, discount: r.discount, total: r.total, promo: r.promo_code, payment: r.payment, paid: r.payment_status === 'test_paid', createdAt: r.created_at,
    items: i!.results.filter((x: any) => x.order_id === r.id).map((x: any) => ({ dish: x.dish_id, name: { ru: x.name_ru, en: x.name_en }, options: JSON.parse(x.options), qty: x.qty, unit: x.unit_price, comment: x.comment })),
    events: e!.results.filter((x: any) => x.order_id === r.id).map((x: any) => ({ status: x.status, at: x.created_at })),
  }));
}
export async function one(env: Env, a: Actor, id: number): Promise<OrderDto> {
  const [o] = Number.isSafeInteger(id) ? await readOrders(env, 'id = ? AND user_id = ? AND scope = ?', [id, a.id, a.scope]) : [];
  if (!o) throw new Fail(404, 'order');
  return o;
}

export async function createOrder(env: Env, a: Actor, req: Request): Promise<{ order: OrderDto; replay: boolean }> {
  const b = await body(req), k = key(b.key);
  const existing = async () => (await readOrders(env, 'user_id = ? AND idempotency_key = ?', [a.id, k]))[0];
  const before = await existing();
  if (before) return { order: before, replay: true };

  const name = guestName(b.name), tel = phone(b.phone), t = now(), s = service(env.TZ_NAME, t, !!a.scope);
  let table: number | null = null, readyAt: number | null = null;
  if (b.kind === 'table') {
    table = await env.DB.prepare('SELECT id FROM tables WHERE qr_token = ? AND active = 1').bind(str(b.table, 40)).first<number>('id');
    if (!table) throw new Fail(422, 'table');
    if (!s.now) throw new Fail(409, 'closed');
  } else if (b.kind === 'pickup') {
    if (b.readyAt == null) { if (!s.now) throw new Fail(409, 'closed'); }
    else if (s.pickup.includes(b.readyAt)) readyAt = b.readyAt;
    else throw new Fail(409, 'time_gone');
  } else throw new Fail(422, 'kind');
  if (b.payment !== 'on_receipt' && !(b.payment === 'test_card' && testPay(env, a))) throw new Fail(422, 'payment');

  const { quote, lines } = await price(env, a.scope, b.items, b.promo);
  if (!lines.length) throw new Fail(422, 'items');
  // цена или наличие изменились, пока гость оформлял: показываем новый счёт, а не списываем молча
  if (lines.some(l => l.problem) || quote.total !== b.expectedTotal || (b.promo && !quote.promo?.ok)) throw new Fail(409, 'changed', { quote });
  const recent = await env.DB.prepare('SELECT count(*) n FROM orders WHERE user_id = ? AND created_at > ?').bind(a.id, t - 3600).first<number>('n');
  if ((recent ?? 0) >= 10) throw new Fail(429, 'too_many');

  try {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO orders (scope, user_id, idempotency_key, kind, table_id, ready_at, guest_name, phone, comment, subtotal, discount, total, promo_code, payment, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(a.scope, a.id, k, b.kind, table, readyAt, name, tel, str(b.comment, 300) || null, quote.subtotal, quote.discount, quote.total, quote.promo?.code ?? null, b.payment, t, t),
      ...lines.map(l => env.DB.prepare(`INSERT INTO order_items (order_id, dish_id, name_ru, name_en, options, qty, unit_price, comment)
        SELECT id, ?, ?, ?, ?, ?, ?, ? FROM orders WHERE user_id = ? AND idempotency_key = ?`)
        .bind(l.dish, l.name.ru, l.name.en, JSON.stringify(l.options.map((n, i) => ({ id: l.optionIds[i], name: n }))), l.qty, l.unit, l.comment, a.id, k)),
      env.DB.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').bind(name, tel, a.id),
    ]);
  } catch (e) {
    if (!isUnique(e)) throw e; // второе нажатие пришло одновременно: отдаём уже созданный заказ
    const o = await existing();
    if (o) return { order: o, replay: true };
    throw e;
  }
  return { order: (await existing())!, replay: false };
}

export const testPay = (env: Env, a: Actor) => !!a.scope || /:TEST:/.test(env.PAYMENT_TEST_TOKEN ?? '');

/** Смена статуса строго по шагам. Повторное нажатие и гонка двух сотрудников безопасны. */
export async function moveOrder(env: Env, a: Actor, id: number, to: unknown): Promise<OrderDto> {
  const cur = await env.DB.prepare('SELECT status FROM orders WHERE id = ? AND scope = ?').bind(id, a.scope).first<OrderStatus>('status');
  if (!cur) throw new Fail(404, 'order');
  if (to === 'cancelled' && a.role !== 'admin') throw new Fail(403, 'role');
  if (cur !== to) {
    if (!NEXT[cur]?.includes(to as OrderStatus)) throw new Fail(409, 'status', { status: cur });
    const r = await env.DB.prepare('UPDATE orders SET status = ?, updated_by = ?, updated_at = ? WHERE id = ? AND scope = ? AND status = ?').bind(to, a.id, now(), id, a.scope, cur).run();
    if (!r.meta.changes) {
      const real = await env.DB.prepare('SELECT status FROM orders WHERE id = ?').bind(id).first<OrderStatus>('status');
      if (real !== to) throw new Fail(409, 'status', { status: real });
    }
  }
  return (await readOrders(env, 'id = ? AND scope = ?', [id, a.scope], { hidePhone: a.role !== 'admin' }))[0]!;
}
