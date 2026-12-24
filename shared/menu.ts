export type Lang = 'ru' | 'en';
export type T = Record<Lang, string>;
export type Allergen = 'gluten' | 'milk' | 'egg' | 'nuts' | 'fish' | 'molluscs' | 'celery';
export type Ceramic = 'cream' | 'green' | 'wine' | 'terra';

export interface Dish {
  id: string;
  name: T;
  contents: T;
  allergens: Allergen[];
  price: number;
  photo?: string;
  ceramic: Ceramic;
  stopped?: boolean;
  /** Ведущее блюдо категории: крупное слово и фраза с сайта */
  word?: string;
  about?: T;
}
export interface Category { id: string; name: T; dishes: Dish[] }

export const ALLERGENS: Record<Allergen, T> = {
  gluten: { ru: 'глютен', en: 'gluten' }, milk: { ru: 'молоко', en: 'milk' }, egg: { ru: 'яйцо', en: 'egg' },
  nuts: { ru: 'орехи', en: 'nuts' }, fish: { ru: 'рыба', en: 'fish' }, molluscs: { ru: 'моллюски', en: 'molluscs' },
  celery: { ru: 'сельдерей', en: 'celery' },
};

const d = (id: string, price: number, ru: string, en: string, cru: string, cen: string, allergens: Allergen[], ceramic: Ceramic, more: Partial<Dish> = {}): Dish =>
  ({ id, price, name: { ru, en }, contents: { ru: cru, en: cen }, allergens, ceramic, ...more });

