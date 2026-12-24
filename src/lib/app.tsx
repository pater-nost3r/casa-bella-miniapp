import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CategoryDto, DishDto, Lang, Me, Quote } from '../../shared/types';
import { ApiError, client, type Call } from './api';
import { STR, type Str } from './i18n';
import { inTelegram, startParam, tableToken } from './tg';

export interface Line { id: string; dish: string; options: string[]; qty: number; comment: string }
export type Net = 'loading' | 'ok' | 'offline' | 'error' | 'auth';
interface Table { id: number; token: string }
export const newKey = () => crypto.randomUUID();

const NS = inTelegram ? 'cb:tg:' : 'cb:web:';
export function load<V>(k: string, or: V): V { try { return JSON.parse(localStorage.getItem(NS + k) ?? 'null') ?? or; } catch { return or; } }
export function store(k: string, v: unknown) { try { v == null ? localStorage.removeItem(NS + k) : localStorage.setItem(NS + k, JSON.stringify(v)); } catch { /* приватный режим: работаем без сохранения */ } }
function useStored<V>(k: string, or: V) { const [v, set] = useState<V>(() => load(k, or)); useEffect(() => store(k, v), [k, v]); return [v, set] as const; }

interface Ctx {
  api: Call; s: Str; lang: Lang; setLang: (l: Lang) => void; dark: boolean;
  me: Me | null; refreshMe: () => Promise<void>; menu: CategoryDto[]; dish: (id: string) => DishDto | undefined; net: Net; reload: () => void;
  lines: Line[]; put: (l: Omit<Line, 'id'>, id?: string) => string; change: (id: string, by: number) => void; setLines: (l: Line[]) => void; count: number; estimate: number;
  promo: string; setPromo: (c: string) => void; quote: Quote | null; quoting: boolean; setQuote: (q: Quote | null) => void;
  table: Table | null; setTable: (t: Table | null) => void;
}
const C = createContext<Ctx>(null!);
export const useApp = () => useContext(C);
export const items = (lines: Line[]) => lines.map(({ dish, options, qty, comment }) => ({ dish, options, qty, comment }));

