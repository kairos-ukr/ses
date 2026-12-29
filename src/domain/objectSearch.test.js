import { matchObject, parseQuery, rankObject } from './objectSearch';

const obj = {
    custom_id: 5565, name: "Об'єкт 10 кВт, Петренко", notes: 'подвійний тариф',
    client: { name: 'Петренко Іван', company_name: 'ТОВ "Сонце"', populated_place: 'Острог', phone: '+380501112233' },
    working_company: 'Тест', bank_name: 'Ощадбанк',
};
const found = (text, people) => matchObject(obj, parseQuery(text), people);

test('порожній запит нічого не шукає', () => {
    expect(parseQuery('   ')).toBeNull();
    expect(matchObject(obj, null)).toBe(true);
});

test('номер у будь-якому записі', () => {
    ['5565', 'СЕС-5565', 'сес 5565', 'сес5565', 'CEC-5565', '556'].forEach(q => expect(found(q)).toBe(true));
    expect(found('5566')).toBe(false);
});

test('телефон у будь-якому записі', () => {
    ['0501112233', '050 111 22 33', '+38 (050) 111-22-33', '380501112233', '11122'].forEach(q => expect(found(q)).toBe(true));
    expect(found('0509999999')).toBe(false);
});

test('назва, клієнт, місто, банк, примітка і кілька слів у будь-якому порядку', () => {
    ['обʼєкт', 'об’єкт', 'сонце', 'острог', 'ощад', 'тариф', 'острог петренко', 'Іван Петренко'].forEach(q => expect(found(q)).toBe(true));
    expect(found('петренко київ')).toBe(false);
});

test('менеджер і бригадир', () => {
    expect(found('коваль')).toBe(false);
    expect(found('коваль', ['Коваль Олег'])).toBe(true);
    expect(found('коваль', [undefined, 'Коваль Олег'])).toBe(true);
});

test('точний номер важливіший за згадку в тексті', () => {
    const other = { custom_id: 7001, name: 'Поруч із 5565', client: null };
    const q = parseQuery('5565');
    expect(matchObject(other, q)).toBe(true);
    expect(rankObject(obj, q)).toBeGreaterThan(rankObject(other, q));
});
