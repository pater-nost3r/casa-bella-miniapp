import { useState } from 'react';
import type { OrderDto } from '../../shared/types';
import { useApp, usePoll } from '../lib/app';
import { dayName, money, TZ } from '../lib/i18n';
import { inTelegram } from '../lib/tg';
import { useMain, useNav } from '../ui/nav';
import { live } from './Home';
import { useRepeat } from './Order';

export function Profile() {
  const { s, lang, setLang, api, me } = useApp(), { go, openPanel } = useNav(), repeat = useRepeat();
  const [list, setList] = useState<OrderDto[] | null>(null);
  usePoll(async () => setList(await api<OrderDto[]>('/api/orders')), 10_000);
  useMain(null);
  const day = (t: number) => dayName(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(t * 1000)), lang, { day: 'numeric', month: 'long' });
  return (
    <div className="pad">
      <h1>{me?.name ?? s.profile}</h1>
      {me?.phone && <p className="mut">{me.phone}</p>}
      <div className="line"><span>{s.language}</span><div className="seg small" role="group" aria-label={s.language}><button type="button" aria-pressed={lang === 'ru'} onClick={() => setLang('ru')}>Русский</button><button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button></div></div>
      <button type="button" className="line" onClick={() => go({ n: 'bookings' })}><span>{s.bookings}</span></button>
      {openPanel && (!inTelegram || (me && me.role !== 'guest')) && <button type="button" className="line" onClick={openPanel}><span>{s.panel}</span></button>}
      <h2 className="mt">{s.history}</h2>
      {!list ? <p className="mut" role="status">{s.loading}</p> : !list.length ? <><p><b>{s.noOrders}</b></p><p className="mut">{s.noOrdersText}</p></> : (
        <ul className="tickets">{list.map(o => (
          <li key={o.id}>
            <button type="button" className="past" onClick={() => go({ n: 'order', id: o.id })}><b>{day(o.createdAt)}</b><strong>{money(o.total, lang)}</strong><span>{o.items.map(i => (i.qty > 1 ? `${i.qty} × ` : '') + i.name[lang]).join(', ')}</span><small>{s.orderN(o.id)}, {s.status[o.status].toLowerCase()}</small></button>
            {!live(o) && <button type="button" className="link" onClick={() => repeat(o)}>{s.repeat}</button>}
          </li>))}</ul>
      )}
      <p className="mut mt">{s.concept}{me?.demo && `. ${s.demoNote}.`}</p>
    </div>
  );
}
