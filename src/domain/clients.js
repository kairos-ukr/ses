// =====================================================================
//  K-CORE · Клієнти: правила
//
//  Один телефон — один клієнт. Порівнюємо останні 9 цифр, тож
//  «067 123 45 67», «+380671234567» і «+380(67)1234567» — той самий номер.
//  Лише обчислення, тести — clients.test.js.
// =====================================================================

import { phoneKey } from './leads';
import { isObjectActive } from './objects';

export { phoneKey };

export const OBJECT_TYPES = [
    { key: 'Приватний будинок', short: 'Приватний' },
    { key: "Комерційний об'єкт", short: 'Комерція' },
    { key: 'Промислове підприємство', short: 'Промисловість' },
    { key: 'Офісна будівля', short: 'Офіс' },
];
export const typeShort = (key) => OBJECT_TYPES.find(t => t.key === key)?.short || key || '';

export const clientTitle = (c) => c?.company_name || c?.name || '';
export const clientPlace = (c) => [c?.populated_place, c?.oblast].map(x => String(x || '').trim()).filter(Boolean).join(', ');

/** Як номер записуємо в базу: 0671234567 → +380671234567 */
export const normalizeUaPhone = (raw) => {
    const digits = String(raw ?? '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 9) return `+380${digits}`;
    return digits.startsWith('0') ? `+38${digits}` : `+${digits}`;
};

/** Клієнти з таким самим номером; exceptId — кого не рахуємо (його самого редагують) */
export const withSameNumber = (clients, phone, exceptId = null) => {
    const key = phoneKey(phone);
    if (!key) return [];
    return (clients || []).filter(c => phoneKey(c.phone) === key && (exceptId == null || Number(c.custom_id) !== Number(exceptId)));
};

/** Номери, записані на кількох клієнтів: Map «ключ номера» → [клієнти] */
export const sharedNumbers = (clients) => {
    const by = new Map();
    (clients || []).forEach(c => {
        const key = phoneKey(c.phone);
        if (!key) return;
        if (!by.has(key)) by.set(key, []);
        by.get(key).push(c);
    });
    return new Map([...by].filter(([, list]) => list.length > 1));
};

/** Де клієнт зараз: work — є об'єкт у роботі, done — об'єкти є, але не в роботі, none — об'єктів немає */
export const clientState = (objects) => {
    if (!objects?.length) return 'none';
    return objects.some(o => isObjectActive(o.status)) ? 'work' : 'done';
};

/** Об'єкт, який показуємо в рядку: спершу той, що в роботі, потім новіший */
export const mainObject = (objects) => [...(objects || [])].sort((a, b) =>
    Number(isObjectActive(b.status)) - Number(isObjectActive(a.status)) || b.custom_id - a.custom_id)[0] || null;

/** Пошук: ім'я, компанія, місце, номер клієнта, телефон у будь-якому записі, об'єкти */
export const clientMatches = (c, objects, query) => {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    const digits = q.replace(/\D/g, '');
    if (digits.length >= 4 && !/[a-zа-яіїєґ]/i.test(q)) {
        if (String(c.phone || '').replace(/\D/g, '').includes(digits.slice(-9))) return true;
        return [c.custom_id, ...(objects || []).map(o => o.custom_id)].some(id => String(id) === digits);
    }
    const text = q.replace(/^сес-?/, '');
    return [c.name, c.company_name, c.populated_place, c.oblast, c.notes, c.custom_id, ...(objects || []).flatMap(o => [o.name, o.custom_id])]
        .some(v => v != null && String(v).toLowerCase().includes(text));
};

/** Кого лишити, коли об'єднуємо: більше об'єктів, потім старший запис */
export const keepClient = (list, countOf) => [...list].sort((a, b) =>
    countOf(b) - countOf(a) || String(a.created_at || '').localeCompare(String(b.created_at || '')))[0] || null;
