// =====================================================================
//  K-CORE · «Задачі та етапи» → «Команда»
//
//  Одна людина — один рядок: скільки на ній кроків об'єктів і доручень,
//  що прострочено й що найдовше стоїть. Натиснули — видно, що саме;
//  крок можна закрити або передати тут же. Лише з правом «Доручення
//  команди». ?p= — кого розгорнути.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FaCalendarAlt, FaChevronDown, FaUsers } from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { Dots, T, Chip, EmptyState, Linkify, Skeleton, useToast, humanError } from '../../ui';
import { loadOpenSteps } from '../../utils/stepsData';
import { count } from '../../domain/words';
import StepList, { OLD, daysAgo } from './StepList';
import { dueText, isOverdue } from './taskParts';

const COLS = 'sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_16px]';

export default function TeamView({ person = null, onOpenTask }) {
    const toast = useToast();
    const [steps, setSteps] = useState(null);
    const [tasks, setTasks] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [open, setOpen] = useState(person ? String(person) : null);
    const [showPassed, setShowPassed] = useState(false);

    const load = useCallback(async () => {
        try {
            const [s, t, e] = await Promise.all([
                loadOpenSteps(),
                supabase.from('microtasks').select('custom_id, task_text, due_date, status, assigned_to, created_at, installations(name, custom_id)').in('status', ['нове', 'в процесі']).order('due_date', { ascending: true, nullsFirst: false }),
                supabase.from('employees').select('id, custom_id, name, access_blocked_at, hidden_from_list').order('name'),
            ]);
            if (t.error || e.error) throw (t.error || e.error);
            setSteps(s); setTasks(t.data || []); setEmployees(e.data || []);
        } catch (err) { toast(humanError(err), 'error'); setSteps(x => x || []); }
    }, [toast]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        let timer = null;
        const bump = () => { clearTimeout(timer); timer = setTimeout(load, 700); };
        const ch = supabase.channel('tasks-people')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'workflow_events' }, bump)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'microtasks' }, bump)
            .subscribe();
        return () => { clearTimeout(timer); supabase.removeChannel(ch); };
    }, [load]);

    const people = useMemo(() => employees.filter(e => !e.access_blocked_at && !e.hidden_from_list).map(e => ({ id: e.custom_id, label: e.name })), [employees]);
    const rows = useMemo(() => {
        const m = new Map();
        const at = (id) => { const k = id == null ? 'free' : String(id); if (!m.has(k)) m.set(k, { key: k, steps: [], passed: [], tasks: [] }); return m.get(k); };
        (steps || []).forEach(s => { at(s.responsible)[s.passed ? 'passed' : 'steps'].push(s); });
        tasks.forEach(t => at(t.assigned_to).tasks.push(t));
        return [...m.values()].map(r => ({
            ...r,
            name: r.key === 'free' ? 'Без виконавця' : employees.find(e => String(e.custom_id) === r.key)?.name || `Працівник ${r.key}`,
            late: r.tasks.filter(isOverdue).length,
            oldest: r.steps.length ? daysAgo(r.steps[0].since) : null,
        })).sort((a, b) => b.late - a.late || (b.steps.length + b.tasks.length) - (a.steps.length + a.tasks.length) || a.name.localeCompare(b.name, 'uk'));
    }, [steps, tasks, employees]);

    if (steps === null) return <div className={T.card}><Skeleton rows={6} /></div>;
    if (!rows.length) return <div className={T.card}><EmptyState icon={FaUsers} title="Відкритих справ у команди немає" /></div>;

    return (
        <section className={`${T.card} overflow-hidden`}>
            <div className={`hidden sm:grid ${COLS} gap-x-4 px-5 pt-3 text-[12.5px] text-slate-500`}>
                {['Хто', "Кроки об'єктів", 'Доручення', 'Найдовше стоїть'].map(x => <span key={x}>{x}</span>)}
            </div>
            <ul className="divide-y divide-slate-200/70">
                {rows.map(r => {
                    const on = open === r.key;
                    return (
                        <li key={r.key}>
                            <button type="button" aria-expanded={on} onClick={() => { setOpen(on ? null : r.key); setShowPassed(false); }}
                                className={`w-full text-left px-4 sm:px-5 py-3 grid grid-cols-[minmax(0,1fr)_16px] ${COLS} gap-x-4 gap-y-1 items-center transition-colors ${on ? 'bg-slate-50' : 'hover:bg-slate-50'}`}>
                                <span className="text-[15px] font-semibold text-slate-900 break-words">{r.name}</span>
                                <FaChevronDown size={11} className={`sm:order-last text-slate-400 transition-transform ${on ? 'rotate-180' : ''}`} />
                                <span className="col-span-2 sm:contents flex flex-wrap gap-x-3 gap-y-1 text-[13.5px] text-slate-700">
                                    <span className={r.steps.length || r.passed.length ? 'tabular-nums' : 'hidden sm:inline text-slate-400'}>
                                        {r.steps.length || r.passed.length ? <Dots items={[r.steps.length > 0 && count(r.steps.length, 'крок', 'кроки', 'кроків'), r.passed.length > 0 && `не відмічено ${r.passed.length}`]} /> : '—'}
                                    </span>
                                    <span className={r.tasks.length ? 'tabular-nums' : 'hidden sm:inline text-slate-400'}>
                                        {r.tasks.length || r.late > 0 ? <Dots items={[r.tasks.length > 0 && count(r.tasks.length, 'доручення', 'доручення', 'доручень'), r.late > 0 && <b className="text-rose-700">прострочено {r.late}</b>]} /> : '—'}
                                    </span>
                                    <span className={r.oldest == null ? 'hidden sm:inline text-slate-400' : `tabular-nums ${r.oldest > OLD ? 'font-semibold text-amber-800' : ''}`}>{r.oldest == null ? '—' : <><span className="sm:hidden">найдовше </span>{r.oldest} дн</>}</span>
                                </span>
                            </button>
                            {on && (
                                <div className="border-t border-slate-200/80 sm:pl-4 bg-white">
                                    {r.tasks.length > 0 && (
                                        <ul className="divide-y divide-slate-200/70 border-b border-slate-200/80">
                                            {r.tasks.map(t => (
                                                <li key={t.custom_id}>
                                                    <div role="button" tabIndex={0} onClick={() => onOpenTask(t)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpenTask(t); }} className="w-full text-left px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 cursor-pointer hover:bg-slate-50">
                                                        <span className="min-w-0 flex-1 basis-[220px]">
                                                            <span className="block text-[14.5px] font-semibold text-slate-900 leading-snug break-words whitespace-pre-wrap"><Linkify>{t.task_text}</Linkify></span>
                                                            <span className="block text-[13px] text-slate-600"><Dots items={['Доручення', t.installations?.name]} /></span>
                                                        </span>
                                                        {t.due_date && <Chip tone={isOverdue(t) ? 'danger' : 'neutral'} icon={FaCalendarAlt}>до {dueText(t.due_date)}</Chip>}
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    {r.steps.length > 0 && <StepList steps={r.steps} people={people} onDone={load} />}
                                    {r.passed.length > 0 && (
                                        <>
                                            <button type="button" onClick={() => setShowPassed(v => !v)} aria-expanded={showPassed}
                                                className="w-full min-h-[44px] px-4 sm:px-5 border-t border-slate-200/80 flex items-center justify-between gap-3 text-left text-[13px] font-semibold text-slate-600 hover:bg-slate-50">
                                                <span>Об'єкт пішов далі, а крок не відмічено · {r.passed.length}</span>
                                                <FaChevronDown size={10} className={`text-slate-400 transition-transform ${showPassed ? 'rotate-180' : ''}`} />
                                            </button>
                                            {showPassed && <StepList steps={r.passed} people={people} onDone={load} />}
                                        </>
                                    )}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
