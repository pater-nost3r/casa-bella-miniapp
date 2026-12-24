import type { CategoryDto, DishDto, Quote, QuoteLine } from '../shared/types';
import { Fail, str, type Env } from './env';

const photoUrl = (k: string | null) => (!k ? null : k.startsWith('r2:') ? `/photo/${k.slice(3)}` : `/img/${k}.webp`);

export async function loadMenu(env: Env, scope: string): Promise<CategoryDto[]> {
  const [cats, dishes, opts] = await env.DB.batch<any>([
    env.DB.prepare('SELECT * FROM categories ORDER BY sort'),
    env.DB.prepare(`SELECT d.*, coalesce(o.price, d.price) price, coalesce(o.stopped, d.stopped) stopped
      FROM dishes d LEFT JOIN demo_dishes o ON o.dish_id = d.id AND o.scope = ? AND o.scope <> '' ORDER BY d.sort`).bind(scope),
    env.DB.prepare('SELECT * FROM dish_options WHERE stopped = 0 ORDER BY rowid'),
  ]);
  const list = dishes!.results.map((d: any): DishDto & { cat: string } => ({
    cat: d.category_id, id: d.id, name: { ru: d.name_ru, en: d.name_en }, about: d.about_ru ? { ru: d.about_ru, en: d.about_en } : null, word: d.word,
    contents: { ru: d.contents_ru, en: d.contents_en }, allergens: JSON.parse(d.allergens), price: d.price, photo: photoUrl(d.photo_key), ceramic: d.ceramic,
    featured: !!d.featured, stopped: !!d.stopped,
    options: opts!.results.filter((o: any) => o.dish_id === d.id).map((o: any) => ({ id: o.id, kind: o.kind, name: { ru: o.name_ru, en: o.name_en }, delta: o.price_delta, def: !!o.is_default })),
  }));
  return cats!.results.map((c: any) => ({ id: c.id, name: { ru: c.name_ru, en: c.name_en }, dishes: list.filter(d => d.cat === c.id).map(({ cat: _, ...d }) => d) }));
}

export interface PricedLine extends QuoteLine { dish: string; optionIds: string[]; comment: string | null }

/** Единственное место, где считаются деньги. От клиента берутся только id, количество и комментарий. */
export async function price(env: Env, scope: string, rawItems: unknown, rawPromo: unknown): Promise<{ quote: Quote; lines: PricedLine[] }> {
  if (!Array.isArray(rawItems) || rawItems.length > 40) throw new Fail(422, 'items');
  const all = new Map((await loadMenu(env, scope)).flatMap(c => c.dishes).map(d => [d.id, d]));
  const lines = rawItems.map((raw, index): PricedLine => {
    const qty = raw?.qty, id = str(raw?.dish, 40), ids = Array.isArray(raw?.options) ? [...new Set<string>(raw.options.map((x: unknown) => str(x, 60)))] : [];
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw new Fail(422, 'items');
    const d = all.get(id), base = { index, dish: id, optionIds: ids, qty, comment: str(raw?.comment, 200) || null };
    if (!d) return { ...base, name: { ru: id, en: id }, options: [], unit: 0, sum: 0, problem: 'gone' };
    const picked = ids.map(x => d.options.find(o => o.id === x));
    const sizes = d.options.filter(o => o.kind === 'size'), chosen = picked.filter(o => o?.kind === 'size');
    // размер обязателен ровно один, чужие или снятые добавки не принимаются
    const wrong = picked.some(o => !o) || (sizes.length ? chosen.length !== 1 : chosen.length > 0);
    const unit = d.price + picked.reduce((n, o) => n + (o?.delta ?? 0), 0);
    return { ...base, name: d.name, options: picked.filter(o => !!o).map(o => o!.name), unit, sum: wrong || d.stopped ? 0 : unit * qty, problem: wrong ? 'gone' : d.stopped ? 'stopped' : null };
  });
  const subtotal = lines.reduce((n, l) => n + l.sum, 0), code = str(rawPromo, 30).toUpperCase();
  let promo: Quote['promo'] = null, discount = 0;
  if (code) {
    const p = await env.DB.prepare('SELECT * FROM promo_codes WHERE code = ? AND active = 1 AND (expires_at IS NULL OR expires_at > unixepoch())').bind(code).first<any>();
    if (!p) promo = { code, percent: 0, ok: false, reason: 'unknown', min: 0 };
    else if (subtotal < p.min_total) promo = { code: p.code, percent: p.percent, ok: false, reason: 'min', min: p.min_total };
    else { promo = { code: p.code, percent: p.percent, ok: true, reason: null, min: p.min_total }; discount = Math.floor((subtotal * p.percent) / 100); }
  }
  return { lines, quote: { lines: lines.map(({ dish: _d, optionIds: _o, comment: _c, ...l }) => l), subtotal, discount, total: subtotal - discount, promo } };
}
