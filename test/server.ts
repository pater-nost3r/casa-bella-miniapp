// Поднимает настоящий Worker (workerd + D1 + R2) в отдельной папке состояния и заглушку Bot API.
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const BOT = '123456:TEST-TOKEN', HOOK = 'hook-secret-for-tests', PORT = 8799, TG = 8798, ADMIN = 900;
export const base = `http://127.0.0.1:${PORT}`;
export const sent: { method: string; body: any }[] = [];
let proc: ChildProcess, tg: ReturnType<typeof createServer>, dir = '';

export function sql(q: string): any[] {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'casa-bella', '--local', '--persist-to', dir, '--json', '--command', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out.slice(out.indexOf('[')))[0].results;
}
export async function start() {
  dir = mkdtempSync(join(tmpdir(), 'casa-'));
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'casa-bella', '--local', '--persist-to', dir], { stdio: 'pipe', env: { ...process.env, CI: '1' } });
  tg = createServer((req, res) => { let b = ''; req.on('data', x => (b += x)); req.on('end', () => { const method = req.url!.split('/').pop()!; sent.push({ method, body: JSON.parse(b) }); res.end(JSON.stringify({ ok: true, result: method === 'createInvoiceLink' ? 'https://t.me/$inv' : true })); }); }).listen(TG);
  const vars = { BOT_TOKEN: BOT, WEBHOOK_SECRET: HOOK, SESSION_SECRET: 'session-secret-for-tests', ADMIN_IDS: String(ADMIN), TG_API: `http://127.0.0.1:${TG}`, PAYMENT_TEST_TOKEN: '1:TEST:2', APP_URL: 'https://app.test' };
  proc = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--persist-to', dir, '--show-interactive-dev-session=false', ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { stdio: 'pipe', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  let log = ''; proc.stdout!.on('data', x => (log += x)); proc.stderr!.on('data', x => (log += x));
  for (let i = 0; i < 120; i++) { try { if ((await fetch(`${base}/api/me`)).status === 401) return; } catch { /* ещё не поднялся */ } await new Promise(r => setTimeout(r, 250)); }
  throw new Error('Worker не запустился:\n' + log.slice(-2000));
}
export function stop() { try { process.kill(-proc.pid!); } catch { /* уже остановлен */ } tg.close(); }

export function initData(id: number, o: { ago?: number; token?: string; name?: string; pm?: boolean } = {}) {
  const p: Record<string, string> = { auth_date: String(Math.floor(Date.now() / 1000) - (o.ago ?? 0)), query_id: 'AAA', user: JSON.stringify({ id, first_name: o.name ?? `User${id}`, language_code: 'ru', allows_write_to_pm: o.pm ?? true }), signature: 'x' };
  const text = Object.entries(p).map(([k, v]) => `${k}=${v}`).sort().join('\n');
  p.hash = createHmac('sha256', createHmac('sha256', 'WebAppData').update(o.token ?? BOT).digest()).update(text).digest('hex');
  return new URLSearchParams(p).toString();
}
export async function call(auth: string, path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  const r = await fetch(base + path, { method, headers: { Authorization: auth, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: (await r.json()) as any };
}
