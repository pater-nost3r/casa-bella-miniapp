import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BookingDto, CategoryDto, DishDto, OrderDto, OrderStatus } from '../../shared/types';
import { client, type ApiError, type Call } from '../lib/api';
import { load, store, useApp, usePoll } from '../lib/app';
import { clock, dayName, errText, money } from '../lib/i18n';
import { haptic, inTelegram, notice, tg } from '../lib/tg';
import { Plate } from '../ui/Plate';
import { ring, unlock } from './bell';
import { Tables, Team } from './Setup';

export type Tab = 'orders' | 'bookings' | 'menu' | 'tables' | 'team';
const COLS = ['accepted', 'cooking', 'ready'] as const;
const NEXT: Partial<Record<OrderStatus, OrderStatus>> = { accepted: 'cooking', cooking: 'ready', ready: 'done' };

export function Panel({ onGuest, tab: first = 'orders', visible = true }: { onGuest?: () => void; tab?: Tab; visible?: boolean }) {
  const { s, lang, me, reload } = useApp(), lref = useRef(lang); lref.current = lang;
  const [demoRole, setDemoRole] = useState<'admin' | 'kitchen'>('admin');
  const role = inTelegram ? (me?.role === 'admin' ? 'admin' : 'kitchen') : demoRole;
  const api = useMemo<Call>(() => client(role, () => lref.current), [role]);
  const [tab, setTab] = useState<Tab>(first), [say, setSay] = useState(''), timer = useRef(0);
  const [orders, setOrders] = useState<OrderDto[] | null>(null), [off, setOff] = useState(false);
  const [want, setWant] = useState(() => load('sound', 1)), [live, setLive] = useState(false), known = useRef<Set<number> | null>(null);
  const cur = role === 'admin' ? tab : 'orders';

  const toast = useCallback((t: string) => { setSay(t); clearTimeout(timer.current); timer.current = window.setTimeout(() => setSay(''), 3200); }, []);
  const fail = useCallback((e: unknown) => { notice('error'); toast(errText(s, (e as ApiError).code)); }, [s, toast]);
  const read = async () => {
    try {
      const list = await api<OrderDto[]>('/api/staff/orders');
      const fresh = known.current && list.some(o => o.status === 'accepted' && !known.current!.has(o.id));
      known.current = new Set(list.map(o => o.id));
      setOrders(list); setOff(false);
      if (fresh) { notice('warning'); if (want) ring(); }
    } catch { setOff(true); }
  };
  usePoll(read, 4000);
  useEffect(() => { read(); }, [api]); // eslint-disable-line
  useEffect(() => { // первое касание где угодно разрешает звук
    if (!want || live) return;
    const f = () => unlock().then(setLive);
    addEventListener('pointerup', f); addEventListener('keydown', f); return () => { removeEventListener('pointerup', f); removeEventListener('keydown', f); };
  }, [want, live]);
  const sound = async () => { const on = !(want && live); setWant(on ? 1 : 0); store('sound', on ? 1 : 0); if (on) { const ok = await unlock(); setLive(ok); if (ok) ring(); } };
  useEffect(() => { // «Назад» в Telegram возвращает к экрану гостя
    if (!tg || !onGuest || !visible) return;
    tg.MainButton.hide(); tg.BackButton.show(); tg.BackButton.onClick(onGuest); return () => tg.BackButton.offClick(onGuest);
  }, [onGuest, visible]);

  const move = async (o: OrderDto, to: OrderStatus) => {
    haptic('medium');
    try { const n = await api<OrderDto>(`/api/staff/orders/${o.id}/status`, { status: to }); setOrders(l => l?.map(x => (x.id === n.id ? n : x)) ?? null); } catch (e) { fail(e); read(); }
  };
  const tabs: Tab[] = role === 'admin' ? ['orders', 'bookings', 'menu', ...(me?.demo ?? !inTelegram ? [] : (['tables', 'team'] as Tab[]))] : ['orders'];
  const fresh = orders?.filter(o => o.status === 'accepted').length ?? 0;
  return (
    <div className="panel">
      <header className="p-head">
        <div className="p-top">
          <h1>{s.panel}</h1>
          <button type="button" className="p-sound" aria-pressed={!!want && live} onClick={sound}>{want && live ? s.p.soundOn : s.p.soundOff}</button>
          {onGuest && <button type="button" onClick={onGuest}>{s.p.toGuest}</button>}
        </div>
        {!inTelegram && <div className="p-role" role="group" aria-label={s.p.role}>{(['admin', 'kitchen'] as const).map(r => <button type="button" key={r} aria-pressed={demoRole === r} onClick={() => { known.current = null; setOrders(null); setDemoRole(r); }}>{s.p[r]}</button>)}</div>}
        {tabs.length > 1 && <nav>{tabs.map(t => <button type="button" key={t} aria-current={cur === t || undefined} onClick={() => setTab(t)}>{s.p[t]}{t === 'orders' && fresh > 0 && <i>{fresh}</i>}</button>)}</nav>}
      </header>
      {off && <p className="net" role="status">{s.err.offline}</p>}
      <main className="p-body">
        {cur === 'orders' && <Board orders={orders} admin={role === 'admin'} move={move} />}
        {cur === 'bookings' && <Books api={api} fail={fail} />}
        {cur === 'menu' && <Dishes api={api} fail={fail} toast={toast} onSaved={reload} />}
        {cur === 'tables' && <Tables api={api} />}
        {cur === 'team' && <Team api={api} fail={fail} />}
      </main>
      <p className={`toast ${say ? 'on' : ''}`} role="status">{say}</p>
    </div>
  );
}

