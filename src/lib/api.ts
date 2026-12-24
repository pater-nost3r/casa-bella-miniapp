import type { Lang } from '../../shared/types';
import { inTelegram, tg } from './tg';

export class ApiError extends Error { constructor(public code: string, public status = 0, public data: any = {}) { super(code); } }
export type Send = (req: Request) => Promise<Response>;
/** Демо-сборка без сервера подменяет транспорт: тот же код Worker работает прямо в браузере. */
let send: Send = r => fetch(r);
let asset = (p: string) => p;
export const useTransport = (s: Send, a: (p: string) => string) => { send = s; asset = a; };
export const photoUrl = (p: string | null, big = false) => (p ? asset(p.startsWith('/img/') && !big ? p.replace('.webp', '-560.webp') : p) : undefined);

export type Role = 'guest' | 'admin' | 'kitchen';
let demo: Record<Role, string> | null = null, starting: Promise<unknown> | null = null;
const DEMO = 'cb:demo';
try { demo = JSON.parse(sessionStorage.getItem(DEMO) ?? 'null'); } catch { /* хранилище закрыто */ }

async function raw(path: string, method: string, auth: string | null, body?: unknown): Promise<any> {
  let r: Response;
  const h: Record<string, string> = {};
  if (auth) h.Authorization = auth;
  if (body !== undefined && !(body instanceof Blob)) h['content-type'] = 'application/json';
  try { r = await send(new Request(new URL(path, /^http/.test(location.origin) ? location.origin : 'https://demo.invalid'), { method, headers: h, body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body), signal: AbortSignal.timeout(15_000) })); } catch { throw new ApiError('offline'); }
  let data: any;
  try { data = await r.json(); } catch { throw new ApiError(r.ok ? 'offline' : 'server', r.status); }
  if (!r.ok) throw new ApiError(data.error ?? 'server', r.status, data);
  return data;
}
async function startDemo(lang: Lang) {
  starting ??= raw(`/api/demo?lang=${lang}`, 'POST', null).then(t => { demo = t; try { sessionStorage.setItem(DEMO, JSON.stringify(t)); } catch { /* не страшно */ } }).finally(() => { starting = null; });
  await starting;
}
/** Клиент API для одной роли. В Telegram роль определяет сервер по initData, в демо у каждой роли свой токен. */
export const client = (role: Role, lang: () => Lang) => async <R>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<R> => {
  if (inTelegram) return raw(path, method, `tma ${tg.initData}`, body);
  if (!demo) await startDemo(lang());
  const used = demo;
  try { return await raw(path, method, `demo ${demo![role]}`, body); } catch (e) {
    if (!(e instanceof ApiError) || e.code !== 'demo' || e.status !== 401) throw e;
    if (demo === used) demo = null; // соседний экран мог уже начать новую сессию
    if (!demo) await startDemo(lang()); // демо-сессия живёт 6 часов, затем начинается новая
    return raw(path, method, `demo ${demo![role]}`, body);
  }
};
export type Call = ReturnType<typeof client>;
