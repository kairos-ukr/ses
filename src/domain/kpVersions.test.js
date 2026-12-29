import { applyRules, emptyDraft, mergeRules } from './kp';
import { acceptedOf, diffDrafts, freezeVersion, offerTotal, withAccepted } from './kpVersions';

const rules = mergeRules(null);
const eq = (id, kind, model, qty, price, specs = {}) => ({ key: `e${id}`, nomenclatureId: id, kind, name: model, model, qty, unit: 'шт', price, specs });
const draft = (p = {}) => applyRules({
    ...emptyDraft({ rules, rate: 42 }),
    equipment: [eq(1, 'panel', 'Longi 550', 18, 90, { w: 550 }), eq(2, 'inverter', 'Deye 10 кВт', 1, 2000, { kw: 10, phases: 3 })],
    ...p,
}, rules);
const AT = '2026-12-25T10:00:00.000Z';

test('перший варіант: номер, сума, без порівняння', () => {
    const d = draft();
    const v = freezeVersion({ rec: { id: 'p_1', number: 'КП-0007', draft: d }, leadId: 12, versions: [], by: 5, at: AT });
    expect(v).toMatchObject({ id: 'p_1_v1', proposalId: 'p_1', leadId: 12, number: 'КП-0007', no: 1, currency: 'USD', kw: 9.9, changes: [], sentAt: AT, sentBy: 5, acceptedAt: null });
    expect(v.total).toBe(offerTotal(d));
    expect(v.history).toEqual([{ what: 'sent', at: AT, by: 5 }]);
});

test('зафіксований варіант не змінюється, коли чернетку правлять далі', () => {
    const d = draft();
    const v = freezeVersion({ rec: { id: 'p_1', draft: d }, leadId: 1, at: AT });
    d.equipment[0].qty = 99;
    expect(v.draft.equipment[0].qty).toBe(18);
});

test('заміна інвертора — один рядок і різниця в сумі', () => {
    const a = draft();
    const b = draft({ equipment: [a.equipment[0], eq(3, 'inverter', 'Deye 8 кВт', 1, 1550, { kw: 8, phases: 3 })] });
    expect(diffDrafts(a, b)).toEqual(['Інвертор: Deye 10 кВт → Deye 8 кВт', 'Дешевше на $450']);
    const v1 = freezeVersion({ rec: { id: 'p', draft: a }, leadId: 1, at: AT });
    const v2 = freezeVersion({ rec: { id: 'p', draft: b }, leadId: 1, versions: [v1], at: AT });
    expect(v2.no).toBe(2);
    expect(v2.changes).toEqual(['Інвертор: Deye 10 кВт → Deye 8 кВт', 'Дешевше на $450']);
});

test('кількість, додане, прибране, знижка', () => {
    const a = draft();
    const b = draft({ equipment: [{ ...a.equipment[0], qty: 20 }, a.equipment[1], eq(4, 'battery', 'Deye 16 кВт·год', 1, 2500, { kwh: 16 })], discount: 5 });
    b.works = { ...b.works, logistics: { ...b.works.logistics, on: false } };
    const lines = diffDrafts(a, b);
    expect(lines).toContain('Longi 550: 18 → 20 шт');
    expect(lines).toContain('Додали: Deye 16 кВт·год, 1 шт');
    expect(lines.some(x => x.startsWith('Прибрали:'))).toBe(true);
    expect(lines).toContain('Знижка: 0% → 5%');
    expect(lines[lines.length - 1]).toMatch(/^Дорожче на/);
    expect(diffDrafts(a, a)).toEqual([]);
});

test('інша валюта — без вигаданої різниці в сумі', () => {
    const lines = diffDrafts(draft(), draft({ currency: 'UAH' }));
    expect(lines).toEqual(['Валюта: долар → гривня']);
});

test('погоджений рівно один, зняття лишає слід', () => {
    const v1 = { id: 'a', no: 1, acceptedAt: AT, history: [] }, v2 = { id: 'b', no: 2, acceptedAt: null, history: [] };
    const ch = withAccepted([v1, v2], 'b', true, 5, AT);
    expect(ch.map(v => [v.id, !!v.acceptedAt])).toEqual([['a', false], ['b', true]]);      // спершу знімаємо, потім ставимо
    expect(ch[0].history).toEqual([{ what: 'unaccepted', at: AT, by: 5 }]);
    expect(withAccepted([v1, v2], 'a', true, 5, AT)).toEqual([]);                           // уже погоджено — нічого не пишемо
    expect(withAccepted([v1, v2], 'a', false, 5, AT)).toHaveLength(1);
    expect(acceptedOf([v2, v1]).id).toBe('a');
});
