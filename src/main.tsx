import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import type { Lang } from '../shared/types';
import { load, Provider, useApp } from './lib/app';
import { STR } from './lib/i18n';
import { inTelegram, onTheme, setup, startParam } from './lib/tg';
import { Panel, type Tab } from './staff/Panel';
import type { Route } from './ui/nav';
import { Shell } from './ui/Shell';

const query = new URLSearchParams(location.search);
const wantsPanel = /\/staff\/?$/.test(location.pathname) || startParam() === 'staff';
const firstTab: Tab = query.get('tab') === 'bookings' ? 'bookings' : 'orders';
function firstRoutes(): Route[] {
  const id = Number(query.get('order'));
  if (Number.isSafeInteger(id) && id > 0) return [{ n: 'home' }, { n: 'order', id }];
  if (query.has('bookings')) return [{ n: 'home' }, { n: 'bookings' }];
  return startParam().startsWith('t_') ? [{ n: 'home' }, { n: 'menu' }] : [{ n: 'home' }];
}

/** Внутри Telegram: одно окно, панель открывается только сотрудникам. */
function Mini() {
  const { me } = useApp(), [panel, setPanel] = useState(wantsPanel), start = useMemo(firstRoutes, []);
  const staff = !!me && me.role !== 'guest';
  const open = useMemo(() => () => setPanel(true), []), close = useMemo(() => () => setPanel(false), []);
  return panel && staff ? <Panel onGuest={close} tab={firstTab} /> : <Shell start={start} openPanel={open} />;
}

/** В браузере: демо. На широком экране гость и панель рядом, на телефоне переключаются. */
function Demo({ dark, setDark }: { dark: boolean; setDark: (d: boolean) => void }) {
  const { s, lang, setLang } = useApp(), start = useMemo(firstRoutes, []);
  const [wide, setWide] = useState(() => innerWidth >= 1000), [panel, setPanel] = useState(wantsPanel), [seen, setSeen] = useState(wantsPanel);
  useEffect(() => { const f = () => setWide(innerWidth >= 1000); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const show = useMemo(() => (p: boolean) => { setPanel(p); if (p) setSeen(true); }, []);
  const openPanel = useMemo(() => () => show(true), [show]);
  return (
    <div className="stand" data-wide={wide || undefined}>
      <div className="stand-bar">
        {wide ? <p>{s.concept}. {s.p.split}</p> : <div className="seg" role="group">{[false, true].map(p => <button type="button" key={String(p)} aria-pressed={panel === p} onClick={() => show(p)}>{p ? s.p.staff : s.p.guest}</button>)}</div>}
        <button type="button" className="link" onClick={() => setDark(!dark)}>{dark ? s.p.light : s.p.dark}</button>
        {wide && <button type="button" className="link" onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}>{lang === 'ru' ? 'English' : 'Русский'}</button>}
      </div>
      <div className="stand-in">
        <div className="phone" hidden={!wide && panel}><Shell start={start} openPanel={wide ? null : openPanel} /></div>
        {(wide || seen) && <div className="desk" hidden={!wide && !panel}><Panel tab={firstTab} /></div>}
      </div>
    </div>
  );
}

function Root() {
  const [lang, setLang] = useState<Lang>(() => load<Lang | ''>('lang', '') || (/^ru|^kk/.test(navigator.language) || inTelegram ? 'ru' : 'en'));
  const [dark, setDark] = useState(false);
  useEffect(() => onTheme(setDark), []);
  useEffect(() => { document.documentElement.lang = lang; document.title = `Casa Bella, ${STR[lang].menu.toLowerCase()}`; }, [lang]);
  useEffect(() => { document.documentElement.dataset.app = dark ? 'dark' : 'light'; }, [dark]);
  return <Provider lang={lang} setLang={setLang} dark={dark}>{inTelegram ? <div className="mini"><Mini /></div> : <Demo dark={dark} setDark={setDark} />}</Provider>;
}

setup();
document.documentElement.dataset.app = 'light';
createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
