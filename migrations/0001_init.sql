-- Casa Bella Mini App. Деньги: целые тенге. Время: unix-секунды UTC, слоты броней: местное время ресторана.
-- scope: '' для настоящих данных, 'd_…' для одной демо-сессии. Демо никогда не видит и не меняет чужие строки.
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id INTEGER PRIMARY KEY,               -- Telegram user id из проверенного initData, у демо отрицательный
  scope TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  phone TEXT,
  lang TEXT NOT NULL DEFAULT 'ru' CHECK (lang IN ('ru','en')),
  can_message INTEGER NOT NULL DEFAULT 0, -- гость запускал бота, ему можно писать
  created_at INTEGER NOT NULL
);

CREATE TABLE staff (
  user_id INTEGER PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('admin','kitchen')),
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY, sort INTEGER NOT NULL,
  name_ru TEXT NOT NULL, name_en TEXT NOT NULL
);

CREATE TABLE dishes (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id),
  sort INTEGER NOT NULL,
  name_ru TEXT NOT NULL, name_en TEXT NOT NULL,
  about_ru TEXT, about_en TEXT, word TEXT, -- фраза и крупное слово ведущего блюда
  contents_ru TEXT NOT NULL, contents_en TEXT NOT NULL,
  allergens TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(allergens)),
  price INTEGER NOT NULL CHECK (price > 0),
  photo_key TEXT,                       -- 'r2:…' объект в R2 или имя готового фото в /img
  ceramic TEXT NOT NULL DEFAULT 'cream', -- цвет тарелки, пока фото нет
  featured INTEGER NOT NULL DEFAULT 0,
  stopped INTEGER NOT NULL DEFAULT 0,   -- стоп-лист
  updated_at INTEGER NOT NULL
);
CREATE INDEX dishes_by_category ON dishes(category_id, sort);

-- Размеры и добавки: price_delta прибавляется к цене блюда на сервере.
CREATE TABLE dish_options (
  id TEXT PRIMARY KEY,
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('size','extra')),
  name_ru TEXT NOT NULL, name_en TEXT NOT NULL,
  price_delta INTEGER NOT NULL DEFAULT 0,
  is_default INTEGER NOT NULL DEFAULT 0,
  stopped INTEGER NOT NULL DEFAULT 0
);
-- Цены и стоп-лист, изменённые внутри демо-сессии.
CREATE TABLE demo_dishes (
  scope TEXT NOT NULL, dish_id TEXT NOT NULL REFERENCES dishes(id),
  price INTEGER, stopped INTEGER,
  PRIMARY KEY (scope, dish_id)
) WITHOUT ROWID;

CREATE INDEX options_by_dish ON dish_options(dish_id, kind);

CREATE TABLE tables (
  id INTEGER PRIMARY KEY,               -- номер стола
  seats INTEGER NOT NULL CHECK (seats > 0),
  qr_token TEXT NOT NULL UNIQUE,        -- в QR лежит токен, а не номер: стол нельзя подобрать
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE promo_codes (
  code TEXT PRIMARY KEY COLLATE NOCASE,
  percent INTEGER NOT NULL CHECK (percent BETWEEN 1 AND 100),
  min_total INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL REFERENCES users(id),
  idempotency_key TEXT NOT NULL,        -- создаётся один раз на оформление
  kind TEXT NOT NULL CHECK (kind IN ('pickup','table')),
  table_id INTEGER REFERENCES tables(id),
  ready_at INTEGER,                     -- NULL: как можно скорее
  guest_name TEXT NOT NULL, phone TEXT NOT NULL, comment TEXT,
  status TEXT NOT NULL DEFAULT 'accepted'
    CHECK (status IN ('accepted','cooking','ready','done','cancelled')),
  subtotal INTEGER NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL,
  promo_code TEXT REFERENCES promo_codes(code),
  payment TEXT NOT NULL CHECK (payment IN ('on_receipt','test_card')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','test_paid')),
  updated_by INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE (user_id, idempotency_key),    -- повторное нажатие вернёт тот же заказ
  CHECK ((kind = 'table') = (table_id IS NOT NULL)),
  CHECK (total = subtotal - discount AND total >= 0)
);
CREATE INDEX orders_by_status ON orders(scope, status, created_at);
CREATE INDEX orders_by_user ON orders(user_id, created_at DESC);

-- Названия и цены копируются в заказ: правка меню не меняет историю.
CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  dish_id TEXT NOT NULL,
  name_ru TEXT NOT NULL, name_en TEXT NOT NULL,
  options TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(options)),
  qty INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 20),
  unit_price INTEGER NOT NULL,
  comment TEXT
);
CREATE INDEX items_by_order ON order_items(order_id);

CREATE TABLE order_events (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL, actor_id INTEGER, created_at INTEGER NOT NULL
);

CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL REFERENCES users(id),
  idempotency_key TEXT NOT NULL,
  table_id INTEGER NOT NULL REFERENCES tables(id),
  date TEXT NOT NULL, time TEXT NOT NULL, -- 2027-01-15, 19:30
  guests INTEGER NOT NULL CHECK (guests BETWEEN 1 AND 10),
  guest_name TEXT NOT NULL, phone TEXT NOT NULL, wishes TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','confirmed','declined','cancelled')),
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX bookings_by_date ON bookings(scope, date, time);
-- Один гость не держит две активные брони на одно время.
CREATE UNIQUE INDEX booking_once ON bookings(user_id, date, time) WHERE status IN ('pending','confirmed');

-- Бронь занимает 4 получасовых слота. Первичный ключ не даёт занять слот дважды:
-- вставка идёт одним D1 batch вместе с bookings, при конфликте откатывается всё.
CREATE TABLE booking_slots (
  scope TEXT NOT NULL DEFAULT '',
  table_id INTEGER NOT NULL REFERENCES tables(id),
  date TEXT NOT NULL, slot TEXT NOT NULL,
  booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  PRIMARY KEY (scope, table_id, date, slot)
) WITHOUT ROWID;

-- Отмена и отказ освобождают стол сами.
CREATE TRIGGER booking_release AFTER UPDATE OF status ON bookings
WHEN NEW.status IN ('cancelled','declined')
BEGIN DELETE FROM booking_slots WHERE booking_id = NEW.id; END;

-- Очередь сообщений бота: сбой Telegram не ломает заказ, dedupe_key не даёт отправить дважды.
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  chat_id INTEGER NOT NULL, payload TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX outbox_waiting ON outbox(locked_until) WHERE sent_at IS NULL;

-- История и сообщения пишутся в той же транзакции, что и сама перемена статуса.
CREATE TRIGGER order_created AFTER INSERT ON orders
BEGIN
  INSERT INTO order_events (order_id, status, actor_id, created_at) VALUES (NEW.id, NEW.status, NEW.user_id, NEW.created_at);
  INSERT OR IGNORE INTO outbox (dedupe_key, chat_id, payload, created_at)
    SELECT 'staff:order:' || NEW.id || ':' || s.user_id, s.user_id, json_object('t', 'order_new', 'id', NEW.id), NEW.created_at
    FROM staff s JOIN users u ON u.id = s.user_id WHERE s.active = 1 AND u.can_message = 1 AND NEW.scope = '';
  INSERT OR IGNORE INTO outbox (dedupe_key, chat_id, payload, created_at)
    SELECT 'order:' || NEW.id || ':' || NEW.status, u.id, json_object('t', 'order', 'id', NEW.id, 'status', NEW.status), NEW.created_at
    FROM users u WHERE u.id = NEW.user_id AND u.can_message = 1 AND NEW.scope = '';
END;

CREATE TRIGGER order_moved AFTER UPDATE OF status ON orders WHEN OLD.status <> NEW.status
BEGIN
  INSERT INTO order_events (order_id, status, actor_id, created_at) VALUES (NEW.id, NEW.status, NEW.updated_by, NEW.updated_at);
  INSERT OR IGNORE INTO outbox (dedupe_key, chat_id, payload, created_at)
    SELECT 'order:' || NEW.id || ':' || NEW.status, u.id, json_object('t', 'order', 'id', NEW.id, 'status', NEW.status), NEW.updated_at
    FROM users u WHERE u.id = NEW.user_id AND u.can_message = 1 AND NEW.scope = '';
END;

CREATE TRIGGER booking_created AFTER INSERT ON bookings
BEGIN
  INSERT OR IGNORE INTO outbox (dedupe_key, chat_id, payload, created_at)
    SELECT 'staff:booking:' || NEW.id || ':' || s.user_id, s.user_id, json_object('t', 'booking_new', 'id', NEW.id), NEW.created_at
    FROM staff s JOIN users u ON u.id = s.user_id WHERE s.active = 1 AND s.role = 'admin' AND u.can_message = 1 AND NEW.scope = '';
  INSERT OR IGNORE INTO outbox (dedupe_key, chat_id, payload, created_at)
    SELECT 'booking:' || NEW.id || ':' || NEW.status, u.id, json_object('t', 'booking', 'id', NEW.id, 'status', NEW.status), NEW.created_at
    FROM users u WHERE u.id = NEW.user_id AND u.can_message = 1 AND NEW.scope = '';
END;

CREATE TRIGGER booking_moved AFTER UPDATE OF status ON bookings WHEN OLD.status <> NEW.status
BEGIN
  INSERT OR IGNORE INTO outbox (dedupe_key, chat_id, payload, created_at)
    SELECT 'booking:' || NEW.id || ':' || NEW.status, u.id, json_object('t', 'booking', 'id', NEW.id, 'status', NEW.status), NEW.updated_at
    FROM users u WHERE u.id = NEW.user_id AND u.can_message = 1 AND NEW.scope = '';
  INSERT OR IGNORE INTO outbox (dedupe_key, chat_id, payload, created_at)
    SELECT 'staff:booking:' || NEW.id || ':cancelled:' || s.user_id, s.user_id, json_object('t', 'booking_off', 'id', NEW.id), NEW.updated_at
    FROM staff s JOIN users u ON u.id = s.user_id WHERE NEW.status = 'cancelled' AND s.active = 1 AND s.role = 'admin' AND u.can_message = 1 AND NEW.scope = '';
END;
