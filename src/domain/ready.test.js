import { compareReady, materialsOf, readyOf, suggestFor } from './ready';

const T = '2026-12-24';
const obj = (counts = {}, extra = {}) => ({ id: 1, name: 'А', phase: 'work', visit: null, counts: { all: 5, done: 0, buy: 0, way: 0, ...counts }, ...extra });
const mark = (state, extra = {}) => ({ state, from_date: null, note: null, updated_at: '2026-12-23T10:00:00Z', ...extra });

test('без відповіді менеджера стан береться з матеріалів', () => {
    expect(readyOf(obj({ all: 0 }), null, T)).toMatchObject({ key: 'open', title: 'Немає специфікації' });
    expect(readyOf(obj({ buy: 2 }), null, T)).toMatchObject({ key: 'open', title: 'Не вистачає матеріалів' });
    expect(readyOf(obj({ way: 1 }), null, T)).toMatchObject({ key: 'open' });
    expect(readyOf(obj(), null, T)).toMatchObject({ key: 'confirm' });
});

test('менеджер може дозволити виїзд і без частини матеріалів — нестачу все одно видно', () => {
    const r = readyOf(obj({ buy: 3 }), mark('ready'), T);
    expect(r.key).toBe('go');
    expect(r.materials).toMatchObject({ ok: false, text: 'не вистачає 3 позицій' });
});

test('клієнту зручно пізніше — чекаємо, а коли день настав, треба домовитись', () => {
    expect(readyOf(obj(), mark('wait', { from_date: '2026-12-28' }), T).key).toBe('wait');
    expect(readyOf(obj(), mark('wait', { from_date: T }), T)).toMatchObject({ key: 'open', stale: true });
    expect(readyOf(obj(), mark('wait'), T).key).toBe('wait');
    expect(readyOf(obj(), mark('wait', { updated_at: '2026-11-20T10:00:00Z' }), T).key).toBe('open');
});

test('старе «можна їхати» просить перепитати, але не коли виїзд уже в графіку', () => {
    const old = mark('ready', { updated_at: '2026-12-01T10:00:00Z' });
    expect(readyOf(obj(), old, T)).toMatchObject({ key: 'confirm', stale: true });
    expect(readyOf(obj({}, { visit: { date: '2026-12-26' } }), old, T).key).toBe('go');
});

test('завтра їдуть, а ясності немає — позначаємо терміновим', () => {
    const tomorrow = { visit: { date: '2026-12-25' } };
    expect(readyOf(obj({ all: 0 }, tomorrow), null, T).soon).toBe(true);
    expect(readyOf(obj({}, tomorrow), mark('ready'), T).soon).toBe(false);
    expect(readyOf(obj({ all: 0 }, { visit: { date: '2026-12-30' } }), null, T).soon).toBe(false);
});

test('у графік не радимо, коли клієнту ще незручно', () => {
    const wait = readyOf(obj(), mark('wait', { from_date: '2026-12-28' }), T);
    expect(suggestFor(wait, '2026-12-25')).toEqual({ skip: true });
    expect(suggestFor(wait, '2026-12-28').score).toBeGreaterThan(0);
    const go = suggestFor(readyOf(obj(), mark('ready'), T), '2026-12-25');
    const confirm = suggestFor(readyOf(obj(), null, T), '2026-12-25');
    expect(go.score).toBeGreaterThan(confirm.score);
    expect(suggestFor(readyOf(obj(), mark('ready', { from_date: '2026-12-29' }), T), '2026-12-25')).toEqual({ skip: true });
});

test('термінові — першими, далі за датою виїзду', () => {
    const row = (name, date, state) => { const o = obj({ all: 0 }, { name, visit: date ? { date } : null }); return { o, r: readyOf(o, state, T) }; };
    const list = [row('В', null), row('Б', '2026-12-30'), row('А', '2026-12-25')].sort(compareReady);
    expect(list.map(x => x.o.name)).toEqual(['А', 'Б', 'В']);
});

test('матеріали одним рядком', () => {
    expect(materialsOf(obj({ done: 5 }))).toMatchObject({ ok: true, text: 'усе видано' });
    expect(materialsOf(obj({ buy: 1 })).text).toBe('не вистачає 1 позиції');
});
