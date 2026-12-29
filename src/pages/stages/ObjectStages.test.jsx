import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import ObjectStages from './ObjectStages';
import { saveStep } from '../../utils/stepsData';

// Вигадані дані: у project_stages людини немає (так і в базі), вона є лише в подіях
const mockTables = {
    project_stages: [{ stage_key: 'inst_structure', status: 'started', responsible_emp_custom_id: null, updated_at: '2026-12-20T10:00:00Z' }],
    workflow_events: [
        { id: 2, stage_key: 'inst_structure', old_status: 'started', new_status: 'started', new_responsible: null, actor: 'Звіт', comment: 'Привезли профіль', created_at: '2026-12-21T10:00:00Z' },
        { id: 1, stage_key: 'inst_structure', old_status: 'not_started', new_status: 'started', new_responsible: 7, actor: 'Приклад Ольга', comment: '', created_at: '2026-12-20T10:00:00Z' },
    ],
    employees: [{ id: 1, custom_id: 5, name: 'Приклад Ольга' }, { id: 2, custom_id: 7, name: 'Зразок Іван' }, { id: 3, custom_id: 8, name: 'Тестова Марія' }],
};
jest.mock('react-router-dom', () => ({ useNavigate: () => () => { } }), { virtual: true });
jest.mock('../../supabaseClient', () => ({
    supabase: {
        from: (name) => {
            const q = { then: (ok, no) => Promise.resolve({ data: mockTables[name] || [], error: null }).then(ok, no) };
            ['select', 'eq', 'in', 'order', 'limit'].forEach(m => { q[m] = () => q; });
            q.maybeSingle = () => Promise.resolve({ data: null, error: null });
            return q;
        },
    },
}));
jest.mock('../../AuthProvider', () => {
    const auth = { user: { id: 'u' }, employee: { id: 1, custom_id: 5, name: 'Приклад Ольга' }, can: () => true, role: 'office', tier: null };
    return { useAuth: () => auth };
});
jest.mock('../../utils/stepsData', () => ({ saveStep: jest.fn(), setObjectStage: jest.fn() }));
jest.mock('../../utils/supplyData', () => ({ useSupply: () => ({ supply: null, reload: () => { } }), isoDay: () => '2026-12-29' }));
jest.mock('../../utils/workflowUpload', () => ({ resolveActorName: async () => 'Приклад Ольга', WORKFLOW_UPLOADER_URL: '' }));
jest.mock('../ManualSpecBuilder', () => () => null);
jest.mock('../NomenclatureModal', () => ({ NomenclatureModal: () => null }));

const card = async (title) => (await screen.findByText(title)).closest('li');
const open = async (title) => { const li = await card(title); fireEvent.click(within(li).getAllByRole('button')[0]); return li; };
const saved = () => saveStep.mock.calls[0][0];

beforeEach(async () => {
    saveStep.mockReset();
    saveStep.mockResolvedValue({ next: null, back: 'installation', actor: 'Приклад Ольга' });
    await act(async () => { render(<ObjectStages project={{ custom_id: 100, workflow_stage: 'installation', status: 'in_progress' }} />); });
});

test('відповідального видно на картці, хоча в project_stages його немає', async () => {
    const li = await card('Монтаж конструкції');
    await waitFor(() => expect(li).toHaveTextContent('ВідповідальнийЗразок Іван'));
    expect(await card('Встановлення панелей')).toHaveTextContent('Не призначено');
});

test('зміна статусу не міняє призначену людину і нічого не пише до «Зберегти»', async () => {
    const li = await open('Монтаж конструкції');
    fireEvent.click(within(li).getByRole('button', { name: 'Виконано' }));
    expect(saveStep).not.toHaveBeenCalled();
    fireEvent.click(within(li).getByRole('button', { name: 'Зберегти' }));
    await waitFor(() => expect(saveStep).toHaveBeenCalledTimes(1));
    expect(saved()).toMatchObject({ id: 100, task: 'inst_structure', status: 'completed', responsible: null });
});

test('нікого не призначено — у полі видно того, хто робить крок, і його й записуємо', async () => {
    const li = await open('Встановлення панелей');
    expect(within(li).getByRole('button', { name: 'Зберегти' })).toBeDisabled();
    fireEvent.click(within(li).getByRole('button', { name: 'Розпочато' }));
    expect(within(li).getByText('Приклад Ольга')).toBeInTheDocument();
    fireEvent.click(within(li).getByRole('button', { name: 'Зберегти' }));
    await waitFor(() => expect(saved()).toMatchObject({ task: 'inst_panels', status: 'started', responsible: 5 }));
});

test('вибрали іншу людину — записуємо її, статус лишається', async () => {
    const li = await open('Монтаж конструкції');
    fireEvent.click(within(li).getAllByRole('button', { name: 'Зразок Іван' })[0]);
    fireEvent.click(await within(li).findByRole('button', { name: 'Тестова Марія' }));
    fireEvent.click(within(li).getByRole('button', { name: 'Зберегти' }));
    await waitFor(() => expect(saved()).toMatchObject({ task: 'inst_structure', status: 'started', responsible: 8 }));
});
