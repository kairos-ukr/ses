// =====================================================================
//  K-CORE · Виїзди людини та що їй за них належить
//
//  Виїзд — дні підряд на тому самому об'єкті. Неділя між днями виїзд не
//  розриває, один пропущений робочий день — теж, якщо людина тоді не
//  працювала деінде. Відрядження — дні з позначкою в «Плануванні».
//
//  Гроші за період: кожен день за ставкою того дня (domain/rates) + добові
//  за кожне відрядження окремо + проживання, яке людина оплатила сама. Дні, вже покриті виплатою
//  (pay_periods), удруге не рахуються. Якщо людина за день була на двох
//  об'єктах, день і добові — одні.
// =====================================================================

import { daysBetween, isSunday, shiftDay } from './period';
import { wageOf } from './rates';

/** rows — дні однієї людини: { date, key, trip, … }; key — об'єкт або назва завдання */
export function visitsOf(rows) {
    const list = (rows || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const busy = new Map();
    list.forEach(r => { if (!busy.has(r.date)) busy.set(r.date, new Set()); busy.get(r.date).add(r.key); });
    const last = new Map();
    const out = [];
    list.forEach(r => {
        const v = last.get(r.key);
        const gap = v ? daysBetween(shiftDay(v.to, 1), shiftDay(r.date, -1)).filter(d => !isSunday(d)) : [];
        if (v && (gap.length === 0 || (gap.length === 1 && !busy.has(gap[0])))) {
            if (v.days[v.days.length - 1] !== r.date) v.days.push(r.date);
            if (r.trip && v.trips[v.trips.length - 1] !== r.date) v.trips.push(r.date);
            v.to = r.date; v.rows.push(r);
            return;
        }
        const next = { key: r.key, from: r.date, to: r.date, days: [r.date], trips: r.trip ? [r.date] : [], rows: [r] };
        last.set(r.key, next); out.push(next);
    });
    return out;
}

export const isCovered = (date, periods) => (periods || []).some(p => p.period_from <= date && date <= p.period_to);

/** Відрізки періоду, за які ще не платили */
export function openRanges(from, to, periods) {
    const out = [];
    if (from > to) return out;
    let start = from;
    (periods || []).filter(p => p.period_to >= from && p.period_from <= to).sort((a, b) => a.period_from.localeCompare(b.period_from)).forEach(p => {
        if (p.period_from > start) out.push({ from: start, to: shiftDay(p.period_from, -1) });
        if (p.period_to >= start) start = shiftDay(p.period_to, 1);
    });
    if (start <= to) out.push({ from: start, to });
    return out;
}

const cross = (a1, a2, b1, b2) => a1 <= b2 && b1 <= a2;
const num = (v) => Number(v) || 0;

/**
 * Скільки належить людині за період.
 *  visits   — усі її виїзди (visitsOf), ширше за період: відрядження могло початись раніше
 *  absent   — Map дата → статус (вихідний, відпустка, лікарняний)
 *  periods  — уже виплачене; costs — trip_costs цієї людини
 *  rates    — ставки людини з датами; perDiem — спільні добові
 *  isTripPlace(visit) — туди зазвичай їдуть у відрядження (щоб підказати пропущену позначку)
 */
export function payOf({ visits, absent = new Map(), periods = [], costs = [], rates = [], perDiem = 0, from, to, isTripPlace = () => false }) {
    const inRange = (d) => d >= from && d <= to;
    const work = [...new Set(visits.flatMap(v => v.days))].filter(d => inRange(d) && !absent.has(d));
    const days = work.filter(d => !isCovered(d, periods));
    const used = new Set();
    const seen = new Set();         // записи витрат, які вже показано біля свого відрядження
    const trips = [];
    const unmarked = [];
    visits.forEach(v => {
        const open = v.days.filter(d => inRange(d) && !absent.has(d) && !isCovered(d, periods));
        const missed = open.filter(d => !v.trips.includes(d));
        if (missed.length && (v.trips.length || isTripPlace(v))) unmarked.push({ visit: v, days: missed });
        if (!v.trips.length) return;
        const start = v.trips[0], end = v.trips[v.trips.length - 1];
        const mine = costs.filter(c => String(c.installation_custom_id ?? '') === String(v.id ?? v.rows[0]?.id ?? '') && cross(c.date_from, c.date_to, start, v.to));
        const own = mine.filter(c => c.kind === 'per_diem').sort((a, b) => num(b.id) - num(a.id))[0] || null;
        const lodging = mine.filter(c => c.kind === 'lodging');
        const candidates = own?.with_weekends ? daysBetween(start, end).filter(d => !['VACATION', 'SICK_LEAVE'].includes(absent.get(d))) : v.trips.filter(d => !absent.has(d));
        const paid = candidates.filter(d => inRange(d) && isCovered(d, periods));
        const list = candidates.filter(d => inRange(d) && !isCovered(d, periods) && !used.has(d));
        if (!list.length && !paid.length && !lodging.some(c => !c.reimbursed_at && c.paid_by === 'own')) return;
        list.forEach(d => used.add(d));
        lodging.forEach(c => seen.add(c.id));
        const each = own ? num(own.amount) : num(perDiem);
        trips.push({ visit: v, from: start, to: end, days: list, paidDays: paid.length, rate: each, own, weekends: !!own?.with_weekends, sum: list.length * each, lodging });
    });
    const lodgingAll = costs.filter(c => c.kind === 'lodging');
    // Проживання належить періоду, у якому почалось
    const lodgingOwn = lodgingAll.filter(c => c.paid_by === 'own' && !c.reimbursed_at && inRange(c.date_from));
    const perDiemSum = trips.reduce((s, t) => s + t.sum, 0);
    const lodgingSum = lodgingOwn.reduce((s, c) => s + num(c.amount), 0);
    const { sum: wage, parts: wageParts, noRate } = wageOf(days, rates);
    return {
        days, paidDays: work.length - days.length, wage, wageParts, noRate,
        trips, tripDays: used.size, perDiemSum,
        lodgingOwn, lodgingSum,
        lodgingCompany: lodgingAll.filter(c => c.paid_by === 'company' && cross(c.date_from, c.date_to, from, to)).reduce((s, c) => s + num(c.amount), 0),
        // Проживання, що не потрапило до жодного видимого відрядження: графік після запису змінили
        lodgingLoose: lodgingOwn.filter(c => !seen.has(c.id)),
        unmarked, total: wage + perDiemSum + lodgingSum,
    };
}
