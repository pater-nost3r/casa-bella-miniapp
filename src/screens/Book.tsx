import { useEffect, useMemo, useRef, useState } from 'react';
import type { BookingDto } from '../../shared/types';
import type { ApiError } from '../lib/api';
import { load, newKey, store, useApp, usePoll } from '../lib/app';
import { closedOn, contactError, dayName, errText, today } from '../lib/i18n';
import { haptic, notice } from '../lib/tg';
import { useMain, useNav } from '../ui/nav';
import { Field, Stepper } from '../ui/parts';
import { RoundTable } from '../ui/Table';

const plus = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export function Book() {
  const { s, lang, api, me, net } = useApp(), { reset } = useNav();
  const saved = useRef(load('guest', { name: '', phone: '' })).current;
  const days = useMemo(() => Array.from({ length: 61 }, (_, i) => plus(today(), i)), []);
  const [guests, setGuests] = useState(2), [date, setDate] = useState(''), [time, setTime] = useState(''), [slots, setSlots] = useState<{ time: string; free: boolean }[] | null>(null);
  const [name, setName] = useState(saved.name || me?.name || ''), [phone, setPhone] = useState(saved.phone || me?.phone || ''), [wishes, setWishes] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [tick, setTick] = useState(0), lock = useRef(false);
  useEffect(() => {
    if (!date) return;
    let on = true; setSlots(null);
    api<{ time: string; free: boolean }[]>(`/api/slots?date=${date}&guests=${guests}`).then(r => { if (!on) return; setSlots(r); setTime(t => (r.some(x => x.time === t && x.free) ? t : '')); }).catch(e => { if (on) { setSlots([]); setErr((e as ApiError).code); } });
    return () => { on = false; };
  }, [date, guests, tick, api]);
  useEffect(() => { if (me) { setName(n => n || me.name); setPhone(x => x || me.phone || ''); } }, [me?.id]); // eslint-disable-line -- профиль мог прийти позже формы
  useEffect(() => { if (err) document.querySelector('.pad [role=alert]')?.scrollIntoView({ block: 'center' }); }, [err]);
  const submit = async () => {
    if (lock.current) return;
    const wrong = contactError(name, phone);
    if (wrong) { setErr(wrong); notice('error'); return; }
    lock.current = true; setBusy(true); setErr(null);
    const key = load('bookKey', '') || newKey(); store('bookKey', key); store('guest', { name, phone });
    try {
      await api<BookingDto>('/api/bookings', { key, date, time, guests, name, phone, wishes });
      store('bookKey', null); notice('success'); reset([{ n: 'home' }, { n: 'bookings' }]);
    } catch (e) {
      const { code } = e as ApiError; notice('error'); setErr(code);
      if (code === 'no_table' || code === 'time_gone') { setTime(''); setTick(t => t + 1); }
    } finally { lock.current = false; setBusy(false); }
  };
  const off = net === 'offline';
  useMain({ text: off ? s.offlineBtn : date && time ? `${s.reserve}, ${dayName(date, lang, { day: 'numeric', month: 'short' })}, ${time}` : s.pickTime, busy, disabled: off || !date || !time, onClick: submit });
  const pick = (d: string) => { haptic(); setErr(null); setDate(d); };
  return (
    <div className="book">
      <section className="book-top">
        <h1>{s.book}</h1>
        <div><RoundTable guests={guests} /><div><b>{s.guests}</b><Stepper value={guests} min={1} max={10} onChange={setGuests} less={s.lessG} more={s.moreG} /><p>{s.guestsHint}</p></div></div>
      </section>
      <div className="pad form">
        <div><h2>{s.date}</h2>
          <div className="days" role="group" aria-label={s.date}>{days.map((d, i) => { const shut = closedOn(d); return (
            <button type="button" key={d} disabled={shut} aria-pressed={date === d} onClick={() => pick(d)} aria-label={dayName(d, lang) + (shut ? `, ${s.closed}` : '')}>
              <small>{dayName(d, lang, { weekday: 'short' })}</small><b>{Number(d.slice(8))}</b><small>{i === 0 || d.endsWith('-01') ? dayName(d, lang, { month: 'short' }) : ''}</small>
            </button>); })}</div>
        </div>
        <div><h2>{s.time}</h2>
          {!date ? <p className="mut">{s.pickDate}</p> : !slots ? <p className="mut" role="status">{s.loading}</p> : !slots.some(x => x.free) ? <p className="mut">{s.noTimes}</p>
            : <div className="times" role="group" aria-label={s.time}>{slots.map(x => <button type="button" key={x.time} disabled={!x.free} aria-pressed={time === x.time} aria-label={x.free ? x.time : `${x.time}, ${s.taken}`} onClick={() => { haptic(); setErr(null); setTime(x.time); }}>{x.time}</button>)}</div>}
        </div>
        {err && err !== 'name' && err !== 'phone' && <p className="alert" role="alert">{errText(s, err)}</p>}
        <Field id="b-name" label={s.name} autoComplete="name" maxLength={60} value={name} onChange={e => { setName(e.target.value); setErr(null); }} error={err === 'name' ? s.err.name : undefined} />
        <Field id="b-phone" label={s.phone} type="tel" inputMode="tel" autoComplete="tel" placeholder="+7 700 123 45 67" maxLength={24} value={phone} onChange={e => { setPhone(e.target.value); setErr(null); }} error={err === 'phone' ? s.err.phone : undefined} />
        <Field area id="b-wishes" label={s.wishes} hint={s.optional} placeholder={s.wishesHint} maxLength={300} value={wishes} onChange={e => setWishes(e.target.value)} />
      </div>
      <p className="sr" role="status">{busy ? s.sending : ''}</p>
    </div>
  );
}

export function Bookings() {
  const { s, lang, api, me } = useApp(), { go, say } = useNav();
  const [list, setList] = useState<BookingDto[] | null>(null), [ask, setAsk] = useState<string | null>(null);
  const read = async () => setList(await api<BookingDto[]>('/api/bookings'));
  usePoll(read, 6000);
  useMain({ text: s.book, onClick: () => go({ n: 'book' }) });
  const cancel = async (id: string) => { setAsk(null); try { await api(`/api/bookings/${id}/cancel`, {}); notice('success'); } catch (e) { say(errText(s, (e as ApiError).code)); } read().catch(() => {}); };
  if (list && !list.length) return <div className="state"><h1>{s.noBookings}</h1><p>{s.noBookingsText}</p></div>;
  return (
    <div className="pad">
      <h1>{s.bookings}</h1>
      {!list ? <p className="mut" role="status">{s.loading}</p> : <ul className="tickets">{list.map(b => { const on = (b.status === 'pending' || b.status === 'confirmed') && b.date >= today(); return (
        <li key={b.id} data-off={!on || undefined}>
          <h2>{dayName(b.date, lang)}, {b.time}</h2>
          <p>{s.tableFor(b.guests)}, {s.tableN(b.table).toLowerCase()}</p>{b.wishes && <p className="mut">{b.wishes}</p>}
          <p className="tag" data-s={b.status}>{s.bStatus[b.status]}</p>
          {on && (ask === b.id ? <div className="ask"><p>{s.sureCancel}</p><button type="button" className="btn solid" onClick={() => cancel(b.id)}>{s.yes}</button><button type="button" className="btn" onClick={() => setAsk(null)}>{s.no}</button></div> : <button type="button" className="link" onClick={() => setAsk(b.id)}>{s.cancel}</button>)}
        </li>); })}</ul>}
      {me?.demo && <p className="mut">{s.demoNote}</p>}
    </div>
  );
}
