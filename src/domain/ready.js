// =====================================================================
//  K-CORE · Готовність об'єкта до виїзду — одне правило для всіх екранів
//
//  Завдання менеджера — довести об'єкт до ясності: чи все є і коли можна
//  їхати. Специфікацію й матеріали програма бачить сама (domain/supply),
//  решту каже менеджер (таблиця visit_ready):
//    ready — можна їхати, wait — чекаємо клієнта, question — є питання.
//
//  Нічого не забороняємо: «можна їхати» менеджер каже і тоді, коли
//  чогось не вистачає, — просто поруч видно, чого саме.
//
//  Лише обчислення, тести — ready.test.js.
// =====================================================================

import { dayDiff, tripLabel } from './supply';

export const READY_DAYS = 14;        // «можна їхати» старше — варто перепитати

/** Групи сторінки «Готовність», у порядку, в якому ними займаються */
export const READY_GROUPS = [
    { key: 'open', label: "Треба з'ясувати", short: "з'ясувати", tone: 'danger', hint: 'немає специфікації, матеріалів або лишилось питання' },
    { key: 'confirm', label: 'Усе є — лишилось підтвердити', short: 'підтвердити', tone: 'warn', hint: 'матеріали є, менеджер ще не сказав «можна їхати»' },
    { key: 'go', label: 'Можна їхати', short: 'можна їхати', tone: 'ok', hint: 'менеджер підтвердив' },
    { key: 'wait', label: 'Чекаємо клієнта', short: 'чекаємо клієнта', tone: 'info', hint: 'клієнту зручно пізніше' },
];

const ITEMS = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'позиції' : 'позицій'}`;

/** Кому потрібна готовність: усе між погодженням і завершенням */
export const needsReady = (o) => ['trip', 'work', 'finish'].includes(o.phase);

/** Матеріали одним рядком: ok — усе є, null — рахувати нічого */
export function materialsOf(o) {
    const c = o.counts;
    if (!c.all) return { ok: false, text: 'немає специфікації', missing: 'spec' };
    if (c.done === c.all) return { ok: true, text: 'усе видано' };
    if (c.buy > 0) return { ok: false, text: `не вистачає ${ITEMS(c.buy)}`, missing: 'buy' };
    if (c.way > 0) return { ok: false, text: `у дорозі ${c.way}`, missing: 'way' };
    return { ok: true, text: 'усе є' };
}

/**
 * o — об'єкт з domain/supply; mark — рядок visit_ready або null; today — 'РРРР-ММ-ДД'.
 * → { key, title, materials, from, note, stale, soon }
 *   soon — виїзд у графіку сьогодні-завтра, а ясності немає
 */
export function readyOf(o, mark, today) {
    const materials = materialsOf(o);
    const from = mark?.from_date || null;
    const ahead = from ? dayDiff(from, today) > 0 : false;
    const old = !!mark && dayDiff(today, String(mark.updated_at).slice(0, 10)) > READY_DAYS;
    const base = { materials, from, note: mark?.note || '', stale: false };
    const done = (key, title, extra = {}) => ({
        ...base, key, title, ...extra,
        soon: key !== 'go' && !!o.visit && dayDiff(o.visit.date, today) <= 1,
    });
    const auto = () => (materials.ok ? done('confirm', 'Усе є — підтвердьте')
        : done('open', materials.missing === 'spec' ? 'Немає специфікації' : materials.missing === 'way' ? 'Матеріали в дорозі' : 'Не вистачає матеріалів'));

    if (mark?.state === 'question') return done('open', 'Є питання');
    if (mark?.state === 'wait') {
        if (ahead) return done('wait', `Клієнту зручно ${tripLabel(from, today)}`);
        // Названий день настав: чекати вже нема чого — треба подзвонити
        if (from) return done('open', 'Час домовитись з клієнтом', { stale: true });
        return old ? done('open', 'Клієнт давно мовчить', { stale: true }) : done('wait', 'Чекаємо клієнта');
    }
    if (mark?.state === 'ready') {
        if (old && !ahead && !o.visit) return done('confirm', 'Підтверджено давно — перепитайте', { stale: true });
        return done('go', ahead ? `Можна їхати ${tripLabel(from, today)}` : 'Можна їхати');
    }
    return auto();
}

/** Черга в групі: спершу хто раніше їде, далі за днем від клієнта, далі назва */
export const compareReady = (a, b) => Number(b.r.soon) - Number(a.r.soon)
    || String(a.o.visit?.date || a.r.from || '9999').localeCompare(String(b.o.visit?.date || b.r.from || '9999'))
    || a.o.name.localeCompare(b.o.name, 'uk');

/** Чи радити об'єкт у графік на день date */
export function suggestFor(r, date) {
    if (!r) return null;
    if (r.key === 'wait') return r.from && r.from <= date ? { score: 90, why: r.title.toLowerCase() } : { skip: true };
    if (r.from && r.from > date) return { skip: true };
    if (r.key === 'go') return { score: r.materials.ok ? 120 : 95, why: r.materials.ok ? 'менеджер підтвердив, усе є' : `менеджер підтвердив, ${r.materials.text}` };
    if (r.key === 'confirm') return { score: 70, why: 'матеріали є, менеджер не підтвердив' };
    return { score: 0, why: r.note ? `питання: ${r.note}` : r.title.toLowerCase() };
}
