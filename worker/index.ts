import { Hono } from 'hono';
import type { Me } from '../shared/types';
import { allow, auth } from './auth';
import { flush, invoice, webhook } from './bot';
import { createBooking, freeTimes, moveBooking, myBookings, staffBookings } from './bookings';
import { cleanDemo, startDemo } from './demo';
import { body, Fail, now, str, type App, type Env } from './env';
import { loadMenu, price } from './menu';
import { createOrder, moveOrder, one, readOrders, testPay } from './orders';
import { service } from './time';

export const app = new Hono<App>();
app.onError((e, c) => {
  if (e instanceof Fail) return c.json({ error: e.code, ...e.extra }, e.status);
  console.error(e);
  return c.json({ error: 'server' }, 500);
});
app.use('/api/*', async (c, next) => { await next(); c.header('Cache-Control', 'no-store'); c.header('X-Content-Type-Options', 'nosniff'); });

app.post('/api/bot/webhook', webhook);
app.post('/api/demo', async c => c.json(await startDemo(c.env, c.req.query('lang') === 'en' ? 'en' : 'ru')));
app.get('/photo/:name', async c => {
  const name = c.req.param('name');
  const o = /^[\w-]+\.(webp|png|jpg)$/.test(name) ? await c.env.PHOTOS.get(name) : null;
  return o ? new Response(o.body, { headers: { 'content-type': name.endsWith('jpg') ? 'image/jpeg' : `image/${name.split('.')[1]}`, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } }) : c.notFound();
});

app.use('/api/*', auth);
// сообщения уходят сразу после ответа, минутный cron подбирает неотправленные
app.use('/api/*', async (c, next) => { await next(); if (c.req.method !== 'GET' && !c.get('actor').scope && c.res.ok) c.executionCtx.waitUntil(flush(c.env)); });

app.get('/api/me', c => {
  const a = c.get('actor');
  return c.json<Me>({ id: a.id, name: a.name, phone: a.phone, lang: a.lang, role: a.role, demo: !!a.scope, testPay: testPay(c.env, a), canMessage: a.canMessage, open: service(c.env.TZ_NAME, now(), !!a.scope) });
});
app.patch('/api/me', async c => {
  const a = c.get('actor'), b = await body(c.req.raw);
  if (b.lang === 'ru' || b.lang === 'en') await c.env.DB.prepare('UPDATE users SET lang = ? WHERE id = ?').bind(b.lang, a.id).run();
  if (b.canMessage === true && !a.scope) await c.env.DB.prepare('UPDATE users SET can_message = 1 WHERE id = ?').bind(a.id).run();
  return c.json({ ok: true });
});
app.get('/api/menu', async c => c.json(await loadMenu(c.env, c.get('actor').scope)));
app.post('/api/quote', async c => { const b = await body(c.req.raw); return c.json((await price(c.env, c.get('actor').scope, b.items, b.promo)).quote); });
app.get('/api/table/:token', async c => {
  const t = c.req.param('token'), demo = t === 'demo' && c.get('actor').scope; // в демо «сканирование» выдаёт стол 5
  const row = await c.env.DB.prepare(`SELECT id, qr_token token FROM tables WHERE active = 1 AND ${demo ? 'id = 5' : 'qr_token = ?'}`).bind(...(demo ? [] : [t])).first();
  if (!row) throw new Fail(404, 'table');
  return c.json(row);
});

app.get('/api/orders', async c => { const a = c.get('actor'); return c.json(await readOrders(c.env, 'user_id = ? AND scope = ?', [a.id, a.scope])); });
app.post('/api/orders', async c => { const r = await createOrder(c.env, c.get('actor'), c.req.raw); return c.json(r.order, r.replay ? 200 : 201); });
app.get('/api/orders/:id', async c => c.json(await one(c.env, c.get('actor'), Number(c.req.param('id')))));
app.post('/api/orders/:id/pay', async c => {
  const a = c.get('actor'), o = await one(c.env, a, Number(c.req.param('id')));
  if (o.payment !== 'test_card' || o.paid || o.status === 'cancelled') throw new Fail(409, 'payment');
  if (a.scope) { // демо: провайдер имитируется, денег нет
    await c.env.DB.prepare(`UPDATE orders SET payment_status = 'test_paid', updated_at = ? WHERE id = ?`).bind(now(), o.id).run();
    return c.json({ paid: true });
  }
  const link = await invoice(c.env, o, a.lang);
  if (!link) throw new Fail(503, 'payment');
  return c.json({ link });
});

app.get('/api/slots', async c => c.json(await freeTimes(c.env, c.get('actor'), c.req.query('date') ?? '', Number(c.req.query('guests')))));
app.get('/api/bookings', async c => c.json(await myBookings(c.env, c.get('actor'))));
app.post('/api/bookings', async c => { const r = await createBooking(c.env, c.get('actor'), c.req.raw); return c.json(r.booking, r.replay ? 200 : 201); });
app.post('/api/bookings/:id/cancel', async c => c.json(await moveBooking(c.env, c.get('actor'), c.req.param('id'), 'cancelled', true)));

