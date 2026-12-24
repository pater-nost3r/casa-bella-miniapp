import type { InputHTMLAttributes, ReactNode } from 'react';
import { haptic } from '../lib/tg';
import { Icon } from './icons';

export const Stepper = ({ value, min, max, onChange, less, more }: { value: number; min: number; max: number; onChange: (n: number) => void; less: string; more: string }) => (
  <span className="stepper">
    <button type="button" disabled={value <= min} onClick={() => { haptic(); onChange(value - 1); }} aria-label={less}><Icon n="minus" size={20} /></button>
    <output>{value}</output>
    <button type="button" disabled={value >= max} onClick={() => { haptic(); onChange(value + 1); }} aria-label={more}><Icon n="plus" size={20} /></button>
  </span>
);
export const Field = ({ id, label, hint, error, area, ...p }: { id: string; label: string; hint?: string; error?: string; area?: boolean } & InputHTMLAttributes<HTMLInputElement>) => (
  <div className="field" data-bad={!!error || undefined}>
    <label htmlFor={id}>{label}{hint && <small>, {hint}</small>}</label>
    {area ? <textarea id={id} rows={2} value={p.value as string} onChange={p.onChange as any} placeholder={p.placeholder} maxLength={p.maxLength} /> : <input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} {...p} />}
    {error && <p id={`${id}-e`} role="alert">{error}</p>}
  </div>
);
/** Выбор одного варианта: строка с заголовком и пояснением справа. */
export const Choice = ({ name, options, value, onChange, legend }: { name: string; legend: string; options: { v: string; label: ReactNode; note?: ReactNode }[]; value: string; onChange: (v: string) => void }) => (
  <fieldset className="choice"><legend>{legend}</legend>
    {options.map(o => <label key={o.v}><input type="radio" name={name} checked={value === o.v} onChange={() => { haptic(); onChange(o.v); }} /><span>{o.label}</span>{o.note && <small>{o.note}</small>}</label>)}
  </fieldset>
);
