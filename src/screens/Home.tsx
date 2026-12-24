import { useState } from 'react';
import type { BookingDto, OrderDto } from '../../shared/types';
import { useApp, usePoll } from '../lib/app';
import { clock, dayName, openState } from '../lib/i18n';
import { photoUrl } from '../lib/api';
import { Icon } from '../ui/icons';
import { useMain, useNav } from '../ui/nav';

export const STEPS = ['accepted', 'cooking', 'ready', 'done'] as const;
export const live = (o: OrderDto) => o.status !== 'done' && o.status !== 'cancelled';

export function Home() {
  const { s, lang, setLang, api, me, table } = useApp(), { go } = useNav();
  const [order, setOrder] = useState<OrderDto | null>(null), [booking, setBooking] = useState<BookingDto | null>(null);
  useMain(null);
  usePoll(async () => {
    const [o, b] = await Promise.all([api<OrderDto[]>('/api/orders'), api<BookingDto[]>('/api/bookings')]);
    setOrder(o.find(live) ?? null);
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Almaty' }).format(new Date());
    setBooking(b.filter(x => (x.status === 'pending' || x.status === 'confirmed') && x.date >= day).at(-1) ?? null);
  }, 6000);
  const open = openState(s), step = order ? STEPS.indexOf(order.status as 'ready') : 0;
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-top">
          <span>{table ? s.tableN(table.id) : open.label}</span>
          <button type="button" className="ghost" onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')} aria-label={s.langSwitch}>{lang === 'ru' ? 'EN' : 'RU'}</button>
          <button type="button" className="ghost" onClick={() => go({ n: 'profile' })} aria-label={s.profile}><Icon n="person" /></button>
        </div>
        <h1 className="sign">Casa Bella</h1>
        <img className="hero-plate" src={photoUrl('/img/tagliatelle.webp', true)} width="960" height="960" alt="" fetchPriority="high" />
        <p className="hero-line">{s.tagline}</p>
        <div className="hero-do">
          <button type="button" className="btn solid" onClick={() => go({ n: 'menu' })}>{s.order}</button>
          <button type="button" className="btn" onClick={() => go({ n: 'book' })}>{s.book}</button>
        </div>
      </section>
      {order && (
        <button type="button" className="now" onClick={() => go({ n: 'order', id: order.id })}>
          <span className="now-head"><b>{s.status[order.status]}</b><span>{order.table ? s.tableN(order.table) : order.readyAt ? s.pickupAt(clock(order.readyAt)) : s.pickup}</span></span>
          <span className="now-steps" aria-hidden="true">{STEPS.map((x, i) => <span key={x} data-on={i <= step || undefined} data-now={i === step || undefined}>{s.status[x]}</span>)}</span>
          <span className="now-foot">{s.orderN(order.id)}</span>
        </button>
      )}
      {booking && (
        <button type="button" className="now wine" onClick={() => go({ n: 'bookings' })}>
          <span className="now-head"><b>{s.tableFor(booking.guests)}</b><span>{dayName(booking.date, lang, { day: 'numeric', month: 'long' })}, {booking.time}</span></span>
          <span className="now-foot">{s.bStatus[booking.status]}</span>
        </button>
      )}
      <section className="find">
        <img src={photoUrl('/img/olive.webp', true)} width="1024" height="1024" alt="" loading="lazy" />
        <dl><div><dt>{s.hours}</dt><dd>{open.text}</dd></div><div><dt>{s.address}</dt><dd>Via dell’Ulivo 12</dd></div></dl>
        <p>{s.concept}{me?.demo && <><br />{s.demoNote}</>}</p>
      </section>
    </div>
  );
}
