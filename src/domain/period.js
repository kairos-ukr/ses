// =====================================================================
//  K-CORE · Період «з — по»: дати рядком 2026-12-25, без часових поясів
// =====================================================================

export const isoDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const parseDay = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const shiftDay = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return isoDay(d); };
export const isSunday = (s) => parseDay(s).getDay() === 0;
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(parseDay(s).getTime()) && isoDay(parseDay(s)) === s;
/** Усі дні від from до to включно */
export const daysBetween = (from, to) => { const out = []; for (let d = from; d <= to && out.length < 1000; d = shiftDay(d, 1)) out.push(d); return out; };

const month = (s, n) => { const d = parseDay(s); return isoDay(new Date(d.getFullYear(), d.getMonth() + n, 1, 12)); };
const week = (s) => shiftDay(s, -((parseDay(s).getDay() + 6) % 7));

export const PRESETS = [
    { key: 'week', label: 'Цей тиждень', of: (t) => ({ from: week(t), to: shiftDay(week(t), 6) }) },
    { key: 'lastweek', label: 'Минулий тиждень', of: (t) => ({ from: shiftDay(week(t), -7), to: shiftDay(week(t), -1) }) },
    { key: 'month', label: 'Цей місяць', of: (t) => ({ from: month(t, 0), to: shiftDay(month(t, 1), -1) }) },
    { key: 'prev', label: 'Минулий місяць', of: (t) => ({ from: month(t, -1), to: shiftDay(month(t, 0), -1) }) },
    { key: 'q', label: 'Три місяці', of: (t) => ({ from: month(t, -2), to: shiftDay(month(t, 1), -1) }) },
];

/** Період з адреси: ?from=…&to=… або швидкий ?r=month; без нічого — цей місяць */
export function periodOf(params, today) {
    const from = params.get('from'), to = params.get('to');
    if (isDay(from) && isDay(to) && from <= to) {
        const same = PRESETS.find(p => { const r = p.of(today); return r.from === from && r.to === to; });
        return { from, to, preset: same?.key || null };
    }
    const p = PRESETS.find(x => x.key === params.get('r')) || PRESETS.find(x => x.key === 'month');
    return { ...p.of(today), preset: p.key };
}

/** «14–24 грудня», «28 листопада – 3 грудня», рік — лише якщо не цей */
export function rangeText(from, to, today = isoDay()) {
    const a = parseDay(from), b = parseDay(to);
    const year = (d) => (d.getFullYear() === parseDay(today).getFullYear() ? {} : { year: 'numeric' });
    const long = (d) => d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', ...year(d) }).replace(/\s?р\.$/, '');
    if (from === to) return long(a);
    if (from.slice(0, 7) === to.slice(0, 7)) return `${a.getDate()}–${long(b)}`;
    return `${long(a)} – ${long(b)}`;
}
