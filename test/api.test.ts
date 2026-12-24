import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, base, call, HOOK, initData, sent, sql, start, stop } from './server';

const tma = (id: number, o = {}) => `tma ${initData(id, o)}`;
const K = () => crypto.randomUUID();
let demo: { guest: string; admin: string; kitchen: string };
const D = (r: 'guest' | 'admin' | 'kitchen') => `demo ${demo[r]}`;
const items = [{ dish: 'tagliatelle', options: ['tagliatelle.regular'], qty: 1 }, { dish: 'tiramisu', options: [], qty: 2 }]; // 5900 + 6400
const order = (x = {}) => ({ key: K(), kind: 'pickup', readyAt: null, name: 'Анна', phone: '8 700 123 45 67', payment: 'on_receipt', items, promo: null, expectedTotal: 12300, ...x });
const wait = async (f: () => boolean) => { for (let i = 0; i < 40 && !f(); i++) await new Promise(r => setTimeout(r, 100)); };
let day = '';

beforeAll(async () => {
  await start();
  demo = (await (await fetch(`${base}/api/demo`, { method: 'POST' })).json()) as any;
  for (let i = 3; !day; i++) { const d = new Date(Date.now() + i * 864e5).toISOString().slice(0, 10); if (new Date(d).getUTCDay() === 5) day = d; } // пятница: открыто весь день
}, 90_000);
afterAll(stop);

describe('initData', () => {
  it('принимает настоящий', async () => { const r = await call(tma(1), '/api/me'); expect(r.status).toBe(200); expect(r.body.id).toBe(1); expect(r.body.role).toBe('guest'); });
  it('отклоняет чужой токен, правку данных, просрочку, будущее, пустоту', async () => {
    const good = initData(1);
    const bad = [initData(1, { token: '1:other' }), good.replace('User1', 'Admin'), good.replace(/%22id%22%3A1/, `%22id%22%3A${ADMIN}`), initData(1, { ago: 90000 }), initData(1, { ago: -600 }), good.replace(/hash=\w+/, 'hash='), good + '&user=%7B%22id%22%3A900%7D', ''];
    for (const x of bad) expect((await call(`tma ${x}`, '/api/me')).status, x).toBe(401);
    expect((await call('', '/api/me')).status).toBe(401);
    expect((await call(`demo ${demo.guest.replace('.guest.', '.admin.')}`, '/api/staff/orders')).status).toBe(401);
  });
});

describe('деньги', () => {
  it('цену от клиента игнорирует, итог считает сам', async () => {
    const q = await call(D('guest'), '/api/quote', { items: [{ dish: 'pizza', options: ['pizza.25', 'pizza.chilli'], qty: 2, price: 1, unit: 1 }], promo: 'benvenuti' });
    expect(q.body).toMatchObject({ subtotal: 7000, discount: 700, total: 6300, promo: { ok: true, percent: 10 } });
  });
  it('поддельный итог не проходит и возвращает верный счёт', async () => {
    const r = await call(D('guest'), '/api/orders', order({ expectedTotal: 1 }));
    expect(r.status).toBe(409); expect(r.body).toMatchObject({ error: 'changed', quote: { total: 12300 } });
  });
  it('стоп-лист, чужие добавки, отрицательное количество', async () => {
    const q = await call(D('guest'), '/api/quote', { items: [{ dish: 'vongole', options: ['vongole.regular'], qty: 1 }, { dish: 'pizza', options: ['pizza.33', 'tagliatelle.large'], qty: 1 }, { dish: 'pizza', options: [], qty: 1 }] });
    expect(q.body.lines.map((l: any) => l.problem)).toEqual(['stopped', 'gone', 'gone']); expect(q.body.total).toBe(0);
    for (const qty of [-1, 0, 1.5, 21, '1']) expect((await call(D('guest'), '/api/quote', { items: [{ dish: 'pizza', options: ['pizza.33'], qty }] })).status).toBe(422);
    expect((await call(D('guest'), '/api/quote', { items, promo: 'FREE' })).body.promo).toMatchObject({ ok: false, reason: 'unknown' });
    expect((await call(D('guest'), '/api/quote', { items: [items[1]].map(x => ({ ...x, qty: 1 })), promo: 'BENVENUTI' })).body).toMatchObject({ discount: 0, promo: { ok: false, reason: 'min' } });
  });
});

