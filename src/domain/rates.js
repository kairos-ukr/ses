// =====================================================================
//  K-CORE · Ставка за день із датою, з якої вона діє
//
//  Ставка діє з вказаного дня, доки не почне діяти наступна. Кожен день
//  рахується за ставкою того дня: підняли з 15 січня — дні до 15-го
//  лишаються за старою. Дні до першої ставки — без ставки, у суму не йдуть.
//  Те саме правило — у базі: v_object_labour_cost (собівартість робіт).
// =====================================================================

import { shiftDay } from './period';

/** Ставки людини від новішої до старішої */
export const sortRates = (list) => (list || []).slice().sort((a, b) => b.date_from.localeCompare(a.date_from));

/** Ставка на день або null */
export const rateOn = (list, day) => {
    const r = sortRates(list).find(x => x.date_from <= day);
    return r?.day_rate == null ? null : Number(r.day_rate);
};

/** Історія з датою кінця: [{ …, to }] — to порожнє, якщо ставка діє й далі */
export const rateHistory = (list) => sortRates(list).map((r, i, a) => ({ ...r, to: i === 0 ? null : shiftDay(a[i - 1].date_from, -1) }));

/** Що діє сьогодні і що почнеться пізніше */
export const currentRate = (list, today) => {
    const h = rateHistory(list);
    return { now: h.find(r => r.date_from <= today) || null, next: h.filter(r => r.date_from > today).pop() || null };
};

/** Дні → відрізки з однаковою ставкою: [{ rate, from, to, days, sum }] і разом */
export function wageOf(days, list) {
    const parts = [];
    days.slice().sort().forEach(d => {
        const rate = rateOn(list, d);
        const last = parts[parts.length - 1];
        if (last && last.rate === rate) { last.to = d; last.days += 1; last.sum += rate || 0; } else parts.push({ rate, from: d, to: d, days: 1, sum: rate || 0 });
    });
    return { parts, sum: parts.reduce((s, p) => s + p.sum, 0), noRate: parts.filter(p => p.rate == null).reduce((s, p) => s + p.days, 0) };
}
