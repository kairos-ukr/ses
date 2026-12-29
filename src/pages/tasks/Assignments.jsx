// =====================================================================
//  K-CORE · «Задачі та етапи» → «Доручення»
//
//  Хто кому що доручив. Нове — тут же, над списком; редагування — у
//  самому рядку. Прострочені завжди зверху, далі за строком. Зміни інших
//  людей приходять самі, змінений рядок коротко підсвічується.
//  Без права «Доручення команди» людина бачить лише свої: від себе й собі.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FaCheck, FaEdit, FaPlus, FaTasks, FaTimes, FaTrash } from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { useAuth } from '../../AuthProvider';
import { T, Btn, IconBtn, Chip, EmptyState, Linkify, SearchInput, Segmented, Skeleton, useToast, humanError } from '../../ui';
import { fetchAll } from '../../utils/fetchAll';
import { TaskEditor, dueText, isOpen, isOverdue, objectOptionsOf, statusOf } from './taskParts';

const SELECT = '*, installations(id, name, custom_id)';
const FLASH_MS = 2600;
const LIMIT = 40;
const idOf = (t) => String(t.custom_id ?? '').trim();
const when = (s) => {
    if (!s) return '';
    const safe = /Z|[+-]\d{2}(:?\d{2})?$/.test(s) ? s : `${s.replace(' ', 'T')}Z`;
    return new Date(safe).toLocaleDateString('uk-UA', { timeZone: 'Europe/Kyiv', day: 'numeric', month: 'long' });
};

const VIEWS = [
    { key: 'open', label: 'Відкриті', test: isOpen },
    { key: 'late', label: 'Прострочені', test: isOverdue },
    { key: 'closed', label: 'Закриті', test: (t) => !isOpen(t) },
];