describe('заказ', () => {
  it('10 одновременных нажатий создают один заказ', async () => {
    const o = order(), rs = await Promise.all(Array.from({ length: 10 }, () => call(D('guest'), '/api/orders', o)));
    expect(new Set(rs.map(r => r.body.id)).size).toBe(1);
    expect(rs.filter(r => r.status === 201)).toHaveLength(1);
    expect(rs[0]!.body.items).toHaveLength(2); expect(rs[0]!.body.phone).toBe('+77001234567');
  });
  it('проходит принят → готовится → готов → выдан, шаги нельзя перепрыгнуть', async () => {
    const o = (await call(D('guest'), '/api/orders', order())).body, move = (s: string, r: 'admin' | 'kitchen' | 'guest' = 'kitchen') => call(D(r), `/api/staff/orders/${o.id}/status`, { status: s });
    expect((await move('cooking', 'guest')).status).toBe(403);
    expect((await move('done')).status).toBe(409);
    expect((await Promise.all([move('cooking'), move('cooking')])).map(r => r.status)).toEqual([200, 200]);
    await move('ready'); expect((await move('done')).body.status).toBe('done');
    expect((await move('cooking')).status).toBe(409);
    const final = (await call(D('guest'), `/api/orders/${o.id}`)).body;
    expect(final.events.map((e: any) => e.status)).toEqual(['accepted', 'cooking', 'ready', 'done']);
  });
  it('кухня не получает телефоны и не может отменять, менять меню, видеть брони', async () => {
    const k = await call(D('kitchen'), '/api/staff/orders');
    expect(k.body.length).toBeGreaterThan(2); expect(JSON.stringify(k.body)).not.toMatch(/phone|\+77/);
    expect((await call(D('admin'), '/api/staff/orders')).body[0].phone).toMatch(/^\+7/);
    const id = k.body.find((x: any) => x.status === 'accepted').id;
    expect((await call(D('kitchen'), `/api/staff/orders/${id}/status`, { status: 'cancelled' })).status).toBe(403);
    expect((await call(D('kitchen'), '/api/staff/bookings')).status).toBe(403);
    expect((await call(D('kitchen'), '/api/staff/dishes/pizza', { price: 1000 }, 'PATCH')).status).toBe(403);
    expect(JSON.stringify((await call(D('kitchen'), `/api/staff/orders/${id}/status`, { status: 'cooking' })).body)).not.toMatch(/phone|\+77/);
  });
  it('за стол только по токену из QR', async () => {
    expect((await call(D('guest'), '/api/orders', order({ kind: 'table', table: '5' }))).status).toBe(422);
    const t = (await call(D('guest'), '/api/table/demo')).body;
    expect((await call(D('guest'), '/api/orders', order({ kind: 'table', table: t.token }))).body.table).toBe(5);
  });
  it('чужой заказ не виден, телефон и время проверяются', async () => {
    const o = (await call(D('guest'), '/api/orders', order({ readyAt: (await call(D('guest'), '/api/me')).body.open.pickup[0] }))).body;
    expect(o.readyAt).toBeGreaterThan(0);
    expect((await call(tma(2), `/api/orders/${o.id}`)).status).toBe(404);
    expect((await call(D('guest'), '/api/orders', order({ phone: '123' }))).body.error).toBe('phone');
    expect((await call(D('guest'), '/api/orders', order({ readyAt: 12345 }))).body.error).toBe('time_gone');
  });
});