export const MENU: Category[] = [
  { id: 'antipasti', name: { ru: 'Закуски', en: 'Starters' }, dishes: [
    d('burrata', 4900, 'Буррата с томатами', 'Burrata e pomodorini', 'Буррата, томаты даттерини, базилик, оливковое масло, морская соль', 'Burrata, datterini tomatoes, basil, olive oil, flaky salt', ['milk'], 'green',
      { photo: 'burrata', word: 'Burrata', about: { ru: 'Открываем за столом над сладкими томатами.', en: 'Opened at the table over sweet datterini tomatoes.' } }),
    d('bruschetta', 2400, 'Брускетта с томатами', 'Tomato bruschetta', 'Хлеб на закваске, томаты, чеснок, базилик', 'Sourdough, tomatoes, garlic, basil', ['gluten'], 'terra'),
    d('vitello', 4600, 'Вителло тоннато', 'Vitello tonnato', 'Телятина, соус из тунца, каперсы, желток', 'Veal, tuna sauce, capers, egg yolk', ['fish', 'egg'], 'cream'),
    d('caponata', 2900, 'Капоната', 'Caponata', 'Баклажаны, сельдерей, томаты, каперсы, кедровые орехи', 'Aubergine, celery, tomatoes, capers, pine nuts', ['celery', 'nuts'], 'green'),
    d('focaccia', 1600, 'Фокачча с розмарином', 'Rosemary focaccia', 'Мука, оливковое масло, розмарин, морская соль', 'Flour, olive oil, rosemary, sea salt', ['gluten'], 'wine'),
  ] },
  { id: 'pasta', name: { ru: 'Паста', en: 'Pasta' }, dishes: [
    d('tagliatelle', 5900, 'Тальятелле с рагу', 'Handmade tagliatelle', 'Свежая паста, говяжье рагу, сельдерей, пармиджано', 'Fresh pasta, beef ragù, celery, Parmigiano', ['gluten', 'egg', 'milk', 'celery'], 'cream',
      { photo: 'tagliatelle', word: 'Tagliatelle', about: { ru: 'Нарезаны утром. Рагу стоит на плите со вчерашнего дня.', en: 'Cut this morning. The ragù has been on since yesterday.' } }),
    d('vongole', 6400, 'Спагетти вонголе', 'Spaghetti alle vongole', 'Спагетти, вонголе, чеснок, петрушка, белое вино', 'Spaghetti, clams, garlic, parsley, white wine', ['gluten', 'molluscs'], 'green', { stopped: true }),
    d('cacio', 4700, 'Качо э пепе', 'Cacio e pepe', 'Спагетти, пекорино, чёрный перец', 'Spaghetti, pecorino, black pepper', ['gluten', 'milk'], 'cream', { photo: 'cacio' }),
    d('lasagne', 5600, 'Лазанья болоньезе', 'Lasagne alla bolognese', 'Свежая паста, рагу, бешамель, пармиджано', 'Fresh pasta, ragù, béchamel, Parmigiano', ['gluten', 'milk', 'egg', 'celery'], 'terra'),
    d('gnocchi', 4900, 'Ньокки с песто', 'Gnocchi al pesto', 'Картофельные ньокки, базилик, кедровые орехи, пармиджано', 'Potato gnocchi, basil, pine nuts, Parmigiano', ['gluten', 'milk', 'nuts', 'egg'], 'wine'),
  ] },
  { id: 'pizza', name: { ru: 'Пицца', en: 'Pizza' }, dishes: [
    d('pizza', 4200, 'Маргарита', 'Margherita pizza', 'Томаты Сан-Марцано, фиор ди латте, базилик', 'San Marzano tomato, fior di latte, basil', ['gluten', 'milk'], 'cream',
      { photo: 'pizza', word: 'Margherita', about: { ru: 'Девяносто секунд в дровяной печи.', en: 'Ninety seconds in the wood oven.' } }),
    d('diavola', 5100, 'Дьявола', 'Diavola', 'Томаты, моцарелла, острая салями, чили', 'Tomato, mozzarella, spicy salami, chilli', ['gluten', 'milk'], 'terra'),
    d('formaggi', 5400, 'Четыре сыра', 'Quattro formaggi', 'Моцарелла, горгонзола, таледжо, пармиджано', 'Mozzarella, gorgonzola, taleggio, Parmigiano', ['gluten', 'milk'], 'green'),
    d('prosciutto', 5900, 'Прошутто и руккола', 'Prosciutto e rucola', 'Моцарелла, прошутто, руккола, пармиджано', 'Mozzarella, prosciutto, rocket, Parmigiano', ['gluten', 'milk'], 'cream'),
  ] },
  { id: 'secondi', name: { ru: 'Горячее', en: 'Mains' }, dishes: [
    d('risotto', 6800, 'Ризотто по-\u2060милански', 'Risotto alla milanese', 'Рис карнароли, шафран, мозговая косточка, пармиджано', 'Carnaroli rice, saffron, bone marrow, Parmigiano', ['milk', 'celery'], 'cream',
      { photo: 'risotto', word: 'Risotto', about: { ru: 'Шафран из Навелли. Мешаем восемнадцать минут.', en: 'Navelli saffron, stirred for eighteen minutes.' } }),
    d('branzino', 8900, 'Сибас из печи', 'Oven-baked branzino', 'Сибас, лимон, фенхель, оливки', 'Sea bass, lemon, fennel, olives', ['fish'], 'green'),
    d('tagliata', 9800, 'Тальята из говядины', 'Beef tagliata', 'Говядина, руккола, томаты, пармиджано', 'Beef, rocket, tomatoes, Parmigiano', ['milk'], 'wine'),
    d('parmigiana', 4800, 'Пармиджана из баклажанов', 'Aubergine parmigiana', 'Баклажаны, томаты, моцарелла, пармиджано, базилик', 'Aubergine, tomato, mozzarella, Parmigiano, basil', ['milk', 'gluten'], 'terra'),
  ] },
  { id: 'dolci', name: { ru: 'Десерты', en: 'Desserts' }, dishes: [
    d('tiramisu', 3200, 'Тирамису', 'Tiramisù', 'Савоярди, маскарпоне, эспрессо, какао', 'Savoiardi, mascarpone, espresso, cocoa', ['gluten', 'milk', 'egg'], 'wine',
      { photo: 'tiramisu', word: 'Tiramisu', about: { ru: 'Из квадратной формы Беллы, никогда не в стакане.', en: 'Bella’s square tin, never a glass.' } }),
    d('panna', 2600, 'Панна котта', 'Panna cotta', 'Сливки, ваниль, ягодный соус, желатин', 'Cream, vanilla, berry sauce, gelatine', ['milk'], 'cream'),
    d('cannoli', 2400, 'Канноли с рикоттой', 'Ricotta cannoli', 'Хрустящее тесто, рикотта, фисташки, цедра', 'Crisp pastry, ricotta, pistachio, citrus zest', ['gluten', 'milk', 'nuts'], 'green'),
  ] },
  { id: 'bar', name: { ru: 'Кофе и напитки', en: 'Coffee and drinks' }, dishes: [
    d('espresso', 1100, 'Эспрессо', 'Classic Italian espresso', 'Эспрессо, печенье амаретто', 'Espresso, amaretto biscuit', ['nuts', 'egg'], 'terra',
      { photo: 'espresso', word: 'Espresso', about: { ru: 'Короткий, плотный и горячий. Амаретто на блюдце.', en: 'Short, dense and hot, with an amaretto on the saucer.' } }),
    d('cappuccino', 1500, 'Капучино', 'Cappuccino', 'Эспрессо, молоко', 'Espresso, milk', ['milk'], 'terra'),
    d('limonata', 1800, 'Домашний лимонад', 'House lemonade', 'Лимон, вода, сахар, мята', 'Lemon, water, sugar, mint', [], 'cream'),
  ] },
];

