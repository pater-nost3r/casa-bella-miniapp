import qrcode from 'qrcode-generator';
import { useEffect, useState } from 'react';
import type { Call } from '../lib/api';
import { useApp } from '../lib/app';

function Qr({ text }: { text: string }) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return <svg viewBox={`0 0 ${n + 8} ${n + 8}`} shapeRendering="crispEdges" role="img" aria-label={text}><path fill="#fff" d={`M0 0h${n + 8}v${n + 8}H0z`} /><path fill="#000" d={d} /></svg>;
}
/** QR-коды столов: печатаются из браузера. */
export function Tables({ api }: { api: Call }) {
  const { s } = useApp(), [list, setList] = useState<{ id: number; seats: number; link: string | null }[] | null>(null);
  useEffect(() => { api<any>('/api/staff/tables').then(setList).catch(() => setList([])); }, [api]);
  if (!list) return <p className="mut p-pad" role="status">{s.loading}</p>;
  if (!list.some(t => t.link)) return <p className="mut p-pad">{s.p.noBot}</p>;
  return (
    <div className="p-pad"><p className="mut noprint">{s.p.tablesHint}</p><button type="button" className="btn solid noprint" onClick={() => print()}>{s.p.print}</button>
      <ul className="qrs">{list.map(t => <li key={t.id}><Qr text={t.link!} /><b>{s.tableN(t.id)}</b><span>{s.p.seats(t.seats)}</span></li>)}</ul></div>
  );
}
interface Mate { id: number; role: 'admin' | 'kitchen'; name: string | null }
export function Team({ api, fail }: { api: Call; fail: (e: unknown) => void }) {
  const { s, me } = useApp(), [list, setList] = useState<Mate[] | null>(null), [id, setId] = useState(''), [role, setRole] = useState<'admin' | 'kitchen'>('kitchen');
  const read = () => api<Mate[]>('/api/staff/team').then(setList).catch(fail);
  useEffect(() => { read(); }, [api]); // eslint-disable-line
  const set = async (x: string | number, r: string) => { try { await api(`/api/staff/team/${x}`, { role: r }, 'PUT'); setId(''); } catch (e) { fail(e); } read(); };
  return (
    <div className="p-pad team">
      <ul>{list?.map(m => <li key={m.id}><span><b>{m.name ?? m.id}</b>, {s.p[m.role].toLowerCase()}</span>{m.id === me?.id ? <small>{s.p.you}</small> : <button type="button" className="link" onClick={() => set(m.id, 'none')}>{s.p.revoke}</button>}</li>)}</ul>
      <form className="form" onSubmit={e => { e.preventDefault(); set(id.trim(), role); }}>
        <p className="mut">{s.p.teamHint}</p>
        <div className="field"><label htmlFor="mate">{s.p.addId}</label><input id="mate" inputMode="numeric" value={id} onChange={e => setId(e.target.value)} autoComplete="off" /></div>
        <div className="seg" role="group" aria-label={s.p.role}>{(['kitchen', 'admin'] as const).map(r => <button type="button" key={r} aria-pressed={role === r} onClick={() => setRole(r)}>{s.p[r]}</button>)}</div>
        <button type="submit" className="btn solid" disabled={!/^\d{3,}$/.test(id.trim())}>{s.p.give}</button>
      </form>
    </div>
  );
}
