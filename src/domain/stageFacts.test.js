import { stageAnswer, skippedSteps } from './stageFacts';

const T = '2026-12-24';
const ctx = (status = {}, extra = {}) => ({ today: T, statusOf: k => status[k] || 'todo', doneAt: k => (status[k] ? '2026-12-03T09:00:00Z' : null), ...extra });

test('поки нічого не відомо — відповіді немає', () => {
    ['tech_review', 'project', 'proposal', 'complectation', 'equipment', 'installation', 'monitoring_setup', 'documents']
        .forEach(g => expect(stageAnswer(g, ctx())).toBeNull());
});

test('КП: чекаємо відповіді й скільки днів, або погоджено', () => {
    expect(stageAnswer('proposal', ctx({ commercial_proposal: 'created' })).text).toBe('КП готова 3 грудня, чекаємо відповіді 21 дн');
    expect(stageAnswer('proposal', ctx({ commercial_proposal: 'approved' }))).toEqual({ text: 'Клієнт погодив 3 грудня', tone: 'ok' });
});

test('комплектація: скільки позицій і чого ще немає', () => {
    expect(stageAnswer('complectation', ctx({ complectation: 'done' }, { specs: { complectation: 23 } })))
        .toEqual({ text: 'Матеріали: 23 позиції. Ще немає: креслення, ел. захист', tone: 'warn' });
    expect(stageAnswer('complectation', ctx({ complectation: 'done', tech_project: 'done', comp_protection: 'done' })).text)
        .toBe('Файли є, а позицій у програмі немає');
});

test('закупівля: відповідає склад, а не відмітка', () => {
    const s = (counts) => ctx({}, { supply: { counts: { all: 10, done: 0, buy: 0, way: 0, ...counts } } });
    expect(stageAnswer('equipment', s({ buy: 3, way: 1 }))).toEqual({ text: 'Бракує 3 із 10, у дорозі 1', tone: 'danger' });
    expect(stageAnswer('equipment', s({})).text).toBe('Усе є на складі, купувати не треба');
    expect(stageAnswer('equipment', s({ done: 10 })).tone).toBe('ok');
    expect(stageAnswer('equipment', s({ all: 0 })).text).toBe('Спершу потрібна специфікація');
});

test('монтаж: панелі, дні роботи й наступний виїзд', () => {
    const c = ctx({}, { panels: { total: 40, done: 24 }, days: ['2026-12-20', '2026-12-21', '2026-12-25'] });
    expect(stageAnswer('installation', c).text).toBe('Панелі 24 з 40 · 2 дні роботи, останній 21 грудня · далі їдуть завтра');
    expect(stageAnswer('installation', ctx({}, { panels: { total: 16, done: 0 } }))).toEqual({ text: 'Панелей за специфікацією: 16', tone: 'neutral' });
});

test("завершений об'єкт не лякає браком і нулями", () => {
    const done = { finished: true, supply: { counts: { all: 10, done: 2, buy: 4, way: 0 } }, panels: { total: 16, done: 0 } };
    expect(stageAnswer('equipment', ctx({}, done))).toBeNull();
    expect(stageAnswer('installation', ctx({}, done))).toBeNull();
    expect(stageAnswer('installation', ctx({}, { ...done, panels: { total: 16, done: 16 } })).text).toBe('Панелі 16 з 16');
});

test('пропущені кроки пройденого етапу названо', () => {
    expect(skippedSteps('installation', k => (k === 'inst_panels' || k === 'inst_structure' ? 'completed' : 'waiting_start'))).toEqual(['Траса DC', 'Інвертор']);
    expect(skippedSteps('project', () => 'created')).toEqual([]);
});
