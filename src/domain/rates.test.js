import { currentRate, rateHistory, rateOn, wageOf } from './rates';

const list = [{ id: 1, date_from: '2026-09-01', day_rate: 1200 }, { id: 2, date_from: '2027-01-15', day_rate: '1500.00' }];

test('кожен день — за ставкою того дня', () => {
    expect(rateOn(list, '2027-01-14')).toBe(1200);
    expect(rateOn(list, '2027-01-15')).toBe(1500);
    expect(rateOn(list, '2026-08-31')).toBeNull();
    const w = wageOf(['2027-01-16', '2027-01-13', '2027-01-14', '2027-01-15'], list);
    expect(w.sum).toBe(2 * 1200 + 2 * 1500);
    expect(w.parts).toEqual([{ rate: 1200, from: '2027-01-13', to: '2027-01-14', days: 2, sum: 2400 }, { rate: 1500, from: '2027-01-15', to: '2027-01-16', days: 2, sum: 3000 }]);
    expect(w.noRate).toBe(0);
});

test('дні до першої ставки — окремо, у суму не йдуть', () => {
    const w = wageOf(['2026-08-30', '2026-08-31', '2026-09-01'], list);
    expect([w.sum, w.noRate, w.parts.length]).toEqual([1200, 2, 2]);
    expect(wageOf(['2026-08-30'], [])).toEqual({ parts: [{ rate: null, from: '2026-08-30', to: '2026-08-30', days: 1, sum: 0 }], sum: 0, noRate: 1 });
});

test('історія з датами кінця, нинішня й майбутня', () => {
    expect(rateHistory(list).map(r => [r.id, r.to])).toEqual([[2, null], [1, '2027-01-14']]);
    expect(currentRate(list, '2026-12-25')).toMatchObject({ now: { id: 1 }, next: { id: 2 } });
    expect(currentRate(list, '2027-03-01')).toMatchObject({ now: { id: 2 }, next: null });
    expect(currentRate([], '2027-03-01')).toEqual({ now: null, next: null });
});
