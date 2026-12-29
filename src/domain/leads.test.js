import {
    leadGroup, leadSummary, waitLabel, phoneKey,
    leadQueue, leadStep, leadNow, waitText, waitTone, inView, sortLeads, workGroup, leadWants,
} from './leads';

const T = '2026-12-24';
const lead = (id, p = {}) => ({ id, status: 'new', responsible_emp_id: null, next_action_at: T, created_at: '2026-12-20T08:00:00Z', source: 'site', ...p });

test('заявка потрапляє в чергу за тим, що з нею робити', () => {
    expect(leadGroup(lead(1), T)).toBe('free');
    expect(leadGroup(lead(1, { responsible_emp_id: 5 }), T)).toBe('call');
    expect(leadGroup(lead(1, { responsible_emp_id: 5, next_action_at: null }), T)).toBe('call');   // без дати не губиться
    expect(leadGroup(lead(1, { responsible_emp_id: 5, next_action_at: '2026-12-25' }), T)).toBe('later');
    expect(leadGroup(lead(1, { status: 'lost' }), T)).toBe('lost');
});

test('підсумок: прийшло → взяли → поговорили → об\'єкти, по людях і сторінках', () => {
    const s = leadSummary([
        lead(1, { site_info: { page: 'Гібридна' } }),
        lead(2, { responsible_emp_id: 5, taken_at: '2026-12-20T10:00:00Z', site_info: { page: 'Гібридна' } }),
        lead(3, { responsible_emp_id: 5, taken_at: '2026-12-20T14:00:00Z', status: 'converted' }),
        lead(4, { responsible_emp_id: 6, taken_at: '2026-12-21T08:00:00Z', status: 'lost' }),
    ], [
        { lead_id: 2, result: 'no_answer', emp_id: 5 },
        { lead_id: 2, result: 'talked', emp_id: 7 },
        { lead_id: 2, result: null, note: 'запис', emp_id: 5 },     // запис — не дзвінок
        { lead_id: 99, result: 'talked', emp_id: 5 },                // не з цього періоду
    ]);
    expect(s).toMatchObject({ total: 4, taken: 3, free: 1, talked: 2, converted: 1, lost: 1, calls: 2, hoursToTake: 6 });
    expect(s.people.find(p => p.id === 5)).toMatchObject({ taken: 2, calls: 1, talked: 2, converted: 1, open: 1 });
    expect(s.people.find(p => p.id === 7)).toMatchObject({ taken: 0, calls: 1 });
    expect(s.pages[0]).toMatchObject({ name: 'Гібридна', total: 2, talked: 1 });
});

test('скільки чекала заявка', () => {
    expect([null, 0.4, 6, 30, 72].map(waitLabel)).toEqual(['—', 'до години', '6 год', '30 год', '3 дн']);
    expect(phoneKey('+380 67 123 45 67')).toBe(phoneKey('0671234567'));
});

/* ---------- Нові «Ліди» (25.12.2026) ---------- */
const NOW = new Date('2026-12-25T10:00:00Z').getTime();
const DAY = '2026-12-25';
const ago = (hours) => new Date(NOW - hours * 3600000).toISOString();
const talked = [{ result: 'talked', created_at: ago(5) }];
const missed = [{ result: 'no_answer', created_at: ago(5) }];
const sent = (p = {}) => ({ id: 'v1', no: 1, total: 7950, currency: 'USD', sentAt: ago(4), acceptedAt: null, ...p });

test('черга: нові, давні, у роботі, архів', () => {
    expect(leadQueue(lead(1, { created_at: ago(3) }), NOW)).toBe('new');
    expect(leadQueue(lead(1, { created_at: ago(24 * 7 - 1) }), NOW)).toBe('new');
    expect(leadQueue(lead(1, { created_at: ago(24 * 7 + 1) }), NOW)).toBe('old');
    expect(leadQueue(lead(1, { created_at: ago(24 * 30), responsible_emp_id: 5 }), NOW)).toBe('work');   // взята давньою не стає
    expect(leadQueue(lead(1, { status: 'lost' }), NOW)).toBe('archive');
    expect(leadQueue(lead(1, { status: 'converted' }), NOW)).toBe('archive');
    // час рахуємо від заявки на сайті, а не від запису в базі
    expect(leadQueue(lead(1, { created_at: ago(1), site_info: { received_at: ago(24 * 9) } }), NOW)).toBe('old');
});

test('крок шляху видно з фактів, а не з перемикача', () => {
    expect(leadStep(lead(1))).toBe(0);
    expect(leadStep(lead(1), { calls: missed })).toBe(0);
    expect(leadStep(lead(1), { calls: talked })).toBe(1);
    expect(leadStep(lead(1, { status: 'measure' }))).toBe(1);                       // старий стан «Заміри»
    expect(leadStep(lead(1), { versions: [sent()] })).toBe(2);                       // КП без записаної розмови теж рахується
    expect(leadStep(lead(1), { versions: [sent({ acceptedAt: ago(1) }), sent({ id: 'v2' })] })).toBe(3);
    expect(leadStep(lead(1, { status: 'converted' }))).toBe(4);
});