describe('бронь', () => {
  const booking = (x = {}) => ({ key: K(), date: day, time: '19:00', guests: 8, name: 'Анна', phone: '+77001234567', ...x });
  it('последний стол достаётся одному из 12 одновременных гостей', async () => { // на 8 гостей подходит один стол
    const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => call(tma(100 + i), '/api/bookings', booking())));
    expect(rs.filter(r => r.status === 201)).toHaveLength(1);
    expect(rs.filter(r => r.status === 409 && r.body.error === 'no_table')).toHaveLength(11);
    expect((await call(tma(150), '/api/bookings', booking({ time: '20:30' }))).body.error).toBe('no_table'); // пересечение
    const slots = (await call(tma(150), `/api/slots?date=${day}&guests=8`)).body;
    expect(slots.find((s: any) => s.time === '19:00').free).toBe(false); expect(slots.find((s: any) => s.time === '21:00').free).toBe(true);
    const won = rs.findIndex(r => r.status === 201);
    expect((await call(tma(150), `/api/bookings/${rs[won]!.body.id}/cancel`, {})).status).toBe(404); // чужую отменить нельзя
    expect((await call(tma(100 + won), `/api/bookings/${rs[won]!.body.id}/cancel`, {})).body.status).toBe('cancelled');
    expect((await call(tma(150), '/api/bookings', booking())).status).toBe(201); // после отмены стол свободен
    expect(sql(`SELECT count(*) n FROM booking_slots WHERE scope = '' AND date = '${day}' AND table_id = 8`)[0].n).toBe(4);
  });
  it('повтор с тем же ключом и второе время тем же гостем', async () => {
    const b = booking({ guests: 2 }), rs = await Promise.all([1, 2, 3, 4].map(() => call(tma(300), '/api/bookings', b)));
    expect(new Set(rs.map(r => r.body.id)).size).toBe(1);
    expect((await call(tma(300), '/api/bookings', booking({ guests: 2, time: '19:30' }))).body.error).toBe('already_booked');
    const two = await Promise.all([1, 2, 3].map(() => call(tma(301), '/api/bookings', booking({ guests: 2 }))));
    expect(two.filter(r => r.status === 201)).toHaveLength(1);
  });
  it('понедельник, прошлое, 31 февраля', async () => {
    const mon = new Date(Date.parse(day) + 3 * 864e5).toISOString().slice(0, 10);
    expect((await call(tma(300), '/api/bookings', booking({ date: mon }))).body.error).toBe('time_gone');
    expect((await call(tma(300), '/api/bookings', booking({ date: '2020-01-03' }))).body.error).toBe('time_gone');
    expect((await call(tma(300), '/api/bookings', booking({ date: '2027-02-31' }))).status).toBe(422);
  });
  it('демо не занимает настоящие столы', async () => {
    expect((await call(D('guest'), '/api/bookings', booking())).status).toBe(201);
    const list = (await call(tma(ADMIN), '/api/staff/bookings')).body;
    expect(list.filter((b: any) => b.status === 'pending').every((b: any) => !b.id.startsWith('d_'))).toBe(true);
    expect(sql(`SELECT count(DISTINCT scope) n FROM booking_slots WHERE date = '${day}' AND table_id = 8`)[0].n).toBe(2);
  });
});

