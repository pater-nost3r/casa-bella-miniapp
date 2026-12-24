import type { Context } from 'hono';
import { now, type App, type Env } from './env';

const api = (env: Env, method: string, payload: object) =>
  fetch(`${env.TG_API ?? "https://api.telegram.org"}/bot${env.BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json() as Promise<{ ok: boolean; result?: any; error_code?: number; description?: string; parameters?: { retry_after?: number } }>);

const money = (n: number) => `${String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0₸`;
const day = (d: string, lang: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const TXT = {
  ru: {
    order: { accepted: 'принят. Напишем, когда кухня начнёт готовить.', cooking: 'готовится.', ready: 'готов. Можно забирать.', readyTable: 'готов. Несём к столу.', done: 'выдан. Приятного аппетита!', cancelled: 'отменён рестораном.' },
    booking: { pending: 'Заявку на стол получили. Подтвердим здесь же.', confirmed: 'Стол подтверждён.', declined: 'На это время посадить не сможем. Выберите другое.', cancelled: 'Бронь отменена.' },
    n: 'Заказ', guests: 'гостей', open: 'Открыть заказ', openBooking: 'Мои брони', app: 'Открыть меню', table: 'стол',
    hello: 'Casa Bella, итальянский ресторан и кафе. Здесь можно заказать еду или забронировать стол, а статус придёт сообщением.\n\nКонцепт, бренд вымышленный.',
  },
  en: {
    order: { accepted: 'accepted. We will write when the kitchen starts.', cooking: 'is cooking.', ready: 'is ready to collect.', readyTable: 'is ready and on its way to your table.', done: 'handed over. Buon appetito!', cancelled: 'was cancelled by the restaurant.' },
    booking: { pending: 'We have your table request and will confirm it here.', confirmed: 'Your table is confirmed.', declined: 'We cannot seat you at that time. Please pick another.', cancelled: 'The booking is cancelled.' },
    n: 'Order', guests: 'guests', open: 'Open the order', openBooking: 'My bookings', app: 'Open the menu', table: 'table',
    hello: 'Casa Bella, an Italian restaurant and café. Order food or reserve a table here, and we will message you the status.\n\nConcept, fictional brand.',
  },
} as const;
const button = (env: Env, text: string, query = '') => ({ inline_keyboard: [[{ text, web_app: { url: `${env.APP_URL}/${query}` } }]] });

/** Текст собирается в момент отправки из текущих данных. null: сообщать уже не о чем. */
export async function render(env: Env, p: any, lang: 'ru' | 'en'): Promise<{ text: string; reply_markup: object } | null> {
  const s = TXT[lang];
  if (p.t === 'order' || p.t === 'order_new') {
    const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(p.id).first<any>();
    if (!o) return null;
    if (p.t === 'order') { const st = p.status === 'ready' && o.kind === 'table' ? 'readyTable' : p.status; return { text: `${s.n} ${o.id} ${s.order[st as 'accepted']}`, reply_markup: button(env, s.open, `?order=${o.id}`) }; }
    const items = (await env.DB.prepare('SELECT name_ru, qty FROM order_items WHERE order_id = ?').bind(p.id).all<any>()).results;
    // телефона в сообщении нет: его видит только администратор в панели
    return { text: `Новый заказ ${o.id}, ${o.kind === 'table' ? `стол ${o.table_id}` : 'самовывоз'}\n${items.map(i => `${i.qty} × ${i.name_ru}`).join('\n')}\nИтого ${money(o.total)}`, reply_markup: button(env, 'Открыть панель', 'staff') };
  }
  const b = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(p.id).first<any>();
  if (!b) return null;
  const line = (l: 'ru' | 'en') => `${day(b.date, l)}, ${b.time}, ${TXT[l].guests}: ${b.guests}`;
  if (p.t === 'booking') return { text: `${s.booking[p.status as 'pending']}\n${line(lang)}`, reply_markup: button(env, s.openBooking, '?bookings=1') };
  return { text: `${p.t === 'booking_new' ? 'Новая бронь' : 'Гость отменил бронь'}\n${line('ru')}, стол ${b.table_id}`, reply_markup: button(env, 'Открыть панель', 'staff?tab=bookings') };
}

/** Отправка очереди. Строка захватывается на минуту, поэтому параллельные запуски не шлют одно и то же дважды. */
export async function flush(env: Env) {
  if (!env.BOT_TOKEN) return;
  const t = now();
  const jobs = await env.DB.prepare(`UPDATE outbox SET locked_until = ?1 + 60, attempts = attempts + 1 WHERE id IN
    (SELECT id FROM outbox WHERE sent_at IS NULL AND locked_until < ?1 AND attempts < 6 ORDER BY id LIMIT 25) RETURNING *`).bind(t).all<any>();
  for (const j of jobs.results.sort((a, b) => a.id - b.id)) {
    try {
      const lang = (await env.DB.prepare('SELECT lang FROM users WHERE id = ?').bind(j.chat_id).first<'ru' | 'en'>('lang')) ?? 'ru';
      const msg = await render(env, JSON.parse(j.payload), lang);
      const r = msg ? await api(env, 'sendMessage', { chat_id: j.chat_id, ...msg }) : { ok: true };
      if (r.ok) await env.DB.prepare('UPDATE outbox SET sent_at = ? WHERE id = ?').bind(now(), j.id).run();
      else if ('error_code' in r && (r.error_code === 403 || r.error_code === 400)) { // бот заблокирован или чат не начат
        await env.DB.batch([env.DB.prepare('UPDATE outbox SET attempts = 99 WHERE id = ?').bind(j.id), ...(r.error_code === 403 ? [env.DB.prepare('UPDATE users SET can_message = 0 WHERE id = ?').bind(j.chat_id)] : [])]);
        console.warn('telegram', r.error_code, r.description);
      } else if ('parameters' in r && r.parameters?.retry_after) await env.DB.prepare('UPDATE outbox SET locked_until = ? WHERE id = ?').bind(now() + r.parameters.retry_after, j.id).run();
    } catch (e) { console.error('outbox', j.id, String((e as Error).message).replaceAll(env.BOT_TOKEN, '***')); }
  }
}

const same = async (a: string, b: string) => {
  const h = async (x: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return x.reduce((n, v, i) => n | (v ^ y[i]!), 0) === 0;
};

export async function webhook(c: Context<App>) {
  const env = c.env;
  if (!env.WEBHOOK_SECRET || !(await same(c.req.header('X-Telegram-Bot-Api-Secret-Token') ?? '', env.WEBHOOK_SECRET))) return c.json({ error: 'forbidden' }, 403);
  const u = await c.req.json<any>(), m = u.message;
  if (u.pre_checkout_query) {
    const q = u.pre_checkout_query, id = Number(String(q.invoice_payload).replace('order:', ''));
    const o = await env.DB.prepare(`SELECT * FROM orders WHERE id = ? AND user_id = ? AND scope = '' AND payment = 'test_card' AND payment_status = 'pending' AND status <> 'cancelled'`).bind(id, q.from.id).first<any>();
    const ok = !!o && q.currency === 'KZT' && q.total_amount === o.total * 100;
    await api(env, 'answerPreCheckoutQuery', { pre_checkout_query_id: q.id, ok, ...(ok ? {} : { error_message: 'Счёт устарел. Откройте заказ ещё раз.' }) });
  } else if (m?.successful_payment) {
    const p = m.successful_payment;
    await env.DB.prepare(`UPDATE orders SET payment_status = 'test_paid', updated_at = ? WHERE id = ? AND user_id = ? AND total * 100 = ?`).bind(now(), Number(String(p.invoice_payload).replace('order:', '')), m.from.id, p.total_amount).run();
  } else if (u.my_chat_member?.chat?.type === 'private') {
    const on = ['member', 'administrator'].includes(u.my_chat_member.new_chat_member?.status) ? 1 : 0;
    await env.DB.prepare('UPDATE users SET can_message = ? WHERE id = ?').bind(on, u.my_chat_member.from.id).run();
  } else if (m?.chat?.type === 'private' && m.from) {
    const lang = m.from.language_code === 'en' ? 'en' : 'ru', name = [m.from.first_name, m.from.last_name].filter(Boolean).join(' ').slice(0, 60) || 'Guest';
    const row = await env.DB.prepare(`INSERT INTO users (id, name, lang, can_message, created_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT (id) DO UPDATE SET can_message = 1 RETURNING lang`).bind(m.from.id, name, lang, now()).first<{ lang: 'ru' | 'en' }>();
    const s = TXT[row!.lang];
    if (/^\/id\b/.test(m.text ?? '')) await api(env, 'sendMessage', { chat_id: m.chat.id, text: String(m.from.id) });
    else await api(env, 'sendMessage', { chat_id: m.chat.id, text: s.hello, reply_markup: button(env, s.app) });
  }
  return c.json({ ok: true });
}

export async function invoice(env: Env, o: { id: number; total: number }, lang: 'ru' | 'en'): Promise<string | null> {
  const token = env.PAYMENT_TEST_TOKEN ?? '';
  if (!/:TEST:/.test(token)) return null; // боевой токен провайдера сюда не пройдёт
  const r = await api(env, 'createInvoiceLink', { title: `Casa Bella, ${TXT[lang].n.toLowerCase()} ${o.id}`, description: lang === 'ru' ? 'Тестовый платёж, деньги не списываются' : 'Test payment, no money is taken', payload: `order:${o.id}`, provider_token: token, currency: 'KZT', prices: [{ label: 'Casa Bella', amount: o.total * 100 }] });
  return r.ok ? r.result : null;
}