/** Размеры и добавки: [id, название ru, en, доплата, по умолчанию] */
type Opt = [id: string, ru: string, en: string, delta: number, def?: boolean];
export const OPTIONS: Record<string, { size?: Opt[]; extra?: Opt[] }> = {};
const pasta: Opt[] = [['regular', 'Обычная, 280 г', 'Regular, 280 g', 0, true], ['large', 'Большая, 400 г', 'Large, 400 g', 1600]];
const pizza: Opt[] = [['25', '25 см', '25 cm', -900], ['33', '33 см', '33 cm', 0, true]];
const parm: Opt = ['parmesan', 'Ещё пармиджано', 'Extra Parmigiano', 500], chili: Opt = ['chilli', 'Чили', 'Chilli', 200];
const bread: Opt = ['bread', 'Хлеб на закваске', 'Sourdough bread', 600], buffalo: Opt = ['buffalo', 'Моцарелла буффало', 'Buffalo mozzarella', 1100], ham: Opt = ['ham', 'Прошутто', 'Prosciutto', 1300];
for (const id of ['tagliatelle', 'vongole', 'cacio', 'gnocchi']) OPTIONS[id] = { size: pasta, extra: [parm, chili, bread] };
for (const id of ['pizza', 'diavola', 'formaggi', 'prosciutto']) OPTIONS[id] = { size: pizza, extra: [buffalo, ham, chili] };
for (const id of ['burrata', 'caponata', 'vitello', 'branzino', 'tagliata', 'parmigiana', 'lasagne', 'risotto']) OPTIONS[id] = { extra: id === 'burrata' ? [bread, ham] : [bread, parm] };
OPTIONS.espresso = { size: [['single', 'Одинарный', 'Single', 0, true], ['double', 'Двойной', 'Double', 500]] };
OPTIONS.cappuccino = { size: [['250', '250 мл', '250 ml', 0, true], ['350', '350 мл', '350 ml', 400]] };
OPTIONS.limonata = { size: [['300', '300 мл', '300 ml', 0, true], ['1000', 'Графин 1 л', '1 l jug', 3200]] };

export const DISHES = MENU.flatMap(c => c.dishes);
