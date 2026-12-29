// =====================================================================
//  K-CORE · Меню програми — один опис для бічного меню та пошуку Ctrl+K
//
//  MAIN_NAV — головне меню CRM: основні розділи чотирма частинами
//  (Робота, Продажі, Виконання, Компанія). «Забезпечення», «Склад» і
//  «Працівники» мають свої розділи — вони йдуть вкладками під верхньою
//  смугою (WorkspaceShell), а на телефоні — знизу екрана. Описані тут же
//  (SUPPLY_SECTIONS, INVENTORY_SECTIONS, STAFF_SECTIONS), активний — в
//  адресі (?tab=…).
//
//  match(path)  — чи пункт активний для поточної адреси.
//  show(auth)   — кому пункт видно (за роллю з useAuth).
// =====================================================================

import {
    FaUsers, FaHardHat, FaWarehouse, FaLock, FaExchangeAlt, FaShoppingCart, FaToolbox, FaTags, FaSitemap,
    FaCalendarAlt, FaUmbrellaBeach, FaHistory, FaUserShield, FaSun, FaCoins, FaCar, FaTruckLoading, FaWallet, FaFileInvoiceDollar,
    FaMobileAlt,
    NavToday, NavTasks, NavPlanning, NavLeads, NavClients, NavOffers, NavObjects, NavSupply, NavStock, NavTeam,
    NavPayments, NavAnalytics, NavDocuments, NavPartners, NavAccess,
} from './ui/icons';
import { FIRST_PAGE } from './domain/access';

const starts = (...prefixes) => (path) => prefixes.some(p => path === p || path.startsWith(`${p}/`));

/** Чи відкритий людині CRM: офіс і адміністратори з бодай одним розділом. Монтажник — лише «Монтаж». */
export const hasCrm = (auth) => !!auth?.isOffice && Object.keys(auth.perms || {}).length > 0;

/** Головна сторінка після входу: «Сьогодні» або перший відкритий розділ; монтажник — «Монтаж». */
export const homePath = (auth) => {
    if (!hasCrm(auth)) return '/m';
    const first = FIRST_PAGE.find(([section]) => auth.can(section));
    return first ? first[1] : '/tasks';
};

// Чотири частини меню — за дизайн-картою (власник 28.12.2026)
export const NAV_GROUPS = [
    { key: 'work', label: 'Робота' },
    { key: 'sales', label: 'Продажі' },
    { key: 'delivery', label: 'Виконання' },
    { key: 'company', label: 'Компанія' },
];

// group — частина меню; section — розділ доступів (domain/access), що відкриває пункт
export const MAIN_NAV = [
    { key: 'today', group: 'work', label: 'Сьогодні', icon: NavToday, to: '/today', match: starts('/today'), section: 'today' },
    { key: 'myday', group: 'work', label: 'Монтаж', icon: FaSun, to: '/m', match: starts('/m'), show: (a) => !hasCrm(a) },
    { key: 'tasks', group: 'work', label: 'Задачі', icon: NavTasks, to: '/tasks', match: starts('/tasks'), show: hasCrm },
    { key: 'planning', group: 'work', label: 'Планування', icon: NavPlanning, to: '/planning', match: starts('/planning'), show: (a) => hasCrm(a) && (a.can('objects') || a.can('schedule')) },

    { key: 'leads', group: 'sales', label: 'Ліди', icon: NavLeads, to: '/leads', match: starts('/leads'), section: 'leads' },
    { key: 'clients', group: 'sales', label: 'Клієнти', icon: NavClients, to: '/clients', match: starts('/clients'), section: 'clients' },
    { key: 'offers', group: 'sales', label: 'Пропозиції', icon: NavOffers, to: '/offers', match: starts('/offers'), section: 'offers' },

    { key: 'installations', group: 'delivery', label: "Об'єкти", icon: NavObjects, to: '/installations', match: starts('/installations', '/project', '/reports', '/equipment'), section: 'objects' },
    { key: 'provisioning', group: 'delivery', label: 'Забезпечення', icon: NavSupply, to: '/provisioning', match: starts('/provisioning'), show: (a) => sectionsFor(SUPPLY_SECTIONS, a).length > 0 },
    { key: 'inventory', group: 'delivery', label: 'Склад', icon: NavStock, to: '/inventory', match: starts('/inventory', '/products'), show: (a) => sectionsFor(INVENTORY_SECTIONS, a).length > 0 },
    { key: 'employees', group: 'delivery', label: 'Працівники', icon: NavTeam, to: '/employees', match: starts('/employees'), show: (a) => STAFF_SECTIONS.some(s => a.can(s.section)) },

    { key: 'payments', group: 'company', label: 'Платежі', icon: NavPayments, to: '/payments', match: starts('/payments'), section: 'payments' },
    { key: 'analytics', group: 'company', label: 'Аналітика', icon: NavAnalytics, to: '/analytics', match: starts('/analytics'), section: 'analytics' },
    { key: 'documents', group: 'company', label: 'Документи', icon: NavDocuments, to: '/documents', match: starts('/documents'), section: 'documents' },
    { key: 'partners', group: 'company', label: 'Партнерство', icon: NavPartners, to: '/partners', match: starts('/partners', '/partner-project'), section: 'partners' },
    { key: 'access', group: 'company', label: 'Доступи', icon: NavAccess, to: '/admin', match: (p) => p === '/admin' || p.startsWith('/admin/'), show: (a) => a.isOffice && (a.can('access') || a.can('settings')) },
];

