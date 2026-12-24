import { createContext, useContext, useEffect, useRef } from 'react';
import type { Line } from '../lib/app';

export type Route =
  | { n: 'home' } | { n: 'menu' } | { n: 'cart' } | { n: 'checkout' } | { n: 'book' } | { n: 'bookings' } | { n: 'profile' }
  | { n: 'dish'; id: string; line?: string } | { n: 'order'; id: number };
export interface MainBtn { text: string; onClick: () => void; disabled?: boolean; busy?: boolean }
export interface Nav {
  go: (r: Route) => void; back: () => void; reset: (r: Route[]) => void; say: (text: string) => void;
  /** Положить блюдо на стол и показать перелёт из элемента from */
  serve: (l: Omit<Line, 'id'>, from: Element | null) => void; setMain: (b: MainBtn | null) => void; openPanel: (() => void) | null;
}
export const NavC = createContext<Nav>(null!);
export const useNav = () => useContext(NavC);

/** Главная кнопка экрана: в Telegram это MainButton, в браузере её повторяет Shell. */
export function useMain(b: MainBtn | null) {
  const { setMain } = useNav(), cb = useRef(b?.onClick);
  cb.current = b?.onClick;
  useEffect(() => { setMain(b ? { text: b.text, disabled: b.disabled, busy: b.busy, onClick: () => cb.current?.() } : null); }, [b?.text, b?.disabled, b?.busy, !b, setMain]); // eslint-disable-line
  useEffect(() => () => setMain(null), [setMain]);
}