function Board({ orders, admin, move }: { orders: OrderDto[] | null; admin: boolean; move: (o: OrderDto, to: OrderStatus) => Promise<void> }) {
  const { s, lang } = useApp(), [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 20_000); return () => clearInterval(t); }, []);
  if (!orders) return <p className="mut p-pad" role="status">{s.loading}</p>;
  const done = orders.filter(o => o.status === 'done' || o.status === 'cancelled');
  return (
    <>
      <div className="board">
        {COLS.map(c => { const list = orders.filter(o => o.status === c).sort((a, b) => a.id - b.id); return (
          <section key={c} data-col={c} aria-label={s.p.cols[c]}>
            <h2>{s.p.cols[c]}{list.length > 0 && <span>{list.length}</span>}</h2>
            {!list.length && <p className="mut">{s.p.empty[c]}</p>}
            {list.map(o => <Ticket key={o.id} o={o} admin={admin} move={move} />)}
          </section>); })}
      </div>
      {!admin && <p className="mut p-pad">{s.p.noPhone}</p>}
      {done.length > 0 && <details className="p-done"><summary>{s.p.done}: {done.length}</summary><ul>{done.map(o => <li key={o.id}><b>{s.orderN(o.id)}</b><span>{o.items.map(i => `${i.qty} × ${i.name[lang]}`).join(', ')}</span><span>{s.status[o.status]}, {clock(o.events.at(-1)?.at ?? o.createdAt)}</span></li>)}</ul></details>}
    </>
  );
}

function Ticket({ o, admin, move }: { o: OrderDto; admin: boolean; move: (o: OrderDto, to: OrderStatus) => Promise<void> }) {
  const { s, lang } = useApp(), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false);
  const go = async (to: OrderStatus) => { setBusy(true); setAsk(false); await move(o, to); setBusy(false); };
  const since = o.events.at(-1)?.at ?? o.createdAt;
  return (
    <article className="ticket" data-order={o.id}>
      <header><b>{o.table ? s.tableN(o.table) : o.readyAt ? clock(o.readyAt) : s.pickup}</b><span>{o.readyAt && !o.table ? s.pickup : ''}</span><time>{s.p.ago(Math.max(0, Math.floor((Date.now() / 1000 - since) / 60)))}</time></header>
      <ul>{o.items.map((i, k) => <li key={k}><b>{i.qty}</b><span>{i.name[lang]}{i.options.length > 0 && <small>{i.options.map(x => x.name[lang]).join(', ')}</small>}{i.comment && <em>{i.comment}</em>}</span></li>)}</ul>
      {o.comment && <p className="t-note">{o.comment}</p>}
      <p className="t-who"><span>{s.orderN(o.id)}, {o.name}</span>{admin && o.phone && <a href={`tel:${o.phone}`}>{o.phone}</a>}{admin && <span>{money(o.total, lang)}, {(o.paid ? s.paid : s.payOn).toLowerCase()}</span>}</p>
      {ask ? <div className="ask"><p>{s.p.sureOrder}</p><button type="button" className="btn solid" onClick={() => go('cancelled')}>{s.yes}</button><button type="button" className="btn" onClick={() => setAsk(false)}>{s.p.keep}</button></div>
        : <div className="t-do"><button type="button" className="btn solid" disabled={busy} onClick={() => go(NEXT[o.status]!)}>{s.p.next[o.status]}</button>{admin && <button type="button" className="link" disabled={busy} onClick={() => setAsk(true)}>{s.p.cancelOrder}</button>}</div>}
    </article>
  );
}

