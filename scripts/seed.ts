// Собирает migrations/0002_seed.sql из shared/menu.ts: npm run seed
import { writeFileSync } from 'node:fs';
import { MENU, OPTIONS } from '../shared/menu.ts';
const q = (v: unknown) => (v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const row = (t: string, cols: string, v: unknown[]) => `INSERT INTO ${t} (${cols}) VALUES (${v.map(q).join(', ')});`;
const out = ['-- Файл собран командой npm run seed из shared/menu.ts. Правьте меню там или в панели.'];
MENU.forEach((c, i) => {
  out.push(row('categories', 'id, sort, name_ru, name_en', [c.id, i, c.name.ru, c.name.en]));
  c.dishes.forEach((d, k) => {
    out.push(row('dishes', 'id, category_id, sort, name_ru, name_en, about_ru, about_en, word, contents_ru, contents_en, allergens, price, photo_key, ceramic, featured, stopped, updated_at',
      [d.id, c.id, k, d.name.ru, d.name.en, d.about?.ru, d.about?.en, d.word, d.contents.ru, d.contents.en, JSON.stringify(d.allergens), d.price, d.photo, d.ceramic, d.word ? 1 : 0, d.stopped ? 1 : 0, 0]));
    const o = OPTIONS[d.id];
    for (const kind of ['size', 'extra'] as const) for (const [id, ru, en, delta, def] of o?.[kind] ?? [])
      out.push(row('dish_options', 'id, dish_id, kind, name_ru, name_en, price_delta, is_default', [`${d.id}.${id}`, d.id, kind, ru, en, delta, def ? 1 : 0]));
  });
});
[2, 2, 2, 4, 4, 4, 6, 10].forEach((seats, i) => out.push(`INSERT INTO tables (id, seats, qr_token) VALUES (${i + 1}, ${seats}, lower(hex(randomblob(8))));`));
out.push(row('promo_codes', 'code, percent, min_total', ['BENVENUTI', 10, 5000]));
writeFileSync('migrations/0002_seed.sql', out.join('\n') + '\n');
console.log(out.length, 'строк');