test('де зараз: одне зрозуміле слово на кожен випадок', () => {
    const ctx = { now: NOW };
    expect(leadNow(lead(1, { created_at: ago(9) }), ctx)).toEqual({ text: 'чекає 9 год', tone: 'accent' });
    expect(leadNow(lead(1, { created_at: ago(30) }), ctx)).toEqual({ text: 'чекає 1 день', tone: 'warn' });
    expect(leadNow(lead(1, { created_at: ago(80) }), ctx)).toEqual({ text: 'чекає 3 дні', tone: 'danger' });
    expect(leadNow(lead(1, { responsible_emp_id: 5 }), ctx).text).toBe('ще не говорили');
    expect(leadNow(lead(1, { responsible_emp_id: 5 }), { ...ctx, calls: missed }).text).toBe('не відповідає');
    expect(leadNow(lead(1, { responsible_emp_id: 5 }), { ...ctx, calls: talked }).text).toBe('поговорили');
    expect(leadNow(lead(1, { responsible_emp_id: 5 }), { ...ctx, versions: [sent()] }).text).toBe('КП надіслано');
    expect(leadNow(lead(1, { responsible_emp_id: 5 }), { ...ctx, versions: [sent({ acceptedAt: ago(1) })] })).toEqual({ text: 'КП погоджено', tone: 'ok' });
    expect(leadNow(lead(1, { status: 'converted', installation_custom_id: 77 }), ctx).text).toBe('СЕС-77');
    expect(leadNow(lead(1, { status: 'lost' }), ctx).text).toBe('відмова');
});

test('скільки чекає: межі й відмінки', () => {
    expect([0.3, 1, 23.9, 24, 47, 48, 120, 24 * 21].map(waitText)).toEqual(['щойно', '1 год', '23 год', '1 день', '1 день', '2 дні', '5 днів', '21 день']);
    expect([1, 23.9, 24, 71.9, 72, 500].map(waitTone)).toEqual(['accent', 'accent', 'warn', 'warn', 'danger', 'danger']);
});

test('фільтри: усі — без давніх, мої, вільні, дзвінки на сьогодні', () => {
    const c = { me: 5, today: DAY, now: NOW };
    const fresh = lead(1, { created_at: ago(2) });
    const old = lead(2, { created_at: ago(24 * 20) });
    const mine = lead(3, { responsible_emp_id: 5, next_action_at: DAY });
    const other = lead(4, { responsible_emp_id: 6, next_action_at: '2026-12-30' });
    const lost = lead(5, { status: 'lost' });
    const all = [fresh, old, mine, other, lost];
    const ids = (v) => all.filter(l => inView(l, v, c)).map(l => l.id);
    expect(ids('all')).toEqual([1, 3, 4]);
    expect(ids('new')).toEqual([1]);
    expect(ids('mine')).toEqual([3]);
    expect(ids('old')).toEqual([2]);
    expect(ids('archive')).toEqual([5]);
    expect(ids('free')).toEqual([1, 2]);        // посилання із «Сьогодні»
    expect(ids('call')).toEqual([3]);
});

test('порядок: дзвінки на сьогодні → погодили КП → нові, свіжі першими → решта за датою', () => {
    const versions = { 6: [sent({ acceptedAt: ago(1) })] };
    const list = [
        lead(1, { responsible_emp_id: 5, next_action_at: '2026-12-30' }),
        lead(2, { responsible_emp_id: 5, next_action_at: '2026-12-27' }),
        lead(3, { created_at: ago(50) }),
        lead(4, { created_at: ago(2) }),
        lead(5, { responsible_emp_id: 5, next_action_at: DAY }),
        lead(6, { responsible_emp_id: 5, next_action_at: '2026-12-28' }),
        lead(7, { responsible_emp_id: 5, next_action_at: '2026-12-20' }),
        lead(8, { responsible_emp_id: 5, next_action_at: null }),                    // без дати не губиться внизу
    ];
    expect(sortLeads(list, { today: DAY, versionsOf: (id) => versions[id] || [] }).map(l => l.id)).toEqual([8, 7, 5, 6, 4, 3, 2, 1]);
});

test('розділи списку кажуть, що зробити; погоджена КП важливіша за прострочений дзвінок', () => {
    const g = (l, versions = []) => workGroup(l, { today: DAY, versions });
    const late = lead(1, { responsible_emp_id: 5, next_action_at: '2026-12-01' });
    expect(g(late)).toBe('call');
    expect(g(late, [sent()])).toBe('call');
    expect(g(late, [sent({ acceptedAt: ago(1) })])).toBe('ready');
    expect(g(lead(2, { responsible_emp_id: 5, next_action_at: null }))).toBe('call');
    expect(g(lead(3, { responsible_emp_id: 5, next_action_at: '2026-12-30' }))).toBe('plan');
    expect(g(lead(4))).toBe('take');
    expect(g(lead(5, { status: 'lost' }))).toBe('archive');
});

test('підсумок рахує КП і погоджені суми по людях', () => {
    const v = { 1: [sent({ acceptedAt: ago(1) })], 2: [sent({ total: 100000, currency: 'UAH' })] };
    const s = leadSummary([lead(1, { responsible_emp_id: 5 }), lead(2, { responsible_emp_id: 5 }), lead(3)], [], (id) => v[id] || []);
    expect(s).toMatchObject({ offered: 2, agreed: 1, agreedSums: [{ currency: 'USD', sum: 7950 }] });
    expect(s.people[0]).toMatchObject({ id: 5, offered: 2, agreed: 1 });
});

test('що хоче: дані після розмови, а до неї — сторінка сайту коротко', () => {
    const site = { request: 'Отримати консультацію · сторінка «Гібридна станція»' };
    expect(leadWants(site)).toBe('Консультація, «Гібридна станція»');
    expect(leadWants({ ...site, place: 'Дубно' })).toBe('Дубно · Консультація, «Гібридна станція»');
    expect(leadWants({ ...site, place: 'Львів', station_type: 'Гібридна', capacity_kw: 9.92 })).toBe('Львів · Гібридна · 9,92 кВт');
    expect(leadWants({ request: 'Батарея на ніч' })).toBe('Батарея на ніч');
    expect(leadWants({})).toBe('');
});
