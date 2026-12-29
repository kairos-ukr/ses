import {
    STAGE_GROUPS, TASK_ORDER, tasksOfGroup, isTaskDone, taskHasUploads, getStageGroupLabel,
    stepActions, stageAfter, groupProgress, TASKS, taskStatusOptions,
} from './stages';
import { isReceivable } from './pipeline';
import { phaseOf } from './supply';

jest.mock('../supabaseClient', () => ({ supabase: {} }));

test('«Документи» — останній етап, після «Запуску»', () => {
    expect(STAGE_GROUPS.slice(-2).map(g => g.key)).toEqual(['monitoring_setup', 'documents']);
    expect(getStageGroupLabel('documents')).toBe('Документи');
    expect(TASK_ORDER[TASK_ORDER.length - 1]).toBe('documents');
});

test('у «Документах» один крок, до нього можна додати файли', () => {
    expect(tasksOfGroup('documents')).toHaveLength(1);
    expect(taskHasUploads('documents')).toBe(true);
    expect(isTaskDone('documents', 'done')).toBe(true);
    expect(isTaskDone('documents', 'waiting')).toBe(false);
});

test('на «Документах» борг не губиться, а матеріали вже не в черзі робіт', () => {
    expect(isReceivable({ status: 'in_progress', workflow_stage: 'documents', total_cost: 100, paid_amount: 0 })).toBe(true);
    expect(phaseOf('in_progress', 'documents', false)).toBe('finish');
});

test('порядок — за процесом компанії: погодили, написали, що треба, докупили, монтаж', () => {
    expect(STAGE_GROUPS.map(g => g.key)).toEqual(['tech_review', 'project', 'proposal', 'complectation', 'equipment', 'installation', 'monitoring_setup', 'documents']);
    expect(tasksOfGroup('complectation').map(t => t.key)).toEqual(['tech_project', 'complectation', 'comp_protection']);
});

test('борг рахуємо з «Комплектації», а до згоди клієнта — ні', () => {
    const o = (workflow_stage) => ({ status: 'in_progress', workflow_stage, total_cost: 100, paid_amount: 0 });
    expect(isReceivable(o('complectation'))).toBe(true);
    expect(isReceivable(o('equipment'))).toBe(true);
    expect(isReceivable(o('proposal'))).toBe(false);
});

test('головна кнопка кроку каже, що сталося далі', () => {
    expect(stepActions('commercial_proposal', 'waiting').main).toEqual({ status: 'created', label: 'КП готова' });
    expect(stepActions('commercial_proposal', 'created').main).toEqual({ status: 'approved', label: 'Клієнт погодив' });
    expect(stepActions('commercial_proposal', 'approved').main).toBeNull();
    expect(stepActions('tech_review', 'todo').also.map(a => a.status)).toEqual(['waiting_client', 'done_on_site']);
    expect(stepActions('complectation', 'todo').also.map(a => a.status)).toEqual(['in_progress']);
    expect(stepActions('complectation', 'done').also.map(a => a.status)).toEqual(['todo', 'in_progress']);   // повернути назад можна
});

test('кожен чинний крок має куди натиснути', () => {
    TASKS.filter(t => !t.legacy && !t.optional).forEach(t => {
        const { main } = stepActions(t.key, taskStatusOptions(t.key)[0].key);
        expect(main && isTaskDone(t.key, main.status)).toBe(true);
    });
});

test('останній крок поточного етапу веде далі, інші — ні', () => {
    const st = { tech_project: 'done', complectation: 'done', comp_protection: 'todo' };
    const of = (k) => st[k];
    expect(stageAfter('complectation', 'comp_protection', 'done', of)).toBe('equipment');
    expect(stageAfter('complectation', 'complectation', 'done', of)).toBeNull();           // лишився захист
    expect(stageAfter('installation', 'comp_protection', 'done', of)).toBeNull();          // об'єкт уже на іншому етапі
    expect(stageAfter('proposal', 'commercial_proposal', 'created', of)).toBeNull();       // клієнт ще не погодив
    expect(stageAfter('proposal', 'commercial_proposal', 'approved', of)).toBe('complectation');
    expect(stageAfter('documents', 'documents', 'done', of)).toBeNull();                   // далі нема куди
});

test("вибір варіанту 3D не обов'язковий", () => {
    expect(groupProgress('project', k => (k === 'project_design' ? 'created' : 'selection_needed'))).toMatchObject({ total: 1, done: 1 });
    expect(stageAfter('project', 'project_design', 'created', () => 'selection_needed')).toBe('proposal');
});
