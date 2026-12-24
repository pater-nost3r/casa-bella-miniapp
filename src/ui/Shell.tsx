import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/app';
import { calm, chrome, haptic, tg } from '../lib/tg';
import { Bookings, Book } from '../screens/Book';
import { Cart } from '../screens/Cart';
import { Checkout } from '../screens/Checkout';
import { DishScreen } from '../screens/Dish';
import { Home } from '../screens/Home';
import { Menu } from '../screens/Menu';
import { Order } from '../screens/Order';
import { Profile } from '../screens/Profile';
import { Icon } from './icons';
import { NavC, type MainBtn, type Nav, type Route } from './nav';
import { Dock } from './Table';

const DARK_HEAD = new Set(['home', 'cart', 'order']);
const twoFrames = (f: () => void) => requestAnimationFrame(() => requestAnimationFrame(f));

/** Окно Mini App: стек экранов, кнопки Telegram и перелёт блюда на стол. */
export function Shell({ start, openPanel }: { start: Route[]; openPanel: (() => void) | null }) {
  const app = useApp(), { s, net, dark } = app;
  const [stack, setStack] = useState<Route[]>(start), [main, setMain] = useState<MainBtn | null>(null);
  const [landing, setLanding] = useState<string | null>(null), [toast, setToast] = useState('');
  const root = useRef<HTMLDivElement>(null), view = useRef<HTMLElement>(null), timer = useRef(0), scroll = useRef(new Map<string, number>());
  const route = stack.at(-1)!, key = JSON.stringify(route), deep = stack.length > 1;
  const putRef = useRef(app.put); putRef.current = app.put;

  const keep = useCallback(() => { const v = view.current; if (v) scroll.current.set(v.dataset.key!, v.scrollTop); }, []);
  useLayoutEffect(() => { if (view.current && (route.n === 'menu' || route.n === 'home')) view.current.scrollTop = scroll.current.get(key) ?? 0; }, [key, route.n]);

  const say = useCallback((t: string) => { setToast(t); clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(''), 3200); }, []);
  const back = useCallback(() => { haptic(); keep(); setStack(st => (st.length > 1 ? st.slice(0, -1) : st)); }, [keep]);

  /** Блюдо перелетает из карточки на своё место за столом: 300 мс, по дуге. */
  const serve = useCallback<Nav['serve']>((line, from) => {
    haptic();
    const box = root.current!.getBoundingClientRect(), a = from?.getBoundingClientRect(), copy = from?.cloneNode(true) as HTMLElement | undefined;
    const fly = !!a && !!copy && a.width > 0 && !calm();
    const id = putRef.current(line);
    keep();
    setStack(st => { const i = st.findIndex(r => r.n === 'menu'); return st.at(-1)!.n === 'menu' ? st : i >= 0 ? st.slice(0, i + 1) : [{ n: 'home' }, { n: 'menu' }]; });
    if (!fly) return;
    setLanding(id);
    twoFrames(() => {
      const seat = root.current?.querySelector(`[data-seat="${id}"]`);
      if (!seat) return setLanding(null);
      const b = seat.getBoundingClientRect(), k = b.width / a.width, wrap = document.createElement('div');
      wrap.className = 'fly'; copy.removeAttribute('class');
      Object.assign(wrap.style, { left: `${a.left - box.left}px`, top: `${a.top - box.top}px`, width: `${a.width}px`, height: `${a.height}px` });
      Object.assign(copy.style, { width: '100%', height: '100%', display: 'block' });
      wrap.append(copy); root.current!.append(wrap);
      const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
      wrap.animate([{ transform: 'none' }, { transform: `translateX(${dx}px)` }], { duration: 300, easing: 'cubic-bezier(.3,0,.6,1)', fill: 'forwards' });
      copy.animate([{ transform: 'none' }, { transform: `translateY(${dy}px) scale(${k}) rotate(50deg)` }], { duration: 300, easing: 'cubic-bezier(.5,-.35,.75,.7)', fill: 'forwards' })
        .finished.finally(() => { wrap.remove(); setLanding(null); seat.querySelector('.plate')?.animate([{ transform: 'scale(1.14) rotate(50deg)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.7,.1,1)' }); });
    });
  }, [keep]);

  const nav = useMemo<Nav>(() => ({
    say, back, serve, setMain, openPanel,
    go: r => { haptic(); keep(); setStack(st => { const i = st.findIndex(x => JSON.stringify(x) === JSON.stringify(r)); return i >= 0 ? st.slice(0, i + 1) : [...st, r]; }); },
    reset: r => { keep(); setStack(r); },
  }), [say, back, serve, keep, openPanel]);

  const mainRef = useRef<MainBtn | null>(null); mainRef.current = main;
  useEffect(() => { // кнопки Telegram подключаются один раз и читают свежий обработчик
    if (!tg) return;
    const press = () => { const m = mainRef.current; if (m && !m.disabled && !m.busy) m.onClick(); };
    tg.MainButton.onClick(press); tg.BackButton.onClick(back);
    return () => { tg.MainButton.offClick(press); tg.BackButton.offClick(back); };
  }, [back]);
  useEffect(() => { if (tg) deep ? tg.BackButton.show() : tg.BackButton.hide(); }, [deep]);
  useEffect(() => {
    if (!tg) return;
    const b = tg.MainButton;
    if (!main) { b.hideProgress(); b.hide(); return; }
    b.setParams({ text: main.text, color: main.disabled ? '#6A5B50' : '#A94A2F', text_color: '#FFFFFF', is_active: !main.disabled && !main.busy, is_visible: true });
    main.busy ? b.showProgress(true) : b.hideProgress();
  }, [main]);
  useEffect(() => { const g = dark ? '#1B120D' : '#F5ECD8'; chrome(DARK_HEAD.has(route.n) && net !== 'auth' ? '#2F3A1F' : g, g); }, [route.n, dark, net]);

  const body = net === 'auth' ? <div className="state"><h1>{s.authTitle}</h1><p>{s.authText}</p></div>
    : route.n === 'home' ? <Home /> : route.n === 'menu' ? <Menu /> : route.n === 'dish' ? <DishScreen id={route.id} line={route.line} /> : route.n === 'cart' ? <Cart /> : route.n === 'checkout' ? <Checkout />
    : route.n === 'order' ? <Order id={route.id} /> : route.n === 'book' ? <Book /> : route.n === 'bookings' ? <Bookings /> : <Profile />;
  return (
    <NavC.Provider value={nav}>
      <div className="shell" ref={root} data-screen={DARK_HEAD.has(route.n) && net !== 'auth' ? 'dark' : route.n} data-tg={!!tg || undefined}>
        {!tg && (
          <header className="tgbar">
            {deep ? <button type="button" onClick={back} aria-label={s.back}><Icon n="back" /></button> : <i />}
            <span>Casa Bella</span><i />
          </header>
        )}
        {net === 'offline' && <p className="net" role="status"><Icon n="offline" size={20} />{s.offline}</p>}
        <main className="view" key={key} data-key={key} ref={view} data-last={!main || undefined}>{body}</main>
        {route.n === 'menu' && net !== 'error' && net !== 'auth' && <Dock landing={landing} onOpen={() => nav.go({ n: 'cart' })} />}
        {!tg && main && <button type="button" className="mainbtn" disabled={main.disabled || main.busy} data-busy={main.busy || undefined} onClick={main.onClick}>{main.text}</button>}
        <p className={`toast ${toast ? 'on' : ''}`} role="status">{toast}</p>
      </div>
    </NavC.Provider>
  );
}
