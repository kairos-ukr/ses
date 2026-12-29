import { openRanges, payOf, visitsOf } from './trips';
import { daysBetween, periodOf, rangeText } from './period';

const d = (n) => `2026-12-${String(n).padStart(2, '0')}`;
const rows = (id, days, trip = true) => days.map(n => ({ date: d(n), key: String(id), id, trip }));

// 13 і 20 грудня 2026 — неділі
test('неділя виїзд не розриває, два пропущені дні — новий виїзд', () => {
    const v = visitsOf([...rows(1, [8, 9, 10, 11, 12, 14, 15]), ...rows(1, [18])]);
    expect(v.map(x => [x.from, x.to, x.days.length])).toEqual([[d(8), d(15), 7], [d(18), d(18), 1]]);
});

test('один пропущений день — той самий виїзд, якщо людина не працювала деінде', () => {
    expect(visitsOf(rows(1, [7, 8, 10]))).toHaveLength(1);
    expect(visitsOf([...rows(1, [7, 8, 10]), ...rows(2, [9], false)])).toHaveLength(3);
});

test('дні, відрядження й добові; два об\'єкти за день — один день і одні добові', () => {
    const visits = visitsOf([...rows(1, [7, 8]), ...rows(2, [8, 9]), ...rows(3, [10], false)]);
    const p = payOf({ visits, rates: [{ date_from: '2026-01-01', day_rate: 1000 }], perDiem: 200, from: d(1), to: d(31) });
    expect(p.days).toHaveLength(4);
    expect(p.tripDays).toBe(3);
    expect(p.perDiemSum).toBe(600);
    expect(p.total).toBe(4600);
});

test('свої добові для відрядження, з днями між робочими', () => {
    const visits = visitsOf(rows(1, [11, 12, 14, 15]));
    const cost = { id: 1, kind: 'per_diem', installation_custom_id: 1, date_from: d(11), date_to: d(12), amount: 350, with_weekends: false };
    expect(payOf({ visits, costs: [cost], perDiem: 200, from: d(1), to: d(31) }).perDiemSum).toBe(4 * 350);
    const all = payOf({ visits, costs: [{ ...cost, with_weekends: true }], perDiem: 200, from: d(1), to: d(31) });
    expect(all.trips[0].days).toEqual([d(11), d(12), d(13), d(14), d(15)]);
    // Для іншого об'єкта цей запис не діє
    expect(payOf({ visits: visitsOf(rows(2, [11, 12])), costs: [cost], perDiem: 200, from: d(1), to: d(31) }).perDiemSum).toBe(400);
});

test('відрядження на межі періодів: добові свої в обох, дні — кожен у своєму', () => {
    const visits = visitsOf(rows(1, [14, 15, 16, 17, 18]));
    const costs = [{ id: 1, kind: 'per_diem', installation_custom_id: 1, date_from: d(14), date_to: d(15), amount: 300 }];
    expect(payOf({ visits, costs, from: d(1), to: d(15) }).perDiemSum).toBe(600);
    expect(payOf({ visits, costs, from: d(16), to: d(31) }).perDiemSum).toBe(900);
});

test('уже виплачені дні вдруге не рахуються', () => {
    const visits = visitsOf(rows(1, [14, 15, 16, 17]));
    const periods = [{ period_from: d(1), period_to: d(15) }];
    const p = payOf({ visits, periods, rates: [{ date_from: '2026-01-01', day_rate: 1000 }], perDiem: 200, from: d(1), to: d(31) });
    expect([p.days.length, p.paidDays, p.tripDays, p.total]).toEqual([2, 2, 2, 2400]);
    expect(openRanges(d(1), d(31), periods)).toEqual([{ from: d(16), to: d(31) }]);
    expect(openRanges(d(1), d(31), [{ period_from: d(5), period_to: d(6) }, { period_from: d(6), period_to: d(9) }])).toEqual([{ from: d(1), to: d(4) }, { from: d(10), to: d(31) }]);
    expect(openRanges(d(3), d(8), [{ period_from: d(1), period_to: d(10) }])).toEqual([]);
});

test('відпустка й лікарняний — не робочі дні', () => {
    const p = payOf({ visits: visitsOf(rows(1, [14, 15, 16])), absent: new Map([[d(15), 'SICK_LEAVE']]), rates: [{ date_from: '2026-01-01', day_rate: 1000 }], perDiem: 200, from: d(1), to: d(31) });
    expect([p.days.length, p.tripDays]).toEqual([2, 2]);
});

test('проживання: своє — повернути один раз, компанії — лише витрата', () => {
    const visits = visitsOf(rows(1, [14, 15]));
    const base = { kind: 'lodging', installation_custom_id: 1, date_from: d(14), date_to: d(15) };
    const costs = [{ ...base, id: 1, amount: 2400, paid_by: 'own' }, { ...base, id: 2, amount: 900, paid_by: 'company' }, { ...base, id: 3, amount: 500, paid_by: 'own', reimbursed_at: '2026-12-20T10:00:00Z' }];
    const p = payOf({ visits, costs, from: d(1), to: d(31) });
    expect([p.lodgingSum, p.lodgingCompany, p.total]).toEqual([2400, 900, 2400]);
    expect(p.trips[0].lodging).toHaveLength(3);
    expect(p.lodgingLoose).toHaveLength(0);
    // Кожен період рахує лише своє
    expect(payOf({ visits, costs, from: d(20), to: d(31) }).lodgingSum).toBe(0);
});

test('забута позначка відрядження', () => {
    const visits = visitsOf([...rows(1, [17, 18]), ...rows(1, [21, 22], false)]);
    const p = payOf({ visits, perDiem: 200, from: d(1), to: d(31) });
    expect(p.unmarked[0].days).toEqual([d(21), d(22)]);
    expect(payOf({ visits: visitsOf(rows(5, [21], false)), from: d(1), to: d(31) }).unmarked).toHaveLength(0);
    expect(payOf({ visits: visitsOf(rows(5, [21], false)), from: d(1), to: d(31), isTripPlace: () => true }).unmarked).toHaveLength(1);
});

test('ставку підняли посеред періоду', () => {
    const p = payOf({ visits: visitsOf(rows(1, [14, 15, 16], false)), rates: [{ date_from: d(1), day_rate: 1200 }, { date_from: d(16), day_rate: 1500 }], from: d(1), to: d(31) });
    expect([p.wage, p.total, p.noRate, p.wageParts.length]).toEqual([3900, 3900, 0, 2]);
    expect(payOf({ visits: visitsOf(rows(1, [14, 15], false)), rates: [{ date_from: d(15), day_rate: 1500 }], from: d(1), to: d(31) })).toMatchObject({ wage: 1500, noRate: 1 });
});

test('період: швидкі, свої дати й напис', () => {
    const q = (s) => new URLSearchParams(s);
    expect(periodOf(q(''), d(25))).toEqual({ from: d(1), to: d(31), preset: 'month' });
    expect(periodOf(q('r=prev'), d(25))).toMatchObject({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodOf(q('r=week'), d(20))).toMatchObject({ from: d(14), to: d(20) });
    expect(periodOf(q('from=2026-12-14&to=2026-12-24'), d(25))).toEqual({ from: d(14), to: d(24), preset: null });
    expect(periodOf(q('from=2026-12-24&to=2026-12-14'), d(25)).preset).toBe('month');
    expect(rangeText(d(14), d(24), d(25))).toBe('14–24 грудня');
    expect(rangeText('2026-11-30', d(4), d(25))).toBe('30 листопада – 4 грудня');
    expect(daysBetween(d(30), '2027-01-02')).toHaveLength(4);
});
