// =====================================================================
//  K-CORE · «Задачі та етапи»
//
//   • Мої справи — усе, що чекає на мене: нагадування, доручення й кроки
//                  об'єктів, де я відповідаю (PlannerView);
//   • Команда    — хто чим зайнятий і що стоїть (tasks/TeamView), лише з
//                  правом «Доручення команди»;
//   • Доручення  — хто кому що доручив, з історією (tasks/Assignments);
//   • Нотатник   — особисті нотатки з нагадуванням ботом (NotebookView).
//
//  Вкладка — в адресі (?tab=…). Старі адреси з бота й закладок
//  (tab=day, tab=stages) відкривають «Мої справи».
// =====================================================================

import React, { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

import Layout from './Layout';
import { useAuth } from './AuthProvider';
import PlannerView from './pages/PlannerView';
import NotebookView from './pages/NotebookView';
import TeamView from './pages/tasks/TeamView';
import Assignments from './pages/tasks/Assignments';

const TABS = [
    { key: 'mine', label: 'Мої справи' },
    { key: 'people', label: 'Команда', team: true },
    { key: 'team', label: 'Доручення' },
    { key: 'notes', label: 'Нотатник' },
];

export default function TasksPage() {
    const { can } = useAuth();
    const [params, setParams] = useSearchParams();
    const tabs = TABS.filter(t => !t.team || can('tasks'));
    const tab = tabs.some(t => t.key === params.get('tab')) ? params.get('tab') : 'mine';
    const openTask = useCallback((t) => setParams({ tab: 'team', edit: String(t.custom_id).trim() }), [setParams]);
    const clearEdit = useCallback(() => setParams(prev => { const p = new URLSearchParams(prev); p.delete('edit'); return p; }, { replace: true }), [setParams]);

    return (
        <Layout>
            <div className="max-w-[1400px] mx-auto p-3 sm:px-7 sm:py-6 space-y-4 text-slate-800">
                <h1 className="text-[24px] sm:text-[27px] leading-tight font-bold text-slate-900 tracking-[-0.03em]">Задачі та етапи</h1>
                <div className={`grid ${tabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'} sm:flex border-b border-slate-300`} role="group" aria-label="Розділ">
                    {tabs.map(t => {
                        const on = tab === t.key;
                        return (
                            <button key={t.key} type="button" aria-pressed={on} onClick={() => setParams(t.key === 'mine' ? {} : { tab: t.key }, { replace: true })}
                                className={`relative min-h-[46px] sm:px-4 text-[13.5px] sm:text-[14.5px] font-semibold transition-colors ${on ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>
                                {t.label}
                                {on && <span aria-hidden="true" className="absolute inset-x-1 sm:inset-x-4 -bottom-px h-[3px] rounded-t bg-indigo-600" />}
                            </button>
                        );
                    })}
                </div>

                {tab === 'mine' && <PlannerView onOpenTask={openTask} />}
                {tab === 'people' && <TeamView person={params.get('p')} onOpenTask={openTask} />}
                {tab === 'team' && <Assignments editId={params.get('edit')} onEditDone={clearEdit} />}
                {tab === 'notes' && <NotebookView />}
            </div>
        </Layout>
    );
}
