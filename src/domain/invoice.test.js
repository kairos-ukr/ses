import { parseInvoiceRows, parseInvoiceSheets, parseNumber, parseUaDate, unitKey, guessObject, findSupplier, findDuplicate, mergeLines, suggestItems, ampsOf } from './invoice';

// Вигаданий рахунок тієї самої форми, що дають постачальники: порожні колонки між полями, одиниця без заголовка
const row = (cells) => { const r = []; Object.entries(cells).forEach(([i, v]) => { r[i] = v; }); return r; };
const FORM = [
    [],
    row({ 1: 'Рахунок на оплату по замовленню № 77-А від 3 грудня 2026 р.' }),
    row({ 1: 'Постачальник:', 6: 'ФОП Тестенко Тест Тестович' }),
    row({ 7: 'Р/р UA00, Банк, МФО 000000' }),
    row({ 1: 'Покупець:', 6: 'ТОВ "ПРИКЛАД"' }),
    row({ 1: '№', 3: 'Товар', 25: 'Кількість', 30: 'Ціна з ПДВ', 33: 'Сума з ПДВ' }),
    [],
    row({ 1: '1', 3: 'Провід ПВ3 нгд 1,5', 25: 8.5, 28: 'м', 30: 12.5, 33: 106.25 }),
    row({ 1: '2', 3: 'Автоматичний вимикач,  2-полюсний', 25: 3, 28: 'шт', 30: '1 626,25', 33: '4 878,75' }),
    [],
    row({ 23: 'Разом:', 32: 4985 }),
    row({ 25: 'У тому числі ПДВ:', 32: 830.83 }),
    row({ 1: 'Всього найменувань 2, на суму 4 985,00 грн.' }),
];

test('рахунок читається повністю: хто, номер, дата, позиції, сума', () => {
    const r = parseInvoiceRows(FORM);
    expect(r).toMatchObject({ supplier: 'ФОП Тестенко Тест Тестович', number: '77-А', date: '2026-12-03', total: 4985, itemsSum: 4985, sumOk: true });
    expect(r.items).toEqual([
        { name: 'Провід ПВ3 нгд 1,5', quantity: 8.5, unit: 'м', price: 12.5, sum: 106.25 },
        { name: 'Автоматичний вимикач, 2-полюсний', quantity: 3, unit: 'шт', price: 1626.25, sum: 4878.75 },
    ]);
});

test('інша форма: одиниця своєю колонкою, без ціни — рахуємо із суми', () => {
    const r = parseInvoiceSheets([[['порожній аркуш']], [
        ['Видаткова накладна № 5 від 01.12.2026'], ['Постачальник: ТОВ "Лампа", ЄДРПОУ 123'],
        ['Найменування', 'Од.', 'К-сть', 'Сума'], ['Клема', 'шт', 4, 10], ['Усього', '', '', 10],
    ]]);
    expect(r).toMatchObject({ supplier: 'ТОВ "Лампа"', number: '5', date: '2026-12-01', total: 10 });
    expect(r.items).toEqual([{ name: 'Клема', quantity: 4, unit: 'шт', price: 2.5, sum: 10 }]);
});

test('сума не сходиться з «Разом» — кажемо', () => {
    const rows = FORM.map(r => (r[23] === 'Разом:' ? row({ 23: 'Разом:', 32: 9000 }) : r));
    expect(parseInvoiceRows(rows).sumOk).toBe(false);
});

test('файл без таблиці товарів — null, а не порожній рахунок', () => {
    expect(parseInvoiceRows([['Привіт'], ['Товар', 'Опис']])).toBeNull();
    expect(parseInvoiceSheets([])).toBeNull();
});

test('числа й дати', () => {
    expect(['1 707,50', '1.707,50', '1,707.50', 12, '5 201,88 грн.', 'м', ''].map(parseNumber)).toEqual([1707.5, 1707.5, 1707.5, 12, 5201.88, null, null]);
    expect(['28 жовтня 2026 р.', '5.1.26', '31.02.2026', 'колись'].map(parseUaDate)).toEqual(['2026-10-28', '2026-01-05', null, null]);
});

test('одиниці рахунку й складу порівнюються', () => {
    expect(unitKey('м')).toBe(unitKey('Метри'));
    expect(unitKey('шт.')).toBe(unitKey('Штука'));
    expect(unitKey('м')).not.toBe(unitKey('Штука'));
});

test("об'єкт із назви файлу — лише коли він один", () => {
    const objects = [{ custom_id: 1, name: 'Острог, Петренко' }, { custom_id: 2, name: 'Острог 10 кВт Інший' }, { custom_id: 3, name: 'Рівне, Квіткова_1' }];
    expect(guessObject('Петренко Острог 10К_1.xls', objects)).toBe(1);
    expect(guessObject('Квіткова.xls', objects)).toBe(3);
    expect(guessObject('Острог.xls', objects)).toBeNull();      // підходять два
    expect(guessObject('Дубно бн.xls', objects)).toBeNull();
    expect(guessObject('рахунок 12.xls', objects)).toBeNull();
});

