// Подключает бота: webhook, кнопка меню, команды. Запуск: BOT_TOKEN=… WEBHOOK_SECRET=… APP_URL=https://… npm run bot:setup
const { BOT_TOKEN, WEBHOOK_SECRET, APP_URL } = process.env;
if (!BOT_TOKEN || !WEBHOOK_SECRET || !/^https:\/\/[^/]+$/.test(APP_URL ?? '')) { console.error('Нужны BOT_TOKEN, WEBHOOK_SECRET и APP_URL (https, без косой черты в конце).'); process.exit(1); }
const call = async (method: string, body: object) => {
  const r = (await (await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()) as { ok: boolean; description?: string; result?: any };
  console.log(r.ok ? 'ок ' : 'ОШИБКА', method, r.ok ? '' : r.description);
  if (!r.ok) process.exitCode = 1;
  return r.result;
};
await call('setWebhook', { url: `${APP_URL}/api/bot/webhook`, secret_token: WEBHOOK_SECRET, allowed_updates: ['message', 'my_chat_member', 'pre_checkout_query'] });
await call('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Меню', web_app: { url: `${APP_URL}/` } } });
await call('setMyCommands', { commands: [{ command: 'start', description: 'Открыть меню' }, { command: 'id', description: 'Мой Telegram ID (для сотрудников)' }] });
await call('setMyCommands', { language_code: 'en', commands: [{ command: 'start', description: 'Open the menu' }, { command: 'id', description: 'My Telegram ID (for staff)' }] });
const me = await call('getMe', {});
if (me) console.log(`Бот @${me.username}. Впишите это имя в BOT_USERNAME в wrangler.jsonc.`);
export {};
