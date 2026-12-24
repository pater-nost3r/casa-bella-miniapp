// Скрипт Telegram нужен только внутри Telegram: демо в браузере не зависит от telegram.org.
const inside = /tgWebApp/.test(location.hash) || (() => { try { return !!sessionStorage.getItem('__telegram__initParams')?.includes('tgWebAppData'); } catch { return false; } })();
const run = () => import('./main');
if (inside) {
  const s = document.createElement('script');
  s.src = 'https://telegram.org/js/telegram-web-app.js';
  s.onload = run;
  s.onerror = () => {
    const b = document.createElement('button');
    b.textContent = 'Нет связи с Telegram. Нажмите, чтобы загрузить снова'; b.style.cssText = 'display:block;width:100%;min-height:100vh;font:600 18px sans-serif;padding:24px;background:#2F3A1F;color:#F5ECD8;border:0';
    b.onclick = () => location.reload(); document.getElementById('root')!.replaceChildren(b);
  };
  document.head.append(s);
} else run();
export {};