function Row({ task, from, to, canManage, canDelete, flash, onEdit, onComplete, onDelete }) {
    const [ask, setAsk] = useState(false);
    const st = statusOf(task.status);
    const open = isOpen(task);
    const late = isOverdue(task);
    return (
        <li id={`task-${idOf(task)}`} className={`px-4 sm:px-5 py-3 flex items-start gap-3 transition-colors duration-700 ${flash ? 'bg-amber-50' : ''}`}>
            {canManage && open ? (
                <button type="button" onClick={() => onComplete(task)} aria-label="Позначити виконаним" title="Виконано"
                    className="group -m-2 p-2 flex-shrink-0">
                    <span className="w-7 h-7 rounded-full border-2 border-slate-300 group-hover:border-emerald-500 group-hover:bg-emerald-50 flex items-center justify-center"><FaCheck size={10} className="text-emerald-600 opacity-0 group-hover:opacity-100" /></span>
                </button>
            ) : (
                <span className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${task.status === 'виконано' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'}`}>{task.status === 'виконано' ? <FaCheck size={10} /> : <FaTimes size={10} />}</span>
            )}
            <div className="min-w-0 flex-1">
                <p className={`text-[14.5px] font-semibold leading-snug break-words whitespace-pre-wrap ${open ? 'text-slate-900' : 'text-slate-500'}`}><Linkify>{task.task_text}</Linkify></p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-slate-600">
                    <span>{from} → <b className={to ? 'text-slate-900' : 'text-amber-800'}>{to || 'без виконавця'}</b></span>
                    {task.due_date && open && <Chip tone={late ? 'danger' : 'neutral'}>{late ? 'прострочено, ' : ''}до {dueText(task.due_date)}</Chip>}
                    {task.status === 'в процесі' && <Chip tone={st.tone}>{st.label}</Chip>}
                    {task.installations && <a href={`#/project/${task.installations.custom_id}`} className="font-semibold text-indigo-600 hover:underline break-words">{task.installations.name || `СЕС-${task.installations.custom_id}`}</a>}
                    <span className="text-slate-500">{open ? `додано ${when(task.created_at)}` : `${st.label.toLowerCase()}${task.data_complete ? ` ${when(task.data_complete)}` : ''}`}</span>
                </div>
            </div>
            {ask ? (
                <div className="flex items-center gap-1 flex-shrink-0">
                    <Btn size="sm" variant="danger" onClick={() => { setAsk(false); onDelete(task); }}>Видалити</Btn>
                    <Btn size="sm" variant="ghost" onClick={() => setAsk(false)}>Ні</Btn>
                </div>
            ) : (
                <div className="flex items-center flex-shrink-0">
                    {canManage && <IconBtn icon={FaEdit} label="Змінити" onClick={() => onEdit(task)} />}
                    {canDelete && <IconBtn icon={FaTrash} label="Видалити" className="hover:!text-rose-600" onClick={() => setAsk(true)} />}
                </div>
            )}
        </li>
    );
}

export default function Assignments({ editId, onEditDone }) {
    const { can, user, employee } = useAuth();
    const toast = useToast();
    const seeAll = can('tasks');
    const canAssign = can('tasks', 'add');
    const editAll = can('tasks', 'edit');
    const canDelete = can('tasks', 'delete');
    const myEmail = user?.email;
    const myId = employee?.custom_id;

    const [tasks, setTasks] = useState(null);
    const [installations, setInstallations] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [view, setView] = useState('open');
    const [who, setWho] = useState('all');
    const [search, setSearch] = useState('');
    const [composing, setComposing] = useState(false);
    const [editing, setEditing] = useState(null);
    const [flash, setFlash] = useState({});
    const [limit, setLimit] = useState(LIMIT);

    const pulse = useCallback((id) => {
        const k = String(id).trim();
        setFlash(f => ({ ...f, [k]: true }));
        setTimeout(() => setFlash(f => { const n = { ...f }; delete n[k]; return n; }), FLASH_MS);
    }, []);

    const load = useCallback(async () => {
        try {
            const [t, i, e] = await Promise.all([
                fetchAll(() => supabase.from('microtasks').select(SELECT).order('created_at', { ascending: false }).order('custom_id')),
                fetchAll(() => supabase.from('installations').select('id, custom_id, name, status, client:clients(name, populated_place)').order('custom_id', { ascending: false })),
                supabase.from('employees').select('id, custom_id, name, email, access_blocked_at, hidden_from_list').order('name'),
            ]);
            setTasks(t); setInstallations(i); setEmployees(e.data || []);
        } catch (err) { toast(humanError(err), 'error'); setTasks(x => x || []); }
    }, [toast]);
    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        let timer = null;
        const ch = supabase.channel('tasks-team')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'microtasks' }, (p) => {
                if (p.new?.custom_id) pulse(p.new.custom_id);
                clearTimeout(timer); timer = setTimeout(load, 500);
            })
            .subscribe();
        return () => { clearTimeout(timer); supabase.removeChannel(ch); };
    }, [load, pulse]);

    // Прийшли за конкретним дорученням — показуємо його й одразу відкриваємо зміну
    const [pinned, setPinned] = useState(null);
    const doneRef = useRef(onEditDone);
    useEffect(() => { doneRef.current = onEditDone; }, [onEditDone]);
    useEffect(() => {
        if (!editId || !tasks) return;
        const t = tasks.find(x => idOf(x) === String(editId).trim());
        if (t) {
            setPinned(idOf(t)); setSearch(''); setWho('all'); setView(isOpen(t) ? 'open' : 'closed');
            if (editAll || t.creator_email === myEmail || Number(t.assigned_to) === Number(myId)) setEditing(idOf(t));
            setTimeout(() => document.getElementById(`task-${idOf(t)}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
        } else toast('Цього доручення вже немає', 'info');
        doneRef.current?.();
    }, [editId, tasks, editAll, myEmail, myId, toast]);

    const nameById = useCallback((id) => employees.find(e => id != null && Number(e.custom_id) === Number(id))?.name || null, [employees]);
    const nameByEmail = useCallback((em) => employees.find(e => e.email && e.email === em)?.name || em || 'невідомо', [employees]);
    const objectOptions = useMemo(() => objectOptionsOf(installations), [installations]);
    const people = useMemo(() => employees.filter(e => !e.access_blocked_at && !e.hidden_from_list).map(e => ({ id: e.custom_id, label: e.name })), [employees]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase().replace(/^сес-?/, '');
        return (tasks || []).filter(t => {
            const fromMe = t.creator_email === myEmail;
            const toMe = myId != null && Number(t.assigned_to) === Number(myId);
            if (!seeAll && !fromMe && !toMe) return false;
            if ((who === 'from' && !fromMe) || (who === 'to' && !toMe)) return false;
            return !q || [t.task_text, t.custom_id, t.installations?.name, t.installations?.custom_id, nameById(t.assigned_to), nameByEmail(t.creator_email)]
                .some(v => v != null && String(v).toLowerCase().includes(q));
        });
    }, [tasks, who, search, seeAll, myEmail, myId, nameById, nameByEmail]);
    const shown = useMemo(() => {
        const list = visible.filter(VIEWS.find(v => v.key === view).test);
        if (view === 'closed') return list.sort((a, b) => String(b.data_complete || b.created_at).localeCompare(String(a.data_complete || a.created_at)));
        return list.sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')) || String(b.created_at).localeCompare(String(a.created_at)));
    }, [visible, view]);

    /* ---- Дії ---- */
    const payloadOf = (f) => ({ task_text: f.task_text.trim(), due_date: f.due_date || null, installation_id: f.installation_id || null, assigned_to: f.assigned_to || null });
    const put = (row) => { setTasks(prev => (prev.some(t => idOf(t) === idOf(row)) ? prev.map(t => (idOf(t) === idOf(row) ? row : t)) : [row, ...prev])); pulse(row.custom_id); };

    const create = async (f) => {
        if (!myEmail) { toast('Сесія застаріла — оновіть сторінку', 'error'); return false; }
        const { data, error } = await supabase.from('microtasks').insert({ ...payloadOf(f), status: 'нове', creator_email: myEmail }).select(SELECT).single();
        if (error) { toast(humanError(error), 'error'); return false; }
        put(data); setView('open'); setComposing(false);
        toast(f.assigned_to ? `Доручено: ${nameById(f.assigned_to)}` : 'Доручення додано');
        return true;
    };
    const update = async (task, patch, message, undo) => {
        if ('status' in patch && patch.status !== task.status) patch.data_complete = patch.status === 'виконано' ? new Date().toISOString() : null;
        const { data, error } = await supabase.from('microtasks').update(patch).eq('custom_id', task.custom_id).select(SELECT).single();
        if (error) { toast(humanError(error), 'error'); return false; }
        put(data); setEditing(null);
        toast(message, 'success', undo ? { label: 'Повернути', onClick: () => update(data, { status: task.status }, 'Повернуто') } : undefined);
        return true;
    };
    const remove = async (task) => {
        const { error } = await supabase.from('microtasks').delete().eq('custom_id', task.custom_id);
        if (error) { toast(humanError(error), 'error'); return; }
        setTasks(prev => prev.filter(t => idOf(t) !== idOf(task)));
        toast('Доручення видалено', 'info');
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
                <SearchInput value={search} onChange={setSearch} placeholder="Текст, об'єкт, людина…" className="w-full sm:w-72" />
                <Segmented value={who} onChange={setWho} options={[{ value: 'all', label: 'Усі' }, { value: 'from', label: 'Від мене' }, { value: 'to', label: 'Мені' }]} />
                {canAssign && !composing && <Btn variant="accent" icon={FaPlus} onClick={() => setComposing(true)} className="ml-auto">Доручити</Btn>}
            </div>
            {composing && <TaskEditor isNew objectOptions={objectOptions} peopleOptions={people} onSave={create} onCancel={() => setComposing(false)} />}

            <section className={`${T.card} overflow-hidden`}>
                <div className="grid grid-cols-3 sm:flex px-2 border-b border-slate-200" role="group" aria-label="Які доручення показати">
                    {VIEWS.map(v => {
                        const on = view === v.key;
                        const n = visible.filter(v.test).length;
                        return (
                            <button key={v.key} type="button" aria-pressed={on} onClick={() => { setView(v.key); setLimit(LIMIT); }}
                                className={`relative min-h-[48px] sm:px-3 text-[13.5px] font-semibold ${on ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}>
                                {v.label} <span className={`tabular-nums ${v.key === 'late' && n ? 'text-rose-700' : on ? 'text-indigo-700' : 'font-medium'}`}>{tasks ? n : '…'}</span>
                                {on && <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-[3px] rounded-t bg-indigo-600" />}
                            </button>
                        );
                    })}
                </div>
                {tasks === null ? <Skeleton rows={6} /> : !shown.length ? (
                    <EmptyState icon={FaTasks} title={search ? 'Нічого не знайдено' : view === 'late' ? 'Прострочених немає' : 'Доручень немає'} />
                ) : (
                    <ul className="divide-y divide-slate-200/70">
                        {shown.filter((t, i) => i < limit || idOf(t) === pinned).map(t => (editing === idOf(t) ? (
                            <li key={idOf(t)} id={`task-${idOf(t)}`}>
                                <TaskEditor initial={t} objectOptions={objectOptions} peopleOptions={people} onCancel={() => setEditing(null)}
                                    onSave={(f) => update(t, { ...payloadOf(f), status: f.status }, 'Доручення змінено')} />
                            </li>
                        ) : (
                            <Row key={idOf(t)} task={t} from={nameByEmail(t.creator_email)} to={nameById(t.assigned_to)} canDelete={canDelete} flash={!!flash[idOf(t)]}
                                canManage={editAll || t.creator_email === myEmail || (myId != null && Number(t.assigned_to) === Number(myId))}
                                onEdit={() => setEditing(idOf(t))} onDelete={remove} onComplete={(x) => update(x, { status: 'виконано' }, 'Виконано', true)} />
                        )))}
                    </ul>
                )}
                {shown.length > limit && <div className="p-3 text-center border-t border-slate-200/80"><Btn variant="soft" onClick={() => setLimit(l => l + LIMIT)}>Показати ще {Math.min(LIMIT, shown.length - limit)}</Btn></div>}
            </section>
        </div>
    );
}
