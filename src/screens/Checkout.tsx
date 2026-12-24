import { useEffect, useRef, useState } from 'react';
import type { OrderDto, Payment } from '../../shared/types';
import type { ApiError } from '../lib/api';
import { items, load, newKey, store, useApp } from '../lib/app';
import { clock, contactError, errText, money } from '../lib/i18n';
import { inTelegram, notice, scanQr } from '../lib/tg';
import { useMain, useNav } from '../ui/nav';
import { Choice, Field } from '../ui/parts';

export function Checkout() {
  const { s, lang, api, me, refreshMe, lines, setLines, promo, setPromo, quote, setQuote, table, setTable, net, reload } = useApp(), { reset, say, back } = useNav();
  const saved = useRef(load('guest', { name: '', phone: '' })).current;
  const [kind, setKind] = useState<'pickup' | 'table'>(table ? 'table' : 'pickup'), [at, setAt] = useState('');
  const [name, setName] = useState(saved.name || me?.name || ''), [phone, setPhone] = useState(saved.phone || me?.phone || ''), [note, setNote] = useState('');
  const [pay, setPay] = useState<Payment>('on_receipt'), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const lock = useRef(false);
  const open = me?.open, off = net === 'offline';
  useEffect(() => { refreshMe().catch(() => {}); }, [refreshMe]); // свежие интервалы самовывоза
  useEffect(() => { if (kind === 'pickup' && open && !at) setAt(open.now ? 'asap' : String(open.pickup[0] ?? '')); }, [open, kind, at]);
  useEffect(() => { if (me) { setName(n => n || me.name); setPhone(x => x || me.phone || ''); } }, [me?.id]); // eslint-disable-line -- профиль мог прийти позже формы
  useEffect(() => { if (err) document.querySelector('.pad [role=alert]')?.scrollIntoView({ block: 'center' }); }, [err]);

  const scan = async () => {
    setErr(null);
    if (!inTelegram) { try { setTable(await api('/api/table/demo')); } catch (e) { setErr((e as ApiError).code); } return; }
    const t = await scanQr(s.scan);
    if (!t) return say(s.scanFail);
    try { setTable(await api(`/api/table/${t}`)); } catch { setErr('table'); }
  };
  const submit = async () => {
    if (lock.current || !quote) return; // второй тап до перерисовки
    const wrong = contactError(name, phone);
    if (wrong) { setErr(wrong); notice('error'); return; }
    lock.current = true; setBusy(true); setErr(null);
    // ключ живёт до ответа сервера: повтор после обрыва связи вернёт тот же заказ
    const key = load('orderKey', '') || newKey(); store('orderKey', key); store('guest', { name, phone });
    try {
      const o = await api<OrderDto>('/api/orders', { key, kind, table: kind === 'table' ? table?.token : undefined, readyAt: kind === 'table' || at === 'asap' ? null : Number(at), name, phone, comment: note, payment: pay, items: items(lines), promo: promo || null, expectedTotal: quote.total });
      store('orderKey', null); notice('success');
      if (o.total === quote.total) { setLines([]); setPromo(''); }
      reset([{ n: 'home' }, { n: 'order', id: o.id }]);
    } catch (e) {
      const { code, data } = e as ApiError;
      notice('error');
      if (code === 'changed') { setQuote(data.quote); reload(); if (data.quote.lines.some((l: any) => l.problem)) { say(s.err.changed!); back(); return; } }
      if (code === 'time_gone') { setAt(''); refreshMe().catch(() => {}); }
      if (code === 'table') setTable(null);
      setErr(code);
    } finally { lock.current = false; setBusy(false); }
  };
  const shut = kind === 'table' && !!open && !open.now;
  const ready = !!quote && lines.length > 0 && (kind === 'table' ? !!table && !shut : !!at);
  useMain({ text: busy ? s.sending : off ? s.offlineBtn : quote ? `${s.send}, ${money(quote.total, lang)}` : s.send, busy, disabled: !ready || off, onClick: submit });
  const own = err === 'name' || err === 'phone';
  return (
    <div className="pad form">
      <h1>{s.checkoutTitle}</h1>
      <div className="seg" role="group" aria-label={s.how}>
        <button type="button" aria-pressed={kind === 'pickup'} onClick={() => setKind('pickup')}>{s.pickup}</button>
        <button type="button" aria-pressed={kind === 'table'} onClick={() => setKind('table')}>{s.atTable}</button>
      </div>
      {kind === 'pickup' ? (
        <div className="field"><label htmlFor="at">{s.time}</label>
          <select id="at" value={at} onChange={e => setAt(e.target.value)}>{open?.now && <option value="asap">{s.asap}</option>}{open?.pickup.map(t => <option key={t} value={t}>{clock(t)}</option>)}{open && !open.now && !open.pickup.length && <option value="">{s.closedToday}</option>}</select></div>
      ) : table ? (
        <p className="table-on"><b>{s.tableN(table.id)}</b><button type="button" className="link" onClick={() => { setTable(null); }}>{s.otherTable}</button></p>
      ) : (
        <div className="scan"><button type="button" className="btn solid" onClick={scan}>{s.scan}</button><p>{s.scanHint}{!inTelegram && ` ${s.scanDemo}`}</p></div>
      )}
      {shut && <p className="alert" role="status">{s.err.closed}</p>}
      <Field id="name" label={s.name} autoComplete="name" maxLength={60} value={name} onChange={e => { setName(e.target.value); setErr(null); }} error={err === 'name' ? s.err.name : undefined} />
      <Field id="phone" label={s.phone} type="tel" inputMode="tel" autoComplete="tel" placeholder="+7 700 123 45 67" maxLength={24} value={phone} onChange={e => { setPhone(e.target.value); setErr(null); }} error={err === 'phone' ? s.err.phone : undefined} />
      <Field area id="note" label={s.orderNote} hint={s.optional} maxLength={300} value={note} onChange={e => setNote(e.target.value)} />
      <Choice name="pay" legend={s.payment} value={pay} onChange={v => setPay(v as Payment)} options={[{ v: 'on_receipt', label: s.onReceipt }, ...(me?.testPay ? [{ v: 'test_card', label: <>{s.testCard}<br /><small>{s.testCardHint}</small></> }] : [])]} />
      {quote && <dl className="sum flush"><div><dt>{s.dishes(quote.lines.reduce((n, l) => n + l.qty, 0))}</dt><dd>{money(quote.subtotal, lang)}</dd></div>{quote.discount > 0 && <div><dt>{s.discount}</dt><dd>−{money(quote.discount, lang)}</dd></div>}<div className="sum-total"><dt>{s.total}</dt><dd>{money(quote.total, lang)}</dd></div></dl>}
      {err && !own && <p className="alert" role="alert">{errText(s, err)}</p>}
    </div>
  );
}