export function Provider({ children, lang, setLang, dark }: { children: ReactNode; lang: Lang; setLang: (l: Lang) => void; dark: boolean }) {
  const lref = useRef(lang); lref.current = lang;
  const api = useMemo(() => client('guest', () => lref.current), []);
  const [me, setMe] = useState<Me | null>(null), [menu, setMenu] = useState<CategoryDto[]>(() => load('menu', []));
  const [net, setNet] = useState<Net>(() => (load<CategoryDto[]>('menu', []).length ? 'ok' : 'loading'));
  const [lines, setLines] = useStored<Line[]>('lines', []), [promo, setPromo] = useStored('promo', ''), [table, setTable] = useStored<Table | null>('table', null);
  const [quote, setQuote] = useState<Quote | null>(null), [quoting, setQuoting] = useState(false);

  const refreshMe = useCallback(async () => { setMe(await api<Me>('/api/me')); }, [api]);
  const reload = useCallback(async () => {
    try {
      const [m, u] = await Promise.all([api<CategoryDto[]>('/api/menu'), api<Me>('/api/me')]);
      setMenu(m); store('menu', m); setMe(u); setNet('ok');
    } catch (e) {
      const code = (e as ApiError).status === 401 ? 'auth' : null;
      setNet(code ?? (load<CategoryDto[]>('menu', []).length ? 'offline' : 'error'));
    }
  }, [api]);
  useEffect(() => { reload(); const f = () => reload(), g = () => setNet(n => (n === 'ok' ? 'offline' : n)); addEventListener('online', f); addEventListener('offline', g); return () => { removeEventListener('online', f); removeEventListener('offline', g); }; }, [reload]);
  useEffect(() => { if (net !== 'offline') return; const t = setInterval(reload, 8000); return () => clearInterval(t); }, [net, reload]);
  useEffect(() => { // меню и стоп-лист обновляются, пока приложение открыто
    const t = setInterval(() => { if (!document.hidden && net === 'ok') reload(); }, 45_000); return () => clearInterval(t);
  }, [net, reload]);
  useEffect(() => { // стол из QR-кода
    const t = tableToken(startParam()); if (t) api<Table>(`/api/table/${t}`).then(setTable).catch(() => {});
  }, [api, setTable]);
  useEffect(() => { // язык из профиля Telegram, если гость ещё не выбирал сам
    if (me && inTelegram && !load('lang', '')) setLang(me.lang);
  }, [me?.id]); // eslint-disable-line

  // счёт всегда считает сервер, здесь только запрос с небольшой задержкой
  const ask = JSON.stringify([items(lines), promo]);
  useEffect(() => {
    if (!lines.length) { setQuote(null); setQuoting(false); return; }
    let live = true; setQuoting(true);
    const t = setTimeout(() => api<Quote>('/api/quote', { items: items(lines), promo: promo || null }).then(q => { if (live) setQuote(q); }).catch(e => { if (live && (e as ApiError).code === 'offline') setNet('offline'); }).finally(() => live && setQuoting(false)), 200);
    return () => { live = false; clearTimeout(t); };
  }, [ask, net === 'ok', menu, api]); // eslint-disable-line

  const v = useMemo<Ctx>(() => {
    const all = new Map(menu.flatMap(c => c.dishes).map(d => [d.id, d]));
    const sameLine = (a: Omit<Line, 'id'>, b: Omit<Line, 'id'>) => a.dish === b.dish && a.comment === b.comment && [...a.options].sort().join() === [...b.options].sort().join();
    return {
      api, s: STR[lang], lang, dark, me, refreshMe, menu, net, reload, lines, setLines, promo, setPromo, quote, quoting, setQuote, table, setTable, dish: id => all.get(id),
      setLang: l => { store('lang', l); setLang(l); api('/api/me', { lang: l }, 'PATCH').catch(() => {}); },
      put: (l, id) => {
        const twin = lines.find(x => x.id !== id && sameLine(x, l)), nid = twin?.id ?? id ?? newKey();
        const rest = id && twin ? lines.filter(x => x.id !== id) : lines;
        setLines(twin ? rest.map(x => (x.id === nid ? { ...x, qty: Math.min(20, x.qty + l.qty) } : x)) : id ? rest.map(x => (x.id === id ? { ...l, id } : x)) : [...rest, { ...l, id: nid }]);
        return nid;
      },
      change: (id, by) => setLines(lines.flatMap(l => (l.id !== id ? [l] : l.qty + by > 0 ? [{ ...l, qty: Math.min(20, l.qty + by) }] : []))),
      count: lines.reduce((n, l) => n + l.qty, 0),
      // предварительная сумма для кнопки в меню: из цен, которые прислал сервер
      estimate: lines.reduce((n, l) => { const d = all.get(l.dish); return d && !d.stopped ? n + l.qty * (d.price + d.options.reduce((k, o) => k + (l.options.includes(o.id) ? o.delta : 0), 0)) : n; }, 0),
    };
  }, [api, lang, dark, me, refreshMe, menu, net, reload, lines, setLines, promo, setPromo, quote, quoting, table, setTable, setLang]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

/** Опрос сервера, пока вкладка на виду. */
export function usePoll(f: () => Promise<unknown>, ms: number, on = true) {
  const ref = useRef(f); ref.current = f;
  useEffect(() => {
    if (!on) return;
    let t = 0, live = true;
    const tick = async () => { if (!document.hidden) await ref.current().catch(() => {}); if (live) t = window.setTimeout(tick, ms); };
    tick();
    const wake = () => { if (!document.hidden) { clearTimeout(t); tick(); } };
    document.addEventListener('visibilitychange', wake);
    return () => { live = false; clearTimeout(t); document.removeEventListener('visibilitychange', wake); };
  }, [ms, on]);
}
