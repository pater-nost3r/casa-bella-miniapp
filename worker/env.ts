import type { Lang, Role } from '../shared/types';

export interface Env {
  DB: D1Database; PHOTOS: R2Bucket; ASSETS: Fetcher;
  APP_URL: string; BOT_USERNAME: string; APP_NAME: string; ADMIN_IDS: string; DEMO_ENABLED: string; INIT_DATA_TTL: string; TZ_NAME: string;
  BOT_TOKEN?: string; WEBHOOK_SECRET?: string; SESSION_SECRET?: string; PAYMENT_TEST_TOKEN?: string;
  /** Только для тестов: адрес заглушки Bot API */ TG_API?: string;
}
export interface Actor { id: number; scope: string; role: Role; name: string; phone: string | null; lang: Lang; canMessage: boolean }
export type App = { Bindings: Env; Variables: { actor: Actor } };

/** Ошибка с кодом: текст на нужном языке показывает приложение. */
export class Fail extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 503, public code: string, public extra: Record<string, unknown> = {}) { super(code); }
}
export const now = () => Math.floor(Date.now() / 1000);
export const isUnique = (e: unknown) => /UNIQUE constraint failed/i.test(String((e as Error)?.message ?? e));

export async function body(req: Request): Promise<Record<string, any>> {
  const text = await req.text();
  if (text.length > 20_000) throw new Fail(413, 'too_large');
  try { const v = JSON.parse(text); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* ниже */ }
  throw new Fail(400, 'bad_json');
}
export function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max) : '';
}
export function key(v: unknown): string {
  if (typeof v !== 'string' || !/^[\w-]{16,64}$/.test(v)) throw new Fail(400, 'bad_key');
  return v;
}
export function guestName(v: unknown): string { const s = str(v, 60); if (s.length < 2) throw new Fail(422, 'name'); return s; }
export function phone(v: unknown): string {
  let d = str(v, 30).replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  if (d.length < 11 || d.length > 15) throw new Fail(422, 'phone');
  return '+' + d;
}
