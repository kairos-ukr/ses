// =====================================================================
//  K-CORE · Ліди: статуси і джерела (етап 4, п.15)
//  Один список для сторінки «Ліди», «Сьогодні» й аналітики.
// =====================================================================

import { FaInbox, FaPhoneAlt, FaRulerCombined, FaCheckCircle, FaHeartBroken } from '../ui/icons';

export const LEAD_STATUSES = [
    { key: 'new', label: 'Новий', tone: 'info', icon: FaInbox, active: true },
    { key: 'contacted', label: 'Зв\'язались', tone: 'accent', icon: FaPhoneAlt, active: true },
    { key: 'measure', label: 'Заміри', tone: 'warn', icon: FaRulerCombined, active: true },
    { key: 'converted', label: 'Став об\'єктом', tone: 'ok', icon: FaCheckCircle },
    { key: 'lost', label: 'Відмова', tone: 'neutral', icon: FaHeartBroken },
];

export const ACTIVE_LEAD_STATUSES = LEAD_STATUSES.filter(s => s.active).map(s => s.key);

export const getLeadStatus = (key) => LEAD_STATUSES.find(s => s.key === key) || LEAD_STATUSES[0];

export const isLeadActive = (key) => ACTIVE_LEAD_STATUSES.includes(key);

/** Вільний лід — активний і ще ніхто не веде: його бачать усі й можуть узяти */
export const isLeadFree = (l) => !!l && isLeadActive(l.status) && l.responsible_emp_id == null;

/** Реклама із заявки з сайту: «facebook · Осінь-СЕС» */
export const leadAdLabel = (l) => {
    const u = l?.site_info?.utm;
    if (!u) return null;
    const name = /^\d+$/.test(String(u.campaign || '').trim()) ? null : u.campaign;   // голий номер реклами нічого не каже
    return [u.source || (u.click ? u.click : null), name].filter(Boolean).join(' · ') || null;
};

/** Що хоче, одним рядком: «Львів · Гібридна · 10 кВт», а поки не розпитали — з якої сторінки сайту прийшов */
export const leadWants = (l) => {
    const known = l.station_type || l.capacity_kw;
    const page = /^Отримати консультацію · сторінка «(.+)»$/.exec(String(l.request || '').trim())?.[1];
    return [
        l.place, l.station_type,
        l.capacity_kw ? `${String(Number(l.capacity_kw)).replace('.', ',')} кВт` : null,
        known ? null : page ? `Консультація, «${page}»` : l.request,
    ].filter(Boolean).join(' · ');
};

/** Звідки дізнались. Ключі зберігаються в базі — назви можна міняти тут. */
export const LEAD_SOURCES = [
    { key: 'site', label: 'Заявка з сайту' },   // приходять самі: supabase/functions/site-lead
    { key: 'referral', label: 'Рекомендація' },
    { key: 'repeat', label: 'Повторний клієнт' },
    { key: 'instagram', label: 'Instagram' },
    { key: 'facebook', label: 'Facebook' },
    { key: 'google', label: 'Google / сайт' },
    { key: 'ads', label: 'Реклама' },
    { key: 'partner', label: 'Партнер' },
    { key: 'other', label: 'Інше' },
];

export const getLeadSourceLabel = (key) => LEAD_SOURCES.find(s => s.key === key)?.label || (key ? key : 'Не вказано');

/** Останні 9 цифр телефону: +380 67 123 45 67 = 0671234567 */
export const phoneKey = (phone) => {
    const d = String(phone || '').replace(/\D/g, '');
    return d.length >= 9 ? d.slice(-9) : '';
};

/* ---------------------------------------------------------------------
 *  РОБОТА ІЗ ЗАЯВКАМИ: дзвінок → результат → коли далі
 *  Журнал — таблиця lead_events (db/2026-12_lead_contacts.sql).
 * ------------------------------------------------------------------- */

/** next — через скільки днів пропонуємо дзвонити далі; null — далі не дзвонимо */
export const CONTACT_RESULTS = [
    { key: 'talked', label: 'Поговорили', tone: 'ok', next: 3 },
    { key: 'no_answer', label: 'Не відповів', tone: 'warn', next: 1 },
    { key: 'bad_number', label: 'Номер не той', tone: 'neutral', next: null },
];
export const getContactResult = (key) => CONTACT_RESULTS.find(r => r.key === key) || null;

/** Черга: free — ніхто не взяв, call — дзвонити сьогодні, later — домовлено на потім, інакше — статус */
export const leadGroup = (l, today) => {
    if (!isLeadActive(l.status)) return l.status;
    if (l.responsible_emp_id == null) return 'free';
    return l.next_action_at && l.next_action_at > today ? 'later' : 'call';
};

