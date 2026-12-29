import { buildSupply, buyList, orderedQty, planKit, phaseOf, reserveIssue, tripLabel } from './supply';

const TODAY = '2026-12-23';
const WH = [{ id: 1, name: 'База', is_active: true }, { id: 2, name: 'Черепки', is_active: true }, { id: 3, name: 'Старий', is_active: false }];
const CATS = [{ id: 10, name: 'Електрозахист', parent_id: null }, { id: 11, name: 'Перемикачі', parent_id: 10 }, { id: 20, name: 'Метизи', parent_id: null }];
const NOM = [
    { id: 100, name: 'Герметик', category_id: 20, sku: 'G-1', unit: { name: 'туба' } },
    { id: 101, name: 'Перемикач 100А', category_id: 11, sku: 'P-100', unit: { name: 'шт' } },
    { id: 102, name: 'Перемикач 63А', category_id: 11, sku: 'P-63', unit: { name: 'шт' } },
];
const obj = (id, extra = {}) => ({ custom_id: id, name: `Об'єкт ${id}`, status: 'in_progress', workflow_stage: 'installation', created_at: `2026-11-0${id}`, client: { name: 'К' }, ...extra });
const need = (id, nomId, required, { issued = 0, reserved = 0 } = {}) => ({
    installation_custom_id: id, nomenclature_id: nomId, specification_item_id: id * 1000 + nomId, required_quantity: required,
    issued_quantity: issued, reserved_quantity: reserved, outstanding_need: Math.max(0, required - issued - reserved),
});
const stock = (nomId, wh, free, onHand = free) => ({ nomenclature_id: nomId, warehouse_id: wh, quantity_on_hand: onHand, quantity_available: free });
const visit = (id, date, emp = 1) => ({ installation_custom_id: id, work_date: date, employee_custom_id: emp });
const build = (raw) => buildSupply({ warehouses: WH, categories: CATS, nomenclature: NOM, employees: [{ custom_id: 1, name: 'Іван', tier: 1 }], ...raw }, { today: TODAY, myId: 5 });
const line = (s, id, nomId) => s.byId.get(id).lines.find(l => l.nomId === nomId);

describe('вільний товар ділиться по черзі', () => {
    test('не обіцяє ті самі 2 туби трьом об\'єктам', () => {
        const s = build({ objects: [obj(1), obj(2), obj(3)], needs: [need(1, 100, 1), need(2, 100, 1), need(3, 100, 1)], stock: [stock(100, 1, 2)] });
        expect(s.objects.map(o => line(s, o.id, 100).stock)).toEqual([1, 1, 0]);
        expect(line(s, 3, 100)).toMatchObject({ state: 'buy', buy: 1 });
        expect(line(s, 3, 100).ahead.map(a => a.id)).toEqual([1, 2]);
    });

    test('хто раніше їде — той перший, навіть якщо створений пізніше', () => {
        const s = build({ objects: [obj(1), obj(2)], needs: [need(1, 100, 2), need(2, 100, 2)], stock: [stock(100, 1, 2)], visits: [visit(2, '2026-12-24')] });
        expect(line(s, 2, 100).stock).toBe(2);
        expect(line(s, 1, 100).buy).toBe(2);
    });

    test('позиція розкладається без остачі', () => {
        const s = build({
            objects: [obj(1)], needs: [need(1, 100, 20, { issued: 5, reserved: 3 })], stock: [stock(100, 1, 4)],
            orders: [{ installation_custom_id: 1, items: [{ nomenclature_id: 100, quantity: 10, movements: [{ operation_type: 'purchase', quantity: 7 }] }] }],
        });
        const l = line(s, 1, 100);
        expect([l.issued, l.reserved, l.stock, l.way, l.buy]).toEqual([5, 3, 4, 3, 5]);
        expect(l.issued + l.reserved + l.stock + l.way + l.buy).toBe(l.need);
    });

    test('неактивний склад не рахується', () => {
        const s = build({ objects: [obj(1)], needs: [need(1, 100, 1)], stock: [stock(100, 3, 9)] });
        expect(line(s, 1, 100).buy).toBe(1);
    });

    test('завершений об\'єкт не забирає товар у тих, хто в роботі', () => {
        const s = build({ objects: [obj(1, { status: 'completed' }), obj(2)], needs: [need(1, 100, 1), need(2, 100, 1)], stock: [stock(100, 1, 1)] });
        expect(line(s, 2, 100).stock).toBe(1);
    });

    test('замовлене без об\'єкта теж ділиться по черзі', () => {
        const s = build({ objects: [obj(1), obj(2)], needs: [need(1, 100, 2), need(2, 100, 2)], orders: [{ installation_custom_id: null, items: [{ nomenclature_id: 100, quantity: 3 }] }] });
        expect(line(s, 1, 100)).toMatchObject({ way: 2, buy: 0, state: 'way' });
        expect(line(s, 2, 100)).toMatchObject({ way: 1, buy: 1, state: 'buy' });
    });

    test('позначка «Замовлено» на заявці = в дорозі, без подвоєння із замовленням', () => {
        const s = build({
            objects: [obj(1)], needs: [need(1, 100, 4)],
            requests: [{ id: 1, installation_custom_id: 1, nomenclature_id: 100, quantity: 4, status: 'ordered' }],
            orders: [{ installation_custom_id: 1, items: [{ nomenclature_id: 100, quantity: 4 }] }],
        });
        expect(line(s, 1, 100)).toMatchObject({ way: 4, buy: 0 });
    });
});

