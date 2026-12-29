import { openSteps, responsibleByStep, withPeople } from './openSteps';

const obj = (custom_id, workflow_stage) => ({ custom_id, workflow_stage, name: `О${custom_id}` });
const ev = (id, stage_key, new_status, new_responsible, day, comment) => ({ installation_custom_id: id, stage_key, new_status, new_responsible, created_at: `2026-12-${day}T10:00:00Z`, comment });

test('крок за людиною, поки його не закрито; зроблені не показуємо', () => {
    const rows = openSteps([obj(1, 'complectation'), obj(2, 'complectation')], [
        ev(2, 'complectation', 'done', null, 12),
        ev(1, 'complectation', 'in_progress', null, 11),
        ev(2, 'complectation', 'todo', 7, 10),
        ev(1, 'complectation', 'todo', 7, 10),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 1, task: 'complectation', status: 'in_progress', responsible: 7, passed: false });
});

test('перехід об\'єкта на етап не міняє статус кроку', () => {
    const [r] = openSteps([obj(1, 'equipment')], [ev(1, 'equipment', 'active', null, 15), ev(1, 'equipment', 'ordered', 5, 12)]);
    expect(r.status).toBe('ordered');
    expect(r.since).toContain('12-12');
    const [only] = openSteps([obj(1, 'equipment')], [ev(1, 'equipment', 'active', 5, 15)]);
    expect(only.status).toBe('waiting');
});

test('КП зроблено — ще чекаємо клієнта, тож крок лишається', () => {
    expect(openSteps([obj(1, 'proposal')], [ev(1, 'commercial_proposal', 'created', 3, 10)])).toHaveLength(1);
    expect(openSteps([obj(1, 'proposal')], [ev(1, 'commercial_proposal', 'approved', 3, 10)])).toHaveLength(0);
});

test('об\'єкт пішов далі — крок окремо; без відповідального, старі кроки й чужі об\'єкти не показуємо', () => {
    const rows = openSteps([obj(1, 'installation')], [
        ev(1, 'equipment', 'waiting', 5, 10),
        ev(1, 'inst_panels', 'started', null, 11),
        ev(1, 'grid_connection', 'waiting', 5, 11),
        ev(9, 'equipment', 'waiting', 5, 11),
    ]);
    expect(rows.map(r => [r.task, r.passed])).toEqual([['equipment', true]]);
});

test('останній змістовний запис — біля кроку, службові пропускаємо', () => {
    const [r] = openSteps([obj(1, 'equipment')], [ev(1, 'equipment', 'waiting', 5, 12, 'Changed active stage'), ev(1, 'equipment', 'waiting', 5, 11, 'Чекаємо інвертор')]);
    expect(r.note).toBe('Чекаємо інвертор');
});

test('відповідальний — останній, кого вказали; звіт чи запис без людини його не знімає', () => {
    const events = [ev(1, 'inst_panels', 'completed', null, 14), ev(1, 'inst_panels', 'started', 8, 12), ev(1, 'inst_panels', 'started', 5, 10), ev(1, 'equipment', 'active', null, 9)];
    expect(responsibleByStep(events)).toEqual({ inst_panels: 8 });
    expect(responsibleByStep(events, { inst_panels: 3, equipment: '4', documents: null })).toEqual({ inst_panels: 8, equipment: 4 });
});

test('в історії людину видно лише там, де її справді змінили', () => {
    const list = withPeople([ev(1, 'equipment', 'arrived', null, 14), ev(1, 'equipment', 'ordered', 8, 12), ev(1, 'equipment', 'waiting', 5, 11), ev(1, 'equipment', 'waiting', 5, 10)]);
    expect(list.map(e => [e.old_responsible, e.new_responsible])).toEqual([[8, 8], [5, 8], [5, 5], [null, 5]]);
});
