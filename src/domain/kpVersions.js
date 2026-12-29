// =====================================================================
//  K-CORE · Варіанти КП у заявці: що надіслали, що змінили, що погодили
//
//  Поки КП готують, це чернетка. «Надіслано клієнту» фіксує варіант: він
//  більше не змінюється. Наступний варіант програма порівнює сама.
//  Погоджений — рівно один. history — що з варіантом було, лише доповнюється.
//  Зберігаються в kp_records, розділ versions.
// =====================================================================

import { groupsOf, inCurrency, n, paramsOf, totalsOf } from './kp';
import { formatMoney } from './objects';

const txt = (v) => String(v).replace('.', ',');
const clone = (x) => JSON.parse(JSON.stringify(x));

/** Сума КП у її валюті, без копійок */
export const offerTotal = (draft) => Math.round(inCurrency(totalsOf(draft).total, draft));

export const acceptedOf = (versions) => (versions || []).find(v => v.acceptedAt) || null;

/** Новий зафіксований варіант із чернетки rec = { id, number, draft } */
export const freezeVersion = ({ rec, leadId, versions = [], by, at }) => {
    const no = Math.max(0, ...versions.map(v => v.no || 0)) + 1;
    const prev = versions.find(v => v.no === no - 1);
    const par = paramsOf(rec.draft);
    return {
        id: `${rec.id}_v${no}`, proposalId: rec.id, leadId, number: rec.number, no,
        total: offerTotal(rec.draft), currency: rec.draft.currency === 'UAH' ? 'UAH' : 'USD', kw: par.pvKw || par.invKw || null,
        changes: prev?.draft ? diffDrafts(prev.draft, rec.draft) : [],
        sentAt: at, sentBy: by ?? null, acceptedAt: null, acceptedBy: null,
        history: [{ what: 'sent', at, by: by ?? null }],
        draft: clone(rec.draft),
    };
};

/** Позначити погодженим (on) або зняти. Повертає лише варіанти, що змінились, — спершу ті, з яких знято */
export const withAccepted = (versions, id, on, by, at) => {
    const mark = (v, yes) => ({
        ...v, acceptedAt: yes ? at : null, acceptedBy: yes ? by ?? null : null,
        history: [...(v.history || []), { what: yes ? 'accepted' : 'unaccepted', at, by: by ?? null }],
    });
    const out = versions.filter(v => v.acceptedAt && (v.id !== id || !on)).map(v => mark(v, false));
    const target = versions.find(v => v.id === id);
    if (on && target && !target.acceptedAt) out.push(mark(target, true));
    return out;
};

const KIND = { panel: 'Панелі', inverter: 'Інвертор', battery: 'Акумулятор', other: 'Інше', mounting: 'Конструкція', protection: 'Захист', cable: 'Кабель', work: 'Монтаж', logistics: 'Доставка' };
const title = (it) => [it.model || it.name].filter(Boolean).join(' ').trim();
const keyOf = (it) => (it.nomenclatureId ? `n${it.nomenclatureId}` : it.cableKey ? `c${it.cableKey}` : `${it.kind}|${it.model || it.name}`.toLowerCase());
const qtyText = (it) => `${txt(it.qty)} ${it.unit || 'шт'}`;

/** Що змінилось між двома чернетками: прості рядки для стрічки */
export const diffDrafts = (prev, next) => {
    const out = [];
    const [a, b] = [prev, next].map(d => groupsOf(d));

    // Обладнання: заміну в межах одного виду показуємо одним рядком
    ['panel', 'inverter', 'battery', 'other'].forEach(kind => {
        const was = a[0].items.filter(i => i.kind === kind), now = b[0].items.filter(i => i.kind === kind);
        const gone = was.filter(x => !now.some(y => keyOf(y) === keyOf(x)));
        const fresh = now.filter(x => !was.some(y => keyOf(y) === keyOf(x)));
        while (gone.length && fresh.length) {
            const [x, y] = [gone.shift(), fresh.shift()];
            out.push(`${KIND[kind]}: ${title(x)} → ${title(y)}${x.qty !== y.qty ? `, ${txt(x.qty)} → ${qtyText(y)}` : ''}`);
        }
        gone.forEach(x => out.push(`Прибрали: ${title(x)}`));
        fresh.forEach(x => out.push(`Додали: ${title(x)}, ${qtyText(x)}`));
        now.forEach(y => {
            const x = was.find(w => keyOf(w) === keyOf(y));
            if (!x) return;
            if (x.qty !== y.qty) out.push(`${title(y)}: ${txt(x.qty)} → ${qtyText(y)}`);
            if (x.price !== y.price) out.push(`${title(y)}: ціна $${txt(x.price)} → $${txt(y.price)}`);
        });
    });

    // Роботи, кабель і додаткове. Ціни робіт ідуть за потужністю, тому показуємо лише появу й зникнення
    const names = (g) => new Map(g[1].items.filter(i => i.mode !== 'actual').map(i => [i.kind === 'other' ? keyOf(i) : i.cableKey ? `c${i.cableKey}` : i.kind, i]));
    const [wa, wb] = [names(a), names(b)];
    wa.forEach((it, k) => { if (!wb.has(k)) out.push(`Прибрали: ${it.kind === 'other' ? it.name : it.name.toLowerCase()}`); });
    wb.forEach((it, k) => {
        const x = wa.get(k);
        if (!x) out.push(`Додали: ${it.kind === 'other' ? it.name : it.name.toLowerCase()}`);
        else if (it.kind === 'cable' && x.qty !== it.qty) out.push(`${it.name}: ${txt(x.qty)} → ${qtyText(it)}`);
        else if (it.kind === 'other' && x.price !== it.price) out.push(`${it.name}: ціна $${txt(x.price)} → $${txt(it.price)}`);
    });

    if (n(prev.discount) !== n(next.discount)) out.push(`Знижка: ${txt(n(prev.discount))}% → ${txt(n(next.discount))}%`);

    // Різниця в сумі — лише в одній валюті, інакше це був би курс, а не зміна
    const [ca, cb] = [prev, next].map(d => (d.currency === 'UAH' ? 'UAH' : 'USD'));
    if (ca !== cb) out.push(`Валюта: ${ca === 'UAH' ? 'гривня' : 'долар'} → ${cb === 'UAH' ? 'гривня' : 'долар'}`);
    else {
        const d = offerTotal(next) - offerTotal(prev);
        if (d) out.push(`${d < 0 ? 'Дешевше' : 'Дорожче'} на ${formatMoney(Math.abs(d), cb)}`);
    }
    return out;
};