/* Хто працює зі складом, а не з клієнтами (комірник, закупівля), — тому матеріали перші */
const STORE_FIRST = ['today', 'inventory', 'provisioning', 'planning', 'tasks'];
const isStoreRole = (a) => !a.unrestricted && a.can('stock', 'edit') && !a.can('leads');

/* Робочі простори матеріалів. Розрахунок у них спільний (domain/supply), а люди різні:
     «Забезпечення» — офіс: що треба об'єктам і що докупити;
     «Склад»        — комірник: що видати, що лежить, що відкладено.
   group  — частина розділів (між ними риска у вкладках); section — розділ доступів (or — або цей);
   action — підпис головної кнопки в шапці (якщо є), search — чи є пошук;
   table  — сторінка-таблиця гортається всередині себе;
   views  — вигляди всередині розділу (?view=…) зі своїми action і search. */
export const SUPPLY_SECTIONS = [
    { id: 'objects', label: "Об'єкти", icon: FaHardHat, title: "Матеріали об'єктів", section: 'provisioning', search: "Об'єкт, номер, клієнт, місто…" },
    { id: 'need', label: 'Що докупити', icon: FaShoppingCart, title: 'Що докупити', section: 'provisioning', or: 'purchases', search: "Товар або об'єкт…" },
    { id: 'orders', label: 'Замовлення', icon: FaFileInvoiceDollar, title: 'Замовлення і заявки', section: 'purchases', action: 'Нове замовлення', search: 'Номер, постачальник…', table: true },
];

export const INVENTORY_SECTIONS = [
    { id: 'dispatch', group: 'Щодня', label: 'Видача', icon: FaTruckLoading, title: 'Видача на виїзди', section: 'stock' },
    { id: 'stock', group: 'Щодня', label: 'Залишки', icon: FaWarehouse, title: 'Залишки', action: 'Додати товар', section: 'stock', search: 'Назва або артикул…', table: true },
    { id: 'reserves', group: 'Щодня', label: 'Резерви', icon: FaLock, title: 'Резерви', section: 'stock', search: "Об'єкт, клієнт, товар…" },
    {
        id: 'movements', group: 'Облік', label: 'Рух товарів', icon: FaExchangeAlt, title: 'Рух товарів', section: 'stock',
        views: [
            { id: 'log', label: 'Усі операції', section: 'stock', action: 'Видача / Продаж', search: 'Пошук у розділі…', table: true },
            { id: 'docs', label: 'Документи видачі', section: 'stock', action: 'Новий документ', search: 'Пошук у розділі…', table: true },
        ],
    },
    { id: 'tools', group: 'Облік', label: 'Інструмент', icon: FaToolbox, title: 'Інструмент та інвентар', action: 'Видати інвентар', section: 'stock', search: 'Пошук у розділі…', table: true },
    { id: 'price', group: 'Довідник', label: 'Прайс обладнання', icon: FaTags, title: 'Прайс обладнання', section: 'price' },
    { id: 'categories', group: 'Довідник', label: 'Категорії', icon: FaSitemap, title: 'Категорії товарів', section: 'settings', need: 'edit' },
    { id: 'costs', group: 'Довідник', label: 'Ціни закупівлі', icon: FaCoins, title: 'Ціни закупівлі', section: 'profit' },
];

/* Розділи «Працівників». */
export const STAFF_SECTIONS = [
    { id: 'team', label: 'Команда', icon: FaUsers, title: 'Команда', section: 'team' },
    { id: 'fleet', label: 'Автопарк', icon: FaCar, title: 'Автопарк і власні авто', section: 'fleet' },
    { id: 'timeoff', label: 'Вихідні', icon: FaUmbrellaBeach, title: 'Вихідні та відпустки', section: 'timeoff' },
    { id: 'history', label: 'Історія', icon: FaHistory, title: 'Історія виїздів', section: 'team', need: 'edit' },
    { id: 'rates', label: 'Ставки', icon: FaCoins, title: 'Ставки працівників', section: 'payroll' },
    { id: 'payroll', label: 'Виплати', icon: FaWallet, title: 'Виплати працівникам', section: 'payroll' },
];

