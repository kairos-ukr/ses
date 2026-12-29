import { clientMatches, clientState, keepClient, mainObject, normalizeUaPhone, sharedNumbers, withSameNumber } from './clients';

const A = { custom_id: 1001, name: 'Приклад Іван Петров', phone: '+380(50)1112233', created_at: '2026-01-01' };
const B = { custom_id: 2002, name: 'Іван Приклад', phone: '0501112233', created_at: '2026-03-01' };
const C = { custom_id: 10, name: 'Інший', phone: '+380671112233', created_at: '2026-02-01' };
const D = { custom_id: 11, name: 'Без номера', phone: '', created_at: '2026-02-01' };

test('той самий номер упізнаємо в будь-якому записі', () => {
    expect(withSameNumber([A, B, C, D], '+38 050 111 22 33').map(c => c.custom_id)).toEqual([1001, 2002]);
    expect(withSameNumber([A, B, C, D], '050 111 22 33', 1001).map(c => c.custom_id)).toEqual([2002]);
});

test('порожній або недописаний номер ні з ким не збігається', () => {
    expect(withSameNumber([A, B, C, D], '')).toEqual([]);
    expect(withSameNumber([A, B, C, D], '0501')).toEqual([]);
    expect(sharedNumbers([D, { ...D, custom_id: 12 }]).size).toBe(0);
});

test('номери, записані на кількох клієнтів', () => {
    const g = sharedNumbers([A, B, C, D]);
    expect([...g.values()].map(l => l.map(c => c.custom_id))).toEqual([[1001, 2002]]);
});

test('номер записуємо в одному вигляді', () => {
    expect(normalizeUaPhone('067 123-45-67')).toBe('+380671234567');
    expect(normalizeUaPhone('380671234567')).toBe('+380671234567');
    expect(normalizeUaPhone('+380(67)1234567')).toBe('+380671234567');
    expect(normalizeUaPhone('671234567')).toBe('+380671234567');
    expect(normalizeUaPhone(' ')).toBe('');
});

test('стан клієнта — за його об\'єктами', () => {
    expect(clientState([])).toBe('none');
    expect(clientState([{ status: 'completed' }, { status: 'in_progress' }])).toBe('work');
    expect(clientState([{ status: 'lost' }])).toBe('done');
    expect(mainObject([{ custom_id: 9, status: 'completed' }, { custom_id: 5, status: 'planning' }]).custom_id).toBe(5);
});

test('пошук за телефоном, номером клієнта, номером об\'єкта й місцем', () => {
    const objs = [{ custom_id: 3003, name: 'ОСББ Приклад' }];
    expect(clientMatches(A, objs, '050 111')).toBe(true);
    expect(clientMatches(A, objs, '1001')).toBe(true);
    expect(clientMatches(A, objs, 'СЕС-3003')).toBe(true);
    expect(clientMatches(A, objs, 'осбб')).toBe(true);
    expect(clientMatches(A, objs, '067 111')).toBe(false);
    expect(clientMatches({ ...A, populated_place: 'Рівне' }, [], 'рівне')).toBe(true);
});

test('лишаємо того, в кого більше об\'єктів, потім старший запис', () => {
    expect(keepClient([A, B], c => (c === B ? 2 : 0)).custom_id).toBe(2002);
    expect(keepClient([B, A], () => 1).custom_id).toBe(1001);
});
