import type { BookingStatus, Lang, OrderStatus } from '../../shared/types';

const plural = (n: number, a: string, b: string, c: string) => { const x = n % 10, y = n % 100; return `${n} ${x === 1 && y !== 11 ? a : x > 1 && x < 5 && (y < 12 || y > 14) ? b : c}`; };
const ru = {
  order: 'Заказать', book: 'Забронировать стол', tagline: 'Готовим так, будто кто-то едет домой.',
  openTill: (t: string) => `Открыто до ${t}`, opensAt: (t: string) => `Откроемся в ${t}`, closedToday: 'Сегодня закрыто',
  hours: 'Сегодня', closed: 'закрыто', address: 'Адрес', concept: 'Концепт, бренд вымышленный', profile: 'Профиль и история', langSwitch: 'Switch to English', demoNote: 'Демо с тестовыми данными',
  orderN: (n: number) => `Заказ ${n}`, status: { accepted: 'Принят', cooking: 'Готовится', ready: 'Готов', done: 'Выдан', cancelled: 'Отменён' } as Record<OrderStatus, string>,
  pickup: 'Самовывоз', pickupAt: (t: string) => `Самовывоз к ${t}`, asap: 'Как можно скорее', tableN: (n: number) => `Стол ${n}`,
  search: 'Найти блюдо', openSearch: 'Поиск', closeSearch: 'Закрыть поиск', notFound: (q: string) => `«${q}» в меню нет`, notFoundHint: 'Попробуйте название или продукт: томаты, шафран, рыба.', reset: 'Показать всё меню',
  stop: 'Сегодня закончилось', add: 'Добавить', inCart: 'на столе', allergens: 'Аллергены', noAllergens: 'Без основных аллергенов', contents: 'Состав',
  emptyDock: 'Стол пока пустой. Первое блюдо постелит скатерть.', toTable: 'К столу', menu: 'Меню',
  yourTable: 'Ваш стол', emptyTitle: 'Стол ещё не накрыт', emptyText: 'Добавьте блюдо, и здесь появятся скатерть и первая тарелка.', openMenu: 'Открыть меню',
  less: 'Убрать одну порцию', more: 'Добавить порцию', edit: 'Изменить', addMore: 'Добавить ещё блюда', gone: 'Этого больше нет в меню',
  promo: 'Промокод', apply: 'Применить', promoBad: 'Такого кода нет. Проверьте буквы и цифры.', promoMin: (m: string) => `Код действует от ${m}`, promoOk: (p: number) => `скидка ${p}%`, promoHint: 'В демо работает код BENVENUTI', remove: 'Убрать',
  subtotal: 'Блюда', discount: 'Скидка', total: 'Итого', checkout: 'Оформить', checkoutTitle: 'Оформление', removeSold: 'Уберите закончившиеся блюда',
  size: 'Размер', extras: 'Добавки', count: 'Количество', comment: 'Комментарий к блюду', commentHint: 'Например, без лука', onTable: 'На стол', save: 'Сохранить',
  how: 'Как получить', atTable: 'За стол', scan: 'Сканировать QR на столе', scanHint: 'Код лежит на каждом столе. Он подскажет кухне, куда нести.', scanFail: 'Не получилось прочитать код. Наведите камеру телефона на QR: он сам откроет меню с вашим столом.', scanDemo: 'В демо вместо камеры выберем стол 5.', otherTable: 'Другой стол',
  time: 'Время', name: 'Имя', phone: 'Телефон', orderNote: 'Комментарий к заказу', optional: 'необязательно', payment: 'Оплата', onReceipt: 'При получении', testCard: 'Тестовая карта', testCardHint: 'Проверка оплаты, деньги не списываются.', send: 'Отправить заказ', sending: 'Отправляем',
  payNow: 'Оплатить тестовой картой', paid: 'Оплачено тестовой картой', payOn: 'Оплата при получении', payWait: 'Ждёт тестовой оплаты', payFail: 'Оплата не прошла. Заказ сохранён, попробуйте ещё раз.',
  statusText: { accepted: 'Кухня получила заказ и скоро начнёт.', cooking: 'Повара уже у плиты.', ready: 'Можно забирать.', done: 'Приятного аппетита!', cancelled: 'Ресторан отменил заказ. Позвоните нам, если это ошибка.' } as Record<OrderStatus, string>, readyTable: 'Несём к вашему столу.',
  notify: 'Присылать статус в Telegram', notifyOk: 'Будем писать вам в Telegram', repeat: 'Повторить заказ', toMenu: 'Вернуться в меню',
  guests: 'Гости', guestsHint: 'До десяти за одним столом', lessG: 'На одного гостя меньше', moreG: 'На одного гостя больше', date: 'Дата', pickDate: 'Выберите дату, и покажем свободное время.', noTimes: 'На этот день свободных столов нет.', wishes: 'Пожелания', wishesHint: 'Аллергии, детский стул, повод', taken: 'занято', reserve: 'Забронировать', pickTime: 'Выберите дату и время',
  tableFor: (n: number) => `Стол на ${n}`, bookings: 'Мои брони', noBookings: 'Броней пока нет', noBookingsText: 'Выберите дату, и мы накроем стол к вашему приходу.',
  bStatus: { pending: 'Ждёт подтверждения', confirmed: 'Подтверждена', declined: 'Отклонена', cancelled: 'Отменена' } as Record<BookingStatus, string>,
  cancel: 'Отменить бронь', sureCancel: 'Точно отменить?', yes: 'Да, отменить', no: 'Оставить',
  history: 'История заказов', noOrders: 'Заказов пока нет', noOrdersText: 'Первый появится здесь, и его можно будет повторить одним нажатием.', language: 'Язык', panel: 'Панель ресторана',
  offline: 'Нет сети. Меню сохранённое, заказать можно, когда связь вернётся.', offlineBtn: 'Нет сети',
  errTitle: 'Меню не загрузилось', errText: 'Проверьте связь и попробуйте ещё раз. Блюда на столе сохранены.', retry: 'Загрузить снова', loading: 'Загружаем',
  authTitle: 'Откройте приложение заново', authText: 'Вход через Telegram устарел или не подтвердился. Закройте это окно и нажмите кнопку в боте ещё раз.',
  back: 'Назад', close: 'Закрыть', dishes: (n: number) => plural(n, 'блюдо', 'блюда', 'блюд'),
  err: {
    offline: 'Нет связи с рестораном. Попробуйте ещё раз, второй заказ не создастся.', changed: 'Пока вы оформляли, счёт изменился. Проверьте сумму и отправьте ещё раз.', closed: 'Ресторан сейчас закрыт. Выберите время самовывоза.', time_gone: 'Это время уже недоступно. Выберите другое.',
    phone: 'Проверьте номер, например +7 700 123 45 67.', name: 'Напишите имя, хотя бы две буквы.', table: 'Отсканируйте QR-код на столе.', no_table: 'Этот стол только что заняли. Выберите другое время.', already_booked: 'У вас уже есть бронь на это время.', too_many: 'Слишком много запросов подряд. Подождите немного.', payment: 'Тестовая оплата сейчас недоступна.', status: 'Статус уже изменился, список обновлён.', demo_photo: 'В демо фото не загружаются: страница общая.', photo: 'Нужен файл JPEG, PNG или WebP.', too_large: 'Файл больше 2 МБ.', price: 'Цена: целое число от 1 000 ₸.', self: 'Свою роль изменить нельзя.', team: 'Нужен числовой Telegram ID.', role: 'Недостаточно прав.',
    server: 'Что-то сломалось на нашей стороне. Попробуйте ещё раз.',
  } as Record<string, string>,
  // панель
  p: {
    orders: 'Заказы', bookings: 'Брони', menu: 'Меню', team: 'Команда', tables: 'Столы', soundOn: 'Звук включён', soundOff: 'Включить звук', admin: 'Администратор', kitchen: 'Кухня',
    cols: { accepted: 'Новые', cooking: 'Готовятся', ready: 'Готовы' } as Record<string, string>, next: { accepted: 'Начать', cooking: 'Готов', ready: 'Выдать' } as Record<string, string>,
    empty: { accepted: 'Новых заказов нет. Когда появится, прозвучит сигнал.', cooking: 'На плите пусто.', ready: 'Всё выдано.' } as Record<string, string>, ago: (m: number) => (m < 1 ? 'только что' : `${m} мин`), done: 'Выданные за 12 часов',
    cancelOrder: 'Отменить', sureOrder: 'Отменить заказ?', confirm: 'Подтвердить', decline: 'Отклонить', noBookings: 'Броней на ближайшие дни нет.', guests: (n: number) => plural(n, 'гость', 'гостя', 'гостей'),
    price: 'Цена, ₸', stop: 'Стоп', photo: 'Заменить фото', saved: 'Сохранено', teamHint: 'Попросите сотрудника отправить боту команду /id и впишите число сюда.', addId: 'Telegram ID', give: 'Дать доступ', revoke: 'Убрать доступ', you: 'это вы',
    tablesHint: 'Распечатайте код и положите на стол. Он открывает меню сразу с номером стола.', noBot: 'Укажите BOT_USERNAME в wrangler.jsonc, и здесь появятся QR-коды.', print: 'Напечатать', toGuest: 'Экран гостя', guest: 'Гость', staff: 'Ресторан', dark: 'Тёмная тема', light: 'Светлая тема', role: 'Роль', keep: 'Оставить', photoLabel: 'Фото', noPhone: 'Телефоны гостей видит только администратор.', split: 'Слева экран гостя, справа панель. Сделайте заказ слева, и он появится здесь.', seats: (n: number) => plural(n, 'место', 'места', 'мест'),
  },
};
const en: typeof ru = {
  order: 'Order', book: 'Reserve a table', tagline: 'We cook as if someone is on their way home.',
  openTill: t => `Open until ${t}`, opensAt: t => `Opens at ${t}`, closedToday: 'Closed today',
  hours: 'Today', closed: 'closed', address: 'Address', concept: 'Concept, fictional brand', profile: 'Profile and history', langSwitch: 'Переключить на русский', demoNote: 'Demo with test data',
  orderN: n => `Order ${n}`, status: { accepted: 'Accepted', cooking: 'Cooking', ready: 'Ready', done: 'Handed over', cancelled: 'Cancelled' },
  pickup: 'Pickup', pickupAt: t => `Pickup at ${t}`, asap: 'As soon as possible', tableN: n => `Table ${n}`,
  search: 'Find a dish', openSearch: 'Search', closeSearch: 'Close search', notFound: q => `No “${q}” on the menu`, notFoundHint: 'Try a name or an ingredient: tomato, saffron, fish.', reset: 'Show the whole menu',
  stop: 'Sold out today', add: 'Add', inCart: 'on the table', allergens: 'Allergens', noAllergens: 'No major allergens', contents: 'Ingredients',
  emptyDock: 'The table is bare. The first dish lays the cloth.', toTable: 'To the table', menu: 'Menu',
  yourTable: 'Your table', emptyTitle: 'The table is not laid yet', emptyText: 'Add a dish and the cloth and first plate appear here.', openMenu: 'Open the menu',
  less: 'One portion fewer', more: 'One portion more', edit: 'Change', addMore: 'Add more dishes', gone: 'No longer on the menu',
  promo: 'Promo code', apply: 'Apply', promoBad: 'No such code. Check the letters and digits.', promoMin: m => `This code works from ${m}`, promoOk: p => `${p}% off`, promoHint: 'BENVENUTI works in this demo', remove: 'Remove',
  subtotal: 'Dishes', discount: 'Discount', total: 'Total', checkout: 'Checkout', checkoutTitle: 'Checkout', removeSold: 'Remove the sold out dishes',
  size: 'Size', extras: 'Extras', count: 'Quantity', comment: 'Note for this dish', commentHint: 'For example, no onion', onTable: 'Onto the table', save: 'Save',
  how: 'How to get it', atTable: 'At the table', scan: 'Scan the QR on the table', scanHint: 'Every table has a code. It tells the kitchen where to bring the food.', scanFail: 'We could not read the code. Point your phone camera at it: it opens the menu with your table set.', scanDemo: 'In the demo we pick table 5 instead of the camera.', otherTable: 'Another table',
  time: 'Time', name: 'Name', phone: 'Phone', orderNote: 'Note for the order', optional: 'optional', payment: 'Payment', onReceipt: 'On receipt', testCard: 'Test card', testCardHint: 'A payment check. No money is taken.', send: 'Send the order', sending: 'Sending',
  payNow: 'Pay with the test card', paid: 'Paid with a test card', payOn: 'Pay on receipt', payWait: 'Waiting for the test payment', payFail: 'The payment did not go through. Your order is saved, try again.',
  statusText: { accepted: 'The kitchen has your order and will start soon.', cooking: 'The cooks are at the stove.', ready: 'Ready to collect.', done: 'Buon appetito!', cancelled: 'The restaurant cancelled this order. Call us if that is a mistake.' }, readyTable: 'On its way to your table.',
  notify: 'Send the status to Telegram', notifyOk: 'We will write to you in Telegram', repeat: 'Order again', toMenu: 'Back to the menu',
  guests: 'Guests', guestsHint: 'Up to ten at one table', lessG: 'One guest fewer', moreG: 'One guest more', date: 'Date', pickDate: 'Pick a date to see free times.', noTimes: 'No free tables that day.', wishes: 'Wishes', wishesHint: 'Allergies, a high chair, an occasion', taken: 'taken', reserve: 'Reserve', pickTime: 'Pick a date and time',
  tableFor: n => `Table for ${n}`, bookings: 'My bookings', noBookings: 'No bookings yet', noBookingsText: 'Pick a date and we will lay the table for you.',
  bStatus: { pending: 'Waiting for confirmation', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled' },
  cancel: 'Cancel the booking', sureCancel: 'Cancel this booking?', yes: 'Yes, cancel', no: 'Keep it',
  history: 'Order history', noOrders: 'No orders yet', noOrdersText: 'Your first one appears here, ready to repeat in one tap.', language: 'Language', panel: 'Restaurant panel',
  offline: 'You are offline. This is the saved menu; you can order once you reconnect.', offlineBtn: 'Offline',
  errTitle: 'The menu did not load', errText: 'Check your connection and try again. Your table is saved.', retry: 'Load again', loading: 'Loading',
  authTitle: 'Open the app again', authText: 'Your Telegram sign-in expired or could not be verified. Close this window and tap the bot button again.',
  back: 'Back', close: 'Close', dishes: n => `${n} ${n === 1 ? 'dish' : 'dishes'}`,
  err: {
    offline: 'No connection to the restaurant. Try again, it will not create a second order.', changed: 'The bill changed while you were checking out. Check the total and send again.', closed: 'The restaurant is closed now. Pick a pickup time.', time_gone: 'That time is no longer available. Pick another.',
    phone: 'Check the number, for example +7 700 123 45 67.', name: 'Enter a name of at least two letters.', table: 'Scan the QR code on your table.', no_table: 'That table was just taken. Pick another time.', already_booked: 'You already have a booking at that time.', too_many: 'Too many requests in a row. Wait a little.', payment: 'Test payment is not available now.', status: 'The status had already changed. The list is up to date.', demo_photo: 'Photo upload is off in the demo: the page is shared.', photo: 'Use a JPEG, PNG or WebP file.', too_large: 'The file is over 2 MB.', price: 'Price: a whole number from 1,000 ₸.', self: 'You cannot change your own role.', team: 'Enter a numeric Telegram ID.', role: 'You do not have permission.',
    server: 'Something broke on our side. Try again.',
  },
  p: {
    orders: 'Orders', bookings: 'Bookings', menu: 'Menu', team: 'Team', tables: 'Tables', soundOn: 'Sound on', soundOff: 'Turn sound on', admin: 'Administrator', kitchen: 'Kitchen',
    cols: { accepted: 'New', cooking: 'Cooking', ready: 'Ready' }, next: { accepted: 'Start', cooking: 'Ready', ready: 'Hand over' },
    empty: { accepted: 'No new orders. You will hear a bell when one arrives.', cooking: 'Nothing on the stove.', ready: 'Everything is handed over.' }, ago: m => (m < 1 ? 'just now' : `${m} min`), done: 'Handed over in the last 12 hours',
    cancelOrder: 'Cancel', sureOrder: 'Cancel this order?', confirm: 'Confirm', decline: 'Decline', noBookings: 'No upcoming bookings.', guests: n => `${n} ${n === 1 ? 'guest' : 'guests'}`,
    price: 'Price, ₸', stop: 'Sold out', photo: 'Replace the photo', saved: 'Saved', teamHint: 'Ask the person to send /id to the bot and enter the number here.', addId: 'Telegram ID', give: 'Give access', revoke: 'Remove access', you: 'you',
    tablesHint: 'Print the code and put it on the table. It opens the menu with the table already set.', noBot: 'Set BOT_USERNAME in wrangler.jsonc and the QR codes appear here.', print: 'Print', toGuest: 'Guest screen', guest: 'Guest', staff: 'Restaurant', dark: 'Dark theme', light: 'Light theme', role: 'Role', keep: 'Keep it', photoLabel: 'Photo', noPhone: 'Only the administrator sees guest phone numbers.', split: 'Guest screen on the left, panel on the right. Place an order on the left and it appears here.', seats: n => `${n} seats`,
  },
};
export const STR = { ru, en };
export type Str = typeof ru;
export const ALLERGENS: Record<string, Record<Lang, string>> = {
  gluten: { ru: 'глютен', en: 'gluten' }, milk: { ru: 'молоко', en: 'milk' }, egg: { ru: 'яйцо', en: 'egg' }, nuts: { ru: 'орехи', en: 'nuts' }, fish: { ru: 'рыба', en: 'fish' }, molluscs: { ru: 'моллюски', en: 'molluscs' }, celery: { ru: 'сельдерей', en: 'celery' },
};
/** Те же правила, что на сервере: ошибку в имени или номере гость видит сразу, сервер всё равно проверяет сам. */
export const contactError = (name: string, phone: string) => { const n = phone.replace(/\D/g, '').length; return name.trim().length < 2 ? 'name' : n < 10 || n > 15 ? 'phone' : null; };
export const errText = (s: Str, code: string) => s.err[code] ?? s.err.server!;
export const TZ = 'Asia/Almaty'; // время всегда ресторана, даже если гость в другом поясе
export const money = (n: number, lang: Lang) => `${n.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US').replace(/\s/g, '\u00a0')}\u00a0₸`;
export const clock = (unix: number) => new Date(unix * 1000).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
export const dayName = (date: string, lang: Lang, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(`${date}T12:00:00Z`).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-GB', { ...o, timeZone: 'UTC' });
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

const HOURS: [string, string][][] = [[['12:00', '22:00']], [], [['12:00', '15:00'], ['18:00', '23:00']], [['12:00', '15:00'], ['18:00', '23:00']], [['12:00', '15:00'], ['18:00', '23:00']], [['12:00', '24:00']], [['12:00', '24:00']]];
export const closedOn = (date: string) => !HOURS[new Date(`${date}T12:00:00Z`).getUTCDay()]!.length;
export function openState(s: Str) {
  const h = HOURS[new Date(`${today()}T12:00:00Z`).getUTCDay()]!, t = clock(Date.now() / 1000), show = (x: string) => (x === '24:00' ? '00:00' : x);
  const cur = h.find(([a, b]) => t >= a && t < b), next = h.find(([a]) => t < a);
  return { text: h.map(([a, b]) => `${a}–${show(b)}`).join(', ') || s.closed, label: cur ? s.openTill(show(cur[1])) : next ? s.opensAt(next[0]) : s.closedToday };
}