function Books({ api, fail }: { api: Call; fail: (e: unknown) => void }) {
  const { s, lang } = useApp(), [list, setList] = useState<BookingDto[] | null>(null), [busy, setBusy] = useState('');
  usePoll(async () => setList(await api<BookingDto[]>('/api/staff/bookings')), 5000);
  const set = async (b: BookingDto, status: string) => {
    haptic('medium'); setBusy(b.id);
    try { const n = await api<BookingDto>(`/api/staff/bookings/${b.id}/status`, { status }); setList(l => l?.map(x => (x.id === n.id ? n : x)) ?? null); } catch (e) { fail(e); }
    setBusy('');
  };
  if (!list) return <p className="mut p-pad" role="status">{s.loading}</p>;
  if (!list.length) return <p className="mut p-pad">{s.p.noBookings}</p>;
  return (
    <div className="p-pad books">{[...new Set(list.map(b => b.date))].map(d => (
      <section key={d}><h2>{dayName(d, lang)}</h2><ul>{list.filter(b => b.date === d).map(b => { const on = b.status === 'pending' || b.status === 'confirmed'; return (
        <li key={b.id} data-off={!on || undefined}>
          <b className="b-time">{b.time}</b>
          <div><p><b>{b.name}</b>, {s.p.guests(b.guests)}, {s.tableN(b.table).toLowerCase()}</p><a href={`tel:${b.phone}`}>{b.phone}</a>{b.wishes && <p className="t-note">{b.wishes}</p>}<p className="tag" data-s={b.status}>{s.bStatus[b.status]}</p></div>
          {on && <div className="b-do">{b.status === 'pending' && <button type="button" className="btn solid" disabled={busy === b.id} onClick={() => set(b, 'confirmed')}>{s.p.confirm}</button>}<button type="button" className={b.status === 'pending' ? 'btn' : 'link'} disabled={busy === b.id} onClick={() => set(b, 'declined')}>{s.p.decline}</button></div>}
        </li>); })}</ul></section>))}</div>
  );
}

/** Фото приводим к квадрату 960 px до отправки: телефонные снимки весят по 5–10 МБ. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file), side = Math.min(img.width, img.height), c = document.createElement('canvas');
  c.width = c.height = Math.min(960, side);
  const x = c.getContext('2d')!;
  x.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, c.width, c.height);
  const to = (t: string) => new Promise<Blob | null>(r => c.toBlob(r, t, 0.86));
  const webp = await to('image/webp');
  if (webp?.type === 'image/webp') return webp;
  x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#F5ECD8'; x.fillRect(0, 0, c.width, c.height);
  return (await to('image/jpeg'))!; // Safari не кодирует WebP
}

function Dishes({ api, fail, toast, onSaved }: { api: Call; fail: (e: unknown) => void; toast: (t: string) => void; onSaved: () => void }) {
  const { s, lang } = useApp(), [menu, setMenu] = useState<CategoryDto[] | null>(null);
  const read = useCallback(async () => { try { setMenu(await api<CategoryDto[]>('/api/menu')); } catch (e) { fail(e); } }, [api, fail]);
  useEffect(() => { read(); }, [read]);
  const patch = async (d: DishDto, b: { price?: number; stopped?: boolean }) => { try { await api(`/api/staff/dishes/${d.id}`, b, 'PATCH'); toast(s.p.saved); onSaved(); } catch (e) { fail(e); } await read(); };
  const photo = async (d: DishDto, f?: File) => {
    if (!f) return;
    try { let b: Blob; try { b = await shrink(f); } catch { throw { code: 'photo' }; } await api(`/api/staff/dishes/${d.id}/photo`, b, 'PUT'); toast(s.p.saved); onSaved(); await read(); } catch (e) { fail(e); }
  };
  if (!menu) return <p className="mut p-pad" role="status">{s.loading}</p>;
  return (
    <div className="p-pad dishes">{menu.map(c => (
      <section key={c.id}><h2>{c.name[lang]}</h2><ul>{c.dishes.map(d => (
        <li key={d.id} data-stop={d.stopped || undefined} data-edit={d.id}>
          <label className="d-photo"><Plate dish={d} /><input type="file" accept="image/*" className="sr" onChange={e => { photo(d, e.target.files?.[0]); e.target.value = ''; }} aria-label={`${s.p.photo}: ${d.name[lang]}`} /><span>{s.p.photoLabel}</span></label>
          <b>{d.name[lang]}</b>
          <label className="d-price"><span className="sr">{s.p.price}: {d.name[lang]}</span><input key={d.price} type="text" inputMode="numeric" defaultValue={d.price} maxLength={7} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            onBlur={e => { const v = Number(e.target.value.replace(/\s/g, '')); if (v === d.price) return; if (Number.isInteger(v) && v >= 1000) patch(d, { price: v }); else { e.target.value = String(d.price); fail({ code: 'price' }); } }} /><span aria-hidden="true">₸</span></label>
          <button type="button" className="d-stop" aria-pressed={d.stopped} onClick={() => { haptic(); patch(d, { stopped: !d.stopped }); }}><span className="sr">{d.name[lang]}: </span>{s.p.stop}</button>
        </li>))}</ul></section>))}</div>
  );
}
