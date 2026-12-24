import { useEffect, useState } from 'react';
import { useApp } from '../lib/app';
import { money } from '../lib/i18n';
import { haptic } from '../lib/tg';
import { useMain, useNav } from '../ui/nav';
import { Stepper } from '../ui/parts';
import { LongTable } from '../ui/Table';

export function Cart() {
  const { s, lang, lines, change, quote, quoting, promo, setPromo, net, dish, me } = useApp(), { go } = useNav();
  const [code, setCode] = useState(promo);
  const empty = !lines.length, off = net === 'offline';
  const blocked = quote?.lines.some(l => l.problem) ?? false;
  const p = quote?.promo && quote.promo.code === promo.trim().toUpperCase() ? quote.promo : null, bad = !!promo && !!p && !p.ok;
  useEffect(() => { if (bad) document.getElementById('promo-note')?.scrollIntoView({ block: 'nearest' }); }, [bad]);
  useMain(empty ? { text: s.openMenu, onClick: () => go({ n: 'menu' }) }
    : off ? { text: s.offlineBtn, disabled: true, onClick: () => {} }
    : blocked ? { text: s.removeSold, disabled: true, onClick: () => {} }
    : { text: quote ? `${s.checkout}, ${money(quote.total, lang)}` : s.checkout, busy: quoting || !quote, onClick: () => go({ n: 'checkout' }) });
  return (
    <div className="cart">
      <section className="cart-scene"><h1>{empty ? s.emptyTitle : s.yourTable}</h1><LongTable lines={lines} /></section>
      {empty ? <p className="cart-empty">{s.emptyText}</p> : (
        <>
          <ul className="bill">
            {lines.map((l, i) => {
              const d = dish(l.dish), q = quote?.lines.length === lines.length ? quote.lines[i] : undefined, name = d?.name[lang] ?? l.dish;
              const opts = l.options.map(o => d?.options.find(x => x.id === o)?.name[lang]).filter(Boolean).join(', ');
              return (
                <li key={l.id} data-bad={q?.problem || undefined}>
                  <button type="button" className="bill-name" onClick={() => go({ n: 'dish', id: l.dish, line: l.id })} aria-label={`${s.edit}: ${name}`}>
                    <b>{name}</b>{opts && <small>{opts}</small>}{l.comment && <small>{l.comment}</small>}
                    {q?.problem ? <em>{q.problem === 'stopped' ? s.stop : s.gone}</em> : <u>{s.edit}</u>}
                  </button>
                  <Stepper value={l.qty} min={0} max={20} onChange={n => change(l.id, n - l.qty)} less={`${s.less}: ${name}`} more={`${s.more}: ${name}`} />
                  <strong data-wait={quoting || undefined}>{q && !q.problem ? money(q.unit * l.qty, lang) : ''}</strong>
                </li>
              );
            })}
          </ul>
          <button type="button" className="link" onClick={() => go({ n: 'menu' })}>{s.addMore}</button>
          <form className="promo" onSubmit={e => { e.preventDefault(); haptic(); setPromo(code.trim().toUpperCase()); }}>
            <label htmlFor="promo">{s.promo}</label>
            {p?.ok ? <p className="promo-on"><span><b>{p.code}</b>, {s.promoOk(p.percent)}</span><button type="button" className="link" onClick={() => { setPromo(''); setCode(''); }}>{s.remove}</button></p> : (
              <>
                <div data-bad={bad || undefined}><input id="promo" value={code} onChange={e => { setCode(e.target.value); if (promo) setPromo(''); }} autoCapitalize="characters" autoComplete="off" maxLength={30} aria-invalid={bad} aria-describedby="promo-note" /><button type="submit" disabled={!code.trim() || off}>{s.apply}</button></div>
                <p id="promo-note" data-bad={bad || undefined} role={bad ? 'alert' : undefined}>{bad ? (p!.reason === 'min' ? s.promoMin(money(p!.min, lang)) : s.promoBad) : me?.demo ? s.promoHint : ''}</p>
              </>
            )}
          </form>
          {quote && (
            <dl className="sum" data-wait={quoting || undefined}>
              <div><dt>{s.subtotal}</dt><dd>{money(quote.subtotal, lang)}</dd></div>
              {quote.discount > 0 && <div><dt>{s.discount}</dt><dd>−{money(quote.discount, lang)}</dd></div>}
              <div className="sum-total"><dt>{s.total}</dt><dd>{money(quote.total, lang)}</dd></div>
            </dl>
          )}
        </>
      )}
    </div>
  );
}
