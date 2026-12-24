import { useRef, useState } from 'react';
import type { OrderDto } from '../../shared/types';
import type { ApiError } from '../lib/api';
import { newKey, useApp, usePoll } from '../lib/app';
import { clock, errText, money } from '../lib/i18n';
import { askWrite, haptic, inTelegram, notice, payInvoice } from '../lib/tg';
import { useMain, useNav } from '../ui/nav';
import { LongTable } from '../ui/Table';
import { live, STEPS } from './Home';

export function useRepeat() {
  const { setLines, setPromo } = useApp(), { reset } = useNav();
  return (o: OrderDto) => { setPromo(''); setLines(o.items.map(i => ({ id: newKey(), dish: i.dish, options: i.options.map(x => x.id), qty: i.qty, comment: i.comment ?? '' }))); reset([{ n: 'home' }, { n: 'menu' }, { n: 'cart' }]); };
}

export function Order({ id }: { id: number }) {
  const { api, s, lang, me, refreshMe } = useApp(), { say, go } = useNav(), repeat = useRepeat();
  const [o, setO] = useState<OrderDto | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), last = useRef('');
  usePoll(async () => {
    try {
      const x = await api<OrderDto>(`/api/orders/${id}`);
      if (last.current && last.current !== x.status) { haptic('medium'); notice('success'); }
      last.current = x.status; setO(x); setErr('');
    } catch (e) { setErr((e as ApiError).code); }
  }, 4000, !o || live(o));
  const pay = async () => {
    setBusy(true);
    try {
      const r = await api<{ paid?: boolean; link?: string }>(`/api/orders/${id}/pay`, {});
      if (r.link && (await payInvoice(r.link)) !== 'paid') say(s.payFail);
      setO(await api<OrderDto>(`/api/orders/${id}`));
    } catch (e) { say(errText(s, (e as ApiError).code)); } finally { setBusy(false); }
  };
  const owes = !!o && o.payment === 'test_card' && !o.paid && live(o);
  useMain(!o ? null : owes ? { text: `${s.payNow}, ${money(o.total, lang)}`, busy, onClick: pay } : live(o) ? { text: s.toMenu, onClick: () => go({ n: 'menu' }) } : { text: s.repeat, onClick: () => repeat(o) });
  if (!o) return err && err !== 'offline' ? <div className="state"><h1>{s.orderN(id)}</h1><p>{errText(s, err)}</p></div> : <div className="skel" role="status" aria-label={s.loading}><i className="sk-lead" /><div><span><i /><i /></span></div></div>;
  const step = STEPS.indexOf(o.status as 'done');
  return (
    <div className="order">
      <section className="cart-scene"><h1>{s.status[o.status]}</h1><p className="order-say">{o.status === 'ready' && o.table ? s.readyTable : s.statusText[o.status]}</p><LongTable lines={o.items.map((i, k) => ({ id: String(k), dish: i.dish, qty: i.qty }))} /></section>
      <div className="pad" aria-live="polite">
        {o.status !== 'cancelled' && <ol className="steps">{STEPS.map((x, i) => { const at = o.events.find(e => e.status === x)?.at; return <li key={x} data-on={i <= step || undefined} data-now={i === step || undefined}><b>{s.status[x]}</b><span>{at ? clock(at) : ''}</span></li>; })}</ol>}
        <dl className="facts">
          <div><dt>{s.orderN(o.id)}</dt><dd>{o.table ? s.tableN(o.table) : o.readyAt ? s.pickupAt(clock(o.readyAt)) : `${s.pickup}, ${s.asap.toLowerCase()}`}</dd></div>
          <div><dt>{s.payment}</dt><dd>{o.paid ? s.paid : o.payment === 'on_receipt' ? s.payOn : s.payWait}</dd></div>
        </dl>
        <ul className="receipt">{o.items.map((i, k) => <li key={k}><span>{i.qty} × {i.name[lang]}{i.options.length > 0 && <small>{i.options.map(x => x.name[lang]).join(', ')}</small>}{i.comment && <small>{i.comment}</small>}</span><b>{money(i.unit * i.qty, lang)}</b></li>)}</ul>
        <dl className="sum flush">{o.discount > 0 && <div><dt>{s.discount}, {o.promo}</dt><dd>−{money(o.discount, lang)}</dd></div>}<div className="sum-total"><dt>{s.total}</dt><dd>{money(o.total, lang)}</dd></div></dl>
        {inTelegram && live(o) && (me?.canMessage ? <p className="mut">{s.notifyOk}</p> : <button type="button" className="btn" onClick={async () => { if (await askWrite()) { await api('/api/me', { canMessage: true }, 'PATCH').catch(() => {}); refreshMe().catch(() => {}); } }}>{s.notify}</button>)}
      </div>
    </div>
  );
}