// Пункт видно, якщо відкритий його розділ (і CRM загалом) або так каже show()
const visible = (list, auth) => list.filter(i => {
    if (i.show) return i.show(auth);
    if (i.section) return hasCrm(auth) && (auth.can(i.section, i.need || 'view') || (!!i.or && auth.can(i.or)));
    return true;
});

/** Меню по частинах: [{ key, label, items }]. У комірника матеріали стоять окремою першою частиною */
export const navGroups = (auth) => {
    const items = visible(MAIN_NAV, auth);
    if (!isStoreRole(auth)) {
        return NAV_GROUPS.map(g => ({ ...g, items: items.filter(i => i.group === g.key) })).filter(g => g.items.length);
    }
    const first = STORE_FIRST.map(k => items.find(i => i.key === k)).filter(Boolean);
    const rest = items.filter(i => !first.includes(i));
    return [{ key: 'store', label: 'Склад і матеріали', items: first }, { key: 'rest', label: 'Решта', items: rest }].filter(g => g.items.length);
};

/** Що можна створити з будь-якої сторінки (кнопка «Створити» вгорі). ?new=1 відкриває форму на місці */
export const createItems = (auth) => [
    { key: 'lead', label: 'Лід', icon: NavLeads, to: '/leads?new=1', section: 'leads' },
    { key: 'client', label: 'Клієнта', icon: NavClients, to: '/clients?new=1', section: 'clients' },
    { key: 'offer', label: 'Пропозицію', icon: NavOffers, to: '/offers/new', section: 'offers' },
    { key: 'object', label: "Об'єкт", icon: NavObjects, to: '/installations?new=1', section: 'objects' },
    { key: 'payment', label: 'Платіж', icon: NavPayments, to: '/payments?tab=payments&new=1', section: 'payments' },
].filter(i => hasCrm(auth) && auth.can(i.section) && auth.can(i.section, 'add'));

/** Пункти головного меню одним списком; у комірника першими йдуть матеріали */
export const mainNav = (auth) => {
    const items = visible(MAIN_NAV, auth);
    if (!isStoreRole(auth)) return items;
    const first = STORE_FIRST.map(k => items.find(i => i.key === k)).filter(Boolean);
    return [...first, ...items.filter(i => !first.includes(i))];
};

/** Розділи робочого простору з урахуванням ролі */
export const sectionsFor = (list, auth) => visible(list, auth);

/* Сторінки, яких немає в меню, але їх можна знайти пошуком Ctrl+K */
const EXTRA_PAGES = [
    { key: 'schedule', label: 'Графік робіт (календар)', icon: FaCalendarAlt, to: '/planning?tab=schedule', section: 'schedule', group: 'Планування' },
    { key: 'changes', label: 'Журнал змін', icon: FaHistory, to: '/admin/changes', section: 'access', group: 'Доступи' },
    { key: 'settings', label: 'Налаштування: курс, автоматика', icon: FaUserShield, to: '/admin?tab=settings', section: 'settings', group: 'Доступи' },
    { key: 'montazh', label: 'Монтаж — як бачить монтажник', icon: FaMobileAlt, to: '/m/me', show: (a) => a.isOffice, group: 'Працівники' },
];

/** Плоский список усіх сторінок для пошуку Ctrl+K (з назвою розділу) */
export const navItems = (auth) => [
    ...mainNav(auth).map(i => ({ ...i, group: '' })),
    ...visible(EXTRA_PAGES, auth),
    ...sectionsFor(SUPPLY_SECTIONS, auth).map(s => ({
        key: `sup-${s.id}`, label: s.label, icon: s.icon, group: 'Забезпечення', to: `/provisioning?tab=${s.id}`,
    })),
    ...sectionsFor(INVENTORY_SECTIONS, auth).map(s => ({
        key: `inv-${s.id}`, label: s.label, icon: s.icon, group: 'Склад', to: `/inventory?tab=${s.id}`,
    })),
    ...sectionsFor(STAFF_SECTIONS, auth).map(s => ({
        key: `staff-${s.id}`, label: s.label, icon: s.icon, group: 'Працівники', to: `/employees?tab=${s.id}`,
    })),
];

export const ROLE_LABELS = {
    super_admin: 'Адміністратор',
    office: 'Офіс',
    installer: 'Монтажник',
};