test('постачальник і повторний рахунок', () => {
    const suppliers = [{ id: 7, name: 'ТОВ «Лампа»' }];
    expect(findSupplier('тов "лампа"', suppliers)).toBe(7);
    expect(findSupplier('ФОП Інший', suppliers)).toBeNull();
    const orders = [{ id: 1, supplier_id: 7, invoice_number: '542', invoice_date: '2026-11-12', status: 'sent' }, { id: 2, supplier_id: 7, invoice_number: '9', invoice_date: null, status: 'cancelled' }];
    expect(findDuplicate({ number: '542', date: '2026-11-12' }, null, orders)?.id).toBe(1);
    expect(findDuplicate({ number: '542', date: '2025-11-12' }, 7, orders)).toBeNull();   // минулорічний номер
    expect(findDuplicate({ number: '9', date: null }, 7, orders)).toBeNull();              // скасований не рахуємо
});

test('дві назви рахунку на одну позицію складу — один рядок', () => {
    expect(mergeLines([{ nomenclature_id: 1, quantity: 10, unit_price: 40 }, { nomenclature_id: 2, quantity: 1, unit_price: 5 }, { nomenclature_id: 1, quantity: 30, unit_price: 20 }]))
        .toEqual([{ nomenclature_id: 1, quantity: 40, unit_price: 25 }, { nomenclature_id: 2, quantity: 1, unit_price: 5 }]);
});

describe('марка постачальника → позиція складу', () => {
    const names = ['Автоматичний вимикач 2-полюсний', 'Автоматичний вимикач 2-полюсний (50А)', 'Автоматичний вимикач 2-полюсний (63А)', 'Автоматичний вимикач 3-полюсний (50А)', 'Автоматичний вимикач 3-полюсний (100А)',
        'ОПН (обмежувач перенапруги) 275В 1-полюсний E.NEXT', 'ОПН (обмежувач перенапруги) 275В (4-х полюсний) E.NEXT', '3-позиційний перемикач 2-полюсний (63A)', '3-позиційний перемикач 2-полюсний (100А)',
        'Пластиковий щит ЕСН (на 18 модулів)', 'Пластиковий щит ЕСН (на 24 модулі)', 'Труба гофрована УФ 32 мм', 'Труба гофрована УФ (40 Дтр)', 'ПВС 5*10', 'ПВС 5*16', 'Бітумна стрічка 100 мм'];
    const noms = names.map((name, id) => ({ id, name }));
    const first = (raw) => suggestItems(raw, noms)[0]?.name;

    test('перша підказка — та сама річ із тими самими числами', () => {
        expect(first('Автоматичний вимикач, 2-полюсний, HL-C50/2')).toBe('Автоматичний вимикач 2-полюсний (50А)');
        expect(first('Автоматичний вимикач, 3-полюсний, HL-C50/3')).toBe('Автоматичний вимикач 3-полюсний (50А)');
        expect(first('Пристрій для захисту від імпульсних перенапруг e.pro.spd.1C.275, 1P, клас С')).toBe('ОПН (обмежувач перенапруги) 275В 1-полюсний E.NEXT');
        expect(first('Пристрій для захисту від імпульсних перенапруг e.pro.spd.4C.275, 4P, клас С')).toBe('ОПН (обмежувач перенапруги) 275В (4-х полюсний) E.NEXT');
        expect(first('Перемикач навантаження I-0-II 2P 63A')).toBe('3-позиційний перемикач 2-полюсний (63A)');
        expect(first('Пласт. щит ЕСН 24РТ (24мод. зовн. вик.ІР65)')).toBe('Пластиковий щит ЕСН (на 24 модулі)');
        expect(first('Труба гофрована електромонтажна з протяжкою, УФ-стійка, 320 N/5см; ф32мм; ПВХ; чорна; Бухта 50 м')).toBe('Труба гофрована УФ 32 мм');
        expect(first('Провід ПВС 5х10')).toBe('ПВС 5*10');
    });

    test('чого на складі немає — не вигадуємо', () => {
        expect(suggestItems('Гільза мідна луджена кабельна з\'єднувальна e.tube.stand.gty.10', noms)).toEqual([]);
        expect(suggestItems('', noms)).toEqual([]);
    });

    test('ампери з марки й зі складської назви порівнюються', () => {
        expect([ampsOf('Автоматичний вимикач, 3-полюсний, HL-C40/3'), ampsOf('Автоматичний вимикач 3-полюсний (63А)'), ampsOf('Провід ПВС 5х10')]).toEqual([40, 63, null]);
    });
});
