// =====================================================================
//  K-CORE · Рядки «крок об'єкта» — на «Моїх справах» і в «Команді»
//
//  Натиснули — крок розкрився на місці: одна головна кнопка каже, що
//  сталося («Візуалізація готова»), поруч інші стани, запис, файли й
//  «Передати». Запис іде тим самим шляхом, що й у картці об'єкта, тож
//  останній крок етапу сам переводить об'єкт далі.
// =====================================================================

import React, { useRef, useState } from 'react';
import { FaArrowRight, FaCheck, FaChevronDown, FaPaperclip, FaTimes, FaUserTie } from '../../ui/icons';

import { useAuth } from '../../AuthProvider';
import { Dots, T, Btn, Chip, Linkify, Picker, useToast, humanError } from '../../ui';
import { getStageGroupLabel, getTask, isTaskDone, stepActions, taskStatusMeta } from '../../domain/stages';
import { saveStep, setObjectStage } from '../../utils/stepsData';

export const stepObject = (o) => o?.name || o?.client?.company_name || o?.client?.name || `Об'єкт ${o?.custom_id}`;
export const daysAgo = (iso) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)) : null);
export const OLD = 14;

// Позиції специфікації й варіант дизайну вносять у картці об'єкта
const IN_OBJECT = ['complectation', 'comp_protection', 'project_approval'];

