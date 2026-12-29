// =====================================================================
//  K-CORE · КП → таблиця для рахунку (бухгалтеру)
//
//  Рахунок виписують у гривні, тому ціни переводяться за курсом КП.
//  Ціну округлюємо до копійки ще до множення: інакше «ціна × кількість»
//  у рахунку не зійдеться з сумою рядка. Через це загальна сума може
//  відрізнятися від КП на копійки або кілька гривень.
//  «За фактом» у суму не входить — такі позиції йдуть окремим рядком.
//  Тут лише цифри; файли Word і Excel — у utils/kpInvoiceFiles.js.
// =====================================================================

import { groupsOf, n } from './kp';

const kop = (v) => Math.round((n(v) + Number.EPSILON) * 100) / 100;
const dmy = (iso) => String(iso || '').split('-').reverse().join('.');

export const invoiceOf = (draft, number = '') => {
    const c = draft.client || {};
    const rate = n(draft.rate);
    const rows = [];
    const byFact = [];
    const noPrice = [];
    groupsOf(draft).forEach((g) => g.items.forEach((it) => {
        const name = [it.name, it.model, it.desc].map((x) => String(x || '').trim()).filter(Boolean).join(', ');
        if (it.mode === 'actual') { byFact.push(it.name); return; }
        const qty = it.mode === 'lump' ? 1 : n(it.qty);
        if (!(qty > 0)) return;
        const price = kop(n(it.price) * rate);
        if (!(price > 0)) noPrice.push(it.model || it.name);
        rows.push({ no: rows.length + 1, name, qty, unit: it.unit || 'шт', price, amount: kop(price * qty) });
    }));
    const subtotal = kop(rows.reduce((s, r) => s + r.amount, 0));
    const percent = Math.min(Math.max(n(draft.discount), 0), 100);
    const discount = kop((subtotal * percent) / 100);
    const company = String(c.company_name || '').trim();
    const buyerName = company || c.name || '';
    const manager = { name: String(draft.manager?.name || '').trim(), phone: String(draft.manager?.phone || '').trim() };
    return {
        number,
        date: dmy(draft.date),
        rate,
        showRate: draft.currency !== 'UAH',
        seller: draft.company || c.working_company || '',
        buyer: {
            name: buyerName,
            contact: company ? c.name || '' : '',
            phone: c.phone || '',
            place: [c.oblast, c.populated_place].filter(Boolean).join(', '),
        },
        manager,             // хто зробив КП: бухгалтер знає, кого перепитати
        missing: [buyerName ? '' : 'клієнта', buyerName && !c.phone ? 'телефон клієнта' : '', manager.name ? '' : 'менеджера'].filter(Boolean),
        rows, byFact, noPrice, subtotal, percent, discount,
        total: kop(subtotal - discount),
    };
};

/** Рядки «підпис: значення» над таблицею; порожніх не показуємо */
export const invoiceHead = (inv) => [
    ['Продавець', inv.seller],
    ['Покупець', inv.buyer.name],
    ['Контактна особа', inv.buyer.contact],
    ['Телефон покупця', inv.buyer.phone],
    ['Адреса', inv.buyer.place],
    ['Менеджер', [inv.manager.name, inv.manager.phone].filter(Boolean).join(', ')],
    ['Курс', inv.showRate ? `${String(inv.rate).replace('.', ',')} грн за 1 $` : ''],
].filter(([, v]) => v);

export const invoiceTitle = (inv) => `Дані для рахунку до ${inv.number || 'КП'} від ${inv.date}`;

export const invoiceNote = (inv) => (inv.byFact.length ? `За фактичними витратами, у суму не входить: ${inv.byFact.join(', ')}.` : '');