/** Суми КП окремо за валютами: гривню з доларом не складаємо */
export const sumByCurrency = (versions) => {
    const m = new Map();
    versions.forEach(v => m.set(v.currency || 'USD', (m.get(v.currency || 'USD') || 0) + (Number(v.total) || 0)));
    return [...m].map(([currency, sum]) => ({ currency, sum }));
};

/** Коли заявка прийшла */
export const leadCameAt = (l) => l.site_info?.received_at || l.created_at;

const median = (list) => {
    const a = [...list].sort((x, y) => x - y);
    if (!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

/**
 * Підсумок роботи: скільки прийшло → взяли → поговорили → стали об'єктами.
 * leads — уже відібрані за період; events — рядки lead_events.
 */
export function leadSummary(leads, events, versionsOf = () => []) {
    const ids = new Set(leads.map(l => l.id));
    const own = (events || []).filter(e => ids.has(e.lead_id));
    const talkedIds = new Set(own.filter(e => e.result === 'talked').map(e => e.lead_id));
    const talked = (l) => talkedIds.has(l.id) || ['contacted', 'measure', 'converted'].includes(l.status);

    const offered = (l) => versionsOf(l.id).length > 0;
    const agreed = (l) => versionsOf(l.id).some(v => v.acceptedAt);

    const people = new Map();
    const person = (id) => {
        if (!people.has(id)) people.set(id, { id, taken: 0, calls: 0, talked: 0, offered: 0, agreed: 0, converted: 0, lost: 0, open: 0 });
        return people.get(id);
    };
    const pages = new Map();
    const hours = [];

    leads.forEach(l => {
        const name = l.site_info?.page || getLeadSourceLabel(l.source);
        if (!pages.has(name)) pages.set(name, { name, total: 0, talked: 0, converted: 0, lost: 0 });
        const pg = pages.get(name);
        pg.total += 1;
        if (talked(l)) pg.talked += 1;
        if (l.status === 'converted') pg.converted += 1;
        if (l.status === 'lost') pg.lost += 1;

        if (l.responsible_emp_id == null) return;
        const p = person(Number(l.responsible_emp_id));
        p.taken += 1;
        if (talked(l)) p.talked += 1;
        if (offered(l)) p.offered += 1;
        if (agreed(l)) p.agreed += 1;
        if (l.status === 'converted') p.converted += 1;
        else if (l.status === 'lost') p.lost += 1;
        else p.open += 1;
        if (l.taken_at) hours.push(Math.max(0, (new Date(l.taken_at) - new Date(leadCameAt(l))) / 3600000));
    });
    own.forEach(e => { if (e.result && e.emp_id != null) person(Number(e.emp_id)).calls += 1; });

    return {
        total: leads.length,
        taken: leads.filter(l => l.responsible_emp_id != null).length,
        free: leads.filter(isLeadFree).length,
        talked: leads.filter(talked).length,
        offered: leads.filter(offered).length,
        agreed: leads.filter(agreed).length,
        agreedSums: sumByCurrency(leads.flatMap(l => versionsOf(l.id).filter(v => v.acceptedAt))),
        converted: leads.filter(l => l.status === 'converted').length,
        lost: leads.filter(l => l.status === 'lost').length,
        calls: own.filter(e => e.result).length,
        hoursToTake: median(hours),
        people: [...people.values()].sort((a, b) => b.taken - a.taken || b.calls - a.calls),
        pages: [...pages.values()].sort((a, b) => b.total - a.total),
    };
}

/** «2 год», «3 дн» — скільки заявка чекала, поки її взяли */
export const waitLabel = (h) => {
    if (h == null) return '—';
    if (h < 1) return 'до години';
    if (h < 48) return `${Math.round(h)} год`;
    return `${Math.round(h / 24)} дн`;
};

/* ---------------------------------------------------------------------
 *  НОВІ «ЛІДИ» (власник 25.12.2026): таблиця всіх і шлях клієнта.
 *  Крок шляху видно з фактів — дзвінків, надісланих і погоджених КП,
 *  створеного об'єкта. Вручну його не перемикають.
 *  calls — рядки lead_events, versions — надіслані варіанти КП (domain/kpVersions).
 * ------------------------------------------------------------------- */

export const LEAD_STEPS = [
    { key: 'came', label: 'Прийшла' },
    { key: 'talked', label: 'Поговорили' },
    { key: 'offer', label: 'КП' },
    { key: 'agreed', label: 'Погодили' },
    { key: 'object', label: "Об'єкт" },
];

export const leadStep = (l, { calls = [], versions = [] } = {}) => {
    if (l.status === 'converted') return 4;
    if (versions.some(v => v.acceptedAt)) return 3;
    if (versions.length) return 2;
    if (['contacted', 'measure'].includes(l.status) || calls.some(c => c.result === 'talked')) return 1;
    return 0;
};

/** Нова заявка, яку ніхто не взяв понад 7 днів, — «давня»: не заважає свіжим */
export const OLD_AFTER_DAYS = 7;
const HOUR = 3600000;

export const waitHours = (l, now = Date.now()) => Math.max(0, (now - new Date(leadCameAt(l)).getTime()) / HOUR);

/** «9 год», «3 дні» — скільки заявка чекає */
export const waitText = (h) => {
    if (h < 1) return 'щойно';
    if (h < 24) return `${Math.floor(h)} год`;
    const d = Math.floor(h / 24), a = d % 10, b = d % 100;
    return `${d} ${a === 1 && b !== 11 ? 'день' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'дні' : 'днів'}`;
};

/** До доби — спокійно, далі жовтий, понад 3 дні — червоний */
export const waitTone = (h) => (h < 24 ? 'accent' : h < 72 ? 'warn' : 'danger');

export const leadQueue = (l, now = Date.now()) => {
    if (!isLeadActive(l.status)) return 'archive';
    if (l.responsible_emp_id != null) return 'work';
    return waitHours(l, now) > OLD_AFTER_DAYS * 24 ? 'old' : 'new';
};

/** Де клієнт зараз — одним словом для таблиці */
export const leadNow = (l, { calls = [], versions = [], now = Date.now() } = {}) => {
    if (l.status === 'converted') return { text: l.installation_custom_id ? `СЕС-${l.installation_custom_id}` : "об'єкт", tone: 'ok' };
    if (l.status === 'lost') return { text: 'відмова', tone: 'neutral' };
    const step = leadStep(l, { calls, versions });
    if (step === 3) return { text: 'КП погоджено', tone: 'ok' };
    if (step === 2) return { text: 'КП надіслано', tone: 'accent' };
    if (step === 1) return { text: 'поговорили', tone: 'info' };
    if (l.responsible_emp_id == null) {
        const h = waitHours(l, now);
        return { text: h < 1 ? 'щойно прийшла' : `чекає ${waitText(h)}`, tone: waitTone(h) };
    }
    return { text: calls.some(c => c.result === 'no_answer') ? 'не відповідає' : 'ще не говорили', tone: 'warn' };
};

/** Кому дзвонити сьогодні: день настав, минув або його не вказали */
export const isCallDue = (l, today) => leadGroup(l, today) === 'call';

export const inView = (l, view, { me, today, now = Date.now() }) => {
    const q = leadQueue(l, now);
    switch (view) {
        case 'new': return q === 'new';
        case 'old': return q === 'old';
        case 'free': return q === 'new' || q === 'old';
        case 'mine': return q === 'work' && me != null && Number(l.responsible_emp_id) === Number(me);
        case 'call': return isCallDue(l, today);
        case 'archive': return q === 'archive';
        default: return q === 'new' || q === 'work';
    }
};

/** Розділи списку: заголовок каже, що зробити. Порядок — порядок роботи. */
export const WORK_GROUPS = [
    { key: 'call', label: 'Подзвонити' },
    { key: 'ready', label: "Створити об'єкт" },
    { key: 'take', label: 'Взяти в роботу' },
    { key: 'plan', label: 'Дзвінок заплановано' },
];

export const workGroup = (l, { today, versions = [] }) => {
    if (!isLeadActive(l.status)) return 'archive';
    if (versions.some(v => v.acceptedAt)) return 'ready';     // погодили — дзвінок уже не головне
    if (l.responsible_emp_id == null) return 'take';
    return isCallDue(l, today) ? 'call' : 'plan';
};

export const sortLeads = (list, { today, versionsOf = () => [] }) => {
    const came = (l) => new Date(leadCameAt(l)).getTime();
    const closed = (l) => new Date(l.converted_at || l.lost_at || l.updated_at || 0).getTime();
    const order = [...WORK_GROUPS.map(g => g.key), 'archive'];
    return list.map(l => ({ l, g: workGroup(l, { today, versions: versionsOf(l.id) }) })).sort((a, b) => {
        if (a.g !== b.g) return order.indexOf(a.g) - order.indexOf(b.g);
        if (a.g === 'archive') return closed(b.l) - closed(a.l);
        if (a.g === 'take') return came(b.l) - came(a.l);
        return String(a.l.next_action_at || '').localeCompare(String(b.l.next_action_at || '')) || came(b.l) - came(a.l);
    }).map(x => x.l);
};

/** Останній надісланий варіант КП */
export const lastVersion = (versions) => (versions?.length ? versions.reduce((a, b) => (b.no > a.no ? b : a)) : null);
