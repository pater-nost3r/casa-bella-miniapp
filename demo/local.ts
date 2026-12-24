// @ts-nocheck Демо без сервера: тот же код Worker и та же схема базы работают внутри страницы.
import schema from '../migrations/0001_init.sql?raw';
import seed from '../migrations/0002_seed.sql?raw';
import { useTransport } from '../src/lib/api';
import { app } from '../worker/index';
import { openD1 } from './d1';

const env = { DB: await openD1(schema, seed), PHOTOS: { get: async () => null }, DEMO_ENABLED: '1', ADMIN_IDS: '', INIT_DATA_TTL: '86400', TZ_NAME: 'Asia/Almaty', APP_URL: '', BOT_USERNAME: '', APP_NAME: '', SESSION_SECRET: crypto.randomUUID() };
useTransport(async r => app.fetch(r, env, { waitUntil() {}, passThroughOnException() {} }), p => '.' + p);
await import('../src/main');
