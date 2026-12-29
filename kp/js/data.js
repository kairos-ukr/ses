/* Довідники, типові тексти, каталог, шаблони та демо-пропозиції. */
(function () {
  'use strict';
  const KP = window.KP;
  const U = KP.util;
  const D = {};

  D.APP_VERSION = 1;
  D.IMG = 'assets/img/';

  // ---------- категорії обладнання ----------
  D.KINDS = {
    panel: { label: 'Сонячні панелі', short: 'Панелі', icon: 'panel', spec: 'w' },
    inverter: { label: 'Інвертори', short: 'Інвертори', icon: 'inverter', spec: 'kw' },
    battery: { label: 'Акумулятори', short: 'АКБ', icon: 'battery', spec: 'kwh' },
    mounting: { label: 'Конструкції', short: 'Конструкції', icon: 'mount' },
    protection: { label: 'Захист і автоматика', short: 'Захист', icon: 'shield' },
    cable: { label: 'Кабель', short: 'Кабель', icon: 'cable' },
    work: { label: 'Роботи', short: 'Роботи', icon: 'wrench' },
    logistics: { label: 'Логістика', short: 'Логістика', icon: 'truck' },
    other: { label: 'Інше', short: 'Інше', icon: 'box' },
  };
  D.UNITS = ['шт', 'набір', 'компл.', 'м', 'м²', 'послуга', 'год', 'кВт'];
  D.ITEM_MODES = [
    ['normal', 'К-сть × ціна'],
    ['lump', 'Фіксована сума'],
    ['actual', 'За фактом'],
    ['included', 'Включено'],
  ];
  D.STATUSES = {
    draft: { label: 'Чернетка' },
    sent: { label: 'Надіслано' },
    accepted: { label: 'Погоджено' },
    rejected: { label: 'Відхилено' },
  };
  D.PRICE_MODES = [
    ['full', 'Детально', 'Ціна за одиницю і сума по кожній позиції'],
    ['sums', 'Лише суми', 'Сума по кожній позиції, без ціни за одиницю'],
    ['groups', 'По групах', 'Підсумок для кожної групи позицій'],
    ['total', 'Лише загальна', 'Перелік без цін і загальна вартість'],
    ['none', 'Без цін', 'Тільки комплектація, без жодних сум'],
  ];
  D.ACCENTS = [
    ['#1769C2', 'RBP синій'],
    ['#0E8FC6', 'Блакитний'],
    ['#12936B', 'Зелений'],
    ['#E07A12', 'Помаранчевий'],
    ['#3B5B7E', 'Сталевий'],
    ['#7A4FD0', 'Фіолетовий'],
  ];
  D.COVERS = [
    { ref: D.IMG + 'cover-house.jpg', label: 'Будинок', fit: 'cover' },
    { ref: D.IMG + 'cover-roof.png', label: 'Дах (без фону)', fit: 'contain' },
  ];

  // ---------- типи систем і типові тексти ----------
  D.SYSTEMS = {
    hybrid: { label: 'Гібридна', title: 'Гібридна СЕС', subtitle: 'для власного споживання та резервного живлення', has: { pv: true, bat: true, grid: true } },
    ongrid: { label: 'Мережева', title: 'Мережева СЕС', subtitle: 'для власного споживання', has: { pv: true, bat: false, grid: true } },
    green: { label: 'Мережева, «зелений» тариф', title: 'Мережева СЕС', subtitle: 'під «зелений» тариф: продаж електроенергії в мережу', has: { pv: true, bat: false, grid: true } },
    offgrid: { label: 'Автономна', title: 'Автономна СЕС', subtitle: 'енергонезалежність без підключення до мережі', has: { pv: true, bat: true, grid: false } },
    backup: { label: 'Резервна', title: 'Система резервного живлення', subtitle: 'безперебійна робота під час відключень', has: { pv: false, bat: true, grid: true } },
  };

  D.PRESETS = {
    hybrid: {
      solutionTitle: 'Інженерне рішення для власного споживання та резерву',
      solution: [
        { icon: 'shield', title: 'Резервне живлення критичних споживачів', text: 'Електроенергія для освітлення, інтернету та іншого базового навантаження.' },
        { icon: 'zap', title: 'Робота навіть при відключеннях мережі', text: 'Система автоматично перемикається на акумулятори без участі користувача.' },
        { icon: 'trendDown', title: 'Менше електроенергії з мережі', text: 'Використання власної сонячної генерації впродовж доби.' },
        { icon: 'layers', title: 'Можливість масштабування', text: 'Систему можна розширити в майбутньому — додати панелі або акумулятори.' },
      ],
      schemeTitle: 'Логіка роботи гібридної СЕС',
      schemeIntro: 'Система автоматично обирає оптимальне джерело енергії: сонце, акумулятори або мережу.',
      modes: [
        { icon: 'sun', title: 'Економія вдень', text: 'Об’єкт живиться напряму від сонячних панелей, надлишок енергії заряджає акумулятори.' },
        { icon: 'moon', title: 'Запас на вечір', text: 'Накопичена енергія використовується ввечері — споживання з мережі зведено до мінімуму.' },
        { icon: 'zapOff', title: 'Блекаут', text: 'Система сама визначає зникнення напруги. Критичні прилади залишаються увімкненими.' },
      ],
    },
    hybridBusiness: {
      solutionTitle: 'Енергетична стабільність для вашого бізнесу',
      solution: [
        { icon: 'building', title: 'Безперервна робота бізнесу', text: 'Каси, холодильне обладнання, освітлення та зв’язок працюють під час відключень.' },
        { icon: 'coins', title: 'Нижчі витрати на електроенергію', text: 'Власна сонячна генерація зменшує закупівлю електроенергії за комерційним тарифом.' },
        { icon: 'zap', title: 'Автоматичне перемикання', text: 'Інвертор сам переходить на акумулятори без участі персоналу.' },
        { icon: 'layers', title: 'Можливість масштабування', text: 'Систему можна розширити зі зростанням навантаження.' },
      ],
    },
    // Мережева буває двох видів, принцип роботи різний (власник, 23.12.2026): ongrid — на власне споживання, green — «зелений» тариф
    ongrid: {
      solutionTitle: 'Власна генерація для зменшення рахунків',
      solution: [
        { icon: 'sun', title: 'Енергія сонця вдень', text: 'Сонячна генерація напряму живить ваші прилади — з мережі купуєте менше.' },
        { icon: 'coins', title: 'Менші рахунки', text: 'Що більше власної енергії споживаєте вдень, то менше купуєте з мережі.' },
        { icon: 'activity', title: 'Під ваше споживання', text: 'Потужність підбираємо під денне споживання об’єкта.' },
        { icon: 'home', title: 'Під ваш об’єкт', text: 'Кріплення й розташування панелей підбираємо під дах або ділянку.' },
      ],
      schemeTitle: 'Як працює станція на власне споживання',
      schemeIntro: 'Спершу об’єкт споживає енергію сонця, а чого не вистачає — бере з мережі.',
      modes: [
        { icon: 'sun', title: 'Вдень', text: 'Прилади працюють від сонця, з мережі берете лише те, чого не вистачає.' },
        { icon: 'moon', title: 'Увечері та вночі', text: 'Панелі не генерують, об’єкт живиться від мережі, як і раніше.' },
        { icon: 'info', title: 'Важливо', text: 'Без акумуляторів станція не працює під час відключення мережі.' },
      ],
    },
    green: {
      solutionTitle: 'Станція, яка живить об’єкт і заробляє',
      solution: [
        { icon: 'coins', title: 'Заробіток на сонці', text: 'Енергію, яку не спожили самі, віддаєте в мережу й отримуєте за неї гроші.' },
        { icon: 'sun', title: 'Власна енергія вдень', text: 'Спершу станція живить ваші прилади — з мережі купуєте менше.' },
        { icon: 'activity', title: 'Облік у два боки', text: 'Двосторонній лічильник окремо рахує віддану та спожиту енергію.' },
        { icon: 'home', title: 'Під ваш об’єкт', text: 'Кріплення й розташування панелей підбираємо під дах або ділянку.' },
      ],
      schemeTitle: 'Як працює станція під «зелений» тариф',
      schemeIntro: 'Спершу енергія сонця живить об’єкт, а надлишок ви продаєте в мережу.',
      modes: [
        { icon: 'sun', title: 'Вдень', text: 'Станція живить об’єкт, а надлишок енергії йде в мережу.' },
        { icon: 'coins', title: 'Продаж', text: 'За віддану енергію вам платять за «зеленим» тарифом відповідно до договору.' },
        { icon: 'info', title: 'Важливо', text: 'Без акумуляторів станція не працює під час відключення мережі.' },
      ],
    },
    offgrid: {
      solutionTitle: 'Повна енергонезалежність об’єкта',
      solution: [
        { icon: 'sun', title: 'Власна енергія', text: 'Об’єкт живиться від сонця та акумуляторів без підключення до мережі.' },
        { icon: 'battery', title: 'Енергія вдень і вночі', text: 'Надлишок денної генерації накопичується в акумуляторах для використання ввечері.' },
        { icon: 'pin', title: 'Для віддалених об’єктів', text: 'Рішення там, де мережі немає або підключення занадто дороге.' },
        { icon: 'layers', title: 'Масштабування', text: 'Можна додати панелі, акумулятори або резервний генератор.' },
      ],
      schemeTitle: 'Як працює автономна СЕС',
      schemeIntro: 'Панелі заряджають акумулятори, а інвертор забезпечує стабільну напругу для об’єкта.',
      modes: [
        { icon: 'sun', title: 'День', text: 'Панелі живлять об’єкт і паралельно заряджають акумулятори.' },
        { icon: 'moon', title: 'Ніч', text: 'Об’єкт живиться від енергії, накопиченої в акумуляторах.' },
        { icon: 'shield', title: 'Захист', text: 'Інвертор контролює заряд і захищає акумулятори від глибокого розряду.' },
      ],
    },
    backup: {
      solutionTitle: 'Безперебійне живлення без генератора',
      solution: [
        { icon: 'zap', title: 'Автоматичне перемикання', text: 'Під час відключення інвертор автоматично переходить на живлення від акумуляторів.' },
        { icon: 'battery', title: 'Запас енергії', text: 'Акумулятори заряджаються від мережі й чекають на відключення.' },
        { icon: 'home', title: 'Тиша і комфорт', text: 'Без пального, шуму та вихлопних газів.' },
        { icon: 'sun', title: 'Готовність до сонця', text: 'Систему можна доповнити сонячними панелями будь-коли.' },
      ],
      schemeTitle: 'Як працює резервне живлення',
      schemeIntro: 'Поки мережа є — акумулятори заряджаються. Зникла напруга — об’єкт живиться від них.',
      modes: [
        { icon: 'tower', title: 'Мережа є', text: 'Об’єкт живиться від мережі, акумулятори заряджаються.' },
        { icon: 'zapOff', title: 'Відключення', text: 'Інвертор автоматично перемикає живлення на акумулятори.' },
        { icon: 'refresh', title: 'Повернення мережі', text: 'Система повертається до мережі та дозаряджає акумулятори.' },
      ],
    },
  };
  D.preset = (sys, business) => {
    const base = D.PRESETS[sys] || D.PRESETS.hybrid;
    const biz = sys === 'hybrid' && business ? D.PRESETS.hybridBusiness : null;
    return Object.assign({}, D.PRESETS.hybrid, base, biz || {});
  };

  // ---------- розділи (блоки) ----------
  D.BLOCKS = {
    cover: { name: 'Обкладинка', icon: 'file', single: true, fixed: true },
    solution: { name: 'Рішення та переваги', icon: 'checkCircle', single: true },
    scheme: { name: 'Схема роботи', icon: 'activity', single: true },
    equipment: { name: 'Комплектація та вартість', icon: 'box', single: true },
    economics: { name: 'Економіка та окупність', icon: 'trendUp', single: true },
    timeline: { name: 'Етапи робіт', icon: 'calendar', single: true },
    warranty: { name: 'Гарантії', icon: 'shield', single: true },
    terms: { name: 'Умови співпраці', icon: 'file', single: true },
    about: { name: 'Про компанію', icon: 'award', single: true },
    gallery: { name: 'Фото об’єктів', icon: 'image' },
    custom: { name: 'Довільний розділ', icon: 'edit' },
    notes: { name: 'Примітки', icon: 'info' },
    contacts: { name: 'Контакти (фінал)', icon: 'phone', single: true },
  };

  D.blockData = (type, sys = 'hybrid', business = false) => {
    const P = D.preset(sys, business);
    switch (type) {
      case 'cover':
        return { eyebrow: 'Комерційна пропозиція', showParams: true, showClient: true, clientLabel: 'Підготовлено для' };
      case 'solution':
        return { kicker: 'Рішення', title: P.solutionTitle, intro: '', items: U.clone(P.solution) };
      case 'scheme':
        return { kicker: 'Як це працює', title: P.schemeTitle, intro: P.schemeIntro, showDiagram: true, modes: U.clone(P.modes) };
      case 'equipment':
        return { kicker: 'Комплектація', title: 'Комплектація та вартість', intro: '', showParams: true, notes: 'Комплектацію можна змінити (виробник, марка, потужність) залежно від потреб замовника.' };
      case 'economics':
        return { kicker: 'Економіка', title: 'Орієнтовний економічний ефект', yield: 1100, selfUse: business ? 90 : 70, tariff: business ? 8.5 : 4.32, exportPrice: 0, growth: 0, showChart: true, note: '' };
      case 'timeline':
        return {
          kicker: 'Етапи', title: 'Від огляду до запуску',
          // без строків: у КП не обіцяємо того, за що довелося б відповідати
          steps: [
            { title: 'Огляд', text: 'Оглядаємо дах, щитову та місце для обладнання' },
            { title: 'Розрахунок', text: 'Підбираємо обладнання під ваше споживання' },
            { title: 'Поставка', text: 'Привозимо обладнання та матеріали на об’єкт' },
            { title: 'Монтаж', text: 'Встановлюємо панелі, інвертор і захист' },
            { title: 'Запуск', text: 'Налаштовуємо, перевіряємо й показуємо, як користуватися' },
          ],
        };
      case 'warranty':
        return {
          kicker: 'Гарантії', title: 'Офіційна гарантія на обладнання',
          items: [
            { icon: 'inverter', label: 'Інвертор', value: '5 років', note: '' },
            { icon: 'panel', label: 'Сонячні панелі', value: '12 років', note: '' },
            { icon: 'battery', label: 'Акумулятори', value: '5 років', note: '' },
          ],
        };
      case 'terms':
        return {
          kicker: 'Умови', title: 'Умови співпраці', showValidity: true,
          rows: [
            { label: 'Умови оплати', value: '' },
            { label: 'Термін поставки', value: '' },
            { label: 'Термін монтажу', value: '' },
          ],
        };
      case 'about':
        return { kicker: 'Про нас', title: 'Трохи цифр, які скажуть більше за слова', showStats: true, showAdv: true, showClients: true, text: '' };
      case 'gallery':
        return { kicker: 'Портфоліо', title: 'Наші реалізовані об’єкти', cols: 3, images: [] };
      case 'custom':
        return { kicker: '', title: 'Новий розділ', text: '', image: '', imagePos: 'top', imageH: 70 };
      case 'notes':
        return { title: 'Примітки', text: '' };
      case 'contacts':
        return { title: 'Готові відповісти на ваші запитання', text: 'Зателефонуйте або напишіть нам — уточнимо деталі та підготуємо остаточний розрахунок.', showManager: true };
      default:
        return {};
    }
  };
  // Комплектація з цінами за замовчуванням починається з нової сторінки — «цінова» сторінка завжди цілісна
  D.makeBlock = (type, sys, business, enabled = true) => ({ id: U.uid('b'), type, enabled, newPage: type === 'equipment', data: D.blockData(type, sys, business) });

  // ---------- налаштування компанії ----------
  D.DEFAULT_SETTINGS = {
    company: {
      name: 'РБП ГРУП «Кайрос»',
      address: '35800, Україна, Рівненська обл., м. Острог, вул. Татарська, 2а',
      phones: ['067 386-30-60', '095 386-30-60', '093 386-30-60'],
      website: 'rbpgroup.com.ua',
      email: '',
      logo: D.IMG + 'logo.png',
    },
    managers: [],
    numbering: { prefix: 'КП-', next: 3, pad: 4 },
    defaults: {
      base: 'USD',
      currency: 'USD',
      rates: { USD: 41.5, EUR: 48, UAH: 1 },
      validDays: 14,
      accent: '#1769C2',
      autoVersionOnPrint: true,
      totalLabel: 'Орієнтовна вартість системи',
      totalNote: 'Ціни актуальні на дату формування пропозиції.',
    },
    about: {
      stats: [
        { value: '8+', label: 'років на енергоринку України' },
        { value: '750+', label: 'встановлених сонячних станцій' },
        { value: '7', label: 'областей із нашими станціями' },
      ],
      advantages: [
        { icon: 'home', title: 'Проєкт під ваш об’єкт', text: '' },
        { icon: 'layers', title: 'Обладнання та матеріали', text: '' },
        { icon: 'wrench', title: 'Власні монтажні бригади', text: '' },
        { icon: 'key', title: 'Запуск під ключ', text: '' },
      ],
      clientLogos: [],
    },
    lastBackup: null,
  };

  // ---------- каталог (з ваших КП) ----------
  const P = D.IMG + 'products/';
  D.DEFAULT_CATALOG = [
    { id: 'c-panel-longi-620', kind: 'panel', name: 'Сонячна панель', model: 'Longi LR8-66HGD-620M', desc: '620 Вт, двостороння (BF) + MC4 конектори', unit: 'шт', price: 134, mode: 'normal', specs: { w: 620 }, image: P + 'panel.jpg' },
    { id: 'c-inv-deye-6k', kind: 'inverter', name: 'Гібридний інвертор', model: 'Deye SUN-6K-SG05LP1-EU-AM2-P', desc: '6 кВт, однофазний', unit: 'шт', price: 1092, mode: 'normal', specs: { kw: 6, phases: 1 }, image: P + 'inverter.jpg' },
    { id: 'c-inv-deye-12k', kind: 'inverter', name: 'Гібридний інвертор 3ф', model: 'Deye SUN-12K-SG05LP3-EU-SM2', desc: '12 кВт, трифазний', unit: 'шт', price: 1950, mode: 'normal', specs: { kw: 12, phases: 3 }, image: P + 'inverter.jpg' },
    { id: 'c-bat-deye-f12', kind: 'battery', name: 'Акумуляторна батарея', model: 'Deye SE-F12-C', desc: 'LiFePO4, 51,2 В, 230 А·год, 11,8 кВт·год', unit: 'шт', price: 2076, mode: 'normal', specs: { kwh: 11.8 }, image: P + 'battery.png' },
    { id: 'c-bat-deye-f16', kind: 'battery', name: 'Акумуляторна батарея', model: 'Deye SE-F16-C', desc: 'LiFePO4, 51,2 В, 16 кВт·год', unit: 'шт', price: 2050, mode: 'normal', specs: { kwh: 16 }, image: P + 'battery.png' },
    { id: 'c-mount-roof', kind: 'mounting', name: 'Конструкція', model: 'Метал (оцинкований), кріплення', desc: '', unit: 'набір', price: 444, mode: 'normal', specs: {}, image: P + 'mounting.jpg' },
    { id: 'c-work-install', kind: 'work', name: 'Робота', model: 'Встановлення та запуск сонячної станції', desc: '', unit: 'послуга', price: 890, mode: 'lump', specs: {}, image: '' },
    { id: 'c-protect-acdc', kind: 'protection', name: 'Електричний захист', model: 'Система захисту AC і DC, автоматика, комутація', desc: '', unit: 'набір', price: 360, mode: 'normal', specs: {}, image: '' },
    { id: 'c-cable-pv6', kind: 'cable', name: 'Сонячний кабель', model: 'Кабель КВЕ DB+ 6 мм² у подвійній ізоляції', desc: '', unit: 'м', price: 2.05, mode: 'actual', specs: {}, image: P + 'cable-solar.jpg' },
    { id: 'c-cable-ac', kind: 'cable', name: 'Електрика', model: 'Кабель АВВГ/ПВС/СІП/ВВГ/ПВ3 + двостінна гофра', desc: '', unit: 'м', price: 0, mode: 'actual', specs: {}, image: P + 'cable-power.jpg' },
    { id: 'c-logistics', kind: 'logistics', name: 'Логістика', model: 'Доставка зі складів (Київ, Львів)', desc: '', unit: 'послуга', price: 216, mode: 'lump', specs: {}, image: '' },
  ];

  D.itemFrom = (c, qty = 1, over = {}) => Object.assign({
    id: U.uid('it'),
    catalogId: c.id || '',
    kind: c.kind || 'other',
    name: c.name || '',
    model: c.model || '',
    desc: c.desc || '',
    qty,
    unit: c.unit || 'шт',
    price: c.price == null ? 0 : c.price,
    mode: c.mode || 'normal',
    hidePrice: false,
    image: c.image || '',
    specs: U.clone(c.specs || {}),
    nomenclatureId: c.nomenclatureId || null,   // товар зі складу K-Core
  }, over);
  D.blankItem = () => D.itemFrom({ kind: 'other', name: '', model: '', unit: 'шт', price: 0 }, 1);

  // ---------- шаблони нових пропозицій ----------
  const install = (cat, opts = {}) => {
    const by = (id) => cat.find((c) => c.id === id);
    const list = [];
    const add = (id, qty, over) => { const c = by(id); if (c) list.push(D.itemFrom(c, qty, over)); };
    if (!opts.noMount) add('c-mount-roof', 1);
    add('c-work-install', 1);
    add('c-protect-acdc', 1);
    if (!opts.noPv) add('c-cable-pv6', 0);
    add('c-cable-ac', 0);
    add('c-logistics', 1);
    return list;
  };
  D.TEMPLATES = [
    {
      key: 'hybrid-home', name: 'Гібридна СЕС для дому', icon: 'home', sys: 'hybrid', business: false,
      desc: 'Панелі, гібридний інвертор і АКБ: резерв + економія.',
      title: 'Гібридна СЕС на дах', object: 'Приватний будинок',
      main: [['c-panel-longi-620', 10], ['c-inv-deye-6k', 1], ['c-bat-deye-f12', 1]],
      blocks: ['cover', 'solution', 'scheme', 'equipment', 'warranty', 'timeline', 'about', 'contacts'],
      off: ['economics', 'terms'],
    },
    {
      key: 'hybrid-business', name: 'Гібридна СЕС для бізнесу', icon: 'building', sys: 'hybrid', business: true,
      desc: 'Безперервна робота та менші витрати на електроенергію.',
      title: 'Гібридна сонячна електростанція', object: 'Комерційний об’єкт',
      main: [['c-inv-deye-12k', 1], ['c-bat-deye-f16', 1], ['c-panel-longi-620', 24]],
      blocks: ['cover', 'solution', 'scheme', 'equipment', 'economics', 'warranty', 'timeline', 'about', 'contacts'],
      off: ['terms'],
    },
    {
      key: 'ongrid', name: 'Мережева СЕС', icon: 'sun', sys: 'ongrid', business: false,
      desc: 'Без акумуляторів — для зменшення рахунків.',
      title: 'Мережева сонячна електростанція', object: '',
      main: [['c-panel-longi-620', 16]], extraMain: [{ kind: 'inverter', name: 'Мережевий інвертор', model: '', desc: 'вкажіть модель', unit: 'шт', price: 0, specs: { kw: 10, phases: 3 } }],
      blocks: ['cover', 'solution', 'scheme', 'equipment', 'economics', 'warranty', 'about', 'contacts'],
      off: ['timeline', 'terms'],
    },
    {
      key: 'backup', name: 'Резервне живлення', icon: 'battery', sys: 'backup', business: false,
      desc: 'Інвертор і акумулятори без панелей.',
      title: 'Система резервного живлення', object: 'Приватний будинок',
      main: [['c-inv-deye-6k', 1], ['c-bat-deye-f12', 1]],
      noMount: true, noPv: true,
      blocks: ['cover', 'solution', 'scheme', 'equipment', 'warranty', 'about', 'contacts'],
      off: ['timeline'],
    },
    {
      key: 'blank', name: 'Порожня пропозиція', icon: 'file', sys: 'hybrid', business: false,
      desc: 'Обкладинка і таблиця — решту додасте самі.',
      title: 'Сонячна електростанція', object: '',
      main: [], empty: true,
      blocks: ['cover', 'equipment', 'contacts'],
      off: ['solution', 'scheme', 'warranty', 'about'],
    },
  ];

  D.makeData = (tpl, settings, catalog, client = {}) => {
    const t = typeof tpl === 'string' ? D.TEMPLATES.find((x) => x.key === tpl) || D.TEMPLATES[0] : tpl;
    const def = settings.defaults;
    const sys = D.SYSTEMS[t.sys];
    const by = (id) => catalog.find((c) => c.id === id);
    const main = [];
    (t.main || []).forEach(([id, q]) => { const c = by(id); if (c) main.push(D.itemFrom(c, q)); });
    (t.extraMain || []).forEach((c) => main.push(D.itemFrom(c, 1)));
    const groups = t.empty
      ? [{ id: U.uid('g'), title: 'Обладнання', items: [] }]
      : [
        { id: U.uid('g'), title: t.sys === 'backup' ? 'Обладнання' : 'Ключове обладнання', items: main },
        { id: U.uid('g'), title: 'Монтаж та інженерія', items: install(catalog, t) },
      ];
    const blocks = t.blocks.map((type) => D.makeBlock(type, t.sys, t.business, true));
    (t.off || []).forEach((type) => blocks.splice(blocks.length - 1, 0, D.makeBlock(type, t.sys, t.business, false)));
    return {
      number: '',
      date: U.today(),
      validDays: def.validDays,
      client: { name: client.name || '', phone: '', location: client.location || '', object: client.object || t.object || '' },
      manager: { name: '', phone: '', email: '' },
      system: { type: t.sys, business: !!t.business, title: t.title || sys.title, subtitle: sys.subtitle, showPower: true, highlight: '', auto: true, pvKw: null, invKw: null, batKwh: null },
      groups,
      pricing: {
        mode: 'full', base: def.base, currency: def.currency, rates: U.clone(def.rates), equivalent: false,
        discountType: 'percent', discount: 0, vat: 'none', vatRate: 20,
        totalLabel: def.totalLabel, totalNote: def.totalNote,
      },
      blocks,
      theme: { accent: def.accent, coverStyle: 'photo', coverImage: D.COVERS[0].ref, coverFit: 'cover', thumbs: true, numbering: true, headerFooter: true },
    };
  };

  // Доповнює відсутні поля (імпорт, старі версії) — щоб редактор і верстка не падали
  D.normalize = (d, settings) => {
    const def = (settings || D.DEFAULT_SETTINGS).defaults;
    d.client = Object.assign({ name: '', phone: '', location: '', object: '' }, d.client);
    d.manager = Object.assign({ name: '', phone: '', email: '' }, d.manager);
    d.system = Object.assign({ type: 'hybrid', business: false, title: 'Сонячна електростанція', subtitle: '', showPower: true, highlight: '', auto: true, pvKw: null, invKw: null, batKwh: null }, d.system);
    d.pricing = Object.assign({ mode: 'full', base: def.base, currency: def.currency, rates: U.clone(def.rates), equivalent: false, discountType: 'percent', discount: 0, vat: 'none', vatRate: 20, totalLabel: def.totalLabel, totalNote: def.totalNote }, d.pricing);
    d.pricing.rates = Object.assign(U.clone(def.rates), d.pricing.rates);
    d.theme = Object.assign({ accent: def.accent, coverStyle: 'photo', coverImage: D.COVERS[0].ref, coverFit: 'cover', thumbs: true, numbering: true, headerFooter: true }, d.theme);
    d.groups = (d.groups || []).map((g) => Object.assign({ id: U.uid('g'), title: 'Група', items: [] }, g));
    d.groups.forEach((g) => { g.items = (g.items || []).map((it) => Object.assign(D.blankItem(), it, { specs: Object.assign({}, it.specs) })); });
    d.blocks = (d.blocks || []).filter((b) => D.BLOCKS[b.type]);
    d.blocks.forEach((b) => { b.id = b.id || U.uid('b'); b.enabled = b.enabled !== false; b.newPage = !!b.newPage; b.data = Object.assign(D.blockData(b.type, d.system.type, d.system.business), b.data); });
    if (!d.blocks.some((b) => b.type === 'cover')) d.blocks.unshift(D.makeBlock('cover', d.system.type));
    const ci = d.blocks.findIndex((b) => b.type === 'cover');
    if (ci > 0) d.blocks.unshift(d.blocks.splice(ci, 1)[0]);
    if (d.number == null) d.number = '';
    if (!d.date) d.date = U.today();
    if (d.validDays == null) d.validDays = def.validDays;
    return d;
  };

  // ---------- демо: ваші дві КП у новому дизайні ----------
  D.demos = (settings) => {
    const def = settings.defaults;
    const it = (o) => Object.assign({ id: U.uid('it'), catalogId: '', desc: '', hidePrice: false, image: '', specs: {}, mode: 'normal', qty: 1 }, o);
    const pricing = () => ({
      mode: 'full', base: 'USD', currency: 'USD', rates: U.clone(def.rates), equivalent: false,
      discountType: 'percent', discount: 0, vat: 'none', vatRate: 20,
      totalLabel: 'Орієнтовна вартість системи', totalNote: 'Ціни актуальні на дату формування пропозиції.',
    });
    const blocks = (sys, list, off, patch = {}) => {
      const bs = list.map((t) => D.makeBlock(t, sys, false, true));
      off.forEach((t) => bs.splice(bs.length - 1, 0, D.makeBlock(t, sys, false, false)));
      bs.forEach((b) => { if (patch[b.type]) Object.assign(b.data, patch[b.type]); });
      return bs;
    };

    const mezhyrich = {
      number: 'КП-0002',
      date: '2026-10-28',
      validDays: 14,
      client: { name: 'Паюк Тетяна', phone: '', location: 'с. Межиріч', object: 'Приватний будинок' },
      manager: { name: '', phone: '', email: '' },
      system: { type: 'hybrid', business: false, title: 'Гібридна СЕС на дах', subtitle: 'для власного споживання та резервного живлення', showPower: true, highlight: '', auto: true, pvKw: null, invKw: null, batKwh: null },
      groups: [
        {
          id: U.uid('g'), title: 'Ключове обладнання', items: [
            it({ catalogId: 'c-panel-longi-620', kind: 'panel', name: 'Сонячна панель', model: 'Longi LR8-66HGD-620M BF', desc: '620 Вт + MC4 конектори', qty: 10, unit: 'шт', price: 134, specs: { w: 620 }, image: P + 'panel.jpg' }),
            it({ catalogId: 'c-inv-deye-6k', kind: 'inverter', name: 'Гібридний інвертор', model: 'Deye SUN-6K-SG05LP1-EU-AM2-P', desc: '6 кВт, однофазний', qty: 1, unit: 'шт', price: 1092, specs: { kw: 6, phases: 1 }, image: P + 'inverter.jpg' }),
            it({ catalogId: 'c-bat-deye-f12', kind: 'battery', name: 'Акумуляторна батарея', model: 'Deye SE-F12-C', desc: 'LiFePO4, 51,2 В, 230 А·год, 11,8 кВт·год', qty: 1, unit: 'шт', price: 2076, specs: { kwh: 11.8 }, image: P + 'battery.png' }),
          ],
        },
        {
          id: U.uid('g'), title: 'Монтаж та інженерія', items: [
            it({ kind: 'mounting', name: 'Конструкція', model: 'Метал (оцинкований), кріплення', qty: 1, unit: 'набір', price: 444, image: P + 'mounting.jpg' }),
            it({ kind: 'work', name: 'Робота', model: 'Встановлення та запуск сонячної станції', qty: 1, unit: 'послуга', price: 890, mode: 'lump' }),
            it({ kind: 'protection', name: 'Електричний захист', model: 'Система захисту AC і DC, автоматика, комутація', qty: 1, unit: 'набір', price: 360 }),
            it({ kind: 'cable', name: 'Сонячний кабель', model: 'Кабель КВЕ DB+ 6 мм² у подвійній ізоляції', qty: 0, unit: 'м', price: 2.05, mode: 'actual', image: P + 'cable-solar.jpg' }),
            it({ kind: 'cable', name: 'Електрика', model: 'Кабель АВВГ/ПВС/СІП/ВВГ/ПВ3 + двостінна гофра', qty: 0, unit: 'м', price: 0, mode: 'actual', image: P + 'cable-power.jpg' }),
            it({ kind: 'logistics', name: 'Логістика', model: 'Доставка зі складів (Київ, Львів)', qty: 1, unit: 'послуга', price: 216, mode: 'lump' }),
          ],
        },
      ],
      pricing: pricing(),
      blocks: blocks('hybrid', ['cover', 'solution', 'scheme', 'equipment', 'warranty', 'about', 'contacts'], ['economics', 'timeline', 'terms']),
      theme: { accent: def.accent, coverStyle: 'photo', coverImage: D.IMG + 'cover-house.jpg', coverFit: 'cover', thumbs: true, numbering: true, headerFooter: true },
    };

    const kvasyliv = {
      number: 'КП-0001',
      date: '2026-09-22',
      validDays: 14,
      client: { name: 'Магазин', phone: '', location: 'Квасилів', object: 'Магазин' },
      manager: { name: '', phone: '', email: '' },
      system: { type: 'hybrid', business: true, title: 'Гібридна сонячна електростанція', subtitle: 'для власного споживання та резервного живлення', showPower: true, highlight: '', auto: true, pvKw: null, invKw: null, batKwh: null },
      groups: [
        {
          id: U.uid('g'), title: 'Ключове обладнання', items: [
            it({ kind: 'inverter', name: 'Гібридний інвертор 3ф', model: 'Deye SUN-12K-SG05LP3-EU-SM2', desc: '12 кВт, трифазний', qty: 1, unit: 'шт', price: 1950, specs: { kw: 12, phases: 3 }, image: P + 'inverter.jpg' }),
            it({ kind: 'battery', name: 'АКБ', model: 'Deye SE-F16-C', desc: 'LiFePO4, 16 кВт·год', qty: 1, unit: 'шт', price: 2050, specs: { kwh: 16 }, image: P + 'battery.png' }),
            it({ kind: 'panel', name: 'Сонячна панель', model: 'Longi Solar LR8-66HGD-620M', desc: '620 Вт', qty: 24, unit: 'шт', price: 115, specs: { w: 620 }, image: P + 'panel.jpg' }),
          ],
        },
        {
          id: U.uid('g'), title: 'Монтаж та інженерія', items: [
            it({ kind: 'mounting', name: 'Конструкція', model: 'Метал (оцинк.), кріплення', qty: 1, unit: 'набір', price: 840, image: P + 'mounting.jpg' }),
            it({ kind: 'work', name: 'Робота', model: 'Встановлення та запуск сонячної станції', qty: 1, unit: 'послуга', price: 1300, mode: 'lump' }),
            it({ kind: 'protection', name: 'Електричний захист', model: 'Система захисту, автоматика, комутація', qty: 1, unit: 'набір', price: 450 }),
            it({ kind: 'cable', name: 'Сонячний кабель', model: 'Кабель КВЕ DB+ 6 мм² у подвійній ізоляції', qty: 0, unit: 'м', price: 1.7, mode: 'actual', image: P + 'cable-solar.jpg' }),
            it({ kind: 'cable', name: 'Електрика', model: 'Силовий кабель', qty: 0, unit: 'м', price: 0, mode: 'actual', image: P + 'cable-power.jpg' }),
            it({ kind: 'logistics', name: 'Логістика', model: 'Доставка обладнання', qty: 1, unit: 'послуга', price: 160, mode: 'lump' }),
          ],
        },
      ],
      pricing: pricing(),
      blocks: blocks('hybrid', ['cover', 'solution', 'scheme', 'equipment', 'warranty', 'about', 'contacts'], ['economics', 'timeline', 'terms'], {
        equipment: { notes: 'Комплектація може змінюватися залежно від потреб та наявності обладнання.\nКабель оплачується за фактом використання (якщо не вказано метраж).' },
      }),
      theme: { accent: '#3B5B7E', coverStyle: 'photo', coverImage: D.IMG + 'cover-roof.png', coverFit: 'contain', thumbs: true, numbering: true, headerFooter: true },
    };

    const now = Date.now();
    return [
      { id: 'demo-mezhyrich', createdAt: now - 3600e3, updatedAt: now - 3600e3, status: 'draft', versionNo: 0, savedHash: '', data: mezhyrich },
      { id: 'demo-kvasyliv', createdAt: now - 37 * 86400e3, updatedAt: now - 37 * 86400e3, status: 'sent', versionNo: 0, savedHash: '', data: kvasyliv },
    ];
  };

  KP.data = D;
})();
