import { useApp, type Line } from '../lib/app';
import { Plate } from './Plate';

const Fork = () => <svg className="cutlery" viewBox="0 0 10 60" aria-hidden="true"><path d="M2 2v13c0 4 2 5 2 7v34a1 1 0 0 0 2 0V22c0-2 2-3 2-7V2M5 2v14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>;
const Knife = () => <svg className="cutlery" viewBox="0 0 10 60" aria-hidden="true"><path d="M4 2c4 5 4 18 3 29H4Zm0 29h3v26a1.5 1.5 0 0 1-3 0Z" fill="currentColor" /></svg>;
const Badge = ({ n }: { n: number }) => (n > 1 ? <span className="badge">{n}</span> : null);
const NONE = { photo: null, ceramic: 'cream' };

/** Край стола под меню: скатерть раскатывается вместе с заказом. */
export function Dock({ landing, onOpen }: { landing: string | null; onOpen: () => void }) {
  const { lines, s, count, dish } = useApp();
  const n = lines.length, step = n > 4 ? 71 / (n - 1) : 23.7;
  const cover = n === 0 ? 0 : n >= 4 ? 104 : n * 24 + 7;
  return (
    <button type="button" className="dock" onClick={onOpen} aria-label={n ? `${s.yourTable}: ${s.dishes(count)}` : s.emptyDock}>
      <span className="cloth" style={{ transform: `translateX(${cover - 104}%)` }} />
      {n === 0 && <span className="dock-empty">{s.emptyDock}</span>}
      {lines.map((l, i) => (
        <span key={l.id} className="seat" data-seat={l.id} style={{ left: `${4 + i * step}cqw`, visibility: landing === l.id ? 'hidden' : 'visible' }}>
          <Plate dish={dish(l.dish) ?? NONE} /><Badge n={l.qty} />
        </span>
      ))}
    </button>
  );
}

/** Весь стол: приборы, со второго блюда бокалы, с третьего свеча. */
export function LongTable({ lines }: { lines: Pick<Line, 'id' | 'dish' | 'qty'>[] }) {
  const { dish } = useApp();
  const n = lines.length, two = n > 3, cols = two ? Math.ceil(n / 2) : Math.max(n, 1);
  const size = two ? Math.min(25, 84 / cols) : n === 3 ? 26 : 32;
  return (
    <div className="long" aria-hidden="true">
      <span className="cloth" style={{ transform: n ? 'none' : 'translateX(-104%)' }} />
      {lines.map((l, i) => {
        const row = two && i >= cols ? 1 : 0, k = row ? i - cols : i;
        return (
          <span key={l.id} className="setting" style={{ left: `${((k + 0.5) / cols) * 92 + 4}%`, top: two ? (row ? '74%' : '27%') : '54%', width: `${size}cqw` }}>
            {cols < 4 && <><Fork /><Knife /></>}<Plate dish={dish(l.dish) ?? NONE} /><Badge n={l.qty} />
          </span>
        );
      })}
      {n > 1 && cols < 4 && Array.from({ length: cols - 1 }, (_, i) => <span key={i} className="glass" style={{ left: `${((i + 1) / cols) * 92 + 4}%`, top: two ? '10%' : '16%' }} />)}
      {n > 2 && <span className="candle" style={two ? { left: `${92 / cols + 4}%`, top: '50%' } : { left: '34.7%', top: '86%' }} />}
    </div>
  );
}

const SERVICE = ['tagliatelle', 'burrata', 'pizza', 'risotto', 'tiramisu', 'espresso'];
/** Круглый стол с сайта Casa Bella: по тарелке на гостя. */
export function RoundTable({ guests }: { guests: number }) {
  const { dish } = useApp();
  const n = guests, size = n <= 4 ? 33 : n <= 6 ? 27 : n <= 8 ? 22.5 : 18.6, rad = n <= 4 ? 30 : n <= 6 ? 33 : 36.5;
  return (
    <div className="round" aria-hidden="true">
      <span className="candle" style={{ left: '50%', top: '50%' }} />
      {Array.from({ length: n }, (_, i) => {
        const a = -Math.PI / 2 + (i / n) * 2 * Math.PI + (n === 2 ? Math.PI / 2 : 0);
        return <span key={i} style={{ width: `${size}%`, left: `${50 + Math.cos(a) * rad}%`, top: `${50 + Math.sin(a) * rad}%` }}><Plate dish={dish(SERVICE[i % 6]!) ?? NONE} /></span>;
      })}
    </div>
  );
}
