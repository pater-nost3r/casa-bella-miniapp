import { useEffect, useMemo, useRef, useState } from 'react';
import type { DishDto } from '../../shared/types';
import { useApp } from '../lib/app';
import { ALLERGENS, money } from '../lib/i18n';
import { calm } from '../lib/tg';
import { Icon } from '../ui/icons';
import { useMain, useNav } from '../ui/nav';
import { Plate } from '../ui/Plate';

const norm = (x: string) => x.toLowerCase().replace(/ё/g, 'е').replace(/\u2060/g, '').trim();
export const defaults = (d: DishDto) => d.options.filter(o => o.kind === 'size' && o.def).map(o => o.id);
export const useAllergens = () => { const { s, lang } = useApp(); return (d: DishDto) => (d.allergens.length ? `${s.allergens}: ${d.allergens.map(a => ALLERGENS[a]?.[lang] ?? a).join(', ')}` : s.noAllergens); };

function AddButton({ d }: { d: DishDto }) {
  const { lines, s, lang } = useApp(), { serve } = useNav();
  const qty = lines.reduce((n, l) => (l.dish === d.id ? n + l.qty : n), 0);
  return (
    <button type="button" className="add" data-qty={qty || undefined} aria-label={`${s.add}: ${d.name[lang]}${qty ? `, ${qty} ${s.inCart}` : ''}`}
      onClick={e => serve({ dish: d.id, options: defaults(d), qty: 1, comment: '' }, e.currentTarget.closest('[data-dish]')!.querySelector('.plate'))}>{qty || <Icon n="plus" />}</button>
  );
}

function Lead({ d, flip }: { d: DishDto; flip: boolean }) {
  const { lang, s } = useApp(), { go } = useNav(), list = useAllergens();
  return (
    <article className="lead" data-dish={d.id} data-flip={flip || undefined} data-stop={d.stopped || undefined}>
      <p className="lead-word" aria-hidden="true">{d.word}</p>
      <button type="button" className="lead-plate" onClick={() => go({ n: 'dish', id: d.id })} aria-label={d.name[lang]}><Plate dish={d} big /></button>
      <button type="button" className="lead-text" onClick={() => go({ n: 'dish', id: d.id })} tabIndex={-1}><b>{d.name[lang]}</b><span>{d.about?.[lang]}</span></button>
      <p className="lead-all">{list(d)}</p>
      <div className="lead-buy"><strong>{money(d.price, lang)}</strong>{d.stopped ? <em>{s.stop}</em> : <AddButton d={d} />}</div>
    </article>
  );
}

function Row({ d }: { d: DishDto }) {
  const { lang, s } = useApp(), { go } = useNav(), list = useAllergens();
  return (
    <article className="row" data-dish={d.id} data-stop={d.stopped || undefined}>
      <button type="button" className="row-open" onClick={() => go({ n: 'dish', id: d.id })}>
        <Plate dish={d} />
        <span className="row-text"><b>{d.name[lang]}</b><span>{d.contents[lang]}</span><small>{list(d)}</small><strong>{d.stopped ? s.stop : money(d.price, lang)}</strong></span>
      </button>
      {!d.stopped && <AddButton d={d} />}
    </article>
  );
}

export function Menu() {
  const { lang, s, net, reload, menu, count, estimate } = useApp(), { go } = useNav();
  const [cur, setCur] = useState(menu[0]?.id ?? ''), [q, setQ] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null), rail = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const ready = menu.length > 0 && net !== 'error';
  useMain(ready && count ? { text: `${s.toTable}, ${money(estimate, lang)}`, onClick: () => go({ n: 'cart' }) } : null);
  const found = useMemo(() => {
    const w = norm(q ?? '');
    return w ? menu.flatMap(c => c.dishes).filter(d => norm([d.name.ru, d.name.en, d.contents.ru, d.contents.en, ...d.allergens.flatMap(a => [ALLERGENS[a]?.ru, ALLERGENS[a]?.en])].join(' ')).includes(w)) : null;
  }, [q, menu]);

  useEffect(() => {
    const view = box.current?.closest('.view');
    if (!view || found) return;
    const onScroll = () => {
      const top = view.getBoundingClientRect().top + 90;
      let id = '';
      view.querySelectorAll<HTMLElement>('section[data-cat]').forEach((x, i) => { if (!i || x.getBoundingClientRect().top <= top) id = x.dataset.cat!; });
      if (id) setCur(id);
    };
    onScroll();
    view.addEventListener('scroll', onScroll, { passive: true });
    return () => view.removeEventListener('scroll', onScroll);
  }, [found, ready]);
  useEffect(() => { // вкладка всегда на виду, страницу при этом не двигаем
    const r = rail.current, b = r?.querySelector<HTMLElement>('[aria-current]');
    if (r && b) r.scrollTo({ left: b.offsetLeft - 16, behavior: calm() ? 'auto' : 'smooth' });
  }, [cur, q]);
  const searching = q !== null;
  useEffect(() => { if (searching) input.current?.focus({ preventScroll: true }); }, [searching]);

  const jump = (id: string) => {
    const view = box.current!.closest('.view')!, el = view.querySelector(`[data-cat="${id}"]`)!;
    view.scrollTo({ top: view.scrollTop + el.getBoundingClientRect().top - view.getBoundingClientRect().top - 51 });
  };
  if (net === 'error') return <div className="state"><h1>{s.errTitle}</h1><p>{s.errText}</p><button type="button" className="btn solid" onClick={reload}>{s.retry}</button></div>;
  if (!ready) return <div className="skel" role="status" aria-label={s.loading}><i className="sk-rail" /><i className="sk-lead" />{[0, 1, 2].map(i => <div key={i}><i /><span><i /><i /></span></div>)}</div>;
  return (
    <div ref={box}>
      <h1 className="sr">{s.menu}</h1>
      <div className="rail">
        {!searching ? (
          <>
            <nav ref={rail}>{menu.map(c => <button type="button" key={c.id} aria-current={cur === c.id || undefined} onClick={() => jump(c.id)}>{c.name[lang]}</button>)}</nav>
            <button type="button" className="rail-ico" onClick={() => setQ('')} aria-label={s.openSearch}><Icon n="search" /></button>
          </>
        ) : (
          <>
            <input ref={input} id="dish-search" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={s.search} aria-label={s.search} autoComplete="off" enterKeyHint="search" />
            <button type="button" className="rail-ico" onClick={() => setQ(null)} aria-label={s.closeSearch}><Icon n="close" /></button>
          </>
        )}
      </div>
      {found ? (found.length
        ? <div className="rows">{found.map(d => <Row key={d.id} d={d} />)}</div>
        : <div className="state"><h2>{s.notFound(q!.trim())}</h2><p>{s.notFoundHint}</p><button type="button" className="btn solid" onClick={() => setQ(null)}>{s.reset}</button></div>
      ) : menu.map((c, i) => {
        const lead = c.dishes.find(d => d.featured);
        return (
          <section key={c.id} data-cat={c.id} aria-labelledby={`c-${c.id}`}>
            <h2 id={`c-${c.id}`} className="sr">{c.name[lang]}</h2>
            {lead && <Lead d={lead} flip={i % 2 === 1} />}
            <div className="rows">{c.dishes.filter(d => d !== lead).map(d => <Row key={d.id} d={d} />)}</div>
          </section>
        );
      })}
    </div>
  );
}
