import { TextDecoder, TextEncoder } from 'util';
import * as XLSX from 'xlsx';
import { applyRules, docTypeOf, emptyDraft, mergeRules, toDocInput, toOffer } from './kp';
import { invoiceHead, invoiceNote, invoiceOf } from './kpInvoice';
import { buildDocx, buildXlsx } from '../utils/kpInvoiceFiles';

global.TextEncoder = global.TextEncoder || TextEncoder;

const rules = mergeRules(null);
const make = (p = {}) => applyRules({
    ...emptyDraft({ rules, rate: 43.85 }),
    client: { name: 'Іван', company_name: 'ТОВ «Приклад»', phone: '+380670000000', populated_place: 'Острог' },
    company: 'Кайрос',
    date: '2026-12-23',
    equipment: [
        { key: 'a', kind: 'panel', name: 'Сонячна панель', model: 'LR8 <620> & Co', desc: '620 Вт', qty: 16, unit: 'шт', price: 92.5, specs: { w: 620 } },
        { key: 'b', kind: 'inverter', name: 'Інвертор', model: 'SUN-10K', qty: 1, unit: 'шт', price: 1480, specs: { kw: 10 } },
    ],
    ...p,
}, rules);

test('ціна переводиться в гривню, а сума рядка дорівнює ціні на кількість', () => {
    const inv = invoiceOf(make(), 'КП-0007');
    expect(inv.rows[0]).toMatchObject({ no: 1, qty: 16, price: 4056.13, amount: 64898.08 });
    inv.rows.forEach((r) => expect(r.amount).toBeCloseTo(r.price * r.qty, 2));
    expect(inv.total).toBeCloseTo(inv.rows.reduce((s, r) => s + r.amount, 0), 2);
});

test('кабель без метрів не входить у суму, а з метрами входить', () => {
    const without = invoiceOf(make());
    expect(without.byFact).toEqual(['Сонячний кабель', 'Електрика']);
    expect(invoiceNote(without)).toContain('у суму не входить: Сонячний кабель, Електрика');
    const d = make();
    const inv = invoiceOf({ ...d, cable: { ...d.cable, dc: { ...d.cable.dc, m: '60' } } });
    expect(inv.byFact).toEqual(['Електрика']);
    expect(inv.total - without.total).toBeCloseTo(60 * 89.89, 2);
});

test('знижка окремим рядком, вимкнена робота не потрапляє в рахунок', () => {
    const d = make({ discount: '3' });
    const inv = invoiceOf({ ...d, works: { ...d.works, logistics: { ...d.works.logistics, on: false } } });
    expect(inv.discount).toBeCloseTo(inv.subtotal * 0.03, 2);
    expect(inv.total).toBeCloseTo(inv.subtotal - inv.discount, 2);
    expect(inv.rows.some((r) => r.name.startsWith('Логістика'))).toBe(false);
});

test('позиція без ціни позначається, курс видно лише для доларової КП', () => {
    const d = make();
    expect(invoiceOf({ ...d, equipment: [{ ...d.equipment[1], price: '' }] }).noPrice).toEqual(['SUN-10K']);
    expect(invoiceHead(invoiceOf(d)).map(([k]) => k)).toContain('Курс');
    expect(invoiceHead(invoiceOf({ ...d, currency: 'UAH' })).map(([k]) => k)).not.toContain('Курс');
});

test('у файлі є покупець, контактна особа, телефон і менеджер', () => {
    const inv = invoiceOf(make({ manager: { name: 'Петренко Ольга', phone: '+380501112233' } }), 'КП-0007');
    const head = Object.fromEntries(invoiceHead(inv));
    expect(head).toMatchObject({ 'Покупець': 'ТОВ «Приклад»', 'Контактна особа': 'Іван', 'Телефон покупця': '+380670000000', 'Менеджер': 'Петренко Ольга, +380501112233' });
    expect(inv.missing).toEqual([]);
    const zip = XLSX.CFB.read(new Uint8Array(buildDocx(inv)), { type: 'array' });
    const word = new TextDecoder().decode(Uint8Array.from(XLSX.CFB.find(zip, '/word/document.xml').content));
    const sheet = XLSX.utils.sheet_to_csv(XLSX.read(buildXlsx(inv), { type: 'array' }).Sheets['Для рахунку']);
    [word, sheet].forEach((t) => ['Петренко Ольга', '+380501112233', 'Іван', '+380670000000'].forEach((v) => expect(t).toContain(v)));
});

test('приватний клієнт — покупець без зайвого рядка; відсутнє названо', () => {
    const person = invoiceOf(make({ client: { name: 'Коваль Іван', phone: '' }, manager: { name: '', phone: '' } }));
    expect(invoiceHead(person).map(([k]) => k)).toEqual(['Продавець', 'Покупець', 'Курс']);
    expect(person.missing).toEqual(['телефон клієнта', 'менеджера']);
    expect(invoiceOf(make({ client: null })).missing).toContain('клієнта');
});

test('«зелений» тариф діє лише для мережевої станції, в угоду йде «Мережева»', () => {
    const d = make({ gridUse: 'green' });
    const grid = { ...d, equipment: [d.equipment[0], { ...d.equipment[1], name: 'Мережевий інвертор' }] };
    expect(toDocInput(grid).system.type).toBe('green');
    expect(toDocInput({ ...grid, gridUse: undefined }).system.type).toBe('ongrid');   // КП, збережені раніше
    expect(toOffer(grid).head.station_type).toBe('Мережева');
    expect(docTypeOf(d)).toBe('hybrid');
});

test('Excel відкривається й містить ті самі числа та формули', () => {
    const inv = invoiceOf(make({ discount: '3' }), 'КП-0007');
    const ws = XLSX.read(buildXlsx(inv), { type: 'array' }).Sheets['Для рахунку'];
    const cells = Object.entries(ws).filter(([k]) => /^[A-Z]+\d+$/.test(k));
    const total = cells.find(([, c]) => c.v === 'До сплати, грн')[0].slice(1);
    expect(ws[`F${total}`].v).toBeCloseTo(inv.total, 2);
    expect(ws[`F${total}`].f).toBe(`F${total - 2}+F${total - 1}`);
});

test('Word — zip із таблицею; лапки й знаки з назв не ламають файл', () => {
    const inv = invoiceOf(make(), 'КП-0007');
    const zip = XLSX.CFB.read(new Uint8Array(buildDocx(inv)), { type: 'array' });
    const xml = new TextDecoder().decode(Uint8Array.from(XLSX.CFB.find(zip, '/word/document.xml').content));
    expect(xml).toContain('LR8 &lt;620&gt; &amp; Co');
    expect(new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('parsererror')).toHaveLength(0);
    expect(xml.match(/<w:tr>/g)).toHaveLength(inv.rows.length + 2);
});
