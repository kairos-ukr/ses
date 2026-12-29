import { canReload, triedRecently, versionOf } from './appUpdate';

const calm = { saving: 0, typing: false, dialog: false, touched: false, idleMs: 60000, hidden: false };

test('код версії береться з головної сторінки, а в режимі розробки його немає', () => {
    expect(versionOf('<script defer="defer" src="/ses/static/js/main.3fa9c1d2.js"></script>')).toBe('3fa9c1d2');
    expect(versionOf('<script defer src="/ses/static/js/bundle.js"></script>')).toBeNull();
    expect(versionOf('')).toBeNull();
});

test('спокійна сторінка оновлюється сама', () => {
    expect(canReload(calm)).toBe('go');
});

test('поки щось зберігається чи вантажиться — не чіпаємо, навіть у фоні', () => {
    expect(canReload({ ...calm, saving: 1, hidden: true })).toBe('saving');
});

test('між кроками одного збереження не вклинюємось', () => {
    expect(canReload({ ...calm, savedMs: 300, hidden: true })).toBe('saving');
    expect(canReload({ ...calm, savedMs: 9000, hidden: true })).toBe('go');
});

test('введене у форму не губиться, навіть коли вкладка у фоні', () => {
    expect(canReload({ ...calm, touched: true, hidden: true })).toBe('touched');
    expect(canReload({ ...calm, dialog: true })).toBe('dialog');
    expect(canReload({ ...calm, typing: true })).toBe('typing');
});

test('людина саме натискає — чекаємо, у фоновій вкладці — ні', () => {
    expect(canReload({ ...calm, idleMs: 1000 })).toBe('busy');
    expect(canReload({ ...calm, idleMs: 1000, hidden: true })).toBe('go');
});

test('якщо сайт ще віддає стару сторінку, не перезавантажуємось по колу', () => {
    const saved = JSON.stringify({ v: 'abc', at: 1000 });
    expect(triedRecently(saved, 'abc', 60000)).toBe(true);
    expect(triedRecently(saved, 'abc', 1000 + 11 * 60000)).toBe(false);
    expect(triedRecently(saved, 'def', 60000)).toBe(false);
    expect(triedRecently('зламане', 'abc', 1)).toBe(false);
});
