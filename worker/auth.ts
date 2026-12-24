import type { Context, Next } from 'hono';
import { Fail, now, type Actor, type App, type Env } from './env';
import type { Role } from '../shared/types';

const enc = new TextEncoder();
const hex = (s: string) => (/^[0-9a-f]{64}$/i.test(s) ? Uint8Array.from(s.match(/../g)!, x => parseInt(x, 16)) : null);
const toHex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const hmacKey = (raw: BufferSource) => crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export interface TgUser { id: number; first_name?: string; last_name?: string; language_code?: string; allows_write_to_pm?: boolean }

/** Проверка initData по правилам Telegram: подпись, затем срок. initDataUnsafe сервер не принимает вовсе. */
export async function checkInitData(raw: string, botToken: string, ttl: number, at = now()): Promise<TgUser> {
  if (!raw || raw.length > 8192) throw new Fail(401, 'init_data');
  const p = new URLSearchParams(raw), sign = hex(p.get('hash') ?? '');
  const keys = [...p.keys()];
  if (!sign || new Set(keys).size !== keys.length) throw new Fail(401, 'init_data');
  p.delete('hash');
  const text = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = await crypto.subtle.sign('HMAC', await hmacKey(enc.encode('WebAppData')), enc.encode(botToken));
  // subtle.verify сравнивает за постоянное время
  if (!(await crypto.subtle.verify('HMAC', await hmacKey(secret), sign, enc.encode(text)))) throw new Fail(401, 'init_data');
  const date = Number(p.get('auth_date'));
  if (!Number.isInteger(date) || date > at + 60) throw new Fail(401, 'init_data');
  if (at - date > ttl) throw new Fail(401, 'expired');
  let user: TgUser;
  try { user = JSON.parse(p.get('user') ?? ''); } catch { throw new Fail(401, 'init_data'); }
  if (!Number.isSafeInteger(user?.id) || user.id <= 0) throw new Fail(401, 'init_data');
  return user;
}

const DEMO_TTL = 6 * 3600;
const demoKey = (env: Env) => { if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 16) throw new Fail(503, 'not_configured'); return hmacKey(enc.encode(env.SESSION_SECRET)); };
export async function demoToken(env: Env, id: number, role: Role): Promise<string> {
  const head = `${id}.${role}.${now() + DEMO_TTL}`;
  return `${head}.${toHex(await crypto.subtle.sign('HMAC', await demoKey(env), enc.encode(head)))}`;
}
async function readDemo(env: Env, token: string): Promise<{ id: number; role: Role }> {
  const m = /^((-\d{1,16})\.(guest|admin|kitchen)\.(\d{10}))\.([0-9a-f]{64})$/.exec(token);
  if (env.DEMO_ENABLED !== '1' || !m) throw new Fail(401, 'demo');
  if (!(await crypto.subtle.verify('HMAC', await demoKey(env), hex(m[5]!)!, enc.encode(m[1]!)))) throw new Fail(401, 'demo');
  if (Number(m[4]) < now()) throw new Fail(401, 'demo');
  return { id: Number(m[2]), role: m[3] as Role };
}

const adminIds = (env: Env) => env.ADMIN_IDS.split(',').map(x => Number(x.trim())).filter(x => Number.isSafeInteger(x) && x > 0);

export async function auth(c: Context<App>, next: Next) {
  const env = c.env, [kind, value = ''] = (c.req.header('Authorization') ?? '').split(/ (.*)/s);
  let actor: Actor;
  if (kind === 'tma') {
    if (!env.BOT_TOKEN) throw new Fail(503, 'not_configured');
    const u = await checkInitData(value, env.BOT_TOKEN, Number(env.INIT_DATA_TTL) || 86400);
    const name = [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 60) || 'Guest';
    const row = await env.DB.prepare(
      `INSERT INTO users (id, name, lang, can_message, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT (id) DO UPDATE SET can_message = max(can_message, excluded.can_message) RETURNING *`,
    ).bind(u.id, name, u.language_code === 'en' ? 'en' : 'ru', u.allows_write_to_pm ? 1 : 0, now()).first<any>();
    let role = await env.DB.prepare('SELECT role FROM staff WHERE user_id = ? AND active = 1').bind(u.id).first<Role>('role');
    if (adminIds(env).includes(u.id) && role !== 'admin') {
      await env.DB.prepare(`INSERT INTO staff (user_id, role) VALUES (?, 'admin') ON CONFLICT (user_id) DO UPDATE SET role = 'admin', active = 1`).bind(u.id).run();
      role = 'admin';
    }
    actor = { id: u.id, scope: '', role: role ?? 'guest', name: row.name, phone: row.phone, lang: row.lang, canMessage: !!row.can_message };
  } else if (kind === 'demo') {
    const d = await readDemo(env, value);
    const row = await env.DB.prepare(`SELECT * FROM users WHERE id = ? AND scope <> ''`).bind(d.id).first<any>();
    if (!row) throw new Fail(401, 'demo');
    actor = { id: d.id, scope: row.scope, role: d.role, name: row.name, phone: row.phone, lang: row.lang, canMessage: false };
  } else throw new Fail(401, 'init_data');
  c.set('actor', actor);
  await next();
}
export const allow = (...roles: Role[]) => async (c: Context<App>, next: Next) => {
  if (!roles.includes(c.get('actor').role)) throw new Fail(403, 'role');
  await next();
};