test('позначка «Замовлено» повністю закриває «докупити», навіть якщо частину вже замовили', () => {
    const base = { objects: [obj(1)], needs: [need(1, 100, 5)] };
    const cases = [
        {},
        { requests: [{ id: 1, installation_custom_id: 1, nomenclature_id: 100, quantity: 2, status: 'ordered' }] },
        { orders: [{ installation_custom_id: 1, items: [{ nomenclature_id: 100, quantity: 3 }] }] },
    ];
    cases.forEach(c => {
        const it = buyList(build({ ...base, ...c }), ['work'])[0];
        const requests = [...(c.requests || []), { id: 9, installation_custom_id: 1, nomenclature_id: 100, quantity: orderedQty(it.objects[0]), status: 'ordered' }];
        expect(line(build({ ...base, ...c, requests }), 1, 100)).toMatchObject({ buy: 0, way: 5 });
    });
});

describe('винятки', () => {
    test('виїзд на заміри не вважаємо виїздом за комплектом', () => {
        expect(phaseOf('planning', 'tech_review', true)).toBe('early');
        expect(phaseOf('in_progress', 'installation', true)).toBe('trip');
        expect(phaseOf('in_progress', 'monitoring_setup', false)).toBe('finish');
        expect(phaseOf('on_hold', 'installation', false)).toBe('hold');
        expect(phaseOf('on_hold', 'proposal', true)).toBe('hold');
    });

    test('без специфікації: до погодження — спокійно, перед монтажем — потрібна', () => {
        const s = build({ objects: [obj(1, { workflow_stage: 'proposal' }), obj(2)], needs: [] });
        expect(s.byId.get(1).step.key).toBe('early');
        expect(s.byId.get(2).step.key).toBe('spec');
    });

    test('видали схоже замість специфікації — підказка біля «Докупити»', () => {
        const s = build({
            objects: [obj(1)], needs: [need(1, 101, 1)],
            site: [{ installation_custom_id: 1, nomenclature_id: 102, issued_quantity: 1 }],
        });
        expect(line(s, 1, 101).similar).toEqual([{ name: 'Електрозахист Перемикач 63А', qty: 1, unit: 'шт' }]);
        expect(buyList(s, ['work'])[0].doubt).toBe(1);
    });

    test('з КП рахуємо лише те, що ще не зайшло в потребу, і після специфікацій', () => {
        const base = { objects: [obj(1, { workflow_stage: 'proposal' }), obj(2)], needs: [need(2, 100, 1)], stock: [stock(100, 1, 1)], offers: [{ installation_custom_id: 1, nomenclature_id: 100, quantity: 2 }] };
        expect(buyList(build(base), ['early'])[0]).toMatchObject({ buy: 2 });
        expect(buyList(build({ ...base, offerNeeds: [{ installation_custom_id: 1, need_status: 'superseded' }] }), ['early'])).toEqual([]);
    });

    test('наступний крок: перед виїздом — видати, без виїзду — відкласти', () => {
        const raw = { objects: [obj(1), obj(2)], needs: [need(1, 100, 1), need(2, 100, 1)], stock: [stock(100, 1, 2)], visits: [visit(1, TODAY)] };
        const s = build(raw);
        expect(s.byId.get(1).step).toMatchObject({ key: 'issue', label: 'Видати 1' });
        expect(s.byId.get(2).step).toMatchObject({ key: 'reserve' });
    });

    test('резерв, який варто переглянути', () => {
        expect(reserveIssue({ status: 'completed', days: 1 })).toMatch('завершено');
        expect(reserveIssue({ status: 'in_progress', days: 40, hasVisit: false })).toMatch('40 дн');
        expect(reserveIssue({ status: 'in_progress', days: 40, hasVisit: true })).toBeNull();
        expect(reserveIssue({ status: 'planning', days: 5 })).toBeNull();
    });
});

describe('комплект', () => {
    test('збирає з двох складів одним списком', () => {
        const s = build({ objects: [obj(1)], needs: [need(1, 100, 5)], stock: [stock(100, 1, 2), stock(100, 2, 9)] });
        expect(planKit(s.byId.get(1).lines, s.stock, 'issue').map(x => [x.whName, x.qty])).toEqual([['Черепки', 5]]);
        const t = build({ objects: [obj(1)], needs: [need(1, 100, 5)], stock: [stock(100, 1, 2), stock(100, 2, 3)] });
        expect(planKit(t.byId.get(1).lines, t.stock, 'issue').map(x => [x.whName, x.qty])).toEqual([['Черепки', 3], ['База', 2]]);
    });

    test('видача бере спершу відкладене і не більше, ніж треба', () => {
        const s = build({
            objects: [obj(1)], needs: [need(1, 100, 5, { reserved: 2 })], stock: [stock(100, 1, 4, 6)],
            reservations: [{ installation_custom_id: 1, nomenclature_id: 100, warehouse_id: 1, reserved_quantity: 2, released_quantity: 0 }],
        });
        expect(planKit(s.byId.get(1).lines, s.stock, 'issue')).toMatchObject([{ whId: 1, qty: 5, on: true }]);
        expect(planKit(s.byId.get(1).lines, s.stock, 'reserve')).toMatchObject([{ whId: 1, qty: 3, on: true }]);
    });

    test('обіцяне іншим видно, але без позначки', () => {
        const s = build({ objects: [obj(1), obj(2)], needs: [need(1, 100, 2), need(2, 100, 2)], stock: [stock(100, 1, 3)] });
        const plan = planKit(s.byId.get(2).lines, s.stock, 'issue');
        expect(plan.map(x => [x.qty, x.on, x.rival])).toEqual([[1, true, false], [1, false, true]]);
    });
});

test('дата виїзду словами', () => {
    expect(tripLabel('2026-12-23', TODAY)).toBe('сьогодні');
    expect(tripLabel('2026-12-24', TODAY)).toBe('завтра');
});
