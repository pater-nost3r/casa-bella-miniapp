export type Lang = 'ru' | 'en';
export type T = Record<Lang, string>;
export type Role = 'guest' | 'admin' | 'kitchen';
export type OrderStatus = 'accepted' | 'cooking' | 'ready' | 'done' | 'cancelled';
export type BookingStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled';
export type Payment = 'on_receipt' | 'test_card';

export interface OptionDto { id: string; kind: 'size' | 'extra'; name: T; delta: number; def: boolean }
export interface DishDto {
  id: string; name: T; about: T | null; word: string | null; contents: T; allergens: string[];
  price: number; photo: string | null; ceramic: string; featured: boolean; stopped: boolean; options: OptionDto[];
}
export interface CategoryDto { id: string; name: T; dishes: DishDto[] }

export interface CartItem { dish: string; options: string[]; qty: number; comment?: string }
export interface QuoteLine { index: number; name: T; options: T[]; qty: number; unit: number; sum: number; problem: null | 'gone' | 'stopped' }
export interface Quote { lines: QuoteLine[]; subtotal: number; discount: number; total: number; promo: null | { code: string; percent: number; ok: boolean; reason: null | 'unknown' | 'min'; min: number } }

export interface OrderDto {
  id: number; kind: 'pickup' | 'table'; table: number | null; readyAt: number | null; name: string; phone?: string; comment: string | null;
  status: OrderStatus; subtotal: number; discount: number; total: number; promo: string | null; payment: Payment; paid: boolean; createdAt: number;
  items: { dish: string; name: T; options: { id: string; name: T }[]; qty: number; unit: number; comment: string | null }[];
  events: { status: OrderStatus; at: number }[];
}
export interface BookingDto { id: string; table: number; date: string; time: string; guests: number; name: string; phone?: string; wishes: string | null; status: BookingStatus; createdAt: number }
export interface Me {
  id: number; name: string; phone: string | null; lang: Lang; role: Role; demo: boolean; testPay: boolean; canMessage: boolean;
  open: { now: boolean; pickup: number[] }; // pickup: времена получения, unix-секунды
}
