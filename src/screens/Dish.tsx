import { useRef, useState } from 'react';
import { useApp } from '../lib/app';
import { money } from '../lib/i18n';
import { haptic } from '../lib/tg';
import { useMain, useNav } from '../ui/nav';
import { Choice, Field, Stepper } from '../ui/parts';
import { Plate } from '../ui/Plate';
import { defaults, useAllergens } from './Menu';

export function DishScreen({ id, line }: { id: string; line?: string }) {
  const { s, lang, dish, menu, lines, put } = useApp(), { serve, back } = useNav(), list = useAllergens();
  const d = dish(id), old = lines.find(l => l.id === line), box = useRef<HTMLDivElement>(null);
  const [options, setOptions] = useState<string[]>(() => old?.options ?? (d ? defaults(d) : [])), [qty, setQty] = useState(old?.qty ?? 1), [comment, setComment] = useState(old?.comment ?? '');
  const unit = d ? d.price + d.options.reduce((n, o) => n + (options.includes(o.id) ? o.delta : 0), 0) : 0;
  const plate = () => box.current?.querySelector('.plate') ?? null;
  useMain(!d ? null : d.stopped ? { text: s.stop, disabled: true, onClick: () => {} } : {
    text: `${old ? s.save : s.onTable}, ${money(unit * qty, lang)}`,
    onClick: () => { const l = { dish: id, options, qty, comment: comment.trim() }; if (old) { put(l, old.id); back(); } else serve(l, plate()); },
  });
  if (!d) return <div className="state"><h1>{s.gone}</h1><button type="button" className="btn solid" onClick={back}>{s.back}</button></div>;
  const sizes = d.options.filter(o => o.kind === 'size'), extras = d.options.filter(o => o.kind === 'extra');
  const delta = (n: number) => (n ? `${n > 0 ? '+' : '−'}${money(Math.abs(n), lang)}` : undefined);
  return (
    <div className="dish" data-cat={menu.find(c => c.dishes.includes(d))?.id} data-stop={d.stopped || undefined} ref={box}>
      <header><Plate dish={d} big /></header>
      <div className="dish-head"><h1>{d.name[lang]}</h1>{d.about && <p>{d.about[lang]}</p>}</div>
      <div className="pad">
        <dl className="facts"><div><dt>{s.contents}</dt><dd>{d.contents[lang]}</dd></div><div><dt>{s.allergens}</dt><dd>{d.allergens.length ? list(d).split(': ')[1] : s.noAllergens}</dd></div></dl>
        {sizes.length > 0 && <Choice name="size" legend={s.size} value={options.find(o => sizes.some(z => z.id === o)) ?? ''} onChange={v => setOptions([v, ...options.filter(o => !sizes.some(z => z.id === o))])}
          options={sizes.map(o => ({ v: o.id, label: o.name[lang], note: money(d.price + o.delta, lang) }))} />}
        {extras.length > 0 && (
          <fieldset className="choice"><legend>{s.extras}</legend>
            {extras.map(o => <label key={o.id}><input type="checkbox" checked={options.includes(o.id)} onChange={() => { haptic(); setOptions(options.includes(o.id) ? options.filter(x => x !== o.id) : [...options, o.id]); }} /><span>{o.name[lang]}</span><small>{delta(o.delta)}</small></label>)}
          </fieldset>
        )}
        <div className="line"><span>{s.count}</span><Stepper value={qty} min={1} max={20} onChange={setQty} less={s.less} more={s.more} /></div>
        <Field area id="dish-note" label={s.comment} hint={s.optional} placeholder={s.commentHint} maxLength={200} value={comment} onChange={e => setComment(e.target.value)} />
      </div>
    </div>
  );
}