function StepBody({ step, people, onDone, onClose }) {
    const { user, employee } = useAuth();
    const toast = useToast();
    const [note, setNote] = useState('');
    const [files, setFiles] = useState([]);
    const [passOn, setPassOn] = useState(false);
    const [busy, setBusy] = useState(null);
    const input = useRef(null);
    const { main, also } = stepActions(step.task, step.status);
    const draft = !!(note.trim() || files.length);
    const inObject = IN_OBJECT.includes(step.task);

    const save = async (status, responsible = null) => {
        setBusy(responsible ? 'pass' : status);
        try {
            const { next, back, actor } = await saveStep({ id: step.id, task: step.task, status, comment: note.trim(), files, responsible, user, employee, notify: toast });
            if (next) {
                toast(`СЕС-${step.id} перейшов на «${getStageGroupLabel(next)}»`, 'success', {
                    label: 'Повернути',
                    onClick: async () => {
                        try { await setObjectStage(step.id, back, actor); toast(`СЕС-${step.id} знову на «${getStageGroupLabel(back)}»`); onDone(); } catch (e) { toast(humanError(e), 'error'); }
                    },
                });
            } else toast(responsible ? `Передано: ${people.find(p => String(p.id) === String(responsible))?.label || 'колезі'}` : 'Записано');
            onDone();
        } catch (e) {
            toast(humanError(e), 'error');
        } finally { setBusy(null); }
    };

    return (
        <div className="px-4 sm:px-5 pb-4 space-y-3" onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
            {step.note && <p className="text-[13px] text-slate-600 whitespace-pre-line break-words"><Linkify>{step.note}</Linkify></p>}
            <div className="flex flex-col sm:flex-row gap-2">
                <textarea rows={1} value={note} onChange={e => setNote(e.target.value)} placeholder="Запис, якщо треба" className={`${T.input} !h-auto min-h-[40px] py-2 resize-y`} />
                <Btn icon={FaPaperclip} onClick={() => input.current?.click()} className="flex-shrink-0">Додати файли</Btn>
                <input ref={input} type="file" multiple className="hidden" onChange={e => { const list = [...(e.target.files || [])]; e.target.value = ''; setFiles(f => [...f, ...list]); }} />
            </div>
            {files.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                    {files.map((f, i) => (
                        <li key={f.name + i} className="max-w-full inline-flex items-center gap-1 pl-2.5 rounded-lg bg-indigo-50 border border-indigo-100 text-[12.5px] font-semibold text-indigo-800">
                            <span className="break-all py-1">{f.name}</span>
                            <button type="button" aria-label={`Прибрати ${f.name}`} onClick={() => setFiles(x => x.filter((_, j) => j !== i))} className="w-8 h-8 flex items-center justify-center hover:text-rose-600"><FaTimes size={11} /></button>
                        </li>
                    ))}
                </ul>
            )}
            {passOn && (
                <div className="flex flex-wrap items-center gap-2">
                    <Picker className="w-full sm:w-72" options={people} value={step.responsible} placeholder="Кому передати" searchPlaceholder="Пошук людини…" icon={FaUserTie} autoOpen onCancel={() => setPassOn(false)}
                        onChange={v => { setPassOn(false); if (v && String(v) !== String(step.responsible)) save(step.status, v); }} />
                    <Btn variant="ghost" onClick={() => setPassOn(false)}>Скасувати</Btn>
                </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
                {inObject && <Btn variant="accent" icon={FaArrowRight} onClick={() => { window.location.hash = `#/project/${step.id}?tab=workflow&s=${getTask(step.task).group}`; }}>{step.task === 'project_approval' ? 'Обрати варіант в об\'єкті' : 'Вписати позиції в об\'єкті'}</Btn>}
                {main && step.task !== 'project_approval' && <Btn variant={inObject ? 'outline' : 'accent'} icon={FaCheck} disabled={!!busy} onClick={() => save(main.status)}>{busy === main.status ? 'Записую…' : main.label}</Btn>}
                {step.task !== 'project_approval' && also.map(a => <Btn key={a.status} disabled={!!busy} onClick={() => save(a.status)}>{a.label}</Btn>)}
                {draft && <Btn disabled={!!busy} onClick={() => save(step.status)}>Лише записати</Btn>}
                {!passOn && <Btn variant="ghost" icon={FaUserTie} disabled={!!busy} onClick={() => setPassOn(true)}>Передати</Btn>}
                {!inObject && <a href={`#/project/${step.id}?tab=workflow&s=${getTask(step.task).group}`} className="min-h-[40px] px-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-indigo-600 hover:underline">Відкрити об'єкт <FaArrowRight size={9} /></a>}
            </div>
        </div>
    );
}

/** steps — з loadOpenSteps; people — [{ id: custom_id, label }]; onDone — перечитати після зміни */
export default function StepList({ steps, people, onDone }) {
    const [open, setOpen] = useState(null);
    return (
        <ul className="divide-y divide-slate-200/70">
            {steps.map(s => {
                const on = open === s.key;
                // «КП зроблено», а крок відкритий — бо чекаємо, що скаже клієнт
                const meta = isTaskDone(s.task, s.status) ? { tone: 'warn', label: 'Чекаємо клієнта' } : taskStatusMeta(s.task, s.status);
                const age = daysAgo(s.since);
                const task = getTask(s.task);
                const place = s.obj.client?.populated_place;
                return (
                    <li key={s.key} className={on ? 'bg-slate-50/70' : ''}>
                        <button type="button" onClick={() => setOpen(on ? null : s.key)} aria-expanded={on} className="w-full text-left px-4 sm:px-5 py-3 flex items-center gap-3 hover:bg-slate-50 transition-colors">
                            <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                                <span className="min-w-0 flex-1 block">
                                    <span className="block text-[14.5px] font-semibold text-slate-900 leading-snug break-words">{stepObject(s.obj)}</span>
                                    <span className="block text-[13px] text-slate-600 leading-snug break-words"><Dots items={[task.title, place, `СЕС-${s.id}`]} /></span>
                                </span>
                                <span className="mt-1.5 sm:mt-0 flex items-center sm:justify-end gap-2.5 flex-shrink-0">
                                    <Chip tone={meta.tone}>{meta.label}</Chip>
                                    <span className={`sm:w-[74px] sm:text-right text-[12.5px] tabular-nums whitespace-nowrap ${age > OLD ? 'font-semibold text-amber-800' : 'text-slate-500'}`}>{age ? `${age} дн` : 'сьогодні'}</span>
                                </span>
                            </span>
                            <FaChevronDown size={11} className={`text-slate-400 flex-shrink-0 transition-transform ${on ? 'rotate-180' : ''}`} />
                        </button>
                        {on && <StepBody step={s} people={people} onClose={() => setOpen(null)} onDone={() => { setOpen(null); onDone(); }} />}
                    </li>
                );
            })}
        </ul>
    );
}