describe('панель и бот', () => {
  it('правки меню в демо не трогают настоящее меню', async () => {
    await call(D('admin'), '/api/staff/dishes/pizza', { price: 9900, stopped: true }, 'PATCH');
    const find = async (a: string) => (await call(a, '/api/menu')).body.flatMap((c: any) => c.dishes).find((d: any) => d.id === 'pizza');
    expect(await find(D('guest'))).toMatchObject({ price: 9900, stopped: true });
    expect(await find(tma(1))).toMatchObject({ price: 4200, stopped: false });
    for (const p of [0, -5, 1.5, 'x']) expect((await call(D('admin'), '/api/staff/dishes/pizza', { price: p }, 'PATCH')).status).toBe(422);
  });
  it('роли меняет только администратор, фото проверяется по содержимому', async () => {
    expect((await call(tma(1), '/api/staff/team/1', { role: 'admin' }, 'PUT')).status).toBe(403);
    expect((await call(tma(ADMIN), '/api/staff/team/901', { role: 'kitchen' }, 'PUT')).status).toBe(200);
    expect((await call(tma(901), '/api/me')).body.role).toBe('kitchen');
    expect((await call(tma(ADMIN), `/api/staff/team/${ADMIN}`, { role: 'none' }, 'PUT')).status).toBe(409);
    const put = (body: BodyInit) => fetch(`${base}/api/staff/dishes/caponata/photo`, { method: 'PUT', headers: { Authorization: tma(ADMIN) }, body });
    expect((await put('<svg onload=alert(1)>')).status).toBe(422);
    const ok = await put(Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 '), Buffer.alloc(20)]));
    const url = ((await ok.json()) as any).photo, img = await fetch(base + url);
    expect(img.status).toBe(200); expect(img.headers.get('content-type')).toBe('image/webp');
  });
  it('webhook без секрета закрыт, /start отвечает кнопкой', async () => {
    const hook = (h: string, b: object) => fetch(`${base}/api/bot/webhook`, { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': h }, body: JSON.stringify(b) });
    expect((await hook('nope', {})).status).toBe(403);
    await hook(HOOK, { message: { text: '/start', chat: { id: 500, type: 'private' }, from: { id: 500, first_name: 'Лия', language_code: 'ru' } } });
    expect(sent.find(x => x.body.chat_id === 500)!.body.reply_markup.inline_keyboard[0][0].web_app.url).toBe('https://app.test/');
  });
  it('бронь: подтверждение приходит гостю один раз, ресторан узнаёт о новой', async () => {
    const b = (await call(tma(400), '/api/bookings', { key: K(), date: day, time: '13:00', guests: 2, name: 'Анна', phone: '+77001234567' })).body;
    await Promise.all([1, 2, 3].map(() => call(tma(ADMIN), `/api/staff/bookings/${b.id}/status`, { status: 'confirmed' })));
    const to = (id: number, t: string) => sent.filter(s => s.body.chat_id === id && s.body.text.includes(t));
    await wait(() => to(400, 'подтверждён').length > 0 && to(ADMIN, 'Новая бронь').length > 0);
    await new Promise(r => setTimeout(r, 300));
    expect(to(400, 'подтверждён')).toHaveLength(1); expect(to(400, 'Заявку')).toHaveLength(1);
  });
  it('настоящий заказ: сообщения гостю и ресторану, тестовый счёт, сверка суммы', async () => {
    const t = Math.floor(Date.now() / 1000); // вносим заказ прямо в базу, чтобы тест не зависел от часов работы
    sql(`INSERT INTO orders (user_id, idempotency_key, kind, guest_name, phone, subtotal, total, payment, created_at, updated_at) VALUES (400, 'real-order-key-0001', 'pickup', 'Анна', '+77001234567', 4200, 4200, 'test_card', ${t}, ${t})`);
    const o = (await call(tma(400), '/api/orders')).body[0];
    expect((await call(tma(400), `/api/orders/${o.id}/pay`, {})).body.link).toContain('t.me');
    const hook = (b: object) => fetch(`${base}/api/bot/webhook`, { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': HOOK }, body: JSON.stringify(b) });
    const pre = async (sum: number) => { await hook({ pre_checkout_query: { id: 'q', from: { id: 400 }, currency: 'KZT', total_amount: sum, invoice_payload: `order:${o.id}` } }); return sent.filter(x => x.method === 'answerPreCheckoutQuery').at(-1)!.body.ok; };
    expect(await pre(100)).toBe(false); expect(await pre(420000)).toBe(true);
    await hook({ message: { chat: { id: 400, type: 'private' }, from: { id: 400 }, successful_payment: { invoice_payload: `order:${o.id}`, total_amount: 420000, currency: 'KZT' } } });
    expect((await call(tma(400), `/api/orders/${o.id}`)).body.paid).toBe(true);
    await call(tma(901), `/api/staff/orders/${o.id}/status`, { status: 'cooking' });
    const got = (id: number, s: string) => sent.some(x => x.body.chat_id === id && x.body.text?.includes(s));
    await wait(() => got(400, 'готовится') && got(901, 'Новый заказ'));
    expect(got(400, `Заказ ${o.id} готовится`)).toBe(true); expect(got(901, `Новый заказ ${o.id}`)).toBe(true);
    expect(sent.filter(x => x.body.chat_id === 901).every(x => !x.body.text.includes('+77'))).toBe(true);
  });
});
