/** Тонкая обёртка над Telegram.WebApp. Данные из initDataUnsafe сервер не принимает: берём оттуда только start_param для навигации. */
const w = (globalThis as any).Telegram?.WebApp;
export const inTelegram = !!w?.initData;
export const tg: any = inTelegram ? w : null;
const has = (v: string) => !!tg?.isVersionAtLeast?.(v);

export const haptic = (k: 'light' | 'medium' = 'light') => { if (has('6.1')) tg.HapticFeedback.impactOccurred(k); };
export const notice = (k: 'success' | 'error' | 'warning') => { if (has('6.1')) tg.HapticFeedback.notificationOccurred(k); };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const startParam = (): string => tg?.initDataUnsafe?.start_param ?? '';

export function setup() {
  if (!tg) return;
  tg.ready(); tg.expand();
  if (has('7.7')) tg.disableVerticalSwipes(); // иначе прокрутка меню сворачивает окно
}
export function chrome(header: string, ground: string) {
  if (has('6.1')) { tg.setHeaderColor(header); tg.setBackgroundColor(ground); }
  if (has('7.10')) tg.setBottomBarColor(ground);
}
export function onTheme(f: (dark: boolean) => void) {
  if (tg) { const g = () => f(tg.colorScheme === 'dark'); g(); tg.onEvent('themeChanged', g); return () => tg.offEvent('themeChanged', g); }
  const m = matchMedia('(prefers-color-scheme: dark)'), root = document.documentElement, g = () => f(root.dataset.theme ? root.dataset.theme === 'dark' : m.matches);
  const o = new MutationObserver(g); // просмотрщик страницы может задать тему сам
  g(); m.addEventListener('change', g); o.observe(root, { attributeFilter: ['data-theme'] }); return () => { m.removeEventListener('change', g); o.disconnect(); };
}
/** null: сканер недоступен или закрыт */
export function scanQr(text: string): Promise<string | null> {
  if (!has('6.4')) return Promise.resolve(null);
  return new Promise(done => {
    const closed = () => { tg.offEvent('scanQrPopupClosed', closed); done(null); };
    tg.onEvent('scanQrPopupClosed', closed);
    tg.showScanQrPopup({ text }, (v: string) => { const t = tableToken(v); if (!t) return false; tg.offEvent('scanQrPopupClosed', closed); done(t); return true; });
  });
}
export const tableToken = (v: string) => /(?:startapp=|^)t_([0-9a-f]{16})\b/.exec(v)?.[1] ?? null;
export const askWrite = (): Promise<boolean> => (has('6.9') ? new Promise(r => tg.requestWriteAccess((ok: boolean) => r(ok))) : Promise.resolve(false));
export const payInvoice = (link: string): Promise<string> => (has('6.1') ? new Promise(r => tg.openInvoice(link, (s: string) => r(s))) : Promise.resolve('failed'));
