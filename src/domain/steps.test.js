import { placeName, previousStep, recordStep } from './steps';

test('«Назад» знає, звідки прийшли', () => {
    let s = recordStep({}, 0, '/today', 'POP');
    s = recordStep(s, 1, '/planning', 'PUSH');
    s = recordStep(s, 2, '/provisioning?obj=2865', 'PUSH');
    expect(previousStep(s, 2)).toEqual({ path: '/planning', name: 'Планування' });
    expect(previousStep(s, 0)).toBeNull();
});

test('нова дорога забуває те, що було попереду, а «Назад» — ні', () => {
    const s = { 0: '/today', 1: '/planning', 2: '/provisioning' };
    expect(recordStep(s, 1, '/leads', 'PUSH')).toEqual({ 0: '/today', 1: '/leads' });
    expect(recordStep(s, 1, '/planning', 'POP')).toEqual(s);
});

test('назви місць зрозумілі людині', () => {
    expect(placeName('/project/2865?tab=materials')).toBe("Картка об'єкта");
    expect(placeName('/planning?tab=schedule&d=2026-12-25')).toBe('Графік');
    expect(placeName('/provisioning?tab=need')).toBe('Забезпечення');
    expect(placeName('/')).toBeNull();
});