const staff = new Hono<App>();
staff.use('*', allow('admin', 'kitchen'));
staff.get('/orders', async c => {
  const a = c.get('actor');
  return c.json(await readOrders(c.env, `scope = ? AND (status IN ('accepted','cooking','ready') OR updated_at > ?)`, [a.scope, now() - 12 * 3600], { limit: 100, hidePhone: a.role !== 'admin' }));
});
staff.post('/orders/:id/status', async c => c.json(await moveOrder(c.env, c.get('actor'), Number(c.req.param('id')), (await body(c.req.raw)).status)));
staff.use('*', allow('admin')); // всё ниже только администратору
staff.get('/bookings', async c => c.json(await staffBookings(c.env, c.get('actor'))));
staff.post('/bookings/:id/status', async c => c.json(await moveBooking(c.env, c.get('actor'), c.req.param('id'), (await body(c.req.raw)).status, false)));
staff.patch('/dishes/:id', async c => {
  const a = c.get('actor'), id = c.req.param('id'), b = await body(c.req.raw), db = c.env.DB;
  const p = b.price ?? null, s = b.stopped == null ? null : b.stopped ? 1 : 0;
  if (p !== null && (!Number.isInteger(p) || p < 1000 || p > 1_000_000)) throw new Fail(422, 'price');
  if (!(await db.prepare('SELECT 1 FROM dishes WHERE id = ?').bind(id).first())) throw new Fail(404, 'dish');
  if (a.scope) await db.prepare(`INSERT INTO demo_dishes (scope, dish_id, price, stopped) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO UPDATE SET price = coalesce(?3, price), stopped = coalesce(?4, stopped)`).bind(a.scope, id, p, s).run();
  else await db.prepare('UPDATE dishes SET price = coalesce(?, price), stopped = coalesce(?, stopped), updated_at = ? WHERE id = ?').bind(p, s, now(), id).run();
  return c.json({ ok: true });
});
staff.put('/dishes/:id/photo', async c => {
  const id = c.req.param('id'), db = c.env.DB;
  if (c.get('actor').scope) throw new Fail(403, 'demo_photo');
  const old = await db.prepare('SELECT photo_key FROM dishes WHERE id = ?').bind(id).first<{ photo_key: string | null }>();
  if (!old) throw new Fail(404, 'dish');
  const data = new Uint8Array(await c.req.arrayBuffer()), tag = (a: number) => String.fromCharCode(...data.slice(a, a + 4));
  if (data.length > 2_000_000) throw new Fail(413, 'too_large');
  // тип по содержимому, не по заголовку. PNG и JPEG нужны: Safari не умеет сохранять WebP
  const ext = tag(0) === 'RIFF' && tag(8) === 'WEBP' ? 'webp' : tag(0) === '\x89PNG' ? 'png' : tag(0).startsWith('\xff\xd8\xff') ? 'jpg' : null;
  if (!ext) throw new Fail(422, 'photo');
  const name = `${id}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  await c.env.PHOTOS.put(name, data);
  await db.prepare('UPDATE dishes SET photo_key = ?, updated_at = ? WHERE id = ?').bind(`r2:${name}`, now(), id).run();
  if (old.photo_key?.startsWith('r2:')) await c.env.PHOTOS.delete(old.photo_key.slice(3));
  return c.json({ photo: `/photo/${name}` });
});
staff.use('*', async (c, next) => { if (c.get('actor').scope) throw new Fail(403, 'demo_team'); await next(); });
staff.get('/team', async c => c.json((await c.env.DB.prepare('SELECT s.user_id id, s.role, u.name FROM staff s LEFT JOIN users u ON u.id = s.user_id WHERE s.active = 1 ORDER BY s.role, s.user_id').all()).results));
staff.put('/team/:id', async c => {
  const id = Number(c.req.param('id')), role = str((await body(c.req.raw)).role, 10);
  if (!Number.isSafeInteger(id) || id <= 0 || !['admin', 'kitchen', 'none'].includes(role)) throw new Fail(422, 'team');
  if (id === c.get('actor').id) throw new Fail(409, 'self'); // нельзя случайно лишить доступа себя
  if (role === 'none') await c.env.DB.prepare('DELETE FROM staff WHERE user_id = ?').bind(id).run();
  else await c.env.DB.prepare('INSERT INTO staff (user_id, role) VALUES (?1, ?2) ON CONFLICT (user_id) DO UPDATE SET role = ?2, active = 1').bind(id, role).run();
  return c.json({ ok: true });
});
staff.get('/tables', async c => {
  const { BOT_USERNAME: bot, APP_NAME: name } = c.env;
  return c.json((await c.env.DB.prepare('SELECT id, seats, qr_token FROM tables WHERE active = 1 ORDER BY id').all<any>()).results.map(t => ({ id: t.id, seats: t.seats, link: bot ? `https://t.me/${bot}/${name}?startapp=t_${t.qr_token}` : null })));
});
app.route('/api/staff', staff);
app.all('/api/*', () => { throw new Fail(404, 'route'); });

export default {
  fetch: app.fetch,
  scheduled: (_e, env, ctx) => { ctx.waitUntil(Promise.all([flush(env), cleanDemo(env)])); },
} satisfies ExportedHandler<Env>;
